const store = require('./storage');
const { validateDocumentFile } = require('./documentValidation');
const privateStorage = require('./privateObjectStorage');
const malware = require('./malwareScanning');
const { extractDocumentText, ocrReadiness } = require('./documentTextExtraction');
const { classifyDocument } = require('./documentIntelligence');
const { extractFieldsForType } = require('./documentExtraction');
const { redactText, buildProviderSafePayload } = require('./redactionEngine');
const { runMultiProviderDocumentAnalysis, aiDocumentReadiness } = require('./aiVendors');
const { activePrivacyChoice } = require('./privacyAssurance');

const PIPELINE_VERSION = '0.1.84';
const DOCUMENT_STATES = [
  'received', 'validation_failed', 'quarantined', 'scan_pending', 'security_rejected', 'clean',
  'extraction_pending', 'extracted', 'ocr_required', 'redaction_pending', 'redacted',
  'ai_pending', 'ai_analyzed', 'review_required', 'reviewed', 'customer_summary_released'
];

function envTrue(name, env = process.env) {
  return String(env[name] || '').toLowerCase() === 'true';
}

function safeDocumentSummary(document = {}) {
  return {
    id: document.id,
    case_id: document.case_id,
    original_name: document.original_name,
    mime_type: document.mime_type,
    size_bytes: document.size_bytes,
    sha256: document.sha256,
    document_state: document.document_state,
    validation_status: document.validation_status,
    quarantine_status: document.quarantine_status,
    malware_scan_status: document.malware_scan_status,
    malware_scan_provider: document.malware_scan_provider,
    classification: document.classification || null,
    extraction_status: document.extraction_status || '',
    extraction_method: document.extraction_method || '',
    extraction_confidence_score: Number(document.extraction_confidence_score || 0),
    ocr_required: Boolean(document.ocr_required),
    redaction_status: document.redaction_status || '',
    redaction_finding_count: Number(document.redaction_finding_count || 0),
    ai_analysis_status: document.ai_analysis_status || '',
    ai_provider_count: Number(document.ai_provider_count || 0),
    review_status: document.review_status || '',
    customer_summary_status: document.customer_summary_status || '',
    staff_access_allowed: Boolean(document.staff_access_allowed),
    filing_or_submission_status: 'not_submitted',
    created_at: document.created_at,
    updated_at: document.updated_at
  };
}

function pipelineRun(document, stage, status, details = {}) {
  return store.insert('document_processing_runs', {
    id: store.randomId('dpr'),
    document_id: document && document.id ? document.id : '',
    case_id: document && document.case_id ? document.case_id : '',
    pipeline_version: PIPELINE_VERSION,
    stage,
    status,
    details: sanitizeDetails(details),
    occurred_at: new Date().toISOString()
  });
}

function sanitizeDetails(details = {}) {
  const clean = { ...(details || {}) };
  for (const key of ['text', 'redacted_text', 'token_map', 'buffer', 'storage_path', 'storage_key', 'original_payload']) delete clean[key];
  return clean;
}

function liveUploadRequested(uploadMode = '') {
  return String(uploadMode || '') === 'live_sensitive_upload_allowed';
}

function professionalSummaryApprovalRequired(env = process.env) {
  return String(env.DOCUMENT_PROFESSIONAL_SUMMARY_APPROVAL_REQUIRED || 'true').toLowerCase() !== 'false';
}

function actorCanApproveCustomerSummary(actor = {}, env = process.env) {
  const role = String(actor.role || '').toLowerCase();
  if (role === 'professional') return true;
  if (['owner', 'admin'].includes(role) && envTrue('OWNER_CAN_APPROVE_DOCUMENT_SUMMARIES', env)) return true;
  return !professionalSummaryApprovalRequired(env) && ['staff', 'human_tax_specialist', 'owner', 'admin'].includes(role);
}

function privacyChoiceForCase(taxCase = {}) {
  return activePrivacyChoice(store, { userId: taxCase.user_id || '', caseId: taxCase.id || '' });
}

