-- Phase 7: finance ledger/formulas/statements, bank payment intents and
-- reviews, travel estimates, POS staff people and the sync catalog snapshot
-- move from objects to relational tables. Legacy source rows stay untouched.

CREATE TABLE IF NOT EXISTS ledger_entries (
  id text PRIMARY KEY,
  type text NOT NULL CHECK (type IN ('payout', 'adjustment')),
  month text NOT NULL,
  from_date text,
  to_date text,
  stall_id text NOT NULL REFERENCES stalls(id),
  amount bigint NOT NULL,
  reference text NOT NULL,
  date timestamptz NOT NULL,
  by_name text NOT NULL,
  reason text NOT NULL,
  UNIQUE (type, reference)
);
CREATE INDEX IF NOT EXISTS ledger_entries_month ON ledger_entries(month, stall_id);

CREATE TABLE IF NOT EXISTS formulas (
  id text PRIMARY KEY,
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  expression text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('variable', 'cashier', 'standby')),
  from_month text NOT NULL,
  members text[] NOT NULL,
  status text NOT NULL CHECK (status IN ('draft', 'approved')),
  author text NOT NULL,
  approved_by text,
  published timestamptz
);

CREATE TABLE IF NOT EXISTS statements (
  month text PRIMARY KEY,
  closed_by text NOT NULL,
  closed_at timestamptz NOT NULL,
  cashier bigint NOT NULL,
  standby bigint NOT NULL,
  variable bigint NOT NULL,
  carry bigint NOT NULL,
  weekly jsonb NOT NULL DEFAULT '{}'::jsonb,
  fees bigint NOT NULL
);

CREATE TABLE IF NOT EXISTS statement_rows (
  month text NOT NULL REFERENCES statements(month) ON DELETE CASCADE,
  position integer NOT NULL CHECK (position >= 0),
  stall_id text NOT NULL,
  sales bigint NOT NULL,
  weekly bigint NOT NULL,
  units double precision NOT NULL,
  charges bigint NOT NULL,
  balance bigint NOT NULL,
  sources text[] NOT NULL,
  PRIMARY KEY (month, position)
);

