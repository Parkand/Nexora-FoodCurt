import { db, type Conn } from "./db";

type Query = Pick<Conn, "query">;

export type RestrictionValue = {
  active: boolean;
  reason: string;
  by: string;
  order?: string;
};

export async function restrictionActive(phone: string, client: Query = db) {
  const result = await client.query(
    "SELECT 1 FROM restrictions WHERE phone=$1 AND active=true",
    [phone],
  );
  return !!result.rowCount;
}

export async function saveRestriction(
  client: Query,
  phone: string,
  value: RestrictionValue,
) {
  await client.query(
    `INSERT INTO restrictions(phone, active, reason, by_name, order_code)
     VALUES($1,$2,$3,$4,$5)
     ON CONFLICT (phone) DO UPDATE SET
       active=EXCLUDED.active,
       reason=EXCLUDED.reason,
       by_name=EXCLUDED.by_name,
       order_code=EXCLUDED.order_code`,
    [
      phone,
      value.active,
      value.reason,
      value.by,
      value.order ?? null,
    ],
  );
}