function shouldRunAi({ uploadMode, taxCase = {}, env = process.env } = {}) {
  const choice = privacyChoiceForCase(taxCase);
  if (choice && choice.human_only_requested) return false;
  if (liveUploadRequested(uploadMode)) return Boolean(choice && choice.ai_redacted_analysis_authorized);
  if (choice) return Boolean(choice.ai_redacted_analysis_authorized);
  return envTrue('AI_ALLOW_REDACTED_SAMPLE_DOCUMENTS', env);
}

function buildCaseContext(taxCase = {}) {
  return {
    name: taxCase.name || '',
    email: taxCase.email || '',
    phone: taxCase.phone || '',
    address: taxCase.address || taxCase.street_address || '',
    city_state_zip: taxCase.city_state_zip || '',
    spouse_name: taxCase.spouse_name || '',
    dependents: taxCase.dependents || [],
    pathway: taxCase.pathway || '',
    tax_years: taxCase.tax_years || '',
    agency: taxCase.agency || '',
    risk_level: taxCase.risk_level || '',
    language: taxCase.language || 'English'
  };
}

async function continueAfterSecurity({ document, buffer, taxCase = {}, uploadMode = '', env = process.env } = {}) {
  let current = store.update('documents', document.id, { document_state: 'extraction_pending', extraction_status: 'pending', staff_access_allowed: String(document.malware_scan_status || '') === 'clean' }) || document;
  pipelineRun(current, 'extraction', 'started');
  const extraction = await extractDocumentText({ buffer, mimeType: current.mime_type, originalName: current.original_name, validation: current.validation_report, env });
  const classification = classifyDocument({ original_name: current.original_name, mime_type: current.mime_type, extracted_text: extraction.text || '' });
  const extractedFields = extractFieldsForType(extraction.text || '', classification.key || '');
  const sealedExtraction = store.sealSensitiveJson({
    text: extraction.text || '',
    extracted_fields: extractedFields,
    page_results: extraction.page_results || [],
    lines: extraction.lines || []
  });
  const extractionRecord = store.insert('document_extractions', {
    id: store.randomId('dex'),
    case_id: current.case_id,
    document_id: current.id,
    status: extraction.status,
    method: extraction.method || '',
    provider: extraction.provider || '',
    page_count: Number(extraction.page_count || 0),
    confidence_score: Number(extraction.confidence_score || 0),
    confidence_label: extraction.confidence_label || '',
    ocr_required: Boolean(extraction.ocr_required),
    warning_count: (extraction.warnings || []).length,
    sensitive_payload: sealedExtraction,
    human_verification_required: true
  });
  current = store.update('documents', current.id, {
    document_state: extraction.ok ? 'extracted' : (extraction.ocr_required ? 'ocr_required' : 'review_required'),
    extraction_id: extractionRecord.id,
    extraction_status: extraction.status,
    extraction_method: extraction.method,
    extraction_provider: extraction.provider,
    extraction_confidence_score: Number(extraction.confidence_score || 0),
    extraction_confidence_label: extraction.confidence_label,
    extraction_page_count: Number(extraction.page_count || 0),
    extracted_field_count: extractedFields.length,
    ocr_required: Boolean(extraction.ocr_required),
    extraction_warnings: extraction.warnings || [],
    classification,
    document_workflow: classification.workflow,
    classifier: classification.classifier
  }) || current;
  pipelineRun(current, 'extraction', extraction.ok ? 'complete' : 'manual_review_required', { status: extraction.status, confidence_score: extraction.confidence_score, field_count: extractedFields.length, ocr_required: extraction.ocr_required });
  if (!extraction.text) {
    const review = createReviewItem(current, { reason: 'No usable document text was extracted. OCR or manual entry is required.', priority: 'high' });
    return { document: store.update('documents', current.id, { review_status: 'pending', review_item_id: review.id }) || current, extraction, classification, redaction: null, ai: null };
  }

  current = store.update('documents', current.id, { document_state: 'redaction_pending', redaction_status: 'pending' }) || current;
  const redaction = redactText(extraction.text, buildCaseContext(taxCase));
  const vaultRecord = store.insert('document_redaction_vaults', {
    id: store.randomId('drv'),
    case_id: current.case_id,
    document_id: current.id,
    token_count: Object.keys(redaction.token_map || {}).length,
    categories: redaction.categories || [],
    sensitive_payload: store.sealSensitiveJson({ token_map: redaction.token_map }),
    access_rule: 'owner_or_explicitly_assigned_privileged_reviewer_only'
  });
  const redactionRecord = store.insert('document_redactions', {
    id: store.randomId('drd'),
    case_id: current.case_id,
    document_id: current.id,
    vault_id: vaultRecord.id,
    status: redaction.ok_for_ai ? 'passed' : 'manual_review_required',
    finding_count: redaction.finding_count,
    high_risk_finding_count: redaction.high_risk_finding_count,
    categories: redaction.categories,
    residual_high_risk: redaction.residual_high_risk,
    redacted_payload: store.sealSensitiveJson({ redacted_text: redaction.redacted_text }),
    human_review_required: true
  });
  current = store.update('documents', current.id, {
    document_state: redaction.ok_for_ai ? 'redacted' : 'review_required',
    redaction_id: redactionRecord.id,
    redaction_vault_id: vaultRecord.id,
    redaction_status: redactionRecord.status,
    redaction_finding_count: redaction.finding_count,
    redaction_high_risk_count: redaction.high_risk_finding_count,
    residual_sensitive_pattern_count: redaction.residual_high_risk.length
  }) || current;
  pipelineRun(current, 'redaction', redaction.ok_for_ai ? 'passed' : 'manual_review_required', { finding_count: redaction.finding_count, high_risk_finding_count: redaction.high_risk_finding_count, residual_count: redaction.residual_high_risk.length });

  if (!redaction.ok_for_ai) {
    const review = createReviewItem(current, { reason: 'Automated redaction found residual high-risk patterns. Manual redaction review is required before AI analysis.', priority: 'urgent' });
    return { document: store.update('documents', current.id, { review_status: 'pending', review_item_id: review.id, ai_analysis_status: 'blocked_redaction' }) || current, extraction, classification, redaction, ai: null };
  }

  let ai = null;
  const privacyChoice = privacyChoiceForCase(taxCase);
  if (shouldRunAi({ uploadMode, taxCase, env })) {
    current = store.update('documents', current.id, { document_state: 'ai_pending', ai_analysis_status: 'pending' }) || current;
    const providerPayload = buildProviderSafePayload({ redaction, classification, extraction, taxCase, document: current });
    ai = await runMultiProviderDocumentAnalysis(providerPayload, { env });
    const aiRecord = store.insert('ai_document_analyses', {
      id: store.randomId('aia'),
      case_id: current.case_id,
      document_id: current.id,
      mode: ai.mode,
      providers_requested: ai.providers_requested || [],
      successful_provider_count: (ai.results || []).filter((row) => row.ok).length,
      failed_provider_count: (ai.results || []).filter((row) => !row.ok).length,
      disagreement_count: ai.consensus ? ai.consensus.disagreement_count : 0,
      idempotency_hash: ai.analysis_idempotency_hash || '',
      sensitive_payload: store.sealSensitiveJson({ results: ai.results || [], consensus: ai.consensus || {}, blockers: ai.blockers || [] }),
      human_review_required: true,
      customer_release_allowed: false,
      filing_or_submission_status: 'not_submitted'
    });
    current = store.update('documents', current.id, {
      document_state: (ai.results || []).some((row) => row.ok) ? 'ai_analyzed' : 'review_required',
      ai_analysis_id: aiRecord.id,
      ai_analysis_status: ai.mode,
      ai_provider_count: aiRecord.successful_provider_count,
      ai_disagreement_count: aiRecord.disagreement_count
    }) || current;
    pipelineRun(current, 'ai_analysis', aiRecord.successful_provider_count ? 'complete_needs_review' : 'blocked_or_failed', { mode: ai.mode, successful_provider_count: aiRecord.successful_provider_count, failed_provider_count: aiRecord.failed_provider_count, disagreement_count: aiRecord.disagreement_count });
  } else {
    current = store.update('documents', current.id, { ai_analysis_status: privacyChoice && privacyChoice.human_only_requested ? 'human_only_requested' : 'not_run_consent_or_provider_approval_missing', privacy_choice_id: privacyChoice ? privacyChoice.id : '' }) || current;
  }

  const review = createReviewItem(current, {
    reason: ai && (ai.results || []).some((row) => row.ok) ? 'Redacted multi-provider analysis is ready for staff or professional review.' : 'Document extraction and redaction are ready for human review; AI analysis was not run or did not return a usable result.',
    priority: classification.priority === 1 || String(taxCase.risk_level || '') === 'high' ? 'high' : 'normal'
  });
  current = store.update('documents', current.id, { document_state: 'review_required', review_status: 'pending', review_item_id: review.id }) || current;
  return { document: current, extraction, classification, redaction, ai };
}

