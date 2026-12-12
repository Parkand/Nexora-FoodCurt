import { defaultOrderExpiryMinutes, validOrderExpiryMinutes } from "../domain/order-policy";
import { insist } from "../domain/rules";
import { db, put, tx, type Conn } from "./db";

export async function readOrderExpiry(client: Pick<Conn, "query"> = db) {
  const result = await client.query("SELECT data FROM objects WHERE kind='order-policy' AND id='main'");
  const value: unknown = result.rows[0]?.data?.expiryMinutes;
  return validOrderExpiryMinutes(value) ? value : defaultOrderExpiryMinutes;
}

export async function saveOrderExpiry(value: unknown) {
  insist(validOrderExpiryMinutes(value), "مهلت سفارش باید یک عدد صحیح در بازهٔ مجاز باشد.");
  await tx((client) => put(client, "order-policy", "main", { expiryMinutes: value }));
}
