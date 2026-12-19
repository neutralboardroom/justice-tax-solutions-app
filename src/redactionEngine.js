const crypto = require('crypto');

const PATTERNS = [
  { category: 'bank_routing', label: 'Bank routing number', regex: /\b(?:routing|ABA|RTN)\s*(?:number|no\.?|#)\s*[:=-]?\s*(\d{9})\b/gi, highRisk: true, capture: 1 },
  { category: 'bank_account', label: 'Bank account number', regex: /\b(?:account|acct)\s*(?:number|no\.?|#)\s*[:=-]?\s*([A-Z0-9-]{6,24})\b/gi, highRisk: true, capture: 1 },
  { category: 'ssn', label: 'Social Security number', regex: /\b(?:\d{3}[- ]?\d{2}[- ]?\d{4}|XXX[- ]?XX[- ]?\d{4})\b/gi, highRisk: true },
  { category: 'itin', label: 'Individual Taxpayer Identification Number', regex: /\b9\d{2}[- ]?(?:7\d|8[0-8]|9[0-2]|9[4-9])[- ]?\d{4}\b/gi, highRisk: true },
  { category: 'ein', label: 'Employer Identification Number', regex: /\b\d{2}-\d{7}\b/g, highRisk: true },
  { category: 'email', label: 'Email address', regex: /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, highRisk: false },
  { category: 'phone', label: 'Phone number', regex: /(?<!\d)(?:\+?1[-.\s]?)?(?:\(\d{3}\)|\d{3})[-.\s]\d{3}[-.\s]\d{4}(?!\d)/g, highRisk: false },
  { category: 'credit_card', label: 'Payment card number', regex: /\b(?:\d[ -]*?){13,19}\b/g, highRisk: true, validate: luhnCandidate },
  { category: 'ip_pin', label: 'IRS Identity Protection PIN', regex: /\b(?:IP\s*PIN|identity protection pin)\s*[:=-]?\s*(\d{6})\b/gi, highRisk: true, capture: 1 },
  { category: 'identity_code', label: 'Identity verification code', regex: /\b(?:verification|activation|access|security)\s*(?:code|number|pin)\s*[:=-]?\s*([A-Z0-9-]{5,20})\b/gi, highRisk: true, capture: 1 },
  { category: 'passport', label: 'Passport number', regex: /\bpassport\s*(?:number|no\.?|#)?\s*[:=-]?\s*([A-Z0-9]{6,12})\b/gi, highRisk: true, capture: 1 },
  { category: 'driver_license', label: 'Driver license number', regex: /\b(?:driver'?s? license|DL)\s*(?:number|no\.?|#)?\s*[:=-]?\s*([A-Z0-9-]{5,20})\b/gi, highRisk: true, capture: 1 },
  { category: 'date_of_birth', label: 'Date of birth', regex: /\b(?:DOB|date of birth|born)\s*[:=-]?\s*((?:0?[1-9]|1[0-2])[\/-](?:0?[1-9]|[12]\d|3[01])[\/-](?:19|20)\d{2})\b/gi, highRisk: true, capture: 1 },
  { category: 'a_number', label: 'Government identification number', regex: /\b(?:taxpayer|tax account|account|reference)\s*(?:ID|identification|number|no\.?|#)\s*[:=-]?\s*([A-Z0-9-]{6,24})\b/gi, highRisk: true, capture: 1 }
];

function luhnCandidate(value = '') {
  const digits = String(value).replace(/\D/g, '');
  if (digits.length < 13 || digits.length > 19 || /^(\d)\1+$/.test(digits)) return false;
  let sum = 0;
  let double = false;
  for (let index = digits.length - 1; index >= 0; index -= 1) {
    let n = Number(digits[index]);
    if (double) { n *= 2; if (n > 9) n -= 9; }
    sum += n;
    double = !double;
  }
  return sum % 10 === 0;
}

function escapeRegex(value = '') {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function normalizeContextValues(context = {}) {
  const values = [];
  const push = (category, label, value, highRisk = false) => {
    const clean = String(value || '').trim();
    if (clean.length >= 3) values.push({ category, label, value: clean, highRisk });
  };
  push('taxpayer_name', 'Taxpayer name', context.name || context.taxpayer_name, false);
  push('spouse_name', 'Spouse name', context.spouse_name, false);
  push('email', 'Email address', context.email, false);
  push('phone', 'Phone number', context.phone, false);
  push('address', 'Street address', context.address || context.street_address, false);
  push('city_state_zip', 'City, state, and ZIP', context.city_state_zip, false);
  for (const dependent of Array.isArray(context.dependents) ? context.dependents : []) push('dependent_name', 'Dependent name', dependent && (dependent.name || dependent.full_name), true);
  return values;
}

function valueHash(value = '') {
  return crypto.createHash('sha256').update(String(value)).digest('hex').slice(0, 20);
}

function createToken(category, counters) {
  counters[category] = Number(counters[category] || 0) + 1;
  return `[${String(category || 'sensitive').toUpperCase()}_${counters[category]}]`;
}

function redactText(input = '', context = {}) {
  let redacted = String(input || '');
  const counters = {};
  const tokenMap = {};
  const findings = [];

  const replaceValue = (value, category, label, highRisk, wholeMatch = null) => {
    if (!value) return wholeMatch == null ? '' : wholeMatch;
    const existing = Object.entries(tokenMap).find(([, original]) => original === value);
    const token = existing ? existing[0] : createToken(category, counters);
    tokenMap[token] = value;
    findings.push({ token, category, label, high_risk: Boolean(highRisk), value_hash: valueHash(value), character_length: String(value).length });
    if (wholeMatch == null || wholeMatch === value) return token;
    return String(wholeMatch).replace(value, token);
  };

  for (const pattern of PATTERNS) {
    pattern.regex.lastIndex = 0;
    redacted = redacted.replace(pattern.regex, (...args) => {
      const whole = args[0];
      const candidate = pattern.capture ? args[pattern.capture] : whole;
      if (pattern.validate && !pattern.validate(candidate)) return whole;
      return replaceValue(candidate, pattern.category, pattern.label, pattern.highRisk, whole);
    });
  }

  for (const item of normalizeContextValues(context)) {
    const regex = new RegExp(escapeRegex(item.value), 'gi');
    redacted = redacted.replace(regex, (whole) => replaceValue(whole, item.category, item.label, item.highRisk, whole));
  }

  const residual = detectResidualHighRisk(redacted);
  const uniqueFindings = [];
  const seen = new Set();
  for (const finding of findings) {
    const key = `${finding.token}:${finding.category}`;
    if (!seen.has(key)) { seen.add(key); uniqueFindings.push(finding); }
  }
  return {
    ok_for_ai: residual.length === 0,
    redacted_text: redacted,
    token_map: tokenMap,
    findings: uniqueFindings,
    finding_count: uniqueFindings.length,
    high_risk_finding_count: uniqueFindings.filter((item) => item.high_risk).length,
    categories: Array.from(new Set(uniqueFindings.map((item) => item.category))),
    residual_high_risk: residual,
    requires_manual_redaction_review: residual.length > 0,
    controls: [
      'Original identifiers remain inside an encrypted token vault controlled by Justice Tax Solutions.',
      'AI providers receive redacted text, not the token vault or original document.',
      'Residual high-risk patterns fail closed and require manual review.'
    ]
  };
}

function detectResidualHighRisk(text = '') {
  const findings = [];
  const scanText = String(text || '').replace(/\[[A-Z0-9_]+\]/g, '');
  for (const pattern of PATTERNS.filter((item) => item.highRisk)) {
    pattern.regex.lastIndex = 0;
    let match;
    while ((match = pattern.regex.exec(scanText)) && findings.length < 25) {
      const candidate = pattern.capture ? match[pattern.capture] : match[0];
      if (pattern.validate && !pattern.validate(candidate)) continue;
      findings.push({ category: pattern.category, label: pattern.label, location: match.index, length: match[0].length });
      if (match[0].length === 0) pattern.regex.lastIndex += 1;
    }
  }
  return findings;
}

function buildProviderSafePayload({ redaction, classification = {}, extraction = {}, taxCase = {}, document = {} } = {}) {
  if (!redaction || !redaction.ok_for_ai) throw new Error('Redaction did not pass the residual-sensitive-data check.');
  return {
    document: {
      id: document.id || '',
      detected_type: classification.key || 'unknown_tax_document',
      detected_label: classification.label || 'Unknown tax document',
      workflow: classification.workflow || '',
      mime_type: document.mime_type || '',
      page_count: Number(extraction.page_count || 0),
      extraction_confidence: Number(extraction.confidence_score || 0)
    },
    case_context: {
      pathway: taxCase.pathway || '',
      tax_years: taxCase.tax_years || '',
      agency: taxCase.agency || '',
      risk_level: taxCase.risk_level || '',
      language: taxCase.language || 'English'
    },
    redacted_text: redaction.redacted_text.slice(0, Number(process.env.AI_DOCUMENT_MAX_CHARS || 24000)),
    redaction_summary: {
      finding_count: redaction.finding_count,
      categories_removed: redaction.categories,
      residual_high_risk_count: redaction.residual_high_risk.length
    },
    instruction: 'Analyze only the redacted text. Do not infer or reconstruct removed identifiers. Do not make a final tax, legal, filing, eligibility, or representation decision.'
  };
}

module.exports = {
  PATTERNS,
  redactText,
  detectResidualHighRisk,
  buildProviderSafePayload,
  luhnCandidate
};
