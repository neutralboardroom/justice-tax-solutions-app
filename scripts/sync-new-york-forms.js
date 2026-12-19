'use strict';

const fs = require('fs');
const path = require('path');
const https = require('https');
const crypto = require('crypto');

const ROOT = path.resolve(__dirname, '..');
const DIR = path.join(ROOT, 'assets', 'official-forms', 'new-york-personal-income-tax');
const MANIFEST_PATH = path.join(DIR, 'manifest.json');
const DRY_RUN = process.argv.includes('--dry-run');
const MAX_BYTES = Number(process.env.NY_FORM_MAX_BYTES || 30 * 1024 * 1024);
const ALLOWED_HOSTS = new Set(['www.tax.ny.gov', 'tax.ny.gov', 'www.nyc.gov', 'nyc.gov']);

function assertOfficialUrl(raw, label) {
  if (!raw) return null;
  const url = new URL(raw);
  if (url.protocol !== 'https:' || !ALLOWED_HOSTS.has(url.hostname.toLowerCase())) {
    throw new Error(`${label} must use HTTPS on an approved official New York domain.`);
  }
  return url;
}

function requestBuffer(url, redirects = 0) {
  if (redirects > 6) return Promise.reject(new Error('Too many redirects.'));
  assertOfficialUrl(url.toString(), 'Redirected source URL');
  return new Promise((resolve, reject) => {
    const req = https.get(url, { headers: { 'User-Agent': 'JusticeTaxSolutions-OfficialFormSync/0.1.88', Accept: 'application/pdf' }, timeout: 30000 }, (res) => {
      const status = Number(res.statusCode || 0);
      if ([301, 302, 303, 307, 308].includes(status)) {
        const location = res.headers.location;
        res.resume();
        if (!location) return reject(new Error(`Redirect from ${url} omitted Location.`));
        const next = new URL(location, url);
        try { assertOfficialUrl(next.toString(), 'Redirected source URL'); } catch (error) { return reject(error); }
        return resolve(requestBuffer(next, redirects + 1));
      }
      if (status !== 200) {
        res.resume();
        return reject(new Error(`HTTP ${status} from ${url}`));
      }
      const chunks = [];
      let size = 0;
      res.on('data', (chunk) => {
        size += chunk.length;
        if (size > MAX_BYTES) {
          req.destroy(new Error(`PDF exceeds ${MAX_BYTES} bytes.`));
          return;
        }
        chunks.push(chunk);
      });
      res.on('end', () => resolve({ buffer: Buffer.concat(chunks), finalUrl: url.toString(), contentType: String(res.headers['content-type'] || '') }));
    });
    req.on('timeout', () => req.destroy(new Error('Request timed out.')));
    req.on('error', reject);
  });
}

function validatePdf(buffer, label) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 8 || buffer.subarray(0, 5).toString('ascii') !== '%PDF-') {
    throw new Error(`${label} did not return a valid PDF signature.`);
  }
}

function atomicWrite(target, buffer) {
  const temp = `${target}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(temp, buffer, { mode: 0o600 });
  fs.renameSync(temp, target);
}

function checksum(buffer) { return crypto.createHash('sha256').update(buffer).digest('hex'); }

async function capture(urlText, fileName, label) {
  const source = assertOfficialUrl(urlText, label);
  const result = await requestBuffer(source);
  validatePdf(result.buffer, label);
  const target = path.join(DIR, fileName);
  atomicWrite(target, result.buffer);
  return { path: target, sha256: checksum(result.buffer), size_bytes: result.buffer.length, content_type: result.contentType, final_source_url: result.finalUrl };
}

async function main() {
  const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
  if (!Array.isArray(manifest.forms) || manifest.forms.length === 0) throw new Error('Manifest has no forms.');
  const seen = new Set();
  for (const item of manifest.forms) {
    if (!item.form || seen.has(item.form)) throw new Error(`Missing or duplicate form: ${item.form || '(blank)'}`);
    seen.add(item.form);
    assertOfficialUrl(item.source_url, `${item.form} source URL`);
    if (item.instructions_url) assertOfficialUrl(item.instructions_url, `${item.form} instructions URL`);
    if (Number(item.tax_year) !== 2025) throw new Error(`${item.form} is not registered for tax year 2025.`);
    if (!['green', 'yellow', 'red'].includes(item.readiness)) throw new Error(`${item.form} has invalid readiness.`);
    if (item.captured === true && (!item.sha256 || !item.file_name || !fs.existsSync(path.join(DIR, item.file_name)))) {
      throw new Error(`${item.form} claims capture without a local file and checksum.`);
    }
  }
  if (DRY_RUN) {
    console.log(`Validated ${manifest.forms.length} official New York form source records. No network requests made.`);
    return;
  }
  for (const item of manifest.forms) {
    process.stdout.write(`Capturing ${item.form}... `);
    const form = await capture(item.source_url, item.file_name, `${item.form} form`);
    Object.assign(item, { captured: true, captured_at: new Date().toISOString(), sha256: form.sha256, size_bytes: form.size_bytes, content_type: form.content_type, final_source_url: form.final_source_url });
    if (item.instructions_url) {
      const instructions = await capture(item.instructions_url, item.instructions_file_name, `${item.form} instructions`);
      Object.assign(item, { instructions_captured: true, instructions_sha256: instructions.sha256, instructions_size_bytes: instructions.size_bytes, instructions_final_source_url: instructions.final_source_url });
    }
    atomicWrite(MANIFEST_PATH, Buffer.from(JSON.stringify(manifest, null, 2) + '\n'));
    console.log('done');
  }
  manifest.synced_at = new Date().toISOString();
  atomicWrite(MANIFEST_PATH, Buffer.from(JSON.stringify(manifest, null, 2) + '\n'));
  console.log(`Captured and checksummed ${manifest.forms.length} official New York form records.`);
}

main().catch((error) => { console.error(error.stack || error.message); process.exitCode = 1; });
