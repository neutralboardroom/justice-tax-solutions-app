#!/usr/bin/env node
require('dotenv').config();
const path = require('path');
const { JsonAdapter } = require('../src/storage/jsonAdapter');
const { PostgresAdapter } = require('../src/storage/postgresAdapter');
const { COLLECTIONS } = require('../src/storage/collections');

async function main() {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required.');
  const dataDir = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
  const json = new JsonAdapter({ dataDir });
  const postgres = new PostgresAdapter({ connectionString: process.env.DATABASE_URL, schema: process.env.POSTGRES_SCHEMA || 'public' });
  try {
    const migrateOnly = process.argv.includes('--migrate-only');
    const source = migrateOnly ? null : await json.initialize();
    await postgres.initialize({ autoMigrate: true });
    if (migrateOnly) {
      const status = await postgres.migrationStatus();
      console.log(JSON.stringify({ ok: status.current, migrate_only: true, migrations: status }, null, 2));
      return;
    }
    if (process.env.POSTGRES_IMPORT_REPLACE === 'true') await postgres.clearAll();
    const operations = [];
    for (const collection of COLLECTIONS) for (const record of source[collection] || []) operations.push({ type: 'insert', collection, record });
    await postgres.applyOperations(operations);
    const target = await postgres.loadAll();
    const mismatches = COLLECTIONS.filter((name) => (source[name] || []).length !== (target[name] || []).length).map((name) => ({ collection: name, json: (source[name] || []).length, postgres: (target[name] || []).length }));
    console.log(JSON.stringify({ ok: mismatches.length === 0, imported_records: operations.length, mismatches }, null, 2));
    if (mismatches.length) process.exitCode = 2;
  } finally { await postgres.close(); }
}
main().catch((error) => { console.error(error.stack || error.message); process.exit(1); });
