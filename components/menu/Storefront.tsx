import Hero from "./Hero";
import MenuForm from "./MenuForm";
import { catalog } from "@/server/catalog";
export default async function Storefront({preview = false}: {preview?: boolean}) {
  const data = await catalog();
  const stalls = data.stalls.filter(stall => !stall.archivedAt && stall.active !== false);
  const eligible = new Set(stalls.map(stall => stall.id));
  return <>
    <div className="section-label"><span className="line" /> فود هال نکسورا <i /> سالن غذا و نوشیدنی</div>
    <Hero />
    <MenuForm preview={preview} data={{...data, stalls, dishes: data.dishes.filter(dish => eligible.has(dish.stall))}} />
  </>;
}
