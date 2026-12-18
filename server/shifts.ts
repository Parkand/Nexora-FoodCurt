import { db, type Conn } from "./db";

type Query = Pick<Conn, "query">;
type Lock = "update" | "share";

export type Shift = {
  id: string;
  active: boolean;
  updated: string;
  location?: { lat: number; lng: number; accuracy: number; at: string };
};

type ShiftRow = {
  id: string;
  active: boolean;
  updated_at: Date;
  lat: number | null;
  lng: number | null;
  accuracy: number | null;
  location_at: Date | null;
};

const columns = "id, active, updated_at, lat, lng, accuracy, location_at";

function shiftFrom(row: ShiftRow): Shift {
  const shift: Shift = {
    id: row.id,
    active: row.active,
    updated: new Date(row.updated_at).toISOString(),
  };
  if (row.location_at !== null) {
    shift.location = {
      lat: Number(row.lat),
      lng: Number(row.lng),
      accuracy: Number(row.accuracy),
      at: new Date(row.location_at).toISOString(),
    };
  }
  return shift;
}

export async function listShifts(client: Query = db, lock?: Lock) {
  const rows = (
    await client.query<ShiftRow>(
      `SELECT ${columns} FROM courier_shifts ORDER BY id${lock ? ` FOR ${lock.toUpperCase()}` : ""}`,
    )
  ).rows;
  return rows.map(shiftFrom);
}

export async function loadShift(client: Query, id: string, lock?: Lock) {
  const row = (
    await client.query<ShiftRow>(
      `SELECT ${columns} FROM courier_shifts WHERE id=$1${lock ? ` FOR ${lock.toUpperCase()}` : ""}`,
      [id],
    )
  ).rows[0];
  return row ? shiftFrom(row) : undefined;
}

export async function saveShift(client: Query, shift: Shift) {
  await client.query(
    `INSERT INTO courier_shifts(id, active, updated_at, lat, lng, accuracy, location_at)
     VALUES($1,$2,$3,$4,$5,$6,$7)
     ON CONFLICT (id) DO UPDATE SET
       active=EXCLUDED.active,
       updated_at=EXCLUDED.updated_at,
       lat=EXCLUDED.lat,
       lng=EXCLUDED.lng,
       accuracy=EXCLUDED.accuracy,
       location_at=EXCLUDED.location_at`,
    [
      shift.id,
      shift.active,
      new Date(shift.updated).toISOString(),
      shift.location?.lat ?? null,
      shift.location?.lng ?? null,
      shift.location?.accuracy ?? null,
      shift.location ? new Date(shift.location.at).toISOString() : null,
    ],
  );
}
