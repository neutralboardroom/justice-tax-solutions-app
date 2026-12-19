'use strict';

const { buildV22ControlPlane, publicV22ControlPlane } = require('./v22ControlPlane');

const STEP_DEFINITIONS = Object.freeze([
  {
    id: 'account-and-data',
    audiences: ['taxpayer', 'professional'],
    title: { en: 'Account and saved work', es: 'Cuenta y trabajo guardado' },
    worksNow: { en: 'Public guidance and device-local preparation tools remain available without opening a sensitive provider capability.', es: 'La orientación pública y las herramientas de preparación locales del dispositivo siguen disponibles sin abrir una función sensible del proveedor.' },
    gate: 'user_data',
    flags: ['private_document_uploads'],
    evidence: ['managed database identity', 'tenant authorization test', 'private object-storage identity', 'backup and restore receipt']
  },
  {
    id: 'private-documents',
    audiences: ['taxpayer', 'professional'],
    title: { en: 'Private documents', es: 'Documentos privados' },
    worksNow: { en: 'You can organize labels and questions locally. Do not upload tax records until the verified private-storage gate opens.', es: 'Puede organizar etiquetas y preguntas localmente. No cargue registros tributarios hasta que se abra el control verificado de almacenamiento privado.' },
    gate: 'user_data',
    flags: ['private_document_uploads'],
    evidence: ['malware-scan receipt', 'encryption and tenant-isolation evidence', 'document deletion/export test', 'document restore drill']
  },
  {
    id: 'ai-assistance',
    audiences: ['taxpayer', 'professional'],
    title: { en: 'AI assistance', es: 'Asistencia con IA' },
    worksNow: { en: 'Human-first and no-AI paths remain available. AI stays closed until the exact gateway and safety evidence pass.', es: 'Las rutas centradas en personas y sin IA siguen disponibles. La IA permanece cerrada hasta que se aprueben el portal exacto y la evidencia de seguridad.' },
    gate: 'ai',
    flags: ['ai_tools'],
    evidence: ['exact gateway identity', 'privacy review', 'prompt-injection evaluation', 'bilingual evaluation', 'human-escalation and kill-switch test']
  },
  {
    id: 'payments-and-membership',
    audiences: ['professional'],
    title: { en: 'Payments and professional membership', es: 'Pagos y membresía profesional' },
    worksNow: { en: 'Public professional profiles and claim information remain viewable. No payment or subscription is charged from this release.', es: 'Los perfiles profesionales públicos y la información de reclamación siguen visibles. Esta versión no cobra pagos ni suscripciones.' },
    gate: 'revenue',
    flags: ['payments', 'attorney_subscriptions'],
    evidence: ['Stripe test lifecycle', 'signed webhook verification', 'idempotency test', 'refund/cancellation/support test', 'daily reconciliation receipt']
  },
  {
    id: 'professional-messaging',
    audiences: ['taxpayer', 'professional'],
    title: { en: 'Professional messaging and follow-up', es: 'Mensajería y seguimiento profesional' },
    worksNow: { en: 'Directory research and local preparation tools remain available. Direct private messaging is closed until identity and delivery evidence pass.', es: 'La investigación del directorio y las herramientas locales siguen disponibles. La mensajería privada directa permanece cerrada hasta que se aprueben la identidad y la entrega.' },
    gate: 'operations',
    flags: ['professional_messaging'],
    evidence: ['verified sender/domain', 'delivery and bounce test', 'tenant authorization test', 'consent and opt-out test', 'incident and kill-switch test']
  }
]);

function localized(value, language) {
  return value && typeof value === 'object' ? (value[language] || value.en || '') : String(value || '');
}

function buildActivationReadiness({ version, env = process.env, language = 'en', audience = 'taxpayer' } = {}) {
  const lang = String(language || 'en').toLowerCase().startsWith('es') ? 'es' : 'en';
  const who = audience === 'professional' ? 'professional' : 'taxpayer';
  const plane = buildV22ControlPlane({ version, env });
  const steps = STEP_DEFINITIONS.filter((step) => step.audiences.includes(who)).map((step) => {
    const gate = plane.gates[step.gate] || { state: 'CLOSED_BY_GATE', reason: 'Evidence is not available.' };
    const flags = step.flags.map((name) => ({ name, ...(plane.featureFlags[name] || { state: 'CLOSED', enabled: false }) }));
    const open = gate.state === 'PASS' && flags.every((flag) => flag.enabled === true);
    return {
      id: step.id,
      title: localized(step.title, lang),
      state: open ? 'VERIFIED_OPEN' : 'CLOSED_BY_GATE',
      works_now: localized(step.worksNow, lang),
      current_reason: gate.reason,
      capability_flags: flags,
      required_evidence: step.evidence,
      action_allowed_now: open,
      sensitive_data_entry_allowed: false
    };
  });
  return {
    schema: 'jts.v22ActivationReadiness.v1',
    version: plane.version,
    language: lang,
    audience: who,
    overall_state: steps.every((step) => step.state === 'VERIFIED_OPEN') ? 'PASS' : 'CLOSED_BY_GATE',
    source_status: 'SOURCE_QUALIFIED_PROVIDER_GATES_CLOSED',
    no_false_completion: true,
    no_sensitive_data_requested: true,
    staging_claimed: plane.stagingClaimed,
    production_claimed: plane.productionClaimed,
    steps,
    owner_action: plane.ownerAction
  };
}

function publicActivationReadiness(input = {}) {
  const publicPlane = publicV22ControlPlane({ version: input.version, env: input.env });
  const result = buildActivationReadiness(input);
  return {
    ...result,
    owner_action: publicPlane.ownerAction,
    provider_credentials_present: false
  };
}

module.exports = { STEP_DEFINITIONS, buildActivationReadiness, publicActivationReadiness };
