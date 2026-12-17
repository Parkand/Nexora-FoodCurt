"use client";
import { useRef, useState, useEffect } from "react";
import Link from "next/link";
import { ArrowLeft, Search, Printer, ZoomIn, X, BookOpen, ShoppingBag, Store, Bike, Users, Wallet, Settings, Monitor, CircleUser } from "lucide-react";
import type { Lesson } from "@/domain/help";
import styles from "./help.module.css";

const icons:Record<string,typeof Store>={"سفارش":ShoppingBag,"غرفه":Store,"چاپ":Printer,"استند":Monitor,"همکاری":Users,"امور مالی":Wallet,"مدیریت":Settings,"حساب من":CircleUser,"ارسال و عملیات":Bike};
const href=(path:string)=>path==="/"?"/help/menu":"/help"+path;
function normalize(text:string){
 return text.toLowerCase().replace(/ي/g,"ی").replace(/ك/g,"ک").replace(/[؟،!‌]/g," ").replace(/رسید|قبض/g,"فیش").replace(/دوباره/g,"مجدد").replace(/موبایل/g,"تلفن");
}
function card(item:Lesson){
 const Icon=icons[item.group]??BookOpen;
 return <Link key={item.path} href={href(item.path)} className={styles.card}>
   <span><Icon size={22}/></span><div><small>{item.group}</small><strong>{item.title}</strong></div><ArrowLeft size={18}/>
 </Link>;
}
export default function HelpCenter({lessons,selected,photo,manager}:{lessons:Lesson[];selected?:Lesson;photo?:string;manager:boolean}){
 const [query,setQuery]=useState(""),[section,setSection]=useState("همه"),[vote,setVote]=useState("");
 const zoom=useRef<HTMLDialogElement>(null);
 const key="nx-help-vote:"+selected?.path;
 useEffect(()=>{setVote(localStorage.getItem(key)??"")},[key]);
 if(selected){
   const related=lessons.filter(item=>selected.links.includes(item.path));
   const canOpen=!manager||selected.roles.includes("manager")||selected.roles.includes("staff")||selected.path==="/"||selected.path==="/login"||selected.group==="استند";
   return <article className={styles.article}>
    <div className={styles.bar}><Link href="/help">همه آموزش‌ها</Link><button onClick={()=>window.print()}><Printer size={17}/> چاپ آموزش</button></div>
    <small>{selected.group}</small><h1>{selected.title}</h1>
    <ol className={styles.steps}>{selected.steps.map((step,index)=><li key={step}><b>{(index+1).toLocaleString("fa-IR")}</b>{step}</li>)}</ol>
    {photo&&<><button className={styles.photo} onClick={()=>zoom.current?.showModal()}><img alt={"نمونه "+selected.title} src={photo}/><span><ZoomIn size={17}/> بزرگ‌نمایی تصویر</span></button>
     <dialog ref={zoom} className={styles.zoom}><button onClick={()=>zoom.current?.close()} aria-label="بستن تصویر"><X/></button><img alt={selected.title} src={photo}/></dialog></>}
    <aside className={styles.example}><strong>مثال کاربردی</strong><p>{selected.example}</p></aside>
    <h2>{selected.question}</h2><p>{selected.answer}</p>
    {canOpen&&<Link className="btn" href={manager&&selected.path==="/"?"/?storefront=1":selected.path}>رفتن به این بخش <ArrowLeft size={18}/></Link>}
    <div className={styles.bar}><strong>این آموزش مفید بود؟</strong>{["بله","نه"].map(answer=><button key={answer} aria-pressed={vote===answer} onClick={()=>{localStorage.setItem(key,answer);setVote(answer)}}>{answer}</button>)}{vote&&<small role="status">نظر شما در این دستگاه ثبت شد.</small>}</div>
    {related.length>0&&<section><h2>آموزش‌های مرتبط</h2><div className={styles.grid}>{related.map(card)}</div></section>}
   </article>;
 }
 const words=normalize(query).split(/\s+/).filter(word=>word.length>1&&!["چطور","چگونه","کنم","را","رو","از","برای","به","کجا","است","می","شود"].includes(word));
 const hits=lessons.filter(item=>section==="همه"||item.group===section).map(item=>{
   const text=normalize([item.title,item.group,item.example,item.question,item.answer,...item.steps].join(" "));
   return {item,score:words.reduce((score,word)=>score+(normalize(item.title).includes(word)?4:text.includes(word)?1:0),0)};
 }).filter(hit=>!words.length||hit.score>0).sort((left,right)=>right.score-left.score).map(hit=>hit.item);
 return <section className={styles.center}>
  <div className={styles.hero}><small>مرکز آموزش نکسورا</small><h1>چطور می‌توانیم کمک کنیم؟</h1>
   <label><Search/><input type="search" aria-label="جست‌وجو در آموزش‌ها" placeholder="موضوع یا سؤال خود را بنویسید…" value={query} onChange={event=>setQuery(event.target.value)}/></label>
  </div>
  <div className={styles.filters}>{["همه",...new Set(lessons.map(item=>item.group))].map(group=><button key={group} aria-pressed={group===section} onClick={()=>setSection(group)}>{group}</button>)}</div>
  <h2>{query?"نتیجه جست‌وجو":"راهنمای بخش‌ها"}</h2>
  <div className={styles.grid}>{hits.map(card)}</div>
  {!hits.length&&<p>آموزشی پیدا نشد. <button onClick={()=>{setQuery("");setSection("همه")}}>نمایش همه آموزش‌ها</button></p>}
  {hits.length>0&&<><h2>پرسش‌های رایج</h2>{hits.slice(0,5).map(item=><details key={item.path}><summary>{item.question}</summary><p>{item.answer}</p><Link href={href(item.path)}>دیدن آموزش کامل</Link></details>)}</>}
  <h2>تازه‌های راهنما</h2><p>در هر بخش، علامت سؤال را بزنید تا مراحل همان کار را بدون ترک صفحه ببینید.</p>
 </section>;
}
