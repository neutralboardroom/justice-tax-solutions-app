const crypto = require('crypto');
const { redactText } = require('./redactionEngine');

const DEFAULT_VENDOR_ORDER = (process.env.AI_VENDOR_ORDER || 'openai,gemini,anthropic,xai')
  .split(',')
  .map((item) => item.trim().toLowerCase())
  .filter(Boolean);



const GUIDED_QUESTION_HELP_SCHEMA = {
  name: 'guided_tax_question_help',
  schema: {
    type: 'object',
    additionalProperties: false,
    properties: {
      explanation: { type: 'string' },
      example: { type: 'string' },
      what_to_check: { type: 'array', items: { type: 'string' } },
      needs_human_help: { type: 'boolean' },
      caution: { type: 'string' }
    },
    required: ['explanation', 'example', 'what_to_check', 'needs_human_help', 'caution']
  }
};

const DOCUMENT_ANALYSIS_SCHEMA = {
  name: 'tax_document_analysis',
  schema: {
    type: 'object',
    additionalProperties: false,
    properties: {
      document_type: { type: 'string' },
      agency: { type: 'string' },
      notice_or_form_number: { type: 'string' },
      tax_year_or_period: { type: 'string' },
      visible_deadlines: { type: 'array', items: { type: 'string' } },
      amounts: { type: 'array', items: { type: 'string' } },
      issue_summary: { type: 'string' },
      why_it_may_matter: { type: 'string' },
      missing_information: { type: 'array', items: { type: 'string' } },
      documents_to_gather: { type: 'array', items: { type: 'string' } },
      options_to_review: { type: 'array', items: { type: 'string' } },
      risk_flags: { type: 'array', items: { type: 'string' } },
      recommended_professional_role: { type: 'string' },
      next_steps: { type: 'array', items: { type: 'string' } },
      confidence: { type: 'number', minimum: 0, maximum: 1 },
      caveats: { type: 'array', items: { type: 'string' } }
    },
    required: [
      'document_type', 'agency', 'notice_or_form_number', 'tax_year_or_period', 'visible_deadlines',
      'amounts', 'issue_summary', 'why_it_may_matter', 'missing_information', 'documents_to_gather',
      'options_to_review', 'risk_flags', 'recommended_professional_role', 'next_steps', 'confidence', 'caveats'
    ]
  }
};

function envTrue(name, env = process.env) {
  return String(env[name] || '').toLowerCase() === 'true';
}

function configuredVendors(env = process.env) {
  const vendors = [];
  if (env.OPENAI_API_KEY) vendors.push('openai');
  if (env.GEMINI_API_KEY) vendors.push('gemini');
  if (env.ANTHROPIC_API_KEY) vendors.push('anthropic');
  if (env.XAI_API_KEY) vendors.push('xai');
  return DEFAULT_VENDOR_ORDER.filter((vendor) => vendors.includes(vendor));
}

function providerPolicy(vendor, env = process.env) {
  const commonReady = envTrue('AI_DOCUMENT_ANALYSIS_READY', env);
  const base = {
    vendor,
    configured: configuredVendors(env).includes(vendor),
    document_analysis_globally_enabled: commonReady,
    approved_for_redacted_documents: envTrue(`AI_PROVIDER_${vendor.toUpperCase()}_DOCUMENTS_APPROVED`, env),
    paid_or_commercial_account_confirmed: envTrue(`AI_PROVIDER_${vendor.toUpperCase()}_COMMERCIAL_ACCOUNT_CONFIRMED`, env),
    data_terms_reviewed: envTrue(`AI_PROVIDER_${vendor.toUpperCase()}_DATA_TERMS_APPROVED`, env),
    original_files_allowed: false,
    permitted_payload: 'redacted_text_and_minimized_structured_context_only'
  };
  const blockers = [];
  if (!base.configured) blockers.push('API key is not configured.');
  if (!commonReady) blockers.push('AI_DOCUMENT_ANALYSIS_READY is not enabled.');
  if (!base.approved_for_redacted_documents) blockers.push(`AI_PROVIDER_${vendor.toUpperCase()}_DOCUMENTS_APPROVED is not enabled.`);
  if (!base.paid_or_commercial_account_confirmed) blockers.push(`AI_PROVIDER_${vendor.toUpperCase()}_COMMERCIAL_ACCOUNT_CONFIRMED is not enabled.`);
  if (!base.data_terms_reviewed) blockers.push(`AI_PROVIDER_${vendor.toUpperCase()}_DATA_TERMS_APPROVED is not enabled.`);
  if (vendor === 'gemini' && !envTrue('GEMINI_PAID_PROJECT_CONFIRMED', env)) blockers.push('GEMINI_PAID_PROJECT_CONFIRMED is required; unpaid Gemini services must not receive taxpayer data.');
  return { ...base, eligible: blockers.length === 0, blockers };
}

