"use client";
import { createContext, useContext, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { CircleHelp, X } from "lucide-react";
import type { Lesson } from "@/domain/help";
import styles from "./help.module.css";

const Lessons=createContext<Lesson[]>([]);
export function HelpProvider({items,children}:{items:Lesson[];children:React.ReactNode}){
 return <Lessons.Provider value={items}>{children}</Lessons.Provider>;
}
export default function HelpButton(){
 const path=usePathname(), lessons=useContext(Lessons);
 const lesson=lessons.find(item=>item.path===path);
 const dialog=useRef<HTMLDialogElement>(null);
 const [step,setStep]=useState(-1),[welcome,setWelcome]=useState(false);
 useEffect(()=>{
   dialog.current?.close();
   setStep(-1);
   setWelcome(!localStorage.getItem("nx-help-intro")&&["/","/workspace","/stall-pos"].includes(path));
 },[path]);
 function dismiss(){localStorage.setItem("nx-help-intro","seen");setWelcome(false)}
 function showOnPage(){
   const targets:Record<string,string[]>={
     "/":[".chip",".food-grid button",".bag"],
     "/cart":["#cart-summary","#cart-checkout","#cart-checkout button[type=submit]"],
     "/login":["main button","main input","main form button"],
     "/tracking":["main h1","main input","main article"],
     "/kiosk":["main input",".food-grid",".bag"],
     "/kiosk/cart":["#cart-summary","#cart-checkout","#cart-checkout button[type=submit]"],
   };
   const index=Math.max(0,step);
   const visible=(selector:string)=>Array.from(document.querySelectorAll<HTMLElement>(selector)).find(element=>element.getClientRects().length);
   const target=visible(targets[path]?.[index]??["main h1","main form, main section, main article","main button[type=submit], main article, main details"][index])??visible("#main");
   if(!target)return;
   dialog.current?.close();
   target.scrollIntoView({block:"center",behavior:"smooth"});
   target.animate([{outline:"4px solid var(--brand)",outlineOffset:"4px"},{outline:"4px solid transparent",outlineOffset:"8px"}],{duration:2800});
 }
 if(path==="/help"||path.startsWith("/help/"))return <a href="/help" className="icon" aria-label="همه آموزش‌ها"><CircleHelp size={20}/></a>;
 return <>
  <button type="button" className="icon" title="راهنمای این صفحه" aria-label="راهنمای این صفحه" onClick={()=>{dismiss();setStep(-1);dialog.current?.showModal()}}><CircleHelp size={20}/></button>
  {welcome&&<div className={styles.welcome}><button onClick={()=>{dismiss();setStep(0);dialog.current?.showModal()}}>آشنایی با این صفحه</button><button onClick={dismiss} aria-label="رد کردن معرفی"><X size={16}/></button></div>}
  <dialog className={styles.drawer} ref={dialog} aria-label="راهنمای این صفحه" onClick={event=>{if(event.target===dialog.current)dialog.current.close()}}>
   <div><div className={styles.bar}><strong>راهنمای سریع</strong><button aria-label="بستن راهنما" onClick={()=>dialog.current?.close()}><X size={19}/></button></div>
   {lesson&&<><h2>{lesson.title}</h2>
    <ol className={styles.steps}>{lesson.steps.map((text,index)=><li key={text} aria-current={step===index?"step":undefined}><b>{(index+1).toLocaleString("fa-IR")}</b>{text}</li>)}</ol>
    <div className={styles.bar}>{step>0&&<button onClick={()=>setStep(step-1)}>قبلی</button>}<button onClick={()=>setStep(step===2?-1:step+1)}>{step===-1?"مرور مرحله‌ای":step===2?"پایان":"مرحله بعد"}</button></div>
    {step>=0&&<button className="btn" onClick={showOnPage}>نمایش روی صفحه</button>}
    <strong>{lesson.question}</strong><p>{lesson.answer}</p>
    <a className="btn" href={path==="/"?"/help/menu":"/help"+path} target="_blank" rel="noopener noreferrer">آموزش کامل در صفحه جدا</a></>}
   <p><a href="/help" target="_blank" rel="noopener noreferrer">همه آموزش‌ها</a></p></div>
  </dialog>
 </>;
}
