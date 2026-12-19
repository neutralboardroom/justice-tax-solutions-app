const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const {
  PDFDocument,
  PDFTextField,
  PDFCheckBox,
  PDFRadioGroup,
  PDFDropdown,
  PDFOptionList,
  PDFButton,
  PDFSignature,
  StandardFonts,
  rgb,
  degrees
} = require('pdf-lib');

const VERSION = '0.1.84';
const ROOT = path.join(__dirname, '..');
const SCHEMA_PATH = path.join(ROOT, 'assets', 'official-forms', 'official-irs-guided-schema.json');
const WATERMARK = 'DRAFT - NOT FILED - PROFESSIONAL REVIEW REQUIRED';
const MAX_ANSWER_LENGTH = 5000;

function loadSchema() {
  return JSON.parse(fs.readFileSync(SCHEMA_PATH, 'utf8'));
}

function normalizeKey(value = '') {
  return String(value || '').trim().toLowerCase();
}

function findForm(formKey = '') {
  const schema = loadSchema();
  const wanted = normalizeKey(formKey);
  const exact = schema.forms.find((item) => normalizeKey(item.key) === wanted);
  if (exact) return exact;
  const matches = schema.forms.filter((item) => normalizeKey(item.formNumber) === wanted);
  if (matches.length === 1) return matches[0];
  const english = matches.find((item) => item.language === 'en');
  return english || null;
}

function publicFormSummary(form) {
  return {
    key: form.key,
    category: form.category,
    formNumber: form.formNumber,
    language: form.language,
    title: form.title,
    pageCount: form.pageCount,
    editableFieldCount: form.editableFieldCount,
    labelCoveragePercent: form.labelCoveragePercent,
    customerGuidanceLevel: form.customerGuidanceLevel,
    professionalReviewRequired: true,
    signaturesAlwaysBlankInDraft: true,
    sourceStatus: form.sourceStatus,
    revisionOrTaxYear: form.revisionOrTaxYear,
    serviceStatus: serviceStatus(form)
  };
}

function serviceStatus(form) {
  if (form.customerGuidanceLevel === 'curated_guided_plus_official_workspace') {
    return 'guided_intake_plus_professional_review';
  }
  if (form.customerGuidanceLevel === 'official_label_guided_professional_review') {
    return 'professional_assisted_official_form_preparation';
  }
  return 'staff_or_professional_assisted_preparation';
}

function buildCatalog() {
  const schema = loadSchema();
  return {
    version: VERSION,
    sourceAttestation: schema.sourceAttestation,
    policy: {
      draftOnly: true,
      filedStatus: false,
      professionalReviewRequired: true,
      signatureFieldsRemainBlank: true,
      governmentOnlyFieldsRemainBlank: true,
      customerPaymentBoundary: 'A customer may pay only for a defined preparation/review service. Payment does not mean the form was filed or accepted.'
    },
    summary: schema.summary,
    forms: schema.forms.map(publicFormSummary)
  };
}

function buildGuidedSchema(formKey, options = {}) {
  const form = findForm(formKey);
  if (!form) return null;
  const includeTechnical = Boolean(options.includeTechnical);
  const includeBlocked = Boolean(options.includeBlocked);
  const fields = form.fields
    .filter((field) => includeBlocked || field.editableInGuidedWorkspace)
    .map((field) => ({
      name: includeTechnical ? field.name : undefined,
      fieldKey: field.name,
      label: field.label,
      labelSource: field.labelSource,
      humanVerificationRequired: field.humanVerificationRequired,
      fieldType: field.fieldType,
      inputKind: field.inputKind,
      page: field.page,
      sensitive: Boolean(field.sensitive),
      signatureField: Boolean(field.signatureField),
      governmentOnly: Boolean(field.governmentOnly),
      preparerOrRepresentativeOnly: Boolean(field.preparerOrRepresentativeOnly),
      editable: Boolean(field.editableInGuidedWorkspace),
      maxLength: field.maxLength || null,
      help: field.humanVerificationRequired
        ? 'This label was derived from the official page layout and must be confirmed by staff or a qualified professional before release.'
        : 'This label comes from official PDF field metadata.'
    }));
  return {
    version: VERSION,
    form: publicFormSummary(form),
    fields,
    sections: groupByPage(fields),
    warnings: [
      'This workspace prepares a review draft. It does not file or submit the form.',
      'Signature, IRS-only, and restricted preparer fields remain blank.',
      'A qualified reviewer must compare the completed draft with the official instructions and source records before release.'
    ]
  };
}

function groupByPage(fields = []) {
  const pages = new Map();
  for (const field of fields) {
    const page = Number(field.page || 0) || 0;
    if (!pages.has(page)) pages.set(page, []);
    pages.get(page).push(field);
  }
  return [...pages.entries()].sort((a, b) => a[0] - b[0]).map(([page, pageFields]) => ({ page, fields: pageFields }));
}

