const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');

const runtimeRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'jts-document-pipeline-'));
Object.assign(process.env, {
  NODE_ENV: 'test',
  DATA_DIR: path.join(runtimeRoot, 'data'),
  UPLOAD_DIR: path.join(runtimeRoot, 'uploads'),
  DOCUMENT_ENCRYPTION_KEY: 'document-pipeline-test-encryption-key-at-least-32-bytes',
  DOCUMENT_STORAGE_PROVIDER: 'encrypted-local',
  MALWARE_SCANNING_PROVIDER: 'disabled',
  OCR_PROVIDER: 'disabled',
  AI_VENDOR_ORDER: 'openai,gemini,anthropic,xai',
  AI_ALLOW_REDACTED_SAMPLE_DOCUMENTS: 'false',
  DOCUMENT_PROFESSIONAL_SUMMARY_APPROVAL_REQUIRED: 'true',
  OWNER_CAN_APPROVE_DOCUMENT_SUMMARIES: 'false'
});

const store = require('../src/storage');
const { validateDocumentFile } = require('../src/documentValidation');
const { extractDocumentText } = require('../src/documentTextExtraction');
const { redactText, buildProviderSafePayload } = require('../src/redactionEngine');
const { scanBuffer, verifyScannerCallback } = require('../src/malwareScanning');
const { runMultiProviderDocumentAnalysis, providerPolicy } = require('../src/aiVendors');
const {
  ingestUploadedDocument,
  analysisForReview,
  reviewDocumentAnalysis,
  releaseCustomerSummary,
  customerSummary,
  documentPipelineReadiness
} = require('../src/documentPipeline');

function textFile(name, text) {
  return { originalname: name, mimetype: 'text/plain', size: Buffer.byteLength(text), buffer: Buffer.from(text, 'utf8') };
}

function analysisJson(overrides = {}) {
  return {
    document_type: 'CP2000 notice',
    agency: 'IRS',
    notice_or_form_number: 'CP2000',
    tax_year_or_period: '2024',
    visible_deadlines: ['August 19, 2026'],
    amounts: ['$4,280'],
    issue_summary: 'Possible information-reporting mismatch.',
    why_it_may_matter: 'A response date may apply.',
    missing_information: ['Original notice'],
    documents_to_gather: ['W-2 and 1099 records'],
    options_to_review: ['Compare IRS data with filed return'],
    risk_flags: ['Verify response date'],
    recommended_professional_role: 'Enrolled agent or CPA',
    next_steps: ['Review the original notice with a qualified professional'],
    confidence: 0.82,
    caveats: ['Confirm all details against the original document'],
    ...overrides
  };
}

