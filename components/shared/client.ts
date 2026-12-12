export function toast(message: string, error = false, scope?: string) {
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("nx-toast", { detail: { message, error, scope } }));
}
export const number = (value: number) =>
  new Intl.NumberFormat("fa-IR", { maximumFractionDigits: 3 }).format(value);
export async function post<T = Record<string, unknown>>(
  action: string,
  body: unknown,
): Promise<T> {
  const res = await fetch("/api/" + action, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const result = await res.json();
  if (!res.ok) throw Error(result.error || "عملیات ناموفق");
  const feedback:Record<string,string>={manage:"تغییرات ذخیره شد",task:"عملیات وظیفه ثبت شد",office:"مکاتبه ثبت شد",ledger:"سند ثبت شد",formula:"فرمول ذخیره شد",settle:"محاسبه انجام شد",command:"تغییر وضعیت ثبت شد",shift:"وضعیت شیفت ثبت شد",checkout:"سفارش ثبت شد"};
  if(feedback[action]&&!(action==="office"&&(body as {action?:string})?.action==="read"))toast(feedback[action]);
  return result;
}
export const msg = (error: unknown) =>
  error instanceof Error ? error.message : "عملیات انجام نشد";
export const labels: Record<string, string> = {
  review: "منتظر بررسی",
  accepted: "تأیید غرفه",
  rejected: "کسری اقلام",
  cooking: "در حال پخت",
  ready: "بسته‌بندی شد",
  waiting: "در انتظار آمادگی",
  queued: "آماده دریافت",
  assigned: "تخصیص به پیک",
  route: "در مسیر",
  returned: "برگشتی",
  delivered: "تحویل شد",
  unclaimed: "بدون اعزام با تصمیم مسئول",
  cancelled: "لغو شد",
  gateway: "درگاه",
  transfer: "کارت‌به‌کارت",
  terminal: "کارت‌خوان پیک",
  cashier: "تسویه در کانتر تحویل",
  variable: "هزینه متغیر",
  standby: "آماده‌باش",
  draft: "پیش‌نویس",
  approved: "مصوب",
};
