import pg from "pg";
import { randomUUID, createHash } from "node:crypto";
import { errorName, logEvent } from "./log";
const root = globalThis as typeof globalThis & {
  nexoraPool?: pg.Pool;
  nexoraPoolErrorHandler?: boolean;
};
if (!root.nexoraPool) {
  const pool = new pg.Pool({
    connectionString: process.env.DATABASE_URL,
    max: 8,
    connectionTimeoutMillis: 4000,
  });
  pool.on("error", (error) => {
    // Idle clients emit errors when PostgreSQL restarts or the network drops.
    // Keep the process alive so the pool can replace broken connections.
    logEvent("error", "postgres_pool_error", { errorName: errorName(error) });
  });
  root.nexoraPool = pool;
  root.nexoraPoolErrorHandler = true;
}
export const db = root.nexoraPool;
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
    try {
      await c.query("ROLLBACK");
    } catch {
      // The original failure is more useful than a rollback failure on a
      // connection that has already dropped.
    }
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
