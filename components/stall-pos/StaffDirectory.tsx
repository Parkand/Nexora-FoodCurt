"use client";

import { useId, useRef, useState, type FormEvent } from "react";
import { Eye, EyeOff, Pencil, Plus, RefreshCw, ShieldCheck, Trash2, Users, X } from "lucide-react";
import { cashierPasswordMin, cashierPrefix, cashierUsernamePattern, personRoles, staffRequest, staffRoles, type PersonRole, type StaffPerson } from "@/domain/stall-people";
import s from "./staff-directory.module.css";

type Cashier = { id: string; name: string; active: boolean; canAdjust: boolean };
type Entry = StaffPerson | (Cashier & { role: "cashier" });
type Overview = { people: StaffPerson[]; staff: Cashier[]; report: { id: string; name: string; open: number; cash: number; card: number }[] };
type Editor = { kind: "create"; role: PersonRole } | { kind: "edit" | "remove"; entry: Entry };
const amount = new Intl.NumberFormat("fa-IR");

export default function StaffDirectory({ initial }: { initial: Overview }) {
  const [overview, setOverview] = useState(initial);
  const [filter, setFilter] = useState<PersonRole | "all">("all");
  const [editor, setEditor] = useState<Editor | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const ref = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLElement | null>(null);
  const add = useRef<HTMLButtonElement>(null);
  const title = useId();
  const usernameHelp = useId();
  const passwordHelp = useId();
  const entries: Entry[] = [...overview.people, ...overview.staff.map(person => ({...person, role: "cashier" as const}))];
  const filtered = entries.filter(person => filter === "all" || filter === person.role);
  const shifts = new Map(overview.report.map(row => [row.id,row]));
  const totals = overview.report.reduce((sum, row) => ({open: sum.open + row.open, cash: sum.cash + row.cash, card: sum.card + row.card}), {open:0,cash:0,card:0});
  const deleting = editor?.kind === "remove";
  const editing = editor?.kind === "edit";
  const entry = editor && editor.kind !== "create" ? editor.entry : undefined;
  const role = editor?.kind === "create" ? editor.role : entry?.role;
  const cashier = role === "cashier";
  const noun = cashier ? personRoles.cashier : "شخص";
  const refresh = async () => setOverview(await staffRequest<Overview>("people"));
  function open(next: Editor, from: HTMLElement) {
    trigger.current = from;
    setError(""); setNotice(""); setShowPassword(false); setEditor(next);
    // Open the native dialog after React paints the selected form and its focus target.
    requestAnimationFrame(() => { if (ref.current && !ref.current.open) ref.current.showModal(); });
  }
  function closed() {
    setEditor(null); setShowPassword(false); setError("");
    requestAnimationFrame(() => (trigger.current?.isConnected ? trigger.current : add.current)?.focus());
  }
  async function reload() {
    setBusy(true); setError(""); setNotice("");
    try { await refresh(); setNotice("فهرست به‌روز شد."); }
    catch { setError("بازخوانی فهرست ناموفق بود."); }
    finally { setBusy(false); }
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editor || busy) return;
    const form = new FormData(event.currentTarget);
    setBusy(true); setError(""); setNotice("");
    try {
      if (editor.kind === "remove") await staffRequest(cashier ? "cashier-disable" : "person-remove", editor.entry.id);
      else {
        const name = String(form.get("name") ?? "").trim();
        if (cashier) {
          await staffRequest("cashier-save", {mode: editor.kind, id: entry?.id ?? cashierPrefix + String(form.get("username") ?? "").trim(), name,
            password: form.get("password") || undefined, active: editing ? form.has("active") : true, canAdjust: form.has("adjust")});
        } else await staffRequest("person-save", {id: entry?.id, name, role: form.get("role")});
      }
      ref.current?.close();
      try { await refresh(); setNotice(deleting ? (cashier ? "دسترسی صندوقدار قطع شد." : "شخص حذف شد.") : "اطلاعات ذخیره شد."); }
      catch { setNotice("تغییر ثبت شد، اما بازخوانی فهرست ناموفق بود؛ دکمهٔ بازخوانی را بزنید."); }
    } catch (cause) { setError(cause instanceof Error ? cause.message : "عملیات انجام نشد"); }
    finally { setBusy(false); }
  }
  return <section className={s.page} dir="rtl">
    <header className={s.heading}>
      <div><h1>تعریف اشخاص</h1><p>مدیریت افراد، نقش‌ها و حساب‌های صندوق این غرفه</p></div>
      <button ref={add} className={`btn ${s.button}`} type="button" disabled={busy} onClick={e => open({kind:"create",role:filter === "all" ? "prep" : filter},e.currentTarget)}><Plus size={18} aria-hidden="true" />{filter === "cashier" ? "افزودن صندوقدار" : "افزودن شخص"}</button>
    </header>
    <dl className={s.metrics} aria-label="خلاصهٔ صندوق">
      <div><dt>شیفت‌های باز صندوق</dt><dd>{amount.format(totals.open)}</dd></div>
      <div><dt>دریافتی نقدی امروز</dt><dd>{amount.format(totals.cash)} <small>تومان</small></dd></div>
      <div><dt>دریافتی کارتی امروز</dt><dd>{amount.format(totals.card)} <small>تومان</small></dd></div>
    </dl>
    {overview.report.some(row => !overview.staff.some(person => person.id === row.id)) && <details className={`panel ${s.list}`}><summary>سایر دریافت‌کنندگان غرفه</summary><ul>{overview.report.filter(row => !overview.staff.some(person => person.id === row.id)).map(row => <li key={row.id}>{row.name} — نقدی: {amount.format(row.cash)} تومان، کارتی: {amount.format(row.card)} تومان{row.open ? "، شیفت باز" : ""}</li>)}</ul></details>}
    <section className={`panel ${s.list}`}>
      <div className={s.bar}><h2><Users size={20} aria-hidden="true" /> افراد این غرفه</h2><button className={`action ${s.button}`} type="button" disabled={busy} onClick={() => void reload()}><RefreshCw size={16} aria-hidden="true" /> بازخوانی</button></div>
      <div className={s.filters} role="group" aria-label="فیلتر نقش">
        {(["all", ...Object.keys(personRoles)] as (PersonRole | "all")[]).map(key => <button key={key} type="button" aria-pressed={filter === key} onClick={() => setFilter(key)}>{key === "all" ? "همه" : personRoles[key]}</button>)}
      </div>
      {notice && <p role="status" className={s.notice}>{notice}</p>}
      {error && !editor && <p role="alert" className={s.error}>{error}</p>}
      {!filtered.length ? <p className={s.empty}>برای این فیلتر شخصی ثبت نشده است.</p> : <div className={s.tableWrap}><table className={s.table}>
        <thead><tr><th scope="col">نام</th><th scope="col">نقش</th><th scope="col">وضعیت صندوق</th><th scope="col">نقدی امروز</th><th scope="col">کارتی امروز</th><th scope="col">عملیات</th></tr></thead>
        <tbody>{filtered.map(person => {
          const isCashier = person.role === "cashier";
          const shift = isCashier ? shifts.get(person.id) : undefined;
          return <tr key={person.id}>
            <th scope="row">{person.name}{isCashier && <small className={s.handle}><bdi>{person.id}</bdi></small>}</th>
            <td>{personRoles[person.role]}</td><td>{isCashier ? <span className={s.badge} data-open={!!shift?.open}>{!person.active ? "غیرفعال" : shift?.open ? "شیفت باز" : "بدون شیفت باز"}</span> : "—"}</td>
            <td>{isCashier ? amount.format(shift?.cash ?? 0) : "—"}</td><td>{isCashier ? amount.format(shift?.card ?? 0) : "—"}</td>
            <td><div className={s.rowActions}><button className={`icon ${s.icon}`} disabled={busy} type="button" aria-label={`ویرایش ${person.name}`} title="ویرایش" onClick={e => open({kind:"edit",entry:person},e.currentTarget)}><Pencil size={16} aria-hidden="true" /></button>
            {(!isCashier || person.active) && <button className={`icon ${s.icon} ${s.remove}`} disabled={busy} type="button" aria-label={`حذف ${person.name}`} title="حذف" onClick={e => open({kind:"remove",entry:person},e.currentTarget)}><Trash2 size={16} aria-hidden="true" /></button>}</div></td>
          </tr>;
        })}</tbody>
      </table></div>}
    </section>
    <dialog ref={ref} className={s.dialog} aria-labelledby={title} onClose={closed} onCancel={e => { if (busy) e.preventDefault(); }}>
      {editor && <form onSubmit={submit} className={s.form}>
        <div className={s.modalHead}><div><h2 id={title}>{deleting ? `حذف ${noun}` : editing ? `ویرایش ${noun}` : `افزودن ${noun}`}</h2><p>{cashier ? "حساب ورود مستقل برای همین غرفه" : "ثبت اطلاعات و نقش در همین غرفه"}</p></div><button className={`icon ${s.icon}`} type="button" aria-label="بستن" disabled={busy} onClick={() => ref.current?.close()}><X size={18} aria-hidden="true" /></button></div>
        <div className={s.modalBody}>
          {deleting ? <p>«{entry?.name}» {cashier ? "دیگر به صندوق دسترسی نخواهد داشت. سوابق مالی حفظ می‌شوند و برای قطع دسترسی ابتدا باید شیفت باز تسویه شود." : "از فهرست این غرفه حذف می‌شود."}</p> : <fieldset className={s.fields} disabled={busy}>
            <legend>اطلاعات {cashier ? "حساب" : "شخص"}</legend>
            <label className={s.field}><span>نام {noun}</span><input autoFocus name="name" defaultValue={entry?.name} placeholder="مثلاً نازنین احمدی" minLength={3} maxLength={80} required /></label>
            {(!cashier || !editing) && <label className={s.field}><span>نقش</span><select name="role" value={role} onChange={e => { const next = e.target.value as PersonRole; if (editor.kind === "create") setEditor({kind:"create",role:next}); else if (editor.entry.role !== "cashier" && next !== "cashier") setEditor({kind:"edit",entry:{...editor.entry,role:next}}); }}>
              {staffRoles.map(key => <option key={key} value={key}>{personRoles[key]}</option>)}{!editing && <option value="cashier">{personRoles.cashier}</option>}
            </select></label>}{cashier && <>
              <label className={s.field}><span>نام کاربری</span><span className={s.controlGroup} dir="ltr"><span>{cashierPrefix}</span><input name="username" defaultValue={entry?.id.slice(cashierPrefix.length)} readOnly={editing} placeholder="nazanin" autoComplete="off" autoCapitalize="none" spellCheck={false} pattern={cashierUsernamePattern} aria-describedby={usernameHelp} required /></span><small id={usernameHelp}>{editing ? "نام کاربری پس از ایجاد تغییر نمی‌کند." : "حروف کوچک انگلیسی، عدد، نقطه، خط تیره یا زیرخط"}</small></label>
              <label className={`${s.field} ${s.full}`} htmlFor={`${title}-password`}><span>{editing ? "گذرواژهٔ جدید (اختیاری)" : "گذرواژه"}</span><span className={s.controlGroup} dir="ltr"><input id={`${title}-password`} name="password" type={showPassword ? "text" : "password"} autoComplete="new-password" minLength={cashierPasswordMin} maxLength={128} aria-describedby={passwordHelp} required={!editing} /><button className={s.eye} type="button" aria-label={showPassword ? "پنهان‌کردن گذرواژه" : "نمایش گذرواژه"} aria-pressed={showPassword} onClick={() => setShowPassword(value => !value)}>{showPassword ? <EyeOff size={18} /> : <Eye size={18} />}</button></span><small id={passwordHelp}>حداقل {amount.format(cashierPasswordMin)} نویسه{editing ? "؛ برای حفظ گذرواژهٔ قبلی خالی بگذارید." : ""}</small></label>
              <div className={`${s.permissions} ${s.full}`}><strong><ShieldCheck size={18} aria-hidden="true" /> دسترسی‌ها</strong>
                <label className={s.switchRow}><span>ویرایش و مرجوعی فیش خود<small>فقط برای فیش‌های همین صندوقدار</small></span><input className={s.switch} name="adjust" type="checkbox" role="switch" defaultChecked={entry?.role === "cashier" && entry.canAdjust} /></label>
                {entry?.role === "cashier" && <label className={s.switchRow}><span>حساب فعال</span><input className={s.switch} name="active" type="checkbox" role="switch" defaultChecked={entry.active} /></label>}
              </div>
            </>}
          </fieldset>}
          {error && <p role="alert" className={s.error}>{error}</p>}
        </div>
        <div className={s.footer}><button className={`action ${s.button}`} type="button" disabled={busy} autoFocus={deleting} onClick={() => ref.current?.close()}>انصراف</button><button className={`btn ${s.button} ${deleting ? s.danger : ""}`} type="submit" disabled={busy}>{busy ? "در حال ثبت…" : deleting ? "تأیید حذف" : editing ? "ذخیرهٔ تغییرات" : cashier ? "ایجاد حساب" : "ثبت شخص"}</button></div>
      </form>}
    </dialog>
  </section>;
}
