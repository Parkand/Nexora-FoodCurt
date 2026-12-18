import { timingSafeEqual } from "node:crypto";
import {parsePaymentSettings, readPaymentSettings, writePaymentSettings, type PaymentSettings} from "./channel-payments";
import { readSettings } from "./settings";
import { db, hash, tx } from "./db";
import { listStalls } from "./stalls";
import type { Conn } from "./db";
import { insist } from "../domain/rules";
import type { Actor, Dish, Stall, Settings, DeliveryPoint } from "../domain/types";
export type Envelope = {
  id: string;
  kind: string;
  entity: string;
  version: number;
  data: unknown;
  seq: string;
};
import { readFoodCourtOrigin } from "./foodcourt-origin";
export const central = () => process.env.NODE_ROLE === "central";
export function authorizePeer(request: Request) {
  const token = process.env.SYNC_TOKEN;
  insist(
    token &&
      token.length >= 32 &&
      timingSafeEqual(
        Buffer.from(hash("Bearer " + token)),
        Buffer.from(hash(request.headers.get("authorization") || "")),
      ),
    "گره مجاز نیست",
  );
}
export async function peer<T>(
  path: string,
  body: unknown,
  base = process.env.LOCAL_NODE_URL,
) {
  insist(
    base?.startsWith("https://") &&
      process.env.SYNC_TOKEN &&
      process.env.SYNC_TOKEN.length >= 32,
    "ارتباط امن شعبه تنظیم نشده",
  );
  try {
    const result = await fetch(new URL(path, base), {
      method: "POST",
      headers: {
        authorization: "Bearer " + process.env.SYNC_TOKEN,
        "content-type": "application/json",
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(6000),
      cache: "no-store",
    });
    if (!result.ok) {
      const detail = await result.json().catch(() => null);
      throw Error(detail?.error || "گره مقصد درخواست را نپذیرفت");
    }
    return (await result.json()) as T;
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    throw Error(
      /[\u0600-\u06ff]/.test(message)
        ? message
        : "شعبه پاسخ نداد؛ پیش از تلاش مجدد وضعیت را بررسی کنید",
    );
  }
}
export async function ingest(client: Conn, events: Envelope[]) {
  insist(
    Array.isArray(events) && events.length <= 100,
    "بسته همگام‌سازی نامعتبر",
  );
  for (const item of events) {
    const old = (
      await client.query(
        "SELECT kind,entity,version,data FROM inbox WHERE id=$1",
        [item.id],
      )
    ).rows[0];
    if (old) {
      insist(
        old.kind === item.kind &&
          old.entity === item.entity &&
          old.version === item.version &&
          (
            await client.query("SELECT $1::jsonb=$2::jsonb AS same", [
              old.data,
              item.data,
            ])
          ).rows[0].same,
        "تعارض بازپخش رویداد",
      );
      continue;
    }
    const prev =
      (
        await client.query(
          "SELECT max(version) AS version FROM inbox WHERE kind=$1 AND entity=$2",
          [item.kind, item.entity],
        )
      ).rows[0].version || 0;
    insist(item.version === prev + 1, "شکاف ترتیب رویداد؛ بررسی شعبه لازم است");
    await client.query("INSERT INTO inbox VALUES($1,$2,$3,$4,$5)", [
      item.id,
      item.kind,
      item.entity,
      item.version,
      item.data,
    ]);
  }
}
export async function acceptBatch(
  events: Envelope[],
  snapshot: {
    dishes: Dish[];
    stalls: Omit<Stall, "notes" | "phone">[];
    settings: Settings;
    origin?: DeliveryPoint | null;
    sitePayments?: PaymentSettings["site"];
  },
) {
  insist(central(), "نقش مرکز لازم است");
  await tx(async (client) => {
    await client.query("SELECT pg_advisory_xact_lock(8246311)");
    await ingest(client, events);
    const {sitePayments, ...catalog} = snapshot;
    await client.query(
      "INSERT INTO sync_snapshots(id, data, updated_at) VALUES('catalog', $1, now()) ON CONFLICT(id) DO UPDATE SET data=EXCLUDED.data, updated_at=now()",
      [JSON.stringify(catalog)],
    );
    if (sitePayments) await writePaymentSettings(client, parsePaymentSettings({site: sitePayments}));
    await client.query(
      "INSERT INTO sync_state(peer,seq) VALUES('branch',$1) ON CONFLICT(peer) DO UPDATE SET seq=GREATEST(sync_state.seq,excluded.seq),at=now()",
      [events.at(-1)?.seq || 0],
    );
  });
  return { ok: true };
}
export async function pushOnce() {
  if (central() || !process.env.CENTRAL_NODE_URL) return;
  await tx(async (client) => {
    if (
      !(await client.query("SELECT pg_try_advisory_xact_lock(7446311) ok"))
        .rows[0].ok
    )
      return;
    const seq =
      (await client.query("SELECT seq FROM sync_state WHERE peer='central'"))
        .rows[0]?.seq || 0;
    const events = (
      await client.query(
        "SELECT seq,id,kind,entity,version,data FROM events WHERE seq>$1 ORDER BY seq LIMIT 50",
        [seq],
      )
    ).rows;
    const dishes = (
      await client.query("SELECT data FROM dishes ORDER BY id")
    ).rows.map((row) => row.data);
    const stalls = (await listStalls(client)).map(
      ({ id, name, members, until, active, archivedAt, slot, logo }) => ({ id, name, members, until, active, archivedAt, slot, logo }),
    );
    const settings = await readSettings(client);
    const origin = await readFoodCourtOrigin(client);
    const {site: sitePayments} = await readPaymentSettings(client);
    await peer(
      "/api/node/inbox",
      { events, snapshot: { dishes, stalls, settings, origin, sitePayments } },
      process.env.CENTRAL_NODE_URL,
    );
    await client.query(
      "INSERT INTO sync_state(peer,seq) VALUES('central',$1) ON CONFLICT(peer) DO UPDATE SET seq=excluded.seq,at=now()",
      [events.at(-1)?.seq || seq],
    );
  });
}
export async function remoteCustomer<T>(
  user: Actor,
  operation: string,
  body: unknown,
) {
  insist(
    user.role === "customer" && user.phone,
    "مرکز فقط درخواست بیرونی مشتری را می‌پذیرد",
  );
  return peer<T>("/api/node/request", { phone: user.phone, operation, body });
}
