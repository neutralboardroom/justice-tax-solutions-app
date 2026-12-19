const crypto = require('crypto');
const pdfParse = require('pdf-parse');
const { TextractClient, DetectDocumentTextCommand } = require('@aws-sdk/client-textract');
const { cleanText } = require('./documentExtraction');

function envTrue(name, env = process.env) {
  return String(env[name] || '').toLowerCase() === 'true';
}

function ocrProvider(env = process.env) {
  return String(env.OCR_PROVIDER || 'disabled').trim().toLowerCase();
}

function confidenceLabel(score = 0) {
  if (score >= 90) return 'high';
  if (score >= 70) return 'medium';
  if (score >= 45) return 'low';
  return 'manual_review_required';
}

async function extractNativePdf(buffer) {
  try {
    const parsed = await pdfParse(buffer, { max: Number(process.env.PDF_TEXT_MAX_PAGES || 500) });
    const text = cleanText(parsed.text || '');
    return {
      ok: Boolean(text),
      status: text ? 'extracted_native' : 'native_text_unavailable',
      method: 'pdf-parse-native-text',
      provider: 'local',
      text,
      page_count: Number(parsed.numpages || 0),
      confidence_score: text.length >= 500 ? 92 : text.length >= 100 ? 75 : 30,
      warnings: text.length < 100 ? ['The PDF has little or no usable text and may be scanned or image-based.'] : []
    };
  } catch (error) {
    return { ok: false, status: 'native_text_error', method: 'pdf-parse-native-text', provider: 'local', text: '', page_count: 0, confidence_score: 0, warnings: [error.message] };
  }
}

function textractClient(env = process.env) {
  const config = { region: String(env.AWS_REGION || 'us-east-1') };
  if (env.AWS_ACCESS_KEY_ID && env.AWS_SECRET_ACCESS_KEY) {
    config.credentials = { accessKeyId: String(env.AWS_ACCESS_KEY_ID), secretAccessKey: String(env.AWS_SECRET_ACCESS_KEY) };
  }
  return new TextractClient(config);
}

async function extractImageWithTextract(buffer, env = process.env) {
  const response = await textractClient(env).send(new DetectDocumentTextCommand({ Document: { Bytes: buffer } }));
  const lines = (response.Blocks || []).filter((block) => block.BlockType === 'LINE' && block.Text).map((block) => ({
    text: block.Text,
    confidence: Number(block.Confidence || 0),
    geometry: block.Geometry || null
  }));
  const text = cleanText(lines.map((line) => line.text).join('\n'));
  const average = lines.length ? lines.reduce((sum, line) => sum + line.confidence, 0) / lines.length : 0;
  return {
    ok: Boolean(text),
    status: text ? 'ocr_complete' : 'ocr_no_text',
    method: 'aws-textract-detect-document-text',
    provider: 'aws-textract',
    text,
    page_count: 1,
    confidence_score: Math.round(average),
    line_count: lines.length,
    lines,
    warnings: text ? [] : ['AWS Textract returned no readable text.']
  };
}

async function extractWithHttpOcr(buffer, metadata = {}, env = process.env) {
  const url = String(env.OCR_HTTP_URL || '').trim();
  if (!url) throw new Error('OCR_HTTP_URL is required for the external OCR adapter.');
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), Number(env.OCR_TIMEOUT_MS || 120000));
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': metadata.mimeType || 'application/octet-stream',
        'X-Document-Sha256': crypto.createHash('sha256').update(buffer).digest('hex'),
        'X-Document-Name': encodeURIComponent(String(metadata.originalName || 'document').slice(0, 160)),
        ...(env.OCR_HTTP_TOKEN ? { Authorization: `Bearer ${env.OCR_HTTP_TOKEN}` } : {})
      },
      body: buffer,
      signal: controller.signal
    });
    if (!response.ok) throw new Error(`OCR provider HTTP error ${response.status}.`);
    const json = await response.json();
    const text = cleanText(json.text || json.full_text || '');
    return {
      ok: Boolean(text),
      status: text ? 'ocr_complete' : 'ocr_no_text',
      method: 'approved-external-ocr',
      provider: String(json.provider || 'external-http'),
      text,
      page_count: Number(json.page_count || 0),
      confidence_score: Math.max(0, Math.min(100, Number(json.confidence_score || json.confidence || 0))),
      page_results: Array.isArray(json.pages) ? json.pages : [],
      warnings: Array.isArray(json.warnings) ? json.warnings : []
    };
  } finally {
    clearTimeout(timeout);
  }
}

