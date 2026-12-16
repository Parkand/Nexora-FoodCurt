import Link from "next/link";
import { redirect } from "next/navigation";
import { profileState } from "@/domain/profile";
import { actor } from "@/server/session";
import { posHome } from "@/server/stall-pos";
import { PosError } from "@/domain/stall-pos";
import StallPos from "@/components/stall-pos/StallPos";
export default async function Page() {
  const user = await actor(true);
  if (!user) redirect("/login");
  if (!profileState(user).complete) redirect("/profile?required=1");
  if (user.role !== "stall" && !("posCashier" in user && user.posCashier === true)) redirect("/workspace");
  try { return <StallPos initial={await posHome(user)} />; }
  catch (e) { if (!(e instanceof PosError)) throw e; return <section className="panel"><p>{e.message}</p><Link href="/">بازگشت به میز کار</Link></section>; }
}
