"use client";
import Link from "next/link";
import { useRef, useState } from "react";
import { amount, posDigits, posTotals, posPageSize, posLineLimit, type PosDish, type PosInput, type PosReceipt, type PosSettings } from "@/domain/stall-pos";
import s from "./stall-pos.module.css";

type Home = { stall:string; dishes:PosDish[]; counts:Record<string,number>; settings:PosSettings };
type History = { rows:PosReceipt[]; more:boolean };
const money = (n:number) => `${amount(n)} تومان`;
const normalize = (q:string) => posDigits(q.trim().toLowerCase()).replace(/ي/g,"ی").replace(/ك/g,"ک");
const offset = (p:number, size:number) => p * size;
const last = (n:number, size:number) => Math.max(0, Math.ceil(n / size) - 1);
const numeric = (v:string, max=10_000_000_000) => { const str = posDigits(v); return /^\d+$/.test(str) ? Math.min(Number(str), max) : 0; };
function key() {
  if (globalThis.crypto.randomUUID) return globalThis.crypto.randomUUID();
  const b = globalThis.crypto.getRandomValues(new Uint8Array(16)); b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
  const hex = Array.from(b, x => x.toString(16).padStart(2,"0")).join("");
  return `${hex.slice(0,8)}-${hex.slice(8,12)}-${hex.slice(12,16)}-${hex.slice(16,20)}-${hex.slice(20)}`;
}
class RequestError extends Error { constructor(message:string, public status:number) { super(message); } }
async function api<T>(action:string, data?:unknown):Promise<T> {
  const res = await fetch("/api/stall-pos", {method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({action,data})});
  const value = await res.json();
  if (!res.ok) throw new RequestError(value.error || "خطا در ارتباط با صندوق", res.status);
  return value as T;
}
function Pager({page,max,set}:{page:number;max:number;set:(p:number)=>void}) {
  return <div className={s.pager}><button type="button" disabled={page===0} onClick={()=>set(page-1)}>قبلی</button><span>{amount(page+1)} از {amount(max+1)}</span><button type="button" disabled={page>=max} onClick={()=>set(page+1)}>بعدی</button></div>;
}
export default function StallPos({initial}:{initial:Home}) {
  const [home,setHome] = useState(initial), [settings,setSettings] = useState(initial.settings), [tab,setTab] = useState("all"), [tabPage,setTabPage] = useState(0), [q,setQ] = useState(""), [page,setPage] = useState(0);
  const [mode,setMode] = useState<PosInput["mode"]>("counter"), [lines,setLines] = useState<PosInput["lines"]>([]), [linePage,setLinePage] = useState(0);
  const [phone,setPhone] = useState(""), [address,setAddress] = useState(""), [zone,setZone] = useState(""), [deliveryNote,setDeliveryNote] = useState("");
  const [fee,setFee] = useState(0), [discount,setDiscount] = useState(0), [cash,setCash] = useState(0), [card,setCard] = useState(0);
  const [panel,setPanel] = useState<"history"|"tabs"|"print"|null>(null), [draft,setDraft] = useState(initial.settings), [tabIndex,setTabIndex] = useState(0), [assignPage,setAssignPage] = useState(0), [assignQuery,setAssignQuery] = useState("");
  const [history,setHistory] = useState<History>({rows:[],more:false}), [historyPage,setHistoryPage] = useState(0), [historyQuery,setHistoryQuery] = useState(""), [historyMode,setHistoryMode] = useState(""), [detail,setDetail] = useState<PosReceipt|null>(null), [detailPage,setDetailPage] = useState(0);
  const [busy,setBusy] = useState(false), lock = useRef(false), [message,setMessage] = useState(""), [error,setError] = useState(false);
  const [receipt,setReceipt] = useState<PosReceipt|null>(null), [printReceipt,setPrintReceipt] = useState<PosReceipt|null>(null);
  const [pending,setPending] = useState<{input:PosInput;print:boolean}|null>(null);
  const lookup = new Map(home.dishes.map(d=>[d.id,d]));
  const active = settings.tabs.find(t=>t.id===tab);
  const popular = [...home.dishes].filter(d=>(home.counts[d.id]??0)>0).sort((a,b)=>home.counts[b.id]-home.counts[a.id]);
  const foods = (q.trim() ? home.dishes.filter(d=>normalize(d.title).includes(normalize(q))) : active ? active.dishes.flatMap(id=>{const d=lookup.get(id);return d?[d]:[];}) : tab==="popular" ? popular : home.dishes);
  const currentPage = Math.min(page,last(foods.length,posPageSize)), selected = foods.slice(offset(currentPage,posPageSize),offset(currentPage+1,posPageSize));
  const tabs = [{id:"all",name:"همه"},{id:"popular",name:"بیشترین استفاده"},...settings.tabs.filter(t=>!t.hidden)];
  const lineSize=mode==="phone"?3:6, lp=Math.min(linePage,last(lines.length,lineSize));
  const totals = posTotals(lines.reduce((a,l)=>a+(lookup.get(l.id)?.price??0)*l.qty,0),discount,mode==="phone"?fee:0);
  const balance = totals.total-cash-card;
  const activeDraft = draft.tabs[tabIndex];
  const assignDishes = home.dishes.filter(d=>normalize(d.title).includes(normalize(assignQuery)));
  const ap = Math.min(assignPage,last(assignDishes.length,12));
  function notice(text:string, bad=false) { setMessage(text); setError(bad); }
  function qty(id:string, delta:number) {
    if (busy || pending) return;
    const at = lines.findIndex(l=>l.id===id);
    if (at<0) { if(delta>0 && lines.length<posLineLimit) {setLines([...lines,{id,qty:1,note:""}]);setLinePage(Math.floor(lines.length/lineSize));} return; }
    setLines(lines.flatMap((l,i)=>i!==at ? [l] : l.qty+delta<=0 ? [] : [{...l,qty:Math.min(99,l.qty+delta)}]));
  }
  function print(r:PosReceipt) { setPrintReceipt(r); requestAnimationFrame(()=>requestAnimationFrame(()=>window.print())); }
  function reset() { setLines([]);setLinePage(0);setPhone("");setAddress("");setZone("");setDeliveryNote("");setFee(0);setDiscount(0);setCash(0);setCard(0);setMode("counter"); }
  async function operation(fn:()=>Promise<void>) {
    if(lock.current)return;
    lock.current=true;setBusy(true);notice("");
    try { await fn(); } catch(e) { notice(e instanceof RequestError ? e.message : "ارتباط قطع شد؛ وضعیت فیش را بررسی کنید",true); }
    finally { lock.current=false;setBusy(false); }
  }
  async function save(wantsPrint:boolean) {
    if(lock.current)return;
    if(!pending && (!lines.length || balance<0 || mode==="counter"&&balance!==0)) {notice("اقلام و مبلغ پرداخت را بررسی کنید",true);return;}
    const job=pending??{print:wantsPrint,input:{key:key(),mode,lines,phone,address,zone,deliveryNote,fee,discount,cash,card,expected:totals.total}};
    await operation(async()=>{
      setPending(job);
      try {
        const r=await api<PosReceipt>("sale",job.input);
        setPending(null);setReceipt(r);reset();notice(`فیش ${r.code} ثبت شد`);if(job.print)print(r);
        setHome(h=>{const counts={...h.counts};for(const l of r.lines) counts[l.id]=(Object.hasOwn(counts,l.id)?counts[l.id]:0)+l.qty;return {...h,counts};});
      } catch(e) { if(e instanceof RequestError && e.status===400) setPending(null); throw e; }
    });
  }
  async function loadHistory(p:number) { await operation(async()=>{setHistory(await api<History>("history",{query:posDigits(historyQuery),mode:historyMode,page:p}));setHistoryPage(p);setDetail(null);}); }
  function open(which:NonNullable<typeof panel>) {setPanel(which);setDraft(settings);setTabIndex(0);setAssignPage(0);setAssignQuery("");if(which==="history"){setDetail(null);void loadHistory(0);}}
  function patchTab(patch:Partial<PosSettings["tabs"][number]>) {setDraft({...draft,tabs:draft.tabs.map((t,i)=>i===tabIndex?{...t,...patch}:t)});}
  function moveTab(step:number) {const target=tabIndex+step;if(target<0||target>=draft.tabs.length)return;const next=[...draft.tabs];[next[target],next[tabIndex]]=[next[tabIndex],next[target]];setDraft({...draft,tabs:next});setTabIndex(target);}
  function persist(){void operation(async()=>{const updated=await api<PosSettings>("settings",draft);setSettings(updated);if(tab!=="all"&&tab!=="popular"&&!updated.tabs.some(t=>t.id===tab&&!t.hidden))setTab("all");setTabPage(0);setPanel(null);notice("تنظیمات ذخیره شد");});}
  const printStyle = {"--pos-paper":`${settings.paper}mm`} as React.CSSProperties;
  return <>
    <div className={s.station} dir="rtl">
      <header className={s.top} inert={!!panel}><div><strong>نکسورا | صندوق غرفه</strong> <small>{home.stall}</small></div><nav aria-label="ابزار صندوق">
        <button type="button" disabled={busy} onClick={()=>open("history")}>فیش‌های قبلی</button><button type="button" disabled={busy} onClick={()=>open("tabs")}>تنظیم تب‌ها</button><button type="button" disabled={busy} onClick={()=>open("print")}>تنظیم چاپ</button><Link href="/workspace">میز کار</Link>
      </nav></header>
      <div className={s.workspace} inert={!!panel}>
        <section className={s.menu} aria-label="منوی غرفه">
          <div className={s.search}><input aria-label="جست‌وجوی غذا" placeholder="جست‌وجو در همهٔ غذاهای غرفه" value={q} onChange={e=>{setQ(e.target.value);setPage(0);}}/><button type="button" disabled={busy||!!pending} onClick={()=>void operation(async()=>{setHome(await api<Home>("menu"));notice("منو به‌روز شد");})}>به‌روزرسانی منو</button></div>
          <div className={s.tabs} aria-label="دسته‌های غذا">{tabPage>0&&<button type="button" aria-label="تب‌های قبلی" onClick={()=>setTabPage(tabPage-1)}>‹</button>}{tabs.slice(tabPage*5,tabPage*5+5).map(t=><button type="button" key={t.id} title={t.name} aria-pressed={tab===t.id&&!q} onClick={()=>{setTab(t.id);setQ("");setPage(0);}}>{t.name}</button>)}{tabs.length>(tabPage+1)*5&&<button type="button" aria-label="تب‌های بعدی" onClick={()=>setTabPage(tabPage+1)}>›</button>}</div>
          <div className={s.grid}>{selected.map(d=><button key={d.id} type="button" title={d.title} disabled={!d.available||busy||!!pending} onClick={()=>qty(d.id,1)}><strong>{d.title}</strong><small>{d.available?money(d.price):"ناموجود"}</small></button>)}{!selected.length&&<p className={s.empty}>{tab==="popular"&&!q?"پس از ثبت فروش، غذاهای پرکاربرد اینجا نمایش داده می‌شوند.":"غذایی برای نمایش نیست."}</p>}</div>
          <Pager page={currentPage} max={last(foods.length,posPageSize)} set={setPage}/>
        </section>
        <form className={s.ticket} onSubmit={e=>{e.preventDefault();void save(false);}}>
          <fieldset className={s.editable} disabled={busy||!!pending}>
            <div className={s.mode}><strong>فیش جاری</strong><button type="button" aria-pressed={mode==="counter"} onClick={()=>{setMode("counter");setLinePage(0);}}>پیشخوان</button><button type="button" aria-pressed={mode==="phone"} onClick={()=>{setMode("phone");setLinePage(0);}}>تلفنی · ارسالی</button></div>
            <div className={s.lines} aria-label="اقلام فیش">{!lines.length&&<p>برای شروع، یک غذا انتخاب کنید.</p>}{lines.slice(lp*lineSize,(lp+1)*lineSize).map(l=><div className={s.line} key={l.id}><div><strong title={lookup.get(l.id)?.title}>{lookup.get(l.id)?.title??l.id}</strong><small title={`واحد: ${money(lookup.get(l.id)?.price??0)}؛ جمع: ${money((lookup.get(l.id)?.price??0)*l.qty)}`}>{amount(lookup.get(l.id)?.price??0)} واحد / {amount((lookup.get(l.id)?.price??0)*l.qty)} جمع</small></div><button type="button" aria-label="افزایش تعداد" onClick={()=>qty(l.id,1)}>+</button><span>{amount(l.qty)}</span><button type="button" aria-label="کاهش تعداد" onClick={()=>qty(l.id,-1)}>−</button><input aria-label={`یادداشت ${lookup.get(l.id)?.title??"غذا"}`} placeholder="یادداشت" maxLength={100} value={l.note} onChange={e=>setLines(lines.map(row=>row.id===l.id?{...row,note:e.target.value}:row))}/><button type="button" aria-label="حذف قلم" onClick={()=>setLines(lines.filter(row=>row.id!==l.id))}>×</button></div>)}</div>
            {lines.length>lineSize&&<Pager page={lp} max={last(lines.length,lineSize)} set={setLinePage}/>}
            {mode==="phone"&&<div className={s.delivery}><label>شماره تماس<input type="tel" required maxLength={24} value={phone} onChange={e=>setPhone(e.target.value)}/></label><label>محدوده ارسال<input required maxLength={45} value={zone} onChange={e=>setZone(e.target.value)}/></label><label className={s.address}>آدرس ارسال<input required minLength={6} maxLength={180} value={address} onChange={e=>setAddress(e.target.value)}/></label><label>توضیح نشانی<input maxLength={100} value={deliveryNote} onChange={e=>setDeliveryNote(e.target.value)}/></label><label>هزینه ارسال (تومان)<input inputMode="numeric" value={fee||""} onChange={e=>setFee(numeric(e.target.value,100_000_000))}/></label></div>}
            <div className={s.summary}><span>جمع غذا: {money(totals.subtotal)}</span><label>تخفیف ٪<input inputMode="numeric" value={discount||""} onChange={e=>setDiscount(numeric(e.target.value,100))}/></label><strong>نهایی: {money(totals.total)}</strong></div>
            <div className={s.pay}><label><button type="button" onClick={()=>{setCash(totals.total);setCard(0);}}>نقدی کامل</button><input aria-label="مبلغ نقدی" inputMode="numeric" value={cash||""} placeholder="۰" onChange={e=>setCash(numeric(e.target.value))}/></label><label><button type="button" onClick={()=>{setCard(totals.total);setCash(0);}}>کارتی کامل</button><input aria-label="مبلغ کارتی" inputMode="numeric" value={card||""} placeholder="۰" onChange={e=>setCard(numeric(e.target.value))}/></label><span>{balance===0?"تسویه":"مانده"}: {money(balance)}<br/>دریافتی: {money(cash+card)}</span></div>
          </fieldset>
          <div className={s.submit}>{pending&&!busy?<button type="button" className={s.primary} onClick={()=>void save(false)}>بررسی و تلاش دوباره برای همین فیش</button>:<><button type="button" className={s.primary} disabled={busy||!lines.length} onClick={e=>{if(e.currentTarget.form?.reportValidity())void save(true);}}>ثبت و چاپ</button><button type="submit" disabled={busy||!lines.length}>ثبت بدون چاپ</button></>}</div>
        </form>
      </div>
      <footer className={s.status} inert={!!panel}><span role="status" className={error?s.error:undefined}>{busy?"در حال پردازش…":message||"آمادهٔ ثبت فیش"}</span>{receipt&&<button type="button" onClick={()=>print(receipt)}>چاپ آخرین فیش</button>}</footer>
      {panel&&<div className={s.overlay} onKeyDown={e=>{if(e.key==="Escape"&&!busy)setPanel(null);}}><section className={s.dialog} role="dialog" aria-modal="true" aria-label="ابزار صندوق"><div className={s.dialogHead}><strong>{panel==="history"?"فیش‌های قبلی":panel==="tabs"?"تنظیم تب‌های غرفه":"تنظیم چاپ"}</strong><button type="button" autoFocus disabled={busy} onClick={()=>setPanel(null)}>بستن</button></div>
      {error&&<p role="alert" className={s.error}>{message}</p>}
      {panel==="history"&&(detail?<><div className={s.detail}><b>{detail.code} · {money(detail.total)}</b><span>{detail.mode==="counter"?"پیشخوان":"تلفنی · ارسالی"} · مانده: {money(detail.total-detail.cash-detail.card)}</span>{detail.phone&&<span>{detail.phone} · {detail.zone} · {detail.address} {detail.deliveryNote}</span>}{detail.lines.slice(detailPage*5,detailPage*5+5).map((l,i)=><span key={i}>{l.title} × {amount(l.qty)} · {money(l.price*l.qty)} {l.note}</span>)}</div><Pager page={detailPage} max={last(detail.lines.length,5)} set={setDetailPage}/><div className={s.actions}><button type="button" onClick={()=>setDetail(null)}>بازگشت به فهرست</button><button type="button" className={s.primary} onClick={()=>print(detail)}>چاپ همین فیش</button></div></>:<><form className={s.actions} onSubmit={e=>{e.preventDefault();void loadHistory(0);}}><input aria-label="جست‌وجوی فیش" placeholder="شماره فیش، تماس یا تاریخ میلادی" maxLength={45} value={historyQuery} onChange={e=>setHistoryQuery(e.target.value)}/><select aria-label="منبع سفارش" value={historyMode} onChange={e=>setHistoryMode(e.target.value)}><option value="">همه</option><option value="counter">پیشخوان</option><option value="phone">تلفنی</option></select><button disabled={busy}>جست‌وجو</button></form><div className={s.history}>{history.rows.map(r=><button type="button" key={r.code} onClick={()=>{setDetail(r);setDetailPage(0);}}>{r.code} · {new Date(r.created).toLocaleDateString("fa-IR")} · {r.mode==="phone"?"تلفنی":"پیشخوان"} · {money(r.total)}</button>)}{!history.rows.length&&<p>فیشی یافت نشد.</p>}</div><div className={s.pager}><button type="button" disabled={busy||!historyPage} onClick={()=>void loadHistory(historyPage-1)}>قبلی</button><span>صفحهٔ {amount(historyPage+1)}</span><button type="button" disabled={busy||!history.more} onClick={()=>void loadHistory(historyPage+1)}>بعدی</button></div></>)}
      {panel==="print"&&<><div className={s.actions}><label>عرض کاغذ <select value={draft.paper} onChange={e=>setDraft({...draft,paper:e.target.value==="58"?58:80})}><option value="58">۵۸ میلی‌متر</option><option value="80">۸۰ میلی‌متر</option></select></label></div><p>انتخاب چاپگر و اندازهٔ کاغذ نهایی در پنجرهٔ چاپ مرورگر انجام می‌شود.</p><button type="button" className={s.primary} disabled={busy} onClick={persist}>ذخیره تنظیم چاپ</button></>}
      {panel==="tabs"&&<><div className={s.actions}><select aria-label="تب برای ویرایش" value={activeDraft?tabIndex:""} onChange={e=>{setTabIndex(Number(e.target.value));setAssignPage(0);}}>{!draft.tabs.length&&<option value="">هنوز تبی تعریف نشده</option>}{draft.tabs.map((t,i)=><option key={t.id} value={i}>{t.name}</option>)}</select><button type="button" disabled={draft.tabs.length>=40} onClick={()=>{setTabIndex(draft.tabs.length);setDraft({...draft,tabs:[...draft.tabs,{id:key(),name:"دسته جدید",dishes:[]}]});}}>تب تازه</button></div>{activeDraft&&<><div className={s.actions}><input aria-label="نام تب" maxLength={24} value={activeDraft.name} onChange={e=>patchTab({name:e.target.value})}/><button type="button" disabled={tabIndex===0} onClick={()=>moveTab(-1)}>جلوتر</button><button type="button" disabled={tabIndex>=draft.tabs.length-1} onClick={()=>moveTab(1)}>عقب‌تر</button><label><input type="checkbox" checked={!!activeDraft.hidden} onChange={e=>patchTab({hidden:e.target.checked})}/> مخفی</label><button type="button" onClick={()=>{setDraft({...draft,tabs:draft.tabs.filter((_,i)=>i!==tabIndex)});setTabIndex(Math.max(0,tabIndex-1));}}>حذف تب</button></div><input aria-label="جست‌وجوی غذا برای تب" placeholder="انتخاب غذاهای تب؛ ترتیب از زمان انتخاب" value={assignQuery} onChange={e=>{setAssignQuery(e.target.value);setAssignPage(0);}}/><div className={s.assign}>{assignDishes.slice(ap*12,ap*12+12).map(d=><label key={d.id} title={d.title}><input type="checkbox" checked={activeDraft.dishes.includes(d.id)} onChange={e=>patchTab({dishes:e.target.checked?[...activeDraft.dishes,d.id]:activeDraft.dishes.filter(id=>id!==d.id)})}/><span>{d.title}</span></label>)}</div><Pager page={ap} max={last(assignDishes.length,12)} set={setAssignPage}/></>}<button type="button" className={s.primary} disabled={busy} onClick={persist}>ذخیره تب‌ها</button></>}
      </section></div>}
    </div>
    {printReceipt&&<article className={s.paper} style={printStyle} dir="rtl"><h2>{home.stall}</h2><p>فیش {printReceipt.code} · {new Date(printReceipt.created).toLocaleString("fa-IR")}</p><p>{printReceipt.mode==="phone"?"تلفنی · ارسالی":"پیشخوان"}</p>{printReceipt.phone&&<p>{printReceipt.phone} · {printReceipt.zone}<br/>{printReceipt.address} {printReceipt.deliveryNote}</p>}<hr/>{printReceipt.lines.map((l,i)=><p key={i}>{l.title} × {amount(l.qty)} — {money(l.price*l.qty)}{l.note&&<small> ({l.note})</small>}</p>)}<hr/><p>جمع غذا: {money(printReceipt.subtotal)}</p><p>تخفیف: {money(printReceipt.deduction)} · ارسال: {money(printReceipt.fee)}</p><strong>نهایی: {money(printReceipt.total)}</strong><p>نقد: {money(printReceipt.cash)} · کارت: {money(printReceipt.card)}</p><p>مانده: {money(printReceipt.total-printReceipt.cash-printReceipt.card)}</p></article>}
  </>;
}
