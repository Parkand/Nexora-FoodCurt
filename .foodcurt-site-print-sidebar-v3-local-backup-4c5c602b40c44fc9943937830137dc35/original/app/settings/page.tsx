import {requireRole, directory} from "@/server/workspace";
import { readFoodCourtOrigin } from "@/server/foodcourt-origin";
import { readDeliveryTariff } from "@/server/delivery-quote";
import { readTransferCard } from "@/server/transfer-card";
import Title from "@/components/shared/PageTitle";
import TariffEditor from "./TariffEditor";
import TransferCardEditor from "./TransferCardEditor";
import OriginEditor from "../admin/location/OriginEditor";
import {MapPin, Bike, WalletCards, MonitorCog, LayoutGrid, Users, FileCheck} from "lucide-react";
import { revalidatePath } from "next/cache";
import { channels, methods, readPaymentSettings, savePaymentSettings } from "@/server/channel-payments";
import { parsePaymentForm } from "@/domain/channel-payments";
import { devices, issueDevice, kioskOnBranch, setDevice } from "@/server/kiosk-device";
import PairForm from "./kiosk-devices/PairForm";
import styles from "./kiosk-settings.module.css";
import { readOrderExpiry, saveOrderExpiry } from "@/server/order-policy";
import { validOrderExpiryMinutes } from "@/domain/order-policy";
import OrderExpiryEditor, { type OrderExpiryState } from "./OrderExpiryEditor";
import PaymentChannelsEditor, { type PaymentState } from "./PaymentChannelsEditor";
import CapacityEditor, { type CapacityState } from "./CapacityEditor";
import StaffPhones, { type StaffPhoneState } from "./StaffPhones";
import { readRegistry, setCapacity } from "@/server/registry";
import { saveStaffLoginPhone } from "@/server/staff-phone";
import { profileState } from "@/domain/profile";
import { number } from "@/components/shared/client";
import { smsStatus } from "@/server/sms";
import { isDemo } from "@/server/session";
import { MessageSquare } from "lucide-react";
import { reportPolicy } from "@/server/health";
import { ReportPolicy } from "@/components/health/ReportDesk";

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

async function savePayments(_: PaymentState, form: FormData): Promise<PaymentState> {
  "use server";
  await requireRole(["manager"]);
  if (!kioskOnBranch()) return { error: true, message: "تنظیمات پرداخت فقط در شعبه ذخیره می‌شود" };
  // Each channel/method pair must arrive exactly once with an explicit on/off
  // value, so a partial, duplicated or tampered form is rejected before any write.
  const parsed = parsePaymentForm(form);
  if (!parsed.ok)
    return { error: true, message: "یکی از روش‌های پرداخت روشن یا خاموش مشخص نیست؛ هیچ تغییری ذخیره نشد." };
  const values = await readPaymentSettings();
  for (const channel of channels) for (const method of methods) {
    values[channel][method] = parsed.values[`${channel}:${method}`];
  }
  await savePaymentSettings(values);
  revalidatePath("/settings");
  return { message: "تنظیمات پرداخت ذخیره شد." };
}

