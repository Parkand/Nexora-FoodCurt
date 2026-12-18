import { db, type Conn } from "./db";
import type { ReportGroup, Routes } from "../domain/health";

type Query = Pick<Conn, "query">;

export async function readReportPolicy(client: Query = db): Promise<Routes> {
  const rows = (
    await client.query(
      "SELECT from_role, to_role FROM report_routes ORDER BY from_role, position",
    )
  ).rows;
  const routes: Routes = {};
  for (const row of rows) {
    const from = row.from_role as ReportGroup;
    (routes[from] ??= []).push(row.to_role as ReportGroup);
  }
  return routes;
}

export async function writeReportPolicy(client: Query, routes: Routes) {
  await client.query("DELETE FROM report_routes");
  for (const [from, targets] of Object.entries(routes)) {
    let position = 0;
    for (const to of targets ?? []) {
      await client.query(
        "INSERT INTO report_routes(from_role, to_role, position) VALUES($1, $2, $3)",
        [from, to, position++],
      );
    }
  }
}