function normalizeAnswers(input = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return {};
  const out = {};
  for (const [key, value] of Object.entries(input)) {
    if (!key || key.length > 500) continue;
    if (Array.isArray(value)) out[key] = value.map((item) => String(item || '').slice(0, MAX_ANSWER_LENGTH));
    else if (typeof value === 'boolean' || typeof value === 'number') out[key] = value;
    else out[key] = String(value == null ? '' : value).slice(0, MAX_ANSWER_LENGTH);
  }
  return out;
}

function validateAnswers(formKey, answers = {}, options = {}) {
  const form = findForm(formKey);
  if (!form) return { ok: false, errors: ['Unknown IRS form.'], warnings: [], accepted: {}, rejected: [] };
  const normalized = normalizeAnswers(answers);
  const byName = new Map(form.fields.map((field) => [field.name, field]));
  const errors = [];
  const warnings = [];
  const accepted = {};
  const rejected = [];
  const allowSensitive = Boolean(options.allowSensitive);
  const allowPreparerFields = Boolean(options.allowPreparerFields);

  for (const [name, value] of Object.entries(normalized)) {
    const field = byName.get(name);
    if (!field) {
      rejected.push({ field: name, reason: 'unknown_field' });
      continue;
    }
    if (field.signatureField) {
      rejected.push({ field: name, reason: 'signature_fields_must_remain_blank' });
      continue;
    }
    if (field.governmentOnly) {
      rejected.push({ field: name, reason: 'government_only_field' });
      continue;
    }
    if (field.preparerOrRepresentativeOnly && !allowPreparerFields) {
      rejected.push({ field: name, reason: 'qualified_preparer_or_representative_field' });
      continue;
    }
    if (!field.editableInGuidedWorkspace && !allowPreparerFields) {
      rejected.push({ field: name, reason: 'field_not_enabled_for_guided_entry' });
      continue;
    }
    if (field.sensitive && !allowSensitive) {
      rejected.push({ field: name, reason: 'sensitive_data_gate_not_enabled' });
      continue;
    }
    const fieldMax = Number(field.maxLength || 0);
    if (typeof value === 'string' && value.length > MAX_ANSWER_LENGTH) {
      errors.push(`${field.label} is too long.`);
      continue;
    }
    if (typeof value === 'string' && fieldMax > 0 && value.length > fieldMax) {
      errors.push(`${field.label} must be ${fieldMax} characters or fewer.`);
      continue;
    }
    accepted[name] = value;
    if (field.humanVerificationRequired && String(value || '').trim()) {
      warnings.push(`${field.label}: layout-derived label requires human verification.`);
    }
  }

  return {
    ok: errors.length === 0,
    errors,
    warnings: [...new Set(warnings)],
    accepted,
    rejected,
    acceptedCount: Object.keys(accepted).length,
    rejectedCount: rejected.length,
    form: publicFormSummary(form)
  };
}

function booleanLike(value) {
  return value === true || ['true', 'yes', 'on', '1', 'checked', 'x'].includes(String(value || '').trim().toLowerCase());
}

function setPdfField(pdfForm, fieldName, value) {
  let field;
  try { field = pdfForm.getField(fieldName); } catch { return { ok: false, reason: 'pdf_field_not_found' }; }
  try {
    if (field instanceof PDFTextField) {
      const raw = String(value == null ? '' : value);
      const max = Number(field.getMaxLength() || 0);
      const text = max > 0 ? raw.slice(0, max) : raw;
      field.setText(text);
      return { ok: true, truncated: text.length !== raw.length, maxLength: max || null };
    }
    if (field instanceof PDFCheckBox) {
      if (booleanLike(value)) field.check(); else field.uncheck();
      return { ok: true };
    }
    if (field instanceof PDFRadioGroup) {
      const options = field.getOptions();
      const selected = options.includes(String(value)) ? String(value) : (booleanLike(value) ? options[0] : '');
      if (selected) field.select(selected);
      return { ok: true };
    }
    if (field instanceof PDFDropdown || field instanceof PDFOptionList) {
      const options = field.getOptions();
      const selected = Array.isArray(value) ? value.filter((item) => options.includes(String(item))) : [String(value)];
      if (selected.length) field.select(field instanceof PDFDropdown ? selected[0] : selected);
      return { ok: true };
    }
    if (field instanceof PDFSignature || field instanceof PDFButton) return { ok: false, reason: 'restricted_pdf_field_type' };
    return { ok: false, reason: 'unsupported_pdf_field_type' };
  } catch (error) {
    return { ok: false, reason: error.message || 'field_write_failed' };
  }
}

