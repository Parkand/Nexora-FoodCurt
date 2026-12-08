"use client";
import "./tasks.css";
import TaskPeople from "./TaskPeople";
import ReportCalendar from "./ReportCalendar";
import {useState} from "react";
import {SolarDay} from "../shared/SolarField";
import ActionForm from "../shared/ActionForm";
import {post} from "../shared/client";
import {faDate} from "@/domain/calendar";
import type {Duty} from "@/server/tasks";
const labels={pending:"در انتظار گزارش",done:"انجام شد",missed:"انجام نشد"};
function Report({id}:{id:string}){const [done,mark]=useState(true);return <ActionForm label="ثبت نتیجه نهایی" submit={form=>post("task",{action:"report",id,status:done?"done":"missed",note:form.get("note")})}><label><span><input type="checkbox" checked={done} onChange={event=>mark(event.target.checked)}/> انجام شد</span></label><label>{done?"توضیحات (اختیاری)":"دلیل انجام نشدن (الزامی)"}<textarea name="note" required={!done} maxLength={2000}/></label></ActionForm>}
export default function TaskBoard({manager,day,current,people,tasks}:{manager:boolean;day:string;current:string;people:{id:string;name:string}[];tasks:Duty[]}){
 const [person,select]=useState(""),visible=tasks.filter(task=>!person||task.assignee===person);
 return <div className="stack">{manager&&<details className="panel"><summary>＋ صدور وظیفه جدید</summary><ActionForm label="صدور و اطلاع به سالندار" submit={form=>post("task",{...Object.fromEntries(form),action:"assign"})}><div className="field-grid"><label>مسئول انجام<select required name="assignee">{people.map(worker=><option key={worker.id} value={worker.id}>{worker.name}</option>)}</select></label><label>تاریخ انجام<SolarDay name="day" initial={day<current?current:day}/></label></div><label>عنوان وظیفه<input required name="title" maxLength={140}/></label><label>دستور انجام<textarea name="instructions" maxLength={2000}/></label></ActionForm></details>}
 <section className="panel"><h2>برنامه {faDate(day)}</h2><ReportCalendar day={day} current={current}/>{manager&&<TaskPeople people={people} value={person} onChange={select}/>}<p>{Object.entries(labels).map(([key,label])=>label+"‌: "+visible.filter(task=>task.status===key).length.toLocaleString("fa-IR")).join("　·　")}</p></section>
 <div className="duty-grid">{visible.map(task=><article id={"duty-"+task.id} className="panel" key={task.id}><div className="duty-heading"><h2 title={task.title}>{task.title}</h2><b className="duty-status" data-status={task.status}>{task.status==="pending"&&day<current?"مهلت گذشته · بدون گزارش":labels[task.status]}</b></div><small>مسئول: {people.find(worker=>worker.id===task.assignee)?.name} · صادرکننده: {task.issuedBy}</small><p title={task.instructions}>{task.instructions}</p><p title={task.note}>{task.note&&<>{task.status==="missed"?"علت انجام نشدن":"توضیحات"}: {task.note}</>}</p>{task.reported&&<small>زمان ثبت: {new Date(task.reported).toLocaleString("fa-IR",{timeZone:"Asia/Tehran"})}</small>}{task.reviewed?<p>بررسی شد · {task.reviewer}</p>:manager&&task.status!=="pending"?<ActionForm label="علامت‌گذاری به‌عنوان بررسی‌شده" submit={()=>post("task",{action:"review",id:task.id})}>{null}</ActionForm>:null}{!manager&&day===current&&task.status==="pending"&&<Report id={task.id}/>}</article>)}</div>{!visible.length&&<p className="empty">برای این روز وظیفه‌ای ثبت نشده است.</p>}</div>
}
