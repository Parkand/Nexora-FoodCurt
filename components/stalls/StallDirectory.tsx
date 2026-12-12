"use client";
import Link from "next/link";
import {StallMark} from "./StallPicker";
import {SolarDay} from "../shared/SolarField";import {faDate} from "@/domain/calendar";
import {useState} from "react";
import type {Stall} from "@/domain/types";
import {post,number} from "../shared/client";
import ActionForm from "../shared/ActionForm";
import StallProfileForm from "./StallProfileForm";
export default function StallDirectory({capacity,records}:{capacity:number;records:Stall[]}){
 const [selection,select]=useState<number|null>(null);
 const current=records.filter(stall=>!stall.archivedAt);
 const occupied=new Map(current.filter(stall=>stall.slot).map(stall=>[stall.slot,stall]));
 const slots=Array.from({length:capacity},(_,index)=>index+1),archive=records.filter(stall=>stall.archivedAt);
 const filled=occupied.size,empty=Math.max(0,capacity-filled),rate=capacity?Math.round(filled/capacity*1000)/10:0;
 const active=current.filter(stall=>stall.active!==false).length,inactiveFilled=current.filter(stall=>stall.active===false&&stall.slot).length;
 const slot=selection&&selection<=capacity?selection:null,stall=slot?occupied.get(slot):undefined;
 const metrics:[string,string][] = [
  ["ظرفیت کل",number(capacity)],
  ["اشغال‌شده",number(filled)],
  ["خالی",number(empty)],
  ["نرخ اشغال",number(rate)+"٪"],
  ["غرفه‌های فعال",number(active)],
  ["جایگاه‌های اشغال‌شده توسط غرفهٔ غیرفعال",number(inactiveFilled)],
  ["پرونده‌های بایگانی‌شده",number(archive.length)],
 ];
 return <div className="stack"><div className="metric-grid">{metrics.map(([title,value])=><div className="panel" key={title}><small>{title}</small><h2>{value}</h2></div>)}</div>
 <p><small>غرفهٔ غیرفعال تا بایگانی‌نشدن، جایگاه خود را اشغال می‌کند. تعداد جایگاه‌ها در <Link href="/settings?section=capacity#capacity">تنظیمات مدیر</Link> قابل تغییر است.</small></p>
 <section className="panel"><h2>نقشه جایگاه‌ها</h2><p>برای ثبت یا ویرایش غرفه، شماره جایگاه را انتخاب کنید.</p><div className="slot-grid">{slots.map(value=>{const tenant=occupied.get(value);return <button className="slot-card" aria-pressed={value===slot} key={value} onClick={()=>select(value)}>{tenant&&<StallMark stall={tenant}/>}<small>جایگاه {number(value)}</small><b>{tenant?.name||"جایگاه خالی"}</b><span>{!tenant?"آماده واگذاری":tenant.active===false?"پُر · غیرفعال":"پُر · فعال"}</span></button>})}</div></section>
 {slot&&<div className="stack" key={slot+":"+(stall?.id||"new")+":"+(stall?.profileVersion||0)}><StallProfileForm slot={slot} stall={stall} available={slots.filter(value=>value===slot||!occupied.has(value))}/>{stall&&<details className="panel"><summary>پایان همکاری و بایگانی غرفه</summary><ActionForm label="بایگانی پرونده و آزاد کردن جایگاه" submit={form=>post("manage",{...Object.fromEntries(form),action:"registry:archive",id:stall.id,version:stall.profileVersion??0})}><p>فاکتورها و تسویه‌های قبلی به نام همین غرفه باقی می‌مانند.</p><label>تاریخ پایان همکاری (شمسی)<SolarDay name="endedOn" initial={new Date().toISOString().slice(0,10)}/></label><label>دلیل پایان همکاری<textarea name="reason" required maxLength={500}/></label><label><span><input type="checkbox" required/> آزاد شدن جایگاه را تأیید می‌کنم.</span></label></ActionForm></details>}</div>}
 <details className="panel"><summary>پرونده‌های بایگانی‌شده ({number(archive.length)})</summary>{archive.map(item=><article className="ticket" key={item.id}><b>{item.name} · جایگاه {number(item.slot||0)}</b><p>{[item.category,item.operator,item.contactName,item.phone].filter(Boolean).join(" · ")}</p><small>شروع: {faDate(item.startedOn||item.members[0]?.start)} · پایان: {faDate(item.endedOn)} · {item.notes.at(-1)?.reason}</small></article>)}{!archive.length&&<p>هنوز پرونده‌ای بایگانی نشده است.</p>}</details></div>;
}
