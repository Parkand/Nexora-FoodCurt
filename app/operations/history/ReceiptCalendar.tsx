"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, Search, X } from "lucide-react";
import { orderDate, persianKey, type PersianDay } from "@/domain/order-date";
import styles from "./ReceiptHistory.module.css";

const route = "/operations/history";
const months = "فروردین اردیبهشت خرداد تیر مرداد شهریور مهر آبان آذر دی بهمن اسفند".split(" ");
const digits = new Intl.NumberFormat("fa-IR", { useGrouping: false });
const week = [["ش", "شنبه"], ["ی", "یکشنبه"], ["د", "دوشنبه"], ["س", "سه‌شنبه"], ["چ", "چهارشنبه"], ["پ", "پنجشنبه"], ["ج", "جمعه"]];
const displayDate = (key: string) => key.replace(/\d/g, (digit) => digits.format(Number(digit))).replaceAll("-", "/");
const normalizeDate = (value: string) => value.trim().replace(/[۰-۹٠-٩]/g, (digit) => String(digit.charCodeAt(0) & 15)).replaceAll("/", "-");

export default function ReceiptCalendar({ initial, selected, entered, today, invalid }: {
  initial: PersianDay; selected: string; entered: string; today: PersianDay; invalid: boolean;
}) {
  const [{ year, month }, setMonth] = useState(initial);
  const [value, setValue] = useState(selected ? displayDate(selected) : entered);
  const modal = useRef<HTMLDialogElement>(null);
  const [draft, setDraft] = useState(selected);
  const todayKey = persianKey(today);
  const openCalendar = () => {
    const key = normalizeDate(value);
    const gregorian = orderDate(key);
    const [year, month, day] = key.split("-").map(Number);
    setDraft(gregorian ? key : "");
    setMonth(gregorian ? { year, month, day } : today);
    modal.current?.showModal();
  };
  const first = orderDate(persianKey({ year, month, day: 1 }));
  const offset = first ? (new Date(first + "T00:00:00Z").getUTCDay() + 1) % 7 : 0;
  const length = month <= 6 ? 31 : month < 12 || orderDate(persianKey({ year, month, day: 30 })) ? 30 : 29;
  const move = (step: number) => setMonth(({ year, month }) => month + step === 0
    ? { year: year - 1, month: 12, day: 1 } : month + step === 13
      ? { year: year + 1, month: 1, day: 1 } : { year, month: month + step, day: 1 });

  return (
    <form action={route} method="get" className={styles.filter} aria-label="جست‌وجوی فاکتور بر اساس تاریخ ثبت">
      <label className={styles.label} htmlFor="receipt-date">تاریخ ثبت فاکتور</label>
      <div className={styles.filterRow}>
        <div className={styles.dateField}>
          <input id="receipt-date" name="date" dir="ltr" value={value} maxLength={32}
            placeholder="سال/ماه/روز" aria-invalid={invalid && value === entered}
            aria-describedby={invalid ? "receipt-date-error" : "receipt-date-hint"}
            onChange={(event) => setValue(event.target.value)} />
          <button type="button" className={styles.iconButton} aria-haspopup="dialog" aria-controls="receipt-calendar"
            aria-label="باز کردن تقویم شمسی" onClick={openCalendar}>
            <CalendarDays size={19} aria-hidden="true" />
          </button>
        </div>
        <button className={styles.search} type="submit"><Search size={18} aria-hidden="true" />جست‌وجو</button>
        <Link className={styles.reset} href={route}>همه تاریخ‌ها</Link>
      </div>
      <p id="receipt-date-hint" className={styles.hint}>تاریخ را وارد کنید یا از تقویم انتخاب کنید؛ سپس «جست‌وجو» را بزنید.</p>
      <dialog id="receipt-calendar" ref={modal} dir="rtl" className={`${styles.modal} ${styles.calendar}`}
        aria-labelledby="receipt-calendar-title">
        <header className={styles.modalHeader}>
          <h2 id="receipt-calendar-title">انتخاب تاریخ شمسی</h2>
          <button type="button" className={styles.iconButton} aria-label="بستن تقویم شمسی" onClick={() => modal.current?.close()}><X size={19} aria-hidden="true" /></button>
        </header>
        <div className={styles.calendarNav}>
          <button type="button" className={styles.iconButton} aria-label="ماه قبل" disabled={year === 1200 && month === 1} onClick={() => move(-1)}><ChevronRight size={18} aria-hidden="true" /></button>
          <strong aria-live="polite">{months[month - 1]} {digits.format(year)}</strong>
          <button type="button" className={styles.iconButton} aria-label="ماه بعد" disabled={year === 1599 && month === 12} onClick={() => move(1)}><ChevronLeft size={18} aria-hidden="true" /></button>
        </div>
        <div className={styles.days}>
          {week.map(([short, label]) => <abbr key={label} title={label}>{short}</abbr>)}
          {Array.from({ length: offset }, (_, i) => <span key={`blank-${i}`} aria-hidden="true" />)}
          {Array.from({ length }, (_, i) => {
            const day = i + 1;
            const key = persianKey({ year, month, day });
            return <button key={key} className={styles.day} type="button" aria-pressed={draft === key}
              aria-current={todayKey === key ? "date" : undefined}
              aria-label={`${digits.format(day)} ${months[month - 1]} ${digits.format(year)}`}
              onClick={() => setDraft(key)}>{digits.format(day)}</button>;
          })}
        </div>
        <div className={styles.calendarFooter}>
          <button className={styles.reset} type="button" onClick={() => { setMonth(today); setDraft(todayKey); }}>امروز</button>
          <button className={styles.search} type="button" disabled={!draft} onClick={() => {
            if (!draft) return;
            setValue(displayDate(draft));
            modal.current?.close();
          }}>انتخاب تاریخ</button>
        </div>
      </dialog>
    </form>
  );
}
