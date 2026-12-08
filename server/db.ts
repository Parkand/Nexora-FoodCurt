import pg from "pg";
import { randomUUID, createHash } from "node:crypto";
const root = globalThis as typeof globalThis & { nexoraPool?: pg.Pool };
export const db = (root.nexoraPool ??= new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  max: 8,
  connectionTimeoutMillis: 4000,
}));
export type Conn = pg.PoolClient;
export const hash = (s: string) => createHash("sha256").update(s).digest("hex");
export async function tx<T>(fn: (c: Conn) => Promise<T>) {
  const c = await db.connect();
  try {
    await c.query("BEGIN");
    const value = await fn(c);
    await c.query("COMMIT");
    return value;
  } catch (error) {
    await c.query("ROLLBACK");
    throw error;
  } finally {
    c.release();
  }
}
export async function objects<T>(kind: string, c: Pick<Conn, "query"> = db) {
  return (
    await c.query("SELECT data FROM objects WHERE kind=$1 ORDER BY id", [kind])
  ).rows.map((r) => r.data as T);
}
export async function put(c: Conn, kind: string, id: string, data: unknown) {
  await c.query(
    "INSERT INTO objects VALUES($1,$2,$3) ON CONFLICT(kind,id) DO UPDATE SET data=EXCLUDED.data",
    [kind, id, JSON.stringify(data)],
  );
}
export async function event(
  c: Conn,
  kind: string,
  id: string,
  version: number,
  data: unknown,
) {
  await c.query("SELECT pg_advisory_xact_lock(5124071)");
  await c.query(
    "INSERT INTO events(id,kind,entity,version,data) VALUES($1,$2,$3,$4,$5)",
    [randomUUID(), kind, id, version, JSON.stringify(data)],
  );
}