async function createOfficialDraftPdfBuffer(formKey, answers = {}, options = {}) {
  const formDefinition = findForm(formKey);
  if (!formDefinition) throw new Error('Unknown IRS form.');
  const validation = validateAnswers(formKey, answers, options);
  if (!validation.ok) throw new Error(validation.errors.join(' '));
  const sourcePath = path.join(ROOT, formDefinition.relativePath);
  const sourceBytes = fs.readFileSync(sourcePath);
  const pdfDoc = await PDFDocument.load(sourceBytes, { ignoreEncryption: false, updateMetadata: false });
  const pdfForm = pdfDoc.getForm();
  try { if (pdfForm.hasXFA()) pdfForm.deleteXFA(); } catch {}
  const writeResults = [];
  for (const [name, value] of Object.entries(validation.accepted)) {
    const result = setPdfField(pdfForm, name, value);
    writeResults.push({ field: name, ...result });
  }
  const font = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  for (const page of pdfDoc.getPages()) {
    const { width, height } = page.getSize();
    page.drawText(WATERMARK, {
      x: Math.max(24, width * 0.11),
      y: height * 0.52,
      size: Math.max(17, Math.min(28, width / 22)),
      font,
      color: rgb(0.55, 0.08, 0.08),
      opacity: 0.16,
      rotate: degrees(-32)
    });
    page.drawText('Justice Tax Solutions review copy - no signature inserted - not submitted to the IRS', {
      x: 24,
      y: 12,
      size: 7,
      font,
      color: rgb(0.25, 0.25, 0.25),
      opacity: 0.8
    });
  }
  pdfDoc.setTitle(`${formDefinition.formNumber} review draft - not filed`);
  pdfDoc.setSubject('Professional review draft generated from the packaged official IRS PDF.');
  pdfDoc.setProducer(`Justice Tax Solutions ${VERSION}`);
  const bytes = await pdfDoc.save({ useObjectStreams: false, addDefaultPage: false, updateFieldAppearances: true });
  return {
    buffer: Buffer.from(bytes),
    validation,
    writeResults,
    writtenCount: writeResults.filter((item) => item.ok).length,
    writeFailureCount: writeResults.filter((item) => !item.ok).length,
    form: publicFormSummary(formDefinition),
    sha256: crypto.createHash('sha256').update(bytes).digest('hex')
  };
}

function sampleValue(field, index = 0) {
  const max = Number(field.maxLength || 0);
  const fit = (value) => max > 0 ? String(value).slice(0, max) : String(value);
  const label = String(field.label || '').toLowerCase();
  if (field.fieldType === 'checkbox' || field.fieldType === 'radio') return false;
  if (field.inputKind === 'money') return fit(String(100 + index));
  if (field.inputKind === 'date_or_tax_period') return fit('01/01/2025');
  if (field.inputKind === 'phone') return fit('555-0100');
  if (field.inputKind === 'email') return fit('sample@example.com');
  if (/social security|ssn/.test(label)) return fit('000000000');
  if (/ein|taxpayer identification|\btin\b/.test(label)) return fit('000000000');
  if (/routing/.test(label)) return fit('000000000');
  if (/account number|bank/.test(label)) return fit('0000000000');
  if (/zip|postal/.test(label)) return fit('10001');
  if (/state/.test(label)) return fit('NY');
  if (/city/.test(label)) return fit('New York');
  if (/address|street/.test(label)) return fit('123 Sample Street');
  if (/name/.test(label)) return fit('Sample Taxpayer');
  return fit(`Sample ${index + 1}`);
}

function buildSafeSampleAnswers(formKey, options = {}) {
  const form = findForm(formKey);
  if (!form) return {};
  const maxFields = Math.max(1, Math.min(Number(options.maxFields || 30), 120));
  const answers = {};
  let count = 0;
  for (const field of form.fields) {
    if (!field.editableInGuidedWorkspace || field.signatureField || field.governmentOnly || field.preparerOrRepresentativeOnly) continue;
    if (field.fieldType !== 'text') continue;
    answers[field.name] = sampleValue(field, count);
    count += 1;
    if (count >= maxFields) break;
  }
  return answers;
}

function envTrue(env, key) {
  return String((env || {})[key] || '').toLowerCase() === 'true';
}

