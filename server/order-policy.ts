import { defaultOrderExpiryMinutes, validOrderExpiryMinutes } from "../domain/order-policy";
import { insist } from "../domain/rules";
import { db, tx, type Conn } from "./db";

export async function readOrderExpiry(client: Pick<Conn, "query"> = db) {
  const result = await client.query("SELECT expiry_minutes FROM order_policies WHERE id='main'");
  const value: unknown = result.rows[0]?.expiry_minutes;
  return validOrderExpiryMinutes(value) ? value : defaultOrderExpiryMinutes;
}

export async function saveOrderExpiry(value: unknown) {
  insist(validOrderExpiryMinutes(value), "مهلت سفارش باید یک عدد صحیح در بازهٔ مجاز باشد.");
  await tx((client) =>
    client.query(
      "INSERT INTO order_policies(id, expiry_minutes) VALUES('main', $1) ON CONFLICT (id) DO UPDATE SET expiry_minutes=EXCLUDED.expiry_minutes",
      [value],
    ),
  );
}
