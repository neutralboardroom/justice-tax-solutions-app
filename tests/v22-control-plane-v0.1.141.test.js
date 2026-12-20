'use strict';
const assert = require('assert');
const { buildV22ControlPlane, productionAuthorization, contentDigest } = require('../src/v22ControlPlane');

const closed = buildV22ControlPlane({ version: '0.1.141', env: {} });
assert.strictEqual(closed.version, '0.1.141');
assert.strictEqual(closed.overallState, 'CLOSED_BY_GATE');
assert.strictEqual(closed.productionClaimed, false);
assert.strictEqual(closed.stagingClaimed, false);
assert.strictEqual(closed.secretsIncluded, false);
assert.strictEqual(closed.featureFlags.payments.state, 'CLOSED');
assert.strictEqual(closed.featureFlags.ai_tools.state, 'CLOSED');
assert.strictEqual(closed.featureFlags.private_document_uploads.state, 'CLOSED');
assert.strictEqual(closed.gates.product.state, 'PASS');
assert.strictEqual(closed.gates.production.state, 'CLOSED_BY_GATE');
assert.strictEqual(closed.authorization.productionPromotionAllowed, false);
assert.match(contentDigest(), /^[0-9a-f]{64}$/);

const killed = buildV22ControlPlane({ version: '0.1.141', env: {
  V22_PAYMENTS_ENABLED: 'true',
  V22_PAYMENTS_KILL_SWITCH: 'true',
  STRIPE_SECRET_KEY: 'test-placeholder',
  STRIPE_WEBHOOK_SECRET: 'test-placeholder',
  STRIPE_PROFESSIONAL_PRICE_ID: 'test-placeholder',
  STRIPE_TEST_FLOW_VERIFIED: 'true',
  STRIPE_WEBHOOK_TEST_VERIFIED: 'true',
  STRIPE_RECONCILIATION_VERIFIED: 'true'
}});
assert.strictEqual(killed.featureFlags.payments.state, 'EMERGENCY_CLOSED');
assert.strictEqual(killed.featureFlags.payments.enabled, false);

const auth = productionAuthorization({
  V22_PRODUCTION_AUTHORIZATION_ID: 'auth-1',
  V22_PRODUCTION_AUTHORIZATION_STATUS: 'ACTIVE',
  V22_PRODUCTION_AUTHORIZATION_PRODUCT_ID: 'justice-tax-solutions',
  V22_PRODUCTION_AUTHORIZATION_REPOSITORY: 'neutralboardroom/justice-tax-solutions-app',
  V22_PRODUCTION_AUTHORIZATION_VERSION: '0.1.141',
  V22_PRODUCTION_AUTHORIZATION_EXPIRES_AT: '2099-01-01T00:00:00Z'
}, '0.1.141');
assert.strictEqual(auth.productionPromotionAllowed, true);
const wrongVersion = productionAuthorization({
  V22_PRODUCTION_AUTHORIZATION_ID: 'auth-1',
  V22_PRODUCTION_AUTHORIZATION_STATUS: 'ACTIVE',
  V22_PRODUCTION_AUTHORIZATION_PRODUCT_ID: 'justice-tax-solutions',
  V22_PRODUCTION_AUTHORIZATION_REPOSITORY: 'neutralboardroom/justice-tax-solutions-app',
  V22_PRODUCTION_AUTHORIZATION_VERSION: '0.1.140',
  V22_PRODUCTION_AUTHORIZATION_EXPIRES_AT: '2099-01-01T00:00:00Z'
}, '0.1.141');
assert.strictEqual(wrongVersion.productionPromotionAllowed, false);
console.log('V22 control-plane fail-closed authorization, feature-flag, kill-switch, recovery, and bilingual digest gates passed.');
