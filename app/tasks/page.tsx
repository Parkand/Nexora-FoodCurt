import {requireRole} from "@/server/workspace";
import {duties,today,validDay} from "@/server/tasks";
import {currentTaskMonth,taskMonth} from "@/domain/task-period";
import {db} from "@/server/db";
import {ensureServiceDemo} from "@/server/test-account";
import TaskBoard from "@/components/tasks/TaskBoard";
import Title from "@/components/shared/PageTitle";
export default async function Page({searchParams}:{searchParams:Promise<{day?:string; month?:string; view?:string}>}){
 const params=await searchParams;
 const user=await requireRole(["manager","service"]),manager=user.role==="manager",requested=typeof params.day==="string"?params.day:"",current=today(),day=validDay(requested)?requested:current;
 const monthly=manager&&params.view==="month";
 const range=monthly?(taskMonth(typeof params.month==="string"?params.month:"")??taskMonth(currentTaskMonth(current))):null;
 if(manager)await ensureServiceDemo();
 const people=manager?(await db.query("SELECT id,data->>'name' AS name FROM accounts WHERE data->>'role'='service' AND COALESCE(data->>'disabledAt','')='' ORDER BY name")).rows.map(row=>({id:String(row.id),name:String(row.name)})):[{id:user.id,name:user.name}];
 const tasks=await duties(user,range?.start??day,range?.end);
 const ids=[...new Set(tasks.map(task=>task.assignee))].filter(id=>!people.some(person=>person.id===id));
 const former=manager&&ids.length?(await db.query("SELECT id,data->>'name' AS name FROM accounts WHERE id=ANY($1::text[])",[ids])).rows.map(row=>({id:String(row.id),name:String(row.name)})):[];
 return <><Title tag="SERVICE DESK" title="وظایف سالن و خدمات" description={manager?"صدور وظیفه و بررسی گزارش‌های روزانه و ماهانه":"برنامه روزانه شما و ثبت نتیجه کار"}/><TaskBoard {...{manager,day,current,people,former,tasks}} month={range?{year:range.year,month:range.month}:null}/></>
}
