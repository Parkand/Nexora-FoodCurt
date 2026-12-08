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
        description="محیط کاری خود را انتخاب کنید."
      />
      <WorkspaceForm user={user} />
    </>
  );
}
