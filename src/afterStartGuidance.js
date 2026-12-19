function bool(value) {
  return value === true || value === 'true' || value === 'on' || value === '1';
}

function clean(value, max = 600) {
  return String(value || '')
    .replace(/\s+/g, ' ')
    .replace(/\b\d{3}-?\d{2}-?\d{4}\b/g, '[SSN removed]')
    .replace(/\b\d{9}\b/g, '[9-digit ID removed]')
    .replace(/\b\d{8,17}\b/g, '[long number removed]')
    .trim()
    .slice(0, max);
}

function match(text, pattern) {
  return pattern.test(String(text || '').toLowerCase());
}

function recentCases(store, max = 10) {
  try {
    if (!store || typeof store.list !== 'function') return [];
    return store.list('cases').slice(0, max).map((c) => ({
      id: c.id,
      created_at: c.created_at,
      status: c.status,
      pathway: c.pathway,
      agency: c.agency,
      risk_level: c.risk_level,
      review_gate: c.review_gate,
      payment_status: c.payment_status || 'not_requested',
      release_status: c.release_status || 'not_released',
      document_count: Array.isArray(c.documents) ? c.documents.length : 0,
      next_staff_action: c.risk_level === 'high' || c.review_gate === 'professional_required'
        ? 'Review immediately and route to EA/CPA/tax attorney as appropriate.'
        : 'Confirm no sensitive document was submitted; send safe next-step checklist.'
    }));
  } catch {
    return [];
  }
}

function buildAfterYouStartGuide() {
  return {
    version: '0.1.88',
    title: 'What happens after you start',
    purpose: 'See what to expect, what information may be helpful, and when a qualified tax professional may need to review the situation.',
    user_expectations: [
      'You can begin by describing the problem in plain English without uploading a file.',
      'Share sensitive tax documents only through a page that clearly confirms secure document handling is available.',
      'We may ask follow-up questions, identify missing information, and recommend an appropriate next step.',
      'A qualified professional may be needed before you file, sign, respond to a tax agency, or rely on a tax position.'
    ],
    after_submit_timeline: [
      { when: 'Right away', user_sees: 'You receive a plain-language starting summary, possible concerns, missing information, and suggested next steps.' },
      { when: 'After we review what you shared', user_sees: 'We may ask for additional facts, explain whether a document is needed, or recommend the appropriate level of professional help.' },
      { when: 'Before any paid service begins', user_sees: 'You see the scope and price before deciding whether to continue with paid help. Government payments, taxes, penalties, interest, and filing fees are separate.' },
      { when: 'Before filing, signing, or responding', user_sees: 'You review the information and complete any required professional review before taking final action.' }
    ],
    user_should_prepare: [
      'The tax agency involved.',
      'The notice or problem type, if known.',
      'The tax year or period involved.',
      'The approximate amount or range, without bank details.',
      'The date or deadline shown on the letter, if known.',
      'What you already tried and what concerns you most.',
      'Any questions you want answered.'
    ],
    immediate_professional_review_signals: [
      'Levy, garnishment, lien, seizure, revenue officer, summons, Tax Court, court, criminal, fraud, or very short deadline language.',
      'Business payroll, sales tax, withholding, trust-fund, corporation, or partnership issues.',
      'Large balances, repeated notices, defaulted payment plans, audits, identity theft, or many missing return years.',
      'A request to sign, file, submit, authorize a payment, or represent you before a tax agency.'
    ],
    safe_links: [
      { label: 'Start free with no file', href: '/#start' },
      { label: 'Build a safe tax summary', href: '/safe-tax-summary-builder.html' },
      { label: 'Document safety', href: '/document-safety-center.html' },
      { label: 'Check urgency', href: '/tax-urgency-triage.html' },
      { label: 'Review levels and pricing', href: '/pricing.html' }
    ],
    reminder: 'Justice Tax Solutions is independent and is not the IRS, a state or local tax agency, or a law firm. No refund, debt reduction, payment plan, penalty relief, settlement, audit result, or government outcome is guaranteed.'
  };
}

