import { db, hash, put, tx, type Conn } from './db';
import { kioskOnBranch } from './kiosk-device';
import { insist } from '../domain/rules';
import type { Actor, Order } from '../domain/types';
import { defaultPrintSettings, resolvePrintRoute, validatePrintSettings } from '../domain/print-routing';
import { sitePrintPlan, type SitePrintOutput } from '../domain/site-print-plan';
import type { PrintJob } from '../domain/print-job';

const settingsKind = 'site-print-settings', jobKind = 'site-print-job';
const summaryKey = (value: Extract<SitePrintOutput,{kind:'call-center'}>) => JSON.stringify([value.groups.map(({stall,version,items})=>[stall,version,items]),value.total,value.fee,value.paid,value.mode]);
type Query = Pick<Conn, 'query'>;
export const canUsePrintDesk = (user: Actor) => kioskOnBranch() && ['manager', 'operations'].includes(user.role);
export async function readPrintSettings(client: Query = db) {
  return ((await client.query('SELECT data FROM objects WHERE kind=$1 AND id=$2', [settingsKind, 'main'])).rows[0]?.data ?? defaultPrintSettings) as typeof defaultPrintSettings;
}
export async function savePrintSettings(user: Actor, input: unknown) {
  insist(user.role === 'manager' && kioskOnBranch(), 'ویرایش تنظیمات چاپ فقط برای مدیر شعبه مجاز است.');
  const next = validatePrintSettings(input);
  return tx(async client => {
    await client.query('SELECT pg_advisory_xact_lock(8284105)');
    const current = await readPrintSettings(client);
    insist(next.revision === current.revision, 'تنظیمات تغییر کرده است؛ صفحه را تازه کنید.');
    next.revision++;
    await put(client, settingsKind, 'main', next);
    return next;
  });
}

async function loadPlan(client: Query, order: Order) {
  const { rows } = await client.query("SELECT id, data->>'name' AS name FROM objects WHERE kind='stall' AND id=ANY($1::text[])", [order.tickets.map(ticket => ticket.stall)]);
  return sitePrintPlan(order, Object.fromEntries(rows.map(({id, name}) => [id, name || id])));
}
export async function queuePrint(user: Actor, input: { id: string; rev: number; selection: string; routing: number }) {
  insist(canUsePrintDesk(user), 'دسترسی به صف چاپ مجاز نیست.');
  return tx(async client => {
    const order = (await client.query('SELECT data FROM orders WHERE id=$1 FOR UPDATE', [input.id])).rows[0]?.data as Order | undefined;
    insist(order && order.rev === input.rev, 'سفارش تغییر کرده است؛ دوباره بارگیری کنید.');
    const plan = await loadPlan(client, order);
    insist(plan, 'این فرم فقط برای سفارش سایت است.');
    const settings = await readPrintSettings(client);
    insist(settings.revision === input.routing, 'مسیرهای چاپ تغییر کرده‌اند؛ صفحه را تازه کنید.');
    const kitchen = plan.kitchens.find(item => `stall:${item.key}` === input.selection);
    insist(input.selection === 'all' || input.selection === 'summary' || (kitchen && kitchen.allowed), 'فیش انتخابی مجاز نیست.');
    const outputs = input.selection === 'all' ? [plan.summary, ...plan.kitchens.filter(k => k.allowed).map(k => k.output)] : [kitchen?.output ?? plan.summary];
    let queued = 0, existing = 0, unrouted = 0;
    for (const output of outputs) {
      const stall = output.kind === 'kitchen' ? output.group.stall : undefined;
      const route = resolvePrintRoute(settings, stall);
      if (!route) { unrouted++; continue; }
      const started = stall === undefined ? undefined : order.tickets.find(t => t.stall === stall)?.started;
      const key = output.kind === 'call-center' ? ['summary', summaryKey(output)] : ['kitchen', stall, output.group.version, started];
      const id = hash(JSON.stringify([order.id, ...key]));
      const job: PrintJob = { id, orderId: order.id, ...route, output, started, created: new Date().toISOString(), state: 'pending' };
      const result = await client.query('INSERT INTO objects VALUES($1,$2,$3) ON CONFLICT(kind,id) DO NOTHING', [jobKind, id, JSON.stringify(job)]);
      if (result.rowCount) queued++; else existing++;
    }
    return { queued, existing, unrouted, notReady: input.selection === 'all' ? plan.kitchens.filter(k => !k.allowed).length : 0 };
  });
}

export async function printInbox(user: Actor, destination: string, confirmed: boolean) {
  insist(canUsePrintDesk(user), 'دسترسی به صف چاپ مجاز نیست.');
  const result = await db.query(`SELECT jobs.data AS job, orders.data AS source FROM objects jobs LEFT JOIN orders ON orders.id::text=jobs.data->>'orderId'
    WHERE jobs.kind=$1 AND jobs.data->>'state'=$2 AND ($3='' OR jobs.data->'destination'->>'id'=$3)
    ORDER BY jobs.data->>'created' DESC, jobs.id LIMIT 50`, [jobKind, confirmed ? 'confirmed' : 'pending', destination]);
  return result.rows.map(({ job, source }) => {
    const typed = job as PrintJob;
    const current = source as Order | undefined;
    const gate = current && sitePrintPlan(current, {});
    const allowed = typed.output.kind === 'call-center' ? Boolean(gate?.summary.kind === 'call-center' && summaryKey(gate.summary) === summaryKey(typed.output)) : (() => {
      const group = typed.output.group;
      return Boolean(current?.tickets.find(t=>t.stall===group.stall)?.started === typed.started && gate?.kitchens.some(k => k.key === group.stall && k.allowed && k.output.kind === 'kitchen' && k.output.group.version === group.version));
    })();
    return { job: typed, allowed };
  });
}

export async function confirmPrint(user: Actor, id: string) {
  insist(canUsePrintDesk(user) && /^[a-f0-9]{64}$/.test(id), 'دسترسی به این فیش مجاز نیست.');
  const result = await db.query(`UPDATE objects SET data=data || $3::jsonb WHERE kind=$1 AND id=$2 AND data->>'state'='pending'`, [jobKind, id, JSON.stringify({state:'confirmed', confirmedBy:user.name, confirmedAt:new Date().toISOString()})]);
  insist(result.rowCount, 'فیش در انتظار چاپ نیست؛ صفحه را تازه کنید.');
}
