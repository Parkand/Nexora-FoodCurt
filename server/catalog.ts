import { db, objects } from "./db";
import type { Stall, Dish, Settings } from "../domain/types";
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
};
export async function catalog(): Promise<MenuSnapshot> {
  if (process.env.NODE_ROLE === "central") {
    const snapshot = (await objects<MenuSnapshot>("snapshot"))[0];
    return snapshot || { dishes: [], stalls: [], settings: settingsDefault };
  }
  const [dishes, stalls, settings] = await Promise.all([
    db.query("SELECT data FROM dishes ORDER BY id"),
    objects<Stall>("stall"),
    objects<Settings>("settings"),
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
    settings: settings[0] || settingsDefault,
  };
}
