"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import PersianDatePicker from "@/components/shared/PersianDatePicker";
import styles from "./health.module.css";

export function useSave() {
  const router = useRouter();
  const [busy, setBusy] = useState(false), [message, setMessage] = useState(""), [error, setError] = useState(false);
  async function save(payload: object, success: string, photos?: Record<string, File>) {
    setBusy(true); setError(false); setMessage("");
    try {
      let body: BodyInit = JSON.stringify(payload);
      const headers = new Headers({ "X-FoodCurt-Request": "health" });
      if (photos && Object.keys(photos).length) {
        const form = new FormData(); form.append("payload", body);
        for (const [name, file] of Object.entries(photos)) form.append(name, file);
        body = form;
      } else headers.set("Content-Type", "application/json");
      const response = await fetch("/api/health", { method: "POST", body, headers });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message);
      setMessage(success); router.refresh(); return true;
    } catch (err) {
      setMessage(err instanceof Error && /[\u0600-\u06ff]/.test(err.message) ? err.message : "ارتباط با سامانه برقرار نشد. دوباره تلاش کنید.");
      setError(true); return false;
    } finally { setBusy(false); }
  }
  return { save, busy, message, error };
}
export function Feedback({ message, error }: { message: string; error: boolean }) {
  return <div aria-live="polite" aria-atomic="true">{message && <p role={error ? "alert" : undefined} className={error ? styles.error : styles.success}>{message}</p>}</div>;
}
export function Day({ label, value, today, onChange, optional = false }: { label: string; value: string; today: string; onChange: (v: string) => void; optional?: boolean }) {
  return <div className={styles.date} role="group" aria-label={label}><span>{label}</span><div className={styles.actions}>
    {optional && !value ? <button className={styles.secondary} type="button" onClick={() => onChange(today)}>انتخاب تاریخ</button> : <PersianDatePicker day={value || today} current={today} onPick={onChange}/>}
    {optional && value && <button className={styles.secondary} type="button" onClick={() => onChange("")}>پاک‌کردن</button>}
  </div></div>;
}