function eligibleDocumentVendors(env = process.env) {
  return DEFAULT_VENDOR_ORDER.map((vendor) => providerPolicy(vendor, env)).filter((policy) => policy.eligible).map((policy) => policy.vendor);
}

function systemPrompt() {
  return [
    'You are one preliminary analysis voice for Justice Tax Solutions.',
    'You receive redacted tax-document text and minimized case context only.',
    'Never infer, reconstruct, or request removed identifiers.',
    'Identify the apparent document, agency, dates, amounts, missing information, records to gather, risk flags, and possible next steps.',
    'Use cautious language. Do not guarantee a refund, settlement, penalty removal, payment plan, amendment, filing result, or government outcome.',
    'Do not make a final tax, legal, filing, eligibility, credentialing, or representation decision.',
    'Visible dates and dollar amounts must be described as requiring confirmation against the original document.',
    'Return only valid JSON matching the requested schema.'
  ].join('\n');
}

function buildUserPrompt(payload) {
  return JSON.stringify({
    task: 'Analyze this redacted tax document for staff/professional review. Return the required structured JSON.',
    payload
  });
}

function timeoutSignal(milliseconds = 45000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), milliseconds);
  return { signal: controller.signal, clear: () => clearTimeout(timer) };
}

function parseJsonContent(content = '') {
  const raw = String(content || '').trim();
  if (!raw) throw new Error('AI provider returned an empty response.');
  try { return JSON.parse(raw); } catch {}
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced) return JSON.parse(fenced[1]);
  const first = raw.indexOf('{');
  const last = raw.lastIndexOf('}');
  if (first >= 0 && last > first) return JSON.parse(raw.slice(first, last + 1));
  throw new Error('AI provider did not return valid JSON.');
}

function normalizeStringArray(value) {
  return Array.from(new Set((Array.isArray(value) ? value : []).map((item) => String(item || '').trim()).filter(Boolean))).slice(0, 20);
}

function normalizeAnalysis(value = {}) {
  return {
    document_type: String(value.document_type || '').slice(0, 160),
    agency: String(value.agency || '').slice(0, 160),
    notice_or_form_number: String(value.notice_or_form_number || '').slice(0, 120),
    tax_year_or_period: String(value.tax_year_or_period || '').slice(0, 120),
    visible_deadlines: normalizeStringArray(value.visible_deadlines),
    amounts: normalizeStringArray(value.amounts),
    issue_summary: String(value.issue_summary || '').slice(0, 1500),
    why_it_may_matter: String(value.why_it_may_matter || '').slice(0, 1200),
    missing_information: normalizeStringArray(value.missing_information),
    documents_to_gather: normalizeStringArray(value.documents_to_gather),
    options_to_review: normalizeStringArray(value.options_to_review),
    risk_flags: normalizeStringArray(value.risk_flags),
    recommended_professional_role: String(value.recommended_professional_role || '').slice(0, 160),
    next_steps: normalizeStringArray(value.next_steps),
    confidence: Math.max(0, Math.min(1, Number(value.confidence || 0))),
    caveats: normalizeStringArray(value.caveats)
  };
}

