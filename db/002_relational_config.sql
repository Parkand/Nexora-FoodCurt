-- Phase 1 of converting the multi-type objects store into relational tables.
-- Covers application configuration and simple singleton/collection documents.
-- Every statement is idempotent; scripts/migrate.ts also records each applied file.

CREATE TABLE IF NOT EXISTS app_meta (
  key text PRIMARY KEY,
  value jsonb NOT NULL
);

CREATE TABLE IF NOT EXISTS app_settings (
  id text PRIMARY KEY CHECK (id = 'main'),
  seconds integer NOT NULL CHECK (seconds >= 5),
  tries integer NOT NULL CHECK (tries > 0),
  sms integer NOT NULL CHECK (sms >= 0),
  threshold integer NOT NULL CHECK (threshold BETWEEN 1 AND 5),
  capacity integer NOT NULL CHECK (capacity > 0)
);

CREATE TABLE IF NOT EXISTS app_settings_zones (
  settings_id text NOT NULL REFERENCES app_settings(id) ON DELETE CASCADE,
  position integer NOT NULL CHECK (position >= 0),
  name text NOT NULL,
  fee bigint NOT NULL CHECK (fee >= 0),
  PRIMARY KEY (settings_id, position)
);

CREATE TABLE IF NOT EXISTS floors (
  id text PRIMARY KEY,
  capacity integer NOT NULL CHECK (capacity >= 0)
);

CREATE TABLE IF NOT EXISTS delivery_tariffs (
  id text PRIMARY KEY,
  rate bigint NOT NULL CHECK (rate BETWEEN 1 AND 100000000),
  max_km integer NOT NULL CHECK (max_km BETWEEN 1 AND 1000)
);

CREATE TABLE IF NOT EXISTS foodcourt_origins (
  id text PRIMARY KEY,
  lat double precision NOT NULL CHECK (lat BETWEEN -90 AND 90),
  lng double precision NOT NULL CHECK (lng BETWEEN -180 AND 180)
);

CREATE TABLE IF NOT EXISTS transfer_cards (
  id text PRIMARY KEY,
  number text NOT NULL CHECK (number ~ '^[0-9]{16}$')
);

CREATE TABLE IF NOT EXISTS channel_payment_settings (
  channel text NOT NULL CHECK (channel IN ('site', 'kiosk')),
  method text NOT NULL CHECK (method IN ('gateway', 'transfer', 'cashier')),
  enabled boolean NOT NULL,
  PRIMARY KEY (channel, method)
);

CREATE TABLE IF NOT EXISTS order_policies (
  id text PRIMARY KEY,
  expiry_minutes integer NOT NULL CHECK (expiry_minutes >= 0)
);

CREATE TABLE IF NOT EXISTS report_routes (
  from_role text NOT NULL CHECK (from_role IN
    ('manager', 'operations', 'finance', 'courier', 'stall', 'service', 'hygiene', 'tower')),
  to_role text NOT NULL CHECK (to_role IN
    ('manager', 'operations', 'finance', 'courier', 'stall', 'service', 'hygiene', 'tower')),
  position integer NOT NULL CHECK (position >= 0),
  PRIMARY KEY (from_role, to_role)
);

-- Copy existing documents. Run once (guarded by schema_migrations); conflicts keep newer rows.

INSERT INTO app_meta(key, value)
SELECT id, data FROM objects WHERE kind = 'seed'
ON CONFLICT (key) DO NOTHING;

INSERT INTO app_settings(id, seconds, tries, sms, threshold, capacity)
SELECT id,
  (data->>'seconds')::integer,
  (data->>'tries')::integer,
  (data->>'sms')::integer,
  (data->>'threshold')::integer,
  (data->>'capacity')::integer
FROM objects
WHERE kind = 'settings' AND id = 'main'
ON CONFLICT (id) DO NOTHING;

INSERT INTO app_settings_zones(settings_id, position, name, fee)
SELECT o.id, (z.ordinality - 1)::integer, z.zone->>'name', (z.zone->>'fee')::bigint
FROM objects o
CROSS JOIN LATERAL jsonb_array_elements(o.data->'zones') WITH ORDINALITY AS z(zone, ordinality)
WHERE o.kind = 'settings' AND o.id = 'main'
ON CONFLICT (settings_id, position) DO NOTHING;

INSERT INTO floors(id, capacity)
SELECT id, (data->>'capacity')::integer
FROM objects
WHERE kind = 'floor'
ON CONFLICT (id) DO NOTHING;

INSERT INTO delivery_tariffs(id, rate, max_km)
SELECT id, (data->>'rate')::bigint, (data->>'maxKm')::integer
FROM objects
WHERE kind = 'delivery-tariff'
ON CONFLICT (id) DO NOTHING;

INSERT INTO foodcourt_origins(id, lat, lng)
SELECT id, (data->>'lat')::double precision, (data->>'lng')::double precision
FROM objects
WHERE kind = 'foodcourt-origin'
ON CONFLICT (id) DO NOTHING;

INSERT INTO transfer_cards(id, number)
SELECT id, data->>'number'
FROM objects
WHERE kind = 'transfer-card'
ON CONFLICT (id) DO NOTHING;

INSERT INTO channel_payment_settings(channel, method, enabled)
SELECT channel.channel, ch.method, (ch.value #>> '{}')::boolean
FROM objects o
CROSS JOIN LATERAL jsonb_each(o.data) AS channel(channel, methods)
CROSS JOIN LATERAL jsonb_each(channel.methods) AS ch(method, value)
WHERE o.kind = 'channel-payments'
ON CONFLICT (channel, method) DO NOTHING;

INSERT INTO order_policies(id, expiry_minutes)
SELECT id, (data->>'expiryMinutes')::integer
FROM objects
WHERE kind = 'order-policy'
ON CONFLICT (id) DO NOTHING;

INSERT INTO report_routes(from_role, to_role, position)
SELECT e.from_role, t.to_role, (t.ordinality - 1)::integer
FROM objects o
CROSS JOIN LATERAL jsonb_each(o.data) AS e(from_role, targets)
CROSS JOIN LATERAL jsonb_array_elements_text(e.targets) WITH ORDINALITY AS t(to_role, ordinality)
WHERE o.kind = 'report-policy'
ON CONFLICT (from_role, to_role) DO NOTHING;
