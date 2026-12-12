import { randomBytes, randomUUID } from "node:crypto";
import { insist } from "../domain/rules";
import { db, hash, put, tx, type Conn } from "./db";

type Device = { label: string; created?: string; expires?: number; tokenHash?: string; revoked?: boolean; codeHint?: string };
const hint = (code: string) => `${code.slice(0, 4)}********${code.slice(-5)}`;
export const kioskCookie = "nx_kiosk";
export const kioskOnBranch = () => process.env.NODE_ROLE !== "central";
// Legacy records require explicit opt-in before becoming non-expiring.
const enabled = (device: Device) => !device.revoked && device.expires === undefined;
const newCode = () => randomBytes(18).toString("hex");

export async function issueDevice(label: string) {
  insist(kioskOnBranch() && label.trim().length > 0 && label.trim().length <= 60, "نام دستگاه معتبر نیست");
  const code = newCode();
  await tx(async c => {
    const id = randomUUID();
    await put(c, "kiosk-device", id, { label: label.trim(), created: new Date().toISOString(), codeHint: hint(code) });
    await put(c, "kiosk-pair", hash(code), { id });
  });
  return code;
}
export async function pairDevice(code: string) {
  insist(kioskOnBranch() && /^[a-f0-9]{36}$/.test(code), "کد فعال‌سازی نامعتبر است");
  return tx(async c => {
    const key = hash(code);
    const pair = (await c.query("SELECT data FROM objects WHERE kind='kiosk-pair' AND id=$1", [key])).rows[0]?.data;
    insist(pair, "کد فعال‌سازی نامعتبر یا مصرف شده است");
    const device = (await c.query("SELECT data FROM objects WHERE kind='kiosk-device' AND id=$1 FOR UPDATE", [pair.id])).rows[0]?.data as Device | undefined;
    insist(device && enabled(device) && !device.tokenHash, "استند غیرفعال است یا قبلاً متصل شده است");
    const used = await c.query("DELETE FROM objects WHERE kind='kiosk-pair' AND id=$1 AND data->>'id'=$2", [key, pair.id]);
    insist(used.rowCount === 1, "کد فعال‌سازی نامعتبر یا مصرف شده است");
    const secret = randomBytes(32).toString("hex");
    await put(c, "kiosk-device", pair.id, { ...device, tokenHash: hash(secret) });
    return `${pair.id}.${secret}`;
  });
}
export async function kioskDevice(value: string, client?: Conn) {
  const m = kioskOnBranch() && /^([a-f0-9-]{36})\.([a-f0-9]{64})$/.exec(value);
  if (!m) return null;
  const row = (await (client ?? db).query("SELECT data FROM objects WHERE kind='kiosk-device' AND id=$1" + (client ? " FOR SHARE" : ""), [m[1]])).rows[0]?.data as Device | undefined;
  return row && enabled(row) && row.tokenHash === hash(m[2]) ? m[1] : null;
}
export async function devices() {
  const rows = (await db.query("SELECT id,data FROM objects WHERE kind='kiosk-device' ORDER BY data->>'created' DESC NULLS LAST,id LIMIT 100")).rows as { id: string; data: Device }[];
  return rows.map(({ id, data }) => ({ id, label: data.label, enabled: enabled(data), paired: !!data.tokenHash, codeHint: data.codeHint }));
}
export async function setDevice(id: string, action: "activate" | "deactivate" | "repair") {
  insist(kioskOnBranch() && /^[a-f0-9-]{36}$/.test(id), "دستگاه نامعتبر است");
  return tx(async c => {
    const device = (await c.query("SELECT data FROM objects WHERE kind='kiosk-device' AND id=$1 FOR UPDATE", [id])).rows[0]?.data as Device | undefined;
    insist(device, "دستگاه پیدا نشد");
    if (action === "deactivate") {
      await put(c, "kiosk-device", id, {...device, revoked: true});
      return "";
    }
    const {expires, ...rest} = device;
    if (device.tokenHash && action !== "repair" && expires === undefined) {
      await put(c, "kiosk-device", id, {...rest, revoked: false});
      return "";
    }
    const {tokenHash: _previous, ...next} = rest;
    const code = newCode();
    await c.query("DELETE FROM objects WHERE kind='kiosk-pair' AND data->>'id'=$1", [id]);
    await put(c, "kiosk-device", id, {...next, revoked: false, codeHint: hint(code)});
    await put(c, "kiosk-pair", hash(code), {id});
    return code;
  });
}
