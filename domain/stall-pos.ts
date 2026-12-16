export const posPageSize = 30;
export const posLayoutSize = 12;
export const posLayoutLimit = 12_000;
export type PosSlot = string | null;
export const posLineLimit = 120;
export type PosDish = { id: string; title: string; price: number; available: boolean; category?: string; photos?: string[] };
export type PosTab = { id: string; name: string; dishes: string[]; hidden?: boolean; slots?: PosSlot[] };
export const posDefaultLookupDelay = 3;
export const posMaxLookupDelay = 10;
export type PosSettings = { tabs: PosTab[]; paper: 58 | 80; vatRate?: number; allOrder?: string[]; allSlots?: PosSlot[]; requireDineInMobile?: boolean; requirePickupMobile?: boolean; lookupDelaySeconds?: number };
export function mergePosSlots(dishes: string[], slots?: PosSlot[]): PosSlot[] {
  if (!slots) return [...dishes];
  const allowed = new Set(dishes), remaining = new Set(dishes), used = new Set<string>();
  const placed = slots.map((id, index) => {
    if (index % posLayoutSize === 0) used.clear();
    if (id === null || !allowed.has(id) || used.has(id)) return null;
    used.add(id); remaining.delete(id);
    return id;
  });
  return [...placed, ...remaining];
}
export function posPageHasDish(slots: PosSlot[], index: number, id: string, except = -1): boolean {
  const start = Math.floor(index / posLayoutSize) * posLayoutSize;
  return slots.slice(start, start + posLayoutSize).some((value, offset) => start + offset !== except && value === id);
}
export function swapPosSlots(slots: PosSlot[], from: number, to: number): PosSlot[] {
  const source = slots[from], target = slots[to];
  if (!source || from === to || to < 0 || to >= posLayoutLimit) return slots;
  if (posPageHasDish(slots, to, source, from) || (target && posPageHasDish(slots, from, target, to))) return slots;
  const next = Array.from({ length: Math.max(slots.length, to + 1) }, (_, i) => slots[i] ?? null);
  [next[from], next[to]] = [next[to], next[from]];
  while (next.length && next.at(-1) === null) next.pop();
  return next;
}
export function orderPosDishes(dishes: PosDish[], order?: string[]) {
  if (!order?.length) return dishes;
  const remaining = new Map(dishes.map(d => [d.id, d]));
  const ordered = order.flatMap(id => {
    const dish = remaining.get(id);
    remaining.delete(id);
    return dish ? [dish] : [];
  });
  return [...ordered, ...remaining.values()];
}
export type PosFulfillment = "dine-in" | "pickup" | "delivery";
export const fulfillmentNames: Record<PosFulfillment, string> = { "dine-in": "حضوری", pickup: "بیرون‌بر", delivery: "ارسال" };
export type PosAddress = { id:string; label:string; zone:string; address:string; deliveryNote:string; preferred:boolean };
export type PosCustomer = { name: string; outstanding: number; addresses: PosAddress[] };
export type PosCustomerMatch = { mobile: string; name: string; address: string };
export type PosInput = {
  key: string; mode: "counter" | "phone"; fulfillment: PosFulfillment; lines: { id: string; qty: number; note: string }[];
  phone: string; customerName: string; address: string; zone: string; deliveryNote: string;
  fee: number; deduction: number; packaging: number; applyVat: boolean; cash: number; card: number; expected: number;
};
export type PosBrowse = { receipt: PosReceipt; older: boolean; newer: boolean };
export type PosBrowseMove = "first" | "previous" | "next" | "last";
export type PosSettlement = { receipts:number; sales:number; cash:number; card:number; outstanding:number; expectedCash:number; countedCash?:number; difference?:number };
export type PosSession = { id:string; day:string; openedAt:string; openedBy:string; openingCash:number; closedAt:string|null; closedBy:string|null; settlement:PosSettlement|null };
export type PosNextNumber = { day:string; number:number|null; session:PosSession|null; lastClosed:PosSession|null };
export type PosCloseReview = { session:PosSession; settlement:PosSettlement; token:string };
export const posCashLimit = 10_000_000_000;
const posPersianDay = new Intl.DateTimeFormat("fa-IR-u-ca-persian", {timeZone:"Asia/Tehran", year:"numeric", month:"long", day:"numeric"});
export function posBusinessDate(day:string) { return posPersianDay.format(new Date(`${day}T12:00:00Z`)); }

