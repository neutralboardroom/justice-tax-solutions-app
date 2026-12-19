const crypto = require('crypto');

const POLICY_VERSION = '2026-07-v1';
const POLICY_TEMPLATES = {
  wisp: {
    title: 'Written Information Security Plan',
    purpose: 'Protect taxpayer, customer, staff, professional, payment, and business information through administrative, technical, and physical safeguards.',
    sections: ['Responsible security leader and alternates','Information and system inventory','Risk assessment and annual review','Least-privilege access and MFA','Encryption and key management','Secure document handling, quarantine, scanning, and private storage','Vendor due diligence and data-processing approvals','Staff confidentiality and security training','Remote access and device controls','Logging, monitoring, vulnerability and dependency management','Backups, restoration, continuity, and ransomware preparation','Retention, legal holds, secure deletion, and media disposal','Incident response, notification assessment, lessons learned, and tabletop exercises']
  },
  retention: {
    title: 'Data Retention and Secure Deletion Policy',
    purpose: 'Keep records only for the approved service, security, payment, tax, professional, legal, and operational periods, then delete them securely unless a legal hold applies.',
    sections: ['Retention categories and start dates','Customer documents and generated forms','Engagements, consents, authorizations, and professional workpapers','Payment, refund, dispute, and referral records','Security, audit, access, email, and incident logs','Inactive accounts and account-closure requests','Legal holds and regulatory preservation','Deletion approval, object deletion, database deletion, backup expiration, and evidence']
  },
  incident_response: {
    title: 'Security Incident Response Plan',
    purpose: 'Detect, contain, investigate, recover from, document, and appropriately notify regarding suspected compromise or unauthorized access.',
    sections: ['Detection and reporting','Severity classification','Containment and access revocation','Evidence preservation','Scope and data assessment','Credential and secret rotation','Vendor and insurance coordination','Legal and regulatory notification analysis','Customer communications','Recovery and validation','Post-incident review and corrective actions','Annual tabletop exercise']
  },
  access_control: {
    title: 'Access Control and Privileged Account Policy',
    purpose: 'Require unique accounts, least privilege, MFA, assignment-based document access, periodic review, and prompt offboarding.',
    sections: ['Role definitions','Account approval','MFA and recovery','Session controls','Case assignment','Step-up authentication','Quarterly access review','Offboarding and revocation','Audit and exception handling']
  },
  vendor_management: {
    title: 'Security and AI Vendor Management Policy',
    purpose: 'Approve vendors by data category, contractual terms, training use, retention, security controls, incident obligations, geographic and subprocessors considerations.',
    sections: ['Vendor inventory','Data classification','Commercial account verification','Privacy and training-use review','Retention and deletion review','Security and encryption review','DPA and contractual review','Annual reassessment','Emergency suspension']
  }
};

const RETENTION_SCHEDULE = [
  { category: 'customer_tax_documents', default_days: 1095, deletion: 'delete object and metadata after approval unless engagement, law, professional obligation, dispute, or legal hold requires longer retention' },
  { category: 'draft_forms_and_workpapers', default_days: 1095, deletion: 'secure deletion after engagement retention period and legal-hold check' },
  { category: 'engagements_consents_authorizations', default_days: 2190, deletion: 'retain through approved recordkeeping period; delete after legal-hold and professional-responsibility review' },
  { category: 'payments_refunds_disputes', default_days: 2555, deletion: 'retain for accounting, tax, chargeback, and legal obligations' },
  { category: 'access_security_audit_logs', default_days: 730, deletion: 'privacy-safe deletion or aggregation after incident/legal-hold review' },
  { category: 'ai_redacted_payloads_and_outputs', default_days: 365, deletion: 'delete minimized payloads and raw provider outputs after human-reviewed summary is final unless incident, quality, or dispute hold applies' },
  { category: 'email_delivery_logs', default_days: 730, deletion: 'delete delivery metadata after operational and dispute period' },
  { category: 'inactive_accounts', default_days: 1095, deletion: 'close and delete or de-identify after associated record obligations are satisfied' }
];

