import { randomBytes, randomUUID } from "node:crypto";
import { insist } from "../domain/rules";
import { db, hash, tx, type Conn } from "./db";

type DeviceRow = {
  id: string;
  label: string;
  created_at: Date | null;
  expires_at: Date | null;
  token_hash: string | null;
  revoked: boolean;
  code_hint: string | null;
};
const columns = "id, label, created_at, expires_at, token_hash, revoked, code_hint";
const hint = (code: string) => `${code.slice(0, 4)}********${code.slice(-5)}`;
export const kioskCookie = "nx_kiosk";
export const kioskOnBranch = () => process.env.NODE_ROLE !== "central";
// Legacy records require explicit opt-in before becoming non-expiring.
const enabled = (device: Pick<DeviceRow, "revoked" | "expires_at">) =>
  !device.revoked && device.expires_at === null;
const newCode = () => randomBytes(18).toString("hex");

export async function issueDevice(label: string) {
  insist(kioskOnBranch() && label.trim().length > 0 && label.trim().length <= 60, "نام دستگاه معتبر نیست");
  const code = newCode();
  await tx(async c => {
    const id = randomUUID();
    await c.query(
      "INSERT INTO kiosk_devices(id, label, created_at, code_hint) VALUES($1,$2,$3,$4)",
      [id, label.trim(), new Date().toISOString(), hint(code)],
    );
    await c.query(
      "INSERT INTO kiosk_pairs(code_hash, device_id) VALUES($1,$2)",
      [hash(code), id],
    );
  });
  return code;
}
export async function pairDevice(code: string) {
  insist(kioskOnBranch() && /^[a-f0-9]{36}$/.test(code), "کد فعال‌سازی نامعتبر است");
  return tx(async c => {
    const key = hash(code);
    const pair = (
      await c.query<{ device_id: string }>(
        "SELECT device_id FROM kiosk_pairs WHERE code_hash=$1",
        [key],
      )
    ).rows[0];
    insist(pair, "کد فعال‌سازی نامعتبر یا مصرف شده است");
    const device = (
      await c.query<DeviceRow>(
        `SELECT ${columns} FROM kiosk_devices WHERE id=$1 FOR UPDATE`,
        [pair.device_id],
      )
    ).rows[0];
    insist(device && enabled(device) && !device.token_hash, "استند غیرفعال است یا قبلاً متصل شده است");
    const used = await c.query(
      "DELETE FROM kiosk_pairs WHERE code_hash=$1 AND device_id=$2",
      [key, pair.device_id],
    );
    insist(used.rowCount === 1, "کد فعال‌سازی نامعتبر یا مصرف شده است");
    const secret = randomBytes(32).toString("hex");
    await c.query(
      "UPDATE kiosk_devices SET token_hash=$2 WHERE id=$1",
      [pair.device_id, hash(secret)],
    );
    return `${pair.device_id}.${secret}`;
  });
}
export async function kioskDevice(value: string, client?: Conn) {
  const m = kioskOnBranch() && /^([a-f0-9-]{36})\.([a-f0-9]{64})$/.exec(value);
  if (!m) return null;
  const row = (
    await (client ?? db).query<DeviceRow>(
      `SELECT ${columns} FROM kiosk_devices WHERE id=$1` + (client ? " FOR SHARE" : ""),
      [m[1]],
    )
  ).rows[0];
  return row && enabled(row) && row.token_hash === hash(m[2]) ? m[1] : null;
}
export async function devices() {
  const rows = (
    await db.query<DeviceRow>(
      `SELECT ${columns} FROM kiosk_devices ORDER BY created_at DESC NULLS LAST, id LIMIT 100`,
    )
  ).rows;
  return rows.map(row => ({
    id: row.id,
    label: row.label,
    enabled: enabled(row),
    paired: !!row.token_hash,
    codeHint: row.code_hint ?? undefined,
  }));
}
export async function setDevice(id: string, action: "activate" | "deactivate" | "repair") {
  insist(kioskOnBranch() && /^[a-f0-9-]{36}$/.test(id), "دستگاه نامعتبر است");
  return tx(async c => {
    const device = (
      await c.query<DeviceRow>(
        `SELECT ${columns} FROM kiosk_devices WHERE id=$1 FOR UPDATE`,
        [id],
      )
    ).rows[0];
    insist(device, "دستگاه پیدا نشد");
    if (action === "deactivate") {
      await c.query("UPDATE kiosk_devices SET revoked=true WHERE id=$1", [id]);
      return "";
    }
    if (device.token_hash && action !== "repair" && device.expires_at === null) {
      await c.query("UPDATE kiosk_devices SET revoked=false WHERE id=$1", [id]);
      return "";
    }
    const code = newCode();
    await c.query("DELETE FROM kiosk_pairs WHERE device_id=$1", [id]);
    await c.query(
      "UPDATE kiosk_devices SET token_hash=NULL, expires_at=NULL, revoked=false, code_hint=$2 WHERE id=$1",
      [id, hint(code)],
    );
    await c.query(
      "INSERT INTO kiosk_pairs(code_hash, device_id) VALUES($1,$2)",
      [hash(code), id],
    );
    return code;
  });
}