CREATE TABLE IF NOT EXISTS statement_row_details (
  month text NOT NULL,
  row_position integer NOT NULL,
  position integer NOT NULL CHECK (position >= 0),
  kind text NOT NULL,
  share bigint NOT NULL,
  cost bigint NOT NULL,
  expression text NOT NULL,
  version text NOT NULL,
  members integer NOT NULL,
  total_units double precision NOT NULL,
  PRIMARY KEY (month, row_position, position),
  FOREIGN KEY (month, row_position) REFERENCES statement_rows(month, position) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS payment_intents (
  id text PRIMARY KEY,
  order_id uuid NOT NULL REFERENCES orders(id),
  version integer NOT NULL,
  amount bigint NOT NULL,
  signature text NOT NULL,
  status text NOT NULL CHECK (status IN ('pending', 'verified', 'review')),
  created_at timestamptz NOT NULL,
  reference text
);
CREATE INDEX IF NOT EXISTS payment_intents_pending ON payment_intents(order_id) WHERE status = 'pending';

CREATE TABLE IF NOT EXISTS bank_reviews (
  id text PRIMARY KEY REFERENCES payment_intents(id),
  order_code text NOT NULL,
  reference text NOT NULL,
  amount double precision NOT NULL,
  expected double precision NOT NULL,
  at timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS travel_estimates (
  id text PRIMARY KEY,
  from_zone text NOT NULL,
  to_zone text NOT NULL,
  minutes double precision NOT NULL
);

CREATE TABLE IF NOT EXISTS stall_people (
  id text PRIMARY KEY,
  stall_id text NOT NULL REFERENCES stalls(id) ON DELETE CASCADE,
  name text NOT NULL,
  role text NOT NULL
);
CREATE INDEX IF NOT EXISTS stall_people_stall ON stall_people(stall_id, name, id);

CREATE TABLE IF NOT EXISTS sync_snapshots (
  id text PRIMARY KEY,
  data jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Copy existing documents. Source rows remain untouched.

INSERT INTO formulas(id, name, description, expression, kind, from_month, members, status, author, approved_by, published)
SELECT o.id,
  coalesce(o.data->>'name', ''),
  coalesce(o.data->>'description', ''),
  coalesce(o.data->>'expression', ''),
  coalesce(o.data->>'kind', 'variable'),
  coalesce(o.data->>'from', ''),
  ARRAY(
    SELECT v FROM jsonb_array_elements_text(
      CASE WHEN jsonb_typeof(o.data->'members') = 'array' THEN o.data->'members' ELSE '[]'::jsonb END
    ) WITH ORDINALITY AS a(v, n) ORDER BY a.n
  ),
  coalesce(o.data->>'status', 'draft'),
  coalesce(o.data->>'author', ''),
  nullif(o.data->>'approvedBy', ''),
  NULLIF(o.data->>'published', '')::timestamptz
FROM objects o WHERE o.kind = 'formula'
ON CONFLICT (id) DO NOTHING;

INSERT INTO ledger_entries(id, type, month, from_date, to_date, stall_id, amount, reference, date, by_name, reason)
SELECT coalesce(nullif(o.data->>'id', ''), o.id),
  coalesce(o.data->>'type', 'payout'),
  coalesce(o.data->>'month', ''),
  nullif(o.data->>'fromDate', ''),
  nullif(o.data->>'toDate', ''),
  coalesce(o.data->>'stall', ''),
  (o.data->>'amount')::bigint,
  coalesce(o.data->>'reference', ''),
  (o.data->>'date')::timestamptz,
  coalesce(o.data->>'by', ''),
  coalesce(o.data->>'reason', '')
FROM objects o WHERE o.kind = 'ledger'
ON CONFLICT (id) DO NOTHING;

INSERT INTO statements(month, closed_by, closed_at, cashier, standby, variable, carry, weekly, fees)
SELECT coalesce(nullif(o.data->>'month', ''), o.id),
  coalesce(o.data->>'closedBy', ''),
  (o.data->>'date')::timestamptz,
  coalesce((o.data->'costs'->>'cashier')::bigint, 0),
  coalesce((o.data->'costs'->>'standby')::bigint, 0),
  coalesce((o.data->'costs'->>'variable')::bigint, 0),
  coalesce((o.data->>'carry')::bigint, coalesce((o.data->'costs'->>'carry')::bigint, 0)),
  CASE WHEN jsonb_typeof(o.data->'costs'->'weekly') = 'object' THEN o.data->'costs'->'weekly' ELSE '{}'::jsonb END,
  coalesce((o.data->>'fees')::bigint, 0)
FROM objects o WHERE o.kind = 'statement'
ON CONFLICT (month) DO NOTHING;

INSERT INTO statement_rows(month, position, stall_id, sales, weekly, units, charges, balance, sources)
SELECT coalesce(nullif(o.data->>'month', ''), o.id),
  (r.ordinality - 1)::integer,
  coalesce(r.value->>'stall', ''),
  coalesce((r.value->>'sales')::bigint, 0),
  coalesce((r.value->>'weekly')::bigint, 0),
  coalesce((r.value->>'units')::double precision, 0),
  coalesce((r.value->>'charges')::bigint, 0),
  coalesce((r.value->>'balance')::bigint, 0),
  ARRAY(
    SELECT v FROM jsonb_array_elements_text(
      CASE WHEN jsonb_typeof(r.value->'sources') = 'array' THEN r.value->'sources' ELSE '[]'::jsonb END
    ) WITH ORDINALITY AS s(v, n) ORDER BY s.n
  )
FROM objects o
CROSS JOIN LATERAL jsonb_array_elements(
  CASE WHEN jsonb_typeof(o.data->'rows') = 'array' THEN o.data->'rows' ELSE '[]'::jsonb END
) WITH ORDINALITY AS r(value, ordinality)
WHERE o.kind = 'statement'
ON CONFLICT (month, position) DO NOTHING;

INSERT INTO statement_row_details(month, row_position, position, kind, share, cost, expression, version, members, total_units)
SELECT coalesce(nullif(o.data->>'month', ''), o.id),
  (r.ordinality - 1)::integer,
  (d.ordinality - 1)::integer,
  coalesce(d.value->>'kind', ''),
  coalesce((d.value->>'share')::bigint, 0),
  coalesce((d.value->>'cost')::bigint, 0),
  coalesce(d.value->>'expression', ''),
  coalesce(d.value->>'version', ''),
  coalesce((d.value->>'members')::integer, 0),
  coalesce((d.value->>'totalUnits')::double precision, 0)
FROM objects o
CROSS JOIN LATERAL jsonb_array_elements(
  CASE WHEN jsonb_typeof(o.data->'rows') = 'array' THEN o.data->'rows' ELSE '[]'::jsonb END
) WITH ORDINALITY AS r(value, ordinality)
CROSS JOIN LATERAL jsonb_array_elements(
  CASE WHEN jsonb_typeof(r.value->'detail') = 'array' THEN r.value->'detail' ELSE '[]'::jsonb END
) WITH ORDINALITY AS d(value, ordinality)
WHERE o.kind = 'statement'
ON CONFLICT (month, row_position, position) DO NOTHING;

INSERT INTO payment_intents(id, order_id, version, amount, signature, status, created_at, reference)
SELECT o.id, (o.data->>'order')::uuid, coalesce((o.data->>'version')::integer, 0),
  (o.data->>'amount')::bigint, coalesce(o.data->>'signature', ''),
  coalesce(o.data->>'status', 'pending'), (o.data->>'created')::timestamptz,
  nullif(o.data->>'reference', '')
FROM objects o
WHERE o.kind = 'intent' AND EXISTS (SELECT 1 FROM orders ord WHERE ord.id::text = o.data->>'order')
ON CONFLICT (id) DO NOTHING;

INSERT INTO bank_reviews(id, order_code, reference, amount, expected, at)
SELECT o.id, coalesce(o.data->>'order', ''), coalesce(o.data->>'reference', ''),
  coalesce((o.data->>'amount')::double precision, 0),
  coalesce((o.data->>'expected')::double precision, 0),
  coalesce((o.data->>'at')::timestamptz, now())
FROM objects o
WHERE o.kind = 'bank-review' AND EXISTS (SELECT 1 FROM payment_intents i WHERE i.id = o.id)
ON CONFLICT (id) DO NOTHING;

INSERT INTO travel_estimates(id, from_zone, to_zone, minutes)
SELECT o.id, coalesce(o.data->>'from', ''), coalesce(o.data->>'to', ''),
  coalesce((o.data->>'minutes')::double precision, 0)
FROM objects o WHERE o.kind = 'travel'
ON CONFLICT (id) DO NOTHING;

INSERT INTO stall_people(id, stall_id, name, role)
SELECT coalesce(nullif(o.data->>'id', ''), o.id),
  coalesce(o.data->>'stall', ''), coalesce(o.data->>'name', ''), coalesce(o.data->>'role', '')
FROM objects o
WHERE o.kind = 'stall-person' AND EXISTS (SELECT 1 FROM stalls s WHERE s.id = o.data->>'stall')
ON CONFLICT (id) DO NOTHING;

INSERT INTO sync_snapshots(id, data)
SELECT o.id, o.data FROM objects o WHERE o.kind = 'snapshot'
ON CONFLICT (id) DO NOTHING;
