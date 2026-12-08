import Title from "@/components/shared/PageTitle";
import Form from "@/components/stall-menu/StallMenuForm";
import { requireRole } from "@/server/workspace";
import { catalog } from "@/server/catalog";
export default async function Page() {
  const user = await requireRole(["stall", "manager"]),
    data = await catalog();
  return (
    <>
      <Title tag="MENU STUDIO" title="مدیریت منو" />
      <Form
        dishes={data.dishes.filter(
          (d) => !user.stall || d.stall === user.stall,
        )}
        stalls={data.stalls.filter((s) => !user.stall || s.id === user.stall)}
      />
    </>
  );
}
