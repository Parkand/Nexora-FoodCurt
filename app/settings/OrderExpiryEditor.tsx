"use client";

import { useActionState } from "react";
import { maxOrderExpiryMinutes } from "@/domain/order-policy";
import { number } from "@/components/shared/client";

export type OrderExpiryState = { minutes: number; message?: string; error?: boolean };

export default function OrderExpiryEditor({ saved, save }: {
  saved: number;
  save: (previous: OrderExpiryState, form: FormData) => Promise<OrderExpiryState>;
}) {
  const [state, action, pending] = useActionState(save, { minutes: saved });
  return <form action={action} className="form" style={{ marginBlockStart: ".6rem" }}>
    <p id="order-expiry-help">مهلت بررسی سفارش و پرداخت درگاه (در صورت نیاز)، به دقیقه. صفر یعنی بدون انقضا. مقدار جدید روی سفارش‌های تازه و فاکتورهایی که دوباره وارد بررسی می‌شوند اعمال می‌شود.</p>
    <label>مهلت انقضای سفارش (دقیقه)
      <input name="minutes" type="number" min={0} max={maxOrderExpiryMinutes} step={1} required defaultValue={state.minutes} aria-describedby="order-expiry-help" />
    </label>
    <small>مقدار ذخیره‌شده: {state.minutes === 0 ? "بدون انقضا" : `${number(state.minutes)} دقیقه`}</small>
    {state.message && <p role={state.error ? "alert" : "status"}>{state.message}</p>}
    <button className="btn" type="submit" disabled={pending}>{pending ? "در حال ذخیره…" : "ذخیرهٔ مهلت سفارش"}</button>
  </form>;
}
