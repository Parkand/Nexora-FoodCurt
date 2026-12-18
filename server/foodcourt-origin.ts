import type {DeliveryPoint} from "../domain/types";
import {db, type Conn} from "./db";

/** Read the authoritative saved origin from the branch database. */
export async function readFoodCourtOrigin(client: Pick<Conn, "query"> = db): Promise<DeliveryPoint | null> {
  const row = (await client.query("SELECT lat, lng FROM foodcourt_origins WHERE id='main'")).rows[0];
  return row ? {lat: Number(row.lat), lng: Number(row.lng)} : null;
}

export async function saveFoodCourtOrigin(client: Pick<Conn, "query">, point: DeliveryPoint) {
  await client.query(
    "INSERT INTO foodcourt_origins(id, lat, lng) VALUES('main', $1, $2) ON CONFLICT (id) DO UPDATE SET lat=EXCLUDED.lat, lng=EXCLUDED.lng",
    [point.lat, point.lng],
  );
}
