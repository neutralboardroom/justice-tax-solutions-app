'use strict';

function profileOpsFutureDate(days = 365) {
  const date = new Date(Date.now() + days * 86400000);
  return date.toISOString().slice(0, 10);
}

function profileOpsStatus(value = '') {
  return String(value || 'not recorded').replace(/_/g, ' ');
}

function profileOpsBlockerLabel(value = '') {
  const labels = {
    approved_claim_required: 'Approved claim required',
    confirmed_identity_evidence_required: 'Confirmed identity evidence required',
    confirmed_authority_evidence_required: 'Confirmed authority evidence required',
    current_explicit_public_source_review_required: 'Current explicit public-source review required',
    current_credential_review_or_documented_not_applicable_required: 'Current credential review or documented not-applicable decision required',
    approved_profile_draft_required: 'Approved profile draft required'
  };
  return labels[value] || profileOpsStatus(value);
}

function profileOpsStateMarkup(label, state = {}) {
  const detail = [profileOpsStatus(state.status), profileOpsStatus(state.state)].filter((item, index, list) => item && list.indexOf(item) === index).join(' · ');
  const due = state.due_at ? ` · due ${escapeHtml(String(state.due_at).slice(0, 10))}` : '';
  return `<li><strong>${escapeHtml(label)}:</strong> ${escapeHtml(detail || 'not recorded')}${due}</li>`;
}

function profileOpsCorrectionMarkup(request) {
  return `<article class="card profile-operation-card"><p class="kicker">${escapeHtml(profileOpsStatus(request.request_type))}</p><h3>${escapeHtml(request.profile_name || request.slug)}</h3><p>${escapeHtml(request.explanation || '')}</p><p class="small">Relationship: ${escapeHtml(request.relationship || 'not stated')} · Status: ${escapeHtml(profileOpsStatus(request.status))}</p>${request.source_url ? `<p><a href="${escapeAttr(request.source_url)}" target="_blank" rel="noopener">Review submitted public source</a></p>` : ''}<form class="grid two" data-profile-operation-form data-endpoint="/api/admin/professional-profile-corrections/${encodeURIComponent(request.id)}/status"><label>Status<select name="status" required><option value="under_review">Under review</option><option value="needs_more_information">Needs more information</option><option value="resolved">Resolved</option><option value="declined">Declined</option></select></label><label>Action taken<input name="action_taken" maxlength="500" placeholder="Required before resolving"></label><label class="wide">Review notes<textarea name="review_notes" rows="3" maxlength="1600"></textarea></label><div class="actions wide"><button type="submit">Save correction decision</button></div></form></article>`;
}

function profileOpsEvidenceForm(claim, type) {
  const label = type === 'identity' ? 'Identity evidence' : 'Authority evidence';
  return `<form class="card profile-operation-form" data-profile-operation-form data-endpoint="/api/admin/professional-profile-claims/${encodeURIComponent(claim.id)}/evidence"><h4>${label}</h4><input type="hidden" name="evidence_type" value="${escapeAttr(type)}"><label>Status<select name="status" required><option value="pending">Pending</option><option value="confirmed">Confirmed</option><option value="could_not_confirm">Could not confirm</option><option value="rejected">Rejected</option></select></label><label>Public source reference <span class="field-optional">Optional</span><input name="source_url" type="url" placeholder="https://"></label><label>Next review date<input name="next_review_at" type="date" value="${profileOpsFutureDate(365)}"></label><label>Non-sensitive review notes<textarea name="notes" rows="3" maxlength="1600" placeholder="Do not record ID numbers or confidential facts."></textarea></label><button type="submit">Record ${label.toLowerCase()}</button></form>`;
}

function profileOpsSourceReviewForm(packet) {
  return `<form class="card profile-operation-form" data-profile-operation-form data-endpoint="/api/admin/professional-directory/${encodeURIComponent(packet.slug)}/source-review"><h4>Public-source review</h4><label>Status<select name="status" required><option value="current">Current</option><option value="update_needed">Update needed</option><option value="unavailable">Unavailable</option><option value="removed">Removed</option></select></label><label>Official source URL<input name="source_url" type="url" value="${escapeAttr(packet.public_source_url || '')}" required></label><label>Next review date<input name="next_review_at" type="date" value="${profileOpsFutureDate(365)}" required></label><label>Notes<textarea name="notes" rows="3" maxlength="1600"></textarea></label><button type="submit">Record source review</button></form>`;
}

