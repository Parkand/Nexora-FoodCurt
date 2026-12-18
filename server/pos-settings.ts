import { db, type Conn } from "./db";
import type { PosSettings, PosSlot } from "../domain/stall-pos";

type Query = Pick<Conn, "query">;

type SettingsRow = {
  stall_id: string;
  paper: number;
  vat_rate: number;
  require_dine_in_mobile: boolean;
  require_pickup_mobile: boolean;
  lookup_delay_seconds: number;
  all_slots: PosSlot[] | null;
  all_order: string[] | null;
};

type TabRow = {
  id: string;
  name: string;
  hidden: boolean;
  dishes: string[];
  slots: PosSlot[] | null;
};

export async function readPosSettings(stallId: string, client: Query = db) {
  const row = (
    await client.query<SettingsRow>(
      `SELECT stall_id, paper, vat_rate, require_dine_in_mobile,
         require_pickup_mobile, lookup_delay_seconds, all_slots, all_order
       FROM stall_pos_settings WHERE stall_id=$1`,
      [stallId],
    )
  ).rows[0];
  if (!row) return undefined;
  const tabs = (
    await client.query<TabRow>(
      "SELECT id, name, hidden, dishes, slots FROM stall_pos_setting_tabs WHERE stall_id=$1 ORDER BY position",
      [stallId],
    )
  ).rows.map((tab) => ({
    id: tab.id,
    name: tab.name,
    dishes: tab.dishes,
    ...(tab.slots !== null ? { slots: tab.slots } : {}),
    hidden: tab.hidden,
  }));
  return {
    paper: row.paper as PosSettings["paper"],
    tabs,
    requireDineInMobile: row.require_dine_in_mobile,
    requirePickupMobile: row.require_pickup_mobile,
    lookupDelaySeconds: row.lookup_delay_seconds,
    vatRate: row.vat_rate,
    ...(row.all_order !== null ? { allOrder: row.all_order } : {}),
    ...(row.all_slots !== null ? { allSlots: row.all_slots } : {}),
  } satisfies PosSettings;
}

export async function writePosSettings(
  client: Query,
  stallId: string,
  value: PosSettings,
) {
  await client.query(
    `INSERT INTO stall_pos_settings(
       stall_id, paper, vat_rate, require_dine_in_mobile, require_pickup_mobile,
       lookup_delay_seconds, all_slots, all_order
     ) VALUES($1,$2,$3,$4,$5,$6,$7,$8)
     ON CONFLICT (stall_id) DO UPDATE SET
       paper=EXCLUDED.paper,
       vat_rate=EXCLUDED.vat_rate,
       require_dine_in_mobile=EXCLUDED.require_dine_in_mobile,
       require_pickup_mobile=EXCLUDED.require_pickup_mobile,
       lookup_delay_seconds=EXCLUDED.lookup_delay_seconds,
       all_slots=EXCLUDED.all_slots,
       all_order=EXCLUDED.all_order`,
    [
      stallId,
      value.paper,
      value.vatRate ?? 0,
      value.requireDineInMobile === true,
      value.requirePickupMobile === true,
      value.lookupDelaySeconds ?? 3,
      value.allSlots ?? null,
      value.allOrder ?? null,
    ],
  );
  await client.query(
    "DELETE FROM stall_pos_setting_tabs WHERE stall_id=$1",
    [stallId],
  );
  for (const [position, tab] of value.tabs.entries()) {
    await client.query(
      `INSERT INTO stall_pos_setting_tabs(stall_id, position, id, name, hidden, dishes, slots)
       VALUES($1,$2,$3,$4,$5,$6,$7)`,
      [
        stallId,
        position,
        tab.id,
        tab.name,
        tab.hidden === true,
        tab.dishes,
        tab.slots ?? null,
      ],
    );
  }
}

export async function readCrossPayment(stallId: string, client: Query = db) {
  const row = (
    await client.query<{ enabled: boolean }>(
      "SELECT enabled FROM stall_pos_cross_payments WHERE stall_id=$1",
      [stallId],
    )
  ).rows[0];
  return row?.enabled === true;
}

export async function writeCrossPayment(
  client: Query,
  stallId: string,
  enabled: boolean,
) {
  await client.query(
    `INSERT INTO stall_pos_cross_payments(stall_id, enabled)
     VALUES($1,$2)
     ON CONFLICT (stall_id) DO UPDATE SET enabled=EXCLUDED.enabled`,
    [stallId, enabled],
  );
}
