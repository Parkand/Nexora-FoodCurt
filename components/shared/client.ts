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
  cashier: "صندوق‌دار",
  variable: "هزینه متغیر",
  standby: "آماده‌باش",
  draft: "پیش‌نویس",
  approved: "مصوب",
};
