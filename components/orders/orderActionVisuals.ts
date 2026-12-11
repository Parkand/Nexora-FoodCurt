import {
  ArrowDownToLine, ArrowUpRight, Banknote, Ban, Bike, Check, CircleAlert, Clock,
  CreditCard, Flag, Flame, LockOpen, PackageCheck, Pencil, Phone, RotateCcw,
  Settings, Square, Truck, Undo2, X, type LucideIcon,
} from "lucide-react";

type Tone = "success" | "warning" | "danger" | "info" | "activity" | "payment" | "dispatch" | "attention" | "neutral";

const visuals: Record<string, { icon: LucideIcon; tone: Tone }> = {
  accept: { icon: Check, tone: "success" },
  start: { icon: Flame, tone: "attention" },
  ready: { icon: PackageCheck, tone: "success" },
  reject: { icon: CircleAlert, tone: "danger" },
  delay: { icon: Clock, tone: "warning" },
  "cancel-request": { icon: Ban, tone: "danger" },
  resolve: { icon: LockOpen, tone: "info" },
  replace: { icon: Pencil, tone: "activity" },
  "no-dispatch": { icon: Square, tone: "warning" },
  cancel: { icon: X, tone: "danger" },
  receive: { icon: CreditCard, tone: "payment" },
  gateway: { icon: ArrowUpRight, tone: "payment" },
  "demo-pay": { icon: Banknote, tone: "payment" },
  assign: { icon: Bike, tone: "dispatch" },
  collect: { icon: ArrowDownToLine, tone: "dispatch" },
  contact: { icon: Phone, tone: "info" },
  return: { icon: RotateCcw, tone: "attention" },
  deliver: { icon: Truck, tone: "success" },
  refund: { icon: Undo2, tone: "payment" },
  incident: { icon: Flag, tone: "attention" },
  "service-fault": { icon: Settings, tone: "neutral" },
};

// Fixed RTL slots for every action supported by the operations/manager cards.
export const operationsActionSlots = [
  ["accept", "تأیید موجودی"], ["start", "شروع پخت"], ["ready", "بسته‌بندی شد"],
  ["reject", "گزارش مشکل"], ["delay", "اعلام تأخیر"], ["cancel-request", "درخواست لغو"],
  ["resolve", "رفع توقف"], ["replace", "اصلاح اقلام"], ["no-dispatch", "عدم اعزام پس از انصراف"],
  ["cancel", "لغو با تصمیم مسئول"], ["receive", "ثبت وصول"], ["assign", "تخصیص پیک"],
  ["deliver", "تحویل به مشتری"], ["refund", "ثبت بازپرداخت"],
  ["incident", "ثبت علت منتسب به مشتری"], ["service-fault", "ثبت خطای سرویس"],
] as const;

export function getActionVisual(action: string) {
  return visuals[action] ?? { icon: CircleAlert, tone: "neutral" };
}
