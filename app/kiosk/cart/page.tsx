import {cookies} from "next/headers";
import {redirect} from "next/navigation";
import {kioskCookie, kioskDevice} from "@/server/kiosk-device";
import {readPaymentSettings} from "@/server/channel-payments";
import {readTransferCard} from "@/server/transfer-card";
import {gatewayEnabled} from "@/server/gateway";
import {isDemo} from "@/server/session";
import {catalog} from "@/server/catalog";
import CartForm from "@/components/cart/CartForm";
import Title from "@/components/shared/PageTitle";
export const dynamic = "force-dynamic";
export default async function Page() {
  if (!await kioskDevice((await cookies()).get(kioskCookie)?.value ?? "")) redirect("/kiosk");
  const [config, data, card] = await Promise.all([readPaymentSettings(), catalog(), readTransferCard()]);
  return <>
    <Title tag="YOUR SELECTION" title="سبد خرید" />
    <CartForm kiosk user={null} demo={isDemo()} gateway={gatewayEnabled()} paymentConfig={config.kiosk} transferCard={card}
      origin={data.origin ?? null} mapKey={process.env.NESHAN_WEB_MAP_KEY?.trim() || ""} canSearch={false} />
  </>;
}
