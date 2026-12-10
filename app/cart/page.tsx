import { readPaymentSettings } from "@/server/channel-payments";
import {readTransferCard} from "@/server/transfer-card";
import {redirect} from "next/navigation";
import { gatewayEnabled } from "@/server/gateway";
import { actor, isDemo } from "@/server/session";
import { catalog } from "@/server/catalog";
import CartForm from "@/components/cart/CartForm";
import Title from "@/components/shared/PageTitle";
export const dynamic = "force-dynamic";
function foodCourtOrigin() {
  const lat = process.env.FOODCOURT_ORIGIN_LAT?.trim();
  const lng = process.env.FOODCOURT_ORIGIN_LNG?.trim();
  if (!lat || !lng) return null;
  const point = {lat: Number(lat), lng: Number(lng)};
  return Math.abs(point.lat) <= 90 && Math.abs(point.lng) <= 180 ? point : null;
}
export default async function Page() {
  const [user, data, config] = await Promise.all([actor(), catalog(), readPaymentSettings()]);
  if(user&&user.role!=="customer")redirect("/workspace");
  return (
    <>
      <Title tag="YOUR SELECTION" title="سبد خرید" />
      <CartForm
        user={user}
        demo={isDemo()}
        paymentConfig={config.site}
        gateway={gatewayEnabled() || process.env.NODE_ROLE === "central"}
        origin={data.origin ?? foodCourtOrigin()}
        transferCard={user?.role === "customer" ? await readTransferCard() : ""}
        mapKey={process.env.NESHAN_WEB_MAP_KEY?.trim() || ""}
        canSearch={user?.role === "customer" && !!process.env.NESHAN_SEARCH_API_KEY?.trim()}
      />
    </>
  );
}
