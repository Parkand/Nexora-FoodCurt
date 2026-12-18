-- Phase 7b: PDF print templates/rules, site print settings/jobs and print
-- template versions move from objects to relational tables. Legacy objects
-- rows remain untouched.

CREATE TABLE IF NOT EXISTS pdf_print_catalog (
  id text PRIMARY KEY,
  name text NOT NULL,
  width integer NOT NULL CHECK (width IN (58, 80)),
  revision integer NOT NULL CHECK (revision >= 1)
);

CREATE TABLE IF NOT EXISTS pdf_print_versions (
  template_id text NOT NULL REFERENCES pdf_print_catalog(id) ON DELETE CASCADE,
  revision integer NOT NULL CHECK (revision >= 1),
  name text NOT NULL,
  width integer NOT NULL CHECK (width IN (58, 80)),
  template jsonb NOT NULL,
  PRIMARY KEY (template_id, revision)
);

CREATE TABLE IF NOT EXISTS pdf_print_routing (
  id text PRIMARY KEY CHECK (id = 'main'),
  revision integer NOT NULL CHECK (revision >= 0)
);

CREATE TABLE IF NOT EXISTS pdf_print_rules (
  position integer PRIMARY KEY CHECK (position >= 0),
  template_id text NOT NULL,
  template_revision integer NOT NULL,
  event text NOT NULL CHECK (event IN ('kitchen-start', 'manual-kitchen', 'manual-summary')),
  destination text NOT NULL,
  stall text NOT NULL,
  payment text NOT NULL CHECK (payment IN ('any', 'paid', 'unpaid')),
  mode text NOT NULL CHECK (mode IN ('', 'pickup', 'delivery')),
  enabled boolean NOT NULL,
  FOREIGN KEY (template_id, template_revision) REFERENCES pdf_print_versions(template_id, revision)
);

CREATE TABLE IF NOT EXISTS site_print_settings (
  id text PRIMARY KEY CHECK (id = 'main'),
  revision integer NOT NULL CHECK (revision >= 0),
  templates_saved boolean NOT NULL DEFAULT false
);

CREATE TABLE IF NOT EXISTS site_print_template_fields (
  kind text NOT NULL CHECK (kind IN ('call-center', 'kitchen')),
  position integer NOT NULL CHECK (position >= 0),
  field text NOT NULL,
  PRIMARY KEY (kind, position)
);

CREATE TABLE IF NOT EXISTS site_print_destinations (
  position integer PRIMARY KEY CHECK (position >= 0),
  id text NOT NULL UNIQUE,
  name text NOT NULL,
  width integer NOT NULL CHECK (width IN (58, 80)),
  enabled boolean NOT NULL,
  printer text
);

