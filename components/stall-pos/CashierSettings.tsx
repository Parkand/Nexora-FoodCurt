"use client";
import { useEffect, useState } from "react";
import { staffRequest } from "@/domain/stall-people";
import s from "./staff-directory.module.css";

export default function CashierSettings() {
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [notice, setNotice] = useState("");
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let current = true;
    void staffRequest<{enabled: boolean}>("cashiers").then(result => { if (current) setEnabled(result.enabled); }, () => { if (current) { setFailed(true); setNotice("دریافت تنظیم ناموفق بود."); } });
    return () => { current = false; };
  }, [retry]);
  async function change(next: boolean) {
    setBusy(true); setFailed(false); setNotice("");
    try { setEnabled(await staffRequest<boolean>("cross-payment", next)); setNotice("مجوز ذخیره شد."); }
    catch (error) { setFailed(true); setNotice(error instanceof Error ? error.message : "عملیات ناموفق بود"); }
    finally { setBusy(false); }
  }
  return <section className={`panel ${s.settings}`} dir="rtl">
    <h2>دریافت وجه بین صندوقدارها</h2>
    {enabled === null ? failed ? <button className="action" type="button" onClick={() => {setFailed(false); setNotice(""); setRetry(value => value + 1);}}>بازخوانی تنظیم</button> : <p>در حال دریافت تنظیم…</p> :
      <label className={s.switchRow}><span>دریافت ماندهٔ فیش ارسالی صندوقدار دیگر در همین غرفه<small>وجه در شیفت صندوقداری ثبت می‌شود که آن را دریافت کرده است.</small></span><input className={s.switch} type="checkbox" role="switch" checked={enabled} disabled={busy} onChange={e => void change(e.target.checked)} /></label>}
    {notice && <p className={failed ? s.error : s.notice} role={failed ? "alert" : "status"}>{notice}</p>}
  </section>;
}
