'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const root = path.join(__dirname, '..');
const port = 21850 + Math.floor(Math.random() * 300);
const runtimeRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'jts-nationwide-api-'));
const base = `http://127.0.0.1:${port}`;
const env = {
  ...process.env,
  PORT: String(port), NODE_ENV: 'test', PUBLIC_BASE_URL: base, DEFAULT_PUBLIC_BASE_URL: base,
  JWT_SECRET: 'nationwide-api-test-jwt-secret-long-enough',
  ADMIN_TOKEN: 'nationwide-api-test-admin-token',
  DATA_DIR: path.join(runtimeRoot, 'data'), UPLOAD_DIR: path.join(runtimeRoot, 'uploads'),
  ALLOW_SAMPLE_UPLOADS: 'true', ALLOW_LIVE_SENSITIVE_UPLOADS: 'false', ACCEPT_LIVE_SENSITIVE_DOCUMENTS: 'false'
};
let child; let output = '';
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function fetchJson(url, options = {}) {
  const response = await fetch(url, options);
  const text = await response.text();
  let body = {}; try { body = text ? JSON.parse(text) : {}; } catch { body = { raw: text }; }
  return { response, body };
}
async function waitForServer() {
  for (let i = 0; i < 100; i += 1) { try { const r = await fetch(`${base}/health`); if (r.ok) return; } catch {} await wait(100); }
  throw new Error(`Server did not start:\n${output}`);
}
(async () => {
  try {
    child = spawn(process.execPath, ['server.js'], { cwd: root, env, stdio: ['ignore','pipe','pipe'] });
    child.stdout.on('data', (chunk) => { output += chunk.toString(); });
    child.stderr.on('data', (chunk) => { output += chunk.toString(); });
    await waitForServer();

    const model = await fetchJson(`${base}/api/platform/nationwide-freemium`);
    assert.strictEqual(model.response.status, 200);
    assert.strictEqual(model.body.version, '0.1.88');
    assert.strictEqual(model.body.jurisdictions.length, 51);
    assert.match(model.body.policy.shortPromise, /No bait-and-switch pricing/i);

    const comparison = await fetchJson(`${base}/api/platform/competitor-comparison`);
    assert.strictEqual(comparison.response.status, 200);
    assert.strictEqual(comparison.body.snapshot_date, '2026-07-11');
    assert.strictEqual(comparison.body.competitors.length, 5);

    const coverage = await fetchJson(`${base}/api/platform/state-coverage`);
    assert.strictEqual(coverage.response.status, 200);
    assert.strictEqual(coverage.body.jurisdictions.length, 51);
    assert(coverage.body.jurisdictions.every((x) => x.free_start === true));

    const eligibility = await fetchJson(`${base}/api/platform/jurisdiction-eligibility`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ state: 'CA', city: 'Los Angeles' })
    });
    assert.strictEqual(eligibility.response.status, 200);
    assert.strictEqual(eligibility.body.payment_required_to_start, false);
    assert.match(eligibility.body.state_local_treatment, /Los Angeles/);

    const page = await fetch(`${base}/compare-free-tax-services.html`);
    assert.strictEqual(page.status, 200);
    const html = await page.text();
    for (const marker of ['TurboTax','H&amp;R Block','FreeTaxUSA','TaxAct','No bait-and-switch pricing']) assert(html.includes(marker));

    console.log('Justice Tax Solutions v0.1.99 nationwide freemium API tests passed');
  } finally {
    if (child) child.kill('SIGTERM');
    await wait(100);
    fs.rmSync(runtimeRoot, { recursive: true, force: true });
  }
})().catch((error) => { console.error(error.stack || error); if (child) child.kill('SIGKILL'); process.exitCode = 1; });
