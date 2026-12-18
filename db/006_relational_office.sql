-- Phase 5: office letters/templates/images, internal notice links and
-- service tasks move from objects to relational tables. Legacy rows stay.

ALTER TABLE notices ADD COLUMN IF NOT EXISTS href text;

CREATE TABLE IF NOT EXISTS office_letters (
  id text PRIMARY KEY,
  subject text NOT NULL,
  heading text NOT NULL,
  body text NOT NULL,
  footer text NOT NULL,
  category text NOT NULL,
  priority text NOT NULL CHECK (priority IN ('normal', 'urgent')),
  kind text NOT NULL CHECK (kind IN ('letter', 'request')),
  owner_id text NOT NULL,
  owner_name text NOT NULL,
  state text NOT NULL CHECK (state IN ('draft', 'sent')),
  updated_at timestamptz NOT NULL,
  sent_at timestamptz,
  number text UNIQUE,
  version integer NOT NULL
);

CREATE TABLE IF NOT EXISTS office_letter_recipients (
  letter_id text NOT NULL REFERENCES office_letters(id) ON DELETE CASCADE,
  position integer NOT NULL CHECK (position >= 0),
  account_id text NOT NULL,
  name text NOT NULL,
  seen_at timestamptz,
  reply text,
  replied_at timestamptz,
  PRIMARY KEY (letter_id, position)
);

CREATE TABLE IF NOT EXISTS office_templates (
  id text PRIMARY KEY,
  title text NOT NULL,
  subject text NOT NULL,
  heading text NOT NULL,
  body text NOT NULL,
  footer text NOT NULL,
  category text NOT NULL,
  priority text NOT NULL CHECK (priority IN ('normal', 'urgent')),
  kind text NOT NULL CHECK (kind IN ('letter', 'request')),
  updated_at timestamptz NOT NULL,
  version integer NOT NULL
);

CREATE TABLE IF NOT EXISTS office_images (
  id text PRIMARY KEY,
  letter_id text NOT NULL REFERENCES office_letters(id) ON DELETE CASCADE,
  position integer NOT NULL CHECK (position >= 0),
  name text NOT NULL,
  size bigint,
  data text NOT NULL
);
CREATE INDEX IF NOT EXISTS office_images_letter ON office_images(letter_id, position);

CREATE TABLE IF NOT EXISTS office_counters (
  id text PRIMARY KEY,
  value bigint NOT NULL
);

CREATE TABLE IF NOT EXISTS service_tasks (
  id text PRIMARY KEY,
  assignee text NOT NULL,
  day text NOT NULL,
  title text NOT NULL,
  instructions text NOT NULL,
  status text NOT NULL CHECK (status IN ('pending', 'done', 'missed')),
  issued_by text NOT NULL,
  created_at timestamptz NOT NULL,
  note text,
  reported_at timestamptz,
  reported_late boolean,
  reviewer text,
  reviewed_at timestamptz,
  reminded_at timestamptz
);
CREATE INDEX IF NOT EXISTS service_tasks_assignee_day ON service_tasks(assignee, day);

-- Copy existing documents. Source rows remain untouched.

INSERT INTO office_letters(
  id, subject, heading, body, footer, category, priority, kind,
  owner_id, owner_name, state, updated_at, sent_at, number, version
)
SELECT
  o.id,
  coalesce(o.data->>'subject', ''),
  coalesce(o.data->>'heading', ''),
  coalesce(o.data->>'body', ''),
  coalesce(o.data->>'footer', ''),
  coalesce(o.data->>'category', ''),
  coalesce(o.data->>'priority', 'normal'),
  coalesce(o.data->>'kind', 'letter'),
  coalesce(o.data->'owner'->>'id', ''),
  coalesce(o.data->'owner'->>'name', ''),
  coalesce(o.data->>'state', 'draft'),
  (o.data->>'updated')::timestamptz,
  CASE WHEN nullif(o.data->>'sent', '') IS NOT NULL THEN (o.data->>'sent')::timestamptz END,
  nullif(o.data->>'number', ''),
  coalesce((o.data->>'version')::integer, 1)
FROM objects o
WHERE o.kind = 'office-letter'
ON CONFLICT (id) DO NOTHING;

