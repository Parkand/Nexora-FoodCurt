import { randomUUID } from "node:crypto";
import { insist, mobile } from "../domain/rules";
import type { Actor, Stall } from "../domain/types";
import { tx, type Conn } from "./db";
import { listStalls, saveStall } from "./stalls";

async function inventory(client: Conn) {
  await client.query("SELECT pg_advisory_xact_lock(8270312)");
  const records = await listStalls(client, "update");
  const used = new Set(records.filter(stall=>!stall.archivedAt && stall.slot).map(stall=>stall.slot!));
  let next = 1;
  for(const stall of records) {
    if(stall.archivedAt || stall.slot) continue;
    while(used.has(next)) next++;
    stall.slot=next; used.add(next);
    await saveStall(client, stall);
  }
  const config=(await client.query("SELECT capacity FROM floors WHERE id='main'")).rows[0];
  const capacity=Math.max(config?.capacity ?? 0,...used);
  if(!config || config.capacity!==capacity) await client.query("INSERT INTO floors(id,capacity) VALUES('main',$1) ON CONFLICT(id) DO UPDATE SET capacity=EXCLUDED.capacity",[capacity]);
  return {capacity,records};
}
export const readRegistry=()=>tx(inventory);
export const setCapacity=(user:Actor,value:number)=>tx(client=>registryAction(client,user,{action:"registry:capacity",capacity:value}));
function field(value:unknown,max:number) {insist(typeof value==="string" && value.trim().length<=max,"اطلاعات پرونده معتبر نیست");return value.trim()}
function day(value:unknown) {const date=field(value,10);insist(/^\d{4}-\d{2}-\d{2}$/.test(date)&&Number.isFinite(Date.parse(date))&&new Date(date).toISOString().slice(0,10)===date,"تاریخ معتبر وارد کنید");return date}
export async function registryAction(client:Conn,user:Actor,input:Record<string,unknown>) {
  insist(user.role==="manager","تغییر پرونده و ظرفیت فقط در اختیار مدیر است");
  const {capacity,records}=await inventory(client);
  const action=input.action, current=records.filter(stall=>!stall.archivedAt);
  if(action==="registry:capacity"){
    const count=Number(input.capacity);
    insist(Number.isSafeInteger(count)&&count>=0&&count<=1000,"تعداد جایگاه باید بین صفر و هزار باشد");
    insist(current.every(stall=>stall.slot!<=count),"جایگاه پُر را نمی‌توان حذف کرد؛ ابتدا غرفه را منتقل یا بایگانی کنید");
    await client.query("INSERT INTO floors(id,capacity) VALUES('main',$1) ON CONFLICT(id) DO UPDATE SET capacity=EXCLUDED.capacity",[count]);return;
  }
  const creating=action==="registry:create",now=new Date().toISOString();
  const stall:Stall|undefined=creating?{id:randomUUID(),name:"",phone:"",members:[],notes:[]}:records.find(stall=>stall.id===input.id);
  insist(stall&&!stall.archivedAt,"پرونده فعال پیدا نشد");
  insist(creating || Number(input.version)===(stall.profileVersion??0),"پرونده تغییر کرده؛ صفحه را تازه کنید");
  if(action==="registry:archive"){
    const end=day(input.endedOn), reason=field(input.reason,500);
    insist(reason && end>=(stall.startedOn||"") && end<=now.slice(0,10),"علت و تاریخ پایان معتبر لازم است");
    stall.active=false;stall.archivedAt=now;stall.endedOn=end;
    for(const member of stall.members) if(!member.end) member.end=now;
    stall.notes.push({at:now,by:user.name,reason:"بایگانی: "+reason});
  } else {
    insist(creating||action==="registry:edit","عملیات پرونده نامعتبر است");
    const slot=Number(input.slot),name=field(input.name,100);
    insist(name&&Number.isInteger(slot)&&slot>=1&&slot<=capacity,"نام و جایگاه معتبر لازم است");
    insist(!current.some(item=>item.id!==stall.id&&item.slot===slot),"این جایگاه در اختیار غرفه دیگری است");
    insist(typeof input.active==="boolean","وضعیت نامعتبر است");
    const startedOn=day(input.startedOn);
    insist(startedOn<=now.slice(0,10),"تاریخ شروع نمی‌تواند در آینده باشد");
    const phone=field(input.phone,25);
    if(input.logo!==undefined){insist(typeof input.logo==="string"&&(!input.logo||/^\/api\/media\/[a-f0-9-]{36}$/.test(input.logo)),"لوگو نامعتبر است");stall.logo=input.logo}
    Object.assign(stall,{name,slot,active:input.active,category:field(input.category,100),operator:field(input.operator,120),contactName:field(input.contactName,120),phone:phone?mobile(phone):"",startedOn});
    const member=stall.members.findLast(item=>!item.end);
    const call=input.call===true,delivery=input.delivery===true;
    insist(call||!delivery,"عضویت ارسال به عضویت سفارش‌گیری نیاز دارد");
    if(!member||member.call!==call||member.delivery!==delivery){
      for(const previous of stall.members) if(!previous.end) previous.end=now;
      stall.members.push({start:now,end:null,call,delivery});
    }
    stall.notes.push({at:now,by:user.name,reason:(creating?"ثبت":"ویرایش")+" پرونده جایگاه "+slot});
  }
  stall.profileVersion=(stall.profileVersion??0)+1;
  await saveStall(client, stall);
}
