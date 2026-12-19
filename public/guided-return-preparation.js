(() => {
  'use strict';
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  const spanish = () => document.body.classList.contains('jts-es') || new URL(location.href).searchParams.get('language') === 'es' || localStorage.getItem('jts_language') === 'es';
  const text = (en, es) => spanish() ? es : en;
  const storageKey = 'jts_guided_return_preparation_v1';
  let state = { id: '', token: '', preparation: null };

  function savedState() { try { return JSON.parse(localStorage.getItem(storageKey) || '{}'); } catch { return {}; } }
  function saveState() { try { localStorage.setItem(storageKey, JSON.stringify({ ...savedState(), id: state.id, token: state.token })); } catch {} }
  function clearState() { try { localStorage.removeItem(storageKey); } catch {} }
  function show(el, message, error = false) { if (!el) return; el.classList.add('show'); el.classList.toggle('error', error); el.textContent = message; }
  function clear(el) { if (!el) return; el.classList.remove('show', 'error'); el.textContent = ''; }
  function money(value) { return value == null ? text('Not calculated', 'No calculado') : new Intl.NumberFormat(spanish() ? 'es-US' : 'en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(Number(value || 0)); }

  async function request(path, { method = 'GET', body, token = state.token } = {}) {
    const response = await fetch(path, {
      method,
      credentials: 'include',
      headers: { ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...(token ? { 'x-return-preparation-token': token } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body)
    });
    const raw = await response.text();
    let json = {};
    try { json = raw ? JSON.parse(raw) : {}; } catch { json = {}; }
    if (!response.ok || json.ok === false) throw new Error(json.error || text('We could not complete that request.', 'No pudimos completar esa solicitud.'));
    return json;
  }

  function uncertainSelected(question) {
    if ((question.options || []).length) return $('input[name="return_answer"]:checked')?.value === 'not_sure';
    return Boolean($('#return-prep-unknown')?.checked);
  }
  function updateUncertainty(question) {
    const panel = $('#return-prep-uncertainty-panel');
    if (!panel) return;
    panel.classList.toggle('hidden', !uncertainSelected(question));
  }

  function renderAnswer(question) {
    const target = $('#return-prep-answer-control'); target.replaceChildren();
    if ((question.options || []).length) {
      const wrap = document.createElement('div'); wrap.className = 'guided-answer-options';
      for (const item of question.options) {
        const label = document.createElement('label'); label.className = `guided-answer-option${item.is_uncertainty_option ? ' is-uncertainty' : ''}`;
        const input = document.createElement('input'); input.type = 'radio'; input.name = 'return_answer'; input.value = item.id; input.id = `return-answer-${question.id}-${item.id}`;
        const span = document.createElement('span'); span.textContent = item.label; label.htmlFor = input.id; label.append(input, span); wrap.appendChild(label);
        input.addEventListener('change', () => updateUncertainty(question));
      }
      target.appendChild(wrap);
    } else {
      const label = document.createElement('label'); label.htmlFor = 'return-prep-value'; label.textContent = question.text;
      const input = document.createElement('input'); input.id = 'return-prep-value'; input.name = 'return_answer_value'; input.required = false;
      if (question.type === 'money') { input.type = 'number'; input.min = '0'; input.step = '1'; input.inputMode = 'numeric'; input.placeholder = text('Whole dollars', 'Dólares enteros'); }
      else if (question.type === 'number') { input.type = 'number'; input.min = String(question.min ?? 0); input.max = String(question.max ?? 100); input.step = '1'; input.inputMode = 'numeric'; }
      else { input.type = 'text'; input.maxLength = question.max_length || 160; input.autocomplete = 'off'; }
      const unknown = document.createElement('label'); unknown.className = 'guided-answer-option is-uncertainty return-prep-inline-unknown';
      const checkbox = document.createElement('input'); checkbox.type = 'checkbox'; checkbox.id = 'return-prep-unknown';
      const span = document.createElement('span'); span.textContent = text("I'm not sure yet", 'No estoy seguro todavía'); unknown.htmlFor = checkbox.id; unknown.append(checkbox, span);
      checkbox.addEventListener('change', () => { input.disabled = checkbox.checked; if (checkbox.checked) input.value = ''; updateUncertainty(question); });
      target.append(label, input, unknown);
    }
    updateUncertainty(question);
  }

  function currentAnswer(question) {
    let value;
    if ((question.options || []).length) value = $('input[name="return_answer"]:checked')?.value || '';
    else value = $('#return-prep-unknown')?.checked ? 'not_sure' : ($('#return-prep-value')?.value || '');
    if (value !== 'not_sure') return value;
    return { value: 'not_sure', uncertainty_reason: $('input[name="return_uncertainty_reason"]:checked')?.value || 'unsure_general' };
  }

  function calculationRows(calculation) {
    if (!calculation) return [];
    return [
      [text('W-2 wages', 'Salarios W-2'), money(calculation.income?.wages)],
      [text('Taxable interest', 'Intereses tributables'), money(calculation.income?.taxable_interest)],
      [text('Adjusted gross income', 'Ingreso bruto ajustado'), money(calculation.income?.adjusted_gross_income)],
      [text('Standard deduction', 'Deducción estándar'), money(calculation.deduction?.amount)],
      [text('Taxable income', 'Ingreso tributable'), money(calculation.taxable_income)],
      [text('Tax before credits', 'Impuesto antes de créditos'), money(calculation.tax_before_credits)],
      [text('Child and other dependent credit', 'Crédito por hijos y otros dependientes'), money(calculation.child_credit?.nonrefundable_credit)],
      [text('Additional Child Tax Credit', 'Crédito Tributario Adicional por Hijos'), money(calculation.child_credit?.additional_child_tax_credit)],
      [text('Child and dependent care credit', 'Crédito por cuidado de hijos y dependientes'), money(calculation.childcare_credit?.provisional_credit)],
      [text('Education credits', 'Créditos educativos'), money(calculation.education_credit?.nonrefundable_education_credit)],
      [text('Earned Income Credit', 'Crédito por Ingreso del Trabajo'), money(calculation.earned_income_credit?.amount)],
      [text('Total tax calculated here', 'Impuesto total calculado aquí'), money(calculation.total_tax)],
      [text('Federal withholding', 'Retención federal'), money(calculation.withholding?.total)],
      [text('Refundable credits calculated here', 'Créditos reembolsables calculados aquí'), money(calculation.refundable_credits?.total)],
      [text('Estimated refund', 'Reembolso estimado'), money(calculation.refund)],
      [text('Estimated amount owed', 'Cantidad estimada por pagar'), money(calculation.amount_owed)]
    ];
  }

  function renderCalculation(calculation) {
    const target = $('#return-prep-calculation'); target.replaceChildren();
    const dl = document.createElement('dl'); dl.className = 'return-prep-calculation-list';
    for (const [label, value] of calculationRows(calculation)) {
      const dt = document.createElement('dt'); dt.textContent = label;
      const dd = document.createElement('dd'); dd.textContent = value;
      dl.append(dt, dd);
    }
    target.appendChild(dl);
    const note = document.createElement('p'); note.className = 'small'; note.textContent = text('These numbers update as you answer. They are not a filed return.', 'Estas cantidades cambian mientras responde. No son una declaración presentada.'); target.appendChild(note);
  }

  function renderReview(preparation) {
    $('#return-prep-question-card').classList.add('hidden');
    $('#return-prep-review-card').classList.remove('hidden');
    const calc = preparation.calculation || {};
    const grid = $('#return-prep-review-grid'); grid.replaceChildren();
    for (const [label, value] of calculationRows(calc)) {
      const card = document.createElement('div'); card.className = 'return-prep-review-value';
      const small = document.createElement('span'); small.textContent = label;
      const strong = document.createElement('strong'); strong.textContent = value;
      card.append(small, strong); grid.appendChild(card);
    }
    const blockers = $('#return-prep-blockers'); blockers.replaceChildren();
    const statusAssessment = calc.filing_status_assessment || {};
    if (statusAssessment.selected_status_label) {
      const statusNote = document.createElement('p');
      statusNote.className = 'small';
      statusNote.textContent = statusAssessment.common_path_supported
        ? text(`Filing status checked against the household facts entered: ${statusAssessment.selected_status_label}.`, `Estado civil tributario verificado con los datos del hogar ingresados: ${statusAssessment.selected_status_label}.`)
        : text('The filing status still needs another fact or review.', 'El estado civil tributario todavía necesita otro dato o revisión.');
      blockers.appendChild(statusNote);
    }
    const source = calc.source_verification || {};
    const sourceNote = document.createElement('p'); sourceNote.className = 'small';
    sourceNote.textContent = source.all_entered_sources_verified
      ? text('Every entered W-2 and interest statement was marked as compared with the original.', 'Cada W-2 y estado de intereses ingresado fue marcado como comparado con el original.')
      : text('One or more entered source documents still need comparison.', 'Uno o más documentos originales ingresados todavía necesitan comparación.');
    blockers.appendChild(sourceNote);
    const items = calc.blockers || [];
    if (!items.length) blockers.textContent = text('No additional calculation issue was identified in the questions completed here. State returns, signatures, filing, and professional review remain separate.', 'No se identificó otro problema de cálculo en las preguntas completadas aquí. Las declaraciones estatales, firmas, presentación y revisión profesional siguen siendo procesos separados.');
    else {
      const ul = document.createElement('ul'); ul.className = 'checklist';
      for (const item of items) { const li = document.createElement('li'); li.textContent = item; ul.appendChild(li); }
      blockers.appendChild(ul);
    }
    $('#return-prep-download-official').classList.toggle('hidden', !preparation.official_sample_available);
    $('#return-prep-download-schedule-eic').classList.toggle('hidden', !preparation.schedule_eic_sample_available);
    $('#return-prep-download-schedule-8812').classList.toggle('hidden', !preparation.schedule_8812_sample_available);
  }

  function translateStatic() {
    if (!spanish()) return;
    const pairs = {
      '#return-prep-section': 'Confirme esta declaración', '#return-prep-progress': 'Su próxima pregunta está lista.', '#return-prep-progress-note': 'Podemos agregar u omitir preguntas según cambien sus respuestas.',
      '#return-prep-cost': 'Costo actual: $0', '#return-prep-status': 'Borrador — no presentado', '#return-prep-question-heading': 'Cargando su próxima pregunta…',
      '#return-prep-why': '¿Por qué preguntan esto?', '#return-prep-human-link': 'Hablar con una persona', '#return-prep-back': 'Atrás', '#return-prep-continue': 'Continuar',
      '#return-prep-uncertainty-legend': '¿Qué le ayudaría?', '#return-prep-calculation-heading': 'Cálculo hasta ahora',
      '#return-prep-calculation-empty': 'Mostraremos el cálculo mientras responde.', '#return-prep-safeguards-heading': 'Sus protecciones',
      '#return-prep-coverage-heading': 'Cobertura actual', '#return-prep-coverage-copy': 'Servicio federal guiado de 2025. La preparación estatal y local se agrega a medida que cada jurisdicción esté disponible para los clientes.'
    };
    for (const [selector, value] of Object.entries(pairs)) { const el = $(selector); if (el) el.textContent = value; }
    $('#return-prep-human-link').href = '/human-only-tax-help.html?language=es';
    $$('#return-prep-uncertainty-options span').forEach((el, index) => { const values = ['Guardar para seguimiento','Necesito una explicación','Necesito encontrar un documento o registro','Pregúnteme de nuevo más tarde','Necesito ayuda de una persona']; if (values[index]) el.textContent = values[index]; });
    const safeguards = ['Una pregunta a la vez','Las respuestas desconocidas permanecen pendientes','No se presenta automáticamente','Su trabajo gratis permanece guardado','Revisión humana opcional'];
    $$('#return-prep-safeguards li').forEach((el, index) => { if (safeguards[index]) el.textContent = safeguards[index]; });
    const side = $('#return-prep-side'); if (side) side.setAttribute('aria-label', 'Cálculo de la declaración hasta ahora');
    const review = $('#return-prep-review-card');
    if (review) {
      $('.kicker', review).textContent = 'Revise antes del próximo paso';
      $('h1', review).textContent = 'Su borrador federal de 2025 está listo para revisión.';
      $('h1 + p', review).textContent = 'Este es un resumen de preparación y verificación. No está firmado, presentado, enviado, aceptado ni aprobado por una agencia tributaria.';
      $('#return-prep-blockers-heading').textContent = 'Puntos por confirmar o resolver';
      $('#return-prep-download-review').textContent = 'Descargar mi borrador de revisión';
      $('#return-prep-download-official').textContent = 'Descargar muestra controlada del Formulario 1040';
      $('#return-prep-download-schedule-eic').textContent = 'Descargar muestra controlada del Anexo EIC';
      $('#return-prep-download-schedule-8812').textContent = 'Descargar muestra controlada del Anexo 8812';
      $('#return-prep-request-review').textContent = 'Preguntar por una revisión profesional opcional';
      const human = $('a[href^="/human-only-tax-help"]', review); if (human) { human.textContent = 'Hablar con una persona'; human.href = '/human-only-tax-help.html?language=es'; }
    }
  }

  function render(preparation) {
    state.preparation = preparation;
    $('#return-prep-empty').classList.add('hidden');
    $('#return-prep-shell').classList.remove('hidden');
    renderCalculation(preparation.calculation || {});
    const progress = preparation.progress || {};
    $('#return-prep-progress-fill').style.width = `${progress.complete ? 100 : Math.max(3, progress.percent || 0)}%`;
    $('#return-prep-progress').textContent = progress.complete
      ? text('Guided return questions complete', 'Preguntas guiadas de la declaración terminadas')
      : text(`${progress.answered || 0} of ${progress.known_questions || 0} currently known questions answered`, `${progress.answered || 0} de ${progress.known_questions || 0} preguntas conocidas contestadas`);
    $('#return-prep-progress-note').textContent = progress.note || text('We may add or skip questions as your answers change.', 'Podemos agregar u omitir preguntas según cambien sus respuestas.');
    $('#return-prep-back').disabled = !preparation.previous_question_id;
    clear($('#return-prep-output'));
    if (!preparation.current_question) { renderReview(preparation); return; }
    $('#return-prep-review-card').classList.add('hidden');
    $('#return-prep-question-card').classList.remove('hidden');
    const q = preparation.current_question;
    $('#return-prep-section').textContent = q.section_label || text('Your return', 'Su declaración');
    $('#return-prep-question-heading').textContent = q.text;
    $('#return-prep-question-hint').textContent = q.hint || '';
    $('#return-prep-uncertainty-reminder').textContent = q.uncertainty_message || text('It is okay not to know yet. Do not guess.', 'Está bien no saberlo todavía. No adivine.');
    $('#return-prep-why').classList.toggle('hidden', !q.why);
    $('#return-prep-help').classList.add('hidden'); $('#return-prep-help').textContent = '';
    renderAnswer(q);
    window.scrollTo({ top: Math.max(0, $('#return-prep-shell').offsetTop - 90), behavior: 'smooth' });
  }

  async function loadOrCreate() {
    let saved = savedState();
    if (saved.id && saved.token) {
      state.id = saved.id; state.token = saved.token;
      try { const json = await request(`/api/guided-return-preparations/${encodeURIComponent(state.id)}`); render(json.preparation); return true; }
      catch { clearState(); saved = {}; state = { id: '', token: '', preparation: null }; }
    }
    if (saved.journey_id && saved.journey_token) {
      try {
        const response = await fetch(`/api/guided-journeys/${encodeURIComponent(saved.journey_id)}/return-preparation`, { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json', 'x-journey-token': saved.journey_token }, body: JSON.stringify({ sample_mode: true }) });
        const json = await response.json();
        if (!response.ok || json.ok === false) throw new Error(json.error || 'Unable to start.');
        state = { id: json.preparation.id, token: json.access_token, preparation: json.preparation };
        saveState(); render(json.preparation); return true;
      } catch { return false; }
    }
    return false;
  }

  async function submitAnswer(event) {
    event.preventDefault(); clear($('#return-prep-output'));
    const q = state.preparation?.current_question; if (!q) return;
    try {
      const json = await request(`/api/guided-return-preparations/${encodeURIComponent(state.id)}/answers`, { method: 'POST', body: { question_id: q.id, answer: currentAnswer(q) } });
      render(json.preparation);
      if (json.uncertainty_confirmation?.message) show($('#return-prep-output'), json.uncertainty_confirmation.message);
    } catch (error) { show($('#return-prep-output'), error.message, true); }
  }
  async function goBack() {
    try { const json = await request(`/api/guided-return-preparations/${encodeURIComponent(state.id)}/back`, { method: 'POST', body: {} }); render(json.preparation); }
    catch (error) { show($('#return-prep-output'), error.message, true); }
  }
  function showWhy() {
    const q = state.preparation?.current_question; if (!q?.why) return;
    const box = $('#return-prep-help'); box.classList.remove('hidden'); box.textContent = q.why;
  }
  async function downloadPdf(endpoint, filename) {
    const output = $('#return-prep-review-output'); clear(output);
    try {
      const response = await fetch(endpoint, { credentials: 'include', headers: { 'x-return-preparation-token': state.token } });
      if (!response.ok) { const json = await response.json().catch(() => ({})); throw new Error(json.error || text('The draft could not be created.', 'No se pudo crear el borrador.')); }
      const blob = await response.blob(); const url = URL.createObjectURL(blob); const link = document.createElement('a'); link.href = url; link.download = filename; document.body.appendChild(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
      show(output, text('Your draft download is ready. It is marked not filed.', 'Su descarga está lista. Está marcada como no presentada.'));
    } catch (error) { show(output, error.message, true); }
  }
  async function requestReview() {
    const output = $('#return-prep-review-output'); clear(output);
    try {
      const json = await request(`/api/guided-return-preparations/${encodeURIComponent(state.id)}/request-review`, { method: 'POST', body: {} });
      show(output, json.message || text('Your optional review request was saved. No charge was created.', 'Su solicitud de revisión opcional fue guardada. No se creó ningún cobro.'));
    } catch (error) { show(output, error.message, true); }
  }

  async function init() {
    if (!document.body.matches('[data-guided-return-preparation-page="true"]')) return;
    translateStatic();
    $('#return-prep-answer-form')?.addEventListener('submit', submitAnswer);
    $('#return-prep-back')?.addEventListener('click', goBack);
    $('#return-prep-why')?.addEventListener('click', showWhy);
    $('#return-prep-download-review')?.addEventListener('click', () => downloadPdf(`/api/guided-return-preparations/${encodeURIComponent(state.id)}/review-draft.pdf`, 'justice-tax-solutions-2025-federal-review-draft.pdf'));
    $('#return-prep-download-official')?.addEventListener('click', () => downloadPdf(`/api/guided-return-preparations/${encodeURIComponent(state.id)}/official-simple-1040-sample.pdf`, 'sample-2025-form-1040-draft-not-filed.pdf'));
    $('#return-prep-download-schedule-eic')?.addEventListener('click', () => downloadPdf(`/api/guided-return-preparations/${encodeURIComponent(state.id)}/official-schedule-eic-sample.pdf`, 'sample-2025-schedule-eic-draft-not-filed.pdf'));
    $('#return-prep-download-schedule-8812')?.addEventListener('click', () => downloadPdf(`/api/guided-return-preparations/${encodeURIComponent(state.id)}/official-schedule-8812-sample.pdf`, 'sample-2025-schedule-8812-draft-not-filed.pdf'));
    $('#return-prep-request-review')?.addEventListener('click', requestReview);
    await loadOrCreate();
  }
  document.addEventListener('DOMContentLoaded', init);
})();
