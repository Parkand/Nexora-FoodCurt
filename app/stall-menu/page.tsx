import StallLogoForm from "@/components/stalls/StallLogoForm";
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
      {user.stall&&data.stalls.filter(stall=>stall.id===user.stall&&!stall.archivedAt).map(stall=><StallLogoForm key={stall.id} stall={stall}/>)}
      <Form
        dishes={data.dishes.filter(
          (d) => (!user.stall || d.stall === user.stall) && data.stalls.some(stall=>stall.id===d.stall&&!stall.archivedAt),
        )}
        stalls={data.stalls.filter((s) => !s.archivedAt && (!user.stall || s.id === user.stall))}
      />
    </>
  );
}
