const assert = require('assert');
const { PDFDocument } = require('pdf-lib');
const store = require('../src/storage');
const {
  VERSION,
  loadSchema,
  buildCatalog,
  buildGuidedSchema,
  validateAnswers,
  buildSafeSampleAnswers,
  createOfficialDraftPdfBuffer,
  buildControlledPaidPilotGate,
  buildReadinessMatrix
} = require('../src/officialIrsFormWorkspace');

(async () => {
  const schema = loadSchema();
  const catalog = buildCatalog();
  assert.equal(VERSION, '0.1.84');
  assert.equal(schema.forms.length, 46, 'Expected all 46 captured fillable IRS PDFs.');
  assert.equal(catalog.summary.checksumMatched, 46, 'Every captured fillable PDF must match its manifest checksum.');
  assert(schema.summary.editableFields > 3000, 'Expected a broad field-level workspace.');

  for (const form of schema.forms) {
    const guided = buildGuidedSchema(form.key, { includeTechnical: true });
    assert(guided && guided.fields.length > 0, `${form.key} must expose guided/professional fields.`);
    const answers = buildSafeSampleAnswers(form.key, { maxFields: 12 });
    assert(Object.keys(answers).length > 0, `${form.key} must produce safe synthetic sample answers.`);
    const validation = validateAnswers(form.key, answers, { allowSensitive: true });
    assert(validation.ok, `${form.key} synthetic answers must validate: ${validation.errors.join('; ')}`);
    const result = await createOfficialDraftPdfBuffer(form.key, answers, { allowSensitive: true });
    assert(result.buffer.length > 1000, `${form.key} draft must contain PDF bytes.`);
    assert.equal(result.writeFailureCount, 0, `${form.key} sample writes must not fail.`);
    assert(result.writtenCount > 0, `${form.key} must write at least one field.`);
    const loaded = await PDFDocument.load(result.buffer);
    assert.equal(loaded.getPageCount(), form.pageCount, `${form.key} must preserve page count.`);
  }

  const sensitiveForm = schema.forms.find((form) => form.fields.some((field) => field.sensitive && field.editableInGuidedWorkspace));
  const sensitiveField = sensitiveForm.fields.find((field) => field.sensitive && field.editableInGuidedWorkspace);
  const blockedSensitive = validateAnswers(sensitiveForm.key, { [sensitiveField.name]: '000000000' }, { allowSensitive: false });
  assert(blockedSensitive.rejected.some((item) => item.reason === 'sensitive_data_gate_not_enabled'));

  const restrictedForm = schema.forms.find((form) => form.fields.some((field) => field.signatureField || field.governmentOnly));
  const restrictedField = restrictedForm.fields.find((field) => field.signatureField || field.governmentOnly);
  const blockedRestricted = validateAnswers(restrictedForm.key, { [restrictedField.name]: 'SHOULD NOT WRITE' }, { allowSensitive: true });
  assert(blockedRestricted.rejected.length === 1, 'Restricted fields must remain blocked.');

  const sealed = store.sealSensitiveJson({ ssn: '000-00-0000', amount: '100' });
  assert(!sealed.ciphertext.includes('000-00-0000'), 'Encrypted payload must not contain clear SSN text.');
  assert.deepEqual(store.openSensitiveJson(sealed), { ssn: '000-00-0000', amount: '100' });

  const gate = buildControlledPaidPilotGate({}, { data_inside_app_directory: true, uploads_inside_app_directory: true });
  assert.equal(gate.readyForControlledPaidRealUserDrafts, false, 'Real-user mode must fail closed without infrastructure and approvals.');
  const databaseUrlAlone = buildControlledPaidPilotGate({
    DATABASE_URL: 'postgres://example.invalid/jts',
    OFFICIAL_FORM_REAL_USER_MODE: 'true',
    OWNER_APPROVED_CONTROLLED_PAID_FORM_PILOT: 'true',
    OFFICIAL_FORM_PROFESSIONAL_REVIEW_REQUIRED: 'true',
    DOCUMENT_ENCRYPTION_KEY: 'a-strong-encryption-key-long-enough',
    STAFF_MFA_READY: 'true',
    WISP_APPROVED: 'true',
    RETENTION_POLICY_APPROVED: 'true',
    INCIDENT_RESPONSE_APPROVED: 'true',
    BACKUP_RESTORE_TESTED: 'true',
    STRIPE_SECRET_KEY: 'sk_live_test',
    STRIPE_WEBHOOK_SECRET: 'whsec_test',
    RESEND_API_KEY: 're_test'
  }, { mode: 'json-local-with-postgres-schema-ready', data_inside_app_directory: true, uploads_inside_app_directory: true });
  assert.equal(databaseUrlAlone.readyForControlledPaidRealUserDrafts, false, 'DATABASE_URL alone must not be treated as an active PostgreSQL adapter.');
  assert(databaseUrlAlone.checks.find((item) => item.key === 'persistent_storage' && !item.ok));
  const controlledPilotReady = buildControlledPaidPilotGate({
    DATA_DIR: '/var/data/jts/data',
    UPLOAD_DIR: '/var/data/jts/uploads',
    OFFICIAL_FORM_REAL_USER_MODE: 'true',
    OWNER_APPROVED_CONTROLLED_PAID_FORM_PILOT: 'true',
    OFFICIAL_FORM_PROFESSIONAL_REVIEW_REQUIRED: 'true',
    DOCUMENT_ENCRYPTION_KEY: 'a-strong-encryption-key-long-enough',
    STAFF_MFA_READY: 'true',
    WISP_APPROVED: 'true',
    RETENTION_POLICY_APPROVED: 'true',
    INCIDENT_RESPONSE_APPROVED: 'true',
    BACKUP_RESTORE_TESTED: 'true',
    STRIPE_SECRET_KEY: 'sk_live_test',
    STRIPE_WEBHOOK_SECRET: 'whsec_test',
    RESEND_API_KEY: 're_test'
  }, { mode: 'json-local-encrypted-documents', data_inside_app_directory: false, uploads_inside_app_directory: false });
  assert.equal(controlledPilotReady.readyForControlledPaidRealUserDrafts, true, 'A fully approved persistent-disk controlled pilot should pass the explicit gate.');
  const matrix = buildReadinessMatrix({}, { data_inside_app_directory: true, uploads_inside_app_directory: true });
  assert.equal(matrix.summary.totalFillableOfficialPdfs, 46);
  assert.equal(matrix.summary.filedOrSubmitted, 0);

  console.log('Official IRS form workspace checks passed for all 46 fillable PDFs.');
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
