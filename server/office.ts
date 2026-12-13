import {notify} from "./notify";
import {randomUUID} from "node:crypto";
import {db,tx,put,objects,event,type Conn} from "./db";
import type {Actor} from "../domain/types";
import {insist} from "../domain/rules";
import {staffRoles,OFFICE_IMAGE_MAX_COUNT,type LetterContent,type OfficeLetter,type OfficeTemplate,type Addressee} from "../domain/office";
import type {PreparedOfficeImage} from "./office-images";
function staff(user:Actor){insist(staffRoles.some(role=>role===user.role),"کارتابل فقط برای همکاران است")}
function manager(user:Actor){insist(user.role==="manager","این اقدام فقط برای مدیر مجاز است")}
function string(value:unknown,max:number,required=false){insist(typeof value==="string"&&value.trim().length<=max&&(!required||value.trim()),"یکی از فیلدهای نامه خالی یا بیش از حد طولانی است");return value.trim()}
function content(input:Record<string,unknown>):LetterContent{insist(["letter","request"].includes(String(input.kind))&&["normal","urgent"].includes(String(input.priority)),"نوع یا اولویت نامعتبر");return {subject:string(input.subject,180,true),heading:string(input.heading,600),body:string(input.body,16000,true),footer:string(input.footer,800),category:string(input.category,80,true),priority:input.priority as LetterContent["priority"],kind:input.kind as LetterContent["kind"]}}
async function locked<T>(client:Conn,kind:string,id:string){return (await client.query("SELECT data FROM objects WHERE kind=$1 AND id=$2 FOR UPDATE",[kind,id])).rows[0]?.data as T|undefined}
async function directory(client:Pick<Conn,"query">=db){return (await client.query("SELECT a.id,a.data->>'name' AS name,a.data->>'role' AS role,s.data->>'logo' AS logo,s.data->>'name' AS brand FROM accounts a LEFT JOIN objects s ON s.kind='stall' AND s.id=a.data->>'stall' WHERE a.data->>'role'=ANY($1) ORDER BY a.data->>'name'",[staffRoles])).rows as (Addressee&{role:Actor["role"]})[]}
export async function mailbox(user:Actor){staff(user);const rows=(await db.query("SELECT data FROM objects WHERE kind='office-letter' AND (data->'owner'->>'id'=$1 OR (data->>'state'='sent' AND data->'recipients' @> $2::jsonb)) ORDER BY data->>'updated' DESC",[user.id,JSON.stringify([{id:user.id}])])).rows.map(row=>row.data as OfficeLetter);return {letters:rows.map(letter=>letter.owner.id===user.id?letter:{...letter,recipients:letter.recipients.filter(item=>item.id===user.id)}),templates:user.role==="manager"?await objects<OfficeTemplate>("office-template"):[],people:user.role==="manager"?await directory():[]}}
export async function officeAction(user:Actor,input:Record<string,unknown>,images?:{keep:unknown;added:PreparedOfficeImage[]}){staff(user);const action=input.action,id=String(input.id||"");return tx(async client=>{
 if(action==="read"||action==="reply"){const letter=await locked<OfficeLetter>(client,"office-letter",id);const recipient=letter?.recipients.find(item=>item.id===user.id);insist(letter?.state==="sent"&&recipient,"نامه در دسترس شما نیست");recipient.seen??=new Date().toISOString();if(action==="reply"){insist(!recipient.reply,"پاسخ قبلاً ثبت شده است");recipient.reply=string(input.reply,4000,true);recipient.repliedAt=new Date().toISOString();await notify(client,letter.owner.id,"پاسخ به نامه "+letter.number+" · "+letter.subject,"/office?letter="+letter.id)}await put(client,"office-letter",id,letter);return {id}}
 manager(user);
 if(action==="template"){const previous=id?await locked<OfficeTemplate>(client,"office-template",id):undefined;insist(!id||previous&&previous.version===input.version,"قالب تغییر کرده یا موجود نیست");const template:OfficeTemplate={...content(input),id:previous?.id||randomUUID(),title:string(input.title,100,true),version:(previous?.version||0)+1,updated:new Date().toISOString()};await put(client,"office-template",template.id,template);return {id:template.id}}
 insist(action==="draft"||action==="send","عملیات نامه نامعتبر است");const old=id?await locked<OfficeLetter>(client,"office-letter",id):undefined;insist(!id||old&&old.owner.id===user.id&&old.state==="draft"&&old.version===input.version,"پیش‌نویس در دسترس نیست یا تغییر کرده است");
 const ids=input.recipients;insist(Array.isArray(ids)&&ids.length<=1000,"فهرست گیرندگان معتبر نیست");const selected=new Set(ids),people=(await directory(client)).filter(person=>selected.has(person.id)&&person.id!==user.id);insist(people.length===selected.size&&(action==="draft"||people.length>0),"گیرنده معتبر انتخاب کنید");const now=new Date().toISOString(),letter:OfficeLetter={...content(input),id:old?.id||randomUUID(),owner:{id:user.id,name:user.name},recipients:people.map(({id,name})=>({id,name})),updated:now,state:action==="send"?"sent":"draft",version:(old?.version||0)+1};
 const previousImages=old?.attachments||[];
 if(images){
  const {keep,added}=images;
  insist(Array.isArray(keep)&&keep.length<=OFFICE_IMAGE_MAX_COUNT&&new Set(keep).size===keep.length&&keep.every(id=>previousImages.some(image=>image.id===id)),"فهرست پیوست‌های نامه معتبر نیست");
  insist(keep.length+added.length<=OFFICE_IMAGE_MAX_COUNT,"حداکثر پنج تصویر برای هر نامه مجاز است");
  letter.attachments=previousImages.filter(image=>keep.includes(image.id));
  for(const image of added){
   const attachment={id:randomUUID(),name:image.name,size:image.size};
   await put(client,"office-image",attachment.id,{letterId:letter.id,data:image.data});
   letter.attachments.push(attachment);
  }
  const removed=previousImages.filter(image=>!keep.includes(image.id)).map(image=>image.id);
  if(removed.length)await client.query("DELETE FROM objects WHERE kind='office-image' AND id=ANY($1::text[]) AND data->>'letterId'=$2",[removed,letter.id]);
 }else if(previousImages.length){letter.attachments=previousImages}
 if(action==="send"){await client.query("SELECT pg_advisory_xact_lock(7241086)");const counter=(await client.query("INSERT INTO objects VALUES('office-counter','last','1'::jsonb) ON CONFLICT(kind,id) DO UPDATE SET data=to_jsonb((objects.data::text)::int+1) RETURNING data")).rows[0].data;letter.number="NX-"+String(counter).padStart(6,"0");letter.sent=now;for(const to of letter.recipients)await notify(client,to.id,"کارتابل اداری · "+letter.number+" · "+letter.subject,"/office?letter="+letter.id)}
 await put(client,"office-letter",letter.id,letter);await event(client,"office-letter",letter.id,letter.version,{action,by:user.id,number:letter.number});return {id:letter.id}
})}

export async function officeImage(user:Actor,letterId:string,imageId:string){
 staff(user);
 const row=(await db.query(`SELECT image.data->>'data' AS image
 FROM objects AS letter JOIN objects AS image ON image.kind='office-image' AND image.id=$2 AND image.data->>'letterId'=letter.id
 WHERE letter.kind='office-letter' AND letter.id=$1 AND letter.data->'attachments' @> $3::jsonb
 AND (letter.data->'owner'->>'id'=$4 OR (letter.data->>'state'='sent' AND letter.data->'recipients' @> $5::jsonb))`,
 [letterId,imageId,JSON.stringify([{id:imageId}]),user.id,JSON.stringify([{id:user.id}])])).rows[0];
 return typeof row?.image==="string" ? new Uint8Array(Buffer.from(row.image,"base64")) : null;
}
