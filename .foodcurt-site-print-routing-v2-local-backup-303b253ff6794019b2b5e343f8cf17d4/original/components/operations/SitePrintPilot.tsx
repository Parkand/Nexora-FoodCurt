"use client";

import { useRef, useState } from "react";
import { sitePrintPlan, type SitePrintOutput } from "@/domain/site-print-plan";
import type { DisplayOrder } from "../orders/OrderBoard";

const nf = new Intl.NumberFormat("fa-IR");
const df = new Intl.DateTimeFormat("fa-IR", { timeZone: "Asia/Tehran", dateStyle: "short", timeStyle: "short" });
const escapeHtml = (text: string) => text.replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!);

export function sitePrintHtml(output: SitePrintOutput, allowed: boolean) {
  const kitchen = output.kind === "kitchen";
  const title = kitchen ? "فیش پخت آشپزخانه" : "سرجمع کال‌سنتر";
  const groups = kitchen ? [output.group] : output.groups;
  const time = new Date(output.created);
  const sections = groups.map(group => `<section><h2>${escapeHtml(group.name)} · نسخه ${nf.format(group.version)}</h2><ul>${group.items.map(item => `<li><strong>${nf.format(item.qty)} ×</strong> <span>${escapeHtml(item.title)}</span></li>`).join("")}</ul></section>`).join("");
  const footer = kitchen ? "" : `<footer><strong>جمع کل: ${nf.format(output.total)} تومان</strong>${output.fee === undefined ? "" : `<p>هزینه ارسال: ${nf.format(output.fee)} تومان</p>`}<p>${output.mode === "delivery" ? "ارسال" : "تحویل حضوری"} · ${output.paid === true ? "پرداخت تأیید شده" : output.paid === false ? "پرداخت تأیید نشده" : "وضعیت پرداخت نامشخص"}</p></footer>`;
  return `<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"><title>${title} — ${escapeHtml(output.code)}</title><style>
    @page{margin:3mm}*{box-sizing:border-box}body{margin:0 auto;padding:2mm;color:#111;background:#fff;max-width:72mm;font:${kitchen ? 17 : 13}px/1.55 Tahoma,Arial,sans-serif}h1{font-size:${kitchen ? 23 : 17}px}h2{font-size:1em;border-bottom:1px solid;padding-bottom:3px;break-after:avoid}h1,h2,p,ul{margin:0 0 6px}ul{padding:0;list-style:none}li{display:grid;grid-template-columns:max-content minmax(0,1fr);gap:6px;overflow-wrap:anywhere;break-inside:avoid;border-bottom:1px dotted #aaa;padding:4px 0}footer{border-top:1px solid;padding-top:4px;break-inside:avoid}.warning{border:2px solid;font-weight:bold;padding:4px;margin:4px 0}
  </style></head><body><h1>${title}</h1><p>سفارش: <bdi dir="ltr">${escapeHtml(output.code)}</bdi></p><p>${Number.isNaN(time.getTime()) ? "" : df.format(time)}</p>${allowed ? "" : '<p class="warning">فقط پیش‌نمایش — مبنای شروع پخت نیست</p>'}${sections}${footer}</body></html>`;
}

export default function SitePrintPilot({ order, names }: { order: DisplayOrder; names: Record<string, string> }) {
  const [selection, setSelection] = useState("summary");
  const [loaded, setLoaded] = useState("");
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);
  const frame = useRef<HTMLIFrameElement>(null);
  const plan = sitePrintPlan(order, names);
  if (!plan) return null;
  const kitchen = plan.kitchens.find(item => `stall:${item.key}` === selection);
  const output = kitchen?.output ?? plan.summary;
  const allowed = kitchen?.allowed ?? true;
  const src = sitePrintHtml(output, allowed);
  return <details onToggle={event => { setOpen(event.currentTarget.open); setLoaded(""); }}>
    <summary>پیش‌نمایش و چاپ آزمایشی فیش‌های سفارش سایت</summary>
    <p>چاپ دستی است؛ مقصد را در پنجرهٔ چاپ انتخاب کنید. این بخش فیشی خودکار ارسال نمی‌کند.</p>
    <label>نوع فیش <select value={kitchen ? selection : "summary"} onChange={event => { setSelection(event.target.value); setLoaded(""); setError(""); }}>
      <option value="summary">سرجمع کال‌سنتر</option>
      {plan.kitchens.map(item => <option value={`stall:${item.key}`} key={item.key}>{item.output.kind === "kitchen" ? item.output.group.name : item.key}</option>)}
    </select></label>
    {!allowed && <p className="alert">چاپ فیش پخت فقط هنگام پخت فعال و بدون مانع مجاز است.</p>}
    {open && <iframe key={src} ref={frame} title="پیش‌نمایش قالب فیش" sandbox="allow-same-origin allow-modals" srcDoc={src} onLoad={event => {
      if (event.currentTarget.contentDocument?.readyState === "complete" && event.currentTarget.contentWindow?.location.href === "about:srcdoc") setLoaded(src);
    }} style={{ display: "block", width: "100%", maxWidth: "82mm", height: "19rem", border: "1px solid #aaa", background: "white", marginBlock: "0.5rem" }} />}
    <button type="button" className="action" disabled={!open || !allowed || loaded !== src} onClick={() => {
      try { const view = frame.current?.contentWindow; if (view && allowed && loaded === src) view.print(); }
      catch { setError("پنجرهٔ چاپ باز نشد. تنظیمات مرورگر را بررسی کنید."); }
    }}>چاپ دستی فیش انتخاب‌شده</button>
    {error && <p role="alert">{error}</p>}
  </details>;
}
