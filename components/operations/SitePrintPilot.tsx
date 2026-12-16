"use client";

import { useState, useTransition } from "react";
import { receiptRows, type ReceiptRow } from '@/domain/receipt-template';
import { resolvePrintRoute, type PrintSettings } from "@/domain/print-routing";
import { sitePrintPlan } from "@/domain/site-print-plan";
import type { DisplayOrder } from "../orders/OrderBoard";

const nf = new Intl.NumberFormat("fa-IR");
const escapeHtml = (text: string) => text.replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!);

export function receiptHtml(rows:ReceiptRow[],allowed:boolean,width:58|80=80){
  const body=rows.map(row=>`<p class="${row.style}">${escapeHtml(row.text)}</p>`).join('');
  return `<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"><title>پیش‌نمایش رسید</title><style>*{box-sizing:border-box}body{margin:0 auto;padding:2mm;color:#111;background:#fff;max-width:${width-4}mm;font:10pt/1.5 Tahoma,Arial,sans-serif}p{margin:0 0 3px;overflow-wrap:anywhere;white-space:pre-wrap}.title{font-size:14pt}.title,.strong,.group,.warning{font-weight:bold}.warning{border:2px solid;padding:4px;margin-bottom:5px}</style></head><body>${allowed?'':'<p class="warning">فقط پیش‌نمایش — قابل ارسال نیست</p>'}${body}</body></html>`;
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
    <p>فیش هر غرفه پس از مجوز پخت، خودکار به چاپگر تعیین‌شده فرستاده می‌شود. وضعیت ارسال و چاپ مجدد در <a href="/operations/printing">صف چاپ</a> است.</p>
    <label>نوع فیش <select value={kitchen ? selection : "summary"} onChange={event => { setSelection(event.target.value); setFeedback(''); }}>
      <option value="summary">سرجمع کال‌سنتر</option>
      {plan.kitchens.map(item => <option value={`stall:${item.key}`} key={item.key}>{item.output.kind === "kitchen" ? item.output.group.name : item.key}</option>)}
    </select></label>
    <p>مقصد: {route ? `${route.destination.name} — ${nf.format(route.destination.width)} میلی‌متر${route.fallback ? ' (پشتیبان)' : ''}` : 'بدون مقصد فعال'}</p>
    {!allowed && <p className="alert">ارسال فیش پخت فقط هنگام پخت فعال و بدون مانع مجاز است.</p>}
    <ReceiptFrame html={receiptHtml(receiptRows(output,settings.templates?.[output.kind]),allowed,route?.destination.width)} width={route?.destination.width ?? 80} />
    <button type="button" className="action" disabled={pending || !allowed || !route?.destination.printer} onClick={()=>enqueue(kitchen ? selection : 'summary')}>چاپ مستقیم فیش انتخاب‌شده</button>{' '}
    <button type="button" className="btn" disabled={pending || (!resolvePrintRoute(settings) && !plan.kitchens.some(item=>item.allowed && resolvePrintRoute(settings,item.key)))} onClick={()=>enqueue('all')}>ارسال همهٔ فیش‌های مجاز به صف</button>
    <p role="status">{feedback}</p>
  </details>;
}

export function ReceiptFrame({html,width}: {html:string;width:58|80}) {
  const [open,setOpen]=useState(false);
  return <details onToggle={event=>setOpen(event.currentTarget.open)}>
    <summary>پیش‌نمایش فیش</summary>
    {open && <iframe title="پیش‌نمایش قالب فیش" sandbox="" srcDoc={html} style={{display:'block',width:'100%',maxWidth:`${width+2}mm`,height:'19rem',border:'1px solid #aaa',background:'white',marginBlock:'.5rem'}} />}
  </details>;
}
