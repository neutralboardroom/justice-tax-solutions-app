'use strict';

const crypto = require('crypto');
const featurePolicy = require('../config/v22-feature-flags.json');
const bilingualContent = require('../assets/v22-bilingual-content.json');

const PRODUCT = Object.freeze({
  id: 'justice-tax-solutions',
  name: 'Justice Tax Solutions',
  version: '0.1.141',
  repository: 'neutralboardroom/justice-tax-solutions-app',
  renderService: 'justice-tax-solutions-app',
  stagingUrl: 'https://justice-tax-solutions-app.onrender.com',
  productionDomain: 'justicetaxsolutions.com',
  repositoryMainCommitObserved: '2994d619fc01cd496ce075da1ea31c55b56985e0',
  repositoryMainVersionObserved: '0.1.79',
  releaseCommit: '0000000000000000000000000000000000000000',
  commitState: 'UNCOMMITTED_SOURCE_ARTIFACT'
});

const DATA_GOVERNANCE = Object.freeze({
  schema: 'jts.v22DataGovernance.v1',
  classifications: {
    PUBLIC: { retention: 'while current and useful', examples: ['public pages', 'public professional profiles'] },
    ACCOUNT: { retention: 'account lifetime plus 30 days after verified deletion request', examples: ['email address', 'account preferences'] },
    SENSITIVE_TAX: { retention: 'case lifetime plus 90 days unless a shorter verified request or legal hold applies', examples: ['tax records', 'case notes', 'agency notices'] },
    SECURITY: { retention: '400 days', examples: ['authentication events', 'authorization audit records'] },
    PAYMENT_METADATA: { retention: '7 years when legally required; card data must remain with the payment provider', examples: ['invoice and subscription identifiers'] }
  },
  minimization: 'Do not collect SSNs, full account numbers, or permanent credentials in public forms or release artifacts.',
  privacyRequests: {
    export: 'SOURCE_READY_PROVIDER_AND_IDENTITY_ACCEPTANCE_PENDING',
    deletion: 'SOURCE_READY_PROVIDER_AND_IDENTITY_ACCEPTANCE_PENDING',
    correction: 'SOURCE_READY_PROVIDER_AND_IDENTITY_ACCEPTANCE_PENDING',
    accessAudit: 'SOURCE_READY_PROVIDER_AND_IDENTITY_ACCEPTANCE_PENDING'
  }
});

const RECOVERY_POLICY = Object.freeze({
  schema: 'jts.v22RecoveryPolicy.v1',
  rpo: '24 hours',
  rto: '4 hours',
  databaseRestore: 'CLOSED_BY_GATE',
  documentRestore: 'CLOSED_BY_GATE',
  lastDrillAt: null,
  incidentOwner: 'Justice Tax Solutions owner or delegated operations lead',
  reason: 'No provider-bound backup and restore drill is proven for the exact release.'
});

const UX_BUDGETS = Object.freeze({
  schema: 'jts.v22UxBudgets.v1',
  homepageHtmlBytes: 50000,
  firstViewPrimaryActions: 1,
  firstViewStartingChoices: 3,
  cumulativeLayoutShift: 0.1,
  interactionLatencyMsP75: 200,
  largestContentfulPaintMsP75: 2500,
  monthlyAvailabilityPercent: 99.9,
  criticalJourneyErrorRatePercent: 1,
  sourceMeasurementState: 'PASS',
  liveMeasurementState: 'CLOSED_BY_GATE'
});

function truthy(value) {
  return ['1', 'true', 'yes', 'on'].includes(String(value || '').trim().toLowerCase());
}

function configured(value) {
  return Boolean(String(value || '').trim());
}

function flagState(env, name, prerequisites = []) {
  const policy = featurePolicy.flags[name];
  const requested = truthy(env[policy.environmentVariable]);
  const killed = truthy(env[policy.killSwitchVariable]);
  const prerequisitesPassed = prerequisites.every(Boolean);
  const enabled = requested && !killed && prerequisitesPassed;
  return {
    requested,
    killSwitchActive: killed,
    prerequisitesPassed,
    enabled,
    state: killed ? 'EMERGENCY_CLOSED' : enabled ? 'VERIFIED_OPEN' : 'CLOSED'
  };
}

