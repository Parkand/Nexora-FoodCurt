import { db, type Conn } from "./db";
import type { Formula } from "../domain/types";

type Query = Pick<Conn, "query">;
const iso = (value: Date | string) => (value instanceof Date ? value.toISOString() : new Date(value).toISOString());

export type Period = {
  month: string;
  cashier: number;
  standby: number;
  variable: number;
  carry: number;
  weekly: Record<string, number>;
};
export type Statement = {
  month: string;
  closedBy: string;
  date: string;
  costs: Period;
  fees: number;
  carry: number;
  rows: {
    stall: string;
    sales: number;
    weekly: number;
    units: number;
    charges: number;
    balance: number;
    sources: string[];
    detail: {
      kind: Formula["kind"];
      share: number;
      cost: number;
      expression: string;
      version: string;
      members: number;
      totalUnits: number;
    }[];
  }[];
};

type FormulaRow = {
  id: string; name: string; description: string; expression: string; kind: Formula["kind"];
  from_month: string; members: string[]; status: Formula["status"]; author: string;
  approved_by: string | null; published: Date | null;
};
function formulaFrom(row: FormulaRow): Formula {
  return {
    id: row.id, name: row.name, description: row.description, expression: row.expression,
    kind: row.kind, from: row.from_month, members: row.members, status: row.status, author: row.author,
    ...(row.approved_by !== null ? { approvedBy: row.approved_by } : {}),
    ...(row.published !== null ? { published: iso(row.published) } : {}),
  };
}
export async function listFormulas(client: Query = db): Promise<Formula[]> {
  return (await client.query<FormulaRow>("SELECT * FROM formulas ORDER BY id")).rows.map(formulaFrom);
}
export async function formulaForUpdate(client: Query, id: string): Promise<Formula | undefined> {
  const row = (await client.query<FormulaRow>("SELECT * FROM formulas WHERE id=$1 FOR UPDATE", [id])).rows[0];
  return row ? formulaFrom(row) : undefined;
}
export async function saveFormulaRow(client: Query, formula: Formula) {
  await client.query(
    `INSERT INTO formulas(id, name, description, expression, kind, from_month, members, status, author, approved_by, published)
     VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
     ON CONFLICT (id) DO UPDATE SET
       name=EXCLUDED.name, description=EXCLUDED.description, expression=EXCLUDED.expression,
       kind=EXCLUDED.kind, from_month=EXCLUDED.from_month, members=EXCLUDED.members,
       status=EXCLUDED.status, author=EXCLUDED.author, approved_by=EXCLUDED.approved_by,
       published=EXCLUDED.published`,
    [formula.id, formula.name, formula.description ?? "", formula.expression, formula.kind, formula.from,
     formula.members, formula.status, formula.author, formula.approvedBy ?? null, formula.published ?? null],
  );
}

