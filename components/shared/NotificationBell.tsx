"use client";
import {Bell} from "lucide-react";
import {useEffect,useState,useRef} from "react";
import {post,number} from "./client";
type Notice={id:string;message:string;href:string;at:string};
export default function NotificationBell({account}:{account:string}){
 const [rows,setRows]=useState<Notice[]>([]),[seen,mark]=useState(0),[status,inform]=useState("در حال دریافت اعلان‌ها…");
 const dialog=useRef<HTMLElement>(null),storage="nx-seen:"+account;
 useEffect(()=>{let live=true;mark(Number(localStorage.getItem(storage))||0);
 async function refresh(){try{const result=await post<Notice[]>("notices",{});if(!live)return;setRows(result);inform("");if(dialog.current?.matches(":popover-open")&&result.length){const latest=Number(result[0].id);mark(latest);localStorage.setItem(storage,String(latest))}}catch{if(live)inform("دریافت اعلان‌ها انجام نشد.")}}
 void refresh();const timer=setInterval(refresh,10000);return()=>{live=false;clearInterval(timer)}},[storage]);
 const unread=rows.filter(row=>Number(row.id)>seen).length;
 return <div className="head-widget"><button className="icon bell-button" aria-label={"اعلان‌ها، "+number(unread)+" خوانده‌نشده"} popoverTarget="nx-notices" onClick={()=>{if(rows.length){mark(Number(rows[0].id));localStorage.setItem(storage,String(rows[0].id))}}}><Bell size={19}/>{unread>0&&<b>{number(unread)}</b>}</button>
 <section ref={dialog} id="nx-notices" popover="auto" className="head-popup"><h3>اعلان‌های من</h3>{status&&<p role="status">{status}</p>}{rows.map(row=><a className="ticket notice-link" href={row.href} key={row.id}>{row.message}<small>{new Date(row.at).toLocaleString("fa-IR",{timeZone:"Asia/Tehran"})}</small></a>)}{!status&&!rows.length&&<p>اعلانی برای این حساب ثبت نشده است.</p>}</section></div>
}