function profileOpsCredentialReviewForm(packet) {
  return `<form class="card profile-operation-form" data-profile-operation-form data-endpoint="/api/admin/professional-directory/${encodeURIComponent(packet.slug)}/credential-review"><h4>Credential review</h4><label>Status<select name="status" required><option value="pending">Pending</option><option value="confirmed">Confirmed</option><option value="could_not_confirm">Could not confirm</option><option value="expired">Expired</option><option value="not_applicable">Not applicable</option></select></label><label>Credential type<input name="credential_type" maxlength="120" placeholder="CPA, EA, attorney license, firm profile"></label><label>Jurisdiction<input name="jurisdiction" maxlength="120" placeholder="New York, IRS, or applicable authority"></label><label>Public label<input name="public_label" maxlength="120" value="Credential information reviewed"></label><label>Official credential source<input name="source_url" type="url" placeholder="https://"></label><label>Credential expiration <span class="field-optional">When applicable</span><input name="expires_at" type="date"></label><label>Next review date<input name="next_review_at" type="date" value="${profileOpsFutureDate(365)}"></label><label class="wide">Notes<textarea name="notes" rows="3" maxlength="1600" placeholder="Explain a not-applicable decision or unresolved issue."></textarea></label><button type="submit">Record credential review</button></form>`;
}

function profileOpsClaimPacketMarkup(packet) {
  const claim = packet.claim;
  const draft = packet.draft;
  const readiness = packet.publication_readiness || { blockers: [] };
  const blockers = (readiness.blockers || []).map((item) => `<li>${escapeHtml(profileOpsBlockerLabel(item))}</li>`).join('') || '<li>No readiness blockers remain before explicit owner publication.</li>';
  const corrections = (packet.corrections || []).filter((item) => !['resolved', 'declined'].includes(item.status));
  const draftActions = draft ? `<form class="card profile-operation-form" data-profile-operation-form data-endpoint="/api/admin/professional-profile-drafts/${encodeURIComponent(draft.id)}/status"><h4>Draft review</h4><p class="small">Current status: ${escapeHtml(profileOpsStatus(draft.status))}</p><label>Status<select name="status" required><option value="under_review">Under review</option><option value="needs_more_information">Needs more information</option><option value="approved_for_publication">Approved for publication</option><option value="declined">Declined</option></select></label><label>Review notes<textarea name="review_notes" rows="3" maxlength="1600"></textarea></label><button type="submit">Save draft decision</button></form>` : '<div class="card"><h4>Draft review</h4><p>No submitted profile draft is available.</p></div>';
  const claimActions = claim ? `<form class="card profile-operation-form" data-profile-operation-form data-endpoint="/api/admin/professional-profile-claims/${encodeURIComponent(claim.id)}/status"><h4>Claim decision</h4><p class="small">Current status: ${escapeHtml(profileOpsStatus(claim.status))}</p><label>Status<select name="status" required><option value="pending">Pending</option><option value="needs_more_information">Needs more information</option><option value="approved">Approved</option><option value="declined">Declined</option></select></label><label>Review notes<textarea name="review_notes" rows="3" maxlength="1200"></textarea></label><button type="submit">Save claim decision</button></form>` : '';
  const publishAction = readiness.ready_for_owner_publication ? `<form class="card profile-operation-form profile-publication-form" data-profile-operation-form data-endpoint="/api/admin/professional-directory/${encodeURIComponent(packet.slug)}/publish"><h4>Owner publication</h4><label class="checkbox-row"><input name="owner_approval" type="checkbox" value="true" required> I give explicit owner approval to publish this reviewed draft.</label><button type="submit">Publish approved profile</button></form>` : '';
  return `<details class="card wide profile-operation-packet" ${packet.has_activity ? 'open' : ''}><summary><strong>${escapeHtml(packet.name)}</strong> · ${escapeHtml(packet.professional_category_label || packet.profile_type || '')} · ${escapeHtml(claim ? profileOpsStatus(claim.status) : 'no claim')}</summary><div class="profile-operation-summary"><ul class="list-clean">${profileOpsStateMarkup('Seed source', { status: 'reviewed', state: packet.seed_source_review_date || 'not recorded' })}${profileOpsStateMarkup('Explicit source review', packet.source_state || {})}${profileOpsStateMarkup('Credential review', packet.credential_state || {})}${profileOpsStateMarkup('Identity evidence', (packet.evidence || {}).identity || {})}${profileOpsStateMarkup('Authority evidence', (packet.evidence || {}).authority || {})}<li><strong>Draft:</strong> ${escapeHtml(draft ? profileOpsStatus(draft.status) : 'not submitted')}</li><li><strong>Publication:</strong> ${escapeHtml(packet.publication ? 'published' : 'not published')}</li></ul><h4>Publication blockers</h4><ul>${blockers}</ul></div>${claim ? `<div class="grid two profile-operation-controls">${profileOpsEvidenceForm(claim, 'identity')}${profileOpsEvidenceForm(claim, 'authority')}${profileOpsSourceReviewForm(packet)}${profileOpsCredentialReviewForm(packet)}${draftActions}${claimActions}${publishAction}</div>` : '<p class="notice-text">No claim is active. Review public-source freshness through the source queue; do not create or publish a claimed profile without a claimant request.</p>'}${corrections.length ? `<h4>Open correction or removal requests</h4><div class="grid two">${corrections.map(profileOpsCorrectionMarkup).join('')}</div>` : ''}</details>`;
}

