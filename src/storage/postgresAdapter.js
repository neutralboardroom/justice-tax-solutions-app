const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { Pool } = require('pg');
const { createDefaultDb, COLLECTIONS, APP_VERSION } = require('./collections');

const CORE_TABLES = {
  users: 'jts_users',
  cases: 'jts_cases',
  documents: 'jts_documents',
  official_form_sessions: 'jts_form_sessions',
  official_form_draft_artifacts: 'jts_form_artifacts',
  professional_signoffs: 'jts_professional_reviews',
  owner_releases: 'jts_owner_releases',
  quotes: 'jts_quotes',
  payments: 'jts_payments',
  refunds: 'jts_refunds',
  appointment_scheduling_events: 'jts_consultations',
  referrals: 'jts_referrals',
  client_acknowledgments: 'jts_consents',
  engagement_acceptances: 'jts_engagements',
  mfa_credentials: 'jts_mfa_credentials',
  access_logs: 'jts_audit_events',
  events: 'jts_events'
};

function safeIdentifier(value, fallback = 'public') {
  const clean = String(value || '').trim();
  if (!/^[a-z_][a-z0-9_]*$/i.test(clean)) return fallback;
  return clean;
}

function recordTimes(record = {}) {
  return {
    created_at: record.created_at || new Date().toISOString(),
    updated_at: record.updated_at || record.created_at || new Date().toISOString(),
    deleted_at: record.deleted_at || null
  };
}

function extractedColumns(collection, record = {}) {
  const common = recordTimes(record);
  if (collection === 'users') return { ...common, email: record.email || null, role: record.role || null, status: record.staff_status || record.status || null };
  if (collection === 'cases') return { ...common, user_id: record.user_id || null, email: record.email || null, status: record.status || null, pathway: record.pathway || null, assigned_professional_id: record.assigned_professional_id || null };
  if (collection === 'documents') return { ...common, case_id: record.case_id || null, status: record.processing_status || record.status || null, storage_provider: record.storage_provider || null, sha256: record.sha256 || null };
  if (collection === 'official_form_sessions') return { ...common, case_id: record.case_id || null, form_key: record.form_key || null, status: record.status || null };
  if (collection === 'official_form_draft_artifacts') return { ...common, case_id: record.case_id || null, form_key: record.form_key || null, status: record.release_status || record.status || null };
  if (collection === 'professional_signoffs') return { ...common, case_id: record.case_id || null, artifact_id: record.artifact_id || null, professional_id: record.professional_id || null, status: record.status || null };
  if (collection === 'owner_releases') return { ...common, case_id: record.case_id || null, artifact_id: record.artifact_id || null, status: record.status || null };
  if (collection === 'quotes') return { ...common, case_id: record.case_id || null, user_id: record.user_id || null, status: record.status || null, amount_cents: Number(record.amount_total_cents || 0) };
  if (collection === 'payments') return { ...common, case_id: record.case_id || null, status: record.status || null, amount_cents: Number(record.amount_total_cents || 0), provider_id: record.stripe_checkout_session_id || record.provider_id || null };
  if (collection === 'refunds') return { ...common, payment_id: record.payment_id || null, status: record.status || null, amount_cents: Number(record.amount_cents || record.amount_total_cents || 0) };
  if (collection === 'appointment_scheduling_events') return { ...common, case_id: record.case_id || null, professional_id: record.professional_id || null, status: record.status || null, starts_at: record.start_time || record.starts_at || null };
  if (collection === 'referrals') return { ...common, code: record.code || record.referral_code || null, user_id: record.user_id || null, status: record.status || null };
  if (collection === 'client_acknowledgments') return { ...common, case_id: record.case_id || null, user_id: record.user_id || null, consent_type: record.consent_type || record.type || null, status: record.status || null };
  if (collection === 'engagement_acceptances') return { ...common, case_id: record.case_id || null, user_id: record.user_id || null, template_key: record.template_key || null, status: record.status || null };
  if (collection === 'mfa_credentials') return { ...common, user_id: record.user_id || null, status: record.status || null, method: record.method || 'totp' };
  if (collection === 'access_logs') return { ...common, action: record.action || null, actor_user_id: record.actor_user_id || null };
  if (collection === 'events') return { ...common, event_type: record.type || null, actor_user_id: record.actor_user_id || null };
  return common;
}

