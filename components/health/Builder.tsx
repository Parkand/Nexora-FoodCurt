"use client";
import { useState, type FormEvent } from "react";
import { Archive, ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { fieldTypes, visitLabels, type Question, type Template, type VisitType } from "@/domain/health";
import { Feedback, useSave } from "./shared";
import s from "./health.module.css";

export default function Builder({ templates, bank }: { templates: Template[]; bank: Question[] }) {
  const [editing, setEditing] = useState<Template>(), [title, setTitle] = useState(""), [type, setType] = useState<VisitType>("expert");
  const [fields, setFields] = useState<Question[]>([]), [reuse, setReuse] = useState("");
  const { save, busy, message, error } = useSave();
  const edit = (template?: Template) => { setEditing(template); setTitle(template?.title ?? ""); setType(template?.type ?? "expert"); setFields(template?.fields ?? []); setReuse(""); };
  const update = (id: string, change: Partial<Question>) => setFields(fields.map(field => field.id === id ? { ...field, ...change } : field));
  function move(index: number, offset: number) {
    const next = [...fields]; [next[index], next[index + offset]] = [next[index + offset], next[index]]; setFields(next);
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (await save({ action: "template", id: editing?.id, version: editing?.version, title, type, fields }, "نسخهٔ جدید فرم ذخیره شد.")) edit();
  }
  return <div className={s.split}><form className={s.card} onSubmit={submit}>
    <div className={s.heading}><div><h2>{editing ? "ویرایش فرم" : "ساخت فرم بهداشت"}</h2><p>تغییر فرم، پاسخ‌های ثبت‌شده در نسخه‌های قبلی را عوض نمی‌کند.</p></div>
      {editing && <button className={s.secondary} type="button" disabled={busy} onClick={() => edit()}>فرم جدید</button>}</div>
    <div className={s.grid}><label>عنوان فرم<input required maxLength={140} value={title} onChange={e => setTitle(e.target.value)} /></label>
      <label>نوع فرم<select value={type} disabled={!!editing} onChange={e => setType(e.target.value as VisitType)}>{Object.entries(visitLabels).map(([k, name]) => <option key={k} value={k}>{name}</option>)}</select></label></div>
    <div className={s.stack}>{fields.map((field, i) => <fieldset className={s.question} key={field.id}><legend>سؤال {(i + 1).toLocaleString("fa-IR")}</legend>
      <div className={s.grid}><label>عنوان سؤال یا مورد نقص<input required maxLength={200} value={field.label} onChange={e => update(field.id, { label: e.target.value })}/></label>
        <label>نوع پاسخ<select value={field.type} onChange={e => update(field.id, { type: e.target.value as Question["type"] })}>{Object.entries(fieldTypes).map(([k, name]) => <option key={k} value={k}>{name}</option>)}</select></label></div>
      <div className={s.heading}><label className={s.check}><input type="checkbox" checked={field.required} onChange={e => update(field.id, { required: e.target.checked })}/> پاسخ اجباری</label><div className={s.actions}>
        <button type="button" className={s.secondary} aria-label={`بالا بردن سؤال ${i + 1}`} disabled={!i} onClick={() => move(i, -1)}><ArrowUp size={16}/></button>
        <button type="button" className={s.secondary} aria-label={`پایین بردن سؤال ${i + 1}`} disabled={i + 1 === fields.length} onClick={() => move(i, 1)}><ArrowDown size={16}/></button>
        <button type="button" className={s.secondary} aria-label={`حذف سؤال ${i + 1}`} onClick={() => setFields(fields.filter(item => item.id !== field.id))}><Trash2 size={16}/></button></div></div>
      </fieldset>)}</div>
    <div className={s.actions}><button type="button" className={s.secondary} disabled={fields.length >= 40} onClick={() => setFields([...fields, { id: crypto.randomUUID(), label: "", type: "status", required: true }])}><Plus size={16}/> سؤال جدید</button>
      <select aria-label="بانک موارد" value={reuse} onChange={e => setReuse(e.target.value)}><option value="">انتخاب از بانک موارد</option>{[...bank].sort((a,b) => a.label.localeCompare(b.label,"fa")).filter(item => !fields.some(field => field.id === item.id)).map(item => <option key={item.id} value={item.id}>{item.label}</option>)}</select>
      <button type="button" className={s.secondary} disabled={!reuse || fields.length >= 40} onClick={() => { const found = bank.find(item => item.id === reuse); if (found) setFields([...fields, found]); setReuse(""); }}>افزودن مورد</button></div>
    <button className={s.primary} disabled={busy || !fields.length}>ذخیرهٔ نسخهٔ فرم</button><Feedback message={message} error={error}/>
  </form><aside className={s.card}><h2>قالب‌های فرم</h2>{!templates.length && <p>هنوز فرمی ساخته نشده است.</p>}
    {templates.map(template => <section className={s.question} key={template.id}><h3>{template.title}</h3><p>{visitLabels[template.type]} · نسخهٔ {template.version.toLocaleString("fa-IR")}</p>
      <div className={s.actions}><button type="button" className={s.secondary} disabled={busy || template.archived} onClick={() => edit(template)}>ویرایش</button>
      <button type="button" className={s.secondary} disabled={busy || editing?.id === template.id} onClick={() => save({ action: "archive", id: template.id, version: template.version }, template.archived ? "فرم دوباره فعال شد." : "فرم بایگانی شد.")}><Archive size={16}/>{template.archived ? "فعال‌کردن دوباره" : "بایگانی"}</button></div></section>)}</aside></div>;
}