async function loadProfessionalProfileOperations() {
  const target = qs('#professional-profile-operations');
  if (!target) return;
  try {
    const data = await api('/api/staff/professional-profile-operations?limit=250');
    const summary = data.summary || {};
    const activePackets = (data.packets || []).filter((packet) => packet.has_activity || (packet.publication_readiness || {}).ready_for_owner_publication || ['overdue', 'due_soon'].includes((packet.source_state || {}).state));
    const correctionCards = ((data.queues || {}).corrections || []).map(profileOpsCorrectionMarkup).join('');
    const inventoryRows = (data.packets || []).map((packet) => `<tr><td><a href="/professional-profile.html?profile=${encodeURIComponent(packet.slug)}">${escapeHtml(packet.name)}</a></td><td>${escapeHtml(packet.professional_category_label || packet.profile_type || '')}</td><td>${escapeHtml(packet.seed_source_review_date || '')}</td><td>${escapeHtml(packet.claim ? profileOpsStatus(packet.claim.status) : 'unclaimed')}</td><td>${escapeHtml(profileOpsStatus((packet.source_state || {}).state))}</td></tr>`).join('');
    target.innerHTML = `<div class="stat-row"><div class="stat"><strong>${escapeHtml(String(summary.profile_count || 0))}</strong>Profiles</div><div class="stat"><strong>${escapeHtml(String(summary.unresolved_corrections || 0))}</strong>Open corrections</div><div class="stat"><strong>${escapeHtml(String(summary.active_claims || 0))}</strong>Active claims</div><div class="stat"><strong>${escapeHtml(String(summary.source_reviews_due || 0))}</strong>Source reviews due</div><div class="stat"><strong>${escapeHtml(String(summary.credential_reviews_due || 0))}</strong>Credential reviews due</div><div class="stat"><strong>${escapeHtml(String(summary.ready_for_owner_publication || 0))}</strong>Ready for owner</div></div>${correctionCards ? `<section class="card wide"><h2>Correction and removal queue</h2><div class="grid two">${correctionCards}</div></section>` : ''}<section class="card wide"><h2>Active claim and publication packets</h2>${activePackets.length ? activePackets.map(profileOpsClaimPacketMarkup).join('') : '<p>No active claim, correction, or publication packet is pending. Seeded profiles remain unclaimed and no automatic publication occurs.</p>'}</section><section class="card wide"><h2>Complete profile source inventory</h2><div class="table-wrap"><table><thead><tr><th>Profile</th><th>Category</th><th>Seed source reviewed</th><th>Claim state</th><th>Source review state</th></tr></thead><tbody>${inventoryRows}</tbody></table></div></section>`;
  } catch (error) {
    target.innerHTML = `<div class="card"><h2>Profile operations could not be loaded</h2><p>${escapeHtml(displayErrorMessage(error))}</p></div>`;
  }
}

async function submitProfessionalProfileOperation(event) {
  const form = event.target.closest('[data-profile-operation-form]');
  if (!form) return;
  event.preventDefault();
  const output = qs('#professional-profile-operations-output');
  const values = Object.fromEntries(new FormData(form).entries());
  if (Object.prototype.hasOwnProperty.call(values, 'owner_approval')) values.owner_approval = true;
  for (const key of Object.keys(values)) if (values[key] === '') delete values[key];
  if (output) { output.classList.add('show'); output.textContent = 'Saving protected profile operation…'; }
  try {
    await api(form.dataset.endpoint, { method: 'POST', body: JSON.stringify(values) });
    if (output) output.innerHTML = '<p><strong>Profile operation saved.</strong></p><p>The protected queue has been refreshed. No public change occurs unless every required gate and explicit owner publication are complete.</p>';
    await loadProfessionalProfileOperations();
  } catch (error) {
    if (output) output.innerHTML = `<p><strong>Profile operation was not saved.</strong></p><p>${escapeHtml(displayErrorMessage(error))}</p>`;
  }
}

document.addEventListener('DOMContentLoaded', () => {
  if (!qs('#professional-profile-operations')) return;
  document.addEventListener('submit', submitProfessionalProfileOperation);
  loadProfessionalProfileOperations();
});
