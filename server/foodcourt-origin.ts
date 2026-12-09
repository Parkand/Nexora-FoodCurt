import type {DeliveryPoint} from "../domain/types";
import {db, objects, type Conn} from "./db";

/** Read the authoritative saved origin from the branch database. */
export async function readFoodCourtOrigin(client: Pick<Conn, "query"> = db): Promise<DeliveryPoint | null> {
  const [origin] = await objects<DeliveryPoint>("foodcourt-origin", client);
  return origin ?? null;
}