function buildPostSubmitExpectationCheck(body = {}) {
  const combined = [body.issue, body.agency, body.notice, body.deadline, body.amount, body.whatNext].map((v) => clean(v, 300)).join(' ').toLowerCase();
  const wantsFinalAction = match(combined, /e-?file|file for me|submit|send to irs|send to nys|send to nyc|sign|signature|direct debit|bank draft|final form|power of attorney|represent/);
  const urgentRaw = match(combined, /levy|garnish|garnishment|lien|seizure|summons|tax court|court|criminal|fraud|revenue officer|today|tomorrow|24 hours|48 hours|same day/);
  const urgencyNegated = match(combined, /no levy|not a levy|without levy|no garnishment|not garnished|no lien|not a lien|not urgent|deadline next month|due next month/);
  const urgent = urgentRaw && !urgencyNegated;
  const business = match(combined, /payroll|sales tax|trust fund|withholding|941|940|nys-45|corporation|partnership/);
  const sensitive = match(combined, /ssn|social security|itin|ein|bank account|routing|full return|transcript|w-2|1099|paystub|driver license|passport|unredacted/) || bool(body.plannedSensitiveUpload);
  const paidExpectation = match(combined, /paid|payment|pay for|checkout|stripe|charge|refund|attorney|lawyer|cpa|\bea\b|enrolled agent|ptin/);

  const lane = wantsFinalAction ? 'blocked_final_action'
    : urgent ? 'urgent_professional_review_first'
    : business ? 'professional_review_first'
    : sensitive ? 'remove_sensitive_details_before_starting'
    : paidExpectation ? 'quote_and_scope_confirmation_needed'
    : 'safe_no_file_follow_up';

  const next = [];
  if (wantsFinalAction) next.push('Do not file, sign, submit anything to a tax agency, or authorize a payment until the information has been reviewed and you understand the next step.');
  if (urgent) next.push('Ask for qualified professional help promptly if a real deadline is near.');
  if (business) next.push('Use professional review first for payroll, sales-tax, trust-fund, corporation, partnership, or withholding issues.');
  if (sensitive) next.push('Remove private taxpayer identifiers. Start without a file or use a properly redacted sample unless secure upload is clearly available.');
  if (paidExpectation) next.push('Confirm quote, review level, scope, and professional availability before paid work starts.');
  if (!next.length) next.push('Start with no file or a safe summary, then review the checklist and any follow-up questions before acting.');

  return {
    version: '0.1.56',
    lane,
    safe_for_controlled_real_user_start: lane === 'safe_no_file_follow_up',
    needs_staff_review_before_action: lane !== 'safe_no_file_follow_up',
    detected_signals: {
      final_action_request: wantsFinalAction,
      urgency_or_collection_signal: urgent,
      business_tax_signal: business,
      sensitive_data_signal: sensitive,
      paid_or_professional_expectation: paidExpectation
    },
    recommended_next_steps: next,
    message_to_user: lane === 'safe_no_file_follow_up'
      ? 'This looks appropriate for a no-file start. Share only general facts, then review the next-step checklist.'
      : 'Pause before uploading, paying, signing, filing, or responding. Get qualified professional help first.',
    safe_follow_up_links: [
      { label: 'Build a safe summary', href: '/safe-tax-summary-builder.html' },
      { label: 'Check urgency', href: '/tax-urgency-triage.html' },
      { label: 'Document safety rules', href: '/document-safety-center.html' },
      { label: 'Review levels', href: '/pricing.html' }
    ]
  };
}

function buildFirstCaseFollowupBoard({ store } = {}) {
  const cases = recentCases(store, 12);
  return {
    version: '0.1.56',
    title: 'First-case follow-up board',
    purpose: 'Help staff follow real users safely after they start, without sending sensitive details by email or releasing final tax work too early.',
    current_case_count_seen_by_local_store: cases.length,
    recent_cases: cases,
    staff_follow_up_sla: [
      'Check new real-user starts at least once each business day during the first pilot cohort.',
      'If any sensitive/unredacted upload appears, do not process it as normal work; quarantine/delete according to the approved policy and ask for a redacted/sample version only after security review.',
      'Send only no-sensitive-detail emails. Tell the user to sign in or book a call rather than putting tax facts in email.',
      'Escalate urgency, collection, court, criminal, audit, payroll/sales-tax, trust-fund, and high-dollar issues before any self-service next step.',
      'Do not release final forms, agency responses, signatures, direct-debit instructions, or filing/e-file guidance until the release gates pass.'
    ],
    user_follow_up_templates: [
      { name: 'Safe start received', body: 'We received your starting summary. Please do not email or upload unredacted tax documents yet. Staff will review the safe summary and tell you what non-sensitive facts or redacted/sample items may be useful next.' },
      { name: 'Professional review needed', body: 'Your issue may require PTIN/EA/CPA/tax attorney review before you act. We will confirm the recommended review level, price/scope, and what is not included before paid work begins.' },
      { name: 'Urgent issue warning', body: 'Because your issue may involve a deadline, collection, court, criminal, or business-tax risk, do not wait for AI-only self-service. Consider contacting an appropriate tax professional immediately.' }
    ],
    go_no_go_for_next_20_users: {
      can_invite_next_cohort: cases.length < 20,
      must_review_before_next_cohort: [
        'Any sensitive upload attempts',
        'Any user confusion about IRS/NYS/NYC/law-firm independence',
        'Any user who thought AI-only output was a final filing or agency response',
        'Any unanswered urgent case or paid-review confusion'
      ]
    }
  };
}

module.exports = {
  buildAfterYouStartGuide,
  buildPostSubmitExpectationCheck,
  buildFirstCaseFollowupBoard
};
