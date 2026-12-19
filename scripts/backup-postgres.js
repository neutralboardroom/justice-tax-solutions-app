#!/usr/bin/env node
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');
const { PostgresAdapter } = require('../src/storage/postgresAdapter');
const { COLLECTIONS } = require('../src/storage/collections');
function key() { const value = process.env.BACKUP_ENCRYPTION_KEY || process.env.DOCUMENT_ENCRYPTION_KEY; if (!value) throw new Error('BACKUP_ENCRYPTION_KEY or DOCUMENT_ENCRYPTION_KEY is required.'); return crypto.createHash('sha256').update(value).digest(); }
function encrypt(buffer) { const iv=crypto.randomBytes(12); const cipher=crypto.createCipheriv('aes-256-gcm',key(),iv); const body=Buffer.concat([cipher.update(buffer),cipher.final()]); return Buffer.concat([Buffer.from('JTSBK1'),iv,cipher.getAuthTag(),body]); }
async function main() {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required.');
  const pg = new PostgresAdapter({ connectionString: process.env.DATABASE_URL, schema: process.env.POSTGRES_SCHEMA || 'public' });
  try {
    await pg.initialize({ autoMigrate: false });
    const db = await pg.exportAll();
    const manifest = { format: 'jts-postgres-logical-backup-v1', created_at: new Date().toISOString(), schema: process.env.POSTGRES_SCHEMA || 'public', record_counts: Object.fromEntries(COLLECTIONS.map((name) => [name, (db[name] || []).length])), payload_sha256: crypto.createHash('sha256').update(JSON.stringify(db)).digest('hex'), data: db };
    const compressed = zlib.gzipSync(Buffer.from(JSON.stringify(manifest)));
    const encrypted = encrypt(compressed);
    const dir = process.env.BACKUP_DIR || path.join(__dirname, '..', 'backups'); fs.mkdirSync(dir,{recursive:true});
    const output = process.env.BACKUP_PATH || path.join(dir, `jts-backup-${new Date().toISOString().replace(/[:.]/g,'-')}.jtsbk`);
    fs.writeFileSync(output, encrypted, { mode: 0o600 });
    console.log(JSON.stringify({ ok: true, output, encrypted_sha256: crypto.createHash('sha256').update(encrypted).digest('hex'), record_counts: manifest.record_counts }, null, 2));
  } finally { await pg.close(); }
}
main().catch((error) => { console.error(error.stack || error.message); process.exit(1); });
