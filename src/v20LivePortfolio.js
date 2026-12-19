'use strict';

const PRODUCT = Object.freeze({
  id: 'justice-tax-solutions',
  name: 'Justice Tax Solutions',
  repository: 'neutralboardroom/justice-tax-solutions-app',
  render_service: 'justice-tax-solutions-app',
  staging_url: 'https://justice-tax-solutions-app.onrender.com',
  production_domain: 'justicetaxsolutions.com',
  repository_main_commit_observed: '2994d619fc01cd496ce075da1ea31c55b56985e0',
  repository_main_version_observed: '0.1.79',
  repository_observed_at: '2026-08-04T19:12:00-04:00'
});

const STATES = Object.freeze([
  'NOT_STARTED','SETUP_REQUIRED','BUILDING','QUALIFICATION_FAILED','QUALIFIED','STAGING',
  'STAGING_FAILED','STAGING_VERIFIED','PRODUCTION_PROMOTION','LIVE_UNVERIFIED','LIVE_VERIFIED',
  'DEGRADED','ROLLED_BACK','CLOSED_BY_GATE'
]);

function yes(env, key) { return String(env[key] || '').toLowerCase() === 'true'; }
function configured(env, key) { return Boolean(String(env[key] || '').trim()); }

function buildV20LiveReadiness({ version, env = process.env } = {}) {
  const database = configured(env, 'DATABASE_URL');
  const objectStorage = yes(env, 'SECURE_OBJECT_STORAGE_CONFIGURED');
  const backupRestore = yes(env, 'BACKUP_RESTORE_VERIFIED');
  const paymentConfig = ['STRIPE_SECRET_KEY','STRIPE_WEBHOOK_SECRET','STRIPE_PROFESSIONAL_PRICE_ID'].every((k) => configured(env, k));
  const paymentTests = yes(env, 'STRIPE_TEST_FLOW_VERIFIED') && yes(env, 'STRIPE_WEBHOOK_TEST_VERIFIED');
  const aiConfig = configured(env, 'SMARTER_JUSTICE_AI_GATEWAY_URL') && configured(env, 'SMARTER_JUSTICE_AI_GATEWAY_TOKEN');
  const aiTests = yes(env, 'AI_EVALUATION_SUITE_PASSED') && yes(env, 'AI_PRIVACY_REVIEW_PASSED') && yes(env, 'AI_PROMPT_INJECTION_TESTS_PASSED');
  const email = configured(env, 'RESEND_API_KEY') && configured(env, 'EMAIL_FROM');
  const spanish = yes(env, 'FULL_SPANISH_PARITY_VERIFIED') && yes(env, 'QUALIFIED_SPANISH_REVIEW_VERIFIED');
  const stagingHealth = yes(env, 'STAGING_HEALTH_VERIFIED');
  const liveHealth = yes(env, 'PRODUCTION_HEALTH_VERIFIED');
  const homepage = yes(env, 'V20_HOMEPAGE_SOURCE_ACCEPTED') || env.NODE_ENV !== 'production';
  const persistent = database && objectStorage && backupRestore;
  const paymentsOpen = paymentConfig && paymentTests && yes(env, 'OWNER_APPROVED_LIVE_PAYMENTS');
  const aiOpen = aiConfig && aiTests && yes(env, 'OWNER_APPROVED_LIVE_AI');
  const attorneyOpen = paymentsOpen && email && yes(env, 'PROFESSIONAL_IDENTITY_FLOW_VERIFIED');
  const stagingVerified = stagingHealth && spanish && persistent;
  const productionVerified = liveHealth && stagingVerified && yes(env, 'OWNER_APPROVED_PRODUCTION_PROMOTION');

  const capabilities = {
    homepage: { state: homepage ? 'QUALIFIED' : 'QUALIFICATION_FAILED', source_ready: homepage, verified_live: false },
    spanish: { state: spanish ? 'QUALIFIED' : 'QUALIFICATION_FAILED', source_ready: true, verified_live: false },
    persistence: { state: persistent ? 'QUALIFIED' : 'SETUP_REQUIRED', source_ready: true, verified_live: false },
    private_documents: { state: persistent && yes(env,'DOCUMENT_SECURITY_GATES_VERIFIED') ? 'QUALIFIED' : 'CLOSED_BY_GATE', source_ready: true, verified_live: false },
    payments: { state: paymentsOpen ? 'QUALIFIED' : 'CLOSED_BY_GATE', source_ready: true, verified_live: false },
    attorney_onboarding: { state: attorneyOpen ? 'QUALIFIED' : 'CLOSED_BY_GATE', source_ready: true, verified_live: false },
    ai_tools: { state: aiOpen ? 'QUALIFIED' : 'CLOSED_BY_GATE', source_ready: true, verified_live: false },
    email: { state: email ? 'QUALIFIED' : 'SETUP_REQUIRED', source_ready: true, verified_live: false },
    staging: { state: stagingVerified ? 'STAGING_VERIFIED' : 'SETUP_REQUIRED', source_ready: true, verified_live: stagingVerified },
    production: { state: productionVerified ? 'LIVE_VERIFIED' : 'LIVE_UNVERIFIED', source_ready: true, verified_live: productionVerified },
    rollback: { state: 'QUALIFIED', source_ready: true, verified_live: false }
  };

  const blockers = [];
  if (!database) blockers.push('Managed DATABASE_URL is not verified for the current deployment.');
  if (!objectStorage) blockers.push('Private persistent object storage is not verified.');
  if (!backupRestore) blockers.push('Backup and restore rehearsal is not verified.');
  if (!spanish) blockers.push('Full English/Spanish route, string, email, payment, AI, and authenticated-journey parity has not passed qualified review.');
  if (!paymentConfig || !paymentTests) blockers.push('Stripe product, price, signed webhook, idempotency, receipt, cancellation, and test lifecycle are not fully verified.');
  if (!aiConfig || !aiTests) blockers.push('Smarter Justice AI gateway identity, privacy controls, evaluation suite, injection tests, and emergency shutoff are not verified.');
  if (!email) blockers.push('Transactional email provider and sending identity are not verified.');
  if (!stagingHealth) blockers.push('The exact v0.1.139 commit has not passed protected staging health and journey verification.');
  if (!liveHealth) blockers.push('The production domain has not passed an uncached exact-version live audit.');

  return {
    schema: 'jts.v20LivePortfolioReadiness.v1',
    version: String(version || '0.1.139'),
    product: PRODUCT,
    state: productionVerified ? 'LIVE_VERIFIED' : stagingVerified ? 'STAGING_VERIFIED' : 'BLOCKED_OWNER_SETUP',
    capabilities,
    blockers,
    owner_action: blockers.length ? 'Complete the protected provider/service setup listed in DEPLOYMENT_HANDOFF.json; do not paste credentials into chat or source files.' : 'No owner setup blocker remains.',
    exact_release_required: true,
    production_claimed: productionVerified,
    secrets_included: false
  };
}

function publicV20Readiness(input = {}) {
  const result = buildV20LiveReadiness(input);
  return {
    schema: result.schema,
    version: result.version,
    product: result.product,
    state: result.state,
    capabilities: result.capabilities,
    blockers: result.blockers,
    owner_action: result.owner_action,
    production_claimed: result.production_claimed
  };
}

module.exports = { PRODUCT, STATES, buildV20LiveReadiness, publicV20Readiness };
