import {redirect} from "next/navigation";
import { gatewayEnabled } from "@/server/gateway";
import { actor, isDemo } from "@/server/session";
import { catalog } from "@/server/catalog";
import CartForm from "@/components/cart/CartForm";
import Title from "@/components/shared/PageTitle";
export const dynamic = "force-dynamic";
export default async function Page() {
  const [user, data] = await Promise.all([actor(), catalog()]);
  if(user&&user.role!=="customer")redirect("/workspace");
  return (
    <>
      <Title tag="YOUR SELECTION" title="سبد خرید" />
      <CartForm
        user={user}
        zones={data.settings.zones}
        demo={isDemo()}
        gateway={gatewayEnabled() || process.env.NODE_ROLE === "central"}
        mapKey={process.env.NESHAN_WEB_MAP_KEY?.trim() || ""}
        canSearch={user?.role === "customer" && !!process.env.NESHAN_SEARCH_API_KEY?.trim()}
      />
    </>
  );
}
