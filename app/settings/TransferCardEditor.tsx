"use client";
import {useState} from "react";
import {msg,post,toast} from "@/components/shared/client";
const normalize = (s: string) => s.replace(/[۰-۹]/g, c => String(c.charCodeAt(0)-1776)).replace(/[٠-٩]/g, c => String(c.charCodeAt(0)-1632)).replace(/[\s-]/g, "");
export default function TransferCardEditor({saved}:{saved:string}) {
  const [number,setNumber] = useState(saved), [busy,setBusy] = useState(false);
  return <form className="form" noValidate onSubmit={async e => {
    e.preventDefault();
    if (busy) return;
    const value = normalize(number);
    if (!/^\d{16}$/.test(value)) {toast("شماره کارت باید ۱۶ رقم باشد.",true); return;}
    setBusy(true);
    try {await post("manage",{action:"transfer-card",value}); setNumber(value); toast("شماره کارت مقصد ذخیره شد.");}
    catch (error) {toast(msg(error),true);}
    finally {setBusy(false);}
  }}>
    <label>شماره کارت مقصد<input dir="ltr" inputMode="numeric" maxLength={23} value={number} onChange={e => setNumber(e.target.value)} disabled={busy} /></label>
    <button className="btn" disabled={busy}>{busy ? "در حال ذخیره…" : "ذخیره شماره کارت"}</button>
  </form>;
}
