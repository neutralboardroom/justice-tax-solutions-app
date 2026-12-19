const crypto = require('crypto');

const TEMPLATES = {
  account_confirmation: {
    subject: { en: 'Confirm your Justice Tax Solutions account', es: 'Confirme su cuenta de Justice Tax Solutions' },
    heading: { en: 'Confirm your account', es: 'Confirme su cuenta' },
    body: { en: 'Use the secure link below to confirm your email address. The message does not contain tax documents or sensitive tax details.', es: 'Use el enlace seguro a continuación para confirmar su correo electrónico. El mensaje no contiene documentos tributarios ni datos tributarios sensibles.' },
    action: { en: 'Confirm email', es: 'Confirmar correo' }
  },
  password_reset: {
    subject: { en: 'Reset your Justice Tax Solutions password', es: 'Restablezca su contraseña de Justice Tax Solutions' },
    heading: { en: 'Reset your password', es: 'Restablezca su contraseña' },
    body: { en: 'Use this secure, time-limited link to reset your password. If you did not request it, you can ignore this message.', es: 'Use este enlace seguro y de tiempo limitado para restablecer su contraseña. Si no lo solicitó, puede ignorar este mensaje.' },
    action: { en: 'Reset password', es: 'Restablecer contraseña' }
  },
  mfa_recovery: {
    subject: { en: 'MFA recovery request', es: 'Solicitud de recuperación de MFA' },
    heading: { en: 'MFA recovery requires verification', es: 'La recuperación de MFA requiere verificación' },
    body: { en: 'A request was made to recover access to a protected account. Sign in or contact the owner through the normal support channel. No recovery code is included in this email.', es: 'Se solicitó recuperar el acceso a una cuenta protegida. Inicie sesión o comuníquese con el propietario por el canal normal de soporte. Este correo no incluye ningún código de recuperación.' },
    action: { en: 'Open secure account page', es: 'Abrir la página segura de la cuenta' }
  },
  intake_saved: {
    subject: { en: 'Your tax help request was saved', es: 'Se guardó su solicitud de ayuda tributaria' },
    heading: { en: 'Your request was saved', es: 'Se guardó su solicitud' },
    body: { en: 'Sign in to review what was received, what may still be needed, and the next step. Sensitive tax details are not included in this email.', es: 'Inicie sesión para revisar lo recibido, lo que aún puede faltar y el próximo paso. Este correo no incluye datos tributarios sensibles.' },
    action: { en: 'View dashboard', es: 'Ver panel' }
  },
  documents_requested: {
    subject: { en: 'Items are needed for your tax help request', es: 'Se necesitan elementos para su solicitud tributaria' },
    heading: { en: 'Please review your secure checklist', es: 'Revise su lista segura' },
    body: { en: 'Your secure dashboard has an updated checklist. We do not list private document names or tax details in ordinary email.', es: 'Su panel seguro tiene una lista actualizada. No incluimos nombres de documentos privados ni datos tributarios en correos ordinarios.' },
    action: { en: 'View checklist', es: 'Ver lista' }
  },
  consultation_request: {
    subject: { en: 'Tax help consultation request received', es: 'Recibimos su solicitud de consulta tributaria' },
    heading: { en: 'Consultation request received', es: 'Solicitud de consulta recibida' },
    body: { en: 'Your request is awaiting confirmation. Sign in for scheduling details and preparation steps.', es: 'Su solicitud está pendiente de confirmación. Inicie sesión para ver los detalles de programación y preparación.' },
    action: { en: 'View request', es: 'Ver solicitud' }
  },
  quote_ready: {
    subject: { en: 'Your Justice Tax Solutions quote is ready', es: 'Su cotización de Justice Tax Solutions está lista' },
    heading: { en: 'Review the scope and price', es: 'Revise el alcance y el precio' },
    body: { en: 'Sign in to review the service scope, exclusions, review level, price, and what happens after payment.', es: 'Inicie sesión para revisar el alcance, las exclusiones, el nivel de revisión, el precio y lo que sucede después del pago.' },
    action: { en: 'Review quote', es: 'Revisar cotización' }
  },
  payment_confirmation: {
    subject: { en: 'Payment received by Justice Tax Solutions', es: 'Justice Tax Solutions recibió su pago' },
    heading: { en: 'Payment received', es: 'Pago recibido' },
    body: { en: 'We received payment for a Justice Tax Solutions service. This does not mean a tax return or form was filed or that any government balance was paid.', es: 'Recibimos el pago de un servicio de Justice Tax Solutions. Esto no significa que se presentó una declaración o formulario ni que se pagó un saldo gubernamental.' },
    action: { en: 'See what happens next', es: 'Ver qué sucede ahora' }
  },
  draft_ready: {
    subject: { en: 'A tax document draft is ready for review', es: 'Un borrador tributario está listo para revisión' },
    heading: { en: 'Review your draft securely', es: 'Revise su borrador de forma segura' },
    body: { en: 'A draft is available in your secure dashboard. It is not filed or submitted and may still require professional review and corrections.', es: 'Hay un borrador disponible en su panel seguro. No se ha presentado y aún puede requerir revisión profesional y correcciones.' },
    action: { en: 'Review draft', es: 'Revisar borrador' }
  },
  professional_review_complete: {
    subject: { en: 'Professional review update', es: 'Actualización de revisión profesional' },
    heading: { en: 'A review update is available', es: 'Hay una actualización de revisión' },
    body: { en: 'Sign in to review the approved summary, corrections, or next action. Sensitive details remain in the secure platform.', es: 'Inicie sesión para revisar el resumen aprobado, las correcciones o el próximo paso. Los datos sensibles permanecen en la plataforma segura.' },
    action: { en: 'View review update', es: 'Ver actualización' }
  },
  correction_requested: {
    subject: { en: 'Information or corrections are needed', es: 'Se necesita información o correcciones' },
    heading: { en: 'Please review the requested changes', es: 'Revise los cambios solicitados' },
    body: { en: 'Your secure dashboard explains what needs attention. Private tax details are not included in this email.', es: 'Su panel seguro explica lo que requiere atención. Este correo no incluye datos tributarios privados.' },
    action: { en: 'Review requested changes', es: 'Revisar cambios solicitados' }
  },
  deadline_reminder: {
    subject: { en: 'Reminder: review the deadline shown in your tax document', es: 'Recordatorio: revise la fecha límite de su documento tributario' },
    heading: { en: 'A deadline may require attention', es: 'Una fecha límite puede requerir atención' },
    body: { en: 'Sign in to review the deadline information. Always confirm dates against the original government notice. This email does not contain the notice or private tax details.', es: 'Inicie sesión para revisar la información de la fecha límite. Confirme siempre las fechas con el aviso gubernamental original. Este correo no contiene el aviso ni datos tributarios privados.' },
    action: { en: 'Review secure summary', es: 'Revisar resumen seguro' }
  }
};

