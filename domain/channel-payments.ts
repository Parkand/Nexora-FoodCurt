export const paymentOptions = {gateway:'درگاه اینترنتی', transfer:'کارت‌به‌کارت', cashier:'تسویه در کانتر تحویل'} as const;
export type Method = keyof typeof paymentOptions;
export type Channel = 'site' | 'kiosk';
export const channels = ['site','kiosk'] as const;
export const methods = Object.keys(paymentOptions) as Method[];
export type PaymentSettings = Record<Channel, Record<Method, boolean>>;
export type PaymentEntries = { getAll(name: string): readonly unknown[] };
export type PaymentFormResult =
  | { ok: true; values: Record<`${Channel}:${Method}`, boolean> }
  | { ok: false; key: string; reason: "missing" | "duplicate" | "invalid" };

/** Every channel/method pair must be sent exactly once as an explicit "on" or "off". */
export function parsePaymentForm(form: PaymentEntries): PaymentFormResult {
  const values = {} as Record<`${Channel}:${Method}`, boolean>;
  for (const channel of channels) for (const method of methods) {
    const key = `${channel}:${method}` as `${Channel}:${Method}`;
    const entries = form.getAll(key);
    if (!entries.length) return { ok: false, key, reason: "missing" };
    if (entries.length > 1) return { ok: false, key, reason: "duplicate" };
    const value = entries[0];
    if (value !== "on" && value !== "off") return { ok: false, key, reason: "invalid" };
    values[key] = value === "on";
  }
  return { ok: true, values };
}
