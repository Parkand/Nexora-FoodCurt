import type { Order } from "./types";

export const validReceiptRating = (value: unknown): value is number =>
  typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 5;

export function receiptStatusReason(order: Order): string {
  const noteFor = (...actions: string[]) => [...(order.audit ?? [])].reverse().find((entry) => actions.includes(entry.action) && entry.note?.trim())?.note;
  switch (order.dispatch) {
    case "delivered": return "";
    case "cancelled": return order.statusReason || noteFor("cancel") || "دلیل ثبت نشده";
    case "returned": return order.statusReason || noteFor("return") || noteFor("incident", "service-fault") || "دلیل ثبت نشده";
    case "unclaimed": return order.statusReason || noteFor("incident", "service-fault", "no-dispatch") || "دلیل ثبت نشده";
  }
  if (order.hold) return order.hold;
  if (order.dispatch === "route") return "سفارش در مسیر تحویل است";
  if (order.dispatch === "assigned") return "در انتظار دریافت بسته توسط پیک";
  if (order.dispatch === "queued") return order.mode === "delivery" ? "در انتظار تخصیص پیک" : "در انتظار تحویل در کانتر";
  if (order.tickets.some((ticket) => ticket.state === "review")) return "در انتظار بررسی غرفه";
  if (!order.paid && (order.method === "gateway" || order.method === "transfer" || order.restricted)) return "در انتظار تأیید پرداخت";
  if (order.tickets.some((ticket) => ticket.state === "cooking")) return "در حال آماده‌سازی";
  return "دلیل ثبت نشده";
}
