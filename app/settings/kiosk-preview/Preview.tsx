"use client";
import {useEffect, useRef, useState} from "react";
import styles from "./preview.module.css";

const sample = ["برگر امضای نکسورا", "پیتزا", "پاستا", "سالاد سزار"];
const width = 1080, height = 1920;
export default function Preview() {
  const host = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0);
  const [actual, setActual] = useState(false);
  const [step, setStep] = useState<"home"|"menu"|"cart"|"edit"|"done">("home");
  const [basket, setBasket] = useState<Record<string,number>>({});
  const total = Object.values(basket).reduce((a,b)=>a+b,0);
  useEffect(()=>{
    const node = host.current;
    if(!node) return;
    const observer = new ResizeObserver(()=>setScale(Math.min(node.clientWidth / width, node.clientHeight / height, 1)));
    observer.observe(node);
    return ()=>observer.disconnect();
  },[]);
  const zoom = actual ? 1 : scale;
  function reset(){setStep("home");setBasket({});}
  function change(name:string, delta:number){setBasket(prev=>({...prev,[name]:Math.max(0,(prev[name] ?? 0)+delta)}));}
  return <section className={styles.preview} dir="rtl">
    <header className={styles.toolbar}>
      <a href="/settings">بازگشت به تنظیمات</a><strong>پیش‌نمایش کیوسک</strong>
      <button type="button" aria-pressed={!actual} onClick={()=>setActual(false)}>جا شدن در پنجره</button>
      <button type="button" aria-pressed={actual} onClick={()=>setActual(true)}>اندازهٔ واقعی</button>
      <button type="button" onClick={reset}>بازنشانی</button>
      <span>محیط آزمایشی · بدون ثبت سفارش</span>
    </header>
    <div ref={host} className={styles.host}>
      {zoom > 0 && <div className={styles.frame} style={{width:width*zoom,height:height*zoom}}>
        <div className={styles.screen} style={{width,height,transform:`scale(${zoom})`}}>
          <header className={styles.brand}>نکسورا <small>فود هال · تحویل حضوری</small></header>
          <main className={styles.content}>
            {step === "home" && <><div className={styles.hero}><span aria-hidden="true">🍔</span><h1>طعم‌های متفاوت، یک میز مشترک</h1></div><button onClick={()=>setStep("menu")}>سفارش جدید</button><button onClick={()=>setStep("edit")}>ویرایش سفارش</button></>}
            {step === "menu" && <><h1>منوی غذا</h1><div className={styles.grid}>{sample.map((name,i)=><article key={name}><span aria-hidden="true">{["🍔","🍕","🍝","🥗"][i]}</span><h2>{name}</h2><button aria-label={`افزودن ${name}`} onClick={()=>change(name,1)}>+ افزودن</button></article>)}</div></>}
            {step === "cart" && <><h1>سبد سفارش آزمایشی</h1>{sample.filter(name=>basket[name]>0).map(name=><article className={styles.line} key={name}><strong>{name} · {basket[name].toLocaleString("fa-IR")}</strong><button aria-label={`کم کردن ${name}`} onClick={()=>change(name,-1)}>−</button><button aria-label={`افزودن ${name}`} onClick={()=>change(name,1)}>+</button></article>)}{!total && <p>سبد خالی است.</p>}<p>روش پرداخت نمونه: صندوق حضوری</p><button disabled={!total} onClick={()=>setStep("done")}>نمایش رسید آزمایشی</button><button onClick={()=>setStep("menu")}>بازگشت به منو</button></>}
            {step === "edit" && <><h1>ویرایش سفارش</h1><p>در کیوسک عملیاتی، کد تأیید به شمارهٔ ثبت‌شدهٔ فاکتور ارسال می‌شود. این پیش‌نمایش شماره تماس یا فاکتور واقعی نمی‌گیرد.</p><button onClick={reset}>بازگشت</button></>}
            {step === "done" && <><h1>رسید نمونه</h1><p>هیچ سفارشی ثبت نشده است.</p><button onClick={reset}>پایان</button></>}
          </main>
          {step === "menu" && <footer className={styles.footer}><button onClick={()=>setStep("cart")}>مشاهدهٔ سبد · {total.toLocaleString("fa-IR")} قلم</button></footer>}
        </div>
      </div>}
    </div>
  </section>;
}
