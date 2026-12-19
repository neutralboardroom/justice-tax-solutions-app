#!/usr/bin/env node
require('dotenv').config();
const store = require('../src/storage');
const { retentionEligibility, RETENTION_SCHEDULE } = require('../src/operationalPolicies');
async function main() {
  await store.initialize();
  const dryRun = process.env.RETENTION_EXECUTE !== 'true';
  const candidates = [];
  const mappings = [
    ['documents','customer_tax_documents'],['official_form_draft_artifacts','draft_forms_and_workpapers'],['engagement_acceptances','engagements_consents_authorizations'],['client_acknowledgments','engagements_consents_authorizations'],['payments','payments_refunds_disputes'],['refunds','payments_refunds_disputes'],['access_logs','access_security_audit_logs'],['events','access_security_audit_logs'],['ai_document_analyses','ai_redacted_payloads_and_outputs'],['email_events','email_delivery_logs']
  ];
  for (const [collection, category] of mappings) for (const record of store.list(collection, (row) => !row.deleted_at)) {
    const eligibility = retentionEligibility(record, category);
    if (eligibility.eligible) candidates.push({ collection, id: record.id, category, eligibility });
  }
  if (!dryRun) {
    if (process.env.RETENTION_DELETION_OWNER_APPROVED !== 'true') throw new Error('RETENTION_DELETION_OWNER_APPROVED=true is required to execute deletion.');
    for (const item of candidates) {
      store.update(item.collection, item.id, { retention_status: 'deletion_approved_pending_backup_expiration', deletion_approved_at: new Date().toISOString() });
      store.insert('retention_events', { collection: item.collection, record_id: item.id, category: item.category, action: 'marked_for_controlled_deletion', status: 'pending_backup_expiration_and_object_deletion' });
    }
    await store.flush();
  }
  console.log(JSON.stringify({ ok: true, dry_run: dryRun, schedule: RETENTION_SCHEDULE, candidate_count: candidates.length, candidates: candidates.slice(0,500) }, null, 2));
  await store.close();
}
main().catch((error) => { console.error(error.stack || error.message); process.exit(1); });