function createReviewItem(document, { reason = '', priority = 'normal' } = {}) {
  const existing = store.find('document_review_items', (row) => row.document_id === document.id && row.status === 'pending' && !row.deleted_at);
  if (existing) return existing;
  return store.insert('document_review_items', {
    id: store.randomId('dri'),
    case_id: document.case_id,
    document_id: document.id,
    status: 'pending',
    priority,
    reason,
    assigned_user_id: '',
    assigned_role: '',
    professional_review_required: true,
    customer_release_allowed: false,
    filing_or_submission_status: 'not_submitted'
  });
}

async function ingestUploadedDocument({ caseId, file, taxCase = {}, uploadMode = '', env = process.env } = {}) {
  const validation = validateDocumentFile(file, { maxBytes: env.DOCUMENT_MAX_UPLOAD_BYTES });
  if (!validation.ok) {
    store.insert('document_validation_events', { id: store.randomId('dve'), case_id: caseId, original_name: validation.original_name, sha256: validation.sha256, status: 'failed', errors: validation.errors, warnings: validation.warnings });
    const error = new Error(validation.errors.join(' '));
    error.code = 'DOCUMENT_VALIDATION_FAILED';
    error.validation = validation;
    throw error;
  }
  const document = await privateStorage.putQuarantinedObject({ caseId, file, validation, uploadMode, env });
  store.update('documents', document.id, { validation_report: validation });
  pipelineRun(document, 'validation', 'passed', { detected_mime_type: validation.detected_mime_type, size_bytes: validation.size_bytes, warning_count: validation.warnings.length });
  pipelineRun(document, 'quarantine', 'stored', { storage_provider: document.storage_provider, upload_mode: uploadMode });

  const scan = await malware.scanBuffer(file.buffer, file, env);
  store.insert('storage_scan_events', {
    id: store.randomId('scan'),
    case_id: caseId,
    document_id: document.id,
    original_name: validation.original_name,
    size_bytes: validation.size_bytes,
    mime_type: validation.detected_mime_type,
    scan_status: scan.status,
    scan_provider: scan.provider,
    sha256: scan.sha256,
    signature: scan.signature || '',
    upload_mode: uploadMode,
    note: scan.rule || scan.error || ''
  });
  let current = store.update('documents', document.id, {
    malware_scan_status: scan.status,
    malware_scan_provider: scan.provider,
    malware_signature: scan.signature || '',
    malware_scanned_at: scan.scanned_at || '',
    quarantine_status: scan.quarantine_status || document.quarantine_status,
    document_state: scan.clean ? 'clean' : (scan.infected ? 'security_rejected' : (scan.pending ? 'scan_pending' : 'quarantined')),
    staff_access_allowed: Boolean(scan.clean)
  }) || document;
  pipelineRun(current, 'malware_scan', scan.clean ? 'clean' : scan.status, { provider: scan.provider, infected: scan.infected, pending: scan.pending, error: scan.error || '' });

  const live = liveUploadRequested(uploadMode);
  if (scan.infected) {
    current = await privateStorage.rejectObject(current, `Malware detected: ${scan.signature || 'unknown signature'}`, env);
    return { document: current, validation, scan, extraction: null, redaction: null, ai: null };
  }
  if (live && !scan.clean) {
    return { document: current, validation, scan, extraction: null, redaction: null, ai: null };
  }
  if (scan.clean) current = await privateStorage.promoteCleanObject(current, env);
  else if (!live) current = store.update('documents', current.id, { document_state: 'quarantined', quarantine_status: 'sample_unscanned', staff_access_allowed: false }) || current;

  const processed = await continueAfterSecurity({ document: current, buffer: file.buffer, taxCase, uploadMode, env });
  return { validation, scan, ...processed };
}

