const assert = require('assert');
const { newDb } = require('pg-mem');
const { PostgresAdapter } = require('../src/storage/postgresAdapter');
const { createDefaultDb } = require('../src/storage/collections');

(async () => {
  const mem = newDb({ autoCreateForeignKeyIndices: true, noAstCoverageCheck: true });
  mem.public.registerFunction({ name: 'current_database', implementation: () => 'pg_mem' });
  const pg = mem.adapters.createPg();
  const pool = new pg.Pool();
  const adapter = new PostgresAdapter({ pool, schema: 'public' });
  await adapter.initialize({ autoMigrate: true });
  const migration = await adapter.migrationStatus();
  assert.strictEqual(migration.current, true);
  await adapter.applyOperations([
    { type: 'insert', collection: 'users', record: { id: 'u1', email: 'test@example.com', role: 'client', created_at: new Date().toISOString(), updated_at: new Date().toISOString() } },
    { type: 'insert', collection: 'cases', record: { id: 'c1', user_id: 'u1', status: 'started', pathway: 'not-sure', created_at: new Date().toISOString(), updated_at: new Date().toISOString() } },
    { type: 'insert', collection: 'customer_privacy_consents', record: { id: 'pc1', case_id: 'c1', status: 'human_only', created_at: new Date().toISOString(), updated_at: new Date().toISOString() } }
  ]);
  let db = await adapter.loadAll();
  assert.strictEqual(db.users.length, 1);
  assert.strictEqual(db.cases[0].id, 'c1');
  assert.strictEqual(db.customer_privacy_consents[0].status, 'human_only');
  await adapter.applyOperations([{ type: 'update', collection: 'cases', id: 'c1', record: { ...db.cases[0], status: 'updated', updated_at: new Date().toISOString() } }]);
  db = await adapter.loadAll();
  assert.strictEqual(db.cases[0].status, 'updated');
  await adapter.applyOperations([{ type: 'remove', collection: 'cases', id: 'c1' }]);
  db = await adapter.loadAll();
  assert.strictEqual(db.cases.length, 0);
  const health = await adapter.health();
  assert.strictEqual(health.ok, true);
  await adapter.close();
  console.log('postgres-adapter tests passed');
})().catch((error) => { console.error(error); process.exit(1); });
