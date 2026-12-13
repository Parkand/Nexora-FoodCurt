import { requireRole } from "@/server/workspace";
import { healthDesk } from "@/server/health";
import HealthDesk from "@/components/health/HealthDesk";
import Title from "@/components/shared/PageTitle";

export default async function Page({ searchParams }: { searchParams: Promise<{ visit?: string }> }) {
  const user = await requireRole(["hygiene", "stall", "manager"]);
  const { visit } = await searchParams;
  const data = await healthDesk(user);
  return <><Title tag="HYGIENE" title="بازرسی بهداشت" description="خوداظهاری، بازرسی کارشناس و پیگیری نواقص غرفه‌ها"/><HealthDesk key={visit} selected={visit} {...data}/></>;
}
