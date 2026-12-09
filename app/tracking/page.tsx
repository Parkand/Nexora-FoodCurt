import Title from "@/components/shared/PageTitle";
import Form from "@/components/tracking/TrackingForm";
import { board } from "@/server/board";
import { gatewayEnabled } from "@/server/gateway";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ code?: string }>;
}) {
  const { code, initial, demo } = await board(["customer"], (await searchParams).code);
  return (
    <>
      <Title title="پیگیری سفارش" tag="ORDER TRACKING" />
      <Form code={code} initial={initial} demo={demo} gateway={gatewayEnabled() || process.env.NODE_ROLE === "central"} />
    </>
  );
}
