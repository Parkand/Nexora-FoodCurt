"use client";
import "./tasks.css";
import "./task-filters.css";
import Link from "next/link";
import {BellRing, CalendarDays, Search} from "lucide-react";
import {useRouter} from "next/navigation";
import {useState} from "react";
import ReviewButton from "./ReviewButton";
import PersianMonthPicker,{solarMonths} from "./PersianMonthPicker";
import TaskStaffPicker,{type StaffFilter} from "./TaskStaffPicker";
import ReportCalendar from "./ReportCalendar";
import {SolarDay} from "../shared/SolarField";
import ActionForm from "../shared/ActionForm";
import {msg,post,toast,number} from "../shared/client";
import {faDate} from "@/domain/calendar";
import {normalizeStaffName} from "@/domain/task-period";
import type {Duty} from "@/server/tasks";

const labels={pending:"در انتظار گزارش",done:"انجام شد",missed:"انجام نشد"};
const time=(value:string)=>new Date(value).toLocaleString("fa-IR",{timeZone:"Asia/Tehran"});
function Report({task,late}:{task:Duty;late:boolean}){
  const [done,mark]=useState(true);
  return <ActionForm label={late?"ثبت گزارش با تأخیر":"ثبت نتیجه نهایی"} submit={form=>post("task",{action:"report",id:task.id,status:done?"done":"missed",note:form.get("note")})}>
    <label><span><input type="checkbox" checked={done} onChange={event=>mark(event.target.checked)}/> انجام شد</span></label>
    <label>{done?"توضیحات (اختیاری)":"دلیل انجام نشدن (الزامی)"}<textarea name="note" required={!done} maxLength={2000}/></label>
  </ActionForm>;
}
function Reminder({task}:{task:Duty}){
  const router=useRouter(),[busy,setBusy]=useState(false);
  return <div className="spread"><button type="button" className="chip" disabled={busy} title="ارسال تلنگر" onClick={async()=>{
    setBusy(true);
    try{await post("task",{action:"remind",id:task.id});toast("تلنگر برای سالندار ارسال شد.");router.refresh();}
    catch(error){toast(msg(error),true);}finally{setBusy(false);}
  }}><BellRing size={16} aria-hidden="true"/> ارسال تلنگر</button>{task.remindedAt&&<small>آخرین تلنگر: {time(task.remindedAt)}</small>}</div>;
}
function MonthFilter({initial}:{initial:{year:number;month:number}}){
  const [value,setValue]=useState(initial);
  return <form action="/tasks" className="task-view"><input type="hidden" name="view" value="month"/><input type="hidden" name="month" value={`${value.year}-${String(value.month).padStart(2,"0")}`}/><PersianMonthPicker value={value} onPick={setValue}/><button className="chip task-control" type="submit">نمایش ماه</button></form>;
}
type Person={id:string;name:string};
export default function TaskBoard({manager,day,current,people,former,tasks,month}:{manager:boolean;day:string;current:string;people:Person[];former:Person[];tasks:Duty[];month:{year:number;month:number}|null}){
  const [filter,apply]=useState<StaffFilter>({person:"",query:""});
  const {person,query}=filter;
  const names=new Map([...people,...former].map(item=>[item.id,item.name]));
  const term=normalizeStaffName(query),matches=[...people,...former].filter(item=>normalizeStaffName(item.name).includes(term));
  const matched=new Set(matches.map(item=>item.id));
  const visible=tasks.filter(task=>(!person||task.assignee===person)&&(!term||matched.has(task.assignee)));
  const groups=new Map<string,Duty[]>();
  for(const task of visible){if(!groups.has(task.day))groups.set(task.day,[]);groups.get(task.day)!.push(task);}
  return <div className="stack task-board">
    {manager&&<details className="panel"><summary>＋ صدور وظیفه جدید</summary><ActionForm label="صدور و اطلاع به سالندار" submit={form=>post("task",{...Object.fromEntries(form),action:"assign"})}>
      <div className="field-grid"><label>مسئول انجام<select required name="assignee" defaultValue=""><option value="" disabled>انتخاب سالندار</option>{people.map(worker=><option key={worker.id} value={worker.id}>{worker.name}</option>)}</select></label><label>تاریخ انجام<SolarDay name="day" initial={day<current?current:day}/></label></div>
      <label>عنوان وظیفه<input required name="title" maxLength={140}/></label><label>دستور انجام<textarea name="instructions" maxLength={2000}/></label>
    </ActionForm></details>}
    <section className="panel task-filters">
      <div className="task-filter-heading"><div><small>برنامهٔ سالن و خدمات</small><h2>{month?`${solarMonths[month.month-1]} ${number(month.year)}`:faDate(day)}</h2></div>{manager&&<nav className="task-view task-tabs" aria-label="نمای وظایف"><Link className="chip" aria-current={!month?"page":undefined} href={`/tasks?day=${day}`}>روزانه</Link><Link className="chip" aria-current={month?"page":undefined} href="/tasks?view=month">ماهانه</Link></nav>}</div>
      <div className="task-toolbar">
        <div className="task-filter-field"><span><CalendarDays size={16} aria-hidden="true"/> {month?"ماه و سال شمسی":"روز برنامه"}</span>{month?<MonthFilter key={`${month.year}-${month.month}`} initial={month}/>:<ReportCalendar day={day} current={current}/>}</div>
        {manager&&<div className="task-filter-field"><span><Search size={16} aria-hidden="true"/> سالندار</span><TaskStaffPicker people={people} former={former} value={filter} onApply={apply}/></div>}
      </div>
      <ul className="task-metrics" aria-label="خلاصهٔ وظایف" aria-live="polite">{Object.entries(labels).map(([key,label])=><li key={key}><span className="task-metric-dot" data-status={key}/><span>{label}</span><strong>{number(visible.filter(task=>task.status===key).length)}</strong></li>)}</ul>
    </section>
    {[...groups].map(([date,items])=><section className="stack" key={date}>{month&&<h2 className="task-day">{faDate(date)}</h2>}<div className="duty-grid">{items.map(task=><article id={`duty-${task.id}`} className="panel" key={task.id}>
      <div className="duty-heading"><h2 title={task.title}>{task.title}</h2><b className="duty-status" data-status={task.status}>{task.status==="pending"&&task.day<current?"مهلت گذشته · بدون گزارش":labels[task.status]}</b></div>
      <small>مسئول: {names.get(task.assignee)??"سالندار"} · صادرکننده: {task.issuedBy}</small>
      {task.instructions&&<p>{task.instructions}</p>}{task.note&&<p>{task.status==="missed"?"علت انجام نشدن":"توضیحات"}: {task.note}</p>}
      {task.reported&&<small>زمان ثبت: {time(task.reported)}{task.reportedLate?" · با تأخیر":""}</small>}
      {manager&&task.status==="pending"&&task.day<=current&&<Reminder task={task}/>}
      {manager&&task.status!=="pending"?<ReviewButton id={task.id} reviewer={task.reviewer}/>:task.reviewed?<p>بررسی شد · {task.reviewer}</p>:null}
      {!manager&&task.day<=current&&task.status==="pending"&&<Report task={task} late={task.day<current}/>}
    </article>)}</div></section>)}
    {!visible.length&&<p className="empty">{term&&!matches.length?"سالنداری با این نام پیدا نشد.":term||person?"برای این سالندار در بازهٔ انتخاب‌شده وظیفه‌ای ثبت نشده است.":month?"برای این ماه وظیفه‌ای ثبت نشده است.":"برای این روز وظیفه‌ای ثبت نشده است."}</p>}
  </div>;
}
