const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { AsyncLocalStorage } = require('async_hooks');
const { JsonAdapter } = require('./jsonAdapter');
const { PostgresAdapter } = require('./postgresAdapter');
const { createDefaultDb, COLLECTIONS, APP_VERSION } = require('./collections');

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '..', '..', 'data');
const UPLOAD_DIR = process.env.UPLOAD_DIR || path.join(__dirname, '..', '..', 'storage', 'uploads');
const DB_PATH = path.join(DATA_DIR, 'db.json');
const requestedMode = String(process.env.PERSISTENCE_ADAPTER || process.env.DATA_ADAPTER || 'json').trim().toLowerCase();
const mode = requestedMode === 'postgres' ? 'postgres' : 'json';
const contextStorage = new AsyncLocalStorage();
let adapter = null;
let cache = createDefaultDb();
let initialized = false;
let initializePromise = null;
let commitQueue = Promise.resolve();
let globalPending = [];

function clone(value) { return typeof structuredClone === 'function' ? structuredClone(value) : JSON.parse(JSON.stringify(value)); }
function ensureCollections(db) {
  const defaults = createDefaultDb();
  const merged = { ...defaults, ...(db || {}), meta: { ...defaults.meta, ...((db || {}).meta || {}), version: APP_VERSION } };
  for (const collection of COLLECTIONS) if (!Array.isArray(merged[collection])) merged[collection] = [];
  return merged;
}

function createAdapter(options = {}) {
  if (mode === 'postgres') {
    const connectionString = options.connectionString || process.env.DATABASE_URL;
    if (!options.pool && !connectionString) throw new Error('PERSISTENCE_ADAPTER=postgres requires DATABASE_URL. The application will not silently fall back to JSON.');
    return new PostgresAdapter({ connectionString, schema: options.schema || process.env.POSTGRES_SCHEMA || 'public', pool: options.pool, migrationsDir: options.migrationsDir });
  }
  return new JsonAdapter({ dataDir: DATA_DIR, dbPath: DB_PATH });
}

async function initialize(options = {}) {
  if (initialized) return status();
  if (initializePromise) return initializePromise;
  initializePromise = (async () => {
    adapter = createAdapter(options);
    cache = ensureCollections(await adapter.initialize({ autoMigrate: options.autoMigrate }));
    initialized = true;
    return status();
  })();
  try { return await initializePromise; } catch (error) { initializePromise = null; throw error; }
}

function ensureInitializedForSyncUse() {
  if (initialized) return;
  if (mode === 'postgres') throw new Error('PostgreSQL storage has not been initialized. Call and await store.initialize() before serving requests.');
  adapter = createAdapter();
  adapter.ensure();
  try { cache = ensureCollections(JSON.parse(fs.readFileSync(DB_PATH, 'utf8'))); }
  catch { cache = createDefaultDb(); adapter.write(cache); }
  initialized = true;
}

function currentContext() { return contextStorage.getStore() || null; }
function dbForRead() { ensureInitializedForSyncUse(); const ctx = currentContext(); return ctx && ctx.workingDb ? ctx.workingDb : cache; }
function ensureWorkingDb() { ensureInitializedForSyncUse(); const ctx = currentContext(); if (!ctx) return null; if (!ctx.workingDb) ctx.workingDb = clone(cache); return ctx.workingDb; }
function randomId(prefix = 'id') { return `${prefix}_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`; }

function normalizeRecord(collection, item = {}) {
  const now = new Date().toISOString();
  return { ...item, id: item.id || randomId(collection.slice(0, 4)), created_at: item.created_at || now, updated_at: item.updated_at || now };
}

function applyOperation(db, operation) {
  if (!Array.isArray(db[operation.collection])) db[operation.collection] = [];
  const rows = db[operation.collection];
  if (operation.type === 'insert') rows.unshift(clone(operation.record));
  else if (operation.type === 'update') {
    const index = rows.findIndex((row) => row.id === operation.id);
    if (index >= 0) rows[index] = clone(operation.record);
    else rows.unshift(clone(operation.record));
  } else if (operation.type === 'remove') db[operation.collection] = rows.filter((row) => row.id !== operation.id);
  return db;
}

function recordOperation(operation) {
  const ctx = currentContext();
  if (ctx) ctx.operations.push(operation);
  else {
    globalPending.push(operation);
    if (mode === 'json') {
      adapter.write(cache);
      globalPending = [];
    }
  }
}

function list(collection, predicate = null) {
  const rows = Array.isArray(dbForRead()[collection]) ? dbForRead()[collection] : [];
  const filtered = predicate ? rows.filter(predicate) : rows;
  return filtered;
}
function find(collection, predicate) { return list(collection).find(predicate) || null; }