async function resumeDocumentProcessing(documentId, { taxCase = null, env = process.env } = {}) {
  const document = store.getDocument(documentId);
  if (!document) throw new Error('Document not found.');
  const live = liveUploadRequested(document.upload_mode);
  if (live && document.malware_scan_status !== 'clean') throw new Error('Live document remains quarantined until a clean malware result is recorded.');
  const buffer = await privateStorage.getPlaintextObject(document, { allowQuarantine: !live, env });
  const caseRecord = taxCase || store.find('cases', (row) => row.id === document.case_id && !row.deleted_at) || {};
  const current = document.malware_scan_status === 'clean' && document.storage_stage !== 'clean' ? await privateStorage.promoteCleanObject(document, env) : document;
  return continueAfterSecurity({ document: current, buffer, taxCase: caseRecord, uploadMode: current.upload_mode, env });
}

function analysisForReview(documentId) {
  const document = store.getDocument(documentId);
  if (!document) return null;
  const extraction = document.extraction_id ? store.find('document_extractions', (row) => row.id === document.extraction_id && !row.deleted_at) : null;
  const redaction = document.redaction_id ? store.find('document_redactions', (row) => row.id === document.redaction_id && !row.deleted_at) : null;
  const ai = document.ai_analysis_id ? store.find('ai_document_analyses', (row) => row.id === document.ai_analysis_id && !row.deleted_at) : null;
  const review = document.review_item_id ? store.find('document_review_items', (row) => row.id === document.review_item_id && !row.deleted_at) : null;
  const contentAccessAllowed = Boolean(document.staff_access_allowed && String(document.malware_scan_status || '') === 'clean');
  const extractionSensitive = contentAccessAllowed && extraction && extraction.sensitive_payload ? store.openSensitiveJson(extraction.sensitive_payload) : {};
  const redactionSensitive = contentAccessAllowed && redaction && redaction.redacted_payload ? store.openSensitiveJson(redaction.redacted_payload) : {};
  const aiSensitive = contentAccessAllowed && ai && ai.sensitive_payload ? store.openSensitiveJson(ai.sensitive_payload) : {};
  return {
    document: safeDocumentSummary(document),
    content_access_allowed: contentAccessAllowed,
    content_access_blocked_reason: contentAccessAllowed ? '' : 'Document content remains unavailable until malware scanning records an explicit clean result.',
    extracted_text: extractionSensitive.text || '',
    extracted_fields: extractionSensitive.extracted_fields || [],
    extraction: extraction ? { id: extraction.id, status: extraction.status, method: extraction.method, provider: extraction.provider, page_count: extraction.page_count, confidence_score: extraction.confidence_score, confidence_label: extraction.confidence_label, ocr_required: extraction.ocr_required, warning_count: extraction.warning_count } : null,
    redacted_text: redactionSensitive.redacted_text || '',
    redaction: redaction ? { id: redaction.id, status: redaction.status, finding_count: redaction.finding_count, high_risk_finding_count: redaction.high_risk_finding_count, categories: redaction.categories, residual_high_risk: redaction.residual_high_risk } : null,
    ai: ai ? { id: ai.id, mode: ai.mode, providers_requested: ai.providers_requested, successful_provider_count: ai.successful_provider_count, failed_provider_count: ai.failed_provider_count, disagreement_count: ai.disagreement_count, results: aiSensitive.results || [], consensus: aiSensitive.consensus || {}, blockers: aiSensitive.blockers || [] } : null,
    review,
    token_vault_exposed: false,
    filing_or_submission_status: 'not_submitted'
  };
}

