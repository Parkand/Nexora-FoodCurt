"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { peopleRoles, type PeopleRole, type PersonRow, type PersonState } from "@/domain/people";
import styles from "./people.module.css";

type Editor = { action: "create"; role: PeopleRole } | { action: "edit" | "disable" | "enable"; person: PersonRow };
type Save = (state: PersonState, data: FormData) => Promise<PersonState>;

export default function PeopleList({ people, save }: { people: PersonRow[]; save: Save }) {
  const [editor, setEditor] = useState<Editor | null>(null);
  const [notice, setNotice] = useState("");
  return <>
    <p role="status">{notice}</p>
    <div className={styles.groups}>
      {peopleRoles.map(({ role, label }) => {
        const group = people.filter(person => person.role === role);
        return <section key={role} className={`panel ${styles.group}`}>
          <header className={styles.heading}>
            <h2>{label}</h2>
            <button type="button" onClick={() => setEditor({ action: "create", role })}>+ شخص جدید</button>
          </header>
          {group.length ? <ul className={styles.list}>
            {group.map(person => <li key={person.id} className={styles.person}>
              <div><strong>{person.name}</strong><br />
                <small>کد شخص: <bdi>{person.phone || "ثبت نشده"}</bdi></small>
              </div>
              <small>{person.inactive ? "غیرفعال" : person.profileComplete ? "پروفایل کامل" : "در انتظار تکمیل پروفایل"}</small>
              {person.editable ? <div className={styles.buttons}>
                <button type="button" onClick={() => setEditor({ action: "edit", person })}>ویرایش</button>
                <button type="button" onClick={() => setEditor({ action: person.inactive ? "enable" : "disable", person })}>
                  {person.inactive ? "فعال‌سازی" : "غیرفعال‌سازی"}
                </button>
              </div> : <small>حساب از قبل موجود؛ شماره در تنظیمات مدیر</small>}
            </li>)}
          </ul> : <p>هنوز شخصی در این بخش ثبت نشده است.</p>}
        </section>;
      })}
    </div>
    {editor && <PersonDialog editor={editor} save={save}
      close={() => setEditor(null)} done={message => { setNotice(message); setEditor(null); }} />}
  </>;
}

function PersonDialog({ editor, save, close, done }: { editor: Editor; save: Save; close: () => void; done: (message: string) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [state, action, pending] = useActionState(save, { ok: false, message: "" });
  useEffect(() => { dialog.current?.showModal(); }, []);
  useEffect(() => {
    if (state.ok) { dialog.current?.close(); done(state.message); }
  }, [state, done]);
  const creating = editor.action === "create";
  const fields = creating || editor.action === "edit";
  const person = "person" in editor ? editor.person : null;
  const role = creating ? editor.role : editor.person.role;
  const label = peopleRoles.find(item => item.role === role)?.label;
  const title = creating ? "شخص جدید" : editor.action === "edit" ? "ویرایش شخص" : editor.action === "disable" ? "غیرفعال‌سازی حساب" : "فعال‌سازی حساب";
  return <dialog ref={dialog} dir="rtl" aria-labelledby="person-title" className={styles.dialog}
    onCancel={event => { event.preventDefault(); if (!pending) { dialog.current?.close(); close(); } }}>
    <h2 id="person-title">{title}</h2>
    <p>{label}</p>
    <form action={action} className={styles.form}>
      <input type="hidden" name="action" value={editor.action} />
      {creating ? <input type="hidden" name="role" value={role} /> : <input type="hidden" name="id" value={person?.id} />}
      {fields ? <>
        <label>نام نمایشی<input name="name" required minLength={2} maxLength={100} defaultValue={person?.name} /></label>
        <label>شمارهٔ ورود (کد شخص)<input name="phone" type="tel" dir="ltr" required maxLength={20} defaultValue={person?.phone} /></label>
        {creating && <small>نام و نام خانوادگی پروفایل را خود همکار بعد از اولین ورود تکمیل می‌کند.</small>}
      </> : <p>{person?.name} — {editor.action === "disable" ? "نشست‌های فعال بسته می‌شوند؛ سوابق حذف نمی‌شوند." : "ورود دوباره با کد تأیید امکان‌پذیر می‌شود."}</p>}
      {state.message && !state.ok && <p role="alert">{state.message}</p>}
      <div className={styles.buttons}>
        <button type="submit" disabled={pending}>{pending ? "در حال ذخیره…" : fields ? "ذخیره" : title}</button>
        <button type="button" disabled={pending} onClick={() => { dialog.current?.close(); close(); }}>انصراف</button>
      </div>
    </form>
  </dialog>;
}
