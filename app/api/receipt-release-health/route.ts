import { db } from "@/server/db";

export const dynamic = "force-dynamic";
export async function GET() {
  const headers = { "Cache-Control": "no-store" };
  try {
    await db.query("SELECT 1 FROM orders LIMIT 0");
    return Response.json({ release: "foodcurt-receipts-v1", ok: true }, { headers });
  } catch {
    return Response.json({ ok: false }, { status: 503, headers });
  }
}
