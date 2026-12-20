'use strict';

const assert = require('assert');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const { dependencyEvidenceSummary, dependencySbom } = require('../src/dependencyProvenance');

const root = path.join(__dirname, '..');
const pkg = require('../package.json');
const lock = require('../package-lock.json');
const sha256 = (filePath) => crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
const evidence = dependencyEvidenceSummary();
const sbom = dependencySbom();

assert.strictEqual(pkg.dependencies.multer, '2.5.0');
assert.strictEqual(pkg.dependencies.pdfkit, '0.19.1');
assert.strictEqual(lock.packages['node_modules/multer'].version, '2.5.0');
assert.strictEqual(lock.packages['node_modules/pdfkit'].version, '0.19.1');
assert.ok(!lock.packages['node_modules/jpeg-exif'], 'Unsupported jpeg-exif dependency must be absent');
assert.strictEqual(evidence.version, pkg.version);
assert.strictEqual(evidence.package_lock_sha256, sha256(path.join(root, 'package-lock.json')));
assert.strictEqual(evidence.package_json_sha256, sha256(path.join(root, 'package.json')));
assert.strictEqual(evidence.npm_audit.status, 'passed_zero_reported_vulnerabilities');
assert.strictEqual(evidence.npm_audit.vulnerabilities.total, 0);
assert(['live_npm_audit','verified_previous_snapshot_same_dependency_graph'].includes(evidence.npm_audit.source), 'audit evidence must disclose whether it came from a live registry check or a strictly matched prior snapshot');
if (evidence.npm_audit.source === 'verified_previous_snapshot_same_dependency_graph') assert.strictEqual(evidence.npm_audit.registry_recheck_pending, true);
assert.strictEqual(evidence.modernization_checks.multer_legacy_1x_absent, true);
assert.strictEqual(evidence.modernization_checks.unsupported_jpeg_exif_absent, true);
assert.strictEqual(evidence.modernization_checks.multer_resolved_version, '2.5.0');
assert.strictEqual(evidence.modernization_checks.pdfkit_resolved_version, '0.19.1');
assert.strictEqual(sbom.bomFormat, 'CycloneDX');
assert.strictEqual(sbom.specVersion, '1.6');
assert.ok(Array.isArray(sbom.components) && sbom.components.length === evidence.component_count);
assert.ok(sbom.components.some((component) => component.name === 'multer' && component.version === '2.5.0'));
assert.ok(sbom.components.some((component) => component.name === 'pdfkit' && component.version === '0.19.1'));
assert.ok(!sbom.components.some((component) => component.name === 'jpeg-exif'));

const port = 23000 + Math.floor(Math.random() * 1000);
const runtimeRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'jts-dependency-evidence-'));
const env = {
  ...process.env,
  PORT: String(port),
  NODE_ENV: 'test',
  PUBLIC_BASE_URL: `http://127.0.0.1:${port}`,
  DEFAULT_PUBLIC_BASE_URL: `http://127.0.0.1:${port}`,
  JWT_SECRET: 'test-jwt-secret-with-enough-length-for-dependency-tests',
  ADMIN_TOKEN: 'test-admin-dependency-token',
  DATA_DIR: path.join(runtimeRoot, 'data'),
  UPLOAD_DIR: path.join(runtimeRoot, 'uploads')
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

(async () => {
  try {
    await waitForServer();
    const blocked = await fetch(`${base}/api/admin/dependency-provenance`);
    assert.strictEqual(blocked.status, 401);

    const response = await fetch(`${base}/api/admin/dependency-provenance`, { headers: { 'x-admin-token': 'test-admin-dependency-token' } });
    assert.strictEqual(response.status, 200);
    assert.match(response.headers.get('cache-control') || '', /no-store/);
    const body = await response.json();
    assert.strictEqual(body.ok, true);
    assert.strictEqual(body.evidence.version, pkg.version);
    assert.strictEqual(body.evidence.npm_audit.vulnerabilities.total, 0);
    assert.ok(!JSON.stringify(body).includes('node_modules/'), 'Summary endpoint should not expose local dependency paths');

    const sbomResponse = await fetch(`${base}/api/admin/dependency-sbom`, { headers: { 'x-admin-token': 'test-admin-dependency-token' } });
    assert.strictEqual(sbomResponse.status, 200);
    const sbomBody = await sbomResponse.json();
    assert.strictEqual(sbomBody.sbom.bomFormat, 'CycloneDX');
    assert.strictEqual(sbomBody.sbom.components.length, evidence.component_count);

    console.log('Justice Tax Solutions dependency provenance, SBOM, and protected owner API tests passed');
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
