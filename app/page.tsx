import { actor } from "@/server/session";
import { redirect } from "next/navigation";
import Storefront from "@/components/menu/Storefront";
export const dynamic = "force-dynamic";
export default async function Page({searchParams}: {searchParams: Promise<{storefront?: string}>}) {
  const user = await actor();
  const preview = !!user && user.role !== "customer";
  if (preview && (await searchParams).storefront !== "1") redirect("/workspace");
  return <Storefront preview={preview} />;
}
