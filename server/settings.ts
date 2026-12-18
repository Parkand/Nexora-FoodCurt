import { db, tx, type Conn } from "./db";
import type { Settings } from "../domain/types";

type Query = Pick<Conn, "query">;

export async function readSettings(client: Query = db): Promise<Settings | undefined> {
  const found = await client.query(
    "SELECT seconds, tries, sms, threshold, capacity FROM app_settings WHERE id='main'",
  );
  const row = found.rows[0];
  if (!row) return undefined;
  const zones = await client.query(
    "SELECT name, fee FROM app_settings_zones WHERE settings_id='main' ORDER BY position",
  );
  return {
    seconds: row.seconds,
    tries: row.tries,
    sms: row.sms,
    threshold: row.threshold,
    capacity: row.capacity,
    zones: zones.rows.map((zone) => ({
      name: zone.name as string,
      fee: Number(zone.fee),
    })),
  };
}

export async function writeSettings(client: Query, value: Settings) {
  await client.query(
    `INSERT INTO app_settings(id, seconds, tries, sms, threshold, capacity)
     VALUES('main', $1, $2, $3, $4, $5)
     ON CONFLICT (id) DO UPDATE SET
       seconds=EXCLUDED.seconds,
       tries=EXCLUDED.tries,
       sms=EXCLUDED.sms,
       threshold=EXCLUDED.threshold,
       capacity=EXCLUDED.capacity`,
    [value.seconds, value.tries, value.sms, value.threshold, value.capacity],
  );
  await client.query("DELETE FROM app_settings_zones WHERE settings_id='main'");
  let position = 0;
  for (const zone of value.zones) {
    await client.query(
      "INSERT INTO app_settings_zones(settings_id, position, name, fee) VALUES('main', $1, $2, $3)",
      [position++, zone.name, zone.fee],
    );
  }
}

export async function saveSettings(value: Settings) {
  await tx((client) => writeSettings(client, value));
}
