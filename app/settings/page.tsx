import {requireRole} from "@/server/workspace";
import {readFoodCourtOrigin} from "@/server/foodcourt-origin";
import {readDeliveryTariff} from "@/server/delivery-quote";
import {readTransferCard} from "@/server/transfer-card";
import Title from "@/components/shared/PageTitle";
import TariffEditor from "./TariffEditor";
import TransferCardEditor from "./TransferCardEditor";
import OriginEditor from "../admin/location/OriginEditor";
import {MapPin, Bike, CreditCard} from "lucide-react";

export const dynamic = "force-dynamic";
const summary = {cursor:"pointer",fontWeight:700};
export default async function Page() {
  await requireRole(["manager"]);
  const central = process.env.NODE_ROLE === "central";
  return <>
    <Title tag="SETTINGS" title="تنظیمات" />
    <p style={{textAlign:"center"}}><a className="btn" href="/settings/kiosk-payments">تنظیمات پرداخت سایت و کیوسک</a></p>
    <p style={{textAlign:"center"}}><a className="btn" href="/settings/kiosk-preview">پیش‌نمایش کیوسک</a></p>
    {central ? <p>تنظیمات مدیریتی را در پنل شعبه باز کنید.</p> : <div style={{display:"grid",gap:".65rem",maxWidth:"52rem",marginInline:"auto"}}>
      <details name="foodcourt-settings" className="panel"><summary style={summary}><MapPin size={17} aria-hidden="true" /> موقعیت فودکورت</summary>
        <OriginEditor saved={await readFoodCourtOrigin()} apiKey={process.env.NESHAN_WEB_MAP_KEY?.trim() ?? ""} />
      </details>
      <details name="foodcourt-settings" className="panel"><summary style={summary}><Bike size={17} aria-hidden="true" /> تعرفه و محدودهٔ ارسال</summary>
        <TariffEditor saved={await readDeliveryTariff()} />
      </details>
      <details name="foodcourt-settings" className="panel"><summary style={summary}><CreditCard size={17} aria-hidden="true" /> شماره کارت مقصد</summary>
        <TransferCardEditor saved={await readTransferCard()} />
      </details>
    </div>}
  </>;
}
