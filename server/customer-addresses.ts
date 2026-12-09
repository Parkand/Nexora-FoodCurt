import {randomUUID} from "node:crypto";
import {isDeliveryPoint, type DeliveryPoint} from "../domain/types";
import {insist} from "../domain/rules";
import {db, put, tx, type Conn} from "./db";

export type SavedAddress = {id: string; label: string; address: string; point: DeliveryPoint};
const kind = "customer-addresses";
async function addresses(id: string, c: Pick<Conn, "query"> = db): Promise<SavedAddress[]> {
  const row = (await c.query("SELECT data FROM objects WHERE kind=$1 AND id=$2", [kind,id])).rows[0];
  return row?.data ?? [];
}
export async function customerAddresses(id: string, input: {op?: unknown; label?: unknown; address?: unknown; point?: unknown} | null) {
  if (input?.op === "list") return addresses(id);
  insist(input?.op === "save", "عملیات نشانی نامعتبر است");
  const label = typeof input?.label === "string" ? input.label.trim() : "";
  const address = typeof input?.address === "string" ? input.address.trim() : "";
  const point = input?.point;
  insist(label.length > 0 && label.length <= 40 && address.length >= 6 && address.length <= 500 && isDeliveryPoint(point), "عنوان، نشانی یا موقعیت معتبر نیست");
  return tx(async c => {
    await c.query("SELECT pg_advisory_xact_lock(hashtextextended($1, 0))", [`${kind}:${id}`]);
    const rows = await addresses(id,c);
    if (rows.some(row => row.address === address && row.point.lat === point.lat && row.point.lng === point.lng)) return rows;
    insist(rows.length < 20, "حداکثر ۲۰ نشانی قابل ذخیره است");
    const next = [...rows, {id: randomUUID(), label, address, point: {lat: point.lat, lng: point.lng}}];
    await put(c, kind, id, next);
    return next;
  });
}
