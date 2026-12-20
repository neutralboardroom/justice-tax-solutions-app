const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const { Webhook } = require('svix');
const email = require('../src/transactionalEmail');

function memoryStore() {
  const data = {}; let n = 0;
  return {
    hashForAudit(value) { return `hash_${String(value).length}`; },
    list(collection, predicate = null) { const rows = data[collection] || []; return predicate ? rows.filter(predicate) : rows; },
    find(collection, predicate) { return this.list(collection).find(predicate) || null; },
    insert(collection, item) { data[collection] ||= []; const row = { ...item, id: item.id || `${collection}_${++n}`, created_at: new Date().toISOString(), updated_at: new Date().toISOString() }; data[collection].unshift(row); return row; },
    update(collection, id, patch) { const row = this.find(collection, (item) => item.id === id); if (!row) return null; Object.assign(row, patch, { updated_at: new Date().toISOString() }); return row; }
  };
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

(async () => {
  const store = memoryStore();
  const queued = await email.sendTransactionalEmail({
    store,
    to: 'person@example.com',
    templateKey: 'intake_saved',
    displayName: 'Client',
    portalPath: '/dashboard.html',
    env: { PUBLIC_BASE_URL: 'https://example.com' },
    fetchImpl: async () => { throw new Error('fetch must not run without a configured provider'); }
  });
  assert.strictEqual(queued.result.queued, true);
  assert.strictEqual(queued.message.status, 'queued_manual_or_provider_setup');
  assert.ok(!queued.message.subject.includes('123-45-6789'));

  const sent = await email.sendTransactionalEmail({
    store,
    to: 'person@example.com',
    templateKey: 'quote_ready',
    caseId: 'case_1',
    userId: 'user_1',
    env: {
      PUBLIC_BASE_URL: 'https://example.com',
      RESEND_API_KEY: 're_test_key',
      EMAIL_DOMAIN_AUTHENTICATED: 'true',
      EMAIL_FROM: 'Justice Tax Solutions <updates@example.com>'
    },
    fetchImpl: async (url, options) => {
      assert.strictEqual(url, 'https://api.resend.com/emails');
      const payload = JSON.parse(options.body);
      assert.strictEqual(payload.to[0], 'person@example.com');
      assert.ok(!JSON.stringify(payload).includes('123-45-6789'));
      return new Response(JSON.stringify({ id: 'resend_message_1' }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
  });
  assert.strictEqual(sent.result.delivered, true);
  assert.strictEqual(sent.message.provider_message_id, 'resend_message_1');

  const delivered = email.applyProviderEvent({ store, provider: 'resend', providerEventId: 'evt_delivery_1', eventType: 'email.delivered', providerMessageId: 'resend_message_1' });
  assert.strictEqual(delivered.duplicate, false);
  assert.strictEqual(delivered.message.status, 'delivered');
  assert.ok(delivered.message.delivered_at);
  const duplicate = email.applyProviderEvent({ store, provider: 'resend', providerEventId: 'evt_delivery_1', eventType: 'email.delivered', providerMessageId: 'resend_message_1' });
  assert.strictEqual(duplicate.duplicate, true);
  const bounced = email.applyProviderEvent({ store, provider: 'resend', providerEventId: 'evt_bounce_1', eventType: 'email.bounced', providerMessageId: 'resend_message_1' });
  assert.strictEqual(bounced.message.status, 'bounced');
  assert.ok(bounced.message.bounced_at);

  const root = path.join(__dirname, '..');
  const runtimeRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'jts-email-webhook-'));
  const port = 19500 + Math.floor(Math.random() * 400);
  const secret = `whsec_${Buffer.from('justice-tax-solutions-webhook-test-secret').toString('base64')}`;
  const env = {
    ...process.env,
    PORT: String(port),
    NODE_ENV: 'test',
    PUBLIC_BASE_URL: `http://127.0.0.1:${port}`,
    DEFAULT_PUBLIC_BASE_URL: `http://127.0.0.1:${port}`,
    JWT_SECRET: 'email-webhook-test-jwt-secret-long-enough',
    DATA_DIR: path.join(runtimeRoot, 'data'),
    UPLOAD_DIR: path.join(runtimeRoot, 'uploads'),
    PERSISTENCE_ADAPTER: 'json',
    RESEND_WEBHOOK_SECRET: secret
  };
  const child = spawn(process.execPath, ['server.js'], { cwd: root, env, stdio: ['ignore', 'pipe', 'pipe'] });
  let output = '';
  child.stdout.on('data', (chunk) => { output += chunk.toString(); });
  child.stderr.on('data', (chunk) => { output += chunk.toString(); });
  const base = `http://127.0.0.1:${port}`;
  try {
    let ready = false;
    for (let i = 0; i < 100; i += 1) {
      try { const response = await fetch(`${base}/health`); if (response.ok) { ready = true; break; } } catch {}
      await wait(100);
    }
    if (!ready) throw new Error(`Server did not start.\n${output}`);
    const payload = JSON.stringify({ type: 'email.delivered', created_at: new Date().toISOString(), data: { email_id: 'unmatched_message' } });
    const eventId = 'msg_webhook_test_1';
    const timestamp = new Date();
    const signature = new Webhook(secret).sign(eventId, timestamp, payload);
    const response = await fetch(`${base}/api/email/resend/webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'svix-id': eventId,
        'svix-timestamp': String(Math.floor(timestamp.getTime() / 1000)),
        'svix-signature': signature
      },
      body: payload
    });
    const body = await response.json();
    assert.strictEqual(response.status, 200, JSON.stringify(body));
    assert.strictEqual(body.received, true);
    assert.strictEqual(body.matched_message, false);

    const replay = await fetch(`${base}/api/email/resend/webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'svix-id': eventId,
        'svix-timestamp': String(Math.floor(timestamp.getTime() / 1000)),
        'svix-signature': signature
      },
      body: payload
    });
    const replayBody = await replay.json();
    assert.strictEqual(replay.status, 200);
    assert.strictEqual(replayBody.duplicate, true);

    const invalid = await fetch(`${base}/api/email/resend/webhook`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'svix-id': 'bad', 'svix-timestamp': String(Math.floor(Date.now() / 1000)), 'svix-signature': 'v1,bad' },
      body: payload
    });
    assert.strictEqual(invalid.status, 400);
  } finally {
    child.kill('SIGTERM');
    await Promise.race([new Promise((resolve) => child.once('exit', resolve)), wait(1500)]);
    fs.rmSync(runtimeRoot, { recursive: true, force: true });
  }

  console.log('transactional email and signed webhook tests passed');
})().catch((error) => {
  console.error(error.stack || error);
  process.exit(1);
});
