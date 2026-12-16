"use client";

import { useRef, useState, useTransition } from "react";
import { resolvePrintRoute, type PrintSettings } from "@/domain/print-routing";
import { sitePrintPlan, type SitePrintOutput } from "@/domain/site-print-plan";
import type { DisplayOrder } from "../orders/OrderBoard";

const nf = new Intl.NumberFormat("fa-IR");
const df = new Intl.DateTimeFormat("fa-IR", { timeZone: "Asia/Tehran", dateStyle: "short", timeStyle: "short" });
const escapeHtml = (text: string) => text.replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!);

export function sitePrintHtml(output: SitePrintOutput, allowed: boolean, width: 58 | 80 = 80, reprint = false) {
  const kitchen = output.kind === "kitchen";
  const title = kitchen ? "فیش پخت آشپزخانه" : "سرجمع کال‌سنتر";
  const groups = kitchen ? [output.group] : output.groups;
  const time = new Date(output.created);
  const sections = groups.map(group => `<section><h2>${escapeHtml(group.name)} · نسخه ${nf.format(group.version)}</h2><ul>${group.items.map(item => `<li><strong>${nf.format(item.qty)} ×</strong> <span>${escapeHtml(item.title)}</span></li>`).join("")}</ul></section>`).join("");
  const footer = kitchen ? "" : `<footer><strong>جمع کل: ${nf.format(output.total)} تومان</strong>${output.fee === undefined ? "" : `<p>هزینه ارسال: ${nf.format(output.fee)} تومان</p>`}<p>${output.mode === "delivery" ? "ارسال" : "تحویل حضوری"} · ${output.paid === true ? "پرداخت تأیید شده" : output.paid === false ? "پرداخت تأیید نشده" : "وضعیت پرداخت نامشخص"}</p></footer>`;
  return `<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"><title>${title} — ${escapeHtml(output.code)}</title><style>
    @page{margin:3mm}*{box-sizing:border-box}body{margin:0 auto;padding:2mm;color:#111;background:#fff;max-width:${width - 8}mm;font:${kitchen ? 17 : 13}px/1.55 Tahoma,Arial,sans-serif}h1{font-size:${kitchen ? 23 : 17}px}h2{font-size:1em;border-bottom:1px solid;padding-bottom:3px;break-after:avoid}h1,h2,p,ul{margin:0 0 6px}ul{padding:0;list-style:none}li{display:grid;grid-template-columns:max-content minmax(0,1fr);gap:6px;overflow-wrap:anywhere;break-inside:avoid;border-bottom:1px dotted #aaa;padding:4px 0}footer{border-top:1px solid;padding-top:4px;break-inside:avoid}.warning{border:2px solid;font-weight:bold;padding:4px;margin:4px 0}
  </style></head><body><h1>${title}</h1><p>سفارش: <bdi dir="ltr">${escapeHtml(output.code)}</bdi></p><p>${Number.isNaN(time.getTime()) ? "" : df.format(time)}</p>${allowed ? "" : '<p class="warning">فقط پیش‌نمایش — مبنای شروع پخت نیست</p>'}${reprint ? '<p class="warning">چاپ مجدد</p>' : ''}${sections}${footer}</body></html>`;
}