(async () => {
  try {
    const unsafe = textFile('notice.txt', [
      'Internal Revenue Service CP2000 Notice',
      'Taxpayer: Jane Example',
      'SSN: 123-45-6789',
      'EIN: 12-3456789',
      'Email: jane@example.com',
      'Phone: (212) 555-0198',
      'Bank routing number: 021000021',
      'Bank account number: 123456789012',
      'Tax year: 2024',
      'Proposed amount: $4,280',
      'Response date: August 19, 2026'
    ].join('\n'));

    const validation = validateDocumentFile(unsafe);
    assert.strictEqual(validation.ok, true, JSON.stringify(validation));
    assert.strictEqual(validation.detected_mime_type, 'text/plain');

    const fakeExecutable = { originalname: 'notice.pdf', mimetype: 'application/pdf', buffer: Buffer.from('MZ executable content') };
    const invalid = validateDocumentFile(fakeExecutable);
    assert.strictEqual(invalid.ok, false);
    assert(invalid.errors.some((item) => /executable|unsupported|mismatch/i.test(item)));

    const activePdf = { originalname: 'active.pdf', mimetype: 'application/pdf', buffer: Buffer.from('%PDF-1.7\n1 0 obj << /OpenAction 2 0 R /JavaScript (alert) >>\n%%EOF') };
    const activeValidation = validateDocumentFile(activePdf);
    assert.strictEqual(activeValidation.ok, false);
    assert(activeValidation.errors.some((item) => /active|embedded|unsafe/i.test(item)));

    const xfaPdf = { originalname: 'xfa.pdf', mimetype: 'application/pdf', buffer: Buffer.from('%PDF-1.7\n1 0 obj << /XFA 2 0 R /Type /Page >>\n%%EOF') };
    const xfaValidation = validateDocumentFile(xfaPdf);
    assert.strictEqual(xfaValidation.ok, true);
    assert(xfaValidation.warnings.some((item) => /XFA/i.test(item)));

    const originalScannerFetch = global.fetch;
    global.fetch = async () => ({ ok: true, status: 200, json: async () => ({ status: 'clean', clean: true }), text: async () => '{"status":"clean"}' });
    const cleanScannerEnv = { ...process.env, MALWARE_SCANNING_PROVIDER: 'http', MALWARE_SCAN_HTTP_URL: 'https://scanner.example.test/scan' };
    const processed = await ingestUploadedDocument({
      caseId: 'case_pipeline_unit',
      file: unsafe,
      taxCase: { name: 'Jane Example', email: 'jane@example.com', phone: '(212) 555-0198', pathway: 'tax-problem', tax_years: '2024', agency: 'IRS', risk_level: 'high' },
      uploadMode: 'redacted_sample_only',
      env: cleanScannerEnv
    });
    global.fetch = originalScannerFetch;
    assert.strictEqual(processed.document.document_state, 'review_required');
    assert.strictEqual(processed.document.malware_scan_status, 'clean');
    assert.strictEqual(processed.document.staff_access_allowed, true, 'Only malware-clean documents may become available to staff');
    assert.strictEqual(processed.document.redaction_status, 'passed');

    const encryptedBytes = fs.readFileSync(processed.document.storage_path);
    assert(!encryptedBytes.toString('utf8').includes('123-45-6789'), 'Quarantine object must be encrypted at rest');
    const dbText = fs.readFileSync(path.join(process.env.DATA_DIR, 'db.json'), 'utf8');
    assert(!dbText.includes('123-45-6789'), 'Sensitive extracted values and token vault must not be stored in clear text');
    assert(!dbText.includes('123456789012'), 'Bank account must not be stored in clear text');

    const reviewData = analysisForReview(processed.document.id);
    assert(reviewData.extracted_text.includes('123-45-6789'), 'Authorized review data should be decryptable inside the protected server workflow');
    assert(!reviewData.redacted_text.includes('123-45-6789'));
    assert(!reviewData.redacted_text.includes('jane@example.com'));
    assert.strictEqual(reviewData.token_vault_exposed, false);

    assert.throws(() => reviewDocumentAnalysis(processed.document.id, {
      actor: { id: 'staff_1', email: 'staff@example.com', role: 'staff' },
      decision: 'approved',
      corrections: { plain_language_summary: 'Staff summary' }
    }), /qualified professional/i);

    const correction = reviewDocumentAnalysis(processed.document.id, {
      actor: { id: 'staff_1', email: 'staff@example.com', role: 'staff' },
      decision: 'corrections_required',
      notes: 'Confirm response date.'
    });
    assert.strictEqual(correction.review.status, 'corrections_required');

    // Restore a pending review item and approve through a qualified professional role.
    const pendingReview = store.insert('document_review_items', {
      id: store.randomId('dri'), case_id: 'case_pipeline_unit', document_id: processed.document.id,
      status: 'pending', priority: 'high', reason: 'Professional review required.', professional_review_required: true,
      customer_release_allowed: false, filing_or_submission_status: 'not_submitted'
    });
    store.update('documents', processed.document.id, { review_item_id: pendingReview.id, review_status: 'pending' });
    const approved = reviewDocumentAnalysis(processed.document.id, {
      actor: { id: 'pro_1', email: 'pro@example.com', role: 'professional' },
      decision: 'approved',
      corrections: {
        plain_language_summary: 'This appears to be an IRS matching notice. Verify the response date and amounts against the original notice.',
        why_it_may_matter: 'The IRS may be asking about information reported by a third party.',
        next_steps: ['Compare the notice with the filed return', 'Ask a qualified tax professional to review before responding']
      }
    });
    assert.strictEqual(approved.review.status, 'approved');
    assert(approved.summary && approved.summary.id);
    const released = releaseCustomerSummary(processed.document.id, { actor: { id: 'staff_2', role: 'staff' } });
    assert.strictEqual(released.status, 'released');
    const summary = customerSummary(processed.document.id, 'case_pipeline_unit');
    assert(summary && summary.summary);
    assert.strictEqual(summary.summary.professional_review_completed, true);
    assert.strictEqual(summary.summary.filing_or_submission_status, 'not_submitted');
    assert(!JSON.stringify(summary).includes('123-45-6789'));

    const eicar = textFile('eicar.txt', 'X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*');
    const infected = await scanBuffer(eicar.buffer, eicar, process.env);
    assert.strictEqual(infected.infected, true);
    const rejected = await ingestUploadedDocument({ caseId: 'case_eicar', file: eicar, taxCase: {}, uploadMode: 'redacted_sample_only', env: process.env });
    assert.strictEqual(rejected.document.document_state, 'security_rejected');
    assert.strictEqual(rejected.document.staff_access_allowed, false);

    const unscannedSample = await ingestUploadedDocument({ caseId: 'case_sample_unscanned', file: textFile('sample.txt', 'Redacted sample data only.'), taxCase: {}, uploadMode: 'redacted_sample_only', env: process.env });
    assert.strictEqual(unscannedSample.document.staff_access_allowed, false);
    const blockedReviewData = analysisForReview(unscannedSample.document.id);
    assert.strictEqual(blockedReviewData.content_access_allowed, false);
    assert.strictEqual(blockedReviewData.extracted_text, '');
    assert.throws(() => reviewDocumentAnalysis(unscannedSample.document.id, { actor: { role: 'professional' }, decision: 'approved' }), /malware scanning/i);

    const liveBlocked = await ingestUploadedDocument({ caseId: 'case_live_blocked', file: textFile('live.txt', 'Redacted test text only.'), taxCase: {}, uploadMode: 'live_sensitive_upload_allowed', env: process.env });
    assert.strictEqual(liveBlocked.document.document_state, 'quarantined');
    assert.strictEqual(liveBlocked.extraction, null, 'Live document must not reach extraction without an explicit clean scan');

    const imageExtraction = await extractDocumentText({
      buffer: Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]),
      mimeType: 'image/jpeg',
      originalName: 'scan.jpg',
      env: { ...process.env, OCR_PROVIDER: 'aws-textract', AWS_REGION: 'us-east-1', OCR_VENDOR_PRIVACY_APPROVED: 'false' }
    });
    assert.strictEqual(imageExtraction.status, 'ocr_blocked_vendor_privacy_not_approved');

    const redaction = redactText(unsafe.buffer.toString('utf8'), { name: 'Jane Example', email: 'jane@example.com', phone: '(212) 555-0198' });
    assert.strictEqual(redaction.ok_for_ai, true, JSON.stringify(redaction.residual_high_risk));
    const safePayload = buildProviderSafePayload({ redaction, classification: { key: 'cp2000', label: 'CP2000', workflow: 'notice_review' }, extraction: { page_count: 1, confidence_score: 95 }, taxCase: { pathway: 'tax-problem', tax_years: '2024', agency: 'IRS', risk_level: 'high' }, document: { id: 'doc_ai', mime_type: 'text/plain' } });
    assert(!JSON.stringify(safePayload).includes('123-45-6789'));
    assert(!JSON.stringify(safePayload).includes('Jane Example'));

    const originalFetch = global.fetch;
    const outboundBodies = [];
    global.fetch = async (url, options = {}) => {
      outboundBodies.push({ url: String(url), body: String(options.body || '') });
      const payload = String(url).includes('generativelanguage')
        ? { candidates: [{ content: { parts: [{ text: JSON.stringify(analysisJson({ confidence: 0.79 })) }] } }] }
        : { choices: [{ message: { content: JSON.stringify(analysisJson({ confidence: 0.85 })) } }] };
      return { ok: true, status: 200, json: async () => payload, text: async () => JSON.stringify(payload) };
    };
    const aiEnv = {
      ...process.env,
      OPENAI_API_KEY: 'test-openai-key', GEMINI_API_KEY: 'test-gemini-key',
      AI_DOCUMENT_ANALYSIS_READY: 'true',
      AI_PROVIDER_OPENAI_DOCUMENTS_APPROVED: 'true', AI_PROVIDER_OPENAI_COMMERCIAL_ACCOUNT_CONFIRMED: 'true', AI_PROVIDER_OPENAI_DATA_TERMS_APPROVED: 'true',
      AI_PROVIDER_GEMINI_DOCUMENTS_APPROVED: 'true', AI_PROVIDER_GEMINI_COMMERCIAL_ACCOUNT_CONFIRMED: 'true', AI_PROVIDER_GEMINI_DATA_TERMS_APPROVED: 'true', GEMINI_PAID_PROJECT_CONFIRMED: 'true'
    };
    const ai = await runMultiProviderDocumentAnalysis(safePayload, { env: aiEnv, vendors: ['openai', 'gemini'] });
    global.fetch = originalFetch;
    assert.strictEqual(ai.results.filter((row) => row.ok).length, 2);
    assert.strictEqual(ai.consensus.provider_count, 2);
    assert.strictEqual(ai.consensus.human_review_required, true);
    assert.strictEqual(ai.consensus.customer_release_allowed, false);
    for (const request of outboundBodies) {
      assert(!request.body.includes('123-45-6789'), 'AI request must never contain the original SSN');
      assert(!request.body.includes('Jane Example'), 'AI request must never contain the original taxpayer name');
    }

    const unpaidGemini = providerPolicy('gemini', { ...aiEnv, GEMINI_PAID_PROJECT_CONFIRMED: 'false' });
    assert.strictEqual(unpaidGemini.eligible, false);
    assert(unpaidGemini.blockers.some((item) => /paid/i.test(item)));

    const callbackPayload = { document_id: processed.document.id, sha256: processed.document.sha256, status: 'clean' };
    const callbackTimestamp = String(Math.floor(Date.now() / 1000));
    const callbackSecret = 'callback-secret-for-test';
    const callbackSignature = crypto.createHmac('sha256', callbackSecret).update(`${callbackTimestamp}.${JSON.stringify(callbackPayload)}`).digest('hex');
    assert.strictEqual(verifyScannerCallback(callbackPayload, callbackSignature, callbackTimestamp, { MALWARE_SCAN_CALLBACK_SECRET: callbackSecret }), true);
    assert.strictEqual(verifyScannerCallback(callbackPayload, callbackSignature, String(Number(callbackTimestamp) - 1000), { MALWARE_SCAN_CALLBACK_SECRET: callbackSecret, MALWARE_SCAN_CALLBACK_MAX_AGE_SECONDS: '300' }), false);

    const readiness = documentPipelineReadiness(process.env);
    assert.strictEqual(readiness.ready_for_live_taxpayer_documents, false);
    assert.strictEqual(readiness.original_documents_sent_to_ai, false);
    assert(readiness.blockers.length > 0);

    console.log('Justice Tax Solutions document-intelligence pipeline checks passed');
  } finally {
    try { fs.rmSync(runtimeRoot, { recursive: true, force: true }); } catch {}
  }
})().catch((error) => {
  console.error(error.stack || error);
  process.exit(1);
});