function insert(collection, item) {
  const record = normalizeRecord(collection, item);
  const ctxDb = ensureWorkingDb();
  if (ctxDb) applyOperation(ctxDb, { type: 'insert', collection, record });
  else applyOperation(cache, { type: 'insert', collection, record });
  recordOperation({ type: 'insert', collection, record });
  return record;
}

function update(collection, id, patch = {}) {
  const targetDb = ensureWorkingDb() || cache;
  if (!Array.isArray(targetDb[collection])) targetDb[collection] = [];
  const index = targetDb[collection].findIndex((row) => row.id === id);
  if (index < 0) return null;
  const record = { ...targetDb[collection][index], ...patch, id, updated_at: new Date().toISOString() };
  targetDb[collection][index] = record;
  recordOperation({ type: 'update', collection, id, record });
  return record;
}

function remove(collection, id) {
  const targetDb = ensureWorkingDb() || cache;
  if (!Array.isArray(targetDb[collection])) targetDb[collection] = [];
  const existed = targetDb[collection].some((row) => row.id === id);
  targetDb[collection] = targetDb[collection].filter((row) => row.id !== id);
  if (existed) recordOperation({ type: 'remove', collection, id });
  return existed;
}

async function commitOperations(operations = []) {
  if (!operations.length) return { applied: 0 };
  const task = async () => {
    const nextDb = clone(cache);
    for (const operation of operations) applyOperation(nextDb, operation);
    const result = await adapter.applyOperations(operations, nextDb);
    cache = ensureCollections(nextDb);
    return result;
  };
  const pending = commitQueue.then(task, task);
  commitQueue = pending.catch(() => {});
  return pending;
}

async function commitCurrentContext() {
  const ctx = currentContext();
  if (!ctx || ctx.committed || ctx.rolledBack) return { applied: 0 };
  ctx.committed = true;
  return commitOperations(ctx.operations);
}

async function rollbackCurrentContext() {
  const ctx = currentContext();
  if (ctx) { ctx.rolledBack = true; ctx.operations = []; ctx.workingDb = null; }
}

async function flush() {
  ensureInitializedForSyncUse();
  if (globalPending.length) {
    const ops = globalPending;
    globalPending = [];
    return commitOperations(ops);
  }
  await commitQueue;
  return { applied: 0 };
}

function requestTransactionMiddleware(req, res, next) {
  contextStorage.run({ id: randomId('tx'), operations: [], workingDb: null, committed: false, rolledBack: false, finalizing: null }, () => {
    const ctx = currentContext();
    req.storage_transaction_id = ctx.id;
    const originalEnd = res.end.bind(res);
    res.end = function delayedEnd(chunk, encoding, callback) {
      if (ctx.finalizing) return res;
      ctx.finalizing = commitCurrentContext()
        .then(() => originalEnd(chunk, encoding, callback))
        .catch(async (error) => {
          await rollbackCurrentContext();
          if (!res.headersSent) {
            try { res.removeHeader('Content-Length'); } catch {}
            res.statusCode = 503;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.setHeader('Cache-Control', 'no-store');
            return originalEnd(JSON.stringify({ ok: false, error: 'The request could not be saved safely. Please try again.', storage_error: process.env.NODE_ENV === 'production' ? undefined : error.message }));
          }
          try { res.destroy(error); } catch {}
          return undefined;
        });
      return res;
    };
    try { next(); } catch (error) { rollbackCurrentContext().finally(() => next(error)); }
  });
}

async function transaction(callback) {
  return contextStorage.run({ id: randomId('tx'), operations: [], workingDb: null, committed: false, rolledBack: false, finalizing: null }, async () => {
    try { const result = await callback(module.exports); await commitCurrentContext(); return result; }
    catch (error) { await rollbackCurrentContext(); throw error; }
  });
}