export type PosReceipt = Omit<PosInput, "key" | "expected" | "lines" | "customerName" | "fulfillment" | "packaging" | "applyVat"> & {
  code: string; number: number; businessDay: string; sessionId?:string; customerName?: string; fulfillment?: PosFulfillment;
  created: string; operator: string; payments?: {id:string;name:string;cash:number;card:number}[]; subtotal: number; packaging?: number; vat?: number; vatRate?: number; total: number;
  edit?: { at: string; by: string }; returned?: { at: string; by: string }; revision?: string;
  lines: (PosInput["lines"][number] & { title: string; price: number })[];
};
export const amount = (n: number) => new Intl.NumberFormat("fa-IR").format(n);
export const posDigits = (s: string) => s.replace(/[۰-۹٠-٩]/g, c => String(c.charCodeAt(0) - (c.charCodeAt(0) >= 1776 ? 1776 : 1632)));
export function posTotals(subtotal: number, deduction: number, fee: number, packaging: number, vatRate: number) {
  const taxable = subtotal - deduction + packaging;
  const vat = Math.round(taxable * vatRate / 100);
  return { subtotal, deduction, packaging, vat, total: taxable + vat + fee };
}
export class PosError extends Error {}
export function posCheck(condition: unknown, message: string): asserts condition {
  if (!condition) throw new PosError(message);
}
const object = (v: unknown) => { posCheck(v && typeof v === "object" && !Array.isArray(v), "داده نامعتبر است"); return v as Record<string, unknown>; };
const text = (v: unknown, limit: number) => { posCheck(typeof v === "string" && v.trim().length <= limit, "متن نامعتبر یا طولانی است"); return v.trim(); };
const integer = (v: unknown, min: number, max: number) => { posCheck(typeof v === "number" && Number.isSafeInteger(v) && v >= min && v <= max, "عدد نامعتبر است"); return v; };
export const posKey = /^[a-f\d]{8}-[a-f\d]{4}-4[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i;
export function posMobile(value: string) {
  const mobile = posDigits(value).replace(/[\s-]/g, "").replace(/^(?:\+98|0098|98)(?=9\d{9}$)/, "0");
  return /^09\d{9}$/.test(mobile) ? mobile : "";
}
export function posLookupMobile(raw: unknown) {
  const mobile = posMobile(text(raw, 24));
  posCheck(mobile, "شماره موبایل معتبر وارد کنید");
  return mobile;
}
export function receiptVatRate(r: PosReceipt) {
  if (r.vatRate !== undefined) return r.vatRate;
  if (!r.vat) return 0;
  const base = r.subtotal - r.deduction + (r.packaging ?? 0);
  return base > 0 ? Math.min(100, Math.round(r.vat * 100 / base)) : 0;
}
export function posReceiptCode(raw: unknown) {
  const code = text(raw, 34);
  posCheck(/^P-(?:[A-F0-9]{16}|[A-F0-9]{32})$/.test(code), "شناسهٔ فیش نامعتبر است");
  return code;
}
export function posRevision(raw: unknown) {
  const revision = text(raw, 36);
  posCheck(!revision || posKey.test(revision), "نسخهٔ فیش نامعتبر است");
  return revision;
}
export function posPayment(raw: unknown) {
  const x = object(raw), key = text(x.key, 36).toLowerCase(), code = text(x.code, 34), method = x.method;
  posCheck(posKey.test(key) && /^P-(?:[A-F0-9]{16}|[A-F0-9]{32})$/.test(code) && (method === "cash" || method === "card"), "مشخصات دریافت نامعتبر است");
  return { key, code, method, amount: integer(x.amount, 1, 10_000_000_000) };
}
export function posInput(raw: unknown): PosInput {
  const x = object(raw), key = text(x.key, 36).toLowerCase(), mode = x.mode, fulfillment = x.fulfillment;
  posCheck(posKey.test(key) && (mode === "counter" || mode === "phone") && (fulfillment === "dine-in" || fulfillment === "pickup" || fulfillment === "delivery"), "نوع سفارش یا کلید ثبت نامعتبر است");
  posCheck(Array.isArray(x.lines) && x.lines.length > 0 && x.lines.length <= posLineLimit, "تعداد ردیف‌های فیش نامعتبر است");
  const lines = x.lines.map(row => { const l = object(row), id = text(l.id, 140); posCheck(id, "غذای نامعتبر"); return { id, qty: integer(l.qty, 1, 99), note: text(l.note, 100) }; });
  posCheck(new Set(lines.map(line => line.id)).size === lines.length, "غذای تکراری در ردیف‌های فیش");
  const delivery = fulfillment === "delivery";
  const phone = delivery || text(x.phone, 24) ? posLookupMobile(x.phone) : "", customerName = text(x.customerName, 100).replace(/\s+/g, " ");
  const address = delivery ? text(x.address, 180) : "", zone = delivery ? text(x.zone, 45) : "";
  posCheck(!delivery || (customerName.length >= 3 && address.length >= 6 && zone.length > 0), "نام کامل، محدوده و آدرس معتبر وارد کنید");
  return { key, mode, fulfillment, lines, phone, customerName, address, zone, deliveryNote: delivery ? text(x.deliveryNote, 100) : "", fee: delivery ? integer(x.fee, 0, 100_000_000) : 0,
    deduction: integer(x.deduction, 0, 10_000_000_000), packaging: integer(x.packaging, 0, 100_000_000), applyVat: x.applyVat === true, cash: integer(x.cash, 0, 10_000_000_000), card: integer(x.card, 0, 10_000_000_000), expected: integer(x.expected, 0, 10_000_000_000) };
}
function validatedSlots(raw: unknown, ids: Set<string>): PosSlot[] | undefined {
  if (raw === undefined) return undefined;
  posCheck(Array.isArray(raw) && raw.length <= posLayoutLimit, "تعداد جایگاه‌ها نامعتبر است");
  const used = new Set<string>();
  return raw.map((value, index) => {
    if (index % posLayoutSize === 0) used.clear();
    if (value === null) return null;
    const id = text(value, 140);
    posCheck(ids.has(id) && !used.has(id), "کالا در این صفحه تکراری است یا به این تب تعلق ندارد");
    used.add(id);
    return id;
  });
}
export function posSettings(raw: unknown, ids: Set<string>): PosSettings {
  const x = object(raw), paper = x.paper;
  posCheck((paper === 58 || paper === 80) && Array.isArray(x.tabs) && x.tabs.length <= 40, "تنظیمات صندوق نامعتبر است");
  const tabs = x.tabs.map(row => {
    const t = object(row), id = text(t.id, 36), name = text(t.name, 24);
    posCheck(posKey.test(id) && name.length > 0 && Array.isArray(t.dishes) && t.dishes.length <= 1200, "اطلاعات تب نامعتبر است");
    const dishes = t.dishes.map(d => text(d, 140));
    posCheck(new Set(dishes).size === dishes.length && dishes.every(d => ids.has(d)), "غذای خارج از منوی غرفه در تب مجاز نیست");
    posCheck(t.hidden === undefined || typeof t.hidden === "boolean", "وضعیت نمایش تب نامعتبر است");
    return { id, name, dishes, hidden: t.hidden === true, slots: validatedSlots(t.slots, new Set(dishes)) };
  });
  posCheck(new Set(tabs.map(t => t.id)).size === tabs.length, "شناسه تب تکراری است");
  let allOrder: string[] = [];
  if (x.allOrder !== undefined) {
    posCheck(Array.isArray(x.allOrder) && x.allOrder.length <= ids.size, "چیدمان کالاها نامعتبر است");
    allOrder = x.allOrder.map(id => text(id, 140));
    posCheck(new Set(allOrder).size === allOrder.length && allOrder.every(id => ids.has(id)), "چیدمان باید فقط شامل کالاهای غیرتکراری همین غرفه باشد");
  }
  for (const flag of [x.requireDineInMobile,x.requirePickupMobile]) posCheck(flag === undefined || typeof flag === "boolean", "سیاست موبایل صندوق نامعتبر است");
  return { paper, tabs, requireDineInMobile: x.requireDineInMobile === true, requirePickupMobile: x.requirePickupMobile === true, lookupDelaySeconds: integer(x.lookupDelaySeconds === undefined ? posDefaultLookupDelay : x.lookupDelaySeconds, 0, posMaxLookupDelay), vatRate: integer(x.vatRate ?? 0, 0, 100), ...(allOrder.length ? { allOrder } : {}), allSlots: validatedSlots(x.allSlots, ids) };
}
export function posRequiresMobile(fulfillment: PosFulfillment, settings: PosSettings): boolean {
  return fulfillment === "delivery" || (fulfillment === "pickup" ? settings.requirePickupMobile === true : settings.requireDineInMobile === true);
}
export function buildPosReceipt(x: PosInput, dishes: PosDish[], meta: Pick<PosReceipt, "operator" | "created" | "code" | "number" | "businessDay">, vatRate = 0): PosReceipt {
  const menu = new Map(dishes.map(d => [d.id, d]));
  const lines = x.lines.map(line => { const dish = menu.get(line.id);
    posCheck(dish?.available && Number.isSafeInteger(dish.price) && dish.price >= 0, "یکی از غذاها ناموجود است یا به این غرفه تعلق ندارد");
    return { ...line, title: dish.title, price: dish.price }; });
  const subtotal = lines.reduce((a, l) => a + l.price * l.qty, 0);
  posCheck(x.deduction <= subtotal, "مبلغ تخفیف از جمع غذا بیشتر است");
  posCheck(!x.applyVat || vatRate > 0, "مالیات در تنظیمات صندوق فعال نیست");
  const sums = posTotals(subtotal, x.deduction, x.fee, x.packaging, x.applyVat ? vatRate : 0);
  posCheck(sums.total === x.expected, "قیمت منو تغییر کرده است؛ منو را دوباره بارگیری کنید");
  posCheck(x.cash + x.card <= sums.total && (x.fulfillment === "delivery" || x.cash + x.card === sums.total), "فقط سفارش ارسال می‌تواند ماندهٔ پرداخت‌نشده داشته باشد؛ دریافتی نباید از مبلغ فیش بیشتر باشد");
  const { key: _key, expected: _expected, applyVat: _applyVat, ...sale } = x;
  return { ...sale, ...meta, ...sums, vatRate: x.applyVat ? vatRate : 0, lines };
}
