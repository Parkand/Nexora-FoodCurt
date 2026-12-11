"use client";

import { useState } from "react";
import { orderDate, persianKey, type PersianDay } from "@/domain/order-date";

const months = "فروردین اردیبهشت خرداد تیر مرداد شهریور مهر آبان آذر دی بهمن اسفند".split(" ");
const digits = new Intl.NumberFormat("fa-IR", { useGrouping: false });
const week = ["شنبه", "یکشنبه", "دوشنبه", "سه‌شنبه", "چهارشنبه", "پنجشنبه", "جمعه"];

export default function ReceiptCalendar({ initial, selected }: { initial: PersianDay; selected: string }) {
  const [{ year, month }, setMonth] = useState(initial);
  const first = orderDate(persianKey({ year, month, day: 1 }));
  const offset = first ? (new Date(first + "T00:00:00Z").getUTCDay() + 1) % 7 : 0;
  const length = month <= 6 ? 31 : month < 12 || orderDate(persianKey({ year, month, day: 30 })) ? 30 : 29;
  const move = (step: number) => setMonth(({ year, month, day }) => month + step === 0
    ? { year: year - 1, month: 12, day } : month + step === 13
      ? { year: year + 1, month: 1, day } : { year, month: month + step, day });
  return (
    <details>
      <summary>تاریخ‌نگار فارسی</summary>
      <form action="/operations/history" className="stack" style={{ maxWidth: "26rem", marginBlock: "0.75rem" }}>
        <div className="spread">
          <button type="button" className="action" disabled={year === 1200 && month === 1} onClick={() => move(-1)}>ماه قبل</button>
          <strong aria-live="polite">{months[month - 1]} {digits.format(year)}</strong>
          <button type="button" className="action" disabled={year === 1599 && month === 12} onClick={() => move(1)}>ماه بعد</button>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(7,minmax(0,1fr))", gap: "0.2rem", textAlign: "center" }}>
          {week.map((label) => <abbr key={label} title={label}>{label.slice(0, 1)}</abbr>)}
          {Array.from({ length: offset }, (_, i) => <span key={`blank-${i}`} />)}
          {Array.from({ length }, (_, i) => {
            const day = i + 1;
            const key = persianKey({ year, month, day });
            return <button key={key} name="date" value={key} className="action" type="submit"
              aria-current={selected === key ? "date" : undefined}
              aria-label={`${digits.format(day)} ${months[month - 1]} ${digits.format(year)}`}
              style={{ minWidth: 0, paddingInline: 0, outline: selected === key ? "2px solid currentColor" : undefined }}>
              {digits.format(day)}
            </button>;
          })}
        </div>
      </form>
    </details>
  );
}
