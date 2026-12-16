import Link from "next/link";
import { requireRole } from "@/server/workspace";
import { peopleOverview } from "@/server/stall-people";
import { PosError } from "@/domain/stall-pos";
import StaffDirectory from "@/components/stall-pos/StaffDirectory";

export default async function Page() {
  const user = await requireRole(["stall"]);
  try { return <StaffDirectory initial={await peopleOverview(user)} />; }
  catch (error) {
    if (!(error instanceof PosError)) throw error;
    return <section className="panel" dir="rtl"><p>{error.message}</p><Link href="/workspace">بازگشت به میز کار</Link></section>;
  }
}
