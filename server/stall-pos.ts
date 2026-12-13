import { createHash } from "node:crypto";
import { db, tx, put, type Conn } from "./db";
import type { Actor, Dish, Stall } from "@/domain/types";
import { buildPosReceipt, posCheck, posInput, posSettings, type PosReceipt, type PosSettings } from "@/domain/stall-pos";
const kind = (stall: string) => `stall-pos-receipt:${stall}`;
const settingsKind = "stall-pos-settings";
export async function posStall(user: Actor, c: Pick<Conn, "query"> = db) {
  posCheck(user.role === "stall" && user.stall, "دسترسی صندوق برای این حساب فعال نیست");
  posCheck(process.env.NODE_ROLE !== "central", "صندوق را در پنل شعبه باز کنید");
  const s: Stall | undefined = (await c.query("SELECT data FROM objects WHERE kind='stall' AND id=$1", [user.stall])).rows[0]?.data;
  posCheck(s && s.active !== false && !s.archivedAt, "غرفه فعال نیست");
  return s;
}
async function menu(stall: string, c: Pick<Conn, "query"> = db) {
  return ((await c.query("SELECT data FROM dishes WHERE data->>'stall'=$1 ORDER BY data->>'title', id FOR SHARE", [stall])).rows as {data: Dish}[])
    .map(({data: {id, title, price, available}}) => ({id, title, price, available}));
}
function stationSettings(data?: PosSettings): PosSettings { return data ?? { tabs: [], paper: 80 }; }
export async function posHome(user: Actor) {
  const stall = await posStall(user);
  const [dishes, prefs, sales] = await Promise.all([
    menu(stall.id), db.query("SELECT data FROM objects WHERE kind=$1 AND id=$2", [settingsKind, stall.id]),
    db.query("SELECT data->'receipt'->'lines' AS lines FROM objects WHERE kind=$1 ORDER BY data->>'created' DESC LIMIT 300", [kind(stall.id)]),
  ]);
  const counts: Record<string, number> = Object.create(null);
  for (const {lines} of sales.rows) for (const {id, qty} of lines) counts[id] = (counts[id] ?? 0) + qty;
  const settings = stationSettings(prefs.rows[0]?.data);
  const ids = new Set(dishes.map(d => d.id));
  return { stall: stall.name, dishes, counts: { ...counts }, settings: { ...settings, tabs: settings.tabs.map(t => ({ ...t, dishes: t.dishes.filter(id => ids.has(id)) })) } };
}
export async function savePosSettings(user: Actor, raw: unknown) {
  return tx(async c => {
    const stall = await posStall(user, c), dishes = await menu(stall.id, c);
    const settings = posSettings(raw, new Set(dishes.map(d => d.id)));
    await put(c, settingsKind, stall.id, settings);
    return settings;
  });
}
export async function savePosSale(user: Actor, raw: unknown) {
  const input = posInput(raw), digest = createHash("sha256").update(JSON.stringify(input)).digest("hex");
  return tx(async c => {
    const stall = await posStall(user, c), partition = kind(stall.id);
    await c.query("SELECT pg_advisory_xact_lock(hashtext($1))", [`${partition}:${input.key}`]);
    const old = (await c.query("SELECT data FROM objects WHERE kind=$1 AND id=$2", [partition, input.key])).rows[0]?.data as {digest: string; receipt: PosReceipt} | undefined;
    if (old) { posCheck(old.digest === digest && old.receipt.operator === user.id, "این کلید قبلاً برای فیش دیگری استفاده شده است"); return old.receipt; }
    const receipt = buildPosReceipt(input, await menu(stall.id, c), { operator: user.id, created: new Date().toISOString(), code: `P-${input.key.replace(/-/g, "").slice(-16).toUpperCase()}` });
    await put(c, partition, input.key, { digest, created: receipt.created, receipt });
    return receipt;
  });
}
export async function posHistory(user: Actor, raw: unknown) {
  const stall = await posStall(user);
  const x = raw as { query?: unknown; mode?: unknown; page?: unknown } | null;
  posCheck(x && typeof x.query === "string" && x.query.length <= 45 && ["", "counter", "phone"].includes(String(x.mode)) && typeof x.page === "number" && Number.isInteger(x.page) && x.page >= 0 && x.page <= 10000, "فیلتر نامعتبر است");
  const size = 5;
  const q = x.query.trim().toLowerCase();
  const rows = (await db.query(`SELECT data->'receipt' AS receipt FROM objects WHERE kind=$1
    AND ($2='' OR data->'receipt'->>'mode'=$2)
    AND ($3='' OR strpos(lower(data->'receipt'->>'code'),$3)>0 OR strpos(data->'receipt'->>'phone',$3)>0 OR left(data->>'created',10)=$3)
    ORDER BY data->>'created' DESC,id DESC LIMIT $4 OFFSET $5`, [kind(stall.id), x.mode, q, size + 1, x.page * size])).rows;
  return { rows: rows.slice(0, size).map(r => r.receipt as PosReceipt), more: rows.length > size && x.page < 10000 };
}
