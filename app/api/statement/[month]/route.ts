import { actor } from "@/server/session";
import { readStatement } from "@/server/finance-store";
import { profileState } from "@/domain/profile";
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ month: string }> },
) {
  const user = await actor();
  if (
    !user ||
    !["manager", "finance", "stall"].includes(user.role) ||
    !profileState(user).complete
  )
    return new Response(null, { status: 403 });
  const { month } = await params;
  const report = await readStatement(month);
  if (!report) return new Response(null, { status: 404 });
  const rows = report.rows.filter(
    (row) => user.role !== "stall" || row.stall === user.stall,
  );
  return Response.json(
    {
      month,
      fees: report.fees,
      carry: report.carry,
      approved: report.closedBy,
      date: report.date,
      rows,
    },
    {
      headers: {
        "cache-control": "no-store",
        "content-disposition":
          'attachment; filename="statement-' + month + '.json"',
      },
    },
  );
}
