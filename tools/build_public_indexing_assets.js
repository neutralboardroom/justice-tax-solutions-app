const fs = require('fs');
const path = require('path');
const { NOINDEX_HTML_PAGES, NESTED_INTERNAL_HTML_PATHS } = require('../src/accessPolicy');

const root = path.join(__dirname, '..');
const publicDir = path.join(root, 'public');
const baseUrl = String(process.env.CANONICAL_PUBLIC_URL || 'https://justicetaxsolutions.com').replace(/\/$/, '');
const checkOnly = process.argv.includes('--check');
const VERSION = require('../package.json').version;
const LANGUAGE_PAIRS = {
 'plan.html': {en:'/plan.html',es:'/es/plan.html',default:'/plan.html'},
 'es/plan.html': {en:'/plan.html',es:'/es/plan.html',default:'/plan.html'},
  'refund-status-missing-refund-organizer.html': { en: '/refund-status-missing-refund-organizer.html', es: '/es/refund-status-missing-refund-organizer.html', default: '/refund-status-missing-refund-organizer.html' },
  'es/refund-status-missing-refund-organizer.html': { en: '/refund-status-missing-refund-organizer.html', es: '/es/refund-status-missing-refund-organizer.html', default: '/refund-status-missing-refund-organizer.html' },
  'filing-extension-payment-coordination-organizer.html': { en: '/filing-extension-payment-coordination-organizer.html', es: '/es/filing-extension-payment-coordination-organizer.html', default: '/filing-extension-payment-coordination-organizer.html' },
  'es/filing-extension-payment-coordination-organizer.html': { en: '/filing-extension-payment-coordination-organizer.html', es: '/es/filing-extension-payment-coordination-organizer.html', default: '/filing-extension-payment-coordination-organizer.html' },
  'federal-state-payment-planning-organizer.html': { en: '/federal-state-payment-planning-organizer.html', es: '/es/federal-state-payment-planning-organizer.html', default: '/federal-state-payment-planning-organizer.html' },
  'es/federal-state-payment-planning-organizer.html': { en: '/federal-state-payment-planning-organizer.html', es: '/es/federal-state-payment-planning-organizer.html', default: '/federal-state-payment-planning-organizer.html' },
  'withholding-estimated-payment-comparison-organizer.html': { en: '/withholding-estimated-payment-comparison-organizer.html', es: '/es/withholding-estimated-payment-comparison-organizer.html', default: '/withholding-estimated-payment-comparison-organizer.html' },
  'es/withholding-estimated-payment-comparison-organizer.html': { en: '/withholding-estimated-payment-comparison-organizer.html', es: '/es/withholding-estimated-payment-comparison-organizer.html', default: '/withholding-estimated-payment-comparison-organizer.html' },
  'estimated-tax-payment-review-organizer.html': { en: '/estimated-tax-payment-review-organizer.html', es: '/es/estimated-tax-payment-review-organizer.html', default: '/estimated-tax-payment-review-organizer.html' },
  'es/estimated-tax-payment-review-organizer.html': { en: '/estimated-tax-payment-review-organizer.html', es: '/es/estimated-tax-payment-review-organizer.html', default: '/estimated-tax-payment-review-organizer.html' },
  'community-help.html': { en: '/community-help.html', es: '/es/ayuda-comunitaria.html', default: '/community-help.html' },
  'tax-identity-protection-organizer.html': { en: '/tax-identity-protection-organizer.html', es: '/es/tax-identity-protection-organizer.html', default: '/tax-identity-protection-organizer.html' },
  'es/tax-identity-protection-organizer.html': { en: '/tax-identity-protection-organizer.html', es: '/es/tax-identity-protection-organizer.html', default: '/tax-identity-protection-organizer.html' },
  'es/ayuda-comunitaria.html': { en: '/community-help.html', es: '/es/ayuda-comunitaria.html', default: '/community-help.html' },
  'irs-notice-response-organizer.html': { en: '/irs-notice-response-organizer.html', es: '/es/irs-notice-response-organizer.html', default: '/irs-notice-response-organizer.html' },
  'es/irs-notice-response-organizer.html': { en: '/irs-notice-response-organizer.html', es: '/es/irs-notice-response-organizer.html', default: '/irs-notice-response-organizer.html' },
  'irs-account-transcript-organizer.html': {
    en: '/irs-account-transcript-organizer.html',
    es: '/es/irs-account-transcript-organizer.html',
    default: '/irs-account-transcript-organizer.html'
  },
  'es/irs-account-transcript-organizer.html': {
    en: '/irs-account-transcript-organizer.html',
    es: '/es/irs-account-transcript-organizer.html',
    default: '/irs-account-transcript-organizer.html'
  },
  'tax-action-file-preparation-check.html': {
    en: '/tax-action-file-preparation-check.html',
    es: '/es/tax-action-file-preparation-check.html',
    default: '/tax-action-file-preparation-check.html'
  },
  'es/tax-action-file-preparation-check.html': {
    en: '/tax-action-file-preparation-check.html',
    es: '/es/tax-action-file-preparation-check.html',
    default: '/tax-action-file-preparation-check.html'
  },
  'tax-action-file-builder.html': {
    en: '/tax-action-file-builder.html',
    es: '/es/tax-action-file-builder.html',
    default: '/tax-action-file-builder.html'
  },
  'es/tax-action-file-builder.html': {
    en: '/tax-action-file-builder.html',
    es: '/es/tax-action-file-builder.html',
    default: '/tax-action-file-builder.html'
  }
};

