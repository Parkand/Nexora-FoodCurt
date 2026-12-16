import Link from "next/link";
import { requireRole } from "@/server/workspace";
import { posHome } from "@/server/stall-pos";
import { PosError } from "@/domain/stall-pos";
import StallPos from "@/components/stall-pos/StallPos";
export default async function Page() {
  const user = await requireRole(["stall"]);
  try { return <StallPos initial={await posHome(user)} />; }
  catch (e) { if (!(e instanceof PosError)) throw e; return <section className="panel"><p>{e.message}</p><Link href="/workspace">بازگشت به میز کار</Link></section>; }
}
