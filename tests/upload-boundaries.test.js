'use strict';

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const { MAX_FILE_SIZE_BYTES, MAX_FILES_PER_REQUEST } = require('../src/uploadSafety');

const root = path.join(__dirname, '..');
const port = 22000 + Math.floor(Math.random() * 1000);
const runtimeRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'jts-upload-boundaries-'));
const env = {
  ...process.env,
  PORT: String(port),
  NODE_ENV: 'test',
  PUBLIC_BASE_URL: `http://127.0.0.1:${port}`,
  DEFAULT_PUBLIC_BASE_URL: `http://127.0.0.1:${port}`,
  JWT_SECRET: 'test-jwt-secret-with-enough-length-for-upload-tests',
  ADMIN_TOKEN: 'test-admin-upload-token',
  DATA_DIR: path.join(runtimeRoot, 'data'),
  UPLOAD_DIR: path.join(runtimeRoot, 'uploads'),
  ALLOW_LIVE_SENSITIVE_UPLOADS: 'false',
  ACCEPT_LIVE_SENSITIVE_DOCUMENTS: 'false',
  ALLOW_SAMPLE_UPLOADS: 'true'
};

const child = spawn(process.execPath, ['server.js'], { cwd: root, env, stdio: ['ignore', 'pipe', 'pipe'] });
let output = '';
child.stdout.on('data', (chunk) => { output += chunk.toString(); });
child.stderr.on('data', (chunk) => { output += chunk.toString(); });
const base = `http://127.0.0.1:${port}`;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitForServer() {
  for (let i = 0; i < 100; i += 1) {
    try {
      const response = await fetch(`${base}/health`);
      if (response.ok) return;
    } catch {}
    await wait(100);
  }
  throw new Error(`Server did not start. Output:\n${output}`);
}

async function request(form, headers = {}) {
  const response = await fetch(`${base}/api/intake`, { method: 'POST', headers, body: form });
  const text = await response.text();
  let body = {};
  try { body = JSON.parse(text); } catch { body = { raw: text }; }
  return { response, body, text };
}

function assertSafeError(result, expectedCode) {
  assert.strictEqual(result.response.status, 400, result.text);
  assert.strictEqual(result.body.ok, false);
  assert.strictEqual(result.body.code, expectedCode);
  assert.strictEqual(result.body.filing_or_submission_status, 'not_submitted');
  assert.strictEqual(result.body.upload_limits.maximum_file_size_mb, 20);
  assert.strictEqual(result.body.upload_limits.maximum_files_per_request, MAX_FILES_PER_REQUEST);
  assert.ok(!/MulterError|node_modules|server\.js|\/mnt\//i.test(result.text), 'Upload response must not expose internal error or path details');
}

(async () => {
  try {
    await waitForServer();

    const wrongField = new FormData();
    wrongField.append('wrong_field', new Blob(['safe synthetic content'], { type: 'text/plain' }), 'sample.txt');
    const unexpected = await request(wrongField);
    assertSafeError(unexpected, 'upload_unexpected_file_field');
    assert.match(unexpected.body.error, /file chooser shown on the page/i);

    const tooMany = new FormData();
    for (let i = 0; i < MAX_FILES_PER_REQUEST + 1; i += 1) {
      tooMany.append('documents', new Blob([`synthetic ${i}`], { type: 'text/plain' }), `sample-${i}.txt`);
    }
    const countResult = await request(tooMany);
    assertSafeError(countResult, 'upload_too_many_files');
    assert.match(countResult.body.error, /up to 10 files/i);

    const oversized = new FormData();
    oversized.append('documents', new Blob([new Uint8Array(MAX_FILE_SIZE_BYTES + 1)], { type: 'application/pdf' }), 'oversized.pdf');
    const sizeResult = await request(oversized, { 'Accept-Language': 'es-US,es;q=0.9' });
    assertSafeError(sizeResult, 'upload_file_too_large');
    assert.match(sizeResult.body.error, /supera 20 MB/i);

    const protectedUpload = new FormData();
    protectedUpload.append('pdf', new Blob(['not a pdf'], { type: 'application/pdf' }), 'test.pdf');
    const protectedResponse = await fetch(`${base}/api/admin/forms/9465/upload-official-pdf`, { method: 'POST', body: protectedUpload });
    assert.strictEqual(protectedResponse.status, 401, 'Upload parsing must not bypass the admin authorization gate');

    console.log('Justice Tax Solutions upload-boundary and customer-safe error tests passed');
  } finally {
    child.kill('SIGTERM');
    await Promise.race([new Promise((resolve) => child.once('exit', resolve)), wait(1500)]);
    try { fs.rmSync(runtimeRoot, { recursive: true, force: true }); } catch {}
  }
})().catch((error) => {
  console.error(error.stack || error);
  console.error(output);
  child.kill('SIGKILL');
  process.exit(1);
});