function hashForAudit(value = '') { const salt = process.env.AUDIT_HASH_SALT || process.env.JWT_SECRET || 'justice-tax-local'; return crypto.createHash('sha256').update(`${salt}:${String(value || '')}`).digest('hex').slice(0, 24); }
function trimCollection(collection, max = 1000) { const rows = list(collection); for (const row of rows.slice(max)) remove(collection, row.id); }
function cleanAuditPayload(payload = {}) { const clean = { ...(payload || {}) }; for (const key of ['ssn','socialSecurityNumber','fullAccountNumber','documents','password','token','reset_token','verification_token','storage_path','encryption_key','ciphertext','secret']) delete clean[key]; return clean; }
function addEvent(type, payload = {}, req = null) { const event = insert('events', { id: randomId('evt'), type, payload: cleanAuditPayload(payload), path: req ? req.path : '', ip_hash: req ? hashForAudit(String(req.headers['x-forwarded-for'] || req.ip || '').split(',')[0].trim()) : '', user_agent_summary: req ? String(req.headers['user-agent'] || '').slice(0,180) : '', actor_user_id: req && req.user ? req.user.id : '' }); trimCollection('events', 3000); return event; }
function logAccess(action, payload = {}, req = null) { const event = insert('access_logs', { id: randomId('acc'), action, payload: cleanAuditPayload(payload), path: req ? req.path : '', ip_hash: req ? hashForAudit(String(req.headers['x-forwarded-for'] || req.ip || '').split(',')[0].trim()) : '', user_agent_summary: req ? String(req.headers['user-agent'] || '').slice(0,180) : '', actor_user_id: req && req.user ? req.user.id : '' }); trimCollection('access_logs', 5000); return event; }

function ensureDirs() { fs.mkdirSync(DATA_DIR, { recursive: true }); fs.mkdirSync(UPLOAD_DIR, { recursive: true }); }
function safeFileName(name = 'upload.bin') { return path.basename(String(name || 'upload.bin')).replace(/[^a-zA-Z0-9._-]/g, '_').slice(0,120) || 'upload.bin'; }
function encryptionKey() { const raw = process.env.DOCUMENT_ENCRYPTION_KEY || process.env.JWT_SECRET || 'dev-document-key-change-before-production'; return crypto.createHash('sha256').update(String(raw)).digest(); }
function encryptBuffer(buffer) { const iv = crypto.randomBytes(12); const cipher = crypto.createCipheriv('aes-256-gcm', encryptionKey(), iv); const encrypted = Buffer.concat([cipher.update(buffer), cipher.final()]); const tag = cipher.getAuthTag(); return { payload: Buffer.concat([iv, tag, encrypted]), iv: iv.toString('hex'), tag: tag.toString('hex') }; }
function decryptBuffer(payload) { const iv = payload.subarray(0,12); const tag = payload.subarray(12,28); const encrypted = payload.subarray(28); const decipher = crypto.createDecipheriv('aes-256-gcm', encryptionKey(), iv); decipher.setAuthTag(tag); return Buffer.concat([decipher.update(encrypted), decipher.final()]); }
function sealSensitiveJson(value = {}) { const json = JSON.stringify(value == null ? {} : value); const encrypted = encryptBuffer(Buffer.from(json,'utf8')); return { ciphertext: encrypted.payload.toString('base64'), encryption: 'aes-256-gcm-json-v1', payload_sha256: crypto.createHash('sha256').update(json).digest('hex'), byte_length: Buffer.byteLength(json) }; }
function openSensitiveJson(record = {}) { if (!record || !record.ciphertext) return {}; const payload = Buffer.from(String(record.ciphertext),'base64'); const clear = decryptBuffer(payload).toString('utf8'); const actual = crypto.createHash('sha256').update(clear).digest('hex'); if (record.payload_sha256 && record.payload_sha256 !== actual) throw new Error('Encrypted record checksum mismatch.'); return JSON.parse(clear); }

function saveEncryptedFile(caseId, buffer, { originalname, mimetype, generated = false, documentType = '', sourceArtifactId = '' } = {}) {
  ensureDirs();
  const folder = path.join(UPLOAD_DIR, String(caseId || 'unassigned').replace(/[^a-zA-Z0-9_-]/g,'_'));
  fs.mkdirSync(folder,{recursive:true});
  const id = randomId('doc');
  const filename = `${id}-${safeFileName(originalname || 'document.bin')}.enc`;
  const fullPath = path.join(folder, filename);
  const encrypted = encryptBuffer(buffer);
  fs.writeFileSync(fullPath, encrypted.payload);
  return insert('documents', { id, case_id: caseId, original_name: originalname || 'document.bin', stored_name: filename, mime_type: mimetype || 'application/octet-stream', size_bytes: buffer.length, sha256: crypto.createHash('sha256').update(buffer).digest('hex'), encrypted: true, encryption: 'aes-256-gcm-local', generated, generated_document_type: documentType, source_artifact_id: sourceArtifactId, storage_provider: 'encrypted-local', storage_path: fullPath, retention_status: 'active', public_note: generated ? 'Generated review document stored encrypted at rest. It is not filed or submitted.' : 'Stored encrypted at rest. Live use also requires durable private storage, malware scanning, access controls, retention rules, and tested backups.' });
}
function saveUploadedFile(caseId, file) { return saveEncryptedFile(caseId, file.buffer, { originalname: file.originalname, mimetype: file.mimetype }); }
function saveGeneratedDocument(caseId, { buffer, originalname = 'generated-document.pdf', mimetype = 'application/pdf', documentType = 'generated_review_draft', sourceArtifactId = '' } = {}) { if (!Buffer.isBuffer(buffer) || !buffer.length) throw new Error('Generated document buffer is required.'); return saveEncryptedFile(caseId, buffer, { originalname, mimetype, generated: true, documentType, sourceArtifactId }); }
function readUploadedFile(document) { if (!document || !document.storage_path || !fs.existsSync(document.storage_path)) return null; const payload = fs.readFileSync(document.storage_path); return document.encrypted ? decryptBuffer(payload) : payload; }
function getDocument(documentId) { return find('documents', (doc) => doc.id === documentId && !doc.deleted_at); }

