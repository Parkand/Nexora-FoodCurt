import { db, tx, put, objects } from "./db";
import type { Actor, Order, Settings } from "../domain/types";
import { insist } from "../domain/rules";
import { isDemo } from "./session";
export type Shift = {
  id: string;
  active: boolean;
  updated: string;
  location?: { lat: number; lng: number; accuracy: number; at: string };
};
export async function courierUpdate(
  user: Actor,
  body: { active?: boolean; lat?: number; lng?: number; accuracy?: number },
) {
  insist(user.role === "courier", "مجوز پیک لازم است");
  return tx(async (client) => {
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [
      "shift:" + user.id,
    ]);
    const now = new Date().toISOString();
    const shift = ((
      await client.query(
        "SELECT data FROM objects WHERE kind='shift' AND id=$1",
        [user.id],
      )
    ).rows[0]?.data as Shift) || { id: user.id, active: false, updated: now };
    if (typeof body.active === "boolean") {
      shift.active = body.active;
      if (!shift.active) delete shift.location;
    } else {
      insist(
        shift.active &&
          Number.isFinite(body.lat) &&
          Math.abs(body.lat!) <= 90 &&
          Number.isFinite(body.lng) &&
          Math.abs(body.lng!) <= 180 &&
          Number.isFinite(body.accuracy) &&
          body.accuracy! >= 0,
        "موقعیت یا شیفت معتبر نیست",
      );
      shift.location = {
        lat: body.lat!,
        lng: body.lng!,
        accuracy: body.accuracy!,
        at: now,
      };
    }
    shift.updated = now;
    await put(client, "shift", user.id, shift);
    return shift;
  });
}
export type Stop = {
  id: string;
  code: string;
  zone: string;
  readyAt: number;
  promise: number;
};
export function compareRoutes(
  stops: Stop[],
  minutes: (from: string, to: string) => number,
  now: number,
  wait: number,
  fresh: boolean,
  capacity: number,
) {
  const options: {
    ids: string[];
    eta: number[];
    late: number;
    wait: number;
    foodAge: number;
  }[] = [];
  function walk(chosen: Stop[], remaining: Stop[], delay: number) {
    if (chosen.length) {
      let time = now + delay * 60000,
        from = "counter";
      const eta = chosen.map((stop) => {
        time += minutes(from, stop.zone) * 60000;
        from = stop.zone;
        const arrival = time;
        time += 3 * 60000;
        return arrival;
      });
      options.push({
        ids: chosen.map((item) => item.id),
        eta,
        late: Math.max(
          0,
          ...eta.map((at, index) => at - chosen[index].promise),
        ),
        wait: delay,
        foodAge: Math.max(
          ...eta.map((at, index) => at - chosen[index].readyAt),
        ),
      });
    }
    if (chosen.length >= Math.min(capacity, 3)) return;
    for (const next of remaining)
      walk(
        [...chosen, next],
        remaining.filter((stop) => stop.id !== next.id),
        delay,
      );
  }
  const subset = stops.slice(0, 5);
  walk([], subset, 0);
  if (fresh && wait > 0) walk([], subset, wait);
  return options.sort(
    (left, right) =>
      left.late - right.late ||
      right.ids.length - left.ids.length ||
      left.foodAge - right.foodAge ||
      left.wait - right.wait,
  );
}
export async function suggestions(user: Actor) {
  insist(["operations", "manager"].includes(user.role), "مجوز کانتر لازم است");
  const shifts = await objects<Shift>("shift");
  const ready = (
    await db.query(
      "SELECT data FROM orders WHERE data->>'dispatch'='queued' AND data->>'mode'='delivery' AND data->>'hold'='' ORDER BY data->>'created' LIMIT 5",
    )
  ).rows.map((row) => row.data as Order);
  const now = Date.now(),
    settings = (await objects<Settings>("settings"))[0];
  const stops = ready.map((order) => ({
    id: order.id,
    code: order.code,
    zone: order.zone,
    readyAt: Math.max(
      ...order.tickets.map((ticket) => Date.parse(ticket.readyAt!)),
    ),
    promise:
      Date.parse(order.due || order.created) + (isDemo() ? 35 : 0) * 60000,
  }));
  const estimates = await objects<{
    from: string;
    to: string;
    minutes: number;
  }>("travel");
  const metric = (from: string, to: string) =>
    estimates.find((row) => row.from === from && row.to === to)?.minutes ??
    (isDemo() ? (from === to ? 4 : 12) : NaN);
  const supported = stops.every(
    (stop) =>
      Number.isFinite(metric("counter", stop.zone)) &&
      stops.every((next) => Number.isFinite(metric(stop.zone, next.zone))),
  );
  return {
    shifts: shifts.map(({ location, ...shift }) => ({
      ...shift,
      at: location?.at,
      fresh: !!location && now - Date.parse(location.at) < 120000,
    })),
    stops,
    routes: supported
      ? compareRoutes(
          stops,
          metric,
          now,
          0,
          false,
          settings?.capacity || 1,
        ).slice(0, 5)
      : [],
    simulated: isDemo(),
  };
}
