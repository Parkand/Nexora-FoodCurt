"use client";
import {useState} from "react";
import {useRouter} from "next/navigation";
import {MonitorCog} from "lucide-react";
import {msg, post} from "@/components/shared/client";
import styles from "./kiosk.module.css";
export default function Kiosk() {
  const router = useRouter();
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  return <form className={`panel form ${styles.pair}`} onSubmit={async e => {
    e.preventDefault();
    if (busy) return;
    const code = new FormData(e.currentTarget).get("code");
    setBusy(true); setError("");
    try {await post("kiosk", {action: "pair", code}); router.refresh();}
    catch (e) {setError(msg(e));}
    finally {setBusy(false);}
  }}>
    <h1><MonitorCog aria-hidden="true" /> اتصال استند</h1>
    <p>کد یک‌بارمصرف را از مدیر شعبه بگیرید.</p>
    <label>کد اتصال<input name="code" dir="ltr" autoComplete="off" required minLength={36} maxLength={36} /></label>
    <button className="btn" disabled={busy}>{busy ? "در حال اتصال…" : "اتصال دستگاه"}</button>
    {error && <p role="alert">{error}</p>}
  </form>;
}
