'use strict';

const VERSION = '0.1.142';
const PRODUCT = Object.freeze({
  name: 'Justice Tax Solutions',
  productId: 'justice-tax-solutions',
  repository: 'neutralboardroom/justice-tax-solutions-app',
  domain: 'justicetaxsolutions.com'
});

function providerOpen(env, flag) {
  return env[flag] === 'true';
}

function buildStartHere({ env = process.env, language = 'en' } = {}) {
  const es = String(language || '').toLowerCase().startsWith('es');
  const closed = {
    payments: !providerOpen(env, 'V22_PAYMENTS_ENABLED'),
    ai: !providerOpen(env, 'V22_AI_ENABLED'),
    uploads: !providerOpen(env, 'V22_PRIVATE_UPLOADS_ENABLED'),
    messaging: !providerOpen(env, 'V22_PROFESSIONAL_MESSAGING_ENABLED'),
    subscriptions: !providerOpen(env, 'V22_ATTORNEY_SUBSCRIPTIONS_ENABLED')
  };
  const paths = [
    { key: 'guided-start', status: 'available', href: '/guided-tax-journey.html', label: es ? 'Empezar con preguntas guiadas gratis' : 'Start with free guided questions' },
    { key: 'tax-problem', status: 'available', href: '/taxpayer-action-center.html', label: es ? 'Organizar un aviso o problema fiscal' : 'Organize a notice or tax problem' },
    { key: 'past-return', status: 'available', href: '/review-past-returns.html', label: es ? 'Revisar una declaración anterior' : 'Review a past return' },
    { key: 'professional-directory', status: 'available', href: '/professional-directory.html', label: es ? 'Buscar información profesional pública' : 'Browse public professional information' },
    { key: 'attorney-membership', status: closed.subscriptions ? 'pricing-approved-provider-closed' : 'provider-open', href: '/professional-plans.html', label: es ? 'Membresía para abogados y bufetes' : 'Attorney and firm membership' },
    { key: 'provider-dependent-services', status: 'closed-until-evidence', href: '/v22-activation-readiness.html', label: es ? 'Ver servicios que todavía están cerrados' : 'See services that are still closed' }
  ];
  return {
    version: VERSION,
    product: PRODUCT,
    role: 'PRODUCT_WORKER',
    workflow: 'EXISTING_LIVE_PRODUCT_UPGRADE',
    language: es ? 'es' : 'en',
    public_user_platform_price_cents: 0,
    paths,
    provider_capabilities_closed: closed,
    rule: es ? 'Solo enviamos a las personas a funciones disponibles. Los servicios dependientes de proveedores permanecen cerrados hasta que exista evidencia exacta.' : 'Route people only to available capabilities. Provider-dependent services remain closed until exact evidence exists.'
  };
}

module.exports = { VERSION, PRODUCT, buildStartHere };
