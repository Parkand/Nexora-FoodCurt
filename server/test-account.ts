import { testAccounts,testLanding } from "../domain/test-accounts";
import {isDemo,beginSession,logout} from "./session";
import {db} from "./db";
import {insist} from "../domain/rules";
export async function switchTestAccount(request:Request,id:unknown){
 const hostname=new URL(request.url).hostname;
 insist(isDemo()&&["localhost","127.0.0.1","[::1]"].includes(hostname),"تغییر حساب فقط در محیط آزمایشی محلی مجاز است");
 const target=testAccounts.find(account=>account.id===id);
 insist(target,"حساب آزمایشی معتبر نیست");
 if(target.role==="customer")await db.query("INSERT INTO accounts(id,data) VALUES($1,$2) ON CONFLICT DO NOTHING",[target.id,target]);
 const stored=(await db.query("SELECT data FROM accounts WHERE id=$1 AND password_hash IS NULL",[target.id])).rows[0]?.data;
 insist(stored?.role===target.role&&stored.stall===target.stall&&stored.phone===target.phone,"این حساب آزمایشی در دسترس نیست");
 await logout();await beginSession(target.id);return {path:testLanding[target.role]};
}
