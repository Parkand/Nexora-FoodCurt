"use client";
import { useState, type FormEvent } from "react";
import Link from "next/link";
import { Inbox, Send } from "lucide-react";
import { faDate } from "@/domain/calendar";
import { reportGroups, type ReportGroup, type Routes } from "@/domain/health";
import type { reportDesk } from "@/server/health";
import { Feedback, useSave } from "./shared";
import s from "./health.module.css";

type Data = Awaited<ReturnType<typeof reportDesk>>;
const groups = Object.keys(reportGroups) as ReportGroup[];
export function ReportPolicy({ routes }: { routes: Routes }) {
  const [from, setFrom] = useState<ReportGroup>("hygiene"), [draft, setDraft] = useState(routes);
  const { save, busy, message, error } = useSave();
  return <form className={`${s.card} ${s.policy}`} onSubmit={e => { e.preventDefault(); void save({ action: "policy", routes: draft }, "مسیرهای ارسال ذخیره شدند."); }}>
    <p>هر مسیر فقط در جهت فرستنده به گیرنده عمل می‌کند. مسیرهای فعال‌نشده بسته‌اند و بر پاسخ به مکاتبات اثر ندارند.</p>
    <label>گروه فرستنده<select value={from} onChange={e => setFrom(e.target.value as ReportGroup)}>{groups.map(group => <option key={group} value={group}>{reportGroups[group]}</option>)}</select></label>
    <fieldset className={s.question}><legend>گروه‌های گیرندهٔ مجاز برای {reportGroups[from]}</legend><div className={s.grid}>{groups.map(group => <label className={s.check} key={group}><input type="checkbox" checked={!!draft[from]?.includes(group)} onChange={e => {
      const active = draft[from] ?? []; setDraft({ ...draft, [from]: e.target.checked ? [...active, group] : active.filter(item => item !== group) });
    }}/>{reportGroups[group]}</label>)}</div></fieldset>
    <p>مسیر به گروه غرفه‌ها همیشه به یک غرفه محدود است. برای ارسال نتیجهٔ بازرسی به هر دو مقصد، مسیر «بهداشت» به «مدیریت» و «غرفه‌ها» را فعال کنید.</p>
    <button className={s.primary} disabled={busy}>ذخیرهٔ مجوزهای ارسال</button><Feedback message={message} error={error}/>
  </form>;
}
export default function ReportDesk({ selected, reports, role, userId, recipients, targets }: Data & { selected?: string }) {
  const selectedReport = reports.find(report => report.id === selected);
  const [tab, setTab] = useState<"inbox" | "sent" | "create">(selectedReport?.author === userId ? "sent" : "inbox");
  const [to, setTo] = useState<ReportGroup[]>([]), [stall, setStall] = useState(role === "stall" ? targets[0]?.id ?? "" : "");
  const { save, busy, message, error } = useSave();
  const visible = reports.filter(report => tab === "sent" ? report.author === userId : report.to.includes(role) && (role !== "stall" || report.stall === targets[0]?.id || report.author !== userId));
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const form = new FormData(event.currentTarget);
    if (await save({ action: "report", title: form.get("title"), body: form.get("body"), to, stall }, "گزارش فرستاده شد.")) { setTo([]); setTab("sent"); }
  }
  return <div className={s.shell}><nav className={s.toolbar} aria-label="کارتابل گزارش‌ها"><div className={s.actions}>
    <button className={s.tab} type="button" aria-pressed={tab === "inbox"} onClick={() => setTab("inbox")}><Inbox size={16}/> دریافتی‌ها</button>
    <button className={s.tab} type="button" aria-pressed={tab === "sent"} onClick={() => setTab("sent")}><Send size={16}/> ارسال‌شده‌ها</button></div>
    <button className={s.tab} type="button" aria-pressed={tab === "create"} onClick={() => setTab("create")}>گزارش جدید</button>
  </nav><Feedback message={message} error={error}/>
  {tab === "create" ? <form className={s.card} onSubmit={submit}><h2>ارسال گزارش جدید</h2><p>برای ارسال گزارش نیازی به دریافت نامه یا پاسخ‌دادن به مکاتبه نیست.</p>
    {!recipients.length ? <p className={s.empty}>مدیریت هنوز برای گروه شما مسیر ارسالی فعال نکرده است.</p> : <>
    <fieldset className={s.question}><legend>گیرنده‌ها</legend><div className={s.grid}>{recipients.map(group => <label className={s.check} key={group}><input type="checkbox" checked={to.includes(group)} onChange={e => setTo(e.target.checked ? [...to, group] : to.filter(v => v !== group))}/>{reportGroups[group]}</label>)}</div></fieldset>
    {to.includes("stall") && <label>غرفهٔ مقصد<select required disabled={role === "stall" && !!stall} value={stall} onChange={e => setStall(e.target.value)}><option value="">انتخاب غرفه</option>{targets.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>}
    <label>عنوان گزارش<input name="title" maxLength={140} required/></label><label>متن گزارش<textarea rows={6} name="body" maxLength={6000} required/></label>
    <button className={s.primary} disabled={busy || !to.length || (to.includes("stall") && !stall)}><Send size={16}/> ارسال گزارش</button></>}
  </form> : visible.length ? visible.map(report => <details className={s.card} key={report.id} open={selected === report.id || undefined}><summary className={s.summary}><span><strong>{report.title}</strong><small>{report.authorName} · {reportGroups[report.from]} · {faDate(report.sentAt)}</small></span></summary>
    <div className={s.details}><p>گیرنده‌ها: {report.to.map(group => group === "stall" ? `غرفهٔ ${report.stallName}` : reportGroups[group]).join("، ")}</p><p className={s.reportText}>{report.body}</p>
    {report.visitId && <Link className={s.secondary} href={`/hygiene?visit=${report.visitId}`}>مشاهدهٔ پروندهٔ بازرسی و نواقص</Link>}</div></details>) : <p className={s.empty}>{selected && !selectedReport ? "این گزارش در دسترس نیست." : "هنوز گزارشی در این بخش نیست."}</p>}
  </div>;
}