async function extractDocumentText({ buffer, mimeType = '', originalName = '', validation = null, env = process.env } = {}) {
  if (!Buffer.isBuffer(buffer) || !buffer.length) return { ok: false, status: 'empty', text: '', confidence_score: 0, warnings: ['No document bytes were available.'], human_verification_required: true };
  const mime = String(mimeType || (validation && validation.detected_mime_type) || '').toLowerCase();
  let nativeResult = null;
  if (mime === 'application/pdf') {
    nativeResult = await extractNativePdf(buffer);
    if (nativeResult.ok && nativeResult.text.length >= Number(env.NATIVE_PDF_TEXT_MIN_CHARS || 120)) {
      return { ...nativeResult, confidence_label: confidenceLabel(nativeResult.confidence_score), ocr_required: false, human_verification_required: true };
    }
  }
  if (mime.startsWith('text/')) {
    const text = cleanText(buffer.toString('utf8'));
    return { ok: Boolean(text), status: text ? 'extracted_native' : 'native_text_unavailable', method: 'plain-text', provider: 'local', text, page_count: 1, confidence_score: text ? 95 : 0, confidence_label: text ? 'high' : 'manual_review_required', ocr_required: false, human_verification_required: true, warnings: [] };
  }

  const provider = ocrProvider(env);
  if (provider !== 'disabled' && !envTrue('OCR_VENDOR_PRIVACY_APPROVED', env)) {
    return {
      ok: false,
      status: 'ocr_blocked_vendor_privacy_not_approved',
      method: nativeResult ? nativeResult.method : 'none',
      provider,
      text: nativeResult ? nativeResult.text : '',
      page_count: nativeResult ? nativeResult.page_count : 0,
      confidence_score: nativeResult ? nativeResult.confidence_score : 0,
      confidence_label: 'manual_review_required',
      ocr_required: true,
      human_verification_required: true,
      warnings: ['OCR provider transmission is blocked until OCR_VENDOR_PRIVACY_APPROVED=true.']
    };
  }
  if (provider === 'disabled') {
    return {
      ok: false,
      status: 'ocr_required_not_configured',
      method: nativeResult ? nativeResult.method : 'none',
      provider: 'disabled',
      text: nativeResult ? nativeResult.text : '',
      page_count: nativeResult ? nativeResult.page_count : 0,
      confidence_score: nativeResult ? nativeResult.confidence_score : 0,
      confidence_label: 'manual_review_required',
      ocr_required: true,
      human_verification_required: true,
      warnings: [...(nativeResult ? nativeResult.warnings : []), 'OCR is required but no approved OCR provider is configured.']
    };
  }

  try {
    let result;
    if (provider === 'aws-textract') {
      if (!['image/jpeg', 'image/png'].includes(mime)) {
        return {
          ok: false,
          status: 'ocr_provider_requires_image_or_external_pdf_adapter',
          method: 'aws-textract-sync',
          provider,
          text: nativeResult ? nativeResult.text : '',
          page_count: nativeResult ? nativeResult.page_count : 0,
          confidence_score: nativeResult ? nativeResult.confidence_score : 0,
          confidence_label: 'manual_review_required',
          ocr_required: true,
          human_verification_required: true,
          warnings: ['The synchronous AWS Textract adapter accepts JPEG/PNG. Scanned PDFs must use an approved asynchronous or external OCR adapter.']
        };
      }
      result = await extractImageWithTextract(buffer, env);
    } else if (['external', 'http', 'approved-external'].includes(provider)) {
      result = await extractWithHttpOcr(buffer, { mimeType: mime, originalName }, env);
    } else throw new Error(`Unsupported OCR provider: ${provider}`);
    return { ...result, confidence_label: confidenceLabel(result.confidence_score), ocr_required: !result.ok, human_verification_required: true };
  } catch (error) {
    return {
      ok: false,
      status: 'ocr_error',
      method: provider,
      provider,
      text: nativeResult ? nativeResult.text : '',
      page_count: nativeResult ? nativeResult.page_count : 0,
      confidence_score: nativeResult ? nativeResult.confidence_score : 0,
      confidence_label: 'manual_review_required',
      ocr_required: true,
      human_verification_required: true,
      warnings: [error.name === 'AbortError' ? 'OCR request timed out.' : error.message]
    };
  }
}

function ocrReadiness(env = process.env) {
  const provider = ocrProvider(env);
  const blockers = [];
  if (provider === 'disabled') blockers.push('OCR_PROVIDER is disabled.');
  if (provider === 'aws-textract' && !env.AWS_REGION) blockers.push('AWS_REGION should be explicitly configured for Textract.');
  if (['external', 'http', 'approved-external'].includes(provider) && !env.OCR_HTTP_URL) blockers.push('OCR_HTTP_URL is not configured.');
  if (provider !== 'disabled' && !envTrue('OCR_VENDOR_PRIVACY_APPROVED', env)) blockers.push('OCR_VENDOR_PRIVACY_APPROVED=true is required before live taxpayer documents may be sent to the OCR provider.');
  return { provider, configured: blockers.length === 0, human_verification_required: true, blockers };
}

module.exports = {
  ocrProvider,
  ocrReadiness,
  extractNativePdf,
  extractDocumentText
};
