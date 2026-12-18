import {notify} from "./notify";
import {randomUUID} from "node:crypto";
import {db,tx,event,type Conn} from "./db";
import type {Actor} from "../domain/types";
import {insist} from "../domain/rules";
import {staffRoles,OFFICE_IMAGE_MAX_COUNT,type LetterContent,type OfficeLetter,type OfficeTemplate,type Addressee} from "../domain/office";
import type {PreparedOfficeImage} from "./office-images";
function staff(user:Actor){insist(staffRoles.some(role=>role===user.role),"کارتابل فقط برای همکاران است")}
function manager(user:Actor){insist(user.role==="manager","این اقدام فقط برای مدیر مجاز است")}
function string(value:unknown,max:number,required=false){insist(typeof value==="string"&&value.trim().length<=max&&(!required||value.trim()),"یکی از فیلدهای نامه خالی یا بیش از حد طولانی است");return value.trim()}
function content(input:Record<string,unknown>):LetterContent{insist(["letter","request"].includes(String(input.kind))&&["normal","urgent"].includes(String(input.priority)),"نوع یا اولویت نامعتبر");return {subject:string(input.subject,180,true),heading:string(input.heading,600),body:string(input.body,16000,true),footer:string(input.footer,800),category:string(input.category,80,true),priority:input.priority as LetterContent["priority"],kind:input.kind as LetterContent["kind"]}}
function iso(value:Date|string|null|undefined){if(value===null||value===undefined)return undefined;return value instanceof Date?value.toISOString():new Date(value).toISOString()}
type Query=Pick<Conn,"query">;
type LetterRow={id:string;subject:string;heading:string;body:string;footer:string;category:string;priority:OfficeLetter["priority"];kind:OfficeLetter["kind"];owner_id:string;owner_name:string;state:OfficeLetter["state"];updated_at:Date;sent_at:Date|null;number:string|null;version:number};
type RecipientRow={account_id:string;name:string;seen_at:Date|null;reply:string|null;replied_at:Date|null};
async function locked(client:Conn,id:string){
  const row=(await client.query<LetterRow>("SELECT * FROM office_letters WHERE id=$1 FOR UPDATE",[id])).rows[0];
  return row?await loadLetter(client,row):undefined;
}
async function loadLetter(client:Query,row:LetterRow):Promise<OfficeLetter>{
  const recipients=(await client.query<RecipientRow>("SELECT account_id,name,seen_at,reply,replied_at FROM office_letter_recipients WHERE letter_id=$1 ORDER BY position",[row.id])).rows.map(item=>({
    id:item.account_id,name:item.name,
    ...(item.seen_at?{seen:iso(item.seen_at)}:{}),
    ...(item.reply!==null?{reply:item.reply}:{}),
    ...(item.replied_at?{repliedAt:iso(item.replied_at)}:{}),
  }));
  const images=(await client.query<{id:string;name:string;size:string|null}>("SELECT id,name,size FROM office_images WHERE letter_id=$1 ORDER BY position",[row.id])).rows.map(image=>({
    id:image.id,name:image.name,
    ...(image.size!==null?{size:Number(image.size)}:{}),
  }));
  const letter:OfficeLetter={
    id:row.id,subject:row.subject,heading:row.heading,body:row.body,footer:row.footer,category:row.category,
    priority:row.priority,kind:row.kind,owner:{id:row.owner_id,name:row.owner_name},recipients,state:row.state,
    updated:iso(row.updated_at)!,version:row.version,
  };
  if(row.sent_at)letter.sent=iso(row.sent_at);
  if(row.number!==null)letter.number=row.number;
  if(images.length)letter.attachments=images;
  return letter;
}
async function directory(client:Pick<Conn,"query">=db){return (await client.query("SELECT a.id,a.data->>'name' AS name,a.data->>'role' AS role,s.logo AS logo,s.name AS brand FROM accounts a LEFT JOIN stalls s ON s.id=a.data->>'stall' WHERE a.data->>'role'=ANY($1) ORDER BY a.data->>'name'",[staffRoles])).rows as (Addressee&{role:Actor["role"]})[]}
function templateFrom(row:{id:string;title:string;subject:string;heading:string;body:string;footer:string;category:string;priority:OfficeTemplate["priority"];kind:OfficeTemplate["kind"];updated_at:Date;version:number}):OfficeTemplate{return {id:row.id,title:row.title,subject:row.subject,heading:row.heading,body:row.body,footer:row.footer,category:row.category,priority:row.priority,kind:row.kind,updated:iso(row.updated_at)!,version:row.version}}
export async function mailbox(user:Actor){
  staff(user);
  const letters=(await db.query<LetterRow>(`SELECT * FROM office_letters l
    WHERE l.owner_id=$1 OR (l.state='sent' AND EXISTS(SELECT 1 FROM office_letter_recipients r WHERE r.letter_id=l.id AND r.account_id=$1))
    ORDER BY l.updated_at DESC`,[user.id])).rows;
  const loaded=[] as OfficeLetter[];
  for(const row of letters){const letter=await loadLetter(db,row);loaded.push(letter.owner.id===user.id?letter:{...letter,recipients:letter.recipients.filter(item=>item.id===user.id)})}
  const templates=user.role==="manager"?(await db.query("SELECT * FROM office_templates ORDER BY id")).rows.map(templateFrom):[];
  return {letters:loaded,templates,people:user.role==="manager"?await directory():[]};
}
export async function officeAction(user:Actor,input:Record<string,unknown>,images?:{keep:unknown;added:PreparedOfficeImage[]}){
  staff(user);
  const action=input.action,id=String(input.id||"");
  return tx(async client=>{
  if(action==="read"||action==="reply"){
    const letter=(await client.query<LetterRow>("SELECT * FROM office_letters WHERE id=$1 FOR UPDATE",[id])).rows[0];
    const recipient=letter?(await client.query<RecipientRow>("SELECT account_id,name,seen_at,reply,replied_at FROM office_letter_recipients WHERE letter_id=$1 AND account_id=$2 FOR UPDATE",[letter.id,user.id])).rows[0]:undefined;
    insist(letter?.state==="sent"&&recipient,"نامه در دسترس شما نیست");
    const now=new Date().toISOString();
    if(action==="reply"){
      insist(recipient.reply===null,"پاسخ قبلاً ثبت شده است");
      const reply=string(input.reply,4000,true);
      await client.query("UPDATE office_letter_recipients SET seen_at=COALESCE(seen_at,$3), reply=$4, replied_at=$5 WHERE letter_id=$1 AND account_id=$2",[letter.id,user.id,now,reply,now]);
      await notify(client,letter.owner_id,"پاسخ به نامه "+letter.number+" · "+letter.subject,"/office?letter="+letter.id);
    }else{
      await client.query("UPDATE office_letter_recipients SET seen_at=COALESCE(seen_at,$3) WHERE letter_id=$1 AND account_id=$2",[letter.id,user.id,now]);
    }
    return {id};
  }
  manager(user);
  if(action==="template"){
    const previous=id?(await client.query("SELECT * FROM office_templates WHERE id=$1 FOR UPDATE",[id])).rows[0]:undefined;
    insist(!id||previous&&previous.version===input.version,"قالب تغییر کرده یا موجود نیست");
    const template:OfficeTemplate={...content(input),id:previous?.id||randomUUID(),title:string(input.title,100,true),version:(previous?.version||0)+1,updated:new Date().toISOString()};
    await client.query(`INSERT INTO office_templates(id,title,subject,heading,body,footer,category,priority,kind,updated_at,version)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
      ON CONFLICT(id) DO UPDATE SET title=EXCLUDED.title,subject=EXCLUDED.subject,heading=EXCLUDED.heading,body=EXCLUDED.body,footer=EXCLUDED.footer,category=EXCLUDED.category,priority=EXCLUDED.priority,kind=EXCLUDED.kind,updated_at=EXCLUDED.updated_at,version=EXCLUDED.version`,
      [template.id,template.title,template.subject,template.heading,template.body,template.footer,template.category,template.priority,template.kind,template.updated,template.version]);
    return {id:template.id};
  }
  insist(action==="draft"||action==="send","عملیات نامه نامعتبر است");
  const old=id?await locked(client,id):undefined;
  insist(!id||old&&old.owner.id===user.id&&old.state==="draft"&&old.version===input.version,"پیش‌نویس در دسترس نیست یا تغییر کرده است");
  const ids=input.recipients;
  insist(Array.isArray(ids)&&ids.length<=1000,"فهرست گیرندگان معتبر نیست");
  const selected=new Set(ids),people=(await directory(client)).filter(person=>selected.has(person.id)&&person.id!==user.id);
  insist(people.length===selected.size&&(action==="draft"||people.length>0),"گیرنده معتبر انتخاب کنید");
  const now=new Date().toISOString(),letter:OfficeLetter={...content(input),id:old?.id||randomUUID(),owner:{id:user.id,name:user.name},recipients:people.map(({id,name})=>({id,name})),updated:now,state:action==="send"?"sent":"draft",version:(old?.version||0)+1};
  const previousImages=old?.attachments||[];
  const removed:string[]=[];
  const pending:{attachment:{id:string;name:string;size?:number};data:string}[]=[];
  if(images){
    const {keep,added}=images;
    insist(Array.isArray(keep)&&keep.length<=OFFICE_IMAGE_MAX_COUNT&&new Set(keep).size===keep.length&&keep.every(id=>previousImages.some(image=>image.id===id)),"فهرست پیوست‌های نامه معتبر نیست");
    insist(keep.length+added.length<=OFFICE_IMAGE_MAX_COUNT,"حداکثر پنج تصویر برای هر نامه مجاز است");
    removed.push(...previousImages.filter(image=>!keep.includes(image.id)).map(image=>image.id));
    const keptImages=previousImages.filter(image=>keep.includes(image.id));
    letter.attachments=keptImages;
    for(const image of added){
      const attachment={id:randomUUID(),name:image.name,size:image.size};
      pending.push({attachment,data:image.data});
      letter.attachments.push(attachment);
    }
  }else if(previousImages.length){letter.attachments=previousImages}
  if(action==="send"){
    await client.query("SELECT pg_advisory_xact_lock(7241086)");
    const counter=Number((await client.query("INSERT INTO office_counters(id,value) VALUES('last',1) ON CONFLICT(id) DO UPDATE SET value=office_counters.value+1 RETURNING value")).rows[0].value);
    letter.number="NX-"+String(counter).padStart(6,"0");
    letter.sent=now;
    for(const to of letter.recipients)await notify(client,to.id,"کارتابل اداری · "+letter.number+" · "+letter.subject,"/office?letter="+letter.id);
  }
  await client.query(`INSERT INTO office_letters(id,subject,heading,body,footer,category,priority,kind,owner_id,owner_name,state,updated_at,sent_at,number,version)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
    ON CONFLICT(id) DO UPDATE SET subject=EXCLUDED.subject,heading=EXCLUDED.heading,body=EXCLUDED.body,footer=EXCLUDED.footer,category=EXCLUDED.category,priority=EXCLUDED.priority,kind=EXCLUDED.kind,owner_id=EXCLUDED.owner_id,owner_name=EXCLUDED.owner_name,state=EXCLUDED.state,updated_at=EXCLUDED.updated_at,sent_at=EXCLUDED.sent_at,number=EXCLUDED.number,version=EXCLUDED.version`,
    [letter.id,letter.subject,letter.heading,letter.body,letter.footer,letter.category,letter.priority,letter.kind,letter.owner.id,letter.owner.name,letter.state,letter.updated,letter.sent??null,letter.number??null,letter.version]);
  if(removed.length)await client.query("DELETE FROM office_images WHERE letter_id=$1 AND id=ANY($2::text[])",[letter.id,removed]);
  if(pending.length){
    let position=Number((await client.query("SELECT COALESCE(max(position),-1)+1 AS next FROM office_images WHERE letter_id=$1",[letter.id])).rows[0].next);
    for(const {attachment,data} of pending){
      await client.query("INSERT INTO office_images(id,letter_id,position,name,size,data) VALUES($1,$2,$3,$4,$5,$6)",[attachment.id,letter.id,position++,attachment.name,attachment.size,data]);
    }
  }
  await client.query("DELETE FROM office_letter_recipients WHERE letter_id=$1",[letter.id]);
  for(const [position,recipient] of letter.recipients.entries()){
    await client.query("INSERT INTO office_letter_recipients(letter_id,position,account_id,name,seen_at,reply,replied_at) VALUES($1,$2,$3,$4,$5,$6,$7)",[letter.id,position,recipient.id,recipient.name,recipient.seen??null,recipient.reply??null,recipient.repliedAt??null]);
  }
  await event(client,"office-letter",letter.id,letter.version,{action,by:user.id,number:letter.number});
  return {id:letter.id};
})}
export async function officeImage(user:Actor,letterId:string,imageId:string){
  staff(user);
  const row=(await db.query(`SELECT image.data AS image
    FROM office_letters AS letter JOIN office_images AS image ON image.letter_id=letter.id AND image.id=$2
    WHERE letter.id=$1 AND (letter.owner_id=$3 OR (letter.state='sent' AND EXISTS(SELECT 1 FROM office_letter_recipients r WHERE r.letter_id=letter.id AND r.account_id=$3)))`,
    [letterId,imageId,user.id])).rows[0];
  return typeof row?.image==="string"?new Uint8Array(Buffer.from(row.image,"base64")):null;
}
