const crypto = require('crypto');

const PRIVILEGED_ROLES = new Set(['owner','admin','staff','professional','human_tax_specialist','ptin_preparer','accountant','bookkeeper','cpa','enrolled_agent','payroll_specialist','sales_tax_specialist','tax_attorney']);
const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function isPrivilegedRole(role = '') { return PRIVILEGED_ROLES.has(String(role || '').toLowerCase()); }
function mfaRequiredForUser(user = {}, env = process.env) {
  if (!isPrivilegedRole(user.role)) return String(env.CLIENT_MFA_REQUIRED || '').toLowerCase() === 'true';
  const configured = env.PRIVILEGED_MFA_REQUIRED ?? env.STAFF_MFA_REQUIRED ?? env.MFA_REQUIRED;
  if (configured == null || String(configured).trim() === '') return String(env.NODE_ENV || '').toLowerCase() === 'production';
  return String(configured).toLowerCase() === 'true';
}

function base32Encode(buffer) {
  let bits = '';
  for (const byte of buffer) bits += byte.toString(2).padStart(8, '0');
  let output = '';
  for (let index = 0; index < bits.length; index += 5) output += BASE32_ALPHABET[parseInt(bits.slice(index, index + 5).padEnd(5, '0'), 2)];
  return output;
}

function base32Decode(value = '') {
  const clean = String(value || '').toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = '';
  for (const char of clean) {
    const index = BASE32_ALPHABET.indexOf(char);
    if (index < 0) throw new Error('Invalid base32 secret.');
    bits += index.toString(2).padStart(5, '0');
  }
  const bytes = [];
  for (let index = 0; index + 8 <= bits.length; index += 8) bytes.push(parseInt(bits.slice(index, index + 8), 2));
  return Buffer.from(bytes);
}

function hotp(secret, counter, digits = 6) {
  const key = Buffer.isBuffer(secret) ? secret : base32Decode(secret);
  const counterBuffer = Buffer.alloc(8);
  counterBuffer.writeBigUInt64BE(BigInt(counter));
  const digest = crypto.createHmac('sha1', key).update(counterBuffer).digest();
  const offset = digest[digest.length - 1] & 0x0f;
  const code = ((digest[offset] & 0x7f) << 24) | ((digest[offset + 1] & 0xff) << 16) | ((digest[offset + 2] & 0xff) << 8) | (digest[offset + 3] & 0xff);
  return String(code % (10 ** digits)).padStart(digits, '0');
}

function totp(secret, { timestamp = Date.now(), period = 30, digits = 6 } = {}) { return hotp(secret, Math.floor(timestamp / 1000 / period), digits); }
function verifyTotp(secret, code, { timestamp = Date.now(), period = 30, digits = 6, window = 1 } = {}) {
  const clean = String(code || '').replace(/\s/g, '');
  if (!new RegExp(`^\\d{${digits}}$`).test(clean)) return false;
  const current = Math.floor(timestamp / 1000 / period);
  for (let offset = -window; offset <= window; offset += 1) {
    const expected = hotp(secret, current + offset, digits);
    const a = Buffer.from(expected); const b = Buffer.from(clean);
    if (a.length === b.length && crypto.timingSafeEqual(a, b)) return true;
  }
  return false;
}

function createSecret() { return base32Encode(crypto.randomBytes(20)); }
function otpauthUri({ secret, email, issuer = 'Justice Tax Solutions' }) {
  const label = `${issuer}:${String(email || 'account')}`;
  return `otpauth://totp/${encodeURIComponent(label)}?secret=${encodeURIComponent(secret)}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=30`;
}
function recoveryCode() { return `${crypto.randomBytes(3).toString('hex').toUpperCase()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`; }
function recoveryHash(code, userId) { const salt = process.env.MFA_RECOVERY_HASH_SALT || process.env.JWT_SECRET || 'change-me'; return crypto.createHash('sha256').update(`${salt}:${userId}:${String(code || '').toUpperCase()}`).digest('hex'); }

function credentialForUser(store, userId) { return store.find('mfa_credentials', (row) => row.user_id === userId && !row.deleted_at && ['pending','active'].includes(row.status)); }
function publicMfaStatus(store, user = {}) {
  const credential = credentialForUser(store, user.id);
  const unused = store.list('mfa_recovery_codes', (row) => row.user_id === user.id && row.status === 'active' && !row.used_at && !row.deleted_at).length;
  return { required: mfaRequiredForUser(user), privileged_role: isPrivilegedRole(user.role), enrolled: Boolean(credential && credential.status === 'active'), enrollment_status: credential ? credential.status : 'not_started', method: credential ? credential.method : 'totp', recovery_codes_remaining: unused, last_verified_at: credential ? credential.last_verified_at || '' : '' };
}

