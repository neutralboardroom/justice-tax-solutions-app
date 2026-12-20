'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const root = path.join(__dirname, '..');
const port = 21400 + Math.floor(Math.random() * 400);
const runtimeRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'jts-free-service-api-'));
const base = `http://127.0.0.1:${port}`;
const env = {
  ...process.env,
  PORT: String(port), NODE_ENV: 'test', PUBLIC_BASE_URL: base, DEFAULT_PUBLIC_BASE_URL: base,
  JWT_SECRET: 'free-service-api-test-jwt-secret-long-enough',
  ADMIN_TOKEN: 'free-service-api-test-admin-token',
  DATA_DIR: path.join(runtimeRoot, 'data'), UPLOAD_DIR: path.join(runtimeRoot, 'uploads'),
  FREE_SELF_SERVICE_MODE: 'true', OWNER_APPROVED_FREE_SELF_SERVICE: 'true',
  FREE_FEDERAL_SIMPLE_W2_RELEASED: 'true', FREE_NY_FULL_YEAR_MODE: 'true', FREE_NY_FULL_YEAR_RELEASED: 'true',
  FREE_STATE_LOCAL_NO_SURPRISE_FEE_POLICY: 'true', EFILE_OPERATIONAL_AND_TESTED: 'false',
  ALLOW_SAMPLE_UPLOADS: 'true', ALLOW_LIVE_SENSITIVE_UPLOADS: 'false', ACCEPT_LIVE_SENSITIVE_DOCUMENTS: 'false'
};
let child; let output = '';
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function getJson(url, options = {}) {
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
    const health = await getJson(`${base}/health`);
    assert.strictEqual(health.body.version, require('../package.json').version);
    const model = await getJson(`${base}/api/platform/free-service-model`);
    assert.strictEqual(model.response.status, 200);
    assert.strictEqual(model.body.version, '0.1.88');
    assert.strictEqual(model.body.new_york_forms.length, 15);
    const catalog = await getJson(`${base}/api/platform/new-york-return-readiness`);
    assert.strictEqual(catalog.response.status, 200);
    assert.strictEqual(catalog.body.forms.length, 15);
    assert.match(catalog.body.ordinary_nyc_resident_treatment, /IT-201/);
    const eligible = await getJson(`${base}/api/platform/free-eligibility`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ taxYear: 2025, state: 'NY', nyResidency: 'full_year', city: 'nyc', incomeTypes: ['w2'] })
    });
    assert.strictEqual(eligible.response.status, 200);
    assert.strictEqual(eligible.body.status, 'free_self_service_released');
    assert(eligible.body.likely_forms.includes('IT-201'));
    assert.strictEqual(eligible.body.payment_required_to_start, false);
    const page = await fetch(`${base}/free-tax-return-preparation.html`);
    assert.strictEqual(page.status, 200);
    assert.match(await page.text(), /Prepare supported federal, state, and local returns and forms that are currently available for \$0/i);
    const nationwide = await getJson(`${base}/api/platform/nationwide-freemium`);
    assert.strictEqual(nationwide.response.status, 200);
    assert.strictEqual(nationwide.body.jurisdictions.length, 51);
    assert.match(nationwide.body.policy.shortPromise, /No bait-and-switch pricing/i);
    const comparison = await getJson(`${base}/api/platform/competitor-comparison`);
    assert.strictEqual(comparison.response.status, 200);
    assert(comparison.body.competitors.some((row) => row.name === 'TurboTax Free Edition'));
    const stateCoverage = await getJson(`${base}/api/platform/state-coverage`);
    assert.strictEqual(stateCoverage.body.jurisdictions.length, 51);
    const ladder = await getJson(`${base}/api/platform/freemium-service-ladder`);
    assert.strictEqual(ladder.response.status, 200);
    assert.strictEqual(ladder.body.services.length, 8);
    assert(ladder.body.services.some((item) => item.brandName === 'Return Confidence Check'));

    console.log('Justice Tax Solutions v0.1.102 free-service API tests passed');
  } finally {
    if (child) child.kill('SIGTERM');
    await wait(100);
    fs.rmSync(runtimeRoot, { recursive: true, force: true });
  }
})().catch((error) => { console.error(error.stack || error); if (child) child.kill('SIGKILL'); process.exitCode = 1; });
