import {requireRole} from "@/server/workspace";
import {readFoodCourtOrigin} from "@/server/foodcourt-origin";
import Title from "@/components/shared/PageTitle";
import TariffEditor from "./TariffEditor";
import {readDeliveryTariff} from "@/server/delivery-quote";
import OriginEditor from "../admin/location/OriginEditor";

export const dynamic = "force-dynamic";
export default async function Page() {
  await requireRole(["manager"]);
  const central = process.env.NODE_ROLE === "central";
  return <>
    <Title tag="SETTINGS" title="تنظیمات" description="تنظیمات فودکورت" />
    <section aria-labelledby="origin-heading">
      <h2 id="origin-heading">موقعیت فودکورت</h2>
      <p>نقطهٔ تحویل سفارش به پیک را مشخص کنید. این نقطه مبدأ ارسال سفارش‌هاست.</p>
      {central ? <p>برای تغییر مبدأ، تنظیمات را در پنل شعبه باز کنید.</p> :
        <OriginEditor saved={await readFoodCourtOrigin()} apiKey={process.env.NESHAN_WEB_MAP_KEY?.trim() ?? ""} />}
    </section>
    {!central && <section aria-labelledby="tariff-heading">
      <h2 id="tariff-heading">تعرفه و محدودهٔ ارسال</h2>
      <p>کرایه به نسبت مسافت مسیر پیک محاسبه می‌شود. مقصد دورتر از سقف تعیین‌شده پذیرفته نمی‌شود.</p>
      <TariffEditor saved={await readDeliveryTariff()} />
    </section>}
  </>;
}
