import { db } from "./db";
import { listStalls } from "./stalls";
import { readSettings } from "./settings";
import { readFoodCourtOrigin } from "./foodcourt-origin";
import type { Stall, Dish, Settings, DeliveryPoint } from "../domain/types";
export const settingsDefault: Settings = {
  zones: [],
  seconds: 30,
  tries: 3,
  sms: 2,
  threshold: 3,
  capacity: 3,
};
type MenuSnapshot = {
  dishes: Dish[];
  stalls: Pick<Stall, "id" | "name" | "until" | "members" | "active" | "archivedAt" | "slot" | "logo">[];
  settings: Settings;
  origin?: DeliveryPoint | null;
};
export async function catalog(): Promise<MenuSnapshot> {
  if (process.env.NODE_ROLE === "central") {
    const snapshot = (await db.query<{ data: MenuSnapshot }>("SELECT data FROM sync_snapshots WHERE id='catalog'")).rows[0]?.data;
    return snapshot || { dishes: [], stalls: [], settings: settingsDefault };
  }
  const [dishes, stalls, settings, origin] = await Promise.all([
    db.query("SELECT data FROM dishes ORDER BY id"),
    listStalls(),
    readSettings(),
    readFoodCourtOrigin(),
  ]);
  return {
    dishes: dishes.rows.map((r) => r.data as Dish),
    stalls: stalls.map(({ id, name, until, members, active, archivedAt, slot, logo }) => ({
      active, archivedAt, slot, logo,
      id,
      name,
      until,
      members,
    })),
    origin,
    settings: (await settings) || settingsDefault,
  };
}