INSERT INTO office_letter_recipients(
  letter_id, position, account_id, name, seen_at, reply, replied_at
)
SELECT
  o.id,
  (r.ordinality - 1)::integer,
  coalesce(r.value->>'id', ''),
  coalesce(r.value->>'name', ''),
  CASE WHEN nullif(r.value->>'seen', '') IS NOT NULL THEN (r.value->>'seen')::timestamptz END,
  r.value->>'reply',
  CASE WHEN nullif(r.value->>'repliedAt', '') IS NOT NULL THEN (r.value->>'repliedAt')::timestamptz END
FROM objects o
CROSS JOIN LATERAL jsonb_array_elements(
  CASE WHEN jsonb_typeof(o.data->'recipients') = 'array' THEN o.data->'recipients' ELSE '[]'::jsonb END
) WITH ORDINALITY AS r(value, ordinality)
WHERE o.kind = 'office-letter'
ON CONFLICT (letter_id, position) DO NOTHING;

INSERT INTO office_templates(
  id, title, subject, heading, body, footer, category, priority, kind, updated_at, version
)
SELECT
  o.id,
  coalesce(o.data->>'title', ''),
  coalesce(o.data->>'subject', ''),
  coalesce(o.data->>'heading', ''),
  coalesce(o.data->>'body', ''),
  coalesce(o.data->>'footer', ''),
  coalesce(o.data->>'category', ''),
  coalesce(o.data->>'priority', 'normal'),
  coalesce(o.data->>'kind', 'letter'),
  (o.data->>'updated')::timestamptz,
  coalesce((o.data->>'version')::integer, 1)
FROM objects o
WHERE o.kind = 'office-template'
ON CONFLICT (id) DO NOTHING;

INSERT INTO office_counters(id, value)
SELECT o.id, (o.data::text)::bigint
FROM objects o
WHERE o.kind = 'office-counter'
ON CONFLICT (id) DO UPDATE SET value = EXCLUDED.value;

UPDATE notices n
SET href = o.data->>'href'
FROM objects o
WHERE o.kind = 'notice-link' AND o.id = n.id::text AND n.href IS NULL AND o.data ? 'href';

INSERT INTO service_tasks(
  id, assignee, day, title, instructions, status, issued_by, created_at,
  note, reported_at, reported_late, reviewer, reviewed_at, reminded_at
)
SELECT
  o.id,
  coalesce(o.data->>'assignee', ''),
  coalesce(o.data->>'day', ''),
  coalesce(o.data->>'title', ''),
  coalesce(o.data->>'instructions', ''),
  coalesce(o.data->>'status', 'pending'),
  coalesce(o.data->>'issuedBy', ''),
  (o.data->>'created')::timestamptz,
  o.data->>'note',
  CASE WHEN nullif(o.data->>'reported', '') IS NOT NULL THEN (o.data->>'reported')::timestamptz END,
  (o.data->>'reportedLate')::boolean,
  o.data->>'reviewer',
  CASE WHEN nullif(o.data->>'reviewed', '') IS NOT NULL THEN (o.data->>'reviewed')::timestamptz END,
  CASE WHEN nullif(o.data->>'remindedAt', '') IS NOT NULL THEN (o.data->>'remindedAt')::timestamptz END
FROM objects o
WHERE o.kind = 'service-task'
ON CONFLICT (id) DO NOTHING;

-- Images are document payloads; they are copied after their letters exist.
-- office-image rows reference letters through letterId, and the attachment
-- metadata lives in the letter document. Copy them by expanding attachments
-- and joining the matching image payload.
INSERT INTO office_images(id, letter_id, position, name, size, data)
SELECT
  image.id,
  o.id,
  (a.ordinality - 1)::integer,
  coalesce(a.value->>'name', ''),
  CASE WHEN a.value ? 'size' THEN (a.value->>'size')::bigint END,
  image.data->>'data'
FROM objects o
JOIN objects image ON image.kind = 'office-image' AND image.data->>'letterId' = o.id
CROSS JOIN LATERAL jsonb_array_elements(
  CASE WHEN jsonb_typeof(o.data->'attachments') = 'array' THEN o.data->'attachments' ELSE '[]'::jsonb END
) WITH ORDINALITY AS a(value, ordinality)
WHERE o.kind = 'office-letter' AND a.value->>'id' = image.id
ON CONFLICT (id) DO NOTHING;
