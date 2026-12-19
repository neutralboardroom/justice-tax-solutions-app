CREATE TABLE IF NOT EXISTS jts_records (
  collection text NOT NULL,
  id text NOT NULL,
  record_data jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  PRIMARY KEY(collection,id)
);

CREATE TABLE IF NOT EXISTS jts_users (
  id text PRIMARY KEY,
  record_data jsonb NOT NULL DEFAULT '{}'::jsonb,
  email text,
  role text,
  status text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);
CREATE UNIQUE INDEX IF NOT EXISTS jts_users_email_active_unique ON jts_users(lower(email)) WHERE deleted_at IS NULL AND email IS NOT NULL;

CREATE TABLE IF NOT EXISTS jts_cases (
  id text PRIMARY KEY,
  record_data jsonb NOT NULL DEFAULT '{}'::jsonb,
  user_id text,
  email text,
  status text,
  pathway text,
  assigned_professional_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);

CREATE TABLE IF NOT EXISTS jts_documents (
  id text PRIMARY KEY,
  record_data jsonb NOT NULL DEFAULT '{}'::jsonb,
  case_id text,
  status text,
  storage_provider text,
  sha256 text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);

CREATE TABLE IF NOT EXISTS jts_form_sessions (
  id text PRIMARY KEY,
  record_data jsonb NOT NULL DEFAULT '{}'::jsonb,
  case_id text,
  form_key text,
  status text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);

CREATE TABLE IF NOT EXISTS jts_form_artifacts (
  id text PRIMARY KEY,
  record_data jsonb NOT NULL DEFAULT '{}'::jsonb,
  case_id text,
  form_key text,
  status text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);

CREATE TABLE IF NOT EXISTS jts_professional_reviews (
  id text PRIMARY KEY,
  record_data jsonb NOT NULL DEFAULT '{}'::jsonb,
  case_id text,
  artifact_id text,
  professional_id text,
  status text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);

CREATE TABLE IF NOT EXISTS jts_owner_releases (
  id text PRIMARY KEY,
  record_data jsonb NOT NULL DEFAULT '{}'::jsonb,
  case_id text,
  artifact_id text,
  status text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);

CREATE TABLE IF NOT EXISTS jts_quotes (
  id text PRIMARY KEY,
  record_data jsonb NOT NULL DEFAULT '{}'::jsonb,
  case_id text,
  user_id text,
  status text,
  amount_cents bigint NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);

CREATE TABLE IF NOT EXISTS jts_payments (
  id text PRIMARY KEY,
  record_data jsonb NOT NULL DEFAULT '{}'::jsonb,
  case_id text,
  status text,
  amount_cents bigint NOT NULL DEFAULT 0,
  provider_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);
CREATE UNIQUE INDEX IF NOT EXISTS jts_payments_provider_id_unique ON jts_payments(provider_id) WHERE provider_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS jts_refunds (
  id text PRIMARY KEY,
  record_data jsonb NOT NULL DEFAULT '{}'::jsonb,
  payment_id text,
  status text,
  amount_cents bigint NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);

CREATE TABLE IF NOT EXISTS jts_consultations (
  id text PRIMARY KEY,
  record_data jsonb NOT NULL DEFAULT '{}'::jsonb,
  case_id text,
  professional_id text,
  status text,
  starts_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);

CREATE TABLE IF NOT EXISTS jts_referrals (
  id text PRIMARY KEY,
  record_data jsonb NOT NULL DEFAULT '{}'::jsonb,
  code text,
  user_id text,
  status text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);
CREATE UNIQUE INDEX IF NOT EXISTS jts_referrals_code_active_unique ON jts_referrals(upper(code)) WHERE deleted_at IS NULL AND code IS NOT NULL;

CREATE TABLE IF NOT EXISTS jts_consents (
  id text PRIMARY KEY,
  record_data jsonb NOT NULL DEFAULT '{}'::jsonb,
  case_id text,
  user_id text,
  consent_type text,
  status text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);

CREATE TABLE IF NOT EXISTS jts_engagements (
  id text PRIMARY KEY,
  record_data jsonb NOT NULL DEFAULT '{}'::jsonb,
  case_id text,
  user_id text,
  template_key text,
  status text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);

CREATE TABLE IF NOT EXISTS jts_mfa_credentials (
  id text PRIMARY KEY,
  record_data jsonb NOT NULL DEFAULT '{}'::jsonb,
  user_id text,
  status text,
  method text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);
CREATE UNIQUE INDEX IF NOT EXISTS jts_mfa_user_active_unique ON jts_mfa_credentials(user_id) WHERE deleted_at IS NULL;

CREATE TABLE IF NOT EXISTS jts_audit_events (
  id text PRIMARY KEY,
  record_data jsonb NOT NULL DEFAULT '{}'::jsonb,
  action text,
  actor_user_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);

CREATE TABLE IF NOT EXISTS jts_events (
  id text PRIMARY KEY,
  record_data jsonb NOT NULL DEFAULT '{}'::jsonb,
  event_type text,
  actor_user_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);
