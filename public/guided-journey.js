(() => {
  'use strict';

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  const spanish = () => document.body.classList.contains('jts-es') || new URL(location.href).searchParams.get('language') === 'es' || localStorage.getItem('jts_language') === 'es';
  const txt = (en, es) => spanish() ? es : en;
  const storageKey = 'jts_guided_journey_v1';
  let state = { id: '', token: '', journey: null };

  function safeText(value) { return String(value == null ? '' : value); }
  function readSaved() {
    try { return JSON.parse(localStorage.getItem(storageKey) || '{}'); } catch { return {}; }
  }
  function saveState() {
    try { localStorage.setItem(storageKey, JSON.stringify({ id: state.id, token: state.token })); } catch {}
  }
  function clearSaved() {
    try { localStorage.removeItem(storageKey); } catch {}
  }
  async function request(path, { method = 'GET', body, token = state.token } = {}) {
    const response = await fetch(path, {
      method,
      credentials: 'include',
      headers: { ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...(token ? { 'x-journey-token': token } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body)
    });
    const raw = await response.text();
    let json = {};
    try { json = raw ? JSON.parse(raw) : {}; } catch { json = { ok: false }; }
    if (!response.ok || json.ok === false) throw new Error(json.error || txt('We could not complete that request.', 'No pudimos completar esa solicitud.'));
    return json;
  }
  function showMessage(el, message, kind = '') {
    if (!el) return;
    el.classList.add('show');
    el.classList.toggle('error', kind === 'error');
    el.textContent = message;
  }
  function hideMessage(el) {
    if (!el) return;
    el.classList.remove('show', 'error');
    el.textContent = '';
  }

  function showUncertaintyConfirmation(confirmation) {
    const output = $('#guided-output');
    if (!output || !confirmation || !confirmation.message) return;
    output.classList.add('show');
    output.classList.remove('error');
    output.replaceChildren();
    const strong = document.createElement('strong');
    strong.textContent = txt('Saved for follow-up. ', 'Guardado para seguimiento. ');
    const span = document.createElement('span'); span.textContent = confirmation.message;
    output.append(strong, span);
    if (confirmation.human_help_suggested) {
      const link = document.createElement('a');
      link.className = 'button secondary uncertainty-confirmation-link';
      link.href = spanish() ? '/human-only-tax-help.html?language=es' : '/human-only-tax-help.html';
      link.textContent = txt('Request a free human consultation', 'Solicitar una consulta humana gratis');
      output.appendChild(link);
    }
  }
  function createList(items, renderer) {
    const ul = document.createElement('ul');
    ul.className = 'guided-list';
    for (const item of items || []) {
      const li = document.createElement('li');
      renderer(li, item);
      ul.appendChild(li);
    }
    return ul;
  }

  function applySharedSpanishLabels() {
    if (!spanish()) return;
    const replacements = {
      '#guided-section-label': 'Para comenzar',
      '#guided-progress-text': 'Su primera pregunta está lista.',
      '#guided-progress-note': 'Su camino puede agregar o quitar secciones según cambien sus respuestas.',
      '#guided-cost-label': 'Costo actual: $0',
      '#guided-question-heading': 'Cargando su próxima pregunta…',
      '#guided-why-button': '¿Por qué preguntan esto?',
      '#guided-ai-button': 'Activar explicaciones opcionales con IA',
      '#guided-human-switch': 'Hablar con una persona',
      '#guided-back-button': 'Atrás',
      '#guided-continue-button': 'Continuar',
      '#guided-uncertainty-heading': '¿Qué le ayudaría?',
      '#guided-uncertainty-note': 'Esto nos ayuda a darle el próximo paso correcto. Puede continuar sin usar IA.',
      '#guided-ai-status': 'La ayuda con IA está desactivada.',
      '#guided-ai-toggle-side': 'Cambiar opción de IA'
    };
    for (const [selector, value] of Object.entries(replacements)) { const el = $(selector); if (el) el.textContent = value; }
    const sideHeadings = $$('.guided-side-card h2');
    if (sideHeadings[0]) sideHeadings[0].textContent = 'Lo que puede necesitar';
    if (sideHeadings[1]) sideHeadings[1].textContent = 'Sus opciones';
    const sideKicker = $('.guided-side-card .kicker');
    if (sideKicker) sideKicker.textContent = 'Su camino hasta ahora';
    const humanLinks = $$('a[href^="/human-only-tax-help"]');
    humanLinks.forEach((link) => { link.href = '/human-only-tax-help.html?language=es'; if (link.classList.contains('button')) link.textContent = 'Consulta humana gratis'; });
    const summary = $('#guided-summary-card');
    if (summary) {
      const kicker = $('.kicker', summary); const h2 = $('h2', summary); const h3 = $('h3', summary); const small = $('.small', summary);
      if (kicker) kicker.textContent = 'Su plan tributario inicial';
      if (h2) h2.textContent = 'Terminó las preguntas guiadas.';
      if (h3) h3.textContent = 'Guardar este plan inicial';
      if (small) small.textContent = 'Necesita una cuenta para abrir después un asunto tributario guardado. También puede revisar el plan ahora sin guardarlo.';
      const labels = $$('label', summary); if (labels[0]) labels[0].textContent = 'Nombre'; if (labels[1]) labels[1].textContent = 'Correo electrónico'; if (labels[2]) labels[2].textContent = 'Teléfono, opcional';
      const continueReturn = $('#guided-continue-return'); if (continueReturn) continueReturn.textContent = 'Continuar preparando mi declaración federal de 2025';
      const saveButton = $('button[type="submit"]', summary); if (saveButton) saveButton.textContent = 'Guardar mi plan inicial';
      const signup = $('a[href^="/signup"]', summary); if (signup) { signup.textContent = 'Crear una cuenta'; signup.href = '/signup.html?language=es'; }
      const human = $('a[href^="/human-only-tax-help"]', summary); if (human) { human.textContent = 'Solicitar ayuda humana'; human.href = '/human-only-tax-help.html?language=es'; }
    }
  }

  function isUncertainValue(value) {
    return value === 'not_sure' || (Array.isArray(value) && value.includes('not_sure'));
  }

  function updateUncertaintyPanel(question) {
    const panel = $('#guided-uncertainty-panel');
    if (!panel) return;
    const selected = (() => {
      if ((question.options || []).length) return isUncertainValue($$('input[name="guided_answer"]:checked').map((input) => input.value));
      if (question.type === 'date_or_unknown') return Boolean($('#guided-date-unknown')?.checked);
      return Boolean($('#guided-text-unknown')?.checked);
    })();
    panel.classList.toggle('hidden', !selected);
    if (!selected) {
      $$('input[name="guided_uncertainty_reason"]', panel).forEach((input) => { input.checked = false; });
      $('#guided-uncertainty-human-link')?.classList.add('hidden');
      return;
    }
    const first = $('input[name="guided_uncertainty_reason"]', panel);
    if (first && !document.querySelector('input[name="guided_uncertainty_reason"]:checked')) first.checked = true;
    const reason = document.querySelector('input[name="guided_uncertainty_reason"]:checked')?.value || '';
    $('#guided-uncertainty-human-link')?.classList.toggle('hidden', reason !== 'human_help');
  }

  function renderUncertaintyReasons(question) {
    const panel = $('#guided-uncertainty-panel');
    const target = $('#guided-uncertainty-reasons');
    if (!panel || !target) return;
    target.replaceChildren();
    $('#guided-uncertainty-heading').textContent = question.uncertainty_prompt || txt('What would help?', '¿Qué le ayudaría?');
    $('#guided-uncertainty-note').textContent = question.uncertainty_prompt_note || txt('This helps us give you the right next step. You can continue without using AI.', 'Esto nos ayuda a darle el próximo paso correcto. Puede continuar sin usar IA.');
    for (const reason of question.uncertainty_reasons || []) {
      const label = document.createElement('label');
      label.className = 'guided-uncertainty-reason';
      const input = document.createElement('input');
      input.type = 'radio'; input.name = 'guided_uncertainty_reason'; input.value = reason.key;
      input.id = `guided-uncertainty-${reason.key}`;
      const span = document.createElement('span'); span.textContent = reason.label;
      label.htmlFor = input.id; label.append(input, span); target.appendChild(label);
      input.addEventListener('change', () => {
        updateUncertaintyPanel(question);
        if (input.checked && input.value === 'need_explanation') showHelp();
      });
    }
    panel.classList.add('hidden');
  }

  function renderOptions(question) {
    const wrap = document.createElement('div');
    wrap.className = 'guided-answer-options';
    const multi = question.type === 'multi';
    for (const option of question.options || []) {
      const label = document.createElement('label');
      label.className = `guided-answer-option${option.is_uncertainty_option ? ' is-uncertainty' : ''}`;
      const input = document.createElement('input');
      input.type = multi ? 'checkbox' : 'radio';
      input.name = 'guided_answer';
      input.value = option.id;
      input.id = `guided-answer-${question.id}-${option.id}`;
      const span = document.createElement('span');
      span.textContent = option.label;
      label.htmlFor = input.id;
      label.append(input, span);
      wrap.appendChild(label);
      input.addEventListener('change', () => {
        if (multi && input.checked && (input.value === 'not_sure' || input.value === 'none')) {
          $$('input[name="guided_answer"]', wrap).forEach((other) => { if (other !== input) other.checked = false; });
        } else if (multi && input.checked) {
          $$('input[name="guided_answer"]', wrap).forEach((other) => { if (other.value === 'not_sure' || other.value === 'none') other.checked = false; });
        }
        updateUncertaintyPanel(question);
      });
    }
    return wrap;
  }

  function renderAnswerControl(question) {
    const target = $('#guided-answer-control');
    target.replaceChildren();
    renderUncertaintyReasons(question);
    if ((question.options || []).length) {
      target.appendChild(renderOptions(question));
      return;
    }
    if (question.type === 'date_or_unknown') {
      const label = document.createElement('label'); label.htmlFor = 'guided-date-answer'; label.textContent = txt('Enter the date shown', 'Ingrese la fecha indicada');
      const input = document.createElement('input'); input.id = 'guided-date-answer'; input.type = 'date'; input.name = 'guided_answer_date';
      const unknown = document.createElement('label'); unknown.className = 'guided-answer-option is-uncertainty'; unknown.htmlFor = 'guided-date-unknown';
      const check = document.createElement('input'); check.id = 'guided-date-unknown'; check.type = 'checkbox'; check.name = 'guided_answer_unknown';
      const span = document.createElement('span'); span.textContent = txt("I'm not sure yet", 'No estoy seguro todavía'); unknown.append(check, span);
      check.addEventListener('change', () => { if (check.checked) input.value = ''; input.disabled = check.checked; updateUncertaintyPanel(question); });
      input.addEventListener('input', () => { if (input.value) { check.checked = false; input.disabled = false; updateUncertaintyPanel(question); } });
      target.append(label, input, unknown);
      return;
    }
    const label = document.createElement('label'); label.htmlFor = 'guided-text-answer'; label.textContent = txt('Your answer', 'Su respuesta');
    const input = question.max_length && question.max_length > 180 ? document.createElement('textarea') : document.createElement('input');
    input.id = 'guided-text-answer'; input.name = 'guided_answer_text'; input.maxLength = question.max_length || 1200;
    input.placeholder = question.hint || txt('Enter your answer', 'Ingrese su respuesta');
    target.append(label, input);
    if (question.allows_uncertainty) {
      const unknown = document.createElement('label'); unknown.className = 'guided-answer-option is-uncertainty'; unknown.htmlFor = 'guided-text-unknown';
      const check = document.createElement('input'); check.id = 'guided-text-unknown'; check.type = 'checkbox'; check.name = 'guided_answer_unknown';
      const span = document.createElement('span'); span.textContent = txt("I'm not sure yet", 'No estoy seguro todavía'); unknown.append(check, span);
      check.addEventListener('change', () => { if (check.checked) input.value = ''; input.disabled = check.checked; updateUncertaintyPanel(question); });
      input.addEventListener('input', () => { if (input.value) { check.checked = false; input.disabled = false; updateUncertaintyPanel(question); } });
      target.appendChild(unknown);
    }
  }

  function currentAnswer() {
    const question = state.journey && state.journey.current_question;
    if (!question) return '';
    let value = '';
    if (question.type === 'multi') value = $$('input[name="guided_answer"]:checked').map((input) => input.value);
    else if ((question.options || []).length) value = $('input[name="guided_answer"]:checked')?.value || '';
    else if (question.type === 'date_or_unknown') value = $('#guided-date-unknown')?.checked ? 'not_sure' : ($('#guided-date-answer')?.value || '');
    else value = $('#guided-text-unknown')?.checked ? 'not_sure' : ($('#guided-text-answer')?.value || '');
    if (!isUncertainValue(value)) return value;
    const reason = $('input[name="guided_uncertainty_reason"]:checked')?.value || 'unsure_general';
    return { value, uncertainty_reason: reason };
  }

  function renderTaxMap(journey) {
    const target = $('#guided-tax-map');
    const items = journey.tax_map || [];
    if (!items.length) { target.textContent = txt('No tax sections have been identified yet.', 'Todavía no se identificaron secciones tributarias.'); return; }
    target.replaceChildren(createList(items, (li, item) => {
      li.className = 'guided-map-item';
      const strong = document.createElement('strong'); strong.textContent = item.label;
      const small = document.createElement('small'); small.textContent = item.reason;
      li.append(strong, small);
    }));
  }

  function renderChecklist(journey) {
    const target = $('#guided-checklist');
    const items = journey.missing_information || [];
    if (!items.length) { target.textContent = txt('We will build this list as you answer.', 'Crearemos esta lista mientras responde.'); return; }
    target.replaceChildren(createList(items.slice(0, 12), (li, item) => {
      const strong = document.createElement('strong'); strong.textContent = item.label;
      li.appendChild(strong);
      if (item.reason) { const small = document.createElement('small'); small.textContent = item.reason; li.appendChild(small); }
    }));
  }

  function renderAiStatus(journey) {
    const active = journey.ai_preference === 'question_help_only' && journey.ai_question_help_consent;
    $('#guided-ai-status').textContent = active
      ? txt('Optional AI explanations are on. They are used only when you ask for an explanation.', 'Las explicaciones opcionales con IA están activadas. Se usan solamente cuando usted pide una explicación.')
      : txt('AI help is off. Built-in explanations and human help remain available.', 'La ayuda con IA está desactivada. Las explicaciones integradas y la ayuda humana siguen disponibles.');
    $('#guided-ai-button').textContent = active ? txt('Turn off AI explanations', 'Desactivar explicaciones con IA') : txt('Turn on optional AI explanations', 'Activar explicaciones opcionales con IA');
  }

  function renderSummary(journey) {
    $('#guided-question-card').classList.add('hidden');
    $('#guided-summary-card').classList.remove('hidden');
    const summary = journey.summary || {};
    $('#guided-summary-message').textContent = [summary.free_message || journey.free_status || '', summary.uncertainty_message || ''].filter(Boolean).join(' ');
    const grid = $('#guided-summary-grid');
    grid.replaceChildren();
    const sections = [
      { title: txt('Likely tax sections', 'Secciones tributarias probables'), items: (summary.tax_map || journey.tax_map || []).map((item) => item.label) },
      { title: txt('Answers to confirm', 'Respuestas por confirmar'), items: (summary.uncertainty_items || []).map((item) => item.label) },
      { title: txt('Records and facts to gather', 'Documentos y datos para reunir'), items: (summary.records_to_gather || summary.missing_information || journey.missing_information || []).filter((item) => !item.uncertainty_reason).map((item) => item.label) },
      { title: txt('Other items to clarify', 'Otros puntos para aclarar'), items: (summary.items_to_clarify || journey.items_to_clarify || []).map((item) => item.message) },
      { title: txt('When human help may be useful', 'Cuándo puede ser útil la ayuda humana'), items: (summary.professional_help || journey.professional_help || []).map((item) => item.reason) }
    ];
    for (const section of sections) {
      const card = document.createElement('div'); card.className = 'card';
      const h3 = document.createElement('h3'); h3.textContent = section.title; card.appendChild(h3);
      if (!section.items.length) { const p = document.createElement('p'); p.textContent = txt('Nothing additional is identified yet.', 'Todavía no se identificó nada adicional.'); card.appendChild(p); }
      else card.appendChild(createList(section.items, (li, item) => { li.textContent = safeText(item); }));
      grid.appendChild(card);
    }
  }

  function renderJourney(journey) {
    state.journey = journey;
    $('#guided-shell').classList.remove('hidden');
    $('#guided-intro')?.classList.add('hidden');
    $('#guided-intro-es')?.classList.add('hidden');
    const progress = journey.progress || {};
    $('#guided-progress-fill').style.width = `${progress.complete ? 100 : Math.max(4, progress.percent || 0)}%`;
    $('#guided-progress-text').textContent = progress.complete
      ? txt('Guided questions complete', 'Preguntas guiadas terminadas')
      : txt(`${progress.answered || 0} of ${progress.known_questions || 0} currently known questions answered`, `${progress.answered || 0} de ${progress.known_questions || 0} preguntas conocidas contestadas`);
    $('#guided-progress-note').textContent = progress.note || '';
    const confirmationCount = $('#guided-confirmation-count');
    const parts = [];
    if (progress.answers_to_confirm) parts.push(txt(`${progress.answers_to_confirm} answer${progress.answers_to_confirm === 1 ? '' : 's'} to confirm`, `${progress.answers_to_confirm} respuesta${progress.answers_to_confirm === 1 ? '' : 's'} por confirmar`));
    if (progress.documents_to_find) parts.push(txt(`${progress.documents_to_find} document item${progress.documents_to_find === 1 ? '' : 's'} to find`, `${progress.documents_to_find} documento${progress.documents_to_find === 1 ? '' : 's'} por encontrar`));
    confirmationCount.textContent = parts.join(' · ');
    confirmationCount.classList.toggle('hidden', !parts.length);
    renderTaxMap(journey); renderChecklist(journey); renderAiStatus(journey);
    if (!journey.current_question) { renderSummary(journey); return; }
    $('#guided-question-card').classList.remove('hidden');
    $('#guided-summary-card').classList.add('hidden');
    const q = journey.current_question;
    $('#guided-section-label').textContent = q.section_label || txt('Your tax questions', 'Sus preguntas tributarias');
    $('#guided-question-heading').textContent = q.text;
    $('#guided-question-hint').textContent = q.hint || '';
    const reminder = $('#guided-uncertainty-reminder');
    reminder.textContent = q.uncertainty_reassurance || txt('Take your time and choose the best answer you can.', 'Tómese su tiempo y elija la mejor respuesta que pueda.');
    reminder.classList.toggle('hidden', !q.allows_uncertainty);
    $('#guided-back-button').disabled = !journey.previous_question_id;
    $('#guided-help-box').classList.add('hidden');
    $('#guided-help-box').replaceChildren();
    hideMessage($('#guided-output'));
    renderAnswerControl(q);
    window.scrollTo({ top: Math.max(0, $('#guided-shell').offsetTop - 90), behavior: 'smooth' });
  }

  async function startJourney() {
    const output = $('#guided-output');
    try {
      const ref = localStorage.getItem('jts_ref') || '';
      const json = await request('/api/guided-journeys', { method: 'POST', token: '', body: { language: spanish() ? 'Español' : 'English', assistance_mode: 'guided', ai_preference: 'off', referral_code: ref } });
      state = { id: json.journey.id, token: json.access_token, journey: json.journey };
      saveState();
      renderJourney(json.journey);
    } catch (error) { showMessage(output, error.message, 'error'); }
  }

  async function resumeJourney() {
    const saved = readSaved();
    if (!saved.id || !saved.token) return false;
    state.id = saved.id; state.token = saved.token;
    try {
      const json = await request(`/api/guided-journeys/${encodeURIComponent(state.id)}`);
      renderJourney(json.journey);
      return true;
    } catch { clearSaved(); state = { id: '', token: '', journey: null }; return false; }
  }

  async function submitAnswer(event) {
    event.preventDefault();
    const output = $('#guided-output'); hideMessage(output);
    const question = state.journey && state.journey.current_question;
    if (!question) return;
    const answer = currentAnswer();
    try {
      const json = await request(`/api/guided-journeys/${encodeURIComponent(state.id)}/answers`, { method: 'POST', body: { question_id: question.id, answer } });
      renderJourney(json.journey);
      if (json.uncertainty_confirmation && json.uncertainty_confirmation.message) showUncertaintyConfirmation(json.uncertainty_confirmation);
    } catch (error) { showMessage(output, error.message, 'error'); }
  }

  async function goBack() {
    try { const json = await request(`/api/guided-journeys/${encodeURIComponent(state.id)}/back`, { method: 'POST', body: {} }); renderJourney(json.journey); }
    catch (error) { showMessage($('#guided-output'), error.message, 'error'); }
  }

  async function showHelp() {
    const box = $('#guided-help-box');
    box.classList.remove('hidden'); box.textContent = txt('Preparing an explanation…', 'Preparando una explicación…');
    try {
      const json = await request(`/api/guided-journeys/${encodeURIComponent(state.id)}/question-help`, { method: 'POST', body: { question: '' } });
      const help = json.help || {};
      box.replaceChildren();
      const strong = document.createElement('strong'); strong.textContent = help.title || txt('Why we ask this', 'Por qué preguntamos esto');
      const p = document.createElement('p'); p.textContent = help.explanation || '';
      box.append(strong, p);
      if (help.example) { const example = document.createElement('p'); example.textContent = `${txt('Example', 'Ejemplo')}: ${help.example}`; box.appendChild(example); }
      if ((help.what_to_check || []).length) box.appendChild(createList(help.what_to_check, (li, item) => { li.textContent = item; }));
      if (help.caution) { const caution = document.createElement('p'); caution.className = 'small'; caution.textContent = help.caution; box.appendChild(caution); }
      if (help.note) { const note = document.createElement('p'); note.className = 'small'; note.textContent = help.note; box.appendChild(note); }
    } catch (error) { box.textContent = error.message; }
  }

  async function toggleAi() {
    if (!state.journey) return;
    const active = state.journey.ai_preference === 'question_help_only' && state.journey.ai_question_help_consent;
    if (!active) {
      const allowed = window.confirm(txt(
        'Optional AI explanations receive only the current public question and a short clarification you choose to type. They do not receive your full tax answers or original documents. Turn this on?',
        'Las explicaciones opcionales con IA reciben solamente la pregunta pública actual y una aclaración breve que usted elija escribir. No reciben todas sus respuestas tributarias ni sus documentos originales. ¿Desea activarlas?'
      ));
      if (!allowed) return;
    }
    try {
      const json = await request(`/api/guided-journeys/${encodeURIComponent(state.id)}/ai-preference`, { method: 'POST', body: { preference: active ? 'off' : 'question_help_only', consent: !active } });
      renderJourney(json.journey);
    } catch (error) { showMessage($('#guided-output'), error.message, 'error'); }
  }

  async function startReturnPreparation() {
    const output = $('#guided-save-output'); hideMessage(output);
    if (!state.id || !state.token) {
      showMessage(output, txt('Your guided session could not be found. Please restart the guided questions.', 'No se encontró su sesión guiada. Reinicie las preguntas guiadas.'), 'error');
      return;
    }
    try {
      const json = await request(`/api/guided-journeys/${encodeURIComponent(state.id)}/return-preparation`, {
        method: 'POST',
        body: { sample_mode: true }
      });
      try {
        localStorage.setItem('jts_guided_return_preparation_v1', JSON.stringify({
          id: json.preparation.id,
          token: json.access_token,
          journey_id: state.id,
          journey_token: state.token
        }));
      } catch {}
      location.href = spanish() ? '/guided-return-preparation.html?language=es' : '/guided-return-preparation.html';
    } catch (error) {
      showMessage(output, error.message, 'error');
    }
  }

  async function savePlan(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const output = $('#guided-save-output'); hideMessage(output);
    const data = Object.fromEntries(new FormData(form).entries());
    try {
      const json = await request(`/api/guided-journeys/${encodeURIComponent(state.id)}/complete`, { method: 'POST', body: data });
      state.journey = json.journey;
      const message = json.case
        ? txt('Your starting plan was saved. Create or sign in to your account to open the saved matter.', 'Su plan inicial fue guardado. Cree una cuenta o inicie sesión para abrir el asunto guardado.')
        : txt('Your guided questions are complete.', 'Terminó las preguntas guiadas.');
      showMessage(output, message);
    } catch (error) { showMessage(output, error.message, 'error'); }
  }

  function translateHumanForm() {
    if (!spanish()) return;
    const form = $('#human-consultation-form'); if (!form) return;
    const card = form.closest('.card');
    const h2 = card && $('h2', card); if (h2) h2.textContent = 'Elija cómo desea recibir ayuda';
    const legend = $('legend', form); if (legend) legend.textContent = 'Preferencia sobre IA';
    const choices = $$('.choice-panel span', form);
    if (choices[0]) choices[0].innerHTML = '<strong>Sin IA — ayuda solamente humana</strong><small>Una persona atiende el asunto sin ayuda de IA para preguntas, documentos, resúmenes ni análisis.</small>';
    if (choices[1]) choices[1].innerHTML = '<strong>Ayuda primero con una persona</strong><small>Una persona dirige. La IA permanece desactivada a menos que usted dé un permiso separado después.</small>';
    const labelMap = [
      ['human-name','Nombre'],['human-email','Correo electrónico'],['human-phone','Teléfono'],['human-language','Idioma preferido'],
      ['human-person','¿Con quién prefiere hablar?'],['human-meeting-mode','Método de reunión preferido'],['human-preferred-times','Días y horarios que normalmente le convienen'],
      ['human-issue-summary','¿Qué tipo de ayuda necesita?']
    ];
    for (const [id, label] of labelMap) { const el = $(`label[for="${id}"]`, form); if (el) el.textContent = label; }
    $('#human-preferred-times').placeholder = 'Ejemplo: días de semana después de las 2 p. m., hora del Este';
    $('#human-issue-summary').placeholder = 'Describa brevemente sin números sensibles ni texto completo de documentos.';
    const consent = $('label[for="human-contact-consent"]', form); if (consent) { const input = $('#human-contact-consent'); consent.replaceChildren(input, document.createTextNode(' Acepto que Justice Tax Solutions se comunique conmigo sobre esta solicitud de consulta gratis.')); }
    $('button[type="submit"]', form).textContent = 'Solicitar mi consulta gratis';
    const selects = {
      'human-person': [['no_preference','Sin preferencia'],['tax_support_team','Equipo de apoyo tributario'],['tax_professional','Profesional tributario']],
      'human-meeting-mode': [['no_preference','Sin preferencia'],['phone','Teléfono'],['video','Video'],['in_person','En persona, cuando esté disponible']]
    };
    for (const [id, options] of Object.entries(selects)) { const select = $(`#${id}`); select.replaceChildren(...options.map(([value,label]) => { const o=document.createElement('option'); o.value=value; o.textContent=label; return o; })); }
    $('#human-language').value = 'Español';
    const aside = $('.human-consultation-layout aside');
    if (aside) {
      const kicker = $('.kicker', aside); const heading = $('h2', aside);
      if (kicker) kicker.textContent = 'Qué ocurre después'; if (heading) heading.textContent = 'Una persona revisa la solicitud.';
      const steps = $$('li', aside); const translations = [
        ['Recibimos su solicitud de contacto.','No se necesitan archivos tributarios sensibles para este primer paso.'],
        ['Una persona se comunica sobre un horario disponible.','La solicitud no garantiza una cita el mismo día.'],
        ['Usted explica la situación en privado.','Identificamos qué documentos y tipo de ayuda pueden ser apropiados.'],
        ['Usted decide si desea continuar.','El trabajo pagado comienza solamente después de que vea y acepte el alcance y el precio.']
      ];
      steps.forEach((li,i)=>{ if(!translations[i])return; li.replaceChildren(); const strong=document.createElement('strong');strong.textContent=translations[i][0];const span=document.createElement('span');span.textContent=translations[i][1];li.append(strong,span); });
    }
  }

  async function submitHumanConsultation(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const output = $('#human-consultation-output'); hideMessage(output);
    const payload = Object.fromEntries(new FormData(form).entries());
    payload.contact_consent = Boolean($('#human-contact-consent').checked);
    payload.language = spanish() ? 'Español' : payload.language;
    try {
      const json = await request('/api/human-consultations', { method: 'POST', body: payload, token: state.token || readSaved().token || '' });
      showMessage(output, json.message);
      form.reset();
      $('#human-assistance-no-ai').checked = true;
      if (spanish()) $('#human-language').value = 'Español';
      const title = form.closest('.card')?.querySelector('h2');
      if (title) title.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (error) { showMessage(output, error.message, 'error'); }
  }

  async function initGuidedPage() {
    if (!document.body.matches('[data-guided-journey-page="true"]')) return;
    applySharedSpanishLabels();
    $$('[data-start-mode="guided"]').forEach((button) => button.addEventListener('click', startJourney));
    $('#guided-answer-form')?.addEventListener('submit', submitAnswer);
    $('#guided-back-button')?.addEventListener('click', goBack);
    $('#guided-why-button')?.addEventListener('click', showHelp);
    $('#guided-ai-button')?.addEventListener('click', toggleAi);
    $('#guided-ai-toggle-side')?.addEventListener('click', toggleAi);
    $('#guided-save-form')?.addEventListener('submit', savePlan);
    $('#guided-continue-return')?.addEventListener('click', startReturnPreparation);
    const resumed = await resumeJourney();
    if (resumed) return;
  }

  function initHumanPage() {
    if (!document.body.matches('[data-human-help-page="true"]')) return;
    translateHumanForm();
    const saved = readSaved();
    state.id = saved.id || ''; state.token = saved.token || '';
    $('#human-journey-id').value = state.id;
    $('#human-referral-code').value = localStorage.getItem('jts_ref') || '';
    $('#human-consultation-form')?.addEventListener('submit', submitHumanConsultation);
    if (new URL(location.href).searchParams.get('submitted') === '1') showMessage($('#human-consultation-output'), txt('Your consultation request was received.', 'Recibimos su solicitud de consulta.'));
  }

  document.addEventListener('DOMContentLoaded', () => { initGuidedPage(); initHumanPage(); });
})();
