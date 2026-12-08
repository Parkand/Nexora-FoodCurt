import EmbeddedPostgres from "embedded-postgres";
import { existsSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
const dir = resolve(".data");
mkdirSync(dir, { recursive: true });
const secret = resolve(dir, "dev-secret");
if (!existsSync(secret))
  writeFileSync(secret, randomBytes(24).toString("hex"), { mode: 0o600 });
const password = readFileSync(secret, "utf8");
const port = Number(process.env.LOCAL_PG_PORT || 55439);
const pg = new EmbeddedPostgres({
  databaseDir: resolve(dir, "postgres-utf8"),
  user: "nexora",
  password,
  port,
  persistent: true,
  initdbFlags: ["--encoding=UTF8", "--locale=C"],
  postgresFlags: ["-c", "listen_addresses=127.0.0.1"],
  onLog: () => {},
});
if (!existsSync(resolve(dir, "postgres-utf8", "PG_VERSION")))
  await pg.initialise();
await pg.start();
process.env.DATABASE_URL =
  "postgres://nexora:" + password + "@127.0.0.1:" + port + "/postgres";
process.env.DEMO_MODE = "1";
process.env.NODE_ENV = "development";
function child(args) {
  return spawn(process.execPath, args, { stdio: "inherit", env: process.env });
}
async function run(args) {
  const proc = child(args);
  await new Promise((ok, fail) =>
    proc.on("exit", (c) => (c ? fail(Error("command failed " + c)) : ok())),
  );
}
let worker, web;
let stopping = false;
async function stop() {
  if (stopping) return;
  stopping = true;
  worker?.kill();
  web?.kill();
  await pg.stop();
  process.exit();
}
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
try {
  await run(["--import", "tsx", "scripts/migrate.ts"]);
  await run(["--import", "tsx", "scripts/seed.ts"]);
  worker = child(["--import", "tsx", "scripts/worker.ts"]);
  web = child([
    "node_modules/next/dist/bin/next",
    "dev",
    "--webpack",
    "-H",
    "127.0.0.1",
    "-p",
    process.env.PORT || "3000",
  ]);
  web.on("exit", stop);
} catch (error) {
  console.error(error);
  await stop();
}
