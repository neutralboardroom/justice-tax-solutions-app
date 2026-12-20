const assert = require('assert');
const crypto = require('crypto');
const mfa = require('../src/mfa');
const rows = {};
let count = 0;
const store = {
  list(name, pred = null) { const items = rows[name] || []; return pred ? items.filter(pred) : items; },
  find(name, pred) { return this.list(name).find(pred) || null; },
  insert(name, item) { rows[name] ||= []; const record = { ...item, id: item.id || `${name}_${++count}`, created_at: new Date().toISOString(), updated_at: new Date().toISOString() }; rows[name].unshift(record); return record; },
  update(name, id, patch) { const row = this.find(name, r => r.id === id); Object.assign(row, patch, { updated_at: new Date().toISOString() }); return row; },
  sealSensitiveJson(value) { return { clear_for_test: value }; },
  openSensitiveJson(record) { return record.clear_for_test; }
};
const user = { id: 'u1', email: 'owner@example.com', role: 'owner' };
assert.strictEqual(mfa.mfaRequiredForUser(user, { NODE_ENV: 'production' }), true);
const start = mfa.startEnrollment(store, user);
const code = mfa.totp(start.secret);
const confirmed = mfa.confirmEnrollment(store, user, code);
assert.strictEqual(confirmed.recovery_codes.length, 10);
assert.strictEqual(mfa.publicMfaStatus(store, user).enrolled, true);
assert.strictEqual(mfa.verifyUserCode(store, user, mfa.totp(start.secret)).ok, true);
assert.strictEqual(mfa.verifyUserCode(store, user, confirmed.recovery_codes[0]).ok, true);
assert.strictEqual(mfa.verifyUserCode(store, user, confirmed.recovery_codes[0]).ok, false);
console.log('mfa tests passed');
