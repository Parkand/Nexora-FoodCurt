"use client";
import {CalendarDays, ChevronLeft, ChevronRight} from "lucide-react";
import {useRef,useState} from "react";
import {number} from "../shared/client";

export const solarMonths=["فروردین","اردیبهشت","خرداد","تیر","مرداد","شهریور","مهر","آبان","آذر","دی","بهمن","اسفند"];
export default function PersianMonthPicker({value,onPick}:{value:{year:number;month:number};onPick:(value:{year:number;month:number})=>void}){
  const panel=useRef<HTMLDetailsElement>(null);
  const [year,setYear]=useState(value.year);
  return <details className="duty-calendar task-month" ref={panel} onToggle={event=>{if(event.currentTarget.open)setYear(value.year);}} onKeyDown={event=>{if(event.key==="Escape"&&panel.current?.open){panel.current.open=false;panel.current.querySelector("summary")?.focus();}}}>
    <summary><CalendarDays size={18} aria-hidden="true"/> {solarMonths[value.month-1]} {number(value.year)}</summary>
    <div className="calendar-sheet task-month-sheet">
      <header><button type="button" aria-label="سال قبل" disabled={year<=1200} onClick={()=>setYear(year-1)}><ChevronRight size={16}/></button><b aria-live="polite">{number(year)}</b><button type="button" aria-label="سال بعد" disabled={year>=1600} onClick={()=>setYear(year+1)}><ChevronLeft size={16}/></button></header>
      <div className="task-month-grid">{solarMonths.map((name,index)=><button type="button" key={name} aria-pressed={value.year===year&&value.month===index+1} onClick={()=>{
        onPick({year,month:index+1});if(panel.current){panel.current.open=false;panel.current.querySelector("summary")?.focus();}
      }}>{name}</button>)}</div>
    </div>
  </details>;
}
