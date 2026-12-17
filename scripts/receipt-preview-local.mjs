// Existing Windows demo database + foreground Next.js only. No migrations, seed, or worker.
import { readFileSync, existsSync, realpathSync } from 'node:fs';
import { resolve } from 'node:path';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';

if (process.platform !== 'win32' || realpathSync(process.cwd()).toLowerCase() !== 'f:\\nexora foodcurt') throw Error('Run this from F:\\Nexora foodcurt on Windows.');
if (process.argv[2] !== '--approved-preview-run') throw Error('Explicit preview-run approval is required.');
const webPort = Number(process.env.PORT || 3000), pgPort = Number(process.env.LOCAL_PG_PORT || 55439);
if (![webPort, pgPort].every(p => Number.isInteger(p) && p > 0 && p <= 65535) || webPort === pgPort) throw Error('Invalid web or database port.');
const dbDir = resolve('.data/postgres-utf8'), secret = resolve('.data/dev-secret');
const next = resolve('node_modules/next/dist/bin/next');
if (![resolve(dbDir, 'PG_VERSION'), secret, next].every(existsSync)) throw Error('Existing local database or installed Next.js dependencies not found; nothing will be initialized.');
const check = port => new Promise((ok, fail) => {
  const probe = createServer();
  probe.on('error', () => fail(Error(`Port ${port} is unavailable. Stop only the matching FoodCurt launcher/service if it owns this port.`)));
  probe.listen({ host: '127.0.0.1', port, exclusive: true }, () => probe.close(ok));
});
await check(webPort);
await check(pgPort);
const [{ default: EmbeddedPostgres }, { default: driver }] = await Promise.all([import('embedded-postgres'), import('pg')]);
const password = readFileSync(secret, 'utf8');
if (!password) throw Error('Existing local database secret is empty.');
const databaseUrl = `postgres://nexora:${encodeURIComponent(password)}@127.0.0.1:${pgPort}/postgres`;
const pg = new EmbeddedPostgres({ databaseDir: dbDir, user: 'nexora', password, port: pgPort, persistent: true, initdbFlags: ['--encoding=UTF8', '--locale=C'], postgresFlags: ['-c', 'listen_addresses=127.0.0.1'] });
let web, started = false, stopping = false, interrupted = false;
function interrupt() { interrupted = true; web?.kill(); }
async function stop() {
  if (stopping) return;
  stopping = true;
  if (started) await pg.stop();
}
process.once('SIGINT', interrupt);
process.once('SIGTERM', interrupt);
try {
  await pg.start();
  started = true;
  if (!interrupted) {
    const client = new driver.Client({ connectionString: databaseUrl, connectionTimeoutMillis: 4000 });
    try {
      await client.connect();
      await client.query('SELECT 1 FROM objects LIMIT 0');
      await client.query('SELECT 1 FROM orders LIMIT 0');
      await client.query('SELECT 1 FROM events LIMIT 0');
      await client.query('SELECT 1 FROM sessions LIMIT 0');
    } finally { await client.end(); }
  }
  if (!interrupted) {
    console.log(`FoodCurt web only: http://127.0.0.1:${webPort}/receipt-preview (no migration, seed or worker). Ctrl+C to stop.`);
    web = spawn(process.execPath, [next, 'dev', '--webpack', '-H', '127.0.0.1', '-p', String(webPort)], { stdio: 'inherit', windowsHide: true,
      env: { ...process.env, DATABASE_URL: databaseUrl, NODE_ENV: 'development', NODE_ROLE: 'branch', DEMO_MODE: '1' } });
    process.exitCode = await new Promise((ok, fail) => { web.once('error', fail); web.once('exit', code => ok(interrupted ? 0 : (code ?? 1))); });
  }
} finally { await stop(); }
