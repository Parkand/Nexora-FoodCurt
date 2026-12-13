export const posPageSize = 30;
export const posLineLimit = 120;
export type PosDish = { id: string; title: string; price: number; available: boolean };
export type PosTab = { id: string; name: string; dishes: string[]; hidden?: boolean };
export type PosSettings = { tabs: PosTab[]; paper: 58 | 80 };
export type PosInput = {
  key: string; mode: "counter" | "phone"; lines: { id: string; qty: number; note: string }[];
  phone: string; address: string; zone: string; deliveryNote: string;
  fee: number; discount: number; cash: number; card: number; expected: number;
};
export type PosReceipt = Omit<PosInput, "key" | "expected" | "lines"> & {
  code: string; created: string; operator: string; subtotal: number; deduction: number; total: number;
  lines: (PosInput["lines"][number] & { title: string; price: number })[];
};
export const amount = (n: number) => new Intl.NumberFormat("fa-IR").format(n);
export const posDigits = (s: string) => s.replace(/[۰-۹٠-٩]/g, c => String(c.charCodeAt(0) - (c.charCodeAt(0) >= 1776 ? 1776 : 1632)));
export function posTotals(subtotal: number, discount: number, fee: number) {
  const deduction = Math.round(subtotal * discount / 100);
  return { subtotal, deduction, total: subtotal - deduction + fee };
}
export class PosError extends Error {}
export function posCheck(condition: unknown, message: string): asserts condition {
  if (!condition) throw new PosError(message);
}
const object = (v: unknown) => { posCheck(v && typeof v === "object" && !Array.isArray(v), "داده نامعتبر است"); return v as Record<string, unknown>; };
const text = (v: unknown, limit: number) => { posCheck(typeof v === "string" && v.trim().length <= limit, "متن نامعتبر یا طولانی است"); return v.trim(); };
const integer = (v: unknown, min: number, max: number) => { posCheck(typeof v === "number" && Number.isSafeInteger(v) && v >= min && v <= max, "عدد نامعتبر است"); return v; };
export const posKey = /^[a-f\d]{8}-[a-f\d]{4}-4[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i;
export function posInput(raw: unknown): PosInput {
  const x = object(raw), key = text(x.key, 36).toLowerCase(), mode = x.mode;
  posCheck(posKey.test(key) && (mode === "counter" || mode === "phone"), "نوع سفارش یا کلید ثبت نامعتبر است");
  posCheck(Array.isArray(x.lines) && x.lines.length > 0 && x.lines.length <= posLineLimit, "تعداد ردیف‌های فیش نامعتبر است");
  const lines = x.lines.map(row => { const l = object(row), id = text(l.id, 140); posCheck(id, "غذای نامعتبر"); return { id, qty: integer(l.qty, 1, 99), note: text(l.note, 100) }; });
  posCheck(new Set(lines.map(line => line.id)).size === lines.length, "غذای تکراری در ردیف‌های فیش");
  const phone = mode === "phone" ? posDigits(text(x.phone, 24)).replace(/[\s-]/g, "") : "";
  const address = mode === "phone" ? text(x.address, 180) : "", zone = mode === "phone" ? text(x.zone, 45) : "";
  posCheck(mode === "counter" || (/^(?:\+98|0)\d{10}$/.test(phone) && address.length >= 6 && zone.length > 0), "شماره تماس، محدوده و آدرس معتبر وارد کنید");
  return { key, mode, lines, phone, address, zone, deliveryNote: mode === "phone" ? text(x.deliveryNote, 100) : "", fee: mode === "phone" ? integer(x.fee, 0, 100_000_000) : 0,
    discount: integer(x.discount, 0, 100), cash: integer(x.cash, 0, 10_000_000_000), card: integer(x.card, 0, 10_000_000_000), expected: integer(x.expected, 0, 10_000_000_000) };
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
    return { id, name, dishes, hidden: t.hidden === true };
  });
  posCheck(new Set(tabs.map(t => t.id)).size === tabs.length, "شناسه تب تکراری است");
  return { paper, tabs };
}
export function buildPosReceipt(x: PosInput, dishes: PosDish[], meta: Pick<PosReceipt, "operator" | "created" | "code">): PosReceipt {
  const menu = new Map(dishes.map(d => [d.id, d]));
  const lines = x.lines.map(line => { const dish = menu.get(line.id);
    posCheck(dish?.available && Number.isSafeInteger(dish.price) && dish.price >= 0, "یکی از غذاها ناموجود است یا به این غرفه تعلق ندارد");
    return { ...line, title: dish.title, price: dish.price }; });
  const sums = posTotals(lines.reduce((a, l) => a + l.price * l.qty, 0), x.discount, x.fee);
  posCheck(sums.total === x.expected, "قیمت منو تغییر کرده است؛ منو را دوباره بارگیری کنید");
  posCheck(x.cash + x.card <= sums.total && (x.mode === "phone" || x.cash + x.card === sums.total), "دریافتی پیشخوان باید برابر مبلغ فیش باشد و دریافتی نمی‌تواند از مبلغ فیش بیشتر شود");
  const { key: _key, expected: _expected, ...sale } = x;
  return { ...sale, ...meta, ...sums, lines };
}
