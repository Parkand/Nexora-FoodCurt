import {cookies} from "next/headers";
import {kioskCookie, kioskDevice, kioskOnBranch} from "@/server/kiosk-device";
import Storefront from "@/components/menu/Storefront";
import Pair from "./Kiosk";
export const dynamic = "force-dynamic";
export default async function Page() {
  if (!kioskOnBranch()) return <p className="panel">کیوسک فقط روی سرور شعبه در دسترس است.</p>;
  const device = await kioskDevice((await cookies()).get(kioskCookie)?.value ?? "");
  return device ? <Storefront /> : <Pair />;
}