function draftCustomerSummary(reviewData, corrections = {}, actor = {}) {
  const consensus = reviewData && reviewData.ai && reviewData.ai.consensus ? reviewData.ai.consensus.consensus || {} : {};
  const value = (field) => corrections[field] || (consensus[field] && consensus[field].value) || '';
  const list = (field) => Array.isArray(corrections[field]) ? corrections[field] : ((consensus[field] || []).map((row) => row.value));
  return {
    title: corrections.title || 'Tax document review summary',
    apparent_document: value('document_type') || (reviewData.document.classification && reviewData.document.classification.label) || 'Tax document requiring review',
    agency: value('agency'),
    notice_or_form_number: value('notice_or_form_number'),
    tax_year_or_period: value('tax_year_or_period'),
    possible_deadlines_to_verify: list('visible_deadlines'),
    amounts_to_verify: list('amounts'),
    plain_language_summary: corrections.plain_language_summary || '',
    why_it_may_matter: corrections.why_it_may_matter || '',
    documents_to_gather: list('documents_to_gather'),
    missing_information: list('missing_information'),
    options_worth_reviewing: list('options_to_review'),
    next_steps: list('next_steps'),
    reviewer_caveats: Array.from(new Set([...(list('caveats') || []), 'Verify all deadlines, amounts, and notice numbers against the original document.', 'This is not a final tax determination and nothing has been filed or submitted.'])),
    human_review_completed: true,
    reviewer_role: String(actor.role || ''),
    professional_review_completed: String(actor.role || '').toLowerCase() === 'professional',
    filing_or_submission_status: 'not_submitted'
  };
}

