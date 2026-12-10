import {requireRole} from "@/server/workspace";
import Storefront from "@/components/menu/Storefront";
export const dynamic = "force-dynamic";
export default async function Page() {
  await requireRole(["manager"]);
  return <><p className="panel">پیش‌نمایش منوی واقعی · ثبت سفارش غیرفعال است</p><Storefront preview /></>;
}
