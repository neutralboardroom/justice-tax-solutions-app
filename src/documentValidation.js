const crypto = require('crypto');
const path = require('path');

const DEFAULT_MAX_BYTES = 20 * 1024 * 1024;
const DEFAULT_MAX_PDF_PAGES_HINT = 500;
const ALLOWED_TYPES = new Map([
  ['application/pdf', ['.pdf']],
  ['image/jpeg', ['.jpg', '.jpeg']],
  ['image/png', ['.png']],
  ['image/tiff', ['.tif', '.tiff']],
  ['text/plain', ['.txt']],
  ['text/csv', ['.csv']]
]);

function startsWith(buffer, bytes) {
  if (!Buffer.isBuffer(buffer) || buffer.length < bytes.length) return false;
  return bytes.every((value, index) => buffer[index] === value);
}

function detectMagicType(buffer = Buffer.alloc(0)) {
  if (!Buffer.isBuffer(buffer) || !buffer.length) return { mime: '', ext: '', label: 'empty' };
  if (buffer.subarray(0, 5).toString('ascii') === '%PDF-') return { mime: 'application/pdf', ext: '.pdf', label: 'PDF' };
  if (startsWith(buffer, [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A])) return { mime: 'image/png', ext: '.png', label: 'PNG' };
  if (startsWith(buffer, [0xFF, 0xD8, 0xFF])) return { mime: 'image/jpeg', ext: '.jpg', label: 'JPEG' };
  if (startsWith(buffer, [0x49, 0x49, 0x2A, 0x00]) || startsWith(buffer, [0x4D, 0x4D, 0x00, 0x2A])) return { mime: 'image/tiff', ext: '.tiff', label: 'TIFF' };
  if (startsWith(buffer, [0x4D, 0x5A])) return { mime: 'application/x-msdownload', ext: '.exe', label: 'Windows executable' };
  if (startsWith(buffer, [0x7F, 0x45, 0x4C, 0x46])) return { mime: 'application/x-elf', ext: '', label: 'ELF executable' };
  if (startsWith(buffer, [0x50, 0x4B, 0x03, 0x04]) || startsWith(buffer, [0x50, 0x4B, 0x05, 0x06]) || startsWith(buffer, [0x50, 0x4B, 0x07, 0x08])) {
    return { mime: 'application/zip', ext: '.zip', label: 'ZIP archive' };
  }
  if (startsWith(buffer, [0xD0, 0xCF, 0x11, 0xE0, 0xA1, 0xB1, 0x1A, 0xE1])) return { mime: 'application/x-ole-storage', ext: '', label: 'OLE compound document' };
  const sample = buffer.subarray(0, Math.min(buffer.length, 4096));
  const text = sample.toString('utf8');
  const controlCount = (text.match(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g) || []).length;
  if (controlCount <= Math.max(1, Math.floor(text.length * 0.01))) {
    const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean).slice(0, 12);
    const commaCounts = lines.map((line) => (line.match(/,/g) || []).length);
    const commaLines = commaCounts.filter((count) => count > 0).length;
    const positiveCommaCounts = commaCounts.filter((count) => count > 0).sort((a, b) => a - b);
    const dominantCommaCount = positiveCommaCounts[Math.floor(Math.max(0, positiveCommaCounts.length - 1) / 2)] || 0;
    const consistentCommaLines = commaCounts.filter((count) => count === dominantCommaCount && count > 0).length;
    const looksLikeCsv = lines.length >= 2 && commaLines >= Math.max(2, Math.ceil(lines.length * 0.6)) && consistentCommaLines >= Math.max(2, Math.ceil(lines.length * 0.5));
    return { mime: looksLikeCsv ? 'text/csv' : 'text/plain', ext: looksLikeCsv ? '.csv' : '.txt', label: looksLikeCsv ? 'CSV text' : 'plain text' };
  }
  return { mime: 'application/octet-stream', ext: '', label: 'unknown binary' };
}

function normalizeMime(value = '') {
  return String(value || '').split(';')[0].trim().toLowerCase();
}

function sanitizeFileName(value = 'upload.bin') {
  const base = path.basename(String(value || 'upload.bin'))
    .normalize('NFKC')
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .replace(/[^a-zA-Z0-9._ -]/g, '_')
    .replace(/\s+/g, '_')
    .slice(0, 120);
  return base || 'upload.bin';
}

