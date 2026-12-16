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

-- Stall POS. The launcher applies this file as one transaction before serving requests.
CREATE TABLE IF NOT EXISTS stall_pos_customers (
  id uuid PRIMARY KEY,
  stall_id text NOT NULL,
  mobile text NOT NULL CHECK (mobile ~ '^09[0-9]{9}$'),
  full_name text NOT NULL CHECK (char_length(full_name) BETWEEN 3 AND 100),
  UNIQUE (stall_id, mobile)
);
CREATE TABLE IF NOT EXISTS stall_pos_sales (
  id uuid PRIMARY KEY,
  stall_id text NOT NULL,
  business_day date NOT NULL,
  daily_number integer NOT NULL CHECK (daily_number BETWEEN 1 AND 9999),
  code text NOT NULL UNIQUE,
  customer_id uuid REFERENCES stall_pos_customers(id),
  created_at timestamptz NOT NULL,
  total bigint NOT NULL CHECK (total BETWEEN 0 AND 10000000000),
  digest text NOT NULL,
  receipt jsonb NOT NULL,
  UNIQUE (stall_id, business_day, daily_number)
);
CREATE INDEX IF NOT EXISTS stall_pos_sales_history ON stall_pos_sales (stall_id, created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS stall_pos_sales_customer ON stall_pos_sales (customer_id, stall_id);
CREATE TABLE IF NOT EXISTS stall_pos_receipts_payment (
  sale_id uuid NOT NULL REFERENCES stall_pos_sales(id),
  request_key uuid NOT NULL,
  cash bigint NOT NULL CHECK (cash BETWEEN 0 AND 10000000000),
  card bigint NOT NULL CHECK (card BETWEEN 0 AND 10000000000),
  operator text NOT NULL,
  received_at timestamptz NOT NULL DEFAULT now(),
  CHECK (cash + card BETWEEN 1 AND 10000000000),
  PRIMARY KEY (sale_id, request_key)
);

CREATE TABLE IF NOT EXISTS stall_pos_sessions (
  id uuid PRIMARY KEY,
  stall_id text NOT NULL,
  business_day date NOT NULL,
  opened_at timestamptz NOT NULL,
  opened_by text NOT NULL,
  opening_cash bigint NOT NULL CHECK (opening_cash BETWEEN 0 AND 10000000000),
  closed_at timestamptz,
  closed_by text,
  settlement jsonb,
  UNIQUE (id, stall_id, business_day),
  CHECK ((closed_at IS NULL AND closed_by IS NULL AND settlement IS NULL) OR
         (closed_at IS NOT NULL AND closed_by IS NOT NULL AND settlement IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS stall_pos_session_history ON stall_pos_sessions(stall_id, closed_at DESC) WHERE closed_at IS NOT NULL;
ALTER TABLE stall_pos_sales ADD COLUMN IF NOT EXISTS session_id uuid;
ALTER TABLE stall_pos_sales DROP CONSTRAINT IF EXISTS stall_pos_sales_stall_id_business_day_daily_number_key;
CREATE UNIQUE INDEX IF NOT EXISTS stall_pos_legacy_numbers ON stall_pos_sales(stall_id,business_day,daily_number) WHERE session_id IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS stall_pos_session_numbers ON stall_pos_sales(session_id,daily_number) WHERE session_id IS NOT NULL;
ALTER TABLE stall_pos_receipts_payment ADD COLUMN IF NOT EXISTS session_id uuid REFERENCES stall_pos_sessions(id);
CREATE INDEX IF NOT EXISTS stall_pos_payment_session ON stall_pos_receipts_payment(session_id) WHERE session_id IS NOT NULL;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='stall_pos_sales'::regclass AND conname='stall_pos_sale_session_fk') THEN
    ALTER TABLE stall_pos_sales ADD CONSTRAINT stall_pos_sale_session_fk FOREIGN KEY (session_id,stall_id,business_day)
      REFERENCES stall_pos_sessions(id,stall_id,business_day);
  END IF;
END $$;

-- Preserve v1 records; the copy is idempotent, and the source is never deleted.
LOCK TABLE stall_pos_sales IN SHARE ROW EXCLUSIVE MODE;
WITH legacy AS (
  SELECT o.id::uuid AS id, substr(o.kind, length('stall-pos-receipt:')+1) AS stall_id,
         (o.data->>'created')::timestamptz AS created_at, o.data->>'digest' AS digest, o.data->'receipt' AS receipt
  FROM objects o
  WHERE o.kind LIKE 'stall-pos-receipt:%'
    AND NOT EXISTS (SELECT 1 FROM stall_pos_sales s WHERE s.id=o.id::uuid)
), dated AS (
  SELECT *, (created_at AT TIME ZONE 'Asia/Tehran')::date AS business_day,
    regexp_replace(regexp_replace(translate(receipt->>'phone','۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩','01234567890123456789'),
      '[[:space:]-]', '', 'g'), '^(\+98|0098|98)(9[0-9]{9})$', '0\2') AS mobile
  FROM legacy
), added AS (
  INSERT INTO stall_pos_sales(id,stall_id,business_day,daily_number,code,created_at,total,digest,receipt)
  SELECT d.id,d.stall_id,d.business_day,
    COALESCE((SELECT max(s.daily_number) FROM stall_pos_sales s WHERE s.stall_id=d.stall_id AND s.business_day=d.business_day AND s.session_id IS NULL),0)
    + row_number() OVER (PARTITION BY d.stall_id,d.business_day ORDER BY d.created_at,d.id),
    d.receipt->>'code',d.created_at,(d.receipt->>'total')::bigint,d.digest,
    CASE WHEN d.receipt->>'mode'='phone' THEN d.receipt || jsonb_build_object('fulfillment','delivery','phone',
      CASE WHEN d.mobile ~ '^09[0-9]{9}$' THEN d.mobile ELSE d.receipt->>'phone' END) ELSE d.receipt END
  FROM dated d RETURNING id,created_at,receipt
)
INSERT INTO stall_pos_receipts_payment(sale_id,request_key,cash,card,operator,received_at)
SELECT id,id,(receipt->>'cash')::bigint,(receipt->>'card')::bigint,receipt->>'operator',created_at FROM added
WHERE (receipt->>'cash')::bigint + (receipt->>'card')::bigint > 0;

-- A cashier account is deliberately not a stall administrator. Preserve all old shifts.
CREATE TABLE IF NOT EXISTS stall_pos_cashiers (
  account_id text PRIMARY KEY REFERENCES accounts(id),
  stall_id text NOT NULL,
  active boolean NOT NULL DEFAULT true,
  can_adjust boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS stall_pos_cashiers_stall ON stall_pos_cashiers(stall_id,account_id);
CREATE UNIQUE INDEX IF NOT EXISTS stall_pos_one_open_per_operator ON stall_pos_sessions(stall_id,opened_by) WHERE closed_at IS NULL;
DROP INDEX IF EXISTS stall_pos_one_open_session;
