import { db, type Conn } from "./db";
import type { Stall } from "../domain/types";

type Query = Pick<Conn, "query">;
type Lock = "update" | "share";

type StallRow = {
  id: string;
  slot: number | null;
  name: string;
  phone: string;
  active: boolean;
  archived_at: Date | null;
  started_on: string | null;
  ended_on: string | null;
  category: string;
  operator: string;
  contact_name: string;
  logo: string | null;
  profile_version: number;
  until: Date | null;
};

type MemberRow = {
  stall_id: string;
  start_at: Date;
  end_at: Date | null;
  call: boolean;
  delivery: boolean;
};

type NoteRow = {
  stall_id: string;
  at: Date;
  by_name: string;
  reason: string;
  score: number | null;
  loss: string | null;
};

const columns = `id, slot, name, phone, active, archived_at,
  to_char(started_on, 'YYYY-MM-DD') AS started_on,
  to_char(ended_on, 'YYYY-MM-DD') AS ended_on,
  category, operator, contact_name, logo, profile_version, until`;

const iso = (value: Date | string | null) =>
  value === null ? null : new Date(value).toISOString();

function hydrate(rows: StallRow[], members: MemberRow[], notes: NoteRow[]): Stall[] {
  const byStallMembers = new Map<string, Stall["members"]>();
  for (const member of members) {
    let list = byStallMembers.get(member.stall_id);
    if (!list) byStallMembers.set(member.stall_id, (list = []));
    list.push({
      start: iso(member.start_at)!,
      end: iso(member.end_at),
      call: member.call,
      delivery: member.delivery,
    });
  }
  const byStallNotes = new Map<string, Stall["notes"]>();
  for (const note of notes) {
    let list = byStallNotes.get(note.stall_id);
    if (!list) byStallNotes.set(note.stall_id, (list = []));
    const entry: Stall["notes"][number] = {
      at: iso(note.at)!,
      by: note.by_name,
      reason: note.reason,
    };
    if (note.score !== null) entry.score = note.score;
    if (note.loss !== null) entry.loss = Number(note.loss);
    list.push(entry);
  }
  return rows.map((row) => {
    const stall: Stall = {
      id: row.id,
      name: row.name,
      phone: row.phone,
      active: row.active,
      category: row.category,
      operator: row.operator,
      contactName: row.contact_name,
      members: byStallMembers.get(row.id) ?? [],
      notes: byStallNotes.get(row.id) ?? [],
    };
    if (row.slot !== null) stall.slot = row.slot;
    if (row.logo !== null) stall.logo = row.logo;
    if (row.archived_at !== null) stall.archivedAt = iso(row.archived_at)!;
    if (row.started_on !== null) stall.startedOn = row.started_on;
    if (row.ended_on !== null) stall.endedOn = row.ended_on;
    if (row.profile_version > 0) stall.profileVersion = row.profile_version;
    if (row.until !== null) stall.until = iso(row.until)!;
    return stall;
  });
}

export async function listStalls(client: Query = db, lock?: Lock): Promise<Stall[]> {
  const rows = (
    await client.query<StallRow>(
      `SELECT ${columns} FROM stalls ORDER BY id${lock ? ` FOR ${lock.toUpperCase()}` : ""}`,
    )
  ).rows;
  if (!rows.length) return [];
  const members = (
    await client.query<MemberRow>(
      "SELECT stall_id, start_at, end_at, call, delivery FROM stall_members ORDER BY stall_id, position",
    )
  ).rows;
  const notes = (
    await client.query<NoteRow>(
      "SELECT stall_id, at, by_name, reason, score, loss FROM stall_notes ORDER BY stall_id, position",
    )
  ).rows;
  return hydrate(rows, members, notes);
}

export async function loadStall(client: Query, id: string, lock?: Lock): Promise<Stall | undefined> {
  const row = (
    await client.query<StallRow>(
      `SELECT ${columns} FROM stalls WHERE id=$1${lock ? ` FOR ${lock.toUpperCase()}` : ""}`,
      [id],
    )
  ).rows[0];
  if (!row) return undefined;
  const members = (
    await client.query<MemberRow>(
      "SELECT stall_id, start_at, end_at, call, delivery FROM stall_members WHERE stall_id=$1 ORDER BY position",
      [id],
    )
  ).rows;
  const notes = (
    await client.query<NoteRow>(
      "SELECT stall_id, at, by_name, reason, score, loss FROM stall_notes WHERE stall_id=$1 ORDER BY position",
      [id],
    )
  ).rows;
  return hydrate([row], members, notes)[0];
}

const stamp = (value: string | null | undefined) =>
  value ? new Date(value).toISOString() : null;

export async function saveStall(client: Query, stall: Stall) {
  await client.query(
    `INSERT INTO stalls(id, slot, name, phone, active, archived_at, started_on, ended_on,
       category, operator, contact_name, logo, profile_version, until)
     VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
     ON CONFLICT (id) DO UPDATE SET
       slot=EXCLUDED.slot,
       name=EXCLUDED.name,
       phone=EXCLUDED.phone,
       active=EXCLUDED.active,
       archived_at=EXCLUDED.archived_at,
       started_on=EXCLUDED.started_on,
       ended_on=EXCLUDED.ended_on,
       category=EXCLUDED.category,
       operator=EXCLUDED.operator,
       contact_name=EXCLUDED.contact_name,
       logo=EXCLUDED.logo,
       profile_version=EXCLUDED.profile_version,
       until=EXCLUDED.until`,
    [
      stall.id,
      stall.slot ?? null,
      stall.name,
      stall.phone ?? "",
      stall.active ?? true,
      stamp(stall.archivedAt),
      stall.startedOn ?? null,
      stall.endedOn ?? null,
      stall.category ?? "",
      stall.operator ?? "",
      stall.contactName ?? "",
      stall.logo ?? null,
      stall.profileVersion ?? 0,
      stamp(stall.until),
    ],
  );
  await client.query("DELETE FROM stall_members WHERE stall_id=$1", [stall.id]);
  let position = 0;
  for (const member of stall.members) {
    await client.query(
      "INSERT INTO stall_members(stall_id, position, start_at, end_at, call, delivery) VALUES($1,$2,$3,$4,$5,$6)",
      [
        stall.id,
        position++,
        new Date(member.start).toISOString(),
        stamp(member.end),
        !!member.call,
        !!member.delivery,
      ],
    );
  }
  await client.query("DELETE FROM stall_notes WHERE stall_id=$1", [stall.id]);
  position = 0;
  for (const note of stall.notes) {
    await client.query(
      "INSERT INTO stall_notes(stall_id, position, at, by_name, reason, score, loss) VALUES($1,$2,$3,$4,$5,$6,$7)",
      [
        stall.id,
        position++,
        new Date(note.at).toISOString(),
        note.by ?? "",
        note.reason ?? "",
        note.score ?? null,
        note.loss ?? null,
      ],
    );
  }
}
