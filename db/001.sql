CREATE TABLE IF NOT EXISTS objects(kind text NOT NULL,id text NOT NULL,data jsonb NOT NULL,PRIMARY KEY(kind,id));
CREATE UNIQUE INDEX IF NOT EXISTS current_stall_slot ON objects (((data->>'slot')::integer)) WHERE kind='stall' AND data->>'archivedAt' IS NULL AND data->>'slot' IS NOT NULL;
CREATE TABLE IF NOT EXISTS dishes(id text PRIMARY KEY,normalized text NOT NULL UNIQUE,data jsonb NOT NULL);
CREATE TABLE IF NOT EXISTS orders(id uuid PRIMARY KEY, code text NOT NULL UNIQUE, token_hash text UNIQUE NOT NULL, phone text NOT NULL, request_key uuid NOT NULL UNIQUE, rev int NOT NULL, data jsonb NOT NULL);
CREATE INDEX IF NOT EXISTS orders_phone ON orders(phone);
-- Keep legacy orders unchanged; uniqueness applies to issued tracking codes only.
CREATE UNIQUE INDEX IF NOT EXISTS orders_phone_tracking_code_uidx
  ON orders (phone, (data->>'trackingCode')) WHERE data->>'trackingCode' IS NOT NULL;
CREATE TABLE IF NOT EXISTS accounts(id text PRIMARY KEY,data jsonb NOT NULL,password_hash text);
CREATE TABLE IF NOT EXISTS sessions(hash text PRIMARY KEY,actor text REFERENCES accounts(id),expires timestamptz NOT NULL);
CREATE TABLE IF NOT EXISTS attempts(key text PRIMARY KEY,count int NOT NULL,until_at timestamptz NOT NULL);
CREATE TABLE IF NOT EXISTS events(seq bigserial PRIMARY KEY,id uuid UNIQUE NOT NULL,kind text NOT NULL,entity text NOT NULL,version int NOT NULL,data jsonb NOT NULL,at timestamptz DEFAULT now(), UNIQUE(kind,entity,version));
CREATE TABLE IF NOT EXISTS inbox(id uuid PRIMARY KEY,kind text NOT NULL,entity text NOT NULL,version int NOT NULL,data jsonb NOT NULL, UNIQUE(kind,entity,version));
CREATE TABLE IF NOT EXISTS payment_refs(method text NOT NULL,ref text NOT NULL,order_id uuid NOT NULL,PRIMARY KEY(method,ref));
CREATE TABLE IF NOT EXISTS reminders(id text PRIMARY KEY,attempt int NOT NULL,at timestamptz NOT NULL);
CREATE TABLE IF NOT EXISTS notices(id bigserial PRIMARY KEY,recipient text NOT NULL,message text NOT NULL,at timestamptz DEFAULT now());
CREATE TABLE IF NOT EXISTS sync_state(peer text PRIMARY KEY,seq bigint NOT NULL,at timestamptz DEFAULT now());