function inspectPdf(buffer) {
  const latin = buffer.toString('latin1');
  const tail = buffer.subarray(Math.max(0, buffer.length - 4096)).toString('latin1');
  const pageHints = (latin.match(/\/Type\s*\/Page\b/g) || []).length;
  const activeMarkers = [];
  const markers = [
    ['/JavaScript', 'embedded JavaScript'],
    ['/JS', 'JavaScript action'],
    ['/Launch', 'launch action'],
    ['/EmbeddedFile', 'embedded file'],
    ['/OpenAction', 'automatic open action'],
    ['/AA', 'additional action'],
    ['/RichMedia', 'rich media'],
    ['/SubmitForm', 'form submission action']
  ];
  for (const [needle, label] of markers) if (latin.includes(needle)) activeMarkers.push(label);
  return {
    header_ok: buffer.subarray(0, 5).toString('ascii') === '%PDF-',
    eof_marker_present: tail.includes('%%EOF'),
    approximate_page_count: pageHints,
    possible_xfa: /\/XFA\b/.test(latin),
    encrypted_marker: /\/Encrypt\b/.test(latin),
    active_content_markers: Array.from(new Set(activeMarkers)),
    suspicious_page_count: pageHints > DEFAULT_MAX_PDF_PAGES_HINT
  };
}

function validateDocumentFile(file = {}, options = {}) {
  const buffer = Buffer.isBuffer(file.buffer) ? file.buffer : Buffer.alloc(0);
  const maxBytes = Number(options.maxBytes || process.env.DOCUMENT_MAX_UPLOAD_BYTES || DEFAULT_MAX_BYTES);
  const claimedMime = normalizeMime(file.mimetype || '');
  const originalName = sanitizeFileName(file.originalname || 'upload.bin');
  const extension = path.extname(originalName).toLowerCase();
  const detected = detectMagicType(buffer);
  const errors = [];
  const warnings = [];

  if (!buffer.length) errors.push('The uploaded file is empty.');
  if (buffer.length > maxBytes) errors.push(`The uploaded file exceeds the ${Math.round(maxBytes / 1024 / 1024)} MB limit.`);
  if (!ALLOWED_TYPES.has(detected.mime)) errors.push(`Unsupported or unsafe file type detected: ${detected.label}.`);

  const allowedExtensions = ALLOWED_TYPES.get(detected.mime) || [];
  if (extension && allowedExtensions.length && !allowedExtensions.includes(extension)) {
    errors.push(`The file extension ${extension} does not match the detected ${detected.label} content.`);
  }
  if (claimedMime && claimedMime !== 'application/octet-stream' && claimedMime !== detected.mime) {
    const jpegAlias = claimedMime === 'image/jpg' && detected.mime === 'image/jpeg';
    if (!jpegAlias) warnings.push(`Browser MIME type ${claimedMime} differs from detected type ${detected.mime || 'unknown'}.`);
  }

  let pdf = null;
  if (detected.mime === 'application/pdf') {
    pdf = inspectPdf(buffer);
    if (!pdf.header_ok) errors.push('PDF header is invalid.');
    if (!pdf.eof_marker_present) warnings.push('PDF end-of-file marker was not found; the file may be truncated or unusually encoded.');
    if (pdf.encrypted_marker) warnings.push('The PDF appears password-protected or encrypted and may require a replacement copy.');
    if (pdf.suspicious_page_count) errors.push('The PDF contains an unusually large number of pages and requires manual security review.');
    if (pdf.active_content_markers.length) errors.push(`Active or embedded PDF content is not accepted: ${pdf.active_content_markers.join(', ')}.`);
    if (pdf.possible_xfa) warnings.push('The PDF contains XFA data. Preserve the original and route it through supervised review because common PDF libraries may not preserve XFA fields.');
  }

  const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');
  return {
    ok: errors.length === 0,
    status: errors.length ? 'validation_failed' : 'validated',
    original_name: originalName,
    claimed_mime_type: claimedMime,
    detected_mime_type: detected.mime,
    detected_extension: detected.ext,
    detected_label: detected.label,
    size_bytes: buffer.length,
    sha256,
    errors,
    warnings,
    pdf,
    controls: [
      'Validation uses file signatures rather than trusting the filename or browser MIME type.',
      'Executable, archive, compound-document, active-PDF, empty, and oversized uploads fail closed.',
      'Validation does not replace malware scanning.'
    ]
  };
}

module.exports = {
  DEFAULT_MAX_BYTES,
  ALLOWED_TYPES,
  detectMagicType,
  sanitizeFileName,
  inspectPdf,
  validateDocumentFile
};
