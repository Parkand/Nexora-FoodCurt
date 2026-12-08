import Hero from "@/components/menu/Hero";
import MenuForm from "@/components/menu/MenuForm";
import { catalog } from "@/server/catalog";
export const dynamic = "force-dynamic";
export default async function Page() {
  const data = await catalog();
  return (
    <>
      <div className="section-label">
        <span className="line" /> فود هال نکسورا <i /> سالن غذا و نوشیدنی
      </div>
      <Hero />
      <MenuForm data={data} />
    </>
  );
}
