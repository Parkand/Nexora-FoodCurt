"use client";
import {useRef,useState} from "react";
import {CalendarDays} from "lucide-react";
import {useRouter} from "next/navigation";
import {parts,faDate} from "@/domain/calendar";
const shift=(day:string,count:number)=>new Date(Date.parse(day)+count*86400000).toISOString().slice(0,10);
function monthStart(day:string){return shift(day,1-Number(parts(day).split("/")[2]))}
export default function ReportCalendar({day,current}:{day:string;current:string}){
 const router=useRouter(),panel=useRef<HTMLDetailsElement>(null),[start,setStart]=useState(monthStart(day));
 const next=monthStart(shift(start,32)),length=(Date.parse(next)-Date.parse(start))/86400000,offset=(new Date(start).getUTCDay()+1)%7;
 function choose(value:string){if(panel.current)panel.current.open=false;router.push("/tasks?day="+value,{scroll:false})}
 return <details ref={panel} className="duty-calendar" onToggle={event=>{if(event.currentTarget.open)setStart(monthStart(day))}}><summary><CalendarDays size={17}/> {faDate(day)} ▾</summary><div className="calendar-sheet"><header><button type="button" aria-label="ماه قبل" onClick={()=>setStart(monthStart(shift(start,-1)))}>→</button><b>{new Date(start).toLocaleDateString("fa-IR",{month:"long",year:"numeric",timeZone:"Asia/Tehran"})}</b><button type="button" aria-label="ماه بعد" onClick={()=>setStart(next)}>←</button></header><div className="calendar-days">{["ش","ی","د","س","چ","پ","ج"].map(text=><small key={text}>{text}</small>)}{Array.from({length:offset},(_,index)=><span key={"blank"+index}/>)}{Array.from({length},(_,index)=>{const value=shift(start,index);return <button key={value} type="button" aria-label={faDate(value)} aria-pressed={value===day} onClick={()=>choose(value)}>{(index+1).toLocaleString("fa-IR")}</button>})}</div><button type="button" onClick={()=>choose(current)}>رفتن به امروز</button></div></details>
}
