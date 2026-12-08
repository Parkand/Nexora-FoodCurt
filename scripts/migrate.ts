import { readFileSync } from "node:fs";
import { db } from "../server/db";
async function run() {
  await db.query(readFileSync("db/001.sql", "utf8"));
  await db.end();
}
run().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
