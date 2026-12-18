import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { db, tx, type Conn } from "./db";
import { listStalls } from "./stalls";
import { readReportPolicy, writeReportPolicy } from "./report-policy";
import { notify } from "./notify";
import type { Actor } from "../domain/types";
import { canFileVisit, canReadReport, canReadVisit, fieldTypes, isGroup, isVisitType, severities, statuses, tehranToday, validDay,
  type Answer, type GeneralReport, type HealthTarget, type Question, type ReportGroup, type Routes, type Template, type Visit } from "../domain/health";

type Query = Pick<Conn, "query">;
export class HealthError extends Error { constructor(message: string, readonly status = 400) { super(message); } }
function demand(value: unknown, message: string, status = 400): asserts value { if (!value) throw new HealthError(message, status); }
const record = (value: unknown): Record<string, unknown> => value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
function text(value: unknown, limit: number, min = 1) {
  demand(typeof value === "string", "مقدار متنی نامعتبر است.");
  const result = value.trim();
  demand(result.length >= min && result.length <= limit, `طول متن باید بین ${min} و ${limit} نویسه باشد.`);
  return result;
}
const idPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const iso = (value: Date | string) => (value instanceof Date ? value.toISOString() : new Date(value).toISOString());

type TemplateRow = { id: string; title: string; version: number; type: Template["type"]; archived: boolean | null };
type QuestionRow = { id: string; label: string; type: Question["type"]; required: boolean };
type VisitRow = { id: string; target: string; target_name: string; template_id: string; template_version: number; date: string; time: string; recorded_at: Date; author: string; author_name: string; shared_id: string | null };
type AnswerRow = { question_id: string; value: string; defect_note: string | null; defect_deadline: string | null; defect_severity: string | null; image_id: string | null; claimed_at: Date | null; claimed_by: string | null; fix_note: string | null; confirmed_at: Date | null; confirmed_by: string | null };
type ReportRow = { id: string; author: string; author_name: string; from_group: ReportGroup; to_groups: ReportGroup[]; title: string; body: string; stall: string | null; stall_name: string | null; visit_id: string | null; sent_at: Date };

