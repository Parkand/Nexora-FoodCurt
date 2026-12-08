import ManagerDashboard from "@/components/workspace/ManagerDashboard";
import { requireRole } from "@/server/workspace";
import Title from "@/components/shared/PageTitle";
import WorkspaceForm from "@/components/workspace/WorkspaceForm";
export default async function Page({searchParams}:{searchParams:Promise<{period?:string}>}) {
  const user = await requireRole();
  if(user.role==="manager")return <ManagerDashboard period={(await searchParams).period||"today"}/>;
  return (
    <>
      <Title
        tag="WORKSPACE"
        title={user.name}
        description="محیط کاری خود را انتخاب کنید."
      />
      <WorkspaceForm user={user} />
    </>
  );
}
