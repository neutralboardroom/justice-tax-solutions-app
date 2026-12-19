#!/usr/bin/env node
require('dotenv').config();
const fs = require('fs');
const zlib = require('zlib');
const crypto = require('crypto');
const { PostgresAdapter } = require('../src/storage/postgresAdapter');
const { COLLECTIONS } = require('../src/storage/collections');
function key() { const value = process.env.BACKUP_ENCRYPTION_KEY || process.env.DOCUMENT_ENCRYPTION_KEY; if (!value) throw new Error('BACKUP_ENCRYPTION_KEY or DOCUMENT_ENCRYPTION_KEY is required.'); return crypto.createHash('sha256').update(value).digest(); }
function decrypt(buffer) { if (buffer.subarray(0,6).toString() !== 'JTSBK1') throw new Error('Invalid backup header.'); const iv=buffer.subarray(6,18), tag=buffer.subarray(18,34), body=buffer.subarray(34); const decipher=crypto.createDecipheriv('aes-256-gcm',key(),iv); decipher.setAuthTag(tag); return Buffer.concat([decipher.update(body),decipher.final()]); }
async function main() {
  const url = process.env.RESTORE_TEST_DATABASE_URL;
  if (!url) throw new Error('RESTORE_TEST_DATABASE_URL is required. Never restore-test against the production DATABASE_URL.');
  if (url === process.env.DATABASE_URL) throw new Error('RESTORE_TEST_DATABASE_URL must be different from DATABASE_URL.');
  const backupPath = process.argv[2] || process.env.BACKUP_PATH;
  if (!backupPath || !fs.existsSync(backupPath)) throw new Error('Provide a backup file path.');
  const manifest = JSON.parse(zlib.gunzipSync(decrypt(fs.readFileSync(backupPath))).toString('utf8'));
  const actualHash = crypto.createHash('sha256').update(JSON.stringify(manifest.data)).digest('hex');
  if (actualHash !== manifest.payload_sha256) throw new Error('Backup payload checksum mismatch.');
  const schema = process.env.RESTORE_TEST_SCHEMA || `jts_restore_${Date.now()}`;
  const pg = new PostgresAdapter({ connectionString: url, schema });
  try {
    await pg.initialize({ autoMigrate: true });
    await pg.importAll(manifest.data, { replace: true });
    const restored = await pg.loadAll();
    const counts = Object.fromEntries(COLLECTIONS.map((name) => [name, (restored[name] || []).length]));
    const mismatches = COLLECTIONS.filter((name) => Number(counts[name]) !== Number(manifest.record_counts[name] || 0));
    console.log(JSON.stringify({ ok: mismatches.length === 0, restore_schema: schema, backup_created_at: manifest.created_at, counts, mismatches, instruction: 'Delete the isolated restore-test schema after evidence is recorded.' }, null, 2));
    if (mismatches.length) process.exitCode = 2;
  } finally { await pg.close(); }
}
main().catch((error) => { console.error(error.stack || error.message); process.exit(1); });