async function templateFields(templateId: string, version: number, query: Query): Promise<Question[]> {
  return (await query.query<QuestionRow>(
    `SELECT q.id, q.label, q.type, q.required
     FROM health_template_version_fields f JOIN health_questions q ON q.id = f.question_id
     WHERE f.template_id = $1 AND f.version = $2 ORDER BY f.position`,
    [templateId, version],
  )).rows;
}
function templateFrom(row: TemplateRow, fields: Question[]): Template {
  return {
    id: row.id, title: row.title, version: row.version, type: row.type, fields,
    ...(row.archived !== null ? { archived: row.archived } : {}),
  };
}
async function loadTemplate(id: unknown, query: Query = db): Promise<Template | undefined> {
  if (typeof id !== "string") return;
  const row = (await query.query<TemplateRow>("SELECT id, title, version, type, archived FROM health_templates WHERE id=$1", [id])).rows[0];
  if (!row) return;
  return templateFrom(row, await templateFields(row.id, row.version, query));
}
async function loadVersionTemplate(templateId: string, version: number, query: Query): Promise<Template> {
  const row = (await query.query<{ template_id: string; version: number; title: string; type: Template["type"] }>(
    "SELECT template_id, version, title, type FROM health_template_versions WHERE template_id=$1 AND version=$2",
    [templateId, version],
  )).rows[0];
  const fields = await templateFields(templateId, version, query);
  return { id: templateId, title: row?.title ?? "", version, type: row?.type ?? "self", fields };
}
function reportFrom(row: ReportRow): GeneralReport {
  return {
    id: row.id, author: row.author, authorName: row.author_name, from: row.from_group, to: row.to_groups,
    title: row.title, body: row.body,
    ...(row.stall !== null ? { stall: row.stall } : {}),
    ...(row.stall_name !== null ? { stallName: row.stall_name } : {}),
    ...(row.visit_id !== null ? { visitId: row.visit_id } : {}),
    sentAt: iso(row.sent_at),
  };
}
async function findReport(id: unknown, query: Query = db): Promise<GeneralReport | undefined> {
  if (typeof id !== "string") return;
  const row = (await query.query<ReportRow>("SELECT * FROM general_reports WHERE id=$1", [id])).rows[0];
  return row ? reportFrom(row) : undefined;
}
async function loadVisit(id: unknown, query: Query = db): Promise<Visit | undefined> {
  if (typeof id !== "string") return;
  return visitFromRow((await query.query<VisitRow>("SELECT * FROM health_visits WHERE id=$1", [id])).rows[0], query);
}
async function visitFromRow(row: VisitRow | undefined, query: Query): Promise<Visit | undefined> {
  if (!row) return;
  const template = await loadVersionTemplate(row.template_id, row.template_version, query);
  const rows = (await query.query<AnswerRow>(
    "SELECT * FROM health_visit_answers WHERE visit_id=$1 ORDER BY position",
    [row.id],
  )).rows;
  const answers: Visit["answers"] = {};
  for (const item of rows) {
    const answer: Answer = { value: item.value };
    if (item.defect_note !== null) {
      answer.defect = {
        note: item.defect_note,
        deadline: item.defect_deadline ?? "",
        severity: (item.defect_severity ?? "low") as keyof typeof severities,
        ...(item.image_id !== null ? { image: item.image_id } : {}),
        ...(item.claimed_at ? { claimedAt: iso(item.claimed_at) } : {}),
        ...(item.claimed_by !== null ? { claimedBy: item.claimed_by } : {}),
        ...(item.fix_note !== null ? { fixNote: item.fix_note } : {}),
        ...(item.confirmed_at ? { confirmedAt: iso(item.confirmed_at) } : {}),
        ...(item.confirmed_by !== null ? { confirmedBy: item.confirmed_by } : {}),
      };
    }
    answers[item.question_id] = answer;
  }
  return {
    id: row.id, template, target: row.target, targetName: row.target_name, date: row.date, time: row.time,
    recordedAt: iso(row.recorded_at), author: row.author, authorName: row.author_name, answers,
    ...(row.shared_id !== null ? { sharedId: row.shared_id } : {}),
  };
}
async function targets(query: Query = db): Promise<HealthTarget[]> {
  return (await listStalls(query)).filter(item => item.active !== false && !item.archivedAt)
    .map(({ id, name }) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name, "fa"));
}
async function policy(query: Query = db) { return await readReportPolicy(query); }
async function visibleReports(user: Actor, query: Query = db) {
  const rows = (await query.query<ReportRow>(
    `SELECT * FROM general_reports
     WHERE author=$1 OR ($2::text = ANY(to_groups) AND ($2::text <> 'stall' OR stall=$3))
     ORDER BY sent_at DESC`,
    [user.id, user.role, user.stall ?? ""],
  )).rows;
  return rows.map(reportFrom).filter(report => canReadReport(user, report));
}
async function sharedWith(visit: Visit, query: Query = db) { return findReport(visit.sharedId, query); }
export async function healthDesk(user: Actor) {
  demand(!user.disabledAt && ["manager", "hygiene", "stall"].includes(user.role), "دسترسی مجاز نیست.", 403);
  const templates = user.role === "manager" ? [] : await (async () => {
    const rows = (await db.query<TemplateRow>("SELECT id, title, version, type, archived FROM health_templates ORDER BY id")).rows;
    const result: Template[] = [];
    for (const row of rows) result.push(templateFrom(row, await templateFields(row.id, row.version, db)));
    return result;
  })();
  const stalls = await targets();
  const visitRows = user.role === "stall"
    ? (await db.query<VisitRow>("SELECT * FROM health_visits WHERE target=$1", [user.stall ?? ""])).rows
    : (await db.query<VisitRow>("SELECT * FROM health_visits ORDER BY id")).rows;
  const allVisits: Visit[] = [];
  for (const row of visitRows) { const visit = await visitFromRow(row, db); if (visit) allVisits.push(visit); }
  const reports = user.role === "stall" ? await visibleReports(user) : [];
  const routes = await policy();
  const bank: Question[] = user.role === "hygiene"
    ? (await db.query<QuestionRow>("SELECT id, label, type, required FROM health_questions ORDER BY id")).rows
    : [];
  const shared = new Map(reports.map(report => [report.id, report]));
  return {
    role: user.role, ownTarget: user.stall ?? "", targets: user.role === "stall" ? stalls.filter(stall => stall.id === user.stall) : stalls,
    templates: templates.filter(template => user.role === "hygiene" || (template.type === "self" && !template.archived)), bank,
    visits: allVisits.filter(visit => canReadVisit(user, visit, shared.get(visit.sharedId ?? "")))
      .sort((a, b) => (b.date + b.time + b.recordedAt).localeCompare(a.date + a.time + a.recordedAt)),
    canShare: !!routes.hygiene?.includes("stall") && routes.hygiene.includes("manager"),
    today: tehranToday(),
  };
}
export async function reportDesk(user: Actor) {
  demand(isGroup(user.role) && !user.disabledAt, "دسترسی مجاز نیست.", 403);
  const [reports, routes, stalls] = await Promise.all([visibleReports(user), policy(), targets()]);
  return { reports, userId: user.id, role: user.role, recipients: routes[user.role] ?? [],
    targets: user.role === "stall" ? stalls.filter(item => item.id === user.stall) : stalls };
}
export const reportPolicy = policy;

