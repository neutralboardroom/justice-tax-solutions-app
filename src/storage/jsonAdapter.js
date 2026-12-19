const fs = require('fs');
const path = require('path');
const { createDefaultDb, COLLECTIONS, APP_VERSION } = require('./collections');

class JsonAdapter {
  constructor({ dataDir, dbPath } = {}) {
    this.dataDir = dataDir;
    this.dbPath = dbPath || path.join(dataDir, 'db.json');
    this.mode = 'json';
  }

  ensure() {
    fs.mkdirSync(this.dataDir, { recursive: true });
    if (!fs.existsSync(this.dbPath)) this.write(createDefaultDb());
  }

  normalize(value = {}) {
    const defaults = createDefaultDb();
    const db = { ...defaults, ...(value || {}), meta: { ...defaults.meta, ...((value || {}).meta || {}), version: APP_VERSION } };
    for (const name of COLLECTIONS) if (!Array.isArray(db[name])) db[name] = [];
    return db;
  }

  async initialize() {
    this.ensure();
    return this.loadAll();
  }

  async loadAll() {
    this.ensure();
    try {
      return this.normalize(JSON.parse(fs.readFileSync(this.dbPath, 'utf8')));
    } catch (error) {
      const backup = `${this.dbPath}.corrupt-${Date.now()}`;
      try { fs.copyFileSync(this.dbPath, backup); } catch {}
      const db = createDefaultDb();
      this.write(db);
      return db;
    }
  }

  write(db) {
    this.ensureDirectoryOnly();
    const tmp = `${this.dbPath}.tmp-${process.pid}-${Date.now()}`;
    const payload = { ...db, meta: { ...(db.meta || {}), version: APP_VERSION, updated_at: new Date().toISOString() } };
    fs.writeFileSync(tmp, JSON.stringify(payload, null, 2));
    fs.renameSync(tmp, this.dbPath);
  }

  ensureDirectoryOnly() { fs.mkdirSync(this.dataDir, { recursive: true }); }

  async applyOperations(operations = [], finalDb = null) {
    if (!finalDb) throw new Error('JSON adapter requires the final database snapshot.');
    this.write(finalDb);
    return { applied: operations.length };
  }

  async health() {
    try {
      this.ensure();
      fs.accessSync(this.dbPath, fs.constants.R_OK | fs.constants.W_OK);
      return { ok: true, adapter: 'json', db_path: this.dbPath, durable_for_production: false };
    } catch (error) {
      return { ok: false, adapter: 'json', error: error.message, durable_for_production: false };
    }
  }

  async migrationStatus() { return { adapter: 'json', applied: [], pending: [], current: true }; }
  async close() {}
}

module.exports = { JsonAdapter };