async function callOpenAI(payload, env = process.env) {
  const request = timeoutSignal(Number(env.AI_PROVIDER_TIMEOUT_MS || 45000));
  try {
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${env.OPENAI_API_KEY}` },
      body: JSON.stringify({
        model: env.OPENAI_MODEL || 'gpt-5-mini',
        temperature: 0.1,
        response_format: { type: 'json_schema', json_schema: { name: DOCUMENT_ANALYSIS_SCHEMA.name, strict: true, schema: DOCUMENT_ANALYSIS_SCHEMA.schema } },
        messages: [{ role: 'system', content: systemPrompt() }, { role: 'user', content: buildUserPrompt(payload) }]
      }),
      signal: request.signal
    });
    if (!response.ok) throw new Error(`OpenAI error ${response.status}: ${(await response.text()).slice(0, 300)}`);
    const json = await response.json();
    return normalizeAnalysis(parseJsonContent(json.choices?.[0]?.message?.content || ''));
  } finally { request.clear(); }
}

async function callGemini(payload, env = process.env) {
  const model = env.GEMINI_MODEL || 'gemini-2.5-flash';
  const request = timeoutSignal(Number(env.AI_PROVIDER_TIMEOUT_MS || 45000));
  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(env.GEMINI_API_KEY)}`;
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt() }] },
        contents: [{ role: 'user', parts: [{ text: buildUserPrompt(payload) }] }],
        generationConfig: { temperature: 0.1, responseMimeType: 'application/json', responseSchema: DOCUMENT_ANALYSIS_SCHEMA.schema }
      }),
      signal: request.signal
    });
    if (!response.ok) throw new Error(`Gemini error ${response.status}: ${(await response.text()).slice(0, 300)}`);
    const json = await response.json();
    return normalizeAnalysis(parseJsonContent(json.candidates?.[0]?.content?.parts?.map((part) => part.text || '').join('') || ''));
  } finally { request.clear(); }
}

async function callAnthropic(payload, env = process.env) {
  const request = timeoutSignal(Number(env.AI_PROVIDER_TIMEOUT_MS || 45000));
  try {
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({
        model: env.ANTHROPIC_MODEL || 'claude-sonnet-4-5',
        max_tokens: 1800,
        temperature: 0.1,
        system: systemPrompt(),
        messages: [{ role: 'user', content: `${buildUserPrompt(payload)}\n\nJSON schema:\n${JSON.stringify(DOCUMENT_ANALYSIS_SCHEMA.schema)}` }]
      }),
      signal: request.signal
    });
    if (!response.ok) throw new Error(`Anthropic error ${response.status}: ${(await response.text()).slice(0, 300)}`);
    const json = await response.json();
    return normalizeAnalysis(parseJsonContent(json.content?.map((part) => part.text || '').join('') || ''));
  } finally { request.clear(); }
}

async function callXai(payload, env = process.env) {
  const request = timeoutSignal(Number(env.AI_PROVIDER_TIMEOUT_MS || 45000));
  try {
    const response = await fetch('https://api.x.ai/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${env.XAI_API_KEY}` },
      body: JSON.stringify({
        model: env.XAI_MODEL || 'grok-4-fast-reasoning',
        temperature: 0.1,
        response_format: { type: 'json_object' },
        messages: [{ role: 'system', content: systemPrompt() }, { role: 'user', content: `${buildUserPrompt(payload)}\n\nJSON schema:\n${JSON.stringify(DOCUMENT_ANALYSIS_SCHEMA.schema)}` }]
      }),
      signal: request.signal
    });
    if (!response.ok) throw new Error(`xAI error ${response.status}: ${(await response.text()).slice(0, 300)}`);
    const json = await response.json();
    return normalizeAnalysis(parseJsonContent(json.choices?.[0]?.message?.content || ''));
  } finally { request.clear(); }
}

async function callVendor(vendor, payload, env = process.env) {
  if (vendor === 'openai') return callOpenAI(payload, env);
  if (vendor === 'gemini') return callGemini(payload, env);
  if (vendor === 'anthropic') return callAnthropic(payload, env);
  if (vendor === 'xai') return callXai(payload, env);
  throw new Error(`Unsupported AI provider: ${vendor}`);
}


