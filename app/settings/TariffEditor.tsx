"use client";
import {useState} from "react";
import {msg, post, toast} from "@/components/shared/client";

export default function TariffEditor({saved}: {saved: {rate: number; maxKm: number} | null}) {
  const [busy, setBusy] = useState(false);
  return <form className="form" style={{marginBlockStart:".6rem"}} onSubmit={async event => {
    event.preventDefault();
    if (busy) return;
    const data = new FormData(event.currentTarget);
    setBusy(true);
    try {
      await post("manage", {action:"delivery-tariff", value:{rate:Number(data.get("rate")), maxKm:Number(data.get("maxKm"))}});
      toast("تعرفه و سقف ارسال ذخیره شدند.");
    } catch (error) {toast(msg(error),true);}
    finally {setBusy(false);}
  }}>
    <label>کرایه به ازای هر کیلومتر (تومان)<input name="rate" type="number" min={1} max={100000000} step={1} required defaultValue={saved?.rate} disabled={busy} /></label>
    <label>حداکثر مسافت ارسال (کیلومتر)<input name="maxKm" type="number" min={1} max={1000} step={1} required defaultValue={saved?.maxKm} disabled={busy} /></label>
    <button className="btn" disabled={busy}>{busy ? "در حال ذخیره…" : "ذخیرهٔ تعرفهٔ ارسال"}</button>
  </form>;
}
