-- Phase 3: move access/security and kiosk/address documents from objects into
-- relational tables. Legacy rows in objects stay untouched until the final
-- cutover. Timestamps are written as UTC timestamptz values (legacy date-only
-- strings are treated as UTC midnight, matching JavaScript Date parsing).

CREATE TABLE IF NOT EXISTS restrictions (
  phone text PRIMARY KEY,
  active boolean NOT NULL DEFAULT false,
  reason text NOT NULL DEFAULT '',
  by_name text NOT NULL DEFAULT '',
  order_code text
);

CREATE TABLE IF NOT EXISTS otp_codes (
  key text PRIMARY KEY,
  digest text NOT NULL,
  until bigint NOT NULL,
  scope text,
  role text,
  account_id text
);

CREATE TABLE IF NOT EXISTS courier_shifts (
  id text PRIMARY KEY,
  active boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL,
  lat double precision,
  lng double precision,
  accuracy double precision,
  location_at timestamptz
);

CREATE TABLE IF NOT EXISTS kiosk_devices (
  id text PRIMARY KEY,
  label text NOT NULL DEFAULT '',
  created_at timestamptz,
  expires_at timestamptz,
  token_hash text,
  revoked boolean NOT NULL DEFAULT false,
  code_hint text
);

CREATE TABLE IF NOT EXISTS kiosk_pairs (
  code_hash text PRIMARY KEY,
  device_id text NOT NULL REFERENCES kiosk_devices(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS kiosk_pairs_device
  ON kiosk_pairs (device_id);

CREATE TABLE IF NOT EXISTS customer_addresses (
  account_id text NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  id text NOT NULL,
  position integer NOT NULL CHECK (position >= 0),
  label text NOT NULL,
  address text NOT NULL,
  lat double precision NOT NULL,
  lng double precision NOT NULL,
  PRIMARY KEY (account_id, id)
);

CREATE INDEX IF NOT EXISTS customer_addresses_order
  ON customer_addresses (account_id, position);

CREATE TABLE IF NOT EXISTS stall_pos_customer_addresses (
  customer_id uuid NOT NULL REFERENCES stall_pos_customers(id) ON DELETE CASCADE,
  id text NOT NULL,
  position integer NOT NULL CHECK (position >= 0),
  label text NOT NULL,
  zone text NOT NULL,
  address text NOT NULL,
  delivery_note text NOT NULL DEFAULT '',
  preferred boolean NOT NULL DEFAULT false,
  deleted_at timestamptz,
  PRIMARY KEY (customer_id, id)
);

CREATE INDEX IF NOT EXISTS stall_pos_customer_addresses_order
  ON stall_pos_customer_addresses (customer_id, position);

-- Copy existing documents.

INSERT INTO restrictions(phone, active, reason, by_name, order_code)
SELECT
  o.id,
  coalesce((o.data->>'active')::boolean, false),
  coalesce(o.data->>'reason', ''),
  coalesce(o.data->>'by', ''),
  o.data->>'order'
FROM objects o
WHERE o.kind = 'restriction'
ON CONFLICT (phone) DO NOTHING;

INSERT INTO otp_codes(key, digest, until, scope, role, account_id)
SELECT
  o.id,
  coalesce(o.data->>'digest', ''),
  coalesce((o.data->>'until')::bigint, 0),
  nullif(o.data->>'scope', ''),
  nullif(o.data->>'role', ''),
  nullif(o.data->>'accountId', '')
FROM objects o
WHERE o.kind = 'otp'
ON CONFLICT (key) DO NOTHING;

INSERT INTO courier_shifts(id, active, updated_at, lat, lng, accuracy, location_at)
SELECT
  o.id,
  coalesce((o.data->>'active')::boolean, false),
  CASE
    WHEN coalesce(o.data->>'updated', '') = '' THEN now()
    WHEN o.data->>'updated' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' THEN (o.data->>'updated' || 'T00:00:00Z')::timestamptz
    ELSE (o.data->>'updated')::timestamptz
  END,
  CASE WHEN jsonb_typeof(o.data->'location') = 'object' THEN (o.data->'location'->>'lat')::double precision END,
  CASE WHEN jsonb_typeof(o.data->'location') = 'object' THEN (o.data->'location'->>'lng')::double precision END,
  CASE WHEN jsonb_typeof(o.data->'location') = 'object' THEN (o.data->'location'->>'accuracy')::double precision END,
  CASE
    WHEN jsonb_typeof(o.data->'location') <> 'object' THEN NULL
    WHEN coalesce(o.data->'location'->>'at', '') = '' THEN NULL
    WHEN o.data->'location'->>'at' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' THEN (o.data->'location'->>'at' || 'T00:00:00Z')::timestamptz
    ELSE (o.data->'location'->>'at')::timestamptz
  END
FROM objects o
WHERE o.kind = 'shift'
ON CONFLICT (id) DO NOTHING;

INSERT INTO kiosk_devices(id, label, created_at, expires_at, token_hash, revoked, code_hint)
SELECT
  o.id,
  coalesce(o.data->>'label', ''),
  CASE
    WHEN coalesce(o.data->>'created', '') = '' THEN NULL
    WHEN o.data->>'created' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' THEN (o.data->>'created' || 'T00:00:00Z')::timestamptz
    ELSE (o.data->>'created')::timestamptz
  END,
  CASE
    WHEN coalesce(o.data->>'expires', '') = '' THEN NULL
    WHEN o.data->>'expires' ~ '^[0-9]+([.][0-9]+)?$' THEN to_timestamp((o.data->>'expires')::double precision / 1000)
    WHEN o.data->>'expires' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' THEN (o.data->>'expires' || 'T00:00:00Z')::timestamptz
    ELSE (o.data->>'expires')::timestamptz
  END,
  nullif(o.data->>'tokenHash', ''),
  coalesce((o.data->>'revoked')::boolean, false),
  nullif(o.data->>'codeHint', '')
FROM objects o
WHERE o.kind = 'kiosk-device'
ON CONFLICT (id) DO NOTHING;

INSERT INTO kiosk_pairs(code_hash, device_id)
SELECT o.id, o.data->>'id'
FROM objects o
JOIN kiosk_devices d ON d.id = o.data->>'id'
WHERE o.kind = 'kiosk-pair'
ON CONFLICT (code_hash) DO NOTHING;

INSERT INTO customer_addresses(account_id, id, position, label, address, lat, lng)
SELECT
  o.id,
  e.value->>'id',
  (e.ordinality - 1)::integer,
  coalesce(e.value->>'label', ''),
  coalesce(e.value->>'address', ''),
  (e.value->'point'->>'lat')::double precision,
  (e.value->'point'->>'lng')::double precision
FROM objects o
CROSS JOIN LATERAL jsonb_array_elements(
  CASE WHEN jsonb_typeof(o.data) = 'array' THEN o.data ELSE '[]'::jsonb END
) WITH ORDINALITY AS e(value, ordinality)
WHERE o.kind = 'customer-addresses'
ON CONFLICT (account_id, id) DO NOTHING;

INSERT INTO stall_pos_customer_addresses(customer_id, id, position, label, zone, address, delivery_note, preferred, deleted_at)
SELECT
  o.id::uuid,
  e.value->>'id',
  (e.ordinality - 1)::integer,
  coalesce(e.value->>'label', ''),
  coalesce(e.value->>'zone', ''),
  coalesce(e.value->>'address', ''),
  coalesce(e.value->>'deliveryNote', ''),
  coalesce((e.value->>'preferred')::boolean, false),
  CASE
    WHEN coalesce(e.value->>'deletedAt', '') = '' THEN NULL
    WHEN e.value->>'deletedAt' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' THEN (e.value->>'deletedAt' || 'T00:00:00Z')::timestamptz
    ELSE (e.value->>'deletedAt')::timestamptz
  END
FROM objects o
CROSS JOIN LATERAL jsonb_array_elements(
  CASE WHEN jsonb_typeof(o.data) = 'array' THEN o.data ELSE '[]'::jsonb END
) WITH ORDINALITY AS e(value, ordinality)
WHERE o.kind = 'stall-pos-customer-addresses'
ON CONFLICT (customer_id, id) DO NOTHING;