class PostgresAdapter {
  constructor({ connectionString, schema = process.env.POSTGRES_SCHEMA || 'public', pool = null, migrationsDir = path.join(__dirname, '..', '..', 'db', 'migrations') } = {}) {
    if (!pool && !connectionString) throw new Error('DATABASE_URL is required for PostgreSQL persistence.');
    this.schema = safeIdentifier(schema);
    this.pool = pool || new Pool({ connectionString, max: Number(process.env.POSTGRES_POOL_MAX || 10), idleTimeoutMillis: Number(process.env.POSTGRES_IDLE_TIMEOUT_MS || 30000), connectionTimeoutMillis: Number(process.env.POSTGRES_CONNECT_TIMEOUT_MS || 10000), ssl: process.env.POSTGRES_SSL === 'false' ? false : (process.env.NODE_ENV === 'production' ? { rejectUnauthorized: process.env.POSTGRES_SSL_REJECT_UNAUTHORIZED !== 'false' } : undefined) });
    this.migrationsDir = migrationsDir;
    this.mode = 'postgres';
  }

  async query(client, sql, params = []) { return client.query(sql, params); }

  async initialize({ autoMigrate = String(process.env.POSTGRES_AUTO_MIGRATE || '').toLowerCase() === 'true' } = {}) {
    const client = await this.pool.connect();
    try {
      await client.query(`CREATE SCHEMA IF NOT EXISTS ${this.schema}`);
      await client.query(`SET search_path TO ${this.schema}, public`);
      await client.query('CREATE TABLE IF NOT EXISTS jts_schema_migrations (version text primary key, checksum text not null, applied_at timestamptz not null default now())');
    } finally { client.release(); }
    const status = await this.migrationStatus();
    if (status.pending.length && autoMigrate) await this.runMigrations();
    const after = await this.migrationStatus();
    if (after.pending.length) throw new Error(`PostgreSQL migrations are pending: ${after.pending.join(', ')}. Set POSTGRES_AUTO_MIGRATE=true for a controlled deployment or run npm run db:migrate.`);
    return this.loadAll();
  }

  migrationFiles() {
    if (!fs.existsSync(this.migrationsDir)) return [];
    return fs.readdirSync(this.migrationsDir).filter((name) => /^\d+.*\.sql$/i.test(name)).sort().map((name) => ({ name, path: path.join(this.migrationsDir, name), sql: fs.readFileSync(path.join(this.migrationsDir, name), 'utf8') }));
  }

  async migrationStatus() {
    const files = this.migrationFiles();
    const client = await this.pool.connect();
    try {
      await client.query(`CREATE SCHEMA IF NOT EXISTS ${this.schema}`);
      await client.query(`SET search_path TO ${this.schema}, public`);
      await client.query('CREATE TABLE IF NOT EXISTS jts_schema_migrations (version text primary key, checksum text not null, applied_at timestamptz not null default now())');
      const result = await client.query('SELECT version, checksum, applied_at FROM jts_schema_migrations ORDER BY version');
      const appliedMap = new Map(result.rows.map((row) => [row.version, row]));
      const pending = [];
      const drift = [];
      for (const file of files) {
        const checksum = crypto.createHash('sha256').update(file.sql).digest('hex');
        const applied = appliedMap.get(file.name);
        if (!applied) pending.push(file.name);
        else if (applied.checksum !== checksum) drift.push(file.name);
      }
      return { adapter: 'postgres', schema: this.schema, applied: result.rows.map((row) => row.version), pending, drift, current: pending.length === 0 && drift.length === 0 };
    } finally { client.release(); }
  }

  async runMigrations() {
    const status = await this.migrationStatus();
    if (status.drift.length) throw new Error(`Applied migration checksum drift detected: ${status.drift.join(', ')}`);
    for (const file of this.migrationFiles().filter((item) => status.pending.includes(item.name))) {
      const client = await this.pool.connect();
      try {
        await client.query('BEGIN');
        await client.query(`SET LOCAL search_path TO ${this.schema}, public`);
        await client.query(file.sql);
        const checksum = crypto.createHash('sha256').update(file.sql).digest('hex');
        await client.query('INSERT INTO jts_schema_migrations(version, checksum) VALUES($1,$2)', [file.name, checksum]);
        await client.query('COMMIT');
      } catch (error) {
        await client.query('ROLLBACK');
        throw new Error(`Migration ${file.name} failed: ${error.message}`);
      } finally { client.release(); }
    }
    return this.migrationStatus();
  }

