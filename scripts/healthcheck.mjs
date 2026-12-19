import pg from "pg";

const target = process.argv[2] ?? "app";
const timeoutMs = 5000;

if (target === "app") {
  const headers = {};
  if (process.env.OPS_HEALTH_TOKEN)
    headers.authorization = `Bearer ${process.env.OPS_HEALTH_TOKEN}`;
  const response = await fetch("http://127.0.0.1:3000/api/readyz", {
    headers,
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) {
    console.error(
      JSON.stringify({
        at: new Date().toISOString(),
        level: "error",
        event: "app_healthcheck_failed",
        status: response.status,
      }),
    );
    process.exit(1);
  }
} else if (target === "worker") {
  const client = new pg.Client({
    connectionString: process.env.DATABASE_URL,
    connectionTimeoutMillis: timeoutMs,
  });
  try {
    await client.connect();
    const row = (
      await client.query(
        "SELECT seen_at FROM service_heartbeats WHERE name='worker'",
      )
    ).rows[0];
    const age = row ? Date.now() - new Date(row.seen_at).getTime() : Infinity;
    if (!row || !Number.isFinite(age) || age > 45_000)
      throw new Error("worker heartbeat is stale");
  } catch (error) {
    console.error(
      JSON.stringify({
        at: new Date().toISOString(),
        level: "error",
        event: "worker_healthcheck_failed",
        reason: error instanceof Error ? error.name : "Error",
      }),
    );
    process.exitCode = 1;
  } finally {
    await client.end().catch(() => {});
  }
} else {
  console.error("usage: node scripts/healthcheck.mjs app|worker");
  process.exitCode = 1;
}
