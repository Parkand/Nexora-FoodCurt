import Title from "@/components/shared/PageTitle";
import Form from "@/components/finance/FormulaForm";
import { requireRole } from "@/server/workspace";
import { objects } from "@/server/db";
import { catalog } from "@/server/catalog";
import type { Formula } from "@/domain/types";
export default async function Page() {
  const user = await requireRole(["manager", "finance"]);
  return (
    <>
      <Title tag="FINANCE STUDIO" title="فرمول‌ساز مالی" />
      <Form
        user={user}
        stalls={(await catalog()).stalls}
        formulas={await objects<Formula>("formula")}
      />
    </>
  );
}