function guidedQuestionProviderPolicy(vendor, env = process.env) {
  const configured = configuredVendors(env).includes(vendor);
  const blockers = [];
  if (!configured) blockers.push('API key is not configured.');
  if (!envTrue('AI_GUIDED_ASSISTANCE_READY', env)) blockers.push('AI_GUIDED_ASSISTANCE_READY is not enabled.');
  if (!envTrue(`AI_PROVIDER_${vendor.toUpperCase()}_COMMERCIAL_ACCOUNT_CONFIRMED`, env)) blockers.push(`AI_PROVIDER_${vendor.toUpperCase()}_COMMERCIAL_ACCOUNT_CONFIRMED is not enabled.`);
  if (!envTrue(`AI_PROVIDER_${vendor.toUpperCase()}_DATA_TERMS_APPROVED`, env)) blockers.push(`AI_PROVIDER_${vendor.toUpperCase()}_DATA_TERMS_APPROVED is not enabled.`);
  if (!envTrue(`AI_PROVIDER_${vendor.toUpperCase()}_GUIDED_ASSISTANCE_APPROVED`, env)) blockers.push(`AI_PROVIDER_${vendor.toUpperCase()}_GUIDED_ASSISTANCE_APPROVED is not enabled.`);
  if (vendor === 'gemini' && !envTrue('GEMINI_PAID_PROJECT_CONFIRMED', env)) blockers.push('GEMINI_PAID_PROJECT_CONFIRMED is required.');
  return {
    vendor,
    configured,
    eligible: blockers.length === 0,
    blockers,
    permitted_payload: 'one public tax question, answer choices, and a redacted customer clarification only',
    full_case_context_allowed: false,
    original_documents_allowed: false
  };
}

function guidedQuestionSystemPrompt(language = 'English') {
  const spanish = /^es|español|spanish/i.test(String(language || ''));
  return [
    'You are an optional plain-language question helper for Justice Tax Solutions.',
    'You receive one public tax interview question, its answer choices, and possibly a short redacted customer clarification.',
    'Do not decide the tax result, filing status, credit eligibility, form release, or final answer.',
    'Do not ask for Social Security numbers, ITINs, EINs, bank information, account numbers, identity documents, or complete tax documents.',
    'Explain why the question matters, give a simple example, identify what the customer can check, and say when a person should help.',
    'Use cautious language and return only JSON matching the requested schema.',
    spanish ? 'Write the response in natural Spanish.' : 'Write the response in plain English.'
  ].join('\n');
}

function normalizeGuidedQuestionHelp(value = {}) {
  return {
    explanation: String(value.explanation || '').slice(0, 1200),
    example: String(value.example || '').slice(0, 800),
    what_to_check: normalizeStringArray(value.what_to_check).slice(0, 8),
    needs_human_help: Boolean(value.needs_human_help),
    caution: String(value.caution || '').slice(0, 600)
  };
}

async function callOpenAIGuidedQuestion(payload, env = process.env) {
  const request = timeoutSignal(Number(env.AI_GUIDED_TIMEOUT_MS || 20000));
  try {
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${env.OPENAI_API_KEY}` },
      body: JSON.stringify({
        model: env.OPENAI_GUIDED_MODEL || env.OPENAI_MODEL || 'gpt-5-mini',
        temperature: 0.1,
        response_format: { type: 'json_schema', json_schema: { name: GUIDED_QUESTION_HELP_SCHEMA.name, strict: true, schema: GUIDED_QUESTION_HELP_SCHEMA.schema } },
        messages: [{ role: 'system', content: guidedQuestionSystemPrompt(payload.language) }, { role: 'user', content: JSON.stringify(payload) }]
      }),
      signal: request.signal
    });
    if (!response.ok) throw new Error(`OpenAI error ${response.status}: ${(await response.text()).slice(0, 240)}`);
    const json = await response.json();
    return normalizeGuidedQuestionHelp(parseJsonContent(json.choices?.[0]?.message?.content || ''));
  } finally { request.clear(); }
}

async function callGeminiGuidedQuestion(payload, env = process.env) {
  const model = env.GEMINI_GUIDED_MODEL || env.GEMINI_MODEL || 'gemini-2.5-flash';
  const request = timeoutSignal(Number(env.AI_GUIDED_TIMEOUT_MS || 20000));
  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(env.GEMINI_API_KEY)}`;
    const response = await fetch(url, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: guidedQuestionSystemPrompt(payload.language) }] },
        contents: [{ role: 'user', parts: [{ text: JSON.stringify(payload) }] }],
        generationConfig: { temperature: 0.1, responseMimeType: 'application/json', responseSchema: GUIDED_QUESTION_HELP_SCHEMA.schema }
      }), signal: request.signal
    });
    if (!response.ok) throw new Error(`Gemini error ${response.status}: ${(await response.text()).slice(0, 240)}`);
    const json = await response.json();
    return normalizeGuidedQuestionHelp(parseJsonContent(json.candidates?.[0]?.content?.parts?.map((part) => part.text || '').join('') || ''));
  } finally { request.clear(); }
}