async function deliver(c: Conn, user: Actor, from: ReportGroup, to: ReportGroup[], title: string, body: string, stall?: HealthTarget, visitId?: string) {
  const allowed = (await policy(c))[from] ?? [];
  demand(to.length && to.every(group => allowed.includes(group)), "مدیریت مسیر ارسال به یکی از گروه‌ها را فعال نکرده است.", 403);
  if (to.includes("stall")) demand(stall, "غرفهٔ مقصد را مشخص کنید.");
  const accounts = (await c.query("SELECT id,data FROM accounts WHERE data->>'role'=ANY($1::text[]) AND coalesce(data->>'disabledAt','')='' AND (data->>'role'<>'stall' OR data->>'stall'=$2)", [to, stall?.id ?? ""])).rows;
  const receipt: GeneralReport = { id: randomUUID(), author: user.id, authorName: user.name, from, to, title, body, stall: stall?.id, stallName: stall?.name, visitId, sentAt: new Date().toISOString() };
  await c.query(
    `INSERT INTO general_reports(id, author, author_name, from_group, to_groups, title, body, stall, stall_name, visit_id, sent_at)
     VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
    [receipt.id, receipt.author, receipt.authorName, receipt.from, receipt.to, receipt.title, receipt.body,
     receipt.stall ?? null, receipt.stallName ?? null, receipt.visitId ?? null, receipt.sentAt],
  );
  for (const account of accounts) await notify(c, account.id, `گزارش جدید: ${title}`, `/reports?report=${receipt.id}`);
  return receipt;
}

export const maxPhotoBytes = 5_000_000;
export const maxVisitPhotos = 3;
async function preparePhotos(files: Map<string, File>) {
  demand(files.size <= maxVisitPhotos, "حداکثر سه تصویر در هر بازرسی مجاز است.");
  const images = new Map<string, { id: string; data: string }>();
  for (const [field, file] of files) {
    demand(idPattern.test(field) && file.size > 0 && file.size <= maxPhotoBytes, "حجم تصویر باید حداکثر ۵ مگابایت باشد.");
    try {
      const image = sharp(Buffer.from(await file.arrayBuffer()), { limitInputPixels: 24_000_000, failOn: "error" });
      const meta = await image.metadata();
      demand(["jpeg", "png", "webp"].includes(meta.format ?? "") && (meta.pages ?? 1) === 1, "فقط تصویر ثابت JPEG، PNG یا WebP مجاز است.");
      const bytes = await image.rotate().resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true }).webp({ quality: 80 }).toBuffer();
      images.set(field, { id: randomUUID(), data: bytes.toString("base64") });
    } catch (error) { if (error instanceof HealthError) throw error; throw new HealthError("خواندن این تصویر ممکن نیست."); }
  }
  return images;
}

export async function healthMutation(user: Actor, raw: unknown, files = new Map<string, File>()) {
  const input = record(raw);
  const role = user.role;
  demand(!user.disabledAt && isGroup(role), "دسترسی مجاز نیست.", 403);
  if (input.action === "visit") demand(isVisitType(input.type) && canFileVisit(user, input.type), "ثبت این نوع بازدید برای شما مجاز نیست.", 403);
  else demand(!files.size, "تصویر فقط برای ثبت نقص بازرسی مجاز است.");
  const photos = await preparePhotos(files);
  return tx(async c => {
    await c.query("SELECT pg_advisory_xact_lock(5124188)");
    if (input.action === "policy") {
      demand(role === "manager", "فقط مدیریت می‌تواند مجوزها را تغییر دهد.", 403);
      const next: Routes = {};
      for (const [from, to] of Object.entries(record(input.routes))) {
        demand(isGroup(from) && Array.isArray(to) && to.every(isGroup), "مسیر ارسال نامعتبر است.");
        next[from] = [...new Set<ReportGroup>(to)];
      }
      await writeReportPolicy(c, next);
    } else if (input.action === "report") {
      demand(Array.isArray(input.to) && input.to.length <= 8 && input.to.every(isGroup), "گیرنده‌ها نامعتبرند.");
      const recipients = [...new Set<ReportGroup>(input.to)];
      const stall = recipients.includes("stall") ? (await targets(c)).find(item => item.id === (role === "stall" ? user.stall : input.stall)) : undefined;
      const report = await deliver(c, user, role, recipients, text(input.title, 140), text(input.body, 6000), stall);
      return { id: report.id };
    } else if (input.action === "template" || input.action === "archive") {
      demand(role === "hygiene", "فرم‌ساز فقط در دسترس کارشناس بهداشت است.", 403);
      const previous = await loadTemplate(input.id, c);
      if (input.id) demand(previous && previous.version === input.version, "نسخهٔ فرم تغییر کرده؛ صفحه را تازه کنید.", 409);
      if (input.action === "archive") {
        demand(previous, "فرم یافت نشد.", 404);
        const archived = !previous.archived;
        await c.query("UPDATE health_templates SET archived=$2 WHERE id=$1", [previous.id, archived]);
      } else {
        const type = input.type;
        demand(isVisitType(type) && (!previous || previous.type === type), "نوع فرم معتبر نیست یا قابل تغییر نیست.");
        demand(!previous?.archived, "برای ویرایش، ابتدا فرم را از بایگانی خارج کنید.");
        demand(Array.isArray(input.fields) && input.fields.length > 0 && input.fields.length <= 40, "فرم باید بین ۱ تا ۴۰ سؤال داشته باشد.");
        const ids = new Set<string>();
        const fields: Question[] = input.fields.map(rawField => {
          const field = record(rawField);
          const id = typeof field.id === "string" && idPattern.test(field.id) ? field.id : randomUUID();
          demand(!ids.has(id), "یک سؤال نمی‌تواند دو بار در یک فرم قرار بگیرد.");
          ids.add(id);
          demand(typeof field.type === "string" && Object.hasOwn(fieldTypes, field.type), "نوع سؤال نامعتبر است.");
          return { id, label: text(field.label, 200), type: field.type as Question["type"], required: field.required === true };
        });
        const template: Template = { id: previous?.id ?? randomUUID(), type, title: text(input.title, 140), version: (previous?.version ?? 0) + 1, fields };
        for (const field of fields) {
          await c.query(
            `INSERT INTO health_questions(id, label, type, required) VALUES($1,$2,$3,$4)
             ON CONFLICT (id) DO UPDATE SET label=EXCLUDED.label, type=EXCLUDED.type, required=EXCLUDED.required`,
            [field.id, field.label, field.type, field.required],
          );
        }
        await c.query(
          `INSERT INTO health_template_versions(template_id, version, title, type) VALUES($1,$2,$3,$4)
           ON CONFLICT (template_id, version) DO UPDATE SET title=EXCLUDED.title, type=EXCLUDED.type`,
          [template.id, template.version, template.title, template.type],
        );
        await c.query("DELETE FROM health_template_version_fields WHERE template_id=$1 AND version=$2", [template.id, template.version]);
        for (const [position, field] of fields.entries()) {
          await c.query(
            "INSERT INTO health_template_version_fields(template_id, version, position, question_id) VALUES($1,$2,$3,$4)",
            [template.id, template.version, position, field.id],
          );
        }
        await c.query(
          `INSERT INTO health_templates(id, title, version, type, archived) VALUES($1,$2,$3,$4,NULL)
           ON CONFLICT (id) DO UPDATE SET title=EXCLUDED.title, version=EXCLUDED.version, type=EXCLUDED.type, archived=NULL`,
          [template.id, template.title, template.version, template.type],
        );
      }
    } else if (input.action === "visit") {
      const template = await loadTemplate(input.template, c);
      demand(template && !template.archived && template.version === input.version && template.type === input.type, "نسخهٔ فرم در دسترس نیست؛ صفحه را تازه کنید.", 409);
      const target = (await targets(c)).find(item => item.id === (role === "stall" ? user.stall : input.target));
      demand(target, "غرفهٔ معتبر را انتخاب کنید.");
      const { date, time } = input;
      demand(validDay(date) && date <= tehranToday() && date >= "1821-01-01", "تاریخ انجام معتبر نیست یا در آینده است.");
      demand(typeof time === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(time), "ساعت انجام معتبر نیست.");
      const source = record(input.answers);
      const answers: Visit["answers"] = {};
      const now = new Date().toISOString();
      const visit: Visit = { id: randomUUID(), target: target.id, targetName: target.name, template, date, time, recordedAt: now, author: user.id, authorName: user.name, answers };
      const pendingImages: { id: string; data: string }[] = [];
      for (const field of template.fields) {
        const answer = record(source[field.id]);
        const value = text(answer.value ?? "", 1200, field.required ? 1 : 0);
        if (value && field.type === "status") demand(Object.hasOwn(statuses, value), "وضعیت پاسخ نامعتبر است.");
        if (value && field.type === "number") demand(/^-?\d+(\.\d+)?$/.test(value) && Number.isFinite(Number(value)), "پاسخ عددی معتبر نیست.");
        const entry: Answer = { value };
        const image = photos.get(field.id);
        if (field.type === "status" && value === "defect") {
          const defect = record(answer.defect);
          const { deadline, severity } = defect;
          demand(!deadline || (validDay(deadline) && deadline >= date), "مهلت رفع نمی‌تواند قبل از تاریخ انجام باشد.");
          demand(typeof severity === "string" && Object.hasOwn(severities, severity), "شدت نقص را مشخص کنید.");
          entry.defect = { note: text(defect.note, 1500), deadline: typeof deadline === "string" ? deadline : "", severity: severity as keyof typeof severities, image: image?.id };
          if (image) { pendingImages.push(image); photos.delete(field.id); }
        }
        answers[field.id] = entry;
      }
      demand(!photos.size, "تصویر باید متعلق به یک نقص ثبت‌شده باشد.");
      await c.query(
        `INSERT INTO health_visits(id, target, target_name, template_id, template_version, date, time, recorded_at, author, author_name, shared_id)
         VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,NULL)`,
        [visit.id, visit.target, visit.targetName, template.id, template.version, visit.date, visit.time, visit.recordedAt, visit.author, visit.authorName],
      );
      for (const [position, field] of template.fields.entries()) {
        const entry = answers[field.id];
        const defect = entry.defect;
        await c.query(
          `INSERT INTO health_visit_answers(
             visit_id, question_id, position, value,
             defect_note, defect_deadline, defect_severity, image_id,
             claimed_at, claimed_by, fix_note, confirmed_at, confirmed_by
           ) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
          [visit.id, field.id, position, entry.value,
           defect ? defect.note : null, defect ? defect.deadline : null, defect ? defect.severity : null, defect?.image ?? null,
           null, null, null, null, null],
        );
      }
      for (const image of pendingImages) {
        await c.query("INSERT INTO health_images(id, visit_id, data) VALUES($1,$2,$3)", [image.id, visit.id, image.data]);
      }
      return { id: visit.id };
    } else if (input.action === "share" || input.action === "claim" || input.action === "confirm") {
      const visit = await loadVisit(input.visit, c);
      demand(visit && canReadVisit(user, visit, await sharedWith(visit, c)), "بازرسی یافت نشد.", 404);
      if (input.action === "share") {
        demand(role === "hygiene" && visit.template.type === "expert" && !visit.sharedId, "ارسال برای این بازرسی مجاز نیست یا قبلاً ارسال شده است.", 403);
        const target = (await targets(c)).find(item => item.id === visit.target);
        demand(target, "غرفهٔ مربوط دیگر فعال نیست.");
        const report = await deliver(c, user, role, ["stall", "manager"], `نتیجه بازرسی: ${target.name}`,
          "نتیجه، نواقص و مهلت‌های رفع در پروندهٔ بازرسی قابل مشاهده است.", target, visit.id);
        await c.query("UPDATE health_visits SET shared_id=$2 WHERE id=$1", [visit.id, report.id]);
      } else {
        demand(typeof input.field === "string" && visit.template.fields.some(field => field.id === input.field), "مورد یافت نشد.", 404);
        const field = input.field as string;
        const defect = visit.answers[field]?.defect;
        demand(defect, "نقص یافت نشد.", 404);
        if (input.action === "claim") {
          demand(role === "stall" && user.stall === visit.target && !defect.claimedAt, "اعلام رفع برای این مورد مجاز نیست.", 403);
          const fixNote = text(input.note, 1500);
          const claimedAt = new Date().toISOString();
          await c.query(
            "UPDATE health_visit_answers SET fix_note=$3, claimed_at=$4, claimed_by=$5 WHERE visit_id=$1 AND question_id=$2",
            [visit.id, field, fixNote, claimedAt, user.id],
          );
        } else {
          demand(role === "hygiene" && defect.claimedAt && !defect.confirmedAt, "تأیید رفع برای این مورد مجاز نیست.", 403);
          await c.query(
            "UPDATE health_visit_answers SET confirmed_at=$3, confirmed_by=$4 WHERE visit_id=$1 AND question_id=$2",
            [visit.id, field, new Date().toISOString(), user.id],
          );
        }
      }
    } else throw new HealthError("عملیات نامعتبر است.");
    return {};
  });
}

export async function readHealthImage(user: Actor, id: string) {
  if (!idPattern.test(id)) return;
  const found = (await db.query<{ id: string; visit_id: string }>("SELECT id, visit_id FROM health_images WHERE id=$1", [id])).rows[0];
  if (!found) return;
  const visit = await loadVisit(found.visit_id);
  if (!visit || !canReadVisit(user, visit, await sharedWith(visit))) return;
  const content = (await db.query<{ data: string }>("SELECT data FROM health_images WHERE id=$1", [id])).rows[0];
  if (content) return Buffer.from(content.data, "base64");
}
