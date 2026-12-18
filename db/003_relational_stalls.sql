-- Phase 2: move stall registry documents from objects(kind='stall') into relational tables.
-- Members and notes become child rows; optional fields become nullable columns.

CREATE TABLE IF NOT EXISTS stalls (
  id text PRIMARY KEY,
  slot integer CHECK (slot >= 1),
  name text NOT NULL DEFAULT '',
  phone text NOT NULL DEFAULT '',
  active boolean NOT NULL DEFAULT true,
  archived_at timestamptz,
  started_on date,
  ended_on date,
  category text NOT NULL DEFAULT '',
  operator text NOT NULL DEFAULT '',
  contact_name text NOT NULL DEFAULT '',
  logo text,
  profile_version integer NOT NULL DEFAULT 0 CHECK (profile_version >= 0),
  until timestamptz
);

CREATE UNIQUE INDEX IF NOT EXISTS stalls_current_slot
  ON stalls (slot)
  WHERE archived_at IS NULL AND slot IS NOT NULL;

CREATE TABLE IF NOT EXISTS stall_members (
  stall_id text NOT NULL REFERENCES stalls(id) ON DELETE CASCADE,
  position integer NOT NULL CHECK (position >= 0),
  start_at timestamptz NOT NULL,
  end_at timestamptz,
  call boolean NOT NULL DEFAULT false,
  delivery boolean NOT NULL DEFAULT false,
  PRIMARY KEY (stall_id, position)
);

CREATE TABLE IF NOT EXISTS stall_notes (
  stall_id text NOT NULL REFERENCES stalls(id) ON DELETE CASCADE,
  position integer NOT NULL CHECK (position >= 0),
  at timestamptz NOT NULL,
  by_name text NOT NULL,
  reason text NOT NULL,
  score integer CHECK (score BETWEEN 1 AND 5),
  loss bigint CHECK (loss >= 0),
  PRIMARY KEY (stall_id, position)
);

-- Copy existing stall documents. The source rows in objects are kept untouched.
-- Date-only strings are treated as UTC midnight, matching JavaScript Date parsing.

INSERT INTO stalls(id, slot, name, phone, active, archived_at, started_on, ended_on, category, operator, contact_name, logo, profile_version, until)
SELECT
  id,
  CASE WHEN coalesce(data->>'slot', '') ~ '^[0-9]{1,8}$' THEN (data->>'slot')::integer END,
  coalesce(data->>'name', ''),
  coalesce(data->>'phone', ''),
  coalesce((data->>'active')::boolean, true),
  CASE
    WHEN coalesce(data->>'archivedAt', '') = '' THEN NULL
    WHEN data->>'archivedAt' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' THEN (data->>'archivedAt' || 'T00:00:00Z')::timestamptz
    ELSE (data->>'archivedAt')::timestamptz
  END,
  CASE WHEN coalesce(data->>'startedOn', '') <> '' THEN (data->>'startedOn')::date END,
  CASE WHEN coalesce(data->>'endedOn', '') <> '' THEN (data->>'endedOn')::date END,
  coalesce(data->>'category', ''),
  coalesce(data->>'operator', ''),
  coalesce(data->>'contactName', ''),
  data->>'logo',
  coalesce((data->>'profileVersion')::integer, 0),
  CASE
    WHEN coalesce(data->>'until', '') = '' THEN NULL
    WHEN data->>'until' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' THEN (data->>'until' || 'T00:00:00Z')::timestamptz
    ELSE (data->>'until')::timestamptz
  END
FROM objects
WHERE kind = 'stall'
ON CONFLICT (id) DO NOTHING;

INSERT INTO stall_members(stall_id, position, start_at, end_at, call, delivery)
SELECT
  o.id,
  (m.ordinality - 1)::integer,
  CASE
    WHEN m.value->>'start' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' THEN (m.value->>'start' || 'T00:00:00Z')::timestamptz
    ELSE (m.value->>'start')::timestamptz
  END,
  CASE
    WHEN coalesce(m.value->>'end', '') = '' THEN NULL
    WHEN m.value->>'end' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' THEN (m.value->>'end' || 'T00:00:00Z')::timestamptz
    ELSE (m.value->>'end')::timestamptz
  END,
  coalesce((m.value->>'call')::boolean, false),
  coalesce((m.value->>'delivery')::boolean, false)
FROM objects o
CROSS JOIN LATERAL jsonb_array_elements(coalesce(o.data->'members', '[]'::jsonb)) WITH ORDINALITY AS m(value, ordinality)
WHERE o.kind = 'stall'
ON CONFLICT (stall_id, position) DO NOTHING;

INSERT INTO stall_notes(stall_id, position, at, by_name, reason, score, loss)
SELECT
  o.id,
  (n.ordinality - 1)::integer,
  CASE
    WHEN n.value->>'at' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' THEN (n.value->>'at' || 'T00:00:00Z')::timestamptz
    ELSE (n.value->>'at')::timestamptz
  END,
  coalesce(n.value->>'by', ''),
  coalesce(n.value->>'reason', ''),
  (n.value->>'score')::integer,
  (n.value->>'loss')::bigint
FROM objects o
CROSS JOIN LATERAL jsonb_array_elements(coalesce(o.data->'notes', '[]'::jsonb)) WITH ORDINALITY AS n(value, ordinality)
WHERE o.kind = 'stall'
ON CONFLICT (stall_id, position) DO NOTHING;
