CREATE TABLE IF NOT EXISTS jts_idempotency_keys (
  key text PRIMARY KEY,
  scope text NOT NULL,
  request_hash text NOT NULL,
  response_data jsonb,
  status_code integer,
  expires_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS jts_idempotency_expiry_idx ON jts_idempotency_keys(expires_at);

CREATE TABLE IF NOT EXISTS jts_advisory_locks (
  lock_key text PRIMARY KEY,
  owner_id text NOT NULL,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS jts_backup_manifests (
  id text PRIMARY KEY,
  backup_type text NOT NULL,
  checksum text NOT NULL,
  record_counts jsonb NOT NULL DEFAULT '{}'::jsonb,
  storage_reference text,
  restore_tested_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
