import {db} from "./db";
import { quoteIsOpen } from "../domain/order-policy";
import type {Order} from "../domain/types";
type Snapshot=Pick<Order,"code"|"dispatch"|"created"|"hold"|"paid"|"method"|"mode"|"quoteUntil"> & {review:boolean;stalls:string[]};
export async function dashboard(period:string){
 const week=period==="week",yesterday=period==="yesterday",now=Date.now();
 const day=new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Tehran"}).format(now);
 const midnight=Date.parse(day+"T00:00:00+03:30"),start=midnight-(week?6:yesterday?1:0)*86400000,end=yesterday?midnight:now+1;
 const step=week?86400000:3600000;
 const [orders,registry]=await Promise.all([db.query<Snapshot>(`SELECT data->>'code' AS code,data->>'dispatch' AS dispatch,data->>'created' AS created,data->>'hold' AS hold,(data->>'paid')::boolean AS paid,data->>'method' AS method,data->>'mode' AS mode,data->>'quoteUntil' AS "quoteUntil",EXISTS(SELECT 1 FROM jsonb_array_elements(data->'tickets') ticket WHERE ticket->>'state'='review') AS review,ARRAY(SELECT DISTINCT ticket->>'stall' FROM jsonb_array_elements(data->'tickets') ticket) AS stalls FROM orders WHERE data->>'created'>=$1 AND data->>'created'<$2 ORDER BY data->>'created'`,[new Date(start).toISOString(),new Date(end).toISOString()]),db.query("SELECT id,data->>'name' AS name,data->>'logo' AS logo FROM objects WHERE kind='stall'")]);
 const bins=Array.from({length:Math.max(1,Math.ceil((end-start)/step))},(_,index)=>({label:new Date(start+index*step).toLocaleString("fa-IR",week?{timeZone:"Asia/Tehran",weekday:"short"}:{timeZone:"Asia/Tehran",hour:"2-digit",minute:"2-digit",hour12:false}),values:[0,0,0,0]}));
 const alerts:{code:string;reason:string;age:number}[]=[], counts=new Map<string,number>(),states=[0,0,0,0];
 for(const order of orders.rows){const bin=bins[Math.floor((Date.parse(order.created)-start)/step)];bin.values[0]++;
 const delivery=order.mode==="delivery",sent=order.dispatch==="delivered",route=order.dispatch==="route",closed=["cancelled","unclaimed","returned"].includes(order.dispatch);
 if(delivery){states[sent?0:route?1:closed?3:2]++;if(sent){bin.values[1]++;for(const id of order.stalls)counts.set(id,(counts.get(id)||0)+1)}if(route)bin.values[2]++}
 const reason=order.hold?"توقف شروع پخت":order.review&&!quoteIsOpen(order.quoteUntil,now)?"تأخیر در تأیید غرفه":!order.paid&&order.method==="gateway"?"پرداخت تأییدنشده":"";
 if(!closed&&!sent&&reason){alerts.push({code:order.code,reason,age:Math.floor((now-Date.parse(order.created))/60000)});bin.values[3]++}}
 const stalls=registry.rows.map(row=>({id:String(row.id),name:String(row.name),logo:row.logo as string|null,count:counts.get(row.id)||0})).sort((left,right)=>right.count-left.count||left.name.localeCompare(right.name,"fa"));
 return {bins,alerts,stalls,states,metrics:[orders.rows.length,states[0],states[1],alerts.length]};
}
