-- Phase 4: move stall POS settings and cross-payment toggles from
-- objects(kind='stall-pos-settings' | 'stall-pos-cross-payment') into
-- relational tables. Ordered scalar lists stay as PostgreSQL arrays so slot
-- positions (including null placeholders) are preserved exactly.

CREATE TABLE IF NOT EXISTS stall_pos_settings (
  stall_id text PRIMARY KEY REFERENCES stalls(id) ON DELETE CASCADE,
  paper integer NOT NULL CHECK (paper IN (58, 80)),
  vat_rate integer NOT NULL DEFAULT 0 CHECK (vat_rate BETWEEN 0 AND 100),
  require_dine_in_mobile boolean NOT NULL DEFAULT false,
  require_pickup_mobile boolean NOT NULL DEFAULT false,
  lookup_delay_seconds integer NOT NULL DEFAULT 3 CHECK (lookup_delay_seconds BETWEEN 0 AND 10),
  all_slots text[],
  all_order text[]
);

CREATE TABLE IF NOT EXISTS stall_pos_setting_tabs (
  stall_id text NOT NULL REFERENCES stall_pos_settings(stall_id) ON DELETE CASCADE,
  position integer NOT NULL CHECK (position >= 0),
  id text NOT NULL,
  name text NOT NULL,
  hidden boolean NOT NULL DEFAULT false,
  dishes text[] NOT NULL DEFAULT '{}',
  slots text[],
  PRIMARY KEY (stall_id, position),
  UNIQUE (stall_id, id)
);

CREATE TABLE IF NOT EXISTS stall_pos_cross_payments (
  stall_id text PRIMARY KEY REFERENCES stalls(id) ON DELETE CASCADE,
  enabled boolean NOT NULL DEFAULT false
);

-- Copy existing documents. Source rows in objects stay untouched.

INSERT INTO stall_pos_settings(
  stall_id, paper, vat_rate, require_dine_in_mobile, require_pickup_mobile,
  lookup_delay_seconds, all_slots, all_order
)
SELECT
  o.id,
  coalesce((o.data->>'paper')::integer, 80),
  coalesce((o.data->>'vatRate')::integer, 0),
  coalesce((o.data->>'requireDineInMobile')::boolean, false),
  coalesce((o.data->>'requirePickupMobile')::boolean, false),
  coalesce((o.data->>'lookupDelaySeconds')::integer, 3),
  CASE WHEN o.data ? 'allSlots' THEN ARRAY(
    SELECT v FROM jsonb_array_elements_text(
      CASE WHEN jsonb_typeof(o.data->'allSlots') = 'array' THEN o.data->'allSlots' ELSE '[]'::jsonb END
    ) WITH ORDINALITY AS a(v, n) ORDER BY a.n
  ) END,
  CASE WHEN o.data ? 'allOrder' THEN ARRAY(
    SELECT v FROM jsonb_array_elements_text(
      CASE WHEN jsonb_typeof(o.data->'allOrder') = 'array' THEN o.data->'allOrder' ELSE '[]'::jsonb END
    ) WITH ORDINALITY AS a(v, n) ORDER BY a.n
  ) END
FROM objects o
WHERE o.kind = 'stall-pos-settings'
ON CONFLICT (stall_id) DO NOTHING;

INSERT INTO stall_pos_setting_tabs(stall_id, position, id, name, hidden, dishes, slots)
SELECT
  o.id,
  (t.ordinality - 1)::integer,
  t.value->>'id',
  coalesce(t.value->>'name', ''),
  coalesce((t.value->>'hidden')::boolean, false),
  ARRAY(
    SELECT v FROM jsonb_array_elements_text(
      CASE WHEN jsonb_typeof(t.value->'dishes') = 'array' THEN t.value->'dishes' ELSE '[]'::jsonb END
    ) WITH ORDINALITY AS d(v, n) ORDER BY d.n
  ),
  CASE WHEN t.value ? 'slots' THEN ARRAY(
    SELECT v FROM jsonb_array_elements_text(
      CASE WHEN jsonb_typeof(t.value->'slots') = 'array' THEN t.value->'slots' ELSE '[]'::jsonb END
    ) WITH ORDINALITY AS s(v, n) ORDER BY s.n
  ) END
FROM objects o
CROSS JOIN LATERAL jsonb_array_elements(
  CASE WHEN jsonb_typeof(o.data->'tabs') = 'array' THEN o.data->'tabs' ELSE '[]'::jsonb END
) WITH ORDINALITY AS t(value, ordinality)
WHERE o.kind = 'stall-pos-settings'
ON CONFLICT (stall_id, position) DO NOTHING;

INSERT INTO stall_pos_cross_payments(stall_id, enabled)
SELECT
  o.id,
  coalesce((o.data->>'enabled')::boolean, false)
FROM objects o
WHERE o.kind = 'stall-pos-cross-payment'
ON CONFLICT (stall_id) DO NOTHING;
