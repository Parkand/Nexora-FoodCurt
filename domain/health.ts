import type { Actor, Role } from "./types";
import { isStaffLoginRole } from "./access";

export const reportGroups = {
  manager: "مدیریت", operations: "عملیات", finance: "مالی", courier: "پیک", stall: "غرفه‌ها",
  service: "خدمات", hygiene: "بهداشت", tower: "برج", 
} satisfies Record<Exclude<Role, "customer">, string>;
export type ReportGroup = keyof typeof reportGroups;
export type VisitType = "self" | "expert";
export const visitLabels = { self: "خوداظهاری غرفه", expert: "بازرسی کارشناس" };
export const fieldTypes = { status: "وضعیت بهداشتی", text: "متن", number: "عدد" };
export const statuses = { ok: "مطلوب", defect: "دارای نقص", unchecked: "بررسی نشد", na: "مصداق ندارد" };
export const severities = { low: "کم", medium: "متوسط", high: "زیاد" };
export type Question = { id: string; label: string; type: keyof typeof fieldTypes; required: boolean };
export type Template = { id: string; title: string; version: number; type: VisitType; fields: Question[]; archived?: boolean };
export type Defect = { note: string; deadline: string; severity: keyof typeof severities; image?: string;
  claimedAt?: string; claimedBy?: string; fixNote?: string; confirmedAt?: string; confirmedBy?: string };
export type Answer = { value: string; defect?: Defect };
export type Visit = { id: string; template: Template; target: string; targetName: string; date: string; time: string;
  recordedAt: string; author: string; authorName: string; answers: Record<string, Answer>; sharedId?: string };
export type GeneralReport = { id: string; author: string; authorName: string; from: ReportGroup; to: ReportGroup[];
  title: string; body: string; stall?: string; stallName?: string; visitId?: string; sentAt: string };
export type Routes = Partial<Record<ReportGroup, ReportGroup[]>>;
export type HealthTarget = { id: string; name: string };
export const isGroup = (value: unknown): value is ReportGroup => isStaffLoginRole(value);
export const isVisitType = (value: unknown): value is VisitType => value === "self" || value === "expert";
export function canFileVisit(user: Actor, type: VisitType) {
  return !user.disabledAt && (type === "expert" ? user.role === "hygiene" : user.role === "stall" && !!user.stall);
}
export function canReadReport(user: Actor, report: GeneralReport) {
  return !user.disabledAt && isGroup(user.role) && (user.id === report.author ||
    (report.to.includes(user.role) && (user.role !== "stall" || (!!user.stall && user.stall === report.stall))));
}
export function canReadVisit(user: Actor, visit: Visit, shared?: GeneralReport) {
  return !user.disabledAt && (user.role === "manager" || user.role === "hygiene" ||
    (user.role === "stall" && user.stall === visit.target && (visit.template.type === "self" || (!!shared && canReadReport(user, shared)))));
}
export function validDay(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const time = Date.parse(value);
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value;
}
export function tehranToday() {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Tehran", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}
