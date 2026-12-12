import {requireRole} from "@/server/workspace";
import {duties,today,validDay} from "@/server/tasks";
import {db} from "@/server/db";
import {ensureServiceDemo} from "@/server/test-account";
import TaskBoard from "@/components/tasks/TaskBoard";
import Title from "@/components/shared/PageTitle";
export default async function Page({searchParams}:{searchParams:Promise<{day?:string}>}){
 const user=await requireRole(["manager","service"]),manager=user.role==="manager",requested=(await searchParams).day||"",current=today(),day=validDay(requested)?requested:current;
 if(manager)await ensureServiceDemo();
 const people=manager?(await db.query("SELECT id,data->>'name' AS name FROM accounts WHERE data->>'role'='service' AND COALESCE(data->>'disabledAt','')='' ORDER BY name")).rows.map(row=>({id:String(row.id),name:String(row.name)})):[{id:user.id,name:user.name}];
 return <><Title tag="SERVICE DESK" title="وظایف سالن و خدمات" description={manager?"صدور برنامه روزانه و بررسی نتیجه کار کارکنان":"برنامه روزانه شما و ثبت نتیجه کار"}/><TaskBoard {...{manager,day,current,people}} tasks={await duties(user,day)}/></>
}
