import { testAccounts,testLanding,serviceDemo } from "../domain/test-accounts";
import {isDemo,beginSession,logout} from "./session";
import {db} from "./db";
import {insist} from "../domain/rules";
export async function ensureServiceDemo(){if(isDemo())await db.query("INSERT INTO accounts(id,data) VALUES($1,$2) ON CONFLICT DO NOTHING",[serviceDemo.id,serviceDemo])}
export async function availableAccounts(request:Request){
 const hostname=new URL(request.url).hostname;
 insist(isDemo()&&["localhost","127.0.0.1","[::1]"].includes(hostname),"تغییر حساب فقط در محیط آزمایشی محلی مجاز است");
 await ensureServiceDemo();
 const stalls=await db.query("SELECT id,data->>'name' AS name FROM objects WHERE kind='stall' AND data->>'archivedAt' IS NULL ORDER BY (data->>'slot')::int NULLS LAST,id");
 return [...testAccounts.filter(account=>account.role!=="customer"),...stalls.rows.map((row):import("../domain/types").Actor=>({id:/^s[1-4]$/.test(row.id)?row.id:"demo:stall:"+row.id,stall:row.id,name:row.name,role:"stall"})),...testAccounts.filter(account=>account.role==="customer")];
}
export async function switchTestAccount(request:Request,id:unknown){
 const target=(await availableAccounts(request)).find(account=>account.id===id);
 insist(target,"حساب آزمایشی معتبر نیست");
 if(target.role==="customer"||target.role==="stall")await db.query("INSERT INTO accounts(id,data) VALUES($1,$2) ON CONFLICT(id) DO UPDATE SET data=jsonb_set(accounts.data,\'{name}\',excluded.data->\'name\') WHERE accounts.password_hash IS NULL AND accounts.data->>\'role\'=excluded.data->>\'role\' AND (accounts.data->>\'stall\') IS NOT DISTINCT FROM (excluded.data->>\'stall\') AND (accounts.data->>\'phone\') IS NOT DISTINCT FROM (excluded.data->>\'phone\')",[target.id,target]);
 const stored=(await db.query("SELECT data FROM accounts WHERE id=$1 AND password_hash IS NULL",[target.id])).rows[0]?.data;
 insist(stored?.role===target.role&&stored.stall===target.stall&&stored.phone===target.phone,"این حساب آزمایشی در دسترس نیست");
 await logout();await beginSession(target.id);return {path:testLanding[target.role]};
}
