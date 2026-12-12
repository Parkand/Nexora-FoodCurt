"use client";
import { useActionState, useId, useState } from "react";
import { Copy, KeyRound, MonitorPlay, Power, PowerOff, TriangleAlert } from "lucide-react";
import styles from "../kiosk-settings.module.css";

type Stand = { id: string; label: string; enabled: boolean; paired: boolean; codeHint?: string };

// Middle of the one-time code stays hidden; the first four and the exact last
// five characters are enough to match it with the device screen.
const mask = (code: string) => code.slice(0, 4) + "*".repeat(8) + code.slice(-5);

export default function PairForm({ issue, stand }: { issue: (prev: string, form: FormData) => Promise<string>; stand?: Stand }) {
  const [code, action, pending] = useActionState(issue, "");
  const [copied, setCopied] = useState("");
  const warningId = useId();
  const status = !stand ? "" : !stand.enabled ? "غیرفعال" : stand.paired ? "فعال" : "منتظر اتصال";

  async function copyCode() {
    if (!code) return;
    setCopied("");
    try {
      await navigator.clipboard.writeText(code);
      setCopied("کد کامل کپی شد.");
    } catch {
      setCopied("کپی کد انجام نشد؛ دوباره تلاش کنید.");
    }
  }

  const masked = code && <p className={styles.codeLine}>
    <span className={styles.masked} dir="ltr">{mask(code)}</span>
    <button type="button" className={`icon ${styles.codeCopy}`} onClick={copyCode}
      aria-label="کپی کد کامل این صدور" title="کپی کد کامل">
      <Copy size={17} aria-hidden="true" />
    </button>
  </p>;

  if (!stand) return <form action={action} className={styles.newStand}>
    <label className={styles.newStandLabel}>نام استند جدید
      <input name="label" maxLength={60} required disabled={pending} />
    </label>
    <button type="submit" className={`icon ${styles.assign}`} disabled={pending}
      aria-label="تخصیص کد انحصاری" title="تخصیص کد انحصاری">
      <KeyRound size={19} aria-hidden="true" />
    </button>
    {masked}
    <p aria-live="polite" className={styles.feedback}>{copied}</p>
  </form>;

  return <form action={action} className={styles.standCard}>
    <input type="hidden" name="id" value={stand.id} />
    <div className={styles.standInfo}>
      <b>{stand.label}</b>
      <small style={{display:"inline-flex",alignItems:"center",gap:".4rem"}}><span aria-hidden="true" style={{width:".5rem",height:".5rem",borderRadius:"50%",background:stand.enabled ? "var(--green, #16a34a)" : "var(--red, #dc2626)"}} />{status}</small>
      {masked || (stand.codeHint && <p className={styles.codeLine}><span className={styles.masked} dir="ltr">{stand.codeHint}</span></p>)}
    </div>
    <div className={styles.standActions}>
      <a className={`icon ${styles.standAction}`} href={`/settings/kiosk-preview?stand=${encodeURIComponent(stand.id)}`}
        target="_blank" rel="noopener noreferrer" aria-label={`پیش‌نمایش استند ${stand.label}`} title="پیش‌نمایش استند">
        <MonitorPlay size={18} aria-hidden="true" />
      </a>
      <button className={`icon ${styles.standAction}`} disabled={pending} name="action" value={stand.enabled ? "deactivate" : "activate"}
        aria-label={stand.enabled ? "غیرفعال‌کردن استند" : "فعال‌کردن استند"} title={stand.enabled ? "غیرفعال‌کردن" : "فعال‌کردن"}>
        {stand.enabled ? <PowerOff size={18} aria-hidden="true" /> : <Power size={18} aria-hidden="true" />}
      </button>
      {stand.enabled && <button className={`icon ${styles.standAction}`} disabled={pending} name="action" value="repair"
        aria-label="ساخت کد اتصال جدید" title="کد اتصال جدید" aria-describedby={stand.paired ? warningId : undefined}>
        <KeyRound size={18} aria-hidden="true" />
      </button>}
    </div>
    {stand.paired && stand.enabled && <p className={styles.warning} id={warningId}>
      <TriangleAlert size={16} aria-hidden="true" /> ساخت کد جدید، اتصال فعلی این استند را قطع می‌کند.
    </p>}
    <p aria-live="polite" className={styles.feedback}>{copied}</p>
  </form>;
}