function productionAuthorization(env, version) {
  const id = String(env.V22_PRODUCTION_AUTHORIZATION_ID || '').trim();
  const status = String(env.V22_PRODUCTION_AUTHORIZATION_STATUS || 'DRAFT').trim().toUpperCase();
  const product = String(env.V22_PRODUCTION_AUTHORIZATION_PRODUCT_ID || '').trim();
  const repository = String(env.V22_PRODUCTION_AUTHORIZATION_REPOSITORY || '').trim();
  const releaseVersion = String(env.V22_PRODUCTION_AUTHORIZATION_VERSION || '').trim();
  const expiresAt = String(env.V22_PRODUCTION_AUTHORIZATION_EXPIRES_AT || '').trim();
  const now = Date.now();
  const notExpired = !expiresAt || (!Number.isNaN(Date.parse(expiresAt)) && Date.parse(expiresAt) > now);
  const exactMatch = Boolean(id) && status === 'ACTIVE' && product === PRODUCT.id && repository === PRODUCT.repository && releaseVersion === version && notExpired;
  return {
    authorizationId: id || 'NONE',
    status,
    exactMatch,
    notExpired,
    productId: product || 'UNBOUND',
    repository: repository || 'UNBOUND',
    version: releaseVersion || 'UNBOUND',
    expiresAt: expiresAt || null,
    productionPromotionAllowed: exactMatch
  };
}

function contentDigest() {
  return crypto.createHash('sha256').update(JSON.stringify(bilingualContent.strings)).digest('hex');
}