function xmlEscape(value = '') { return String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;'); }
function walk(dir, prefix = '') {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    return entry.isDirectory() ? walk(path.join(dir, entry.name), rel) : [rel];
  }).sort();
}
function routeFor(rel) { return rel === 'index.html' ? '/' : rel.endsWith('/index.html') ? `/${rel.slice(0, -10)}` : `/${rel}`; }
function classifyHtml(rel) {
  const base = path.posix.basename(rel);
  const html = fs.readFileSync(path.join(publicDir, rel), 'utf8');
  const nested = rel.includes('/');
  if (base === '404.html') return { include: false, reason: '404' };
  if (NESTED_INTERNAL_HTML_PATHS.has(rel) || NOINDEX_HTML_PAGES.has(rel) || NOINDEX_HTML_PAGES.has(base)) return { include: false, reason: 'access-policy-noindex' };
  if (nested && !/data-public-page=["']true["']/.test(html)) return { include: false, reason: 'nested-route-not-explicitly-public' };
  return { include: true, reason: 'public', html };
}
function routeManifest() {
  const included = [], excluded = [];
  for (const rel of walk(publicDir).filter((x) => x.endsWith('.html'))) {
    const result = classifyHtml(rel);
    const route = routeFor(rel);
    if (!result.include) { excluded.push({ file: rel, route, reason: result.reason }); continue; }
    let pair = LANGUAGE_PAIRS[rel] || null;
    const professionalMatch = rel.match(/^(?:es\/profesionales|professionals)\/([^/]+\.html)$/);
    if (professionalMatch) pair = { en: `/professionals/${professionalMatch[1]}`, es: `/es/profesionales/${professionalMatch[1]}`, default: `/professionals/${professionalMatch[1]}` };
    const language = rel.startsWith('es/') ? 'es' : 'en';
    included.push({
      file: rel,
      route,
      canonical: `${baseUrl}${route}`,
      language,
      alternates: pair ? { en: `${baseUrl}${pair.en}`, es: `${baseUrl}${pair.es}`, 'x-default': `${baseUrl}${pair.default}` } : {},
      public: true,
      access: 'public'
    });
  }
  return { version: VERSION, base_url: baseUrl, policy: 'Top-level non-noindex pages are public; nested pages require data-public-page=true and must not be access-controlled.', routes: included, excluded_routes: excluded };
}
function buildRobots(manifest) {
  const privatePaths = new Set([...NOINDEX_HTML_PAGES].map((name) => `/${name}`));
  for (const item of manifest.excluded_routes) if (item.reason !== '404') privatePaths.add(item.route);
  return ['User-agent: *','Allow: /','Disallow: /api/',...[...privatePaths].sort().map((x)=>`Disallow: ${x}`),`Sitemap: ${baseUrl}/sitemap.xml`,''].join('\n');
}
function buildSitemap(manifest) {
  const rows = manifest.routes.map((item) => {
    const links = Object.entries(item.alternates).map(([lang,url]) => `<xhtml:link rel="alternate" hreflang="${xmlEscape(lang)}" href="${xmlEscape(url)}"/>`).join('');
    return `  <url><loc>${xmlEscape(item.canonical)}</loc>${links}</url>`;
  });
  return ['<?xml version="1.0" encoding="UTF-8"?>','<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">',...rows,'</urlset>',''].join('\n');
}
function verifyOrWrite(fileName, expected) {
  const target = path.join(publicDir, fileName);
  if (checkOnly) {
    if (!fs.existsSync(target) || fs.readFileSync(target, 'utf8') !== expected) { console.error(`${fileName} is missing or out of date. Run: node tools/build_public_indexing_assets.js`); process.exitCode = 1; }
    return;
  }
  fs.writeFileSync(target, expected);
}
const manifest = routeManifest();
verifyOrWrite('robots.txt', buildRobots(manifest));
verifyOrWrite('sitemap.xml', buildSitemap(manifest));
verifyOrWrite('public-route-manifest.json', `${JSON.stringify(manifest, null, 2)}\n`);
if (!process.exitCode) console.log(`${checkOnly ? 'Verified' : 'Generated'} robots.txt, sitemap.xml, and public-route-manifest.json for ${manifest.routes.length} public HTML routes.`);
