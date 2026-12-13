"use client";

import { useActionState, useCallback, useEffect, useId, useRef, useState } from "react";
import ToastHost from "@/components/shared/ToastHost";
import { toast } from "@/components/shared/client";
import { Building2, CheckCircle2, ChevronLeft, CircleMinus, ClipboardCheck, ClipboardList, Headphones, Pencil, Plus, ShieldCheck, Truck, UserCheck, UserMinus, UserRound, Users, Utensils, Wallet, X } from "lucide-react";
import { peopleRoles, type PeopleRole, type PersonRow, type PersonState } from "@/domain/people";
import styles from "./people.module.css";

type Editor = { action: "create" } | { action: "edit" | "disable" | "enable"; person: PersonRow };
type Save = (state: PersonState, data: FormData) => Promise<PersonState>;
const icons = { operations: Headphones, courier: Truck, service: Utensils, hygiene: ShieldCheck, finance: Wallet, tower: Building2 };
const count = new Intl.NumberFormat("fa-IR");

function Avatar({source}:{source?:string}) {
  const [failed,setFailed]=useState(false);
  return <span className={styles.avatar} aria-hidden="true">{source&&!failed?<img src={source} alt="" onError={()=>setFailed(true)}/>:<UserRound size={22}/>}</span>;
}

export default function PeopleList({ people, save }: { people: PersonRow[]; save: Save }) {
  const [group, setGroup] = useState<PeopleRole | null>(null);
  const [editor, setEditor] = useState<Editor | null>(null);
  const groupToast = useId();
  const finish = useCallback((message: string, action: Editor["action"]) => {
    setEditor(null);
    toast(message, false, action === "create" ? undefined : groupToast);
  }, [groupToast]);
  const selected = peopleRoles.find(({ role }) => role === group);
  const members = selected ? people.filter(person => person.role === selected.role) : [];
  return <>
    <header className={styles.pageHeading}>
      <div><h1>لیست اشخاص</h1><p>برای دیدن و مدیریت اعضا، گروه کاری را انتخاب کنید.</p></div>
      <button type="button" className={`btn ${styles.control}`} onClick={() => setEditor({ action: "create" })}>
        <Plus size={19} aria-hidden="true" /> ثبت عضو جدید
      </button>
    </header>
    <div className={styles.groups}>
      {peopleRoles.map(({ role, label }) => {
        const Icon = icons[role];
        const total = people.filter(person => person.role === role).length;
        return <button key={role} type="button" className={`panel ${styles.group}`} aria-haspopup="dialog"
          onClick={() => setGroup(role)}>
          <span className={styles.roleIcon}><Icon size={24} aria-hidden="true" /></span>
          <span className={styles.groupText}><strong>{label}</strong><span>{count.format(total)} عضو</span></span>
          <ChevronLeft size={19} className={styles.chevron} aria-hidden="true" />
        </button>;
      })}
    </div>
    {selected && <Modal title={selected.label} subtitle={`${count.format(members.length)} عضو · ${count.format(members.filter(person=>!person.inactive).length)} فعال`} wide toastScope={groupToast} close={() => setGroup(null)}>
      {members.length ? <><div className={styles.listHead} aria-hidden="true"><span>تصویر</span><span>نام و شمارهٔ ورود</span><span>وضعیت حساب و پروفایل</span><span>مدیریت</span></div><ul className={styles.list}>
        {members.map(person => <li key={person.id} className={styles.person}>
          <Avatar key={person.avatar} source={person.avatar}/>
          <div className={styles.personIdentity}>
            <strong>{person.name}</strong>
            <small>شمارهٔ ورود: <bdi>{person.phone || "ثبت نشده"}</bdi></small>
          </div>
          <div className={styles.badges}>
            <span className={styles.badge} data-status-tone={person.inactive ? "neutral" : "success"}>{person.inactive?<CircleMinus size={14} aria-hidden="true"/>:<CheckCircle2 size={14} aria-hidden="true"/>}{person.inactive ? "حساب غیرفعال" : "حساب فعال"}</span>
            <span className={styles.badge} data-status-tone={person.profileComplete ? "success" : "warning"}>{person.profileComplete?<ClipboardCheck size={14} aria-hidden="true"/>:<ClipboardList size={14} aria-hidden="true"/>}{person.profileComplete ? "پروفایل کامل" : "پروفایل ناقص"}</span>
          </div>
          {person.editable ? <div className={styles.rowActions} role="group" aria-label={`عملیات ${person.name}`}>
            <button type="button" className={`action ${styles.control} ${styles.iconAction}`} title="ویرایش" aria-label="ویرایش" onClick={() => setEditor({ action: "edit", person })}><Pencil size={18} aria-hidden="true"/></button>
            <button type="button" className={`action ${styles.control} ${styles.iconAction}`} title={person.inactive ? "فعال‌سازی" : "غیرفعال‌سازی"} aria-label={person.inactive ? "فعال‌سازی" : "غیرفعال‌سازی"} onClick={() => setEditor({ action: person.inactive ? "enable" : "disable", person })}>
              {person.inactive ? <UserCheck size={18} aria-hidden="true"/> : <UserMinus size={18} aria-hidden="true"/>}
            </button>
          </div> : <small className={styles.legacy}>ویرایش شماره از تنظیمات مدیر</small>}
        </li>)}
      </ul></> : <div className={styles.empty}><Users size={26} aria-hidden="true" /><p>هنوز عضوی در این گروه ثبت نشده است.</p></div>}
    </Modal>}
    {editor && <PersonDialog editor={editor} save={save} close={() => setEditor(null)}
      done={finish} />}
  </>;
}