function languageKey(language = '') { return /^es|español|spanish/i.test(String(language || '')) ? 'es' : 'en'; }
function providerStatus(env = process.env) {
  const provider = env.RESEND_API_KEY ? 'resend' : env.SENDGRID_API_KEY ? 'sendgrid' : env.EMAIL_HTTP_ENDPOINT ? 'approved_http' : 'queue_only';
  const domainAuthenticated = String(env.EMAIL_DOMAIN_AUTHENTICATED || env.SPF_DKIM_DMARC_CONFIGURED || '').toLowerCase() === 'true';
  return { provider, configured: provider !== 'queue_only', domain_authenticated: domainAuthenticated, live_ready: provider !== 'queue_only' && domainAuthenticated && Boolean(env.EMAIL_FROM), from: env.EMAIL_FROM || '' };
}
function safeUrl(baseUrl, portalPath = '/') { const base = String(baseUrl || process.env.PUBLIC_BASE_URL || 'http://localhost:10000').replace(/\/$/, ''); const path = String(portalPath || '/').startsWith('/') ? portalPath : `/${portalPath}`; return `${base}${path}`; }
function escapeHtml(value = '') { return String(value || '').replace(/[&<>'"]/g, (char) => ({ '&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;' }[char])); }
function renderTemplate(templateKey, { language = 'English', portalUrl = '', displayName = '' } = {}) {
  const template = TEMPLATES[templateKey];
  if (!template) throw new Error(`Unknown transactional email template: ${templateKey}`);
  const lang = languageKey(language);
  const subject = template.subject[lang];
  const heading = template.heading[lang];
  const body = template.body[lang];
  const action = template.action[lang];
  const greeting = displayName ? (lang === 'es' ? `Hola ${displayName},` : `Hello ${displayName},`) : '';
  const text = [greeting, heading, body, portalUrl ? `${action}: ${portalUrl}` : '', lang === 'es' ? 'Por su seguridad, no responda con documentos tributarios ni números de identificación.' : 'For your security, do not reply with tax documents or identification numbers.'].filter(Boolean).join('\n\n');
  const html = `<!doctype html><html><body style="font-family:Arial,sans-serif;color:#13263a;line-height:1.55"><div style="max-width:620px;margin:auto;padding:24px"><h1 style="font-size:24px;color:#0c3b66">${escapeHtml(heading)}</h1>${greeting ? `<p>${escapeHtml(greeting)}</p>` : ''}<p>${escapeHtml(body)}</p>${portalUrl ? `<p><a href="${escapeHtml(portalUrl)}" style="display:inline-block;background:#0c5c78;color:white;padding:12px 18px;border-radius:8px;text-decoration:none">${escapeHtml(action)}</a></p>` : ''}<p style="font-size:13px;color:#586879">${escapeHtml(lang === 'es' ? 'Por su seguridad, no responda con documentos tributarios ni números de identificación.' : 'For your security, do not reply with tax documents or identification numbers.')}</p><p style="font-size:12px;color:#6b7785">Justice Tax Solutions is not the IRS or another government agency.</p></div></body></html>`;
  return { subject, text, html };
}

async function sendViaProvider({ to, subject, html, text, env = process.env, fetchImpl = fetch }) {
  const status = providerStatus(env);
  if (!status.live_ready) return { delivered: false, queued: true, provider: status.provider, reason: status.configured ? 'Sending domain authentication is not marked complete.' : 'No transactional email provider is configured.' };
  if (status.provider === 'resend') {
    const response = await fetchImpl('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json', ...(env.RESEND_IDEMPOTENCY_KEY ? { 'Idempotency-Key': env.RESEND_IDEMPOTENCY_KEY } : {}) }, body: JSON.stringify({ from: env.EMAIL_FROM, to: [to], subject, html, text, reply_to: env.EMAIL_REPLY_TO || undefined }) });
    if (!response.ok) throw new Error(`Resend error ${response.status}: ${(await response.text()).slice(0,300)}`);
    const json = await response.json();
    return { delivered: true, queued: false, provider: 'resend', provider_message_id: json.id || '' };
  }
  if (status.provider === 'sendgrid') {
    const response = await fetchImpl('https://api.sendgrid.com/v3/mail/send', { method: 'POST', headers: { Authorization: `Bearer ${env.SENDGRID_API_KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ personalizations: [{ to: [{ email: to }] }], from: { email: env.EMAIL_FROM }, subject, content: [{ type: 'text/plain', value: text }, { type: 'text/html', value: html }] }) });
    if (!response.ok) throw new Error(`SendGrid error ${response.status}: ${(await response.text()).slice(0,300)}`);
    return { delivered: true, queued: false, provider: 'sendgrid', provider_message_id: response.headers.get('x-message-id') || '' };
  }
  const response = await fetchImpl(env.EMAIL_HTTP_ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: env.EMAIL_HTTP_TOKEN ? `Bearer ${env.EMAIL_HTTP_TOKEN}` : undefined }, body: JSON.stringify({ from: env.EMAIL_FROM, to, subject, html, text }) });
  if (!response.ok) throw new Error(`Email provider error ${response.status}: ${(await response.text()).slice(0,300)}`);
  const json = await response.json().catch(() => ({}));
  return { delivered: true, queued: false, provider: 'approved_http', provider_message_id: json.id || '' };
}

const PROVIDER_EVENT_STATUS = Object.freeze({
  'email.sent': 'sent',
  'email.delivered': 'delivered',
  'email.delivery_delayed': 'delivery_delayed',
  'email.bounced': 'bounced',
  'email.complained': 'complained',
  'email.failed': 'failed',
  'email.suppressed': 'suppressed'
});

function applyProviderEvent({ store, provider = '', providerEventId = '', eventType = '', providerMessageId = '' } = {}) {
  if (!store) throw new Error('A storage adapter is required.');
  const cleanProvider = String(provider || '').slice(0, 40);
  const cleanEventId = String(providerEventId || '').slice(0, 180);
  const cleanEventType = String(eventType || 'unknown').slice(0, 80);
  const cleanMessageId = String(providerMessageId || '').slice(0, 180);
  const prior = cleanEventId ? store.find('email_provider_events', (row) => row.provider === cleanProvider && row.provider_event_id === cleanEventId && !row.deleted_at) : null;
  if (prior && prior.status === 'processed') return { duplicate: true, event: prior, message: null };
  const eventRecord = prior || store.insert('email_provider_events', { provider: cleanProvider, provider_event_id: cleanEventId, event_type: cleanEventType, provider_message_id: cleanMessageId, status: 'processing' });
  const message = cleanMessageId ? store.find('email_messages', (row) => row.provider === cleanProvider && row.provider_message_id === cleanMessageId && !row.deleted_at) : null;
  if (message) {
    const patch = { last_provider_event: cleanEventType, last_provider_event_at: new Date().toISOString() };
    const nextStatus = PROVIDER_EVENT_STATUS[cleanEventType] || '';
    if (nextStatus) patch.status = nextStatus;
    if (cleanEventType === 'email.delivered') patch.delivered_at = new Date().toISOString();
    if (cleanEventType === 'email.bounced') patch.bounced_at = new Date().toISOString();
    if (cleanEventType === 'email.complained') patch.complained_at = new Date().toISOString();
    store.update('email_messages', message.id, patch);
    store.insert('email_events', { message_id: message.id, event_type: cleanEventType, provider: cleanProvider, provider_event_id: cleanEventId, case_id: message.case_id || '', user_id: message.user_id || '' });
  }
  const completed = store.update('email_provider_events', eventRecord.id, { status: 'processed', matched_message: Boolean(message), processed_at: new Date().toISOString() }) || eventRecord;
  return { duplicate: false, event: completed, message: message ? store.find('email_messages', (row) => row.id === message.id) : null };
}

async function sendTransactionalEmail({ store, to, templateKey, language = 'English', portalPath = '/', displayName = '', caseId = '', userId = '', metadata = {}, env = process.env, fetchImpl = fetch } = {}) {
  const email = String(to || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('A valid recipient email is required.');
  const portalUrl = safeUrl(env.PUBLIC_BASE_URL, portalPath);
  const rendered = renderTemplate(templateKey, { language, portalUrl, displayName });
  const message = store.insert('email_messages', { id: `em_${crypto.randomBytes(10).toString('hex')}`, template_key: templateKey, recipient_hash: store.hashForAudit(email), case_id: caseId, user_id: userId, language, subject: rendered.subject, portal_path: portalPath, status: 'queued', metadata: { ...metadata, sensitive_content_included: false } });
  try {
    const result = await sendViaProvider({ to: email, ...rendered, env, fetchImpl });
    const updated = store.update('email_messages', message.id, { status: result.delivered ? 'sent' : 'queued_manual_or_provider_setup', provider: result.provider, provider_message_id: result.provider_message_id || '', delivery_note: result.reason || '', sent_at: result.delivered ? new Date().toISOString() : '' });
    store.insert('email_events', { message_id: message.id, event_type: result.delivered ? 'sent' : 'queued', provider: result.provider, case_id: caseId, user_id: userId });
    return { message: updated, result };
  } catch (error) {
    store.update('email_messages', message.id, { status: 'failed', error_summary: String(error.message || error).slice(0,500), failed_at: new Date().toISOString() });
    store.insert('email_events', { message_id: message.id, event_type: 'failed', case_id: caseId, user_id: userId, error_summary: String(error.message || error).slice(0,500) });
    throw error;
  }
}

module.exports = { TEMPLATES, PROVIDER_EVENT_STATUS, providerStatus, renderTemplate, sendViaProvider, sendTransactionalEmail, applyProviderEvent, safeUrl };