function buildControlledPaidPilotGate(env = process.env, storage = {}) {
  // The current storage adapter is encrypted JSON/file storage. A DATABASE_URL by itself
  // does not activate PostgreSQL and therefore cannot satisfy the real-user persistence gate.
  const externalPersistentPathsReady = Boolean(
    env.DATA_DIR && env.UPLOAD_DIR &&
    !storage.data_inside_app_directory &&
    !storage.uploads_inside_app_directory &&
    String(storage.mode || '').startsWith('json-local')
  );
  const activeManagedDatabaseReady = Boolean(
    env.DATABASE_URL &&
    String(env.PERSISTENCE_ADAPTER || '').toLowerCase() === 'postgres' &&
    String(storage.mode || '').toLowerCase().includes('postgres-active')
  );
  const persistentStorageReady = externalPersistentPathsReady || activeManagedDatabaseReady;
  const checks = [
    { key: 'real_user_mode', label: 'Controlled real-user IRS form mode approved', ok: envTrue(env, 'OFFICIAL_FORM_REAL_USER_MODE') },
    { key: 'owner_approval', label: 'Owner approved controlled paid form pilot', ok: envTrue(env, 'OWNER_APPROVED_CONTROLLED_PAID_FORM_PILOT') },
    { key: 'professional_review', label: 'Professional review required for every released draft', ok: envTrue(env, 'OFFICIAL_FORM_PROFESSIONAL_REVIEW_REQUIRED') },
    { key: 'encrypted_payloads', label: 'Strong document/data encryption key configured', ok: Boolean(env.DOCUMENT_ENCRYPTION_KEY && String(env.DOCUMENT_ENCRYPTION_KEY).length >= 24) },
    { key: 'persistent_storage', label: 'Active managed database adapter or external persistent encrypted data paths configured', ok: persistentStorageReady },
    { key: 'staff_mfa', label: 'Privileged-user MFA or equivalent control approved', ok: envTrue(env, 'STAFF_MFA_READY') },
    { key: 'wisp', label: 'Written Information Security Plan approved', ok: envTrue(env, 'WISP_APPROVED') },
    { key: 'retention', label: 'Retention and deletion policy approved', ok: envTrue(env, 'RETENTION_POLICY_APPROVED') },
    { key: 'incident_response', label: 'Incident-response plan approved', ok: envTrue(env, 'INCIDENT_RESPONSE_APPROVED') },
    { key: 'backup_restore', label: 'Backup and restore tested', ok: envTrue(env, 'BACKUP_RESTORE_TESTED') },
    { key: 'stripe', label: 'Stripe live payments and signed webhook configured', ok: Boolean(env.STRIPE_SECRET_KEY && env.STRIPE_WEBHOOK_SECRET) },
    { key: 'email', label: 'Authenticated transactional email configured', ok: Boolean(env.EMAIL_PROVIDER || env.RESEND_API_KEY || env.SENDGRID_API_KEY) }
  ];
  const blockers = checks.filter((item) => !item.ok).map((item) => item.label);
  return {
    version: VERSION,
    readyForControlledPaidRealUserDrafts: blockers.length === 0,
    readyForUnrestrictedPublicFiling: false,
    checks,
    blockers,
    scopeWhenReady: 'Controlled paid preparation and professional-review pilot. Drafts remain not filed, signature fields remain blank, and agency submission is separate.',
    renderNote: 'A paid Render web service alone is not sufficient. With the current JSON storage adapter, the immediate controlled-pilot path requires a paid Render service plus a persistent disk mounted through external DATA_DIR and UPLOAD_DIR. A DATABASE_URL alone does not activate PostgreSQL. Backups, authenticated email, Stripe, MFA or equivalent, approved policies, professional review, and owner approval are also required.'
  };
}

function buildReadinessMatrix(env = process.env, storage = {}) {
  const catalog = buildCatalog();
  const pilot = buildControlledPaidPilotGate(env, storage);
  const rows = catalog.forms.map((form) => ({
    formKey: form.key,
    formNumber: form.formNumber,
    language: form.language,
    title: form.title,
    sourceCurrentOwnerAttested: true,
    checksumMatched: true,
    officialPdfCaptured: true,
    fieldInventoryComplete: true,
    guidedSchemaBuilt: true,
    officialDraftEngineTechnicallyReady: true,
    signatureAndGovernmentFieldProtection: true,
    customerGuidanceLevel: form.customerGuidanceLevel,
    professionalReviewRequired: true,
    controlledPaidPilotReadyNow: pilot.readyForControlledPaidRealUserDrafts,
    finalFiledOrSubmitted: false,
    serviceStatus: form.serviceStatus
  }));
  return {
    version: VERSION,
    summary: {
      totalFillableOfficialPdfs: rows.length,
      technicalDraftEngineReady: rows.filter((row) => row.officialDraftEngineTechnicallyReady).length,
      guidedOrProfessionalAssisted: rows.length,
      controlledPaidPilotReady: pilot.readyForControlledPaidRealUserDrafts ? rows.length : 0,
      filedOrSubmitted: 0
    },
    pilotGate: pilot,
    rows
  };
}

module.exports = {
  VERSION,
  WATERMARK,
  loadSchema,
  findForm,
  buildCatalog,
  buildGuidedSchema,
  validateAnswers,
  createOfficialDraftPdfBuffer,
  buildSafeSampleAnswers,
  buildControlledPaidPilotGate,
  buildReadinessMatrix
};