export type LedgerEntry = {
  id: string;
  type: "payout" | "adjustment";
  month: string;
  fromDate?: string;
  toDate?: string;
  stall: string;
  amount: number;
  reference: string;
  date: string;
  by: string;
  reason: string;
};
type LedgerRow = {
  id: string; type: LedgerEntry["type"]; month: string; from_date: string | null; to_date: string | null;
  stall_id: string; amount: string; reference: string; date: Date; by_name: string; reason: string;
};
function ledgerFrom(row: LedgerRow): LedgerEntry {
  return {
    id: row.id, type: row.type, month: row.month,
    ...(row.from_date !== null ? { fromDate: row.from_date } : {}),
    ...(row.to_date !== null ? { toDate: row.to_date } : {}),
    stall: row.stall_id, amount: Number(row.amount), reference: row.reference,
    date: iso(row.date), by: row.by_name, reason: row.reason,
  };
}
export async function listLedger(client: Query = db): Promise<LedgerEntry[]> {
  return (await client.query<LedgerRow>("SELECT * FROM ledger_entries ORDER BY type, reference")).rows.map(ledgerFrom);
}
export async function insertLedgerEntry(client: Query, item: LedgerEntry) {
  await client.query(
    `INSERT INTO ledger_entries(id, type, month, from_date, to_date, stall_id, amount, reference, date, by_name, reason)
     VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
    [item.id, item.type, item.month, item.fromDate ?? null, item.toDate ?? null, item.stall, item.amount,
     item.reference, item.date, item.by, item.reason],
  );
}

export async function statementExists(client: Query, month: string) {
  return !!(await client.query("SELECT 1 FROM statements WHERE month=$1", [month])).rowCount;
}

type StatementRow = { month: string; closed_by: string; closed_at: Date; cashier: string; standby: string; variable: string; carry: string; weekly: Record<string, number>; fees: string };
type StatementItemRow = { month: string; position: number; stall_id: string; sales: string; weekly: string; units: number; charges: string; balance: string; sources: string[] };
type StatementDetailRow = { month: string; row_position: number; position: number; kind: Formula["kind"]; share: string; cost: string; expression: string; version: string; members: number; total_units: number };

async function loadStatements(client: Query, filter?: string): Promise<Statement[]> {
  const where = filter ? " WHERE month=$1" : "";
  const params = filter ? [filter] : [];
  const headers = (await client.query<StatementRow>(`SELECT * FROM statements${where} ORDER BY month`, params)).rows;
  if (!headers.length) return [];
  const items = (await client.query<StatementItemRow>(`SELECT * FROM statement_rows${where} ORDER BY month, position`, params)).rows;
  const details = (await client.query<StatementDetailRow>(`SELECT * FROM statement_row_details${where} ORDER BY month, row_position, position`, params)).rows;
  const detailsByRow = new Map<string, StatementDetailRow[]>();
  for (const detail of details) {
    const key = detail.month + ":" + detail.row_position;
    const list = detailsByRow.get(key);
    if (list) list.push(detail); else detailsByRow.set(key, [detail]);
  }
  return headers.map(header => ({
    month: header.month,
    closedBy: header.closed_by,
    date: iso(header.closed_at),
    costs: {
      month: header.month, cashier: Number(header.cashier), standby: Number(header.standby),
      variable: Number(header.variable), carry: Number(header.carry),
      weekly: header.weekly ?? {},
    },
    fees: Number(header.fees),
    carry: Number(header.carry),
    rows: items.filter(item => item.month === header.month).map(item => ({
      stall: item.stall_id, sales: Number(item.sales), weekly: Number(item.weekly), units: item.units,
      charges: Number(item.charges), balance: Number(item.balance), sources: item.sources,
      detail: (detailsByRow.get(header.month + ":" + item.position) ?? []).map(detail => ({
        kind: detail.kind, share: Number(detail.share), cost: Number(detail.cost),
        expression: detail.expression, version: detail.version, members: detail.members,
        totalUnits: detail.total_units,
      })),
    })),
  }));
}
export async function listStatements(client: Query = db): Promise<Statement[]> {
  return loadStatements(client);
}
export async function readStatement(month: string, client: Query = db): Promise<Statement | undefined> {
  return (await loadStatements(client, month))[0];
}
export async function saveStatement(client: Query, report: Statement) {
  await client.query(
    `INSERT INTO statements(month, closed_by, closed_at, cashier, standby, variable, carry, weekly, fees)
     VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)
     ON CONFLICT (month) DO UPDATE SET
       closed_by=EXCLUDED.closed_by, closed_at=EXCLUDED.closed_at, cashier=EXCLUDED.cashier,
       standby=EXCLUDED.standby, variable=EXCLUDED.variable, carry=EXCLUDED.carry,
       weekly=EXCLUDED.weekly, fees=EXCLUDED.fees`,
    [report.month, report.closedBy, report.date, report.costs.cashier, report.costs.standby,
     report.costs.variable, report.costs.carry, JSON.stringify(report.costs.weekly ?? {}), report.fees],
  );
  await client.query("DELETE FROM statement_rows WHERE month=$1", [report.month]);
  for (const [position, row] of report.rows.entries()) {
    await client.query(
      `INSERT INTO statement_rows(month, position, stall_id, sales, weekly, units, charges, balance, sources)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [report.month, position, row.stall, row.sales, row.weekly, row.units, row.charges, row.balance, row.sources],
    );
    for (const [detailPosition, detail] of row.detail.entries()) {
      await client.query(
        `INSERT INTO statement_row_details(month, row_position, position, kind, share, cost, expression, version, members, total_units)
         VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
        [report.month, position, detailPosition, detail.kind, detail.share, detail.cost, detail.expression,
         detail.version, detail.members, detail.totalUnits],
      );
    }
  }
}
