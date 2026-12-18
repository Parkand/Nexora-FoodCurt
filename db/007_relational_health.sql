-- Phase 6: health inspections (questions, templates, versioned forms, visits,
-- answers/defects, images) and general reports move from objects to relational
-- tables. Legacy source rows stay untouched.

CREATE TABLE IF NOT EXISTS health_questions (
  id text PRIMARY KEY,
  label text NOT NULL,
  type text NOT NULL,
  required boolean NOT NULL DEFAULT false
);

CREATE TABLE IF NOT EXISTS health_templates (
  id text PRIMARY KEY,
  title text NOT NULL,
  version integer NOT NULL,
  type text NOT NULL CHECK (type IN ('self', 'expert')),
  archived boolean
);

CREATE TABLE IF NOT EXISTS health_template_versions (
  template_id text NOT NULL,
  version integer NOT NULL,
  title text NOT NULL,
  type text NOT NULL CHECK (type IN ('self', 'expert')),
  PRIMARY KEY (template_id, version)
);

CREATE TABLE IF NOT EXISTS health_template_version_fields (
  template_id text NOT NULL,
  version integer NOT NULL,
  position integer NOT NULL CHECK (position >= 0),
  question_id text NOT NULL REFERENCES health_questions(id),
  PRIMARY KEY (template_id, version, position),
  FOREIGN KEY (template_id, version) REFERENCES health_template_versions(template_id, version) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS health_visits (
  id text PRIMARY KEY,
  target text NOT NULL,
  target_name text NOT NULL,
  template_id text NOT NULL,
  template_version integer NOT NULL,
  date text NOT NULL,
  time text NOT NULL,
  recorded_at timestamptz NOT NULL,
  author text NOT NULL,
  author_name text NOT NULL,
  shared_id text
);

CREATE TABLE IF NOT EXISTS health_visit_answers (
  visit_id text NOT NULL REFERENCES health_visits(id) ON DELETE CASCADE,
  question_id text NOT NULL REFERENCES health_questions(id),
  position integer NOT NULL CHECK (position >= 0),
  value text NOT NULL DEFAULT '',
  defect_note text,
  defect_deadline text,
  defect_severity text,
  image_id text,
  claimed_at timestamptz,
  claimed_by text,
  fix_note text,
  confirmed_at timestamptz,
  confirmed_by text,
  PRIMARY KEY (visit_id, question_id),
  UNIQUE (visit_id, position)
);

CREATE TABLE IF NOT EXISTS health_images (
  id text PRIMARY KEY,
  visit_id text NOT NULL REFERENCES health_visits(id) ON DELETE CASCADE,
  data text NOT NULL
);
CREATE INDEX IF NOT EXISTS health_images_visit ON health_images(visit_id);

CREATE TABLE IF NOT EXISTS general_reports (
  id text PRIMARY KEY,
  author text NOT NULL,
  author_name text NOT NULL,
  from_group text NOT NULL,
  to_groups text[] NOT NULL,
  title text NOT NULL,
  body text NOT NULL,
  stall text,
  stall_name text,
  visit_id text,
  sent_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS general_reports_sent ON general_reports(sent_at DESC);

-- Copy existing documents. Source rows remain untouched.

INSERT INTO health_questions(id, label, type, required)
SELECT o.id, coalesce(o.data->>'label', ''), coalesce(o.data->>'type', 'text'), coalesce((o.data->>'required')::boolean, false)
FROM objects o WHERE o.kind = 'health-question'
ON CONFLICT (id) DO NOTHING;

-- Questions may also be embedded inside template fields/version docs; copy any
-- field question not present as its own row.
INSERT INTO health_questions(id, label, type, required)
SELECT DISTINCT ON (f.value->>'id') f.value->>'id', coalesce(f.value->>'label', ''),
  coalesce(f.value->>'type', 'text'), coalesce((f.value->>'required')::boolean, false)
FROM objects o
CROSS JOIN LATERAL jsonb_array_elements(
  CASE WHEN jsonb_typeof(o.data->'fields') = 'array' THEN o.data->'fields' ELSE '[]'::jsonb END
) AS f(value)
WHERE o.kind IN ('health-template', 'health-template-version')
  AND f.value->>'id' IS NOT NULL
ON CONFLICT (id) DO NOTHING;

INSERT INTO health_templates(id, title, version, type, archived)
SELECT o.id, coalesce(o.data->>'title', ''), coalesce((o.data->>'version')::integer, 1),
  coalesce(o.data->>'type', 'self'),
  CASE WHEN o.data ? 'archived' THEN (o.data->>'archived')::boolean END
FROM objects o WHERE o.kind = 'health-template'
ON CONFLICT (id) DO NOTHING;

INSERT INTO health_template_versions(template_id, version, title, type)
SELECT coalesce(o.data->>'id', split_part(o.id, ':', 1)),
  coalesce((o.data->>'version')::integer, split_part(o.id, ':', 2)::integer),
  coalesce(o.data->>'title', ''), coalesce(o.data->>'type', 'self')
FROM objects o WHERE o.kind = 'health-template-version'
ON CONFLICT (template_id, version) DO NOTHING;

-- Ensure a version snapshot exists for every current template and visit.
INSERT INTO health_template_versions(template_id, version, title, type)
SELECT o.id, coalesce((o.data->>'version')::integer, 1), coalesce(o.data->>'title', ''), coalesce(o.data->>'type', 'self')
FROM objects o WHERE o.kind = 'health-template'
ON CONFLICT (template_id, version) DO NOTHING;

INSERT INTO health_template_versions(template_id, version, title, type)
SELECT o.data->'template'->>'id', coalesce((o.data->'template'->>'version')::integer, 1),
  coalesce(o.data->'template'->>'title', ''), coalesce(o.data->'template'->>'type', 'self')
FROM objects o WHERE o.kind = 'health-visit' AND o.data->'template'->>'id' IS NOT NULL
ON CONFLICT (template_id, version) DO NOTHING;

-- Version fields come from version documents first, then current/visit snapshots.
INSERT INTO health_template_version_fields(template_id, version, position, question_id)
SELECT coalesce(o.data->>'id', split_part(o.id, ':', 1)),
  coalesce((o.data->>'version')::integer, split_part(o.id, ':', 2)::integer),
  (f.ordinality - 1)::integer, f.value->>'id'
FROM objects o
CROSS JOIN LATERAL jsonb_array_elements(
  CASE WHEN jsonb_typeof(o.data->'fields') = 'array' THEN o.data->'fields' ELSE '[]'::jsonb END
) WITH ORDINALITY AS f(value, ordinality)
WHERE o.kind = 'health-template-version' AND f.value->>'id' IS NOT NULL
ON CONFLICT (template_id, version, position) DO NOTHING;

INSERT INTO health_template_version_fields(template_id, version, position, question_id)
SELECT o.id, coalesce((o.data->>'version')::integer, 1),
  (f.ordinality - 1)::integer, f.value->>'id'
FROM objects o
CROSS JOIN LATERAL jsonb_array_elements(
  CASE WHEN jsonb_typeof(o.data->'fields') = 'array' THEN o.data->'fields' ELSE '[]'::jsonb END
) WITH ORDINALITY AS f(value, ordinality)
WHERE o.kind = 'health-template' AND f.value->>'id' IS NOT NULL
ON CONFLICT (template_id, version, position) DO NOTHING;

INSERT INTO health_template_version_fields(template_id, version, position, question_id)
SELECT o.data->'template'->>'id', coalesce((o.data->'template'->>'version')::integer, 1),
  (f.ordinality - 1)::integer, f.value->>'id'
FROM objects o
CROSS JOIN LATERAL jsonb_array_elements(
  CASE WHEN jsonb_typeof(o.data->'template'->'fields') = 'array' THEN o.data->'template'->'fields' ELSE '[]'::jsonb END
) WITH ORDINALITY AS f(value, ordinality)
WHERE o.kind = 'health-visit' AND f.value->>'id' IS NOT NULL
ON CONFLICT (template_id, version, position) DO NOTHING;

INSERT INTO health_visits(
  id, target, target_name, template_id, template_version, date, time,
  recorded_at, author, author_name, shared_id
)
SELECT o.id,
  coalesce(o.data->>'target', ''), coalesce(o.data->>'targetName', ''),
  coalesce(o.data->'template'->>'id', ''), coalesce((o.data->'template'->>'version')::integer, 1),
  coalesce(o.data->>'date', ''), coalesce(o.data->>'time', ''),
  (o.data->>'recordedAt')::timestamptz,
  coalesce(o.data->>'author', ''), coalesce(o.data->>'authorName', ''),
  nullif(o.data->>'sharedId', '')
FROM objects o WHERE o.kind = 'health-visit'
ON CONFLICT (id) DO NOTHING;

INSERT INTO health_visit_answers(
  visit_id, question_id, position, value,
  defect_note, defect_deadline, defect_severity, image_id,
  claimed_at, claimed_by, fix_note, confirmed_at, confirmed_by
)
SELECT
  o.id, a.key,
  coalesce((
    SELECT (f.ordinality - 1)::integer
    FROM jsonb_array_elements(
      CASE WHEN jsonb_typeof(o.data->'template'->'fields') = 'array' THEN o.data->'template'->'fields' ELSE '[]'::jsonb END
    ) WITH ORDINALITY AS f(value, ordinality)
    WHERE f.value->>'id' = a.key LIMIT 1
  ), 1000 + (row_number() OVER (PARTITION BY o.id ORDER BY a.key))::integer),
  coalesce(a.value->>'value', ''),
  CASE WHEN jsonb_typeof(a.value->'defect') = 'object' THEN a.value->'defect'->>'note' END,
  CASE WHEN jsonb_typeof(a.value->'defect') = 'object' THEN a.value->'defect'->>'deadline' END,
  CASE WHEN jsonb_typeof(a.value->'defect') = 'object' THEN a.value->'defect'->>'severity' END,
  nullif(a.value->'defect'->>'image', ''),
  NULLIF(a.value->'defect'->>'claimedAt', '')::timestamptz,
  a.value->'defect'->>'claimedBy',
  a.value->'defect'->>'fixNote',
  NULLIF(a.value->'defect'->>'confirmedAt', '')::timestamptz,
  a.value->'defect'->>'confirmedBy'
FROM objects o
CROSS JOIN LATERAL jsonb_each(
  CASE WHEN jsonb_typeof(o.data->'answers') = 'object' THEN o.data->'answers' ELSE '{}'::jsonb END
) AS a(key, value)
WHERE o.kind = 'health-visit'
ON CONFLICT (visit_id, question_id) DO NOTHING;

INSERT INTO health_images(id, visit_id, data)
SELECT o.id, o.data->>'visit', coalesce(o.data->>'data', '')
FROM objects o
WHERE o.kind = 'health-image' AND EXISTS (SELECT 1 FROM health_visits v WHERE v.id = o.data->>'visit')
ON CONFLICT (id) DO NOTHING;

INSERT INTO general_reports(
  id, author, author_name, from_group, to_groups, title, body,
  stall, stall_name, visit_id, sent_at
)
SELECT o.id,
  coalesce(o.data->>'author', ''), coalesce(o.data->>'authorName', ''),
  coalesce(o.data->>'from', ''), ARRAY(
    SELECT v FROM jsonb_array_elements_text(
      CASE WHEN jsonb_typeof(o.data->'to') = 'array' THEN o.data->'to' ELSE '[]'::jsonb END
    ) WITH ORDINALITY AS a(v, n) ORDER BY a.n
  ),
  coalesce(o.data->>'title', ''), coalesce(o.data->>'body', ''),
  nullif(o.data->>'stall', ''), nullif(o.data->>'stallName', ''),
  nullif(o.data->>'visitId', ''),
  (o.data->>'sentAt')::timestamptz
FROM objects o WHERE o.kind = 'general-report'
ON CONFLICT (id) DO NOTHING;
