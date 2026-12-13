"use client";
import { useState, type FormEvent } from "react";
import Link from "next/link";
import { ClipboardCheck, FilePlus2, History, ListChecks, Send } from "lucide-react";
import { faDate } from "@/domain/calendar";
import { severities, statuses, visitLabels, type Defect, type Visit } from "@/domain/health";
import type { healthDesk } from "@/server/health";
import Builder from "./Builder";
import VisitForm from "./VisitForm";
import { toast } from "@/components/shared/client";
import { Day, useSave } from "./shared";
import s from "./health.module.css";

type Data = Awaited<ReturnType<typeof healthDesk>>;
const faStamp = (time: string) => new Intl.DateTimeFormat("fa-IR", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Tehran" }).format(new Date(time));
const state = (d: Defect, today: string) => d.confirmedAt ? "confirmed" : d.claimedAt ? "claimed" : d.deadline && d.deadline < today ? "late" : "open";
const statusLabel = { open: "باز", late: "سررسیدگذشته", claimed: "در انتظار تأیید رفع", confirmed: "رفع تأیید شد" };
function VisitCard({ visit, role, today, canShare, selected }: Pick<Data, "role" | "today" | "canShare"> & { visit: Visit; selected: boolean }) {
  const { save, busy } = useSave();
  const hasDefect = Object.values(visit.answers).some(answer => answer.defect);
  return <details id={visit.id} className={s.card} open={selected || undefined}><summary className={s.summary}><span><strong>{visit.template.title}</strong><small>{visit.targetName} · {faDate(visit.date)} · <bdi>{visit.time}</bdi></small></span>
    <span className={`${s.badge} ${hasDefect ? s.open : s.confirmed}`}>{hasDefect ? "نقص ثبت شده" : "بدون نقص ثبت‌شده"}</span></summary>
    <div className={s.details}><p>ثبت سیستم: {faStamp(visit.recordedAt)} • {visit.authorName} • نسخهٔ {visit.template.version.toLocaleString("fa-IR")}</p>
    {visit.template.fields.map(field => {
      const item = visit.answers[field.id], defect = item?.defect;
      const claim = async (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); const form = event.currentTarget; await save({ action: "claim", visit: visit.id, field: field.id, note: new FormData(form).get("note") }, "اعلام رفع ثبت شد."); };
      return <section key={field.id} className={s.question}><h3>{field.label}</h3><p>{field.type === "status" && item?.value ? statuses[item.value as keyof typeof statuses] : item?.value || "بدون پاسخ"}</p>
        {defect && <div className={s.defect}><div className={s.actions}><span className={`${s.badge} ${s[state(defect,today)]}`}>{statusLabel[state(defect,today)]}</span><span>شدت: {severities[defect.severity]} · مهلت: {faDate(defect.deadline)}</span></div><p>{defect.note}</p>
          {defect.image && <a className={s.secondary} href={`/api/health?image=${defect.image}`} target="_blank" rel="noreferrer">مشاهدهٔ تصویر خصوصی</a>}
          {defect.claimedAt && <p>اعلام رفع: {faStamp(defect.claimedAt)} — {defect.fixNote}</p>}
          {defect.confirmedAt && <p>زمان تأیید: {faStamp(defect.confirmedAt)}</p>}
          {role === "stall" && !defect.claimedAt && <form className={s.stack} onSubmit={claim}><label>شرح اقدام انجام‌شده<textarea name="note" required maxLength={1500}/></label><button className={s.secondary} disabled={busy}>اعلام رفع نقص</button></form>}
          {role === "hygiene" && defect.claimedAt && !defect.confirmedAt && <button className={s.secondary} disabled={busy} onClick={() => save({ action: "confirm", visit: visit.id, field: field.id }, "رفع نقص تأیید شد.")}>تأیید رفع نقص</button>}</div>}
      </section>;
    })}
    {visit.sharedId && <Link className={s.secondary} href={`/reports?report=${visit.sharedId}`}>باز کردن گزارش ارسال‌شده</Link>}
    {role === "hygiene" && visit.template.type === "expert" && !visit.sharedId && <><button className={s.primary} disabled={busy || !canShare} onClick={() => save({ action: "share", visit: visit.id }, "نتیجه به غرفهٔ مربوط و مدیریت ارسال شد.")}><Send size={16}/> ارسال نتیجه به غرفه و مدیریت</button>
      {!canShare && <p>مدیریت باید هر دو مسیر «بهداشت به مدیریت» و «بهداشت به غرفه‌ها» را فعال کند.</p>}</>}
    </div></details>;
}
export default function HealthDesk({ selected, ...data }: Data & { selected?: string }) {
  const selectedVisit = data.visits.find(item => item.id === selected);
  const [tab, setTab] = useState(selectedVisit?.template.type ?? (data.role === "stall" ? "self" : "expert"));
  const [view, setView] = useState<"history" | "new" | "builder">("history");
  const [from, setFrom] = useState(""), [to, setTo] = useState(""), [target, setTarget] = useState(""), [status, setStatus] = useState("");
  function changeRange(nextFrom: string, nextTo: string) {
    setFrom(nextFrom); setTo(nextTo);
    if (nextFrom && nextTo && nextFrom > nextTo) toast("تاریخ شروع نباید بعد از پایان بازه باشد.", true);
  }
  const results = data.visits.filter(visit => visit.template.type === tab && (!from || visit.date >= from) && (!to || visit.date <= to) && (!target || visit.target === target) && (!status || Object.values(visit.answers).some(item => item.defect && state(item.defect, data.today) === status)));
  const targets = new Map([...data.targets.map(item => [item.id, item.name] as const), ...data.visits.map(item => [item.target, item.targetName] as const)]);
  const allowedNew = data.role === "hygiene" ? tab === "expert" : data.role === "stall" && tab === "self";
  return <div className={s.shell}>
    <nav className={s.toolbar} aria-label="جریان‌های بازرسی"><div className={s.actions}>{Object.entries(visitLabels).map(([key, label]) => <button type="button" className={s.tab} aria-pressed={view !== "builder" && tab === key} key={key} onClick={() => { setTab(key as keyof typeof visitLabels); setView("history"); }}><ClipboardCheck size={17}/>{label}</button>)}</div>
    {data.role === "hygiene" && <button className={s.tab} type="button" aria-pressed={view === "builder"} onClick={() => setView(view === "builder" ? "history" : "builder")}><ListChecks size={17}/> فرم‌ساز بهداشت</button>}</nav>
    {view === "builder" ? <Builder templates={data.templates} bank={data.bank}/> : <>
      {allowedNew && <div className={s.actions}>{view === "history" ? <button type="button" className={s.primary} onClick={() => setView("new")}><FilePlus2 size={17}/> ثبت {visitLabels[tab]}</button> : <button className={s.secondary} type="button" onClick={() => setView("history")}><History size={17}/> برگشت به سوابق</button>}</div>}
      {view === "new" ? <VisitForm key={tab} templates={data.templates} targets={data.targets} today={data.today} type={tab}/> : <>
        <section className={s.card}><h2>سوابق {visitLabels[tab]}</h2><p>فیلتر تاریخ بر اساس روز انجام بازدید است، نه زمان ثبت.</p><div className={s.grid}>
          <Day label="از تاریخ" value={from} today={data.today} onChange={value => changeRange(value, to)} optional/><Day label="تا تاریخ" value={to} today={data.today} onChange={value => changeRange(from, value)} optional/>
          {data.role !== "stall" && <label>غرفه<select value={target} onChange={e => setTarget(e.target.value)}><option value="">همهٔ غرفه‌ها</option>{[...targets].map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>}
          <label>وضعیت نقص<select value={status} onChange={e => setStatus(e.target.value)}><option value="">همهٔ وضعیت‌ها</option>{Object.entries(statusLabel).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label></div>
          </section>
        {results.length ? results.map(visit => <VisitCard key={visit.id} {...{ visit, role: data.role, today: data.today, canShare: data.canShare, selected: visit.id === selected }}/>) : <p className={s.empty}>{selected && !selectedVisit ? "این بازرسی در دسترس نیست." : "در این بخش سابقه‌ای مطابق فیلترها پیدا نشد."}</p>}
      </>}
    </>}
  </div>;
}