export default function SitePrintPilot({ order, names, settings }: { order: DisplayOrder; names: Record<string, string>; settings: PrintSettings }) {
  const [selection, setSelection] = useState("summary");
  const [feedback, setFeedback] = useState("");
  const [pending, start] = useTransition();
  const plan = sitePrintPlan(order, names);
  if (!plan) return null;
  const kitchen = plan.kitchens.find(item => `stall:${item.key}` === selection);
  const output = kitchen?.output ?? plan.summary;
  const allowed = kitchen?.allowed ?? true;
  const route = resolvePrintRoute(settings, kitchen?.key);
  function enqueue(target: string) {
    start(async () => {
      setFeedback("");
      try {
        const response = await fetch('/api/site-print', {method:'POST', headers:{'Content-Type':'application/json'},body:JSON.stringify({id:order.id,rev:order.rev,selection:target,routing:settings.revision})});
        const result = await response.json();
        if (!response.ok) {setFeedback(result.error ?? 'ثبت درخواست چاپ انجام نشد.'); return;}
        setFeedback(`ثبت در صف: ${nf.format(result.queued)}؛ قبلاً ثبت‌شده: ${nf.format(result.existing)}؛ بدون مقصد: ${nf.format(result.unrouted)}؛ پخت غیرمجاز یا غیرفعال: ${nf.format(result.notReady)}`);
      } catch {setFeedback('پاسخ دریافت نشد؛ صف را بررسی کنید. ثبت مجدد فیش تکراری نمی‌سازد.');}
    });
  }
  return <details>
    <summary>فیش‌ها و ارسال به صف چاپ سفارش سایت</summary>
    <p>ارسال به صف، چاپ فیزیکی نیست. اپراتور در <a href="/operations/printing">صف چاپ</a> فیش را باز می‌کند و پرینتر ویندوز را انتخاب می‌کند.</p>
    <label>نوع فیش <select value={kitchen ? selection : "summary"} onChange={event => { setSelection(event.target.value); setFeedback(''); }}>
      <option value="summary">سرجمع کال‌سنتر</option>
      {plan.kitchens.map(item => <option value={`stall:${item.key}`} key={item.key}>{item.output.kind === "kitchen" ? item.output.group.name : item.key}</option>)}
    </select></label>
    <p>مقصد: {route ? `${route.destination.name} — ${nf.format(route.destination.width)} میلی‌متر${route.fallback ? ' (پشتیبان)' : ''}` : 'بدون مقصد فعال'}</p>
    {!allowed && <p className="alert">ارسال فیش پخت فقط هنگام پخت فعال و بدون مانع مجاز است.</p>}
    <ReceiptFrame html={sitePrintHtml(output, allowed, route?.destination.width)} width={route?.destination.width ?? 80} />
    <button type="button" className="action" disabled={pending || !allowed || !route} onClick={()=>enqueue(kitchen ? selection : 'summary')}>ارسال فیش انتخاب‌شده به صف</button>{' '}
    <button type="button" className="btn" disabled={pending || (!resolvePrintRoute(settings) && !plan.kitchens.some(item=>item.allowed && resolvePrintRoute(settings,item.key)))} onClick={()=>enqueue('all')}>ارسال همهٔ فیش‌های مجاز به صف</button>
    <p role="status">{feedback}</p>
  </details>;
}

export function ReceiptFrame({html,width,printLabel}: {html:string;width:58|80;printLabel?:string}) {
  const [loaded,setLoaded]=useState('');
  const [open,setOpen]=useState(false);
  const [error,setError]=useState(false);
  const frame=useRef<HTMLIFrameElement>(null);
  return <details onToggle={event=>{setOpen(event.currentTarget.open);if(!event.currentTarget.open){setError(false);setLoaded('');}}}>
    <summary>پیش‌نمایش فیش</summary>
    {open && <iframe key={html} ref={frame} title="پیش‌نمایش قالب فیش" sandbox="allow-same-origin allow-modals" srcDoc={html} onLoad={event=>{if(event.currentTarget.contentDocument?.readyState==='complete' && event.currentTarget.contentWindow?.location.href==='about:srcdoc') setLoaded(html);}} style={{display:'block',width:'100%',maxWidth:`${width+2}mm`,height:'19rem',border:'1px solid #aaa',background:'white',marginBlock:'.5rem'}} />}
    {printLabel && <button type="button" className="action" disabled={!open || loaded!==html} onClick={()=>{try {frame.current?.contentWindow?.print();} catch {setError(true);}}}>{printLabel}</button>}
    {error && <p role="alert">پنجرهٔ چاپ باز نشد. تنظیمات مرورگر را بررسی کنید.</p>}
  </details>;
}
