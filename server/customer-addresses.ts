import {randomUUID} from "node:crypto";
import {isDeliveryPoint, type DeliveryPoint} from "../domain/types";
import {insist} from "../domain/rules";
import {db, tx, type Conn} from "./db";

export type SavedAddress = {id: string; label: string; address: string; point: DeliveryPoint};
type AddressRow = {id: string; label: string; address: string; lat: number; lng: number};
async function addresses(id: string, c: Pick<Conn, "query"> = db): Promise<SavedAddress[]> {
  const {rows} = await c.query<AddressRow>(
    "SELECT id, label, address, lat, lng FROM customer_addresses WHERE account_id=$1 ORDER BY position, id",
    [id],
  );
  return rows.map(row => ({
    id: row.id,
    label: row.label,
    address: row.address,
    point: {lat: Number(row.lat), lng: Number(row.lng)},
  }));
}
export async function customerAddresses(id: string, input: {op?: unknown; label?: unknown; address?: unknown; point?: unknown} | null) {
  if (input?.op === "list") return addresses(id);
  insist(input?.op === "save", "عملیات نشانی نامعتبر است");
  const label = typeof input?.label === "string" ? input.label.trim() : "";
  const address = typeof input?.address === "string" ? input.address.trim() : "";
  const point = input?.point;
  insist(label.length > 0 && label.length <= 40 && address.length >= 6 && address.length <= 500 && isDeliveryPoint(point), "عنوان، نشانی یا موقعیت معتبر نیست");
  return tx(async c => {
    await c.query("SELECT pg_advisory_xact_lock(hashtextextended($1, 0))", [`customer-addresses:${id}`]);
    const rows = await addresses(id,c);
    if (rows.some(row => row.address === address && row.point.lat === point.lat && row.point.lng === point.lng)) return rows;
    insist(rows.length < 20, "حداکثر ۲۰ نشانی قابل ذخیره است");
    const next = {id: randomUUID(), label, address, point: {lat: point.lat, lng: point.lng}};
    await c.query(
      "INSERT INTO customer_addresses(account_id, id, position, label, address, lat, lng) VALUES($1,$2,$3,$4,$5,$6,$7)",
      [id, next.id, rows.length, next.label, next.address, next.point.lat, next.point.lng],
    );
    return [...rows, next];
  });
}
