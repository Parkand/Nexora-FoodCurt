import Title from "@/components/shared/PageTitle";
import Form from "@/components/finance/FormulaForm";
import { requireRole } from "@/server/workspace";
import { listFormulas } from "@/server/finance-store";
import { catalog } from "@/server/catalog";
export default async function Page() {
  const user = await requireRole(["manager", "finance"]);
  return (
    <>
      <Title tag="FINANCE STUDIO" title="فرمول‌ساز مالی" />
      <Form
        user={user}
        stalls={(await catalog()).stalls}
        formulas={await listFormulas()}
      />
    </>
  );
}
