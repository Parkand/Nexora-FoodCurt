import {randomUUID} from "node:crypto";
import {db,tx,type Conn} from "./db";
import {insist} from "../domain/rules";
import type {Actor} from "../domain/types";
import {notify} from "./notify";
import {reminderInterval} from "../domain/task-period";
export type Duty={id:string;assignee:string;day:string;title:string;instructions:string;status:"pending"|"done"|"missed";issuedBy:string;created:string;note?:string;reported?:string;reviewer?:string;reviewed?:string;remindedAt?:string;reportedLate?:boolean};
type TaskRow={id:string;assignee:string;day:string;title:string;instructions:string;status:"pending"|"done"|"missed";issued_by:string;created_at:Date;note:string|null;reported_at:Date|null;reported_late:boolean|null;reviewer:string|null;reviewed_at:Date|null;reminded_at:Date|null};
const iso=(value:Date|string)=>value instanceof Date?value.toISOString():new Date(value).toISOString();
function duty(row:TaskRow):Duty{
  return {
    id:row.id,assignee:row.assignee,day:row.day,title:row.title,instructions:row.instructions,status:row.status,
    issuedBy:row.issued_by,created:iso(row.created_at),
    ...(row.note!==null?{note:row.note}:{}),
    ...(row.reported_at?{reported:iso(row.reported_at)}:{}),
    ...(row.reviewer!==null?{reviewer:row.reviewer}:{}),
    ...(row.reviewed_at?{reviewed:iso(row.reviewed_at)}:{}),
    ...(row.reminded_at?{remindedAt:iso(row.reminded_at)}:{}),
    ...(row.reported_late!==null?{reportedLate:row.reported_late}:{}),
  };
}
export const today=()=>new Date().toLocaleDateString("sv-SE",{timeZone:"Asia/Tehran"});
export function validDay(day:string){return /^\d{4}-\d{2}-\d{2}$/.test(day)&&Number.isFinite(Date.parse(day))&&new Date(day).toISOString().slice(0,10)===day}
export async function duties(user:Actor,from:string,until?:string){
  insist(["service","manager"].includes(user.role)&&validDay(from)&&(!until||validDay(until)&&until>from),"دسترسی یا تاریخ نامعتبر");
  const rows=(await db.query<TaskRow>(`SELECT * FROM service_tasks
    WHERE (CASE WHEN $2::text IS NULL THEN day=$1 ELSE day>=$1 AND day<$2 END)
      AND ($3::boolean OR assignee=$4)
    ORDER BY day, created_at, id`,[from,until??null,user.role==="manager",user.id])).rows;
  return rows.map(duty);
}
export async function taskAction(user:Actor,input:Record<string,unknown>){return tx(async client=>{
  if(input.action==="assign"){
    insist(user.role==="manager","فقط مدیر می‌تواند وظیفه صادر کند");
    const title=String(input.title||"").trim(),instructions=String(input.instructions||"").trim(),day=String(input.day||""),assignee=String(input.assignee||"");
    insist(title.length>0&&title.length<=140&&instructions.length<=2000&&validDay(day)&&day>=today(),"عنوان یا تاریخ انجام معتبر نیست");
    insist((await client.query("SELECT 1 FROM accounts WHERE id=$1 AND data->>'role'='service' AND COALESCE(data->>'disabledAt','')='' FOR SHARE",[assignee])).rowCount,"سالندار یافت نشد");
    const task:Duty={id:randomUUID(),title,instructions,day,assignee,status:"pending",issuedBy:user.name,created:new Date().toISOString()};
    await saveTask(client,task);
    await notify(client,assignee,"وظیفه جدید: "+title,"/tasks?day="+day+"#duty-"+task.id);
    return {ok:true};
  }
  const id=String(input.id||""),row=(await client.query<TaskRow>("SELECT * FROM service_tasks WHERE id=$1 FOR UPDATE",[id])).rows[0],task=row?duty(row):undefined;
  insist(task,"وظیفه یافت نشد");
  if(input.action==="remind"){
    insist(user.role==="manager"&&task.status==="pending"&&task.day<=today(),"تلنگر فقط برای وظیفهٔ موعدرسیدهٔ بدون گزارش مجاز است");
    const now=Date.now();
    insist(!task.remindedAt||now-Date.parse(task.remindedAt)>=reminderInterval,"از آخرین تلنگر هنوز ۱۵ دقیقه نگذشته است");
    insist((await client.query("SELECT 1 FROM accounts WHERE id=$1 AND data->>'role'='service' AND COALESCE(data->>'disabledAt','')=''",[task.assignee])).rowCount,"حساب سالندار فعال نیست");
    task.remindedAt=new Date(now).toISOString();
    await notify(client,task.assignee,"یادآوری ثبت گزارش: "+task.title,"/tasks?day="+task.day+"#duty-"+task.id);
  } else if(input.action==="review"){insist(user.role==="manager"&&task.status!=="pending"&&!task.reviewed,"گزارش قابل بررسی نیست");task.reviewer=user.name;task.reviewed=new Date().toISOString()}
  else{insist(input.action==="report"&&user.role==="service"&&task.assignee===user.id&&task.day<=today()&&task.status==="pending","ثبت نتیجه این وظیفه مجاز نیست");
    const note=String(input.note||"").trim();insist((input.status==="done"||input.status==="missed")&&note.length<=2000&&(input.status==="done"||note.length>0),"برای کار انجام‌نشده دلیل وارد کنید");task.status=input.status as Duty["status"];task.note=note;task.reported=new Date().toISOString();task.reportedLate=task.day<today()}
  await saveTask(client,task);
  return {ok:true,reviewer:task.reviewer};
})}
async function saveTask(client:Conn,task:Duty){
  await client.query(`INSERT INTO service_tasks(id,assignee,day,title,instructions,status,issued_by,created_at,note,reported_at,reported_late,reviewer,reviewed_at,reminded_at)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
    ON CONFLICT(id) DO UPDATE SET assignee=EXCLUDED.assignee,day=EXCLUDED.day,title=EXCLUDED.title,instructions=EXCLUDED.instructions,status=EXCLUDED.status,issued_by=EXCLUDED.issued_by,created_at=EXCLUDED.created_at,note=EXCLUDED.note,reported_at=EXCLUDED.reported_at,reported_late=EXCLUDED.reported_late,reviewer=EXCLUDED.reviewer,reviewed_at=EXCLUDED.reviewed_at,reminded_at=EXCLUDED.reminded_at`,
    [task.id,task.assignee,task.day,task.title,task.instructions,task.status,task.issuedBy,task.created,
     task.note??null,task.reported??null,task.reportedLate??null,task.reviewer??null,task.reviewed??null,task.remindedAt??null]);
}
