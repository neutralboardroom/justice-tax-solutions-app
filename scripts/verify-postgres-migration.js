#!/usr/bin/env node
require('dotenv').config();
const path = require('path');
const crypto = require('crypto');
const { JsonAdapter } = require('../src/storage/jsonAdapter');
const { PostgresAdapter } = require('../src/storage/postgresAdapter');
const { COLLECTIONS } = require('../src/storage/collections');
function canonicalHash(rows = []) { return crypto.createHash('sha256').update(JSON.stringify(rows.slice().sort((a,b) => String(a.id).localeCompare(String(b.id))))).digest('hex'); }
async function main() {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required.');
  const dataDir = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
  const json = new JsonAdapter({ dataDir });
  const pg = new PostgresAdapter({ connectionString: process.env.DATABASE_URL, schema: process.env.POSTGRES_SCHEMA || 'public' });
  try {
    const source = await json.initialize();
    await pg.initialize({ autoMigrate: false });
    const target = await pg.loadAll();
    const comparisons = COLLECTIONS.map((collection) => ({ collection, source_count: (source[collection] || []).length, target_count: (target[collection] || []).length, source_hash: canonicalHash(source[collection] || []), target_hash: canonicalHash(target[collection] || []) }));
    const mismatches = comparisons.filter((row) => row.source_count !== row.target_count || row.source_hash !== row.target_hash);
    console.log(JSON.stringify({ ok: mismatches.length === 0, comparisons, mismatches }, null, 2));
    if (mismatches.length) process.exitCode = 2;
  } finally { await pg.close(); }
}
main().catch((error) => { console.error(error.stack || error.message); process.exit(1); });
