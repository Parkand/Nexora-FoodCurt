import { requireRole } from "@/server/workspace";
import { reportPolicy } from "@/server/health";
import { ReportPolicy } from "@/components/health/ReportDesk";
import Title from "@/components/shared/PageTitle";

export default async function Page() {
  await requireRole(["manager"]);
  return <><Title tag="SETTINGS" title="مجوزهای ارسال گزارش" description="تعیین مسیرهای مجاز از گروه فرستنده به گروه گیرنده"/><ReportPolicy routes={await reportPolicy()}/></>;
}