function startEnrollment(store, user, { issuer = 'Justice Tax Solutions' } = {}) {
  const prior = credentialForUser(store, user.id);
  if (prior) store.update('mfa_credentials', prior.id, { status: 'superseded', superseded_at: new Date().toISOString() });
  for (const row of store.list('mfa_recovery_codes', (item) => item.user_id === user.id && !item.deleted_at)) store.update('mfa_recovery_codes', row.id, { status: 'superseded', superseded_at: new Date().toISOString() });
  const secret = createSecret();
  const credential = store.insert('mfa_credentials', { user_id: user.id, method: 'totp', status: 'pending', secret_vault: store.sealSensitiveJson({ secret }), issuer, account_label: user.email || user.id, enrollment_started_at: new Date().toISOString() });
  store.insert('mfa_events', { user_id: user.id, credential_id: credential.id, type: 'enrollment_started', role: user.role || '' });
  return { credential, secret, otpauth_uri: otpauthUri({ secret, email: user.email, issuer }) };
}

function confirmEnrollment(store, user, code) {
  const credential = credentialForUser(store, user.id);
  if (!credential || credential.status !== 'pending') throw new Error('No pending MFA enrollment was found.');
  const { secret } = store.openSensitiveJson(credential.secret_vault || {});
  if (!verifyTotp(secret, code)) throw new Error('The authenticator code is not valid. Check the device time and try again.');
  const codes = Array.from({ length: 10 }, recoveryCode);
  for (const codeValue of codes) store.insert('mfa_recovery_codes', { user_id: user.id, credential_id: credential.id, code_hash: recoveryHash(codeValue, user.id), status: 'active' });
  const updated = store.update('mfa_credentials', credential.id, { status: 'active', enrolled_at: new Date().toISOString(), last_verified_at: new Date().toISOString() });
  store.insert('mfa_events', { user_id: user.id, credential_id: credential.id, type: 'enrollment_confirmed', role: user.role || '' });
  return { credential: updated, recovery_codes: codes };
}

function verifyUserCode(store, user, code) {
  const credential = credentialForUser(store, user.id);
  if (!credential || credential.status !== 'active') return { ok: false, error: 'MFA is not enrolled for this account.' };
  const clean = String(code || '').trim().toUpperCase();
  if (/^\d{6}$/.test(clean)) {
    const { secret } = store.openSensitiveJson(credential.secret_vault || {});
    if (!verifyTotp(secret, clean)) return { ok: false, error: 'The authenticator code is not valid.' };
    store.update('mfa_credentials', credential.id, { last_verified_at: new Date().toISOString(), failed_attempts: 0 });
    store.insert('mfa_events', { user_id: user.id, credential_id: credential.id, type: 'totp_verified', role: user.role || '' });
    return { ok: true, method: 'totp' };
  }
  const codeHash = recoveryHash(clean, user.id);
  const recovery = store.find('mfa_recovery_codes', (row) => row.user_id === user.id && row.status === 'active' && !row.used_at && row.code_hash === codeHash && !row.deleted_at);
  if (!recovery) return { ok: false, error: 'The MFA or recovery code is not valid.' };
  store.update('mfa_recovery_codes', recovery.id, { status: 'used', used_at: new Date().toISOString() });
  store.update('mfa_credentials', credential.id, { last_verified_at: new Date().toISOString() });
  store.insert('mfa_events', { user_id: user.id, credential_id: credential.id, type: 'recovery_code_used', role: user.role || '' });
  return { ok: true, method: 'recovery_code' };
}

function regenerateRecoveryCodes(store, user, code) {
  const verified = verifyUserCode(store, user, code);
  if (!verified.ok) throw new Error(verified.error);
  for (const row of store.list('mfa_recovery_codes', (item) => item.user_id === user.id && item.status === 'active' && !item.deleted_at)) store.update('mfa_recovery_codes', row.id, { status: 'superseded', superseded_at: new Date().toISOString() });
  const credential = credentialForUser(store, user.id);
  const codes = Array.from({ length: 10 }, recoveryCode);
  for (const codeValue of codes) store.insert('mfa_recovery_codes', { user_id: user.id, credential_id: credential.id, code_hash: recoveryHash(codeValue, user.id), status: 'active' });
  store.insert('mfa_events', { user_id: user.id, credential_id: credential.id, type: 'recovery_codes_regenerated', role: user.role || '' });
  return codes;
}

module.exports = { PRIVILEGED_ROLES, isPrivilegedRole, mfaRequiredForUser, base32Encode, base32Decode, hotp, totp, verifyTotp, createSecret, otpauthUri, credentialForUser, publicMfaStatus, startEnrollment, confirmEnrollment, verifyUserCode, regenerateRecoveryCodes };
