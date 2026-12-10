import Title from "@/components/shared/PageTitle";
import Form from "@/components/tracking/TrackingForm";
import { board } from "@/server/board";
import { gatewayEnabled } from "@/server/gateway";
import { createHmac, randomBytes } from "node:crypto";

const probeKey = randomBytes(32);

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ code?: string; probe?: string }>;
}) {
  const params = await searchParams;
  const { user, code, initial, demo } = await board(["customer"], params.code);

  if (demo && (params.probe === "pc" || params.probe === "phone")) {
    const account = createHmac("sha256", probeKey)
      .update(user.id)
      .digest("hex")
      .slice(0, 10);

    console.info(
      `[tracking-probe] ${params.probe} account=${account} orders=${initial.length}`,
    );
  }
  return (
    <>
      <Title title="پیگیری سفارش" tag="ORDER TRACKING" />
      <Form code={code} initial={initial} demo={demo} gateway={gatewayEnabled() || process.env.NODE_ROLE === "central"} />
    </>
  );
}
