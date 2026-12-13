"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import PersianDatePicker from "@/components/shared/PersianDatePicker";
import { toast } from "@/components/shared/client";
import styles from "./health.module.css";

export function useSave() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  async function save(payload: object, success: string, photos?: Record<string, File>) {
    setBusy(true);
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
      toast(success); router.refresh(); return true;
    } catch (err) {
      toast(err instanceof Error && /[\u0600-\u06ff]/.test(err.message) ? err.message : "ارتباط با سامانه برقرار نشد. دوباره تلاش کنید.", true);
      return false;
    } finally { setBusy(false); }
  }
  return { save, busy };
}
export function Day({ label, value, today, onChange, optional = false }: { label: string; value: string; today: string; onChange: (v: string) => void; optional?: boolean }) {
  return <div className={styles.date} role="group" aria-label={label}><span>{label}</span><div className={styles.actions}>
    {optional && !value ? <button className={styles.secondary} type="button" onClick={() => onChange(today)}>انتخاب تاریخ</button> : <PersianDatePicker day={value || today} current={today} onPick={onChange}/>}
    {optional && value && <button className={styles.secondary} type="button" onClick={() => onChange("")}>پاک‌کردن</button>}
  </div></div>;
}