CREATE TABLE IF NOT EXISTS site_print_routes (
  kind text PRIMARY KEY CHECK (kind IN ('summary', 'kitchen')),
  primary_destination text NOT NULL DEFAULT '',
  fallback_destination text NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS site_print_stall_routes (
  stall_id text PRIMARY KEY,
  primary_destination text NOT NULL DEFAULT '',
  fallback_destination text NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS site_print_template_versions (
  id text PRIMARY KEY,
  kind text NOT NULL CHECK (kind IN ('call-center', 'kitchen')),
  revision text,
  renderer integer NOT NULL DEFAULT 1,
  fields text[] NOT NULL
);

CREATE TABLE IF NOT EXISTS site_print_jobs (
  id text PRIMARY KEY,
  order_id uuid,
  state text NOT NULL CHECK (state IN ('pending', 'confirmed', 'sending', 'submitted', 'failed', 'uncertain', 'blocked', 'cancelled')),
  delivery text CHECK (delivery IS NULL OR delivery IN ('windows', 'windows-pdf')),
  destination_id text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL,
  claimed_at timestamptz,
  attempts integer,
  job jsonb NOT NULL
);
CREATE INDEX IF NOT EXISTS site_print_jobs_state
  ON site_print_jobs(state, created_at, id);
CREATE INDEX IF NOT EXISTS site_print_jobs_pending_delivery
  ON site_print_jobs(delivery, created_at, id) WHERE state = 'pending';

-- Copy legacy PDF print catalog and immutable template versions.
INSERT INTO pdf_print_catalog(id, name, width, revision)
SELECT o.id,
  coalesce(o.data->>'name', ''),
  coalesce((o.data->>'width')::integer, 80),
  coalesce((o.data->>'revision')::integer, 1)
FROM objects o
WHERE o.kind = 'pdf-print-catalog'
ON CONFLICT (id) DO NOTHING;

INSERT INTO pdf_print_versions(template_id, revision, name, width, template)
SELECT coalesce(nullif(o.data->>'id', ''), split_part(o.id, ':', 1)),
  coalesce((o.data->>'revision')::integer, nullif(split_part(o.id, ':', 2), '')::integer),
  coalesce(o.data->>'name', ''),
  coalesce((o.data->>'width')::integer, 80),
  coalesce(o.data->'template', '{}'::jsonb)
FROM objects o
WHERE o.kind = 'pdf-print-version'
  AND coalesce(nullif(o.data->>'id', ''), split_part(o.id, ':', 1)) IN (SELECT id FROM pdf_print_catalog)
ON CONFLICT (template_id, revision) DO NOTHING;

INSERT INTO pdf_print_routing(id, revision)
SELECT 'main', coalesce((o.data->>'revision')::integer, 0)
FROM objects o
WHERE o.kind = 'pdf-print-routing' AND o.id = 'main'
ON CONFLICT (id) DO NOTHING;

INSERT INTO pdf_print_rules(position, template_id, template_revision, event, destination, stall, payment, mode, enabled)
SELECT (r.ordinality - 1)::integer,
  coalesce(r.value->>'template', ''),
  coalesce((r.value->>'revision')::integer, 0),
  coalesce(r.value->>'event', ''),
  coalesce(r.value->>'destination', ''),
  coalesce(r.value->>'stall', ''),
  coalesce(r.value->>'payment', 'any'),
  coalesce(r.value->>'mode', ''),
  coalesce((r.value->>'enabled')::boolean, false)
FROM objects o
CROSS JOIN LATERAL jsonb_array_elements(
  CASE WHEN jsonb_typeof(o.data->'rules') = 'array' THEN o.data->'rules' ELSE '[]'::jsonb END
) WITH ORDINALITY AS r(value, ordinality)
WHERE o.kind = 'pdf-print-routing' AND o.id = 'main'
  AND EXISTS (
    SELECT 1 FROM pdf_print_versions v
    WHERE v.template_id = coalesce(r.value->>'template', '')
      AND v.revision = coalesce((r.value->>'revision')::integer, 0)
  )
ON CONFLICT (position) DO NOTHING;

-- Copy site print settings and their active fields/rows.
INSERT INTO site_print_settings(id, revision, templates_saved)
SELECT 'main',
  coalesce((o.data->>'revision')::integer, 0),
  (o.data ? 'templates')
FROM objects o
WHERE o.kind = 'site-print-settings' AND o.id = 'main'
ON CONFLICT (id) DO NOTHING;

INSERT INTO site_print_destinations(position, id, name, width, enabled, printer)
SELECT (d.ordinality - 1)::integer,
  d.value->>'id',
  coalesce(d.value->>'name', ''),
  coalesce((d.value->>'width')::integer, 80),
  coalesce((d.value->>'enabled')::boolean, false),
  nullif(d.value->>'printer', '')
FROM objects o
CROSS JOIN LATERAL jsonb_array_elements(
  CASE WHEN jsonb_typeof(o.data->'destinations') = 'array' THEN o.data->'destinations' ELSE '[]'::jsonb END
) WITH ORDINALITY AS d(value, ordinality)
WHERE o.kind = 'site-print-settings' AND o.id = 'main'
ON CONFLICT (position) DO NOTHING;

INSERT INTO site_print_routes(kind, primary_destination, fallback_destination)
SELECT route.kind,
  coalesce(o.data->route.key->>'primary', ''),
  coalesce(o.data->route.key->>'fallback', '')
FROM objects o
CROSS JOIN (VALUES ('summary', 'summary'), ('kitchen', 'kitchen')) AS route(kind, key)
WHERE o.kind = 'site-print-settings' AND o.id = 'main'
ON CONFLICT (kind) DO NOTHING;

INSERT INTO site_print_stall_routes(stall_id, primary_destination, fallback_destination)
SELECT s.key,
  coalesce(s.value->>'primary', ''),
  coalesce(s.value->>'fallback', '')
FROM objects o
CROSS JOIN LATERAL jsonb_each(
  CASE WHEN jsonb_typeof(o.data->'stalls') = 'object' THEN o.data->'stalls' ELSE '{}'::jsonb END
) AS s(key, value)
WHERE o.kind = 'site-print-settings' AND o.id = 'main'
ON CONFLICT (stall_id) DO NOTHING;

INSERT INTO site_print_template_fields(kind, position, field)
SELECT k.kind,
  (f.ordinality - 1)::integer,
  f.value #>> '{}'
FROM objects o
CROSS JOIN (VALUES ('call-center'), ('kitchen')) AS k(kind)
CROSS JOIN LATERAL jsonb_array_elements(
  CASE WHEN jsonb_typeof(o.data->'templates'->k.kind) = 'array' THEN o.data->'templates'->k.kind ELSE '[]'::jsonb END
) WITH ORDINALITY AS f(value, ordinality)
WHERE o.kind = 'site-print-settings' AND o.id = 'main'
ON CONFLICT (kind, position) DO NOTHING;

INSERT INTO site_print_template_versions(id, kind, revision, renderer, fields)
SELECT o.id,
  coalesce(nullif(o.data->>'kind', ''), split_part(o.id, ':', 1)),
  o.data->>'revision',
  coalesce((o.data->>'renderer')::integer, 1),
  ARRAY(
    SELECT f.value #>> '{}'
    FROM jsonb_array_elements(
      CASE WHEN jsonb_typeof(o.data->'fields') = 'array' THEN o.data->'fields' ELSE '[]'::jsonb END
    ) WITH ORDINALITY AS f(value, ordinality)
    ORDER BY f.ordinality
  )
FROM objects o
WHERE o.kind = 'site-print-template-version'
ON CONFLICT (id) DO NOTHING;

INSERT INTO site_print_jobs(id, order_id, state, delivery, destination_id, created_at, claimed_at, attempts, job)
SELECT o.id,
  CASE WHEN coalesce(o.data->>'orderId', '') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    THEN (o.data->>'orderId')::uuid END,
  coalesce(o.data->>'state', 'pending'),
  nullif(o.data->>'delivery', ''),
  coalesce(o.data->'destination'->>'id', ''),
  (o.data->>'created')::timestamptz,
  nullif(o.data->>'claimedAt', '')::timestamptz,
  (o.data->>'attempts')::integer,
  o.data
FROM objects o
WHERE o.kind = 'site-print-job'
ON CONFLICT (id) DO NOTHING;
