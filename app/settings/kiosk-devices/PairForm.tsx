"use client";
import { useActionState } from "react";
export default function PairForm({ issue, stand }: { issue: (prev: string, form: FormData) => Promise<string>; stand?: {id: string; label: string; enabled: boolean} }) {
  const [code, action, pending] = useActionState(issue, "");
  return <form action={action}>
    {stand ? <input type="hidden" name="id" value={stand.id} /> : <label>نام استند <input name="label" maxLength={60} required /></label>}
    {stand ? <>
      <button disabled={pending} className="btn" name="action" value={stand.enabled ? "deactivate" : "activate"}>{stand.enabled ? "غیرفعال‌کردن" : "فعال‌کردن"}</button>
      {stand.enabled && <button disabled={pending} className="chip" name="action" value="repair">کد اتصال جدید</button>}
    </> : <button disabled={pending} className="btn">ساخت کد</button>}
    {code && <p aria-live="polite">کد یک‌بارمصرف: <strong dir="ltr" style={{overflowWrap:"anywhere"}}>{code}</strong></p>}
  </form>;
}
