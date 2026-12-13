import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { db, objects, put, tx, type Conn } from "./db";
import { notify } from "./notify";
import type { Actor, Stall } from "../domain/types";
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
const routesId = "routes";
async function one<T>(kind: string, id: unknown, query: Query = db): Promise<T | undefined> {
  if (typeof id !== "string") return;
  const result = await query.query("SELECT data FROM objects WHERE kind=$1 AND id=$2", [kind, id]);
  return result.rows[0]?.data as T | undefined;
}
async function targets(query: Query = db): Promise<HealthTarget[]> {
  return (await objects<Stall>("stall", query)).filter(item => item.active !== false && !item.archivedAt)
    .map(({ id, name }) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name, "fa"));
}
async function policy(query: Query = db) { return await one<Routes>("report-policy", routesId, query) ?? {}; }
async function visibleReports(user: Actor, query: Query = db) {
  return (await query.query("SELECT data FROM objects WHERE kind='general-report' AND (data->>'author'=$1 OR (data->'to' ? $2 AND ($2::text <> 'stall' OR data->>'stall'=$3))) ORDER BY data->>'sentAt' DESC", [user.id, user.role, user.stall ?? ""])).rows
    .map(row => row.data as GeneralReport).filter(report => canReadReport(user, report));
}
async function sharedWith(visit: Visit, query: Query = db) { return one<GeneralReport>("general-report", visit.sharedId, query); }
export async function healthDesk(user: Actor) {
  demand(!user.disabledAt && ["manager", "hygiene", "stall"].includes(user.role), "دسترسی مجاز نیست.", 403);
  const [allTemplates, stalls, allVisits, reports, routes, bank] = await Promise.all([
    user.role === "manager" ? [] : objects<Template>("health-template"), targets(),
    user.role === "stall" ? db.query("SELECT data FROM objects WHERE kind='health-visit' AND data->>'target'=$1", [user.stall ?? ""]).then(result => result.rows.map(row => row.data as Visit)) : objects<Visit>("health-visit"),
    user.role === "stall" ? visibleReports(user) : [], policy(), user.role === "hygiene" ? objects<Question>("health-question") : [],
  ]);
  const shared = new Map(reports.map(report => [report.id, report]));
  return {
    role: user.role, ownTarget: user.stall ?? "", targets: user.role === "stall" ? stalls.filter(stall => stall.id === user.stall) : stalls,
    templates: allTemplates.filter(template => user.role === "hygiene" || (template.type === "self" && !template.archived)), bank,
    visits: allVisits.filter(visit => canReadVisit(user, visit, shared.get(visit.sharedId ?? "")))
      .sort((a,b) => (b.date + b.time + b.recordedAt).localeCompare(a.date + a.time + a.recordedAt)),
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
  await put(c, "general-report", receipt.id, receipt);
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
      await put(c, "report-policy", routesId, next);
    } else if (input.action === "report") {
      demand(Array.isArray(input.to) && input.to.length <= 8 && input.to.every(isGroup), "گیرنده‌ها نامعتبرند.");
      const recipients = [...new Set<ReportGroup>(input.to)];
      const stall = recipients.includes("stall") ? (await targets(c)).find(item => item.id === (role === "stall" ? user.stall : input.stall)) : undefined;
      const report = await deliver(c, user, role, recipients, text(input.title, 140), text(input.body, 6000), stall);
      return { id: report.id };
    } else if (input.action === "template" || input.action === "archive") {
      demand(role === "hygiene", "فرم‌ساز فقط در دسترس کارشناس بهداشت است.", 403);
      const previous = await one<Template>("health-template", input.id, c);
      if (input.id) demand(previous && previous.version === input.version, "نسخهٔ فرم تغییر کرده؛ صفحه را تازه کنید.", 409);
      if (input.action === "archive") {
        demand(previous, "فرم یافت نشد.", 404);
        await put(c, "health-template", previous.id, { ...previous, archived: !previous.archived });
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
        for (const field of fields) await put(c, "health-question", field.id, field);
        await put(c, "health-template-version", `${template.id}:${template.version}`, template);
        await put(c, "health-template", template.id, template);
      }
    } else if (input.action === "visit") {
      const template = await one<Template>("health-template", input.template, c);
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
          if (image) { await put(c, "health-image", image.id, { visit: visit.id, data: image.data }); photos.delete(field.id); }
        }
        answers[field.id] = entry;
      }
      demand(!photos.size, "تصویر باید متعلق به یک نقص ثبت‌شده باشد.");
      await put(c, "health-visit", visit.id, visit);
      return { id: visit.id };
    } else if (input.action === "share" || input.action === "claim" || input.action === "confirm") {
      const visit = await one<Visit>("health-visit", input.visit, c);
      demand(visit && canReadVisit(user, visit, await sharedWith(visit, c)), "بازرسی یافت نشد.", 404);
      if (input.action === "share") {
        demand(role === "hygiene" && visit.template.type === "expert" && !visit.sharedId, "ارسال برای این بازرسی مجاز نیست یا قبلاً ارسال شده است.", 403);
        const target = (await targets(c)).find(item => item.id === visit.target);
        demand(target, "غرفهٔ مربوط دیگر فعال نیست.");
        const report = await deliver(c, user, role, ["stall", "manager"], `نتیجه بازرسی: ${target.name}`,
          "نتیجه، نواقص و مهلت‌های رفع در پروندهٔ بازرسی قابل مشاهده است.", target, visit.id);
        visit.sharedId = report.id;
      } else {
        demand(typeof input.field === "string" && visit.template.fields.some(field => field.id === input.field), "مورد یافت نشد.", 404);
        const defect = visit.answers[input.field]?.defect;
        demand(defect, "نقص یافت نشد.", 404);
        if (input.action === "claim") {
          demand(role === "stall" && user.stall === visit.target && !defect.claimedAt, "اعلام رفع برای این مورد مجاز نیست.", 403);
          defect.fixNote = text(input.note, 1500);
          defect.claimedAt = new Date().toISOString(); defect.claimedBy = user.id;
        } else {
          demand(role === "hygiene" && defect.claimedAt && !defect.confirmedAt, "تأیید رفع برای این مورد مجاز نیست.", 403);
          defect.confirmedAt = new Date().toISOString(); defect.confirmedBy = user.id;
        }
      }
      await put(c, "health-visit", visit.id, visit);
    } else throw new HealthError("عملیات نامعتبر است.");
    return {};
  });
}

export async function readHealthImage(user: Actor, id: string) {
  if (!idPattern.test(id)) return;
  const image = await db.query("SELECT data->>'visit' AS visit FROM objects WHERE kind='health-image' AND id=$1", [id]);
  const visit = await one<Visit>("health-visit", image.rows[0]?.visit);
  if (!visit || !canReadVisit(user, visit, await sharedWith(visit))) return;
  const content = await one<{ data: string }>("health-image", id);
  if (content) return Buffer.from(content.data, "base64");
}