async function callAnthropicGuidedQuestion(payload, env = process.env) {
  const request = timeoutSignal(Number(env.AI_GUIDED_TIMEOUT_MS || 20000));
  try {
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({
        model: env.ANTHROPIC_GUIDED_MODEL || env.ANTHROPIC_MODEL || 'claude-sonnet-4-5', max_tokens: 900, temperature: 0.1,
        system: guidedQuestionSystemPrompt(payload.language),
        messages: [{ role: 'user', content: `${JSON.stringify(payload)}\n\nJSON schema:\n${JSON.stringify(GUIDED_QUESTION_HELP_SCHEMA.schema)}` }]
      }), signal: request.signal
    });
    if (!response.ok) throw new Error(`Anthropic error ${response.status}: ${(await response.text()).slice(0, 240)}`);
    const json = await response.json();
    return normalizeGuidedQuestionHelp(parseJsonContent(json.content?.map((part) => part.text || '').join('') || ''));
  } finally { request.clear(); }
}

async function callXaiGuidedQuestion(payload, env = process.env) {
  const request = timeoutSignal(Number(env.AI_GUIDED_TIMEOUT_MS || 20000));
  try {
    const response = await fetch('https://api.x.ai/v1/chat/completions', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${env.XAI_API_KEY}` },
      body: JSON.stringify({
        model: env.XAI_GUIDED_MODEL || env.XAI_MODEL || 'grok-4-fast-reasoning', temperature: 0.1,
        response_format: { type: 'json_object' },
        messages: [{ role: 'system', content: guidedQuestionSystemPrompt(payload.language) }, { role: 'user', content: `${JSON.stringify(payload)}\n\nJSON schema:\n${JSON.stringify(GUIDED_QUESTION_HELP_SCHEMA.schema)}` }]
      }), signal: request.signal
    });
    if (!response.ok) throw new Error(`xAI error ${response.status}: ${(await response.text()).slice(0, 240)}`);
    const json = await response.json();
    return normalizeGuidedQuestionHelp(parseJsonContent(json.choices?.[0]?.message?.content || ''));
  } finally { request.clear(); }
}

async function callGuidedQuestionVendor(vendor, payload, env = process.env) {
  if (vendor === 'openai') return callOpenAIGuidedQuestion(payload, env);
  if (vendor === 'gemini') return callGeminiGuidedQuestion(payload, env);
  if (vendor === 'anthropic') return callAnthropicGuidedQuestion(payload, env);
  if (vendor === 'xai') return callXaiGuidedQuestion(payload, env);
  throw new Error(`Unsupported AI provider: ${vendor}`);
}

async function runGuidedQuestionHelp({ question = {}, user_question = '', language = 'English' } = {}, { env = process.env } = {}) {
  const redaction = redactText(String(user_question || ''), {});
  if (!redaction.ok_for_ai) return { mode: 'blocked_redaction_review_needed', ai_used: false, blockers: ['The clarification may contain sensitive information. Use the built-in explanation or ask a person instead.'] };
  const eligible = DEFAULT_VENDOR_ORDER.filter((vendor) => guidedQuestionProviderPolicy(vendor, env).eligible);
  if (!eligible.length) return { mode: 'not_configured', ai_used: false, blockers: DEFAULT_VENDOR_ORDER.flatMap((vendor) => guidedQuestionProviderPolicy(vendor, env).blockers.map((b) => `${vendor}: ${b}`)) };
  const payload = {
    language,
    question: String(question.text || '').slice(0, 600),
    hint: String(question.hint || '').slice(0, 600),
    why: String(question.why || '').slice(0, 600),
    answer_choices: (question.options || []).map((item) => String(item.label || '')).filter(Boolean).slice(0, 20),
    customer_clarification_redacted: redaction.redacted_text.slice(0, 1200)
  };
  const vendor = eligible[0];
  try {
    const help = await callGuidedQuestionVendor(vendor, payload, env);
    return { mode: 'live_optional_question_help', ai_used: true, vendor, help };
  } catch (error) {
    return { mode: 'provider_failed', ai_used: false, vendor, error: String(error.message || error).slice(0, 300) };
  }
}

function canonical(value = '') {
  return String(value || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function consensusValue(results, field) {
  const counts = new Map();
  for (const row of results) {
    const value = String(row.analysis[field] || '').trim();
    if (!value) continue;
    const key = canonical(value);
    const current = counts.get(key) || { value, count: 0, vendors: [] };
    current.count += 1;
    current.vendors.push(row.vendor);
    counts.set(key, current);
  }
  return Array.from(counts.values()).sort((a, b) => b.count - a.count || a.value.localeCompare(b.value))[0] || { value: '', count: 0, vendors: [] };
}

function unionField(results, field) {
  const map = new Map();
  for (const row of results) {
    for (const item of normalizeStringArray(row.analysis[field])) {
      const key = canonical(item);
      const current = map.get(key) || { value: item, vendors: [] };
      current.vendors.push(row.vendor);
      map.set(key, current);
    }
  }
  return Array.from(map.values()).sort((a, b) => b.vendors.length - a.vendors.length || a.value.localeCompare(b.value));
}

function buildConsensus(results = []) {
  const successful = results.filter((row) => row.ok && row.analysis);
  const fields = ['document_type', 'agency', 'notice_or_form_number', 'tax_year_or_period', 'recommended_professional_role'];
  const consensus = Object.fromEntries(fields.map((field) => [field, consensusValue(successful, field)]));
  const listFields = ['visible_deadlines', 'amounts', 'missing_information', 'documents_to_gather', 'options_to_review', 'risk_flags', 'next_steps', 'caveats'];
  for (const field of listFields) consensus[field] = unionField(successful, field);
  const disagreements = fields.filter((field) => {
    const unique = new Set(successful.map((row) => canonical(row.analysis[field])).filter(Boolean));
    return unique.size > 1;
  }).map((field) => ({ field, values: successful.map((row) => ({ vendor: row.vendor, value: row.analysis[field] })).filter((row) => row.value) }));
  const confidence = successful.length ? successful.reduce((sum, row) => sum + Number(row.analysis.confidence || 0), 0) / successful.length : 0;
  return {
    provider_count: successful.length,
    consensus,
    disagreements,
    disagreement_count: disagreements.length,
    average_provider_confidence: Number(confidence.toFixed(3)),
    human_review_required: true,
    customer_release_allowed: false,
    filing_or_submission_status: 'not_submitted'
  };
}

async function runMultiProviderDocumentAnalysis(payload, { env = process.env, vendors = null } = {}) {
  const selected = Array.isArray(vendors) ? vendors : eligibleDocumentVendors(env);
  const startedAt = Date.now();
  if (!selected.length) {
    return {
      mode: 'blocked_no_approved_provider',
      providers_requested: [],
      results: [],
      consensus: buildConsensus([]),
      blockers: DEFAULT_VENDOR_ORDER.flatMap((vendor) => providerPolicy(vendor, env).blockers.map((blocker) => `${vendor}: ${blocker}`)),
      elapsed_ms: Date.now() - startedAt
    };
  }
  const settled = await Promise.allSettled(selected.map(async (vendor) => {
    const providerStart = Date.now();
    const analysis = await callVendor(vendor, payload, env);
    return { vendor, ok: true, model: String(env[`${vendor.toUpperCase()}_MODEL`] || ''), analysis, elapsed_ms: Date.now() - providerStart };
  }));
  const results = settled.map((row, index) => row.status === 'fulfilled' ? row.value : {
    vendor: selected[index],
    ok: false,
    error: row.reason && row.reason.name === 'AbortError' ? 'Provider request timed out.' : String(row.reason && row.reason.message || row.reason || 'Provider error'),
    elapsed_ms: 0
  });
  return {
    mode: results.some((row) => row.ok) ? 'multi_provider_redacted_analysis' : 'all_providers_failed',
    providers_requested: selected,
    results,
    consensus: buildConsensus(results),
    analysis_idempotency_hash: crypto.createHash('sha256').update(JSON.stringify(payload)).digest('hex'),
    elapsed_ms: Date.now() - startedAt
  };
}

function buildRuleBasedSummary(taxCase = {}) {
  return {
    vendor: 'rule-based',
    mode: 'safe_fallback',
    content: [
      `Risk level: ${String(taxCase.risk_level || 'unknown').toUpperCase()}`,
      `Agency: ${taxCase.agency || 'Needs review'}`,
      `Flags: ${(taxCase.flags || []).map((flag) => flag.label).join(', ') || 'Needs review after documents are verified.'}`,
      `Missing items: ${(taxCase.missing_items || []).join(' ') || 'Confirm documents and facts.'}`,
      `Recommended next step: ${(taxCase.recommended_next_steps || []).join(' ') || 'Request staff or professional review.'}`
    ].join('\n')
  };
}

async function runAiSummary(taxCase, { env = process.env } = {}) {
  if (taxCase && (taxCase.human_only_requested === true || taxCase.assistance_mode === 'human_only' || taxCase.ai_case_analysis_allowed === false)) return { ...buildRuleBasedSummary(taxCase), errors: [], mode: 'human_only_no_ai' };
  if (!envTrue('AI_STRUCTURED_CASE_ANALYSIS_READY', env)) return { ...buildRuleBasedSummary(taxCase), errors: [], mode: 'safe_fallback_not_approved' };
  const context = {
    name: taxCase.name || '',
    email: taxCase.email || '',
    phone: taxCase.phone || '',
    address: taxCase.address || '',
    spouse_name: taxCase.spouse_name || '',
    dependents: taxCase.dependents || []
  };
  const minimized = {
    pathway: taxCase.pathway || '',
    language: taxCase.language || 'English',
    primary_concern: taxCase.primary_concern || '',
    description: taxCase.description || '',
    notice_text: taxCase.notice_text || '',
    tax_years: taxCase.tax_years || '',
    income_types: taxCase.income_types || '',
    state_city_issues: taxCase.state_city_issues || '',
    agency: taxCase.agency || '',
    risk_level: taxCase.risk_level || '',
    flags: taxCase.flags || [],
    missing_items: taxCase.missing_items || [],
    recommended_next_steps: taxCase.recommended_next_steps || []
  };
  const redaction = redactText(JSON.stringify(minimized), context);
  if (!redaction.ok_for_ai) return { ...buildRuleBasedSummary(taxCase), errors: [{ vendor: 'redaction', message: 'Structured intake redaction requires human review.' }], mode: 'safe_fallback_redaction_blocked' };
  const vendors = eligibleDocumentVendors(env);
  const errors = [];
  for (const vendor of vendors) {
    try {
      const payload = { document_type: 'structured_case_intake', redacted_text: redaction.redacted_text, case_context: { pathway: minimized.pathway, language: minimized.language, risk_level: minimized.risk_level } };
      const analysis = await callVendor(vendor, payload, env);
      return { vendor, content: JSON.stringify(analysis), structured: analysis, mode: 'live_ai_redacted' };
    } catch (error) { errors.push({ vendor, message: error.message }); }
  }
  return { ...buildRuleBasedSummary(taxCase), errors };
}

function aiDocumentReadiness(env = process.env) {
  const policies = DEFAULT_VENDOR_ORDER.map((vendor) => providerPolicy(vendor, env));
  return {
    configured_vendors: configuredVendors(env),
    eligible_document_vendors: policies.filter((row) => row.eligible).map((row) => row.vendor),
    policies,
    original_document_transmission_allowed: false,
    permitted_payload: 'redacted text and minimized structured case context only',
    multi_provider_mode: 'parallel with deterministic consensus and disagreement reporting',
    human_review_required: true,
    customer_summary_auto_release: false
  };
}

module.exports = {
  DOCUMENT_ANALYSIS_SCHEMA,
  GUIDED_QUESTION_HELP_SCHEMA,
  configuredVendors,
  providerPolicy,
  eligibleDocumentVendors,
  aiDocumentReadiness,
  runMultiProviderDocumentAnalysis,
  runAiSummary,
  guidedQuestionProviderPolicy,
  runGuidedQuestionHelp,
  buildConsensus,
  normalizeAnalysis
};