function createTokenRecord(collection, payload = {}, ttlMinutes = 60) { const rawToken = crypto.randomBytes(32).toString('hex'); const token_hash = crypto.createHash('sha256').update(rawToken).digest('hex'); const expires_at = new Date(Date.now() + ttlMinutes * 60000).toISOString(); return { rawToken, record: insert(collection, { ...payload, token_hash, expires_at, used_at: '', status: 'active' }) }; }
function findValidToken(collection, rawToken = '') { const token_hash = crypto.createHash('sha256').update(String(rawToken || '')).digest('hex'); const now = Date.now(); return find(collection, (row) => !row.deleted_at && row.status === 'active' && !row.used_at && row.token_hash === token_hash && Date.parse(row.expires_at || 0) > now); }

async function health() { ensureInitializedForSyncUse(); await flush(); return adapter.health(); }
async function migrationStatus() { ensureInitializedForSyncUse(); return adapter.migrationStatus(); }
async function runMigrations() { ensureInitializedForSyncUse(); if (!adapter.runMigrations) return adapter.migrationStatus(); return adapter.runMigrations(); }
function status() { return { initialized, requested_adapter: requestedMode, active_adapter: mode, operational_postgres: initialized && mode === 'postgres', collection_count: COLLECTIONS.length, data_dir: DATA_DIR, upload_dir: UPLOAD_DIR }; }
function readDb() { return clone(dbForRead()); }
function writeDb(db) { ensureInitializedForSyncUse(); cache = ensureCollections(clone(db)); if (mode === 'json') adapter.write(cache); else throw new Error('writeDb is disabled in PostgreSQL mode; use transaction-safe collection operations.'); }
function storageSummary() { const appRoot = path.resolve(__dirname,'..','..'); return { ...status(), counts: Object.fromEntries(COLLECTIONS.map((name) => [name, list(name).length])), data_dir: DATA_DIR, upload_dir: UPLOAD_DIR, data_inside_app_directory: path.resolve(DATA_DIR).startsWith(appRoot + path.sep), uploads_inside_app_directory: path.resolve(UPLOAD_DIR).startsWith(appRoot + path.sep), document_encryption: 'aes-256-gcm', production_storage_note: mode === 'postgres' ? 'Structured records use the operational PostgreSQL adapter. Taxpayer files still require private durable object storage or an explicitly approved encrypted persistent-disk pilot.' : 'JSON storage is for development or a narrowly approved non-sensitive pilot only.' }; }
function currentSchemaSummary() { return { version: APP_VERSION, persistence_mode: mode, operational_postgres: initialized && mode === 'postgres', migrations_directory: 'db/migrations', collections: COLLECTIONS.map((name) => ({ name, count: list(name).length })), production_note: mode === 'postgres' ? 'The PostgreSQL adapter is active; verify paid database backups, restoration, least privilege, monitoring, and production credentials before live sensitive use.' : 'The JSON adapter is active. Live taxpayer use remains blocked.' }; }
async function close() { if (adapter) await adapter.close(); }

module.exports = { DATA_DIR, UPLOAD_DIR, DB_PATH, initialize, requestTransactionMiddleware, transaction, flush, health, migrationStatus, runMigrations, status, readDb, writeDb, list, find, insert, update, remove, addEvent, randomId, hashForAudit, logAccess, currentSchemaSummary, saveUploadedFile, saveGeneratedDocument, readUploadedFile, getDocument, storageSummary, createTokenRecord, findValidToken, sealSensitiveJson, openSensitiveJson, encryptBuffer, decryptBuffer, close };
