import { db } from "./db";

export const WORKER_HEARTBEAT_NAME = "worker";
export const WORKER_FRESH_MS = 45_000;

export type PrintQueueSummary = Record<string, number>;

export type RuntimeHealth = {
  ok: boolean;
  checks: {
    db: boolean;
    worker: {
      ok: boolean;
      required: boolean;
      lastSeen: string | null;
      ageMs: number | null;
    };
    printQueue: PrintQueueSummary;
  };
};

export async function touchWorkerHeartbeat(
  detail: Record<string, unknown> = {},
) {
  await db.query(
    `INSERT INTO service_heartbeats(name,seen_at,detail)
     VALUES($1,now(),$2::jsonb)
     ON CONFLICT(name) DO UPDATE SET
       seen_at=EXCLUDED.seen_at,
       detail=EXCLUDED.detail`,
    [WORKER_HEARTBEAT_NAME, JSON.stringify(detail)],
  );
}

export async function runtimeHealth(now = Date.now()): Promise<RuntimeHealth> {
  const workerRequired = process.env.NODE_ENV === "production";
  let dbOk = false;
  let lastSeen: string | null = null;
  let ageMs: number | null = null;
  let printQueue: PrintQueueSummary = {};

  try {
    await db.query("SELECT 1");
    dbOk = true;
  } catch {
    dbOk = false;
  }

  if (dbOk) {
    try {
      const row = (
        await db.query<{ seen_at: Date | string }>(
          "SELECT seen_at FROM service_heartbeats WHERE name=$1",
          [WORKER_HEARTBEAT_NAME],
        )
      ).rows[0];
      if (row) {
        const seen = new Date(row.seen_at);
        if (!Number.isNaN(seen.getTime())) {
          lastSeen = seen.toISOString();
          ageMs = Math.max(0, now - seen.getTime());
        }
      }
    } catch {
      lastSeen = null;
      ageMs = null;
    }

    try {
      const rows = (
        await db.query<{ state: string; count: number }>(
          `SELECT state, count(*)::int AS count
           FROM site_print_jobs
           WHERE state IN ('pending','sending','failed','uncertain','blocked')
           GROUP BY state`,
        )
      ).rows;
      printQueue = Object.fromEntries(rows.map((row) => [row.state, row.count]));
    } catch {
      printQueue = {};
    }
  }

  const workerOk = ageMs !== null && ageMs <= WORKER_FRESH_MS;
  return {
    ok: dbOk && (!workerRequired || workerOk),
    checks: {
      db: dbOk,
      worker: {
        ok: workerOk,
        required: workerRequired,
        lastSeen,
        ageMs,
      },
      printQueue,
    },
  };
}
