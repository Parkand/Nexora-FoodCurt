"use client";
import { useEffect, useState, type FormEvent } from "react";
import s from "./stall-pos.module.css";

type Cashier = { id:string; name:string; active:boolean; canAdjust:boolean };
type Overview = { staff:Cashier[]; report:(Pick<Cashier,"id"|"name"> & {open:number;cash:number;card:number})[]; enabled:boolean };
const empty:Cashier = {id:"",name:"",active:true,canAdjust:false};
async function request<T>(action:string,data?:unknown):Promise<T> {
  const res=await fetch("/api/stall-pos",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action,data})});
  const value=await res.json();
  if(!res.ok) throw new Error(value.error ?? "عملیات انجام نشد");
  return value;
}
export default function CashierSettings() {
  const [overview,setOverview]=useState<Overview|null>(null),[draft,setDraft]=useState(empty),[selected,select]=useState(false),[revision,resetPassword]=useState(0),[busy,setBusy]=useState(false),[status,setStatus]=useState("");
  useEffect(()=>{let active=true;void request<Overview>("cashiers").then(v=>{if(active)setOverview(v);},()=>{if(active)setStatus("دریافت اطلاعات ناموفق بود؛ دکمهٔ بازخوانی را بزنید.");});return()=>{active=false;};},[]);
  const refresh=async()=>setOverview(await request<Overview>("cashiers"));
  const run=async(fn:()=>Promise<unknown>, done:string)=>{setBusy(true);setStatus("");try{await fn();setStatus(done);}catch(e){setStatus(e instanceof Error?e.message:"عملیات ناموفق بود");}finally{setBusy(false);}};
  const choose=(cashier?:Cashier)=>{setDraft(cashier??empty);select(!!cashier);resetPassword(v=>v+1);};
  const save=(event:FormEvent<HTMLFormElement>)=>{event.preventDefault();const password=String(new FormData(event.currentTarget).get("password")??"");void run(async()=>{await request("cashier-save",{...draft,...(password?{password}:{})});choose();try{await refresh();}catch{throw new Error("حساب ذخیره شد، اما بازخوانی فهرست ناموفق بود.");}},"حساب صندوقدار ذخیره شد.");};
  const totals=overview?.report.reduce((sum,row)=>({cash:sum.cash+row.cash,card:sum.card+row.card}),{cash:0,card:0});
  return <section className={s.detail} aria-labelledby="pos-cashier-title">
    <h2 id="pos-cashier-title">صندوقدارهای این غرفه</h2>
    <div className={s.actions}><button type="button" disabled={busy} onClick={()=>void run(refresh,"فهرست به‌روز شد.")}>بازخوانی</button></div>
    {overview&&<>
      <label><input type="checkbox" checked={overview.enabled} disabled={busy} onChange={e=>{const enabled=e.target.checked;void run(async()=>{await request("cross-payment",enabled);setOverview(v=>v&&({...v,enabled}));},"مجوز غرفه ذخیره شد.");}}/> دریافت ماندهٔ فیش ارسالی صندوقدار دیگر در همین غرفه</label>
      <p>دریافتی به شیفت صندوقداری ثبت می‌شود که وجه را دریافت کرده است.</p>
      <ul>{overview.staff.map(c=><li key={c.id}><button type="button" disabled={busy} onClick={()=>choose(c)}>{c.name} · <bdi>{c.id}</bdi> · {c.active?"فعال":"غیرفعال"}</button></li>)}</ul>
      <form onSubmit={save} className={s.detail}>
        <h3>{selected?"ویرایش حساب":"افزودن صندوقدار"}</h3>
        <fieldset className={s.detail} disabled={busy}>
          <label>نام کاربری <input value={draft.id} dir="ltr" placeholder="pos-name" pattern="pos-[a-z0-9][a-z0-9._\x2d]{2,39}" required readOnly={selected} onChange={e=>setDraft({...draft,id:e.target.value.toLowerCase()})}/></label>
          <label>نام صندوقدار <input value={draft.name} minLength={3} maxLength={80} required onChange={e=>setDraft({...draft,name:e.target.value})}/></label>
          <label>{selected?"گذرواژهٔ جدید (اختیاری)":"گذرواژه"} <input key={revision} name="password" type="password" autoComplete="new-password" minLength={12} maxLength={128} required={!selected}/></label>
          {selected&&<label><input type="checkbox" checked={draft.active} onChange={e=>setDraft({...draft,active:e.target.checked})}/> حساب فعال</label>}
          <label><input type="checkbox" checked={draft.canAdjust} onChange={e=>setDraft({...draft,canAdjust:e.target.checked})}/> اجازهٔ ویرایش و مرجوعی فیشِ خود</label>
          <div className={s.actions}><button className={s.primary} type="submit">ذخیرهٔ حساب</button>{selected&&<button type="button" onClick={()=>choose()}>افزودن حساب دیگر</button>}</div>
        </fieldset>
      </form>
      <h3>دریافتی امروز و وضعیت شیفت‌ها</h3>
      {totals&&<p>جمع غرفه · نقد {totals.cash.toLocaleString("fa-IR")} · کارت {totals.card.toLocaleString("fa-IR")} تومان</p>}
      {!overview.report.length?<p>هنوز فعالیتی در صندوق ثبت نشده است.</p>:<ul>{overview.report.map(r=><li key={r.id}>{r.name} · {r.open?"شیفت باز":"بدون شیفت باز"} · نقد {r.cash.toLocaleString("fa-IR")} · کارت {r.card.toLocaleString("fa-IR")} تومان</li>)}</ul>}
    </>}
    <p role="status">{status}</p>
  </section>;
}
