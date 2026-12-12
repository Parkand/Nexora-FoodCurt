"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Star } from "lucide-react";
import { post, number } from "@/components/shared/client";
import styles from "./ReceiptHistory.module.css";

export default function ReceiptRating({ id, rev, rating }: { id: string; rev: number; rating?: { score: number; name: string; at: string } }) {
  const router = useRouter();
  const [saved, setSaved] = useState(rating);
  const [revision, setRevision] = useState(rev);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function rate(score: number) {
    if (busy || saved?.score === score) return;
    setBusy(true); setError("");
    try {
      const result = await post<{ rev: number; rating: NonNullable<typeof rating> }>("command", { action: "rate-receipt", id, rev: revision, score });
      if (!result.rating || typeof result.rev !== "number") throw new Error("امتیاز تأیید نشد");
      setSaved(result.rating); setRevision(result.rev);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "امتیاز ذخیره نشد");
      router.refresh();
    } finally { setBusy(false); }
  }
  return <div className={styles.rating}>
    <div role="group" aria-label="ارزیابی داخلی فاکتور" aria-busy={busy}>
      {[1, 2, 3, 4, 5].map((score) => <button key={score} type="button" disabled={busy}
        onClick={() => void rate(score)} aria-label={`امتیاز ${number(score)} از ۵`} aria-pressed={saved?.score === score}>
        <Star size={19} fill={score <= (saved?.score ?? 0) ? "currentColor" : "none"} aria-hidden="true" />
      </button>)}
    </div>
    <small aria-live="polite">{busy ? "در حال ذخیره…" : error || (saved ? `امتیاز ${number(saved.score)} از ۵ · ${saved.name}` : "ارزیابی داخلی ثبت نشده")}</small>
  </div>;
}
