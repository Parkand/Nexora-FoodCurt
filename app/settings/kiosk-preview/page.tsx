import {notFound} from "next/navigation";
import {requireRole} from "@/server/workspace";
import {devices} from "@/server/kiosk-device";
import Storefront from "@/components/menu/Storefront";
export const dynamic = "force-dynamic";
export default async function Page({searchParams}:{searchParams:Promise<{stand?:string|string[]}>}) {
  await requireRole(["manager"]);
  const requested = (await searchParams).stand;
  let label = "";
  if (requested !== undefined) {
    if (Array.isArray(requested) || !/^[a-f0-9-]{36}$/.test(requested)) notFound();
    const stand = (await devices()).find(device => device.id === requested);
    if (!stand) notFound();
    label = stand.label;
  }
  return <>
    <p className="panel">
      {label ? <>پیش‌نمایش استند «{label}» · </> : "پیش‌نمایش منوی واقعی · "}
      ثبت سفارش، جفت‌سازی و صدور کد در این صفحه غیرفعال است
    </p>
    <Storefront preview />
  </>;
}
