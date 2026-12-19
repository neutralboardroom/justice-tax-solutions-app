const VERSION = '0.1.84';

const PUBLIC_PRIVACY_ASSURANCE = {
  headline: 'Your original tax documents and direct identifiers stay protected.',
  summary: 'Justice Tax Solutions validates and quarantines uploads, stores documents encrypted in approved private storage, removes or replaces direct identifiers before approved AI analysis, and requires human review before a customer summary is released.',
  commitments: [
    { key: 'originals', title: 'Original files are not sent to AI providers', detail: 'The original IRS notice, return, W-2, 1099, identity document, signature, and encrypted identifier vault remain inside the Justice Tax Solutions document environment.' },
    { key: 'redaction', title: 'Direct identifiers are removed or tokenized first', detail: 'SSNs, ITINs, EINs, bank details, identity codes, known names, contact information, and other detected identifiers are removed or replaced before any approved AI request.' },
    { key: 'minimum', title: 'Approved AI receives only what is needed', detail: 'When the customer permits AI-assisted analysis and a provider has passed our commercial/privacy approval gates, the provider may receive minimized redacted text and limited case context—not the original file or token map.' },
    { key: 'human', title: 'A qualified human reviews the result', detail: 'AI output is preliminary. Staff or a qualified tax professional reviews the source document, extraction warnings, provider disagreements, and the customer-facing summary before release.' },
    { key: 'encryption', title: 'Stored information is encrypted and access controlled', detail: 'Documents and sensitive token maps are encrypted. Access is limited by role, case assignment, MFA requirements, short-lived links, and access logs.' },
    { key: 'retention', title: 'We retain only what is needed for the service and required records', detail: 'Information is not advertised as “never stored.” Tax work requires secure save/resume, review, audit, and record-retention controls. Approved retention and deletion schedules determine when records are deleted or preserved for legal, tax, payment, security, or backup obligations.' }
  ],
  plainDisclosure: 'Your original document is not released to an AI company. If you authorize AI-assisted analysis, approved providers may receive only minimized redacted text after security scanning and identifier removal. Some information must be stored securely so we can provide the service, preserve your work, document approvals, and meet applicable recordkeeping obligations.',
  boundaries: [
    'No system can promise zero risk or perfect automatic redaction; residual-risk checks and human review are required.',
    'A detected deadline or dollar amount must be confirmed against the original government document.',
    'AI analysis is not filing, submission, legal advice, representation, or a government decision.',
    'Live document processing remains disabled until production storage, scanning, MFA, policies, backups, provider approvals, and owner authorization are verified.'
  ]
};

const AI_DOCUMENT_CONSENT = {
  key: 'ai_document_analysis_consent_v1',
  version: '1.0',
  title: 'Optional AI-assisted document analysis',
  requiredForAi: true,
  statements: [
    'I understand that my original uploaded file and direct identifier token map will not be sent to an AI provider.',
    'I authorize Justice Tax Solutions to extract text, remove or replace detected identifiers, and send only minimized redacted text and limited case context to approved commercial AI providers for preliminary analysis.',
    'I understand that automatic redaction may require human review and that no AI result is final until reviewed through the platform’s required human/professional workflow.',
    'I understand that I may decline AI-assisted analysis and request a human-only path, although timing and pricing may differ.',
    'I understand that Justice Tax Solutions securely retains information needed to provide the service and meet approved recordkeeping, security, payment, and legal obligations.'
  ],
  declinePath: 'human_only_document_review'
};

function publicAssurance(language = 'English') {
  if (!/^es|español|spanish/i.test(String(language || ''))) return PUBLIC_PRIVACY_ASSURANCE;
  return {
    headline: 'Sus documentos tributarios originales y sus identificadores directos permanecen protegidos.',
    summary: 'Justice Tax Solutions valida y pone en cuarentena los archivos, almacena los documentos cifrados, elimina o reemplaza identificadores directos antes del análisis aprobado con IA y exige revisión humana antes de entregar un resumen.',
    commitments: [
      { key: 'originals', title: 'Los archivos originales no se envían a proveedores de IA', detail: 'El aviso, la declaración, el W-2, el 1099, el documento de identidad, la firma y la bóveda cifrada de identificadores permanecen dentro del entorno documental de Justice Tax Solutions.' },
      { key: 'redaction', title: 'Primero se eliminan o tokenizan los identificadores', detail: 'Los SSN, ITIN, EIN, datos bancarios, códigos de identidad, nombres conocidos, datos de contacto y otros identificadores detectados se eliminan o reemplazan antes de cualquier solicitud aprobada de IA.' },
      { key: 'minimum', title: 'La IA aprobada recibe solamente lo necesario', detail: 'Con su autorización y después de aprobar al proveedor, se puede enviar texto redactado y contexto limitado; no se envía el archivo original ni el mapa de tokens.' },
      { key: 'human', title: 'Una persona calificada revisa el resultado', detail: 'La salida de IA es preliminar. El personal o un profesional tributario revisa el documento fuente, las advertencias, los desacuerdos y el resumen antes de entregarlo.' },
      { key: 'encryption', title: 'La información se cifra y el acceso se controla', detail: 'Los documentos y mapas de tokens se cifran. El acceso se limita por función, asignación, MFA, enlaces temporales y registros de acceso.' },
      { key: 'retention', title: 'Conservamos solamente lo necesario y los registros requeridos', detail: 'No afirmamos que la información “nunca se guarda”. Se aplican calendarios aprobados de conservación y eliminación, sujetos a obligaciones tributarias, legales, de pago, seguridad y copias de respaldo.' }
    ],
    plainDisclosure: 'Su documento original no se entrega a una empresa de IA. Si autoriza el análisis asistido por IA, los proveedores aprobados pueden recibir únicamente texto minimizado y redactado después del análisis de seguridad y la eliminación de identificadores.',
    boundaries: [
      'Ningún sistema puede prometer riesgo cero o redacción automática perfecta; se requieren controles y revisión humana.',
      'Las fechas y cantidades deben confirmarse con el documento gubernamental original.',
      'El análisis de IA no es presentación, envío, asesoramiento legal, representación ni decisión gubernamental.',
      'El procesamiento en vivo permanece desactivado hasta verificar todos los controles de producción.'
    ]
  };
}

function recordPrivacyChoice(store, { userId = '', caseId = '', consented = false, humanOnly = false, policyVersion = AI_DOCUMENT_CONSENT.version, source = 'customer' } = {}) {
  const status = consented && !humanOnly ? 'consented_ai_redacted_analysis' : 'human_only';
  return store.insert('customer_privacy_consents', { user_id: userId, case_id: caseId, consent_key: AI_DOCUMENT_CONSENT.key, policy_version: policyVersion, status, ai_redacted_analysis_authorized: status === 'consented_ai_redacted_analysis', human_only_requested: status === 'human_only', source, recorded_at: new Date().toISOString() });
}

function activePrivacyChoice(store, { userId = '', caseId = '' } = {}) {
  return store.list('customer_privacy_consents', (row) => !row.deleted_at && (!caseId || row.case_id === caseId) && (!userId || row.user_id === userId)).sort((a,b) => Date.parse(b.created_at || 0) - Date.parse(a.created_at || 0))[0] || null;
}

module.exports = { VERSION, PUBLIC_PRIVACY_ASSURANCE, AI_DOCUMENT_CONSENT, publicAssurance, recordPrivacyChoice, activePrivacyChoice };