  async loadCollection(client, collection) {
    const table = CORE_TABLES[collection];
    if (table) {
      const result = await client.query(`SELECT record_data FROM ${table} ORDER BY created_at DESC`);
      return result.rows.map((row) => row.record_data);
    }
    const result = await client.query('SELECT record_data FROM jts_records WHERE collection = $1 ORDER BY created_at DESC', [collection]);
    return result.rows.map((row) => row.record_data);
  }

  async loadAll() {
    const db = createDefaultDb();
    const client = await this.pool.connect();
    try {
      await client.query(`SET search_path TO ${this.schema}, public`);
      for (const collection of COLLECTIONS) db[collection] = await this.loadCollection(client, collection);
      db.meta = { ...db.meta, version: APP_VERSION, adapter: 'postgres', loaded_at: new Date().toISOString() };
      return db;
    } finally { client.release(); }
  }

  async upsertCore(client, collection, record) {
    const table = CORE_TABLES[collection];
    const extracted = extractedColumns(collection, record);
    const keys = ['id','record_data', ...Object.keys(extracted)];
    const values = [record.id, record, ...Object.values(extracted)];
    const placeholders = keys.map((_, index) => `$${index + 1}`).join(',');
    const updates = keys.filter((key) => key !== 'id' && key !== 'created_at').map((key) => `${key}=EXCLUDED.${key}`).join(',');
    await client.query(`INSERT INTO ${table} (${keys.join(',')}) VALUES (${placeholders}) ON CONFLICT (id) DO UPDATE SET ${updates}`, values);
  }

  async upsertGeneric(client, collection, record) {
    const times = recordTimes(record);
    await client.query(
      'INSERT INTO jts_records(collection,id,record_data,created_at,updated_at,deleted_at) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(collection,id) DO UPDATE SET record_data=EXCLUDED.record_data, updated_at=EXCLUDED.updated_at, deleted_at=EXCLUDED.deleted_at',
      [collection, record.id, record, times.created_at, times.updated_at, times.deleted_at]
    );
  }

  async applyOperations(operations = []) {
    if (!operations.length) return { applied: 0 };
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(`SET LOCAL search_path TO ${this.schema}, public`);
      for (const op of operations) {
        const table = CORE_TABLES[op.collection];
        if (op.type === 'remove') {
          if (table) await client.query(`DELETE FROM ${table} WHERE id=$1`, [op.id]);
          else await client.query('DELETE FROM jts_records WHERE collection=$1 AND id=$2', [op.collection, op.id]);
        } else if (table) await this.upsertCore(client, op.collection, op.record);
        else await this.upsertGeneric(client, op.collection, op.record);
      }
      await client.query('COMMIT');
      return { applied: operations.length };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally { client.release(); }
  }

  async health() {
    const started = Date.now();
    try {
      const result = await this.pool.query(`SELECT current_database() AS database, now() AS server_time, (SELECT count(*)::int FROM ${this.schema}.jts_schema_migrations) AS migration_count`);
      const status = await this.migrationStatus();
      return { ok: status.current, adapter: 'postgres', schema: this.schema, latency_ms: Date.now() - started, ...result.rows[0], migrations: status };
    } catch (error) {
      return { ok: false, adapter: 'postgres', schema: this.schema, latency_ms: Date.now() - started, error: error.message };
    }
  }

  async exportAll() { return this.loadAll(); }

  async clearAll() {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(`SET LOCAL search_path TO ${this.schema}, public`);
      const tables = Array.from(new Set([...Object.values(CORE_TABLES), 'jts_records']));
      for (const table of tables) await client.query(`DELETE FROM ${table}`);
      await client.query('COMMIT');
      return { cleared_tables: tables.length };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally { client.release(); }
  }

  async importAll(db = {}, { replace = false } = {}) {
    if (replace) await this.clearAll();
    const operations = [];
    for (const collection of COLLECTIONS) for (const record of Array.isArray(db[collection]) ? db[collection] : []) operations.push({ type: 'insert', collection, record });
    await this.applyOperations(operations);
    return { imported: operations.length };
  }

  async close() { await this.pool.end(); }
}

module.exports = { PostgresAdapter, CORE_TABLES, safeIdentifier, extractedColumns };
