import { actor } from "@/server/session";
import {redirect} from "next/navigation";
import Hero from "@/components/menu/Hero";
import MenuForm from "@/components/menu/MenuForm";
import { catalog } from "@/server/catalog";
export const dynamic = "force-dynamic";
export default async function Page({searchParams}:{searchParams:Promise<{storefront?:string}>}) {
  const user=await actor();const preview=!!user&&user.role!=="customer";if(preview&&(await searchParams).storefront!=="1")redirect("/workspace");
  const data = await catalog();
  const stalls = data.stalls.filter(stall => !stall.archivedAt && stall.active !== false);
  const eligible = new Set(stalls.map(stall => stall.id));
  return (
    <>
      <div className="section-label">
        <span className="line" /> فود هال نکسورا <i /> سالن غذا و نوشیدنی
      </div>
      <Hero />
      <MenuForm preview={preview} data={{...data, stalls, dishes:data.dishes.filter(dish => eligible.has(dish.stall))}} />
    </>
  );
}
