"use client";
import { useState, type FormEvent } from "react";
import { digits } from "@/domain/rules";
import { severities, statuses, visitLabels, type Answer, type HealthTarget, type Template, type VisitType } from "@/domain/health";
import { Day, Feedback, useSave } from "./shared";
import s from "./health.module.css";

export default function VisitForm({ templates, targets, today, type }: { templates: Template[]; targets: HealthTarget[]; today: string; type: VisitType }) {
  const [templateId, setTemplateId] = useState(""), [target, setTarget] = useState(targets.length === 1 ? targets[0].id : "");
  const [date, setDate] = useState(today), [time, setTime] = useState(""), [answers, setAnswers] = useState<Record<string, Answer>>({});
  const [photos, setPhotos] = useState<Record<string, File>>({}), [fileError, setFileError] = useState("");
  const { save, busy, message, error } = useSave();
  const available = templates.filter(item => item.type === type && !item.archived);
  const template = available.find(item => item.id === templateId);
  function changeValue(id: string, value: string) {
    setAnswers({ ...answers, [id]: { value, defect: value === "defect" ? (answers[id]?.defect ?? { note: "", deadline: "", severity: "medium" }) : undefined } });
    if (value !== "defect" && photos[id]) { const next = { ...photos }; delete next[id]; setPhotos(next); setFileError(""); }
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (template && await save({ action: "visit", type, template: template.id, version: template.version, target, date, time, answers }, "بازدید نهایی شد و در سوابق قابل مشاهده است.", photos)) {
      setTemplateId(""); setAnswers({}); setPhotos({}); setTime("");
    }
  }
  return <form className={s.card} onSubmit={submit}>
    <div className={s.heading}><div><h2>ثبت {visitLabels[type]}</h2><p>تاریخ و ساعت واقعی بازدید را ثبت کنید؛ زمان ثبت به‌صورت خودکار ذخیره می‌شود.</p></div></div>
    {!available.length && <p className={s.empty}>هنوز فرم فعالی برای این نوع بازدید منتشر نشده است.</p>}
    {!targets.length && <p className={s.empty}>غرفهٔ فعالی برای ثبت بازدید در دسترس نیست.</p>}
    {!!available.length && !!targets.length && <>
      <div className={s.grid}><label>غرفه<select required value={target} disabled={targets.length === 1} onChange={e => setTarget(e.target.value)}><option value="">انتخاب غرفه</option>{targets.map(item => <option value={item.id} key={item.id}>{item.name}</option>)}</select></label>
      <label>قالب فرم<select required value={templateId} onChange={e => { setTemplateId(e.target.value); setAnswers({}); setPhotos({}); setFileError(""); }}><option value="">انتخاب فرم</option>{available.map(item => <option value={item.id} key={item.id}>{item.title}</option>)}</select></label>
      <Day label="تاریخ انجام" today={today} value={date} onChange={setDate}/><label>ساعت انجام (تهران)<input required type="time" value={time} onChange={e => setTime(e.target.value)}/></label></div>
      {template && <div className={s.stack} key={`${template.id}:${template.version}`}>{template.fields.map((field, i) => {
        const answer = answers[field.id], defect = answer?.defect;
        const update = (change: Partial<NonNullable<Answer["defect"]>>) => defect && setAnswers({ ...answers, [field.id]: { ...answer, defect: { ...defect, ...change } } });
        return <fieldset className={s.question} key={field.id}><legend>{(i + 1).toLocaleString("fa-IR")} — {field.label}{!field.required && " (اختیاری)"}</legend>
          <label>پاسخ {field.type === "status" ? <select required={field.required} value={answer?.value ?? ""} onChange={e => changeValue(field.id, e.target.value)}><option value="">انتخاب وضعیت</option>{Object.entries(statuses).map(([key, label]) => <option value={key} key={key}>{label}</option>)}</select> : field.type === "number" ? <input inputMode="decimal" required={field.required} maxLength={60} value={answer?.value ?? ""} onChange={e => changeValue(field.id, digits(e.target.value).replace("٫", "."))} /> : <textarea required={field.required} maxLength={1200} value={answer?.value ?? ""} onChange={e => changeValue(field.id, e.target.value)}/>}</label>
          {defect && field.type === "status" && <div className={s.defect}><label>شرح نقص<textarea required maxLength={1500} value={defect.note} onChange={e => update({ note: e.target.value })}/></label>
            <div className={s.grid}><label>شدت نقص<select value={defect.severity} onChange={e => update({ severity: e.target.value as keyof typeof severities })}>{Object.entries(severities).map(([k, v]) => <option value={k} key={k}>{v}</option>)}</select></label>
            <Day label="مهلت رفع (اختیاری)" today={today} value={defect.deadline} onChange={deadline => update({ deadline })} optional/></div>
            <label>تصویر نقص (اختیاری)<input type="file" accept="image/jpeg,image/png,image/webp" onChange={e => {
              const file = e.target.files?.[0], next = { ...photos }; delete next[field.id]; setFileError("");
              if (file && (file.size > 5_000_000 || Object.keys(next).length >= 3)) { e.target.value = ""; setFileError("در هر بازدید حداکثر سه تصویر، هرکدام تا ۵ مگابایت، مجاز است."); }
              else if (file) next[field.id] = file;
              setPhotos(next);
            }}/></label></div>}
        </fieldset>;
      })}</div>}
      {!!template && <button className={s.primary} disabled={busy}>{busy ? "در حال ثبت…" : "ثبت نهایی بازدید"}</button>}
    </>}
    <Feedback message={fileError || message} error={!!fileError || error}/>
  </form>;
}
