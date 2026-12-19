(function () {
  'use strict';
  const root = document.getElementById('v22-control-plane');
  if (!root) return;
  const es = document.documentElement.lang.toLowerCase().startsWith('es');
  const text = {
    gate: es ? 'Control' : 'Gate',
    state: es ? 'Estado' : 'State',
    evidence: es ? 'Evidencia' : 'Evidence',
    owner: es ? 'Una acción del propietario' : 'One owner action',
    noBlockers: es ? 'No hay bloqueos informados.' : 'No blockers reported.',
    loadError: es ? 'No se pudo cargar el plano de control.' : 'The control plane could not be loaded.',
    sourceOnly: es ? 'No se afirma despliegue en pruebas ni en producción.' : 'Staging and production deployment are not claimed.'
  };
  const label = (value) => ({
    PASS: es ? 'Aprobado' : 'Pass',
    CLOSED_BY_GATE: es ? 'Cerrado por control' : 'Closed by gate',
    FAIL: es ? 'Falló' : 'Fail',
    VERIFIED_OPEN: es ? 'Abierto y verificado' : 'Verified open',
    CLOSED: es ? 'Cerrado' : 'Closed',
    EMERGENCY_CLOSED: es ? 'Cierre de emergencia' : 'Emergency closed'
  }[value] || String(value || ''));
  const esc = (value) => String(value == null ? '' : value).replace(/[&<>"']/g, (ch) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  fetch('/api/v22/control-plane', { credentials: 'same-origin', cache: 'no-store', headers: { 'Cache-Control': 'no-cache' } })
    .then((response) => {
      if (!response.ok) throw new Error('HTTP ' + response.status);
      return response.json();
    })
    .then((payload) => {
      const plane = payload.control_plane || {};
      const gates = Object.entries(plane.gates || {}).map(([name, gate]) => `
        <article class="card v22-gate-card">
          <p class="kicker">${esc(text.gate)}</p>
          <h2>${esc(name.replaceAll('_', ' '))}</h2>
          <p><strong>${esc(label(gate.state))}</strong></p>
          <p>${esc(gate.reason || '')}</p>
          <p><small>${esc(text.evidence)}: ${esc((gate.evidence || []).join(', '))}</small></p>
        </article>`).join('');
      const flags = Object.entries(plane.featureFlags || {}).map(([name, flag]) => `<li><strong>${esc(name.replaceAll('_', ' '))}:</strong> ${esc(label(flag.state))}</li>`).join('');
      const blockers = (plane.blockers || []).map((item) => `<li><strong>${esc(item.gate)}:</strong> ${esc(item.reason)}</li>`).join('');
      root.innerHTML = `
        <section class="grid two" aria-label="${esc(es ? 'Controles de lanzamiento' : 'Release gates')}">${gates}</section>
        <section class="grid two section tight">
          <article class="card"><h2>${esc(es ? 'Funciones sensibles' : 'Sensitive capabilities')}</h2><ul>${flags}</ul></article>
          <article class="card"><h2>${esc(text.owner)}</h2><p>${esc((plane.ownerAction || {}).exactStep || '')}</p><p><small>${esc((plane.ownerAction || {}).nextAutomaticStep || '')}</small></p></article>
        </section>
        <article class="card wide"><h2>${esc(es ? 'Bloqueos actuales' : 'Current blockers')}</h2><ul>${blockers || `<li>${esc(text.noBlockers)}</li>`}</ul><p><strong>${esc(text.state)}:</strong> ${esc(label(plane.overallState))}</p><p>${esc(text.sourceOnly)}</p></article>`;
    })
    .catch(() => {
      root.innerHTML = `<article class="card"><p>${esc(text.loadError)}</p><p>${esc(text.sourceOnly)}</p></article>`;
    });
})();
