-- Phase 8: operational runtime heartbeat. This table stores only the latest
-- worker heartbeat and does not replace or modify legacy objects rows.
CREATE TABLE IF NOT EXISTS service_heartbeats (
  name text PRIMARY KEY,
  seen_at timestamptz NOT NULL,
  detail jsonb NOT NULL DEFAULT '{}'::jsonb
);