function reviewDocumentAnalysis(documentId, { actor = {}, decision = '', corrections = {}, notes = '', env = process.env } = {}) {
  const reviewData = analysisForReview(documentId);
  if (!reviewData) throw new Error('Document not found.');
  const allowed = ['approved', 'corrections_required', 'rejected'];
  if (!allowed.includes(decision)) throw new Error('Review decision must be approved, corrections_required, or rejected.');
  if (decision === 'approved' && !reviewData.content_access_allowed) {
    throw new Error('Document content cannot be approved until malware scanning records an explicit clean result.');
  }
  if (decision === 'approved' && !actorCanApproveCustomerSummary(actor, env)) {
    throw new Error('A qualified professional must approve this customer summary before release. Staff may request corrections or reject the analysis.');
  }
  const reviewItem = reviewData.review || createReviewItem(store.getDocument(documentId), { reason: 'Human review required.' });
  const updatedReview = store.update('document_review_items', reviewItem.id, {
    status: decision,
    reviewed_by_user_id: actor.id || '',
    reviewed_by_email: actor.email || '',
    reviewed_by_role: actor.role || '',
    reviewer_notes: String(notes || '').slice(0, 4000),
    corrections: store.sealSensitiveJson(corrections || {}),
    reviewed_at: new Date().toISOString(),
    customer_release_allowed: decision === 'approved'
  });
  let summary = null;
  if (decision === 'approved') {
    summary = store.insert('customer_document_summaries', {
      id: store.randomId('cds'),
      case_id: reviewData.document.case_id,
      document_id: documentId,
      review_item_id: reviewItem.id,
      status: 'approved_not_released',
      summary_payload: store.sealSensitiveJson(draftCustomerSummary(reviewData, corrections, actor)),
      approved_by_user_id: actor.id || '',
      approved_by_role: actor.role || '',
      approved_at: new Date().toISOString(),
      filing_or_submission_status: 'not_submitted'
    });
  }
  store.update('documents', documentId, { document_state: decision === 'approved' ? 'reviewed' : 'review_required', review_status: decision, customer_summary_id: summary ? summary.id : '', customer_summary_status: summary ? summary.status : '' });
  pipelineRun(store.getDocument(documentId), 'human_review', decision, { actor_role: actor.role || '', customer_summary_created: Boolean(summary) });
  return { review: updatedReview, summary: summary ? { id: summary.id, status: summary.status } : null };
}