function Modal({ title, subtitle, wide, pending, close, toastScope, children }: {
  title: string; subtitle?: string; wide?: boolean; pending?: boolean; close: () => void; toastScope: string; children: React.ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const node = dialog.current!;
    node.showModal();
    return () => { if (node.open) node.close(); };
  }, []);
  const dismiss = () => { if (!pending) { dialog.current?.close(); close(); } };
  return <dialog ref={dialog} dir="rtl" aria-labelledby={titleId} className={`${styles.dialog} ${wide ? styles.wide : ""}`}
    onCancel={event => { event.preventDefault(); dismiss(); }}>
    <div className={styles.dialogFrame}>
      <header className={styles.dialogHeading}>
        <div><h2 id={titleId}>{title}</h2>{subtitle && <p>{subtitle}</p>}</div>
        <button type="button" aria-label="بستن" className={`action ${styles.control} ${styles.close}`} disabled={pending} onClick={dismiss}><X size={19} aria-hidden="true" /></button>
      </header>
      <div className={styles.dialogBody}>{children}</div>
    </div>
    <ToastHost scope={toastScope} className={styles.dialogToast} />
  </dialog>;
}

function PersonDialog({ editor, save, close, done }: { editor: Editor; save: Save; close: () => void; done: (message: string, action: Editor["action"]) => void }) {
  const [state, action, pending] = useActionState(save, { ok: false, message: "" });
  const person = "person" in editor ? editor.person : null;
  const [role, setRole] = useState("");
  const [name, setName] = useState(person?.name ?? "");
  const [phone, setPhone] = useState(person?.phone ?? "");
  const editorToast = useId();
  useEffect(() => {
    if (!state.message) return;
    if (state.ok) done(state.message, editor.action);
    else toast(state.message, true, editorToast);
  }, [state, done, editor.action, editorToast]);
  const creating = editor.action === "create";
  const fields = creating || editor.action === "edit";
  const label = peopleRoles.find(item => item.role === person?.role)?.label;
  const title = creating ? "ثبت عضو جدید" : editor.action === "edit" ? "ویرایش عضو" : editor.action === "disable" ? "غیرفعال‌سازی حساب" : "فعال‌سازی حساب";
  return <Modal title={title} subtitle={label} pending={pending} toastScope={editorToast} close={close}>
    <form action={action} className={styles.form}>
      <input type="hidden" name="action" value={editor.action} />
      {creating ? <label>گروه کاری<select name="role" required value={role} onChange={event => setRole(event.target.value)}>
        <option value="" disabled>گروه را انتخاب کنید</option>
        {peopleRoles.map(item => <option key={item.role} value={item.role}>{item.label}</option>)}
      </select></label> : <input type="hidden" name="id" value={person?.id} />}
      {fields ? <>
        <label>نام نمایشی<input name="name" required minLength={2} maxLength={100} value={name} onChange={event => setName(event.target.value)} /></label>
        <label>شمارهٔ ورود<input name="phone" type="tel" dir="ltr" required maxLength={20} value={phone} onChange={event => setPhone(event.target.value)} /></label>
        {creating && <small>همکار با کد تأیید وارد می‌شود و پروفایلش را تکمیل می‌کند.</small>}
      </> : <p><strong>{person?.name}</strong> — {editor.action === "disable" ? "نشست‌های فعال بسته می‌شوند؛ سوابق حذف نمی‌شوند." : "ورود دوباره با کد تأیید امکان‌پذیر می‌شود."}</p>}
      <div className={styles.buttons}>
        <button type="submit" className={`btn ${styles.control}`} disabled={pending}>{pending ? "در حال ذخیره…" : fields ? "ذخیره" : title}</button>
        <button type="button" className={`action ${styles.control}`} disabled={pending} onClick={close}>انصراف</button>
      </div>
    </form>
  </Modal>;
}