function buildV22ControlPlane({ version = PRODUCT.version, env = process.env } = {}) {
  const database = configured(env.DATABASE_URL);
  const objectStorage = truthy(env.SECURE_OBJECT_STORAGE_CONFIGURED);
  const tenantAuth = truthy(env.TENANT_AUTHORIZATION_VERIFIED);
  const restoreDrill = truthy(env.BACKUP_RESTORE_VERIFIED) && truthy(env.V22_RESTORE_DRILL_VERIFIED);
  const email = configured(env.RESEND_API_KEY) && configured(env.EMAIL_FROM) && truthy(env.EMAIL_DELIVERABILITY_VERIFIED);
  const paymentProvider = ['STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET', 'STRIPE_PROFESSIONAL_PRICE_ID'].every((key) => configured(env[key]));
  const paymentOps = paymentProvider && truthy(env.STRIPE_TEST_FLOW_VERIFIED) && truthy(env.STRIPE_WEBHOOK_TEST_VERIFIED) && truthy(env.STRIPE_RECONCILIATION_VERIFIED);
  const aiProvider = configured(env.SMARTER_JUSTICE_AI_GATEWAY_URL) && configured(env.SMARTER_JUSTICE_AI_GATEWAY_TOKEN);
  const aiOps = aiProvider && truthy(env.AI_EVALUATION_SUITE_PASSED) && truthy(env.AI_PRIVACY_REVIEW_PASSED) && truthy(env.AI_PROMPT_INJECTION_TESTS_PASSED) && truthy(env.AI_HUMAN_ESCALATION_VERIFIED);
  const spanishPublic = truthy(env.V22_SPANISH_PUBLIC_SOURCE_PARITY_VERIFIED);
  const spanishQualified = truthy(env.V22_QUALIFIED_SPANISH_REVIEW_VERIFIED);
  const staging = truthy(env.V22_STAGING_EXACT_COMMIT_VERIFIED) && truthy(env.STAGING_HEALTH_VERIFIED) && truthy(env.V22_STAGING_CRITICAL_JOURNEYS_VERIFIED);
  const live = truthy(env.V22_PRODUCTION_EXACT_COMMIT_VERIFIED) && truthy(env.PRODUCTION_HEALTH_VERIFIED) && truthy(env.V22_UNCACHED_LIVE_JOURNEYS_VERIFIED);
  const authorization = productionAuthorization(env, version);

  const persistenceReady = database && objectStorage && tenantAuth && restoreDrill;
  const flags = {
    payments: flagState(env, 'payments', [paymentOps]),
    ai_tools: flagState(env, 'ai_tools', [aiOps]),
    private_document_uploads: flagState(env, 'private_document_uploads', [persistenceReady]),
    professional_messaging: flagState(env, 'professional_messaging', [email, tenantAuth]),
    attorney_subscriptions: flagState(env, 'attorney_subscriptions', [paymentOps, email, tenantAuth])
  };

  const gates = {
    identity: { state: PRODUCT.commitState === 'COMMITTED' ? 'PASS' : 'CLOSED_BY_GATE', reason: 'The exact v0.1.141 source artifact is not yet bound to a Git commit.', evidence: ['V22_ARTIFACT_BINDING_AND_ROUTING_RECEIPT.json'] },
    product: { state: 'PASS', reason: 'Simple bilingual source view and source-level specialty controls pass.', evidence: ['docs/v0.1.141-homepage-simplicity-performance.json', 'assets/v22-bilingual-content.json', 'docs/v0.1.141-provider-activation-evidence.json'] },
    user_data: { state: persistenceReady ? 'PASS' : 'CLOSED_BY_GATE', reason: persistenceReady ? 'Provider-bound persistence and restore gates pass.' : 'Managed persistence, tenant authorization, private storage, and restore drill are not all verified.', evidence: ['docs/v0.1.141-data-continuity-acceptance.json'] },
    revenue: { state: flags.payments.enabled && flags.attorney_subscriptions.enabled ? 'PASS' : 'CLOSED_BY_GATE', reason: 'Payments and subscriptions remain closed until signed webhooks, idempotency, lifecycle, support, and reconciliation pass.', evidence: ['docs/v0.1.141-payment-readiness-acceptance.json'] },
    ai: { state: flags.ai_tools.enabled ? 'PASS' : 'CLOSED_BY_GATE', reason: 'AI remains closed until exact gateway identity, privacy, injection, bilingual evaluation, sources, escalation, and kill-switch gates pass.', evidence: ['docs/v0.1.141-ai-readiness-acceptance.json'] },
    operations: { state: email && restoreDrill ? 'PASS' : 'CLOSED_BY_GATE', reason: 'Email deliverability, incident, monitoring, and recovery evidence are not all provider-verified.', evidence: ['docs/v0.1.141-recovery-readiness.json', 'docs/v0.1.141-owner-action.json'] },
    quality: { state: 'CLOSED_BY_GATE', reason: 'Source tests pass, but clean dependency installation and vulnerability audit are externally blocked.', evidence: ['docs/v0.1.141-supply-chain-acceptance.json'] },
    staging: { state: staging ? 'PASS' : 'CLOSED_BY_GATE', reason: 'No protected staging receipt exists for the exact v0.1.141 commit.', evidence: ['DEPLOYMENT_HANDOFF.json'] },
    authorization: { state: authorization.productionPromotionAllowed ? 'PASS' : 'CLOSED_BY_GATE', reason: 'No active exact product-scoped production authorization matches v0.1.141.', evidence: ['PRODUCTION_AUTHORIZATION.json'] },
    production: { state: live && staging && authorization.productionPromotionAllowed ? 'PASS' : 'CLOSED_BY_GATE', reason: 'No uncached canonical-domain acceptance exists for the exact release.', evidence: ['RELEASE_GATE_SUMMARY.json'] }
  };

  const blockers = Object.entries(gates).filter(([, gate]) => gate.state !== 'PASS').map(([name, gate]) => ({ gate: name, reason: gate.reason }));
  return {
    schema: 'jts.v22ControlPlane.v1',
    version,
    product: PRODUCT,
    overallState: blockers.length ? 'CLOSED_BY_GATE' : 'PASS',
    authorization,
    featureFlags: flags,
    dataGovernance: DATA_GOVERNANCE,
    recovery: { ...RECOVERY_POLICY, databaseRestore: restoreDrill ? 'PASS' : 'CLOSED_BY_GATE', documentRestore: restoreDrill ? 'PASS' : 'CLOSED_BY_GATE', overallState: restoreDrill ? 'PASS' : 'CLOSED_BY_GATE' },
    uxBudgets: UX_BUDGETS,
    bilingual: {
      sourceContentDigest: contentDigest(),
      sourceParity: 'PASS',
      qualifiedHumanReview: spanishQualified ? 'PASS' : 'CLOSED_BY_GATE',
      publicSourceRuntimeGate: spanishPublic ? 'PASS' : 'CLOSED_BY_GATE',
      liveJourney: live && spanishQualified ? 'PASS' : 'CLOSED_BY_GATE'
    },
    gates,
    blockers,
    ownerAction: {
      actionId: 'JTS-V22-OWNER-001',
      state: 'OPEN',
      exactStep: 'Use the bilingual activation checklist and OWNER_ACTION.json to complete one provider gate at a time in protected staging; do not paste credentials into chat or source files.',
      nextAutomaticStep: 'Run exact-commit staging qualification, then validate a matching production authorization before any production promotion.'
    },
    stagingClaimed: staging,
    productionClaimed: live && authorization.productionPromotionAllowed,
    secretsIncluded: false
  };
}

function publicV22ControlPlane(input = {}) {
  const result = buildV22ControlPlane(input);
  return {
    schema: result.schema,
    version: result.version,
    product: { id: result.product.id, name: result.product.name, productionDomain: result.product.productionDomain },
    overallState: result.overallState,
    featureFlags: result.featureFlags,
    uxBudgets: result.uxBudgets,
    bilingual: result.bilingual,
    gates: result.gates,
    blockers: result.blockers,
    ownerAction: result.ownerAction,
    stagingClaimed: result.stagingClaimed,
    productionClaimed: result.productionClaimed
  };
}

module.exports = {
  PRODUCT,
  DATA_GOVERNANCE,
  RECOVERY_POLICY,
  UX_BUDGETS,
  buildV22ControlPlane,
  publicV22ControlPlane,
  productionAuthorization,
  contentDigest
};
