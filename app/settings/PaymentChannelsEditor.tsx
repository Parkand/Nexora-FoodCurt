"use client";

import { useActionState } from "react";
import { channels, methods, paymentOptions, type PaymentSettings } from "@/domain/channel-payments";
import styles from "./kiosk-settings.module.css";

export type PaymentState = { message?: string; error?: boolean };

export default function PaymentChannelsEditor({ saved, save }: {
  saved: PaymentSettings;
  save: (previous: PaymentState, form: FormData) => Promise<PaymentState>;
}) {
  const [state, action, pending] = useActionState(save, {});
  return <form action={action} className={styles.content}>
    <p>این تنظیمات برای سفارش‌های جدید است. تسویه در کانتر برای دریافت حضوری است و کارکنان نوع وصول را ثبت می‌کنند.</p>
    <div className={styles.channels}>
      {channels.map(channel => <fieldset key={channel} className={styles.methods}>
        <legend>{channel === "site" ? "سایت" : "کیوسک"}</legend>
        {methods.map(method => <fieldset key={method} className={styles.option}>
          <legend>{paymentOptions[method]}</legend>
          <div className={styles.optionChoices}>
            <label><input type="radio" name={`${channel}:${method}`} value="on" defaultChecked={saved[channel][method]} disabled={pending} /> روشن</label>
            <label><input type="radio" name={`${channel}:${method}`} value="off" defaultChecked={!saved[channel][method]} disabled={pending} /> خاموش</label>
          </div>
        </fieldset>)}
      </fieldset>)}
    </div>
    <button className="btn" type="submit" disabled={pending}>{pending ? "در حال ذخیره…" : "ذخیرهٔ تنظیمات پرداخت"}</button>
    {state.message && <p role={state.error ? "alert" : "status"} className={state.error ? "alert" : undefined}>{state.message}</p>}
  </form>;
}
