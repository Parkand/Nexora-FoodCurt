"use client";
import {StallMark} from "./StallPicker";
import {SolarDay} from "../shared/SolarField";import {faDate} from "@/domain/calendar";
import {useState} from "react";
import type {Stall} from "@/domain/types";
import {post,number} from "../shared/client";
import ActionForm from "../shared/ActionForm";
import StallProfileForm from "./StallProfileForm";
export default function StallDirectory({capacity,records}:{capacity:number;records:Stall[]}){
 const [selection,select]=useState<number|null>(null);
 const occupied=new Map(records.filter(stall=>!stall.archivedAt).map(stall=>[stall.slot,stall]));
 const slots=Array.from({length:capacity},(_,index)=>index+1),archive=records.filter(stall=>stall.archivedAt);
 const slot=selection&&selection<=capacity?selection:null,stall=slot?occupied.get(slot):undefined;
 return <div className="stack"><div className="tiles">{[["کل جایگاه‌ها",capacity],["پُر",occupied.size],["خالی",capacity-occupied.size]].map(([title,value])=><div className="panel" key={title}><small>{title}</small><h2>{number(Number(value))}</h2></div>)}</div>
 <details className="panel" open={!capacity||undefined}><summary>تنظیم تعداد جایگاه‌های فودکورت</summary><ActionForm label="ذخیره ظرفیت مجموعه" submit={form=>post("manage",{action:"registry:capacity",capacity:Number(form.get("capacity"))})}><label>تعداد جایگاه فیزیکی<input type="number" name="capacity" min="0" max="1000" required defaultValue={capacity}/></label></ActionForm></details>
 <section className="panel"><h2>نقشه جایگاه‌ها</h2><p>برای ثبت یا ویرایش غرفه، شماره جایگاه را انتخاب کنید.</p><div className="slot-grid">{slots.map(value=>{const tenant=occupied.get(value);return <button className="slot-card" aria-pressed={value===slot} key={value} onClick={()=>select(value)}>{tenant&&<StallMark stall={tenant}/>}<small>جایگاه {number(value)}</small><b>{tenant?.name||"جایگاه خالی"}</b><span>{!tenant?"آماده واگذاری":tenant.active===false?"پُر · غیرفعال":"پُر · فعال"}</span></button>})}</div></section>
 {slot&&<div className="stack" key={slot+":"+(stall?.id||"new")+":"+(stall?.profileVersion||0)}><StallProfileForm slot={slot} stall={stall} available={slots.filter(value=>value===slot||!occupied.has(value))}/>{stall&&<details className="panel"><summary>پایان همکاری و بایگانی غرفه</summary><ActionForm label="بایگانی پرونده و آزاد کردن جایگاه" submit={form=>post("manage",{...Object.fromEntries(form),action:"registry:archive",id:stall.id,version:stall.profileVersion??0})}><p>فیش‌ها و تسویه‌های قبلی به نام همین غرفه باقی می‌مانند.</p><label>تاریخ پایان همکاری (شمسی)<SolarDay name="endedOn" initial={new Date().toISOString().slice(0,10)}/></label><label>دلیل پایان همکاری<textarea name="reason" required maxLength={500}/></label><label><span><input type="checkbox" required/> آزاد شدن جایگاه را تأیید می‌کنم.</span></label></ActionForm></details>}</div>}
 <details className="panel"><summary>پرونده‌های بایگانی‌شده ({number(archive.length)})</summary>{archive.map(item=><article className="ticket" key={item.id}><b>{item.name} · جایگاه {number(item.slot||0)}</b><p>{[item.category,item.operator,item.contactName,item.phone].filter(Boolean).join(" · ")}</p><small>شروع: {faDate(item.startedOn||item.members[0]?.start)} · پایان: {faDate(item.endedOn)} · {item.notes.at(-1)?.reason}</small></article>)}{!archive.length&&<p>هنوز پرونده‌ای بایگانی نشده است.</p>}</details></div>;
}
