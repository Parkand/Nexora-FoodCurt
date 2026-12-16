import Link from "next/link";
import { requireRole } from "@/server/workspace";
import { posHome } from "@/server/stall-pos";
import { PosError } from "@/domain/stall-pos";
import CashierSettings from "@/components/stall-pos/CashierSettings";
import StallPos from "@/components/stall-pos/StallPos";

export default async function Page() {
  const user = await requireRole(["stall"]);
  try { return <><StallPos initial={await posHome(user)} settingsPage /><div className="panel" dir="rtl"><CashierSettings /></div></>; }
  catch (error) {
    if (!(error instanceof PosError)) throw error;
    return <section className="panel"><p>{error.message}</p><Link href="/stall-pos">بازگشت به صندوق</Link></section>;
  }
}