async function saveCapacity(_: CapacityState, form: FormData): Promise<CapacityState> {
  "use server";
  const user = await requireRole(["manager"]);
  if (!kioskOnBranch()) return { capacity: 0, error: true, message: "ظرفیت جایگاه‌ها فقط در شعبه ذخیره می‌شود" };
  const value = form.get("capacity");
  const count = typeof value === "string" && /^\d{1,4}$/.test(value.trim()) ? Number(value) : NaN;
  if (!Number.isSafeInteger(count) || count < 0 || count > 1000) {
    const current = await readRegistry();
    return { capacity: current.capacity, error: true, message: "تعداد جایگاه باید عددی صحیح بین صفر و هزار باشد." };
  }
  try {
    await setCapacity(user, count);
    revalidatePath("/settings");
    revalidatePath("/stalls");
    return { capacity: count, message: "ظرفیت جایگاه‌های فودکورت ذخیره شد." };
  } catch (error) {
    const current = await readRegistry();
    return { capacity: current.capacity, error: true, message: error instanceof Error ? error.message : "ذخیرهٔ ظرفیت انجام نشد." };
  }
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

async function saveStaffPhone(_: StaffPhoneState, form: FormData): Promise<StaffPhoneState> {
  "use server";
  const manager = await requireRole(["manager"]);
  try {
    const phone = await saveStaffLoginPhone(
      manager,
      String(form.get("id") ?? ""),
      String(form.get("phone") ?? ""),
    );
    revalidatePath("/settings");
    return { message: phone ? "شمارهٔ ورود ذخیره شد." : "شمارهٔ ورود حذف شد." };
  } catch (error) {
    return {
      error: true,
      message: error instanceof Error ? error.message : "ذخیرهٔ شماره انجام نشد.",
    };
  }
}
export default async function Page({searchParams}:{searchParams:Promise<{section?:string|string[]}>}) {
  await requireRole(["manager"]);
  const section = (await searchParams).section;
  const capacityOpen = section === "capacity";
  const central = !kioskOnBranch();
  const [config, stands, registry, reportRoutes] = await Promise.all([
    central ? null : readPaymentSettings(),
    central ? [] : devices(),
    central ? null : readRegistry(),
    reportPolicy(),
  ]);
  const staff = central
    ? []
    : (await directory()).map((account) => ({
        id: account.id,
        name: account.name,
        role: account.role,
        phone: account.phone ?? "",
        complete: profileState(account).complete,
      }));
  const sms = smsStatus();
  const demoSms = isDemo();
  const activeMethods = config
    ? channels.reduce((total, channel) => total + methods.filter(method => config[channel][method]).length, 0)
    : 0;
  return <>
    <Title tag="SETTINGS" title="تنظیمات" />
    <div style={{display:"grid",gap:".65rem",maxWidth:"52rem",marginInline:"auto"}}>
      <details name="foodcourt-settings" className="panel">
        <summary style={summary}><FileCheck size={17} aria-hidden="true" /> مجوزهای ارسال گزارش</summary>
        <div className={styles.content}><ReportPolicy routes={reportRoutes} /></div>
      </details>
      {config && <div className={styles.previewBar}><a className={`btn ${styles.preview}`} href="/settings/printing">تنظیمات چاپ</a></div>}
      {!config ? <p>تنظیمات مدیریتی را در پنل شعبه باز کنید.</p> : <>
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
      <details name="foodcourt-settings" className="panel">
        <summary style={summary}><WalletCards size={17} aria-hidden="true" /> شماره کارت مقصد و روش‌های پرداخت <small>{number(activeMethods)} روش فعال</small></summary>
        <div className={styles.content}>
          <section className={styles.group} aria-labelledby="transfer-card-title">
            <h3 id="transfer-card-title">شماره کارت مقصد</h3>
            <TransferCardEditor saved={await readTransferCard()} />
          </section>
          <section className={styles.group} aria-labelledby="payment-methods-title">
            <h3 id="payment-methods-title">روش‌های پرداخت سایت و کیوسک</h3>
            <PaymentChannelsEditor saved={config} save={savePayments} />
          </section>
        </div>
      </details>
      <details name="foodcourt-settings" className="panel">
        <summary style={summary}><MonitorCog size={17} aria-hidden="true" /> مدیریت استندهای کیوسک</summary>
        <div className={styles.content}>
          <p>با تخصیص کد انحصاری، استند را ثبت کنید؛ سپس کد را روی دستگاه در مسیر <bdi>/kiosk</bdi> وارد کنید. کد و استند انقضای خودکار ندارند.</p>
          <PairForm issue={issue} />
          {stands.length ? <ul className={styles.stands}>{stands.map(stand => <li key={stand.id}>
            <PairForm issue={updateStand} stand={stand} />
          </li>)}</ul> : <p>هنوز استندی ثبت نشده است.</p>}
        </div>
      </details>
      <details id="capacity" name="foodcourt-settings" className="panel" open={capacityOpen || undefined}>
        <summary style={summary}><LayoutGrid size={17} aria-hidden="true" /> تنظیم تعداد جایگاه‌های فودکورت</summary>
        <CapacityEditor saved={registry?.capacity ?? 0} save={saveCapacity} />
      </details>
      <details name="foodcourt-settings" className="panel">
        <summary style={summary}><MessageSquare size={17} aria-hidden="true" /> سرویس پیامک ورود</summary>
        <div className={styles.content}>
          <p><b>{demoSms ? "شبیه‌ساز آزمایشی؛ بدون ارسال پیامک" : sms.configured ? "اتصال پیامکی پیکربندی شده؛ تحویل بررسی نشده" : "اتصال پیامکی پیکربندی نشده"}</b></p>
          {demoSms && <p>کد آزمایشی از فرم ورود نمایش داده می‌شود. این حالت برای کاربران واقعی نیست.</p>}
          {sms.sender && <p>فرستنده: <bdi>{sms.sender}</bdi></p>}
          {sms.provider && <p>ارائه‌دهنده: <bdi>{sms.provider}</bdi></p>}
          <p>نشانی HTTPS، توکن و شمارهٔ فرستنده به‌ترتیب از <code>SMS_ENDPOINT</code>، <code>SMS_TOKEN</code> و <code>SMS_SENDER</code> در محیط سرور خوانده می‌شوند. کلید در پنل نمایش داده نمی‌شود.</p>
        </div>
      </details>
      <details name="foodcourt-settings" className="panel">
        <summary style={summary}><Users size={17} aria-hidden="true" /> شمارهٔ ورود همکاران</summary>
        <StaffPhones staff={staff} save={saveStaffPhone} />
      </details>
      </>}
    </div>
  </>;
}
