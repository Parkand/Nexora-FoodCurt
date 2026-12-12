"use client";

import { ChevronDown, Pencil } from "lucide-react";
import { useActionState, useId, useRef, useState } from "react";
import type { Role } from "@/domain/types";
import styles from "./staff-phones.module.css";

export type StaffPhoneState = { message?: string; error?: boolean };
export type StaffPhoneRow = {
  id: string;
  name: string;
  role: Role;
  phone: string;
  complete: boolean;
};

type SavePhone = (previous: StaffPhoneState, form: FormData) => Promise<StaffPhoneState>;

const categories = [
  { role: "stall", label: "غرفه ها", singular: "غرفه" },
  { role: "service", label: "سالندار و خدمات", singular: "سالندار و خدمات" },
  { role: "courier", label: "پیک ها", singular: "پیک" },
  { role: "operations", label: "کال سنتر", singular: "کال سنتر" },
  { role: "hygiene", label: "بهداشت", singular: "بهداشت" },
  { role: "tower", label: "پشتیبانی و مدیریت برج", singular: "پشتیبانی و مدیریت برج" },
] as const satisfies ReadonlyArray<{ role: Role; label: string; singular: string }>;

function StaffPhoneForm({ row, save, cancel }: {
  row: StaffPhoneRow;
  save: SavePhone;
  cancel: () => void;
}) {
  const [state, action, pending] = useActionState(save, {});
  const [phone, setPhone] = useState(row.phone);
  const helpId = useId();
  return (
    <form action={action} className={`form ${styles.editor}`}>
      <input type="hidden" name="id" value={row.id} />
      <label className={styles.field}>
        شمارهٔ موبایل ورود
        <input name="phone" type="tel" dir="ltr" inputMode="tel" maxLength={20}
          placeholder="0912…" autoComplete="off" value={phone} readOnly={pending}
          aria-describedby={helpId} onChange={(event) => setPhone(event.currentTarget.value)} />
      </label>
      <small className={styles.muted} id={helpId}>
        برای حذف شماره، فیلد را خالی ذخیره کنید. رمز عبور تغییر نمی‌کند.
      </small>
      <div className={styles.actions}>
        <button type="submit" className="btn" disabled={pending}>
          {pending ? "در حال ذخیره…" : "ذخیره تغییرات"}
        </button>
        <button type="button" className={`btn ${styles.cancel}`} onClick={cancel} disabled={pending}>
          انصراف
        </button>
      </div>
      {state.message && (
        <p className={state.error ? styles.error : styles.success} role={state.error ? "alert" : "status"}>
          {state.message}
        </p>
      )}
    </form>
  );
}

function StaffPhoneCard({ row, roleLabel, open, select, close, save }: {
  row: StaffPhoneRow;
  roleLabel: string;
  open: boolean;
  select: () => void;
  close: () => void;
  save: SavePhone;
}) {
  const editorId = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  return (
    <li className={styles.card} data-open={open}>
      <button type="button" ref={trigger} className={styles.cardHeader} aria-expanded={open}
        aria-controls={editorId} onClick={open ? close : select}>
        <span className={styles.identity}>
          <strong>{row.name}</strong>
          <small className={styles.muted}>{roleLabel}</small>
        </span>
        <span className={styles.meta}>
          <span className={styles.badge} data-complete={row.complete}>
            {row.complete ? "پروفایل کامل" : "پروفایل ناقص"}
          </span>
          {row.phone
            ? <bdi dir="ltr" className={styles.muted}>•••• {row.phone.slice(-4)}</bdi>
            : <small className={styles.muted}>بدون شمارهٔ ورود</small>}
        </span>
        {open ? <ChevronDown size={17} aria-hidden="true" /> : <Pencil size={16} aria-hidden="true" />}
      </button>
      <div id={editorId} hidden={!open}>
        {open && <StaffPhoneForm row={row} save={save} cancel={() => {
          close();
          trigger.current?.focus();
        }} />}
      </div>
    </li>
  );
}

export default function StaffPhones({ staff, save }: { staff: StaffPhoneRow[]; save: SavePhone }) {
  const [category, setCategory] = useState<(typeof categories)[number]>(categories[0]);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const listId = useId();
  const visible = staff.filter((row) => row.role === category.role);

  return (
    <div className={styles.section} dir="rtl">
      <p className={styles.muted}>دسته را انتخاب کنید و برای تغییر شمارهٔ ورود روی کارت همکار بزنید.</p>
      <div className={styles.categories} role="group" aria-label="دسته‌بندی همکاران">
        {categories.map((item) => (
          <button type="button" key={item.role} className={styles.category}
            aria-pressed={item.role === category.role} aria-controls={listId} onClick={() => {
              if (item.role === category.role) return;
              setCategory(item);
              setExpandedId(null);
            }}>
            {item.label}
          </button>
        ))}
      </div>
      <div id={listId}>
        {visible.length ? (
          <ul className={styles.list} aria-label={category.label}>
            {visible.map((row) => <StaffPhoneCard key={row.id} row={row} roleLabel={category.singular}
              open={expandedId === row.id} select={() => setExpandedId(row.id)}
              close={() => setExpandedId(null)} save={save} />)}
          </ul>
        ) : <p className={styles.empty} role="status">در این دسته همکاری ثبت نشده است.</p>}
      </div>
    </div>
  );
}