function checksum(value) { return crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex'); }
function seedPolicyDocuments(store) {
  const rows = [];
  for (const [key, template] of Object.entries(POLICY_TEMPLATES)) {
    let record = store.find('policy_documents', (row) => row.policy_key === key && row.version === POLICY_VERSION && !row.deleted_at);
    if (!record) record = store.insert('policy_documents', { policy_key: key, version: POLICY_VERSION, title: template.title, purpose: template.purpose, sections: template.sections, status: 'draft_pending_owner_and_professional_review', checksum: checksum(template), effective_at: '', next_review_at: '', approved_by: '', approval_notes: '' });
    rows.push(record);
  }
  return rows;
}
function approvePolicy(store, { policyKey, actor = {}, notes = '', reviewDate = '' } = {}) {
  if (!['owner','admin'].includes(String(actor.role || '').toLowerCase())) throw new Error('Owner or administrator approval is required.');
  const record = store.find('policy_documents', (row) => row.policy_key === policyKey && row.version === POLICY_VERSION && !row.deleted_at);
  if (!record) throw new Error('Policy document not found.');
  const effective = new Date().toISOString();
  const nextReview = reviewDate || new Date(Date.now() + 365 * 86400000).toISOString();
  const updated = store.update('policy_documents', record.id, { status: 'owner_approved_pending_operational_validation', approved_by: actor.id || actor.email || 'owner', approved_at: effective, effective_at: effective, next_review_at: nextReview, approval_notes: String(notes || '').slice(0,2000) });
  store.insert('policy_approvals', { policy_key: policyKey, policy_document_id: record.id, version: POLICY_VERSION, actor_id: actor.id || '', actor_role: actor.role || '', status: updated.status, notes: String(notes || '').slice(0,2000) });
  return updated;
}
function createIncident(store, { actor = {}, category = 'security_concern', severity = 'medium', summary = '', detectedAt = new Date().toISOString() } = {}) {
  return store.insert('incidents', { category, severity, summary: String(summary || '').slice(0,4000), status: 'open_triage', detected_at: detectedAt, reported_by: actor.id || actor.email || '', containment_status: 'not_started', notification_assessment: 'pending', evidence_preservation: 'pending' });
}
function recordTabletopExercise(store, { actor = {}, scenario = '', participants = [], findings = [], actions = [] } = {}) {
  return store.insert('incident_exercises', { scenario: String(scenario || '').slice(0,3000), participants: Array.isArray(participants) ? participants : [], findings: Array.isArray(findings) ? findings : [], actions: Array.isArray(actions) ? actions : [], status: 'completed_pending_action_closeout', conducted_at: new Date().toISOString(), recorded_by: actor.id || actor.email || '' });
}
function retentionEligibility(record = {}, category, now = Date.now()) {
  const rule = RETENTION_SCHEDULE.find((row) => row.category === category);
  if (!rule) return { eligible: false, reason: 'No approved retention category.' };
  if (record.legal_hold || record.retention_status === 'legal_hold') return { eligible: false, reason: 'Legal hold is active.', rule };
  const start = Date.parse(record.retention_start_at || record.completed_at || record.closed_at || record.created_at || 0);
  if (!start) return { eligible: false, reason: 'Retention start date is missing.', rule };
  const expiresAt = start + rule.default_days * 86400000;
  return { eligible: now >= expiresAt, expires_at: new Date(expiresAt).toISOString(), reason: now >= expiresAt ? 'Retention period elapsed; deletion still requires approval and backup-expiration handling.' : 'Retention period has not elapsed.', rule };
}
function readiness(store) {
  const policies = seedPolicyDocuments(store);
  const latestExercise = store.list('incident_exercises', (row) => !row.deleted_at).sort((a,b) => Date.parse(b.conducted_at || b.created_at || 0) - Date.parse(a.conducted_at || a.created_at || 0))[0] || null;
  const approved = policies.filter((row) => String(row.status || '').startsWith('owner_approved'));
  return { policy_version: POLICY_VERSION, policies, retention_schedule: RETENTION_SCHEDULE, owner_approved_count: approved.length, all_owner_approved: approved.length === Object.keys(POLICY_TEMPLATES).length, tabletop_exercise_recorded: Boolean(latestExercise), latest_tabletop_exercise: latestExercise, operational_note: 'Owner approval records the business decision but does not replace legal, tax, insurance, cybersecurity, professional, employee-training, vendor, backup, and tabletop implementation evidence.' };
}

module.exports = { POLICY_VERSION, POLICY_TEMPLATES, RETENTION_SCHEDULE, seedPolicyDocuments, approvePolicy, createIncident, recordTabletopExercise, retentionEligibility, readiness };
