import {requireRole} from "@/server/workspace";
import {readFoodCourtOrigin} from "@/server/foodcourt-origin";
import {readDeliveryTariff} from "@/server/delivery-quote";
import {readTransferCard} from "@/server/transfer-card";
import Title from "@/components/shared/PageTitle";
import TariffEditor from "./TariffEditor";
import TransferCardEditor from "./TransferCardEditor";
import OriginEditor from "../admin/location/OriginEditor";
import {MapPin, Bike, CreditCard, WalletCards, MonitorCog, MonitorPlay, ArrowLeft} from "lucide-react";
import { revalidatePath } from "next/cache";
import { channels, methods, paymentOptions, readPaymentSettings, savePaymentSettings } from "@/server/channel-payments";
import { devices, issueDevice, kioskOnBranch, setDevice } from "@/server/kiosk-device";
import PairForm from "./kiosk-devices/PairForm";
import styles from "./kiosk-settings.module.css";
import { readOrderExpiry, saveOrderExpiry } from "@/server/order-policy";
import { validOrderExpiryMinutes } from "@/domain/order-policy";
import OrderExpiryEditor, { type OrderExpiryState } from "./OrderExpiryEditor";

export const dynamic = "force-dynamic";
const summary = {cursor:"pointer",fontWeight:700};

async function saveExpiry(_: OrderExpiryState, form: FormData): Promise<OrderExpiryState> {
  "use server";
  await requireRole(["manager"]);
  if (!kioskOnBranch()) throw new Error("تنظیمات سفارش فقط در شعبه ذخیره می‌شود");
  const value = form.get("minutes");
  const minutes = typeof value === "string" && /^\d{1,5}$/.test(value.trim()) ? Number(value) : NaN;
  if (!validOrderExpiryMinutes(minutes)) return { minutes: await readOrderExpiry(), error: true, message: "عدد صحیحی در بازهٔ مجاز وارد کنید." };
  await saveOrderExpiry(minutes);
  revalidatePath("/settings");
  return { minutes, message: "مهلت انقضای سفارش ذخیره شد." };
}

async function savePayments(form: FormData) {
  "use server";
  await requireRole(["manager"]);
  if (!kioskOnBranch()) throw new Error("تنظیمات پرداخت فقط در شعبه ذخیره می‌شود");
  const values = await readPaymentSettings();
  for (const channel of channels) for (const method of methods) {
    values[channel][method] = form.get(`${channel}:${method}`) === "on";
  }
  await savePaymentSettings(values);
  revalidatePath("/settings");
}

async function issue(_: string, form: FormData) {
  "use server";
  await requireRole(["manager"]);
  const code = await issueDevice(String(form.get("label") ?? ""));
  revalidatePath("/settings");
  return code;
}

async function updateStand(_: string, form: FormData) {
  "use server";
  await requireRole(["manager"]);
  const action = form.get("action");
  if (action !== "activate" && action !== "deactivate" && action !== "repair") throw new Error("اقدام نامعتبر است");
  const code = await setDevice(String(form.get("id") ?? ""), action);
  revalidatePath("/settings");
  return code;
}
export default async function Page() {
  await requireRole(["manager"]);
  const central = !kioskOnBranch();
  const [config, stands] = await Promise.all([
    central ? null : readPaymentSettings(),
    central ? [] : devices(),
  ]);
  return <>
    <Title tag="SETTINGS" title="تنظیمات" />
    <div className={styles.previewBar}>
      <a className={`btn ${styles.preview}`} href="/settings/kiosk-preview" target="_blank" rel="noopener noreferrer">
        <MonitorPlay size={22} aria-hidden="true" />
        <span>پیش‌نمایش کیوسک</span>
        <ArrowLeft size={16} aria-hidden="true" />
      </a>
    </div>
    {!config ? <p>تنظیمات مدیریتی را در پنل شعبه باز کنید.</p> : <div style={{display:"grid",gap:".65rem",maxWidth:"52rem",marginInline:"auto"}}>
      <details name="foodcourt-settings" className="panel">
        <summary style={summary}>انقضای سفارش</summary>
        <OrderExpiryEditor saved={await readOrderExpiry()} save={saveExpiry} />
      </details>
      <details name="foodcourt-settings" className="panel"><summary style={summary}><MapPin size={17} aria-hidden="true" /> موقعیت فودکورت</summary>
        <OriginEditor saved={await readFoodCourtOrigin()} apiKey={process.env.NESHAN_WEB_MAP_KEY?.trim() ?? ""} />
      </details>
      <details name="foodcourt-settings" className="panel"><summary style={summary}><Bike size={17} aria-hidden="true" /> تعرفه و محدودهٔ ارسال</summary>
        <TariffEditor saved={await readDeliveryTariff()} />
      </details>
      <details name="foodcourt-settings" className="panel"><summary style={summary}><CreditCard size={17} aria-hidden="true" /> شماره کارت مقصد</summary>
        <TransferCardEditor saved={await readTransferCard()} />
      </details>
      <details name="foodcourt-settings" className="panel">
        <summary style={summary}><WalletCards size={17} aria-hidden="true" /> تنظیمات پرداخت سایت و کیوسک</summary>
        <form action={savePayments} className={styles.content}>
          <p>این تنظیمات برای سفارش‌های جدید است. تسویه در کانتر برای دریافت حضوری است و کارکنان نوع وصول را ثبت می‌کنند.</p>
          <div className={styles.channels}>
            {channels.map(channel => <fieldset key={channel} className={styles.methods}>
              <legend>{channel === "site" ? "سایت" : "کیوسک"}</legend>
              {methods.map(method => <label key={method}>
                <input type="checkbox" name={`${channel}:${method}`} defaultChecked={config[channel][method]} />
                {paymentOptions[method]}
              </label>)}
            </fieldset>)}
          </div>
          <button className="btn" type="submit">ذخیرهٔ تنظیمات پرداخت</button>
        </form>
      </details>
      <details name="foodcourt-settings" className="panel">
        <summary style={summary}><MonitorCog size={17} aria-hidden="true" /> مدیریت استندهای کیوسک</summary>
        <div className={styles.content}>
          <p>کد یک‌بارمصرف را روی دستگاه در مسیر <bdi>/kiosk</bdi> وارد کنید. کد و استند انقضای خودکار ندارند.</p>
          <PairForm issue={issue} />
          {stands.length ? <ul className={styles.stands}>{stands.map(stand => <li key={stand.id}>
            <span><b>{stand.label}</b><small>{!stand.enabled ? "غیرفعال" : stand.paired ? "فعال" : "منتظر اتصال"}</small></span>
            <PairForm issue={updateStand} stand={stand} />
          </li>)}</ul> : <p>هنوز استندی ثبت نشده است.</p>}
        </div>
      </details>
    </div>}
  </>;
}
