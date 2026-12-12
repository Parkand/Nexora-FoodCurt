import {randomUUID} from "node:crypto";
import {db,tx,put} from "./db";
import {insist} from "../domain/rules";
import type {Actor} from "../domain/types";
import {notify} from "./notify";
export type Duty={id:string;assignee:string;day:string;title:string;instructions:string;status:"pending"|"done"|"missed";issuedBy:string;created:string;note?:string;reported?:string;reviewer?:string;reviewed?:string};
export const today=()=>new Date().toLocaleDateString("sv-SE",{timeZone:"Asia/Tehran"});
export function validDay(day:string){return /^\d{4}-\d{2}-\d{2}$/.test(day)&&Number.isFinite(Date.parse(day))&&new Date(day).toISOString().slice(0,10)===day}
export async function duties(user:Actor,day:string){insist(["service","manager"].includes(user.role)&&validDay(day),"دسترسی یا تاریخ نامعتبر");return (await db.query("SELECT data FROM objects WHERE kind='service-task' AND data->>'day'=$1 AND ($2::boolean OR data->>'assignee'=$3) ORDER BY data->>'created'",[day,user.role==="manager",user.id])).rows.map(row=>row.data as Duty)}
export async function taskAction(user:Actor,input:Record<string,unknown>){return tx(async client=>{
 if(input.action==="assign"){
 insist(user.role==="manager","فقط مدیر می‌تواند وظیفه صادر کند");
 const title=String(input.title||"").trim(),instructions=String(input.instructions||"").trim(),day=String(input.day||""),assignee=String(input.assignee||"");
 insist(title.length>0&&title.length<=140&&instructions.length<=2000&&validDay(day)&&day>=today(),"عنوان یا تاریخ انجام معتبر نیست");
 insist((await client.query("SELECT 1 FROM accounts WHERE id=$1 AND data->>'role'='service' AND COALESCE(data->>'disabledAt','')='' FOR SHARE",[assignee])).rowCount,"سالندار یافت نشد");
 const task:Duty={id:randomUUID(),title,instructions,day,assignee,status:"pending",issuedBy:user.name,created:new Date().toISOString()};
 await put(client,"service-task",task.id,task);await notify(client,assignee,"وظیفه جدید: "+title,"/tasks?day="+day+"#duty-"+task.id);return {ok:true};
 }
 const id=String(input.id||""),task=(await client.query("SELECT data FROM objects WHERE kind='service-task' AND id=$1 FOR UPDATE",[id])).rows[0]?.data as Duty|undefined;
 insist(task,"وظیفه یافت نشد");
 if(input.action==="review"){insist(user.role==="manager"&&task.status!=="pending"&&!task.reviewed,"گزارش قابل بررسی نیست");task.reviewer=user.name;task.reviewed=new Date().toISOString()}
 else{insist(input.action==="report"&&user.role==="service"&&task.assignee===user.id&&task.day===today()&&task.status==="pending","ثبت نتیجه این وظیفه مجاز نیست");
 const note=String(input.note||"").trim();insist((input.status==="done"||input.status==="missed")&&note.length<=2000&&(input.status==="done"||note.length>0),"برای کار انجام‌نشده دلیل وارد کنید");task.status=input.status;task.note=note;task.reported=new Date().toISOString()}
 await put(client,"service-task",id,task);return {ok:true,reviewer:task.reviewer}
})}
