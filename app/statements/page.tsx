import Title from "@/components/shared/PageTitle";
import Form from "@/components/statements/StatementForm";
import { requireRole } from "@/server/workspace";
import { objects } from "@/server/db";
import { catalog } from "@/server/catalog";
import type { Formula } from "@/domain/types";
import type { Statement } from "@/server/finance";
export default async function Page() {
  const user = await requireRole(["stall", "finance", "manager"]),
    [all, formulas, data] = await Promise.all([
      objects<Statement>("statement"),
      objects<Formula>("formula"),
      catalog(),
    ]);
  const reports = user.stall
    ? all.map((report) => ({
        ...report,
        costs: { ...report.costs, weekly: {} },
        rows: report.rows.filter((row) => row.stall === user.stall),
      }))
    : all;
  return (
    <>
      <Title tag="PERIOD STATEMENTS" title="صورت‌حساب و تسویه" />
      <Form
        {...{
          user,
          reports,
          formulas: formulas.filter(
            (f) =>
              !user.stall ||
              (f.status === "approved" && f.members.includes(user.stall)),
          ),
          stalls:data.stalls,
          names: Object.fromEntries(data.stalls.map((s) => [s.id, s.name])),
        }}
      />
    </>
  );
}
