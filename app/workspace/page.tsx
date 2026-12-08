import ManagerDashboard from "@/components/workspace/ManagerDashboard";
import { requireRole } from "@/server/workspace";
import Title from "@/components/shared/PageTitle";
import WorkspaceForm from "@/components/workspace/WorkspaceForm";
export default async function Page() {
  const user = await requireRole();
  return (
    <>
      <Title
        tag="WORKSPACE"
        title={user.name}
        description={user.role==="manager"?"عملکرد مجموعه از ابتدای ثبت سفارش‌ها":"محیط کاری خود را انتخاب کنید."}
      />
      {user.role==="manager"?<ManagerDashboard/>:<WorkspaceForm user={user} />}
    </>
  );
}
