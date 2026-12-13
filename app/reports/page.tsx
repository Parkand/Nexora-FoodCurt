import { requireRole } from "@/server/workspace";
import { staffLoginRoles } from "@/domain/access";
import { reportDesk } from "@/server/health";
import ReportDesk from "@/components/health/ReportDesk";
import Title from "@/components/shared/PageTitle";

export default async function Page({ searchParams }: { searchParams: Promise<{ report?: string }> }) {
  const user = await requireRole(staffLoginRoles);
  const { report } = await searchParams;
  const data = await reportDesk(user);
  return <><Title tag="REPORTS" title="کارتابل گزارش‌ها" description="ارسال و دریافت گزارش‌ها مستقل از مکاتبات اداری"/><ReportDesk key={report} selected={report} {...data}/></>;
}
