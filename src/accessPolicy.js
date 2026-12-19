const { URL } = require('url');

const STAFF_HTML_PAGES = new Set([
  'customer-experience.html',
  'document-verification.html',
  'document-intelligence-review.html',
  'experience-polish.html',
  'forms-upload-checklist.html',
  'live-client-flow.html',
  'official-form-release-center.html',
  'official-irs-form-workspace.html',
  'official-irs-form-review.html',
  'platform-continuity-polish.html',
  'platform-data-continuity.html',
  'platform-polish-audit.html',
  'professional-profile-operations.html',
  'prior-return-review-marketing.html',
  'release-continuity.html',
  'spanish-language-audit.html',
  'staff-cockpit.html',
  'staff-profile-source-currentness-review.html',
  'staff-pilot-ops.html',
  'staff-sla.html',
  'staff-tasks.html',
  'staff.html',
  'unified-tax-start-audit.html'
]);

const ADMIN_HTML_PAGES = new Set([
  'admin.html',
  'brand-system.html',
  'competitive-intelligence.html',
  'controlled-public-launch-closeout.html',
  'deployment-readiness.html',
  'founder-next-steps.html',
  'go-live.html',
  'launch-readiness.html',
  'official-forms-admin.html',
  'official-pdf-intake.html',
  'pilot-readiness.html',
  'platform-readiness-workbench.html',
  'private-pilot-release.html',
  'production-config.html',
  'production-operational-gates.html',
  'public-launch-audit.html',
  'public-launch-roadmap.html',
  'real-user-launch-center.html',
  'refund-efile-bank-products.html',
  'security-plan.html',
  'production-foundation.html'
]);

const ACCOUNT_HTML_PAGES = new Set([
  'official-irs-form-preparation.html',
  'mfa.html',
  'engagement.html',
  'professional-profile-dashboard.html'
]);

const INTERNAL_HTML_PAGES = new Set([...STAFF_HTML_PAGES, ...ADMIN_HTML_PAGES]);
const NOINDEX_HTML_PAGES = new Set([
  ...INTERNAL_HTML_PAGES,
  ...ACCOUNT_HTML_PAGES,
  'dashboard.html',
  'guided-return-preparation.html',
  'signin.html',
  'signup.html'
]);


const NESTED_INTERNAL_HTML_PATHS = new Set([
  'es/v22-activation-readiness.html',
  'es/v22-control-plane.html'
]);

const INTERNAL_API_PREFIXES = ['/api/staff', '/api/admin'];
const DEFAULT_ALLOWED_ORIGINS = [
  'https://justicetaxsolutions.com',
  'https://www.justicetaxsolutions.com',
  'https://justice-tax-solutions-app.onrender.com'
];

function normalizeOrigin(value = '') {
  const raw = String(value || '').trim();
  if (!raw) return '';
  try { return new URL(raw).origin.toLowerCase(); } catch { return ''; }
}

function cleanPageName(pathname = '') {
  try { return decodeURIComponent(String(pathname || '')).replace(/^\/+/, '').replace(/\/+$/, ''); }
  catch { return String(pathname || '').replace(/^\/+/, '').replace(/\/+$/, ''); }
}

function htmlAccessLevel(pathname = '') {
  const page = cleanPageName(pathname);
  if (NESTED_INTERNAL_HTML_PATHS.has(page)) return 'admin';
  if (ADMIN_HTML_PAGES.has(page)) return 'admin';
  if (STAFF_HTML_PAGES.has(page)) return 'staff';
  if (ACCOUNT_HTML_PAGES.has(page)) return 'account';
  return 'public';
}

function isInternalHtmlPath(pathname = '') {
  return htmlAccessLevel(pathname) !== 'public';
}

function isNoindexHtmlPath(pathname = '') {
  const page = cleanPageName(pathname);
  const base = page.split('/').pop();
  return NESTED_INTERNAL_HTML_PATHS.has(page) || NOINDEX_HTML_PAGES.has(page) || NOINDEX_HTML_PAGES.has(base);
}

function isInternalApiPath(pathname = '') {
  const value = String(pathname || '');
  return INTERNAL_API_PREFIXES.some((prefix) => value === prefix || value.startsWith(`${prefix}/`));
}

function buildAllowedOrigins({ publicBaseUrl = '', defaultPublicBaseUrl = '', env = process.env, port = '' } = {}) {
  const origins = new Set(DEFAULT_ALLOWED_ORIGINS.map(normalizeOrigin).filter(Boolean));
  for (const value of [publicBaseUrl, defaultPublicBaseUrl]) {
    const origin = normalizeOrigin(value);
    if (origin) origins.add(origin);
  }
  for (const value of String(env.CORS_ALLOWED_ORIGINS || '').split(',')) {
    const origin = normalizeOrigin(value);
    if (origin) origins.add(origin);
  }
  if (String(env.NODE_ENV || '').toLowerCase() !== 'production') {
    const localPort = String(port || env.PORT || '10000');
    origins.add(`http://localhost:${localPort}`);
    origins.add(`http://127.0.0.1:${localPort}`);
  }
  return origins;
}

function corsOriginCallback(allowedOrigins) {
  return (origin, callback) => {
    if (!origin) return callback(null, true);
    return callback(null, allowedOrigins.has(normalizeOrigin(origin)));
  };
}

function adminTokenFromHeader(req) {
  return String((req && req.headers && req.headers['x-admin-token']) || '').trim();
}

function hasAdminTokenQuery(req) {
  return Boolean(req && req.query && Object.prototype.hasOwnProperty.call(req.query, 'admin_token'));
}

module.exports = {
  STAFF_HTML_PAGES,
  ADMIN_HTML_PAGES,
  ACCOUNT_HTML_PAGES,
  INTERNAL_HTML_PAGES,
  NOINDEX_HTML_PAGES,
  NESTED_INTERNAL_HTML_PATHS,
  INTERNAL_API_PREFIXES,
  DEFAULT_ALLOWED_ORIGINS,
  normalizeOrigin,
  htmlAccessLevel,
  isInternalHtmlPath,
  isNoindexHtmlPath,
  isInternalApiPath,
  buildAllowedOrigins,
  corsOriginCallback,
  adminTokenFromHeader,
  hasAdminTokenQuery
};
