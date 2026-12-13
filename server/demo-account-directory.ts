import { actors } from "../domain/demo";
import { demoAccountMatches } from "../domain/demo-switch";
import { testAccounts, type DemoAccountOption } from "../domain/test-accounts";
import type { Actor } from "../domain/types";
import { db, type Conn } from "./db";

const seededStalls = new Set(actors.filter(actor => actor.role === "stall").map(actor => actor.id));
const eligible = (table: string) => `${table}.password_hash IS NULL
  AND coalesce(${table}.data->>'disabledAt','')=''
  AND coalesce(${table}.data->>'managedStaff','false')='false'`;

export async function demoAccounts(query: Pick<Conn, "query"> = db) {
  const stalls = await query.query<{id: string; name: string}>(`SELECT id, data->>'name' AS name
    FROM objects WHERE kind='stall' AND coalesce(data->>'archivedAt','')=''
    AND (data->>'active') IS DISTINCT FROM 'false' AND btrim(coalesce(data->>'name',''))<>''
    ORDER BY CASE WHEN data->>'slot' ~ '^[0-9]{1,8}$' THEN (data->>'slot')::int END NULLS LAST, id`);
  const candidates: Actor[] = [
    ...testAccounts.filter(account => account.role !== "customer"),
    ...stalls.rows.map(({ id, name }): Actor => ({
      id: seededStalls.has(id) ? id : `demo:stall:${id}`, name, stall: id, role: "stall",
    })),
    ...testAccounts.filter(account => account.role === "customer"),
  ];
  const { rows } = await query.query<{id: string; data: Actor; allowed: boolean}>(
    `SELECT id, data, (${eligible("accounts")}) AS allowed FROM accounts WHERE id=ANY($1::text[])`,
    [candidates.map(account => account.id)],
  );
  const existing = new Map(rows.map(row => [row.id, row]));
  return candidates.filter(target => {
    const row = existing.get(target.id);
    return !row || (row.allowed && demoAccountMatches(target, row.data));
  });
}

export function demoOptions(accounts: Actor[]): DemoAccountOption[] {
  return accounts.map(({ id, name, role }) => ({ id, name, role }));
}

export async function prepareDemoAccount(target: Actor, query: Pick<Conn, "query"> = db) {
  const { rows } = await query.query<{data: Actor}>(`INSERT INTO accounts(id,data) VALUES($1,$2)
    ON CONFLICT(id) DO UPDATE SET data=CASE WHEN excluded.data->>'role'='stall'
      THEN jsonb_set(accounts.data,'{name}',excluded.data->'name') ELSE accounts.data END
    WHERE ${eligible("accounts")}
      AND accounts.data->>'id'=excluded.data->>'id'
      AND accounts.data->>'role'=excluded.data->>'role'
      AND (accounts.data->>'stall') IS NOT DISTINCT FROM (excluded.data->>'stall')
      AND (excluded.data->>'role'<>'customer' OR (accounts.data->>'phone') IS NOT DISTINCT FROM (excluded.data->>'phone'))
    RETURNING data`, [target.id, JSON.stringify(target)]);
  return rows[0]?.data;
}