function releaseCustomerSummary(documentId, { actor = {} } = {}) {
  const document = store.getDocument(documentId);
  if (!document || !document.customer_summary_id) throw new Error('No approved customer summary is available.');
  const summary = store.find('customer_document_summaries', (row) => row.id === document.customer_summary_id && !row.deleted_at);
  if (!summary || summary.status !== 'approved_not_released') throw new Error('Customer summary is not ready for release.');
  const updated = store.update('customer_document_summaries', summary.id, { status: 'released', released_by_user_id: actor.id || '', released_by_role: actor.role || '', released_at: new Date().toISOString() });
  store.update('documents', document.id, { document_state: 'customer_summary_released', customer_summary_status: 'released' });
  pipelineRun(document, 'customer_summary', 'released', { actor_role: actor.role || '' });
  return { id: updated.id, status: updated.status, released_at: updated.released_at };
}

function customerSummary(documentId, caseId) {
  const document = store.getDocument(documentId);
  if (!document || document.case_id !== caseId || document.customer_summary_status !== 'released') return null;
  const summary = store.find('customer_document_summaries', (row) => row.id === document.customer_summary_id && row.status === 'released' && !row.deleted_at);
  if (!summary) return null;
  return { id: summary.id, status: summary.status, released_at: summary.released_at, summary: store.openSensitiveJson(summary.summary_payload), filing_or_submission_status: 'not_submitted' };
}

function documentPipelineReadiness(env = process.env) {
  const storage = privateStorage.storageReadiness(env);
  const scanner = malware.scannerReadiness(env);
  const ocr = ocrReadiness(env);
  const ai = aiDocumentReadiness(env);
  const flags = {
    live_uploads_enabled: envTrue('ALLOW_LIVE_SENSITIVE_UPLOADS', env) && envTrue('ACCEPT_LIVE_SENSITIVE_DOCUMENTS', env),
    redaction_ready: envTrue('DOCUMENT_REDACTION_READY', env),
    professional_review_ready: envTrue('DOCUMENT_PROFESSIONAL_REVIEW_READY', env),
    professional_summary_approval_required: professionalSummaryApprovalRequired(env),
    owner_summary_approval_override: envTrue('OWNER_CAN_APPROVE_DOCUMENT_SUMMARIES', env),
    owner_approved: envTrue('OWNER_APPROVED_LIVE_DOCUMENT_INTELLIGENCE', env)
  };
  const blockers = [
    ...storage.blockers,
    ...scanner.blockers,
    ...ocr.blockers,
    ...(ai.eligible_document_vendors.length ? [] : ['No AI provider is both configured and approved for redacted taxpayer-document analysis.']),
    ...(flags.redaction_ready ? [] : ['DOCUMENT_REDACTION_READY is not enabled.']),
    ...(flags.professional_review_ready ? [] : ['DOCUMENT_PROFESSIONAL_REVIEW_READY is not enabled.']),
    ...(flags.owner_approved ? [] : ['OWNER_APPROVED_LIVE_DOCUMENT_INTELLIGENCE is not enabled.'])
  ];
  return {
    version: PIPELINE_VERSION,
    states: DOCUMENT_STATES,
    storage,
    malware_scanner: scanner,
    ocr,
    ai,
    flags,
    ready_for_live_taxpayer_documents: blockers.length === 0 && flags.live_uploads_enabled,
    blockers: Array.from(new Set(blockers)),
    original_documents_sent_to_ai: false,
    ai_analysis_requires_customer_choice: true,
    human_only_path_available: true,
    customer_summary_requires_human_release: true,
    filing_or_submission_status: 'not_submitted'
  };
}

module.exports = {
  PIPELINE_VERSION,
  DOCUMENT_STATES,
  safeDocumentSummary,
  documentPipelineReadiness,
  ingestUploadedDocument,
  resumeDocumentProcessing,
  analysisForReview,
  reviewDocumentAnalysis,
  releaseCustomerSummary,
  customerSummary,
  professionalSummaryApprovalRequired,
  actorCanApproveCustomerSummary
};
