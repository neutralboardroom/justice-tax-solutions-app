(function () {
  'use strict';
  const root = document.getElementById('v22-activation-readiness');
  if (!root) return;
  const es = document.documentElement.lang.toLowerCase().startsWith('es');
  const audience = new URLSearchParams(location.search).get('audience') === 'professional' ? 'professional' : 'taxpayer';
  const esc = (value) => String(value == null ? '' : value).replace(/[&<>"']/g, (ch) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  const labels = {
    open: es ? 'Abierto y verificado' : 'Verified open',
    closed: es ? 'Cerrado hasta verificar' : 'Closed until verified',
    works: es ? 'Lo que funciona ahora' : 'What works now',
    evidence: es ? 'Evidencia necesaria para abrir' : 'Evidence required before opening',
    noData: es ? 'No escriba aquí información tributaria privada.' : 'Do not enter private tax information here.',
    load: es ? 'No se pudo cargar la lista de activación.' : 'The activation checklist could not be loaded.'
  };
  fetch(`/api/v22/activation-readiness?language=${es ? 'es' : 'en'}&audience=${audience}`, { cache: 'no-store', credentials: 'same-origin' })
    .then((response) => { if (!response.ok) throw new Error('HTTP ' + response.status); return response.json(); })
    .then((payload) => {
      const readiness = payload.activation_readiness || {};
      const cards = (readiness.steps || []).map((step) => `<article class="card"><p class="kicker">${esc(step.state === 'VERIFIED_OPEN' ? labels.open : labels.closed)}</p><h2>${esc(step.title)}</h2><p><strong>${esc(labels.works)}:</strong> ${esc(step.works_now)}</p><p>${esc(step.current_reason || '')}</p><h3>${esc(labels.evidence)}</h3><ul>${(step.required_evidence || []).map((item) => `<li>${esc(item)}</li>`).join('')}</ul></article>`).join('');
      root.innerHTML = `<p class="notice"><strong>${esc(labels.noData)}</strong></p><section class="grid two">${cards}</section>`;
    })
    .catch(() => { root.innerHTML = `<article class="card"><p>${esc(labels.load)}</p><p><strong>${esc(labels.noData)}</strong></p></article>`; });
})();
