import { defaultTemplates, parseTemplates, type ReceiptTemplates } from './receipt-template';
export type PrintDestination = { id: string; name: string; width: 58 | 80; enabled: boolean; printer?: string };
export type PrintRoute = { primary: string; fallback: string };
export type PrintSettings = { revision: number; templates?: ReceiptTemplates; destinations: PrintDestination[]; summary: PrintRoute; kitchen: PrintRoute; stalls: Record<string, PrintRoute> };
export const emptyRoute: PrintRoute = { primary: "", fallback: "" };
export const defaultPrintSettings: PrintSettings = { revision: 0, templates: defaultTemplates, destinations: [], summary: emptyRoute, kitchen: emptyRoute, stalls: {} };
const suffix = /^[a-zA-Z0-9_-]{1,100}$/;
const obj = (input: unknown): Record<string, unknown> => input && typeof input === "object" && !Array.isArray(input) ? input as Record<string, unknown> : {};
const invalid = () => { throw new Error("تنظیمات چاپ معتبر نیست؛ نام مقصد و مسیرها را بررسی کنید."); };

export function validatePrintSettings(input: unknown): PrintSettings {
  const src = obj(input), destinations: PrintDestination[] = [], ids = new Set<string>();
  if (!Array.isArray(src.destinations) || src.destinations.length > 40 || typeof src.revision !== "number" || !Number.isSafeInteger(src.revision) || src.revision < 0) throw new Error("نسخه یا تعداد مقصدهای چاپ معتبر نیست.");
  for (const raw of src.destinations) {
    const { id, name, width, enabled, printer } = obj(raw);
    if (typeof id !== "string" || !suffix.test(id) || ids.has(id) || typeof name !== "string" || !name.trim() || name.trim().length > 80 || (width !== 58 && width !== 80) || typeof enabled !== "boolean") throw new Error("نام، عرض کاغذ یا شناسهٔ مقصد معتبر نیست.");
    if (printer !== undefined && (typeof printer !== "string" || printer.trim().length > 240 || /[\x00-\x1f\x7f]/.test(printer))) invalid();
    ids.add(id);
    destinations.push({ id, name: name.trim(), width, enabled, ...(typeof printer === "string" && printer.trim() ? {printer:printer.trim()} : {}) });
  }
  function route(raw: unknown): PrintRoute {
    const { primary, fallback } = obj(raw);
    if (typeof primary !== "string" || typeof fallback !== "string" || (primary && !ids.has(primary)) || (fallback && (!primary || !ids.has(fallback) || primary === fallback))) throw new Error("برای هر مسیر، ابتدا مقصد اصلی و سپس یک پشتیبان متفاوت انتخاب کنید.");
    return { primary, fallback };
  }
  const entries = Object.entries(obj(src.stalls));
  if (entries.length > 1000) invalid();
  const stalls = Object.fromEntries(entries.map(([id, value]) => {
    if (!suffix.test(id)) invalid();
    return [id, route(value)];
  }));
  return { revision: src.revision, templates: src.templates === undefined ? defaultTemplates : parseTemplates(src.templates), destinations, summary: route(src.summary), kitchen: route(src.kitchen), stalls };
}

export function resolvePrintRoute(settings: PrintSettings, stall?: string) {
  const route = stall === undefined ? settings.summary : Object.hasOwn(settings.stalls, stall) ? settings.stalls[stall] : settings.kitchen;
  const primary = settings.destinations.find(dest => dest.id === route.primary && dest.enabled);
  if (primary) return { destination: primary, fallback: false };
  const backup = settings.destinations.find(dest => dest.id === route.fallback && dest.enabled);
  return backup ? { destination: backup, fallback: true } : null;
}
