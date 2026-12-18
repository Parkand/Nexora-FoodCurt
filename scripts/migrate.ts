import { readdirSync, readFileSync } from "node:fs";
import { db } from "../server/db";

async function run() {
  await db.query(
    "CREATE TABLE IF NOT EXISTS schema_migrations(name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())",
  );
  const files = readdirSync("db")
    .filter((file) => /^\d+.*\.sql$/.test(file))
    .sort();
  for (const file of files) {
    const applied = await db.query(
      "SELECT 1 FROM schema_migrations WHERE name=$1",
      [file],
    );
    if (applied.rowCount) continue;
    const client = await db.connect();
    try {
      await client.query("BEGIN");
      await client.query("SELECT pg_advisory_xact_lock(7319051)");
      const again = await client.query(
        "SELECT 1 FROM schema_migrations WHERE name=$1",
        [file],
      );
      if (!again.rowCount) {
        await client.query(readFileSync("db/" + file, "utf8"));
        await client.query("INSERT INTO schema_migrations(name) VALUES($1)", [
          file,
        ]);
      }
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }
  await db.end();
}
run().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
