'use strict';

const crypto = require('crypto');

const VERSION = '0.1.90';
const CURRENT_RETURN_YEAR = 2025;
const JOURNEY_MODES = {
  guided: {
    key: 'guided',
    label: 'Guided self-service',
    label_es: 'Autoservicio guiado',
    description: 'Answer one clear question at a time. Your answers determine what comes next. AI explanations are optional and off until you choose them.',
    description_es: 'Responda una pregunta clara a la vez. Sus respuestas determinan lo que sigue. Las explicaciones con IA son opcionales y permanecen desactivadas hasta que usted las elija.'
  },
  human_first: {
    key: 'human_first',
    label: 'Human-first help',
    label_es: 'Ayuda primero con una persona',
    description: 'Begin with a free consultation. A person leads the matter. You may later permit limited AI help, but it is not required.',
    description_es: 'Comience con una consulta gratis. Una persona dirige el asunto. Más adelante puede permitir ayuda limitada con IA, pero no es obligatoria.'
  },
  human_only: {
    key: 'human_only',
    label: 'No AI — human-only help',
    label_es: 'Sin IA — ayuda solamente humana',
    description: 'Request a free consultation and keep AI out of your questions, documents, summaries, and case handling.',
    description_es: 'Solicite una consulta gratis y mantenga la IA fuera de sus preguntas, documentos, resúmenes y manejo del caso.'
  }
};



const UNCERTAINTY_REASONS = {
  unsure_general: {
    key: 'unsure_general',
    label: 'Save this for follow-up',
    label_es: 'Guardar esto para revisarlo después',
    confirmation: 'That is okay. We saved this answer for follow-up and will not treat it as “No.”',
    confirmation_es: 'Está bien. Guardamos esta respuesta para revisarla después y no la trataremos como “No”.'
  },
  need_explanation: {
    key: 'need_explanation',
    label: 'I am not sure what this means',
    label_es: 'No estoy seguro de qué significa esto',
    confirmation: 'That is okay. We saved this question and will keep an explanation available. You can also ask a person for help.',
    confirmation_es: 'Está bien. Guardamos esta pregunta y mantendremos una explicación disponible. También puede pedir ayuda a una persona.'
  },
  need_document: {
    key: 'need_document',
    label: 'I need to find a document or record',
    label_es: 'Necesito encontrar un documento o registro',
    confirmation: 'That is okay. We added this to your document checklist so you can continue without guessing.',
    confirmation_es: 'Está bien. Agregamos esto a su lista de documentos para que pueda continuar sin adivinar.'
  },
  answer_later: {
    key: 'answer_later',
    label: 'Ask me again later',
    label_es: 'Pregúnteme de nuevo más tarde',
    confirmation: 'That is okay. We saved this answer for later and you can continue where it is safe to do so.',
    confirmation_es: 'Está bien. Guardamos esta respuesta para más tarde y puede continuar cuando sea seguro hacerlo.'
  },
  human_help: {
    key: 'human_help',
    label: 'I need help from a person',
    label_es: 'Necesito ayuda de una persona',
    confirmation: 'That is okay. We saved this question for human follow-up. You can continue or request a free human consultation now.',
    confirmation_es: 'Está bien. Guardamos esta pregunta para seguimiento humano. Puede continuar o solicitar ahora una consulta humana gratis.'
  }
};
const AI_PREFERENCES = {
  off: {
    key: 'off',
    label: 'AI help off',
    label_es: 'Ayuda con IA desactivada',
    question_help_allowed: false,
    document_ai_allowed: false,
    case_summary_ai_allowed: false
  },
  question_help_only: {
    key: 'question_help_only',
    label: 'Optional AI explanations only',
    label_es: 'Solo explicaciones opcionales con IA',
    question_help_allowed: true,
    document_ai_allowed: false,
    case_summary_ai_allowed: false
  },
  redacted_assistance: {
    key: 'redacted_assistance',
    label: 'Optional redacted AI assistance',
    label_es: 'Ayuda opcional con IA y datos redactados',
    question_help_allowed: true,
    document_ai_allowed: true,
    case_summary_ai_allowed: true
  },
  none: {
    key: 'none',
    label: 'No AI',
    label_es: 'Sin IA',
    question_help_allowed: false,
    document_ai_allowed: false,
    case_summary_ai_allowed: false
  }
};

function option(id, en, es) { return { id, label: en, label_es: es }; }
function langIsSpanish(language = '') { return /^es|español|spanish/i.test(String(language || '')); }
function textFor(value, language = 'English') {
  if (!value) return '';
  return langIsSpanish(language) ? (value.es || value.label_es || value.en || value.label || '') : (value.en || value.label || value.es || value.label_es || '');
}
function clean(value, max = 1200) { return String(value == null ? '' : value).trim().slice(0, max); }
function asArray(value) { return Array.isArray(value) ? value : (value == null || value === '' ? [] : [value]); }
function answerHas(answers, key, expected) {
  const value = answers[key];
  if (Array.isArray(value)) return value.includes(expected);
  return value === expected;
}
function anyAnswer(answers, key, values = []) { return values.some((value) => answerHas(answers, key, value)); }
function isAnswered(answers = {}, id = '') {
  if (!Object.prototype.hasOwnProperty.call(answers, id)) return false;
  const value = answers[id];
  if (Array.isArray(value)) return value.length > 0;
  return value !== '' && value !== null && value !== undefined;
}

function rawAnswerValue(raw) {
  return raw && typeof raw === 'object' && !Array.isArray(raw) && Object.prototype.hasOwnProperty.call(raw, 'value') ? raw.value : raw;
}
function rawUncertaintyReason(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return '';
  const key = clean(raw.uncertainty_reason || raw.uncertaintyReason || '', 60);
  return UNCERTAINTY_REASONS[key] ? key : '';
}
function answerIsUncertain(value) {
  return value === 'not_sure' || (Array.isArray(value) && value.includes('not_sure'));
}
function questionAllowsUncertainty(question = {}) {
  if (!question) return false;
  if (question.allow_uncertainty === false) return false;
  return question.type === 'text' || question.type === 'date_or_unknown' || (question.options || []).some((item) => item.id === 'not_sure');
}
function uncertaintyReasonLabel(reason = 'unsure_general', language = 'English') {
  const item = UNCERTAINTY_REASONS[reason] || UNCERTAINTY_REASONS.unsure_general;
  return langIsSpanish(language) ? item.label_es : item.label;
}
function uncertaintyConfirmation(question = {}, reason = 'unsure_general', language = 'English') {
  const item = UNCERTAINTY_REASONS[reason] || UNCERTAINTY_REASONS.unsure_general;
  const questionText = textFor(question.text, language);
  return {
    question_id: question.id || '',
    reason: item.key,
    reason_label: uncertaintyReasonLabel(item.key, language),
    message: langIsSpanish(language) ? item.confirmation_es : item.confirmation,
    question: questionText,
    human_help_suggested: item.key === 'human_help',
    document_follow_up: item.key === 'need_document'
  };
}

const QUESTIONS = [
  {
    id: 'goal', section: 'start', type: 'choice', required: true,
    text: { en: 'What would you like to do?', es: '¿Qué desea hacer?' },
    hint: { en: 'Choose the closest answer. You do not need to know a tax form number.', es: 'Elija la respuesta más cercana. No necesita saber el número de un formulario.' },
    why: { en: 'This creates the first part of your tax path and helps us skip questions that do not apply.', es: 'Esto crea la primera parte de su camino tributario y nos permite omitir preguntas que no aplican.' },
    options: [
      option('personal_return', 'Prepare a personal tax return', 'Preparar una declaración personal'),
      option('business_return', 'Prepare a business tax return', 'Preparar una declaración de negocio'),
      option('prior_return_review', 'Review a return I already filed', 'Revisar una declaración que ya presenté'),
      option('tax_notice', 'Understand a tax notice or letter', 'Entender un aviso o carta de impuestos'),
      option('tax_debt', 'Deal with taxes I owe or cannot pay', 'Atender impuestos que debo o no puedo pagar'),
      option('unfiled_returns', 'Catch up on unfiled returns', 'Poner al día declaraciones no presentadas'),
      option('not_sure', "I'm not sure yet", 'No estoy seguro todavía')
    ]
  },
  {
    id: 'tax_year', section: 'start', type: 'choice', required: true,
    text: { en: 'Which tax year are you working on?', es: '¿Con qué año tributario está trabajando?' },
    hint: { en: 'Choose the main year. We can add other years later.', es: 'Elija el año principal. Podemos agregar otros años después.' },
    why: { en: 'Tax forms, limits, credits, and deadlines can change from year to year.', es: 'Los formularios, límites, créditos y plazos pueden cambiar cada año.' },
    options: [
      option('2025', '2025', '2025'), option('2024', '2024', '2024'), option('2023', '2023', '2023'),
      option('2022_or_older', '2022 or older', '2022 o anterior'), option('multiple_years', 'More than one year', 'Más de un año'), option('not_sure', "I'm not sure yet", 'No estoy seguro todavía')
    ]
  },
  {
    id: 'already_filed', section: 'start', type: 'choice', required: true,
    when: (a) => anyAnswer(a, 'goal', ['personal_return','business_return','prior_return_review','not_sure']),
    text: { en: 'Was a return already filed for this year?', es: '¿Ya se presentó una declaración para este año?' },
    hint: { en: 'Choose “I’m not sure yet” if someone else may have filed it.', es: 'Elija “No estoy seguro todavía” si otra persona pudo haberla presentado.' },
    why: { en: 'A filed return may require a review or amendment instead of an original return.', es: 'Una declaración ya presentada puede requerir revisión o corrección en vez de una declaración original.' },
    options: [option('yes', 'Yes', 'Sí'), option('no', 'No', 'No'), option('not_sure', "I'm not sure yet", 'No estoy seguro todavía')]
  },
  {
    id: 'multiple_year_list', section: 'start', type: 'text', required: true, max_length: 120,
    when: (a) => answerHas(a, 'tax_year', 'multiple_years'),
    text: { en: 'Which years may be involved?', es: '¿Qué años pueden estar involucrados?' },
    hint: { en: 'Example: 2022, 2023, 2024, and 2025.', es: 'Ejemplo: 2022, 2023, 2024 y 2025.' },
    why: { en: 'Each year must be handled separately because the rules and forms may differ.', es: 'Cada año debe atenderse por separado porque las reglas y formularios pueden ser diferentes.' }
  },
  {
    id: 'marital_status', section: 'household', type: 'choice', required: true,
    when: (a) => anyAnswer(a, 'goal', ['personal_return','prior_return_review','unfiled_returns']) || (answerHas(a, 'goal', 'not_sure') && !answerHas(a, 'already_filed', 'yes')),
    text: { en: 'What was your marital status on December 31 of the tax year?', es: '¿Cuál era su estado civil el 31 de diciembre del año tributario?' },
    hint: { en: 'Choose the legal status that applied on the last day of the year.', es: 'Elija el estado legal que aplicaba el último día del año.' },
    why: { en: 'This can affect filing status, tax rates, deductions, and credit questions.', es: 'Esto puede afectar el estado civil tributario, las tasas, deducciones y créditos.' },
    options: [
      option('unmarried', 'Unmarried', 'Soltero/a'), option('married', 'Married', 'Casado/a'),
      option('divorced', 'Divorced', 'Divorciado/a'), option('widowed', 'Widowed', 'Viudo/a'),
      option('legally_separated', 'Legally separated', 'Separado/a legalmente'), option('not_sure', "I'm not sure yet", 'No estoy seguro todavía')
    ]
  },
  {
    id: 'spouse_lived_apart', section: 'household', type: 'choice', required: true,
    when: (a) => answerHas(a, 'marital_status', 'married'),
    text: { en: 'Did you and your spouse live apart during the last six months of the year?', es: '¿Usted y su cónyuge vivieron separados durante los últimos seis meses del año?' },
    hint: { en: 'Temporary absences may be treated differently from living apart.', es: 'Las ausencias temporales pueden tratarse de manera diferente.' },
    why: { en: 'This may affect which filing statuses need to be considered.', es: 'Esto puede afectar qué estados civiles tributarios deben considerarse.' },
    options: [option('yes', 'Yes', 'Sí'), option('no', 'No', 'No'), option('not_sure', "I'm not sure yet", 'No estoy seguro todavía')]
  },
  {
    id: 'dependents', section: 'household', type: 'choice', required: true,
    when: (a) => anyAnswer(a, 'goal', ['personal_return','prior_return_review','unfiled_returns']),
    text: { en: 'Did any children or other people live with you or receive most of their support from you?', es: '¿Algún hijo u otra persona vivió con usted o recibió de usted la mayor parte de su manutención?' },
    hint: { en: 'Do not enter Social Security numbers here.', es: 'No escriba números de Seguro Social aquí.' },
    why: { en: 'Household facts may affect dependents, filing status, and several credits.', es: 'Los datos del hogar pueden afectar dependientes, estado civil tributario y varios créditos.' },
    options: [option('yes', 'Yes', 'Sí'), option('no', 'No', 'No'), option('not_sure', "I'm not sure yet", 'No estoy seguro todavía')]
  },
  {
    id: 'dependent_count', section: 'household', type: 'choice', required: true,
    when: (a) => answerHas(a, 'dependents', 'yes'),
    text: { en: 'How many people may qualify as dependents?', es: '¿Cuántas personas podrían calificar como dependientes?' },
    hint: { en: 'A later section can collect each person’s details.', es: 'Una sección posterior puede recopilar los datos de cada persona.' },
    why: { en: 'The number helps us plan the household and credit questions without asking for private identifiers yet.', es: 'La cantidad nos ayuda a preparar las preguntas del hogar y créditos sin pedir identificadores privados todavía.' },
    options: [option('1', '1', '1'), option('2', '2', '2'), option('3', '3', '3'), option('4_plus', '4 or more', '4 o más'), option('not_sure', "I'm not sure yet", 'No estoy seguro todavía')]
  },
  {
    id: 'residence_state', section: 'location', type: 'text', required: true, max_length: 120,
    when: (a) => anyAnswer(a, 'goal', ['personal_return','business_return','prior_return_review','unfiled_returns','not_sure']),
    text: { en: 'Where did you live during the tax year?', es: '¿Dónde vivió durante el año tributario?' },
    hint: { en: 'Enter the state and city. Example: Queens, New York.', es: 'Escriba el estado y la ciudad. Ejemplo: Queens, Nueva York.' },
    why: { en: 'Your residence can determine state and local return questions.', es: 'Su residencia puede determinar preguntas estatales y locales.' }
  },
  {
    id: 'moved_states', section: 'location', type: 'choice', required: true,
    when: (a) => anyAnswer(a, 'goal', ['personal_return','prior_return_review','unfiled_returns']),
    text: { en: 'Did you move between states or live in more than one state during the year?', es: '¿Se mudó entre estados o vivió en más de un estado durante el año?' },
    hint: { en: 'Include moves into or out of the United States.', es: 'Incluya mudanzas hacia o desde Estados Unidos.' },
    why: { en: 'Part-year and multi-state returns can require income allocation and additional state questions.', es: 'Las declaraciones de parte del año o de varios estados pueden requerir asignación de ingresos y preguntas adicionales.' },
    options: [option('yes', 'Yes', 'Sí'), option('no', 'No', 'No'), option('not_sure', "I'm not sure yet", 'No estoy seguro todavía')]
  },
  {
    id: 'states_involved', section: 'location', type: 'text', required: true, max_length: 240,
    when: (a) => answerHas(a, 'moved_states', 'yes'),
    text: { en: 'Which states were involved, and about when did you move?', es: '¿Qué estados estuvieron involucrados y aproximadamente cuándo se mudó?' },
    hint: { en: 'Example: New Jersey until May 15, then New York.', es: 'Ejemplo: Nueva Jersey hasta el 15 de mayo y luego Nueva York.' },
    why: { en: 'Dates and states help determine which resident and nonresident questions may apply.', es: 'Las fechas y los estados ayudan a determinar qué preguntas de residente o no residente pueden aplicar.' }
  },
  {
    id: 'worked_other_states', section: 'location', type: 'choice', required: true,
    when: (a) => anyAnswer(a, 'goal', ['personal_return','prior_return_review','unfiled_returns']),
    text: { en: 'Did you work or earn income in a state different from where you lived?', es: '¿Trabajó o recibió ingresos en un estado diferente de donde vivía?' },
    hint: { en: 'Include remote work, temporary jobs, and business activity in another state.', es: 'Incluya trabajo remoto, empleos temporales y actividad de negocio en otro estado.' },
    why: { en: 'Income earned in another state may create another return or a credit for tax paid elsewhere.', es: 'Los ingresos ganados en otro estado pueden crear otra declaración o un crédito por impuestos pagados en otro lugar.' },
    options: [option('yes', 'Yes', 'Sí'), option('no', 'No', 'No'), option('not_sure', "I'm not sure yet", 'No estoy seguro todavía')]
  },
  {
    id: 'income_categories', section: 'income', type: 'multi', required: true,
    when: (a) => anyAnswer(a, 'goal', ['personal_return','prior_return_review','unfiled_returns']),
    text: { en: 'Which types of income did you receive?', es: '¿Qué tipos de ingresos recibió?' },
    hint: { en: 'Select every type that may apply. You can change this later.', es: 'Seleccione todos los tipos que puedan aplicar. Puede cambiarlo después.' },
    why: { en: 'Your income types determine which sections and tax forms may be needed.', es: 'Sus tipos de ingreso determinan qué secciones y formularios pueden ser necesarios.' },
    options: [
      option('w2', 'W-2 wages', 'Salarios W-2'), option('self_employment', 'Gig work, freelance work, or a business', 'Trabajo por cuenta propia, independiente o negocio'),
      option('interest_dividends', 'Interest or dividends', 'Intereses o dividendos'), option('retirement', 'Retirement, pension, or IRA income', 'Ingresos de jubilación, pensión o IRA'),
      option('social_security', 'Social Security benefits', 'Beneficios del Seguro Social'), option('unemployment', 'Unemployment compensation', 'Compensación por desempleo'),
      option('investments', 'Stocks, cryptocurrency, or other investments', 'Acciones, criptomonedas u otras inversiones'), option('rental', 'Rental property', 'Propiedad de alquiler'),
      option('k1', 'Partnership, S corporation, estate, or trust K-1', 'K-1 de sociedad, corporación S, patrimonio o fideicomiso'),
      option('other', 'Other income', 'Otros ingresos'), option('none', 'No income', 'Sin ingresos'), option('not_sure', "I'm not sure yet", 'No estoy seguro todavía')
    ]
  },
  {
    id: 'w2_count', section: 'income', type: 'choice', required: true,
    when: (a) => answerHas(a, 'income_categories', 'w2'),
    text: { en: 'How many W-2 forms do you expect?', es: '¿Cuántos formularios W-2 espera recibir?' },
    hint: { en: 'Include W-2 forms from each employer.', es: 'Incluya formularios W-2 de cada empleador.' },
    why: { en: 'This helps create your document checklist and prevents a job from being missed.', es: 'Esto ayuda a crear su lista de documentos y evita omitir un empleo.' },
    options: [option('1', '1', '1'), option('2', '2', '2'), option('3_plus', '3 or more', '3 o más'), option('not_sure', "I'm not sure yet", 'No estoy seguro todavía')]
  },
  {
    id: 'self_employment_activity', section: 'income', type: 'text', required: true, max_length: 500,
    when: (a) => answerHas(a, 'income_categories', 'self_employment'),
    text: { en: 'What kind of gig work, freelance work, or business activity did you have?', es: '¿Qué tipo de trabajo independiente, por cuenta propia o actividad de negocio tuvo?' },
    hint: { en: 'Example: rideshare driving, online sales, consulting, home repair, or a retail business.', es: 'Ejemplo: viajes compartidos, ventas por internet, consultoría, reparaciones o negocio minorista.' },
    why: { en: 'Different activities may need separate income and expense records.', es: 'Diferentes actividades pueden requerir registros separados de ingresos y gastos.' }
  },
  {
    id: 'self_employment_documents', section: 'income', type: 'multi', required: true,
    when: (a) => answerHas(a, 'income_categories', 'self_employment'),
    text: { en: 'Which records do you have for this work?', es: '¿Qué registros tiene para este trabajo?' },
    hint: { en: 'Select what you have now. Missing records can be added to your checklist.', es: 'Seleccione lo que tiene ahora. Los registros faltantes se agregarán a su lista.' },
    why: { en: 'Income statements and expense records support the business-income calculation.', es: 'Los estados de ingresos y registros de gastos respaldan el cálculo de ingresos del negocio.' },
    options: [
      option('1099_nec', '1099-NEC', '1099-NEC'), option('1099_k', '1099-K', '1099-K'), option('platform_summary', 'App or platform annual summary', 'Resumen anual de aplicación o plataforma'),
      option('income_log', 'Income records or bank deposits', 'Registros de ingresos o depósitos bancarios'), option('expense_records', 'Expense receipts or records', 'Recibos o registros de gastos'),
      option('mileage', 'Mileage log', 'Registro de millas'), option('none', 'None yet', 'Ninguno todavía'), option('not_sure', "I'm not sure yet", 'No estoy seguro todavía')
    ]
  },
  {
    id: 'business_entity', section: 'business', type: 'choice', required: true,
    when: (a) => answerHas(a, 'goal', 'business_return'),
    text: { en: 'What type of business is this?', es: '¿Qué tipo de negocio es?' },
    hint: { en: 'Choose the legal or tax structure if you know it.', es: 'Elija la estructura legal o tributaria si la conoce.' },
    why: { en: 'The business structure determines the return type and the kind of professional help that may be needed.', es: 'La estructura del negocio determina el tipo de declaración y la ayuda profesional que puede ser necesaria.' },
    options: [
      option('sole_prop', 'Sole proprietor or single-member LLC reported on Schedule C', 'Propietario único o LLC de un miembro en Schedule C'),
      option('partnership', 'Partnership or multi-member LLC', 'Sociedad o LLC de varios miembros'), option('s_corp', 'S corporation', 'Corporación S'),
      option('c_corp', 'C corporation', 'Corporación C'), option('nonprofit', 'Nonprofit organization', 'Organización sin fines de lucro'),
      option('other', 'Other', 'Otro'), option('not_sure', "I'm not sure yet", 'No estoy seguro todavía')
    ]
  },
  {
    id: 'business_books', section: 'business', type: 'choice', required: true,
    when: (a) => answerHas(a, 'goal', 'business_return'),
    text: { en: 'How complete are the business records for the year?', es: '¿Qué tan completos están los registros del negocio para el año?' },
    hint: { en: 'Choose the closest answer. This does not judge the quality of the records.', es: 'Elija la respuesta más cercana. Esto no juzga la calidad de los registros.' },
    why: { en: 'Incomplete bookkeeping can affect how quickly a business return can be prepared.', es: 'La contabilidad incompleta puede afectar la rapidez con que se prepara una declaración de negocio.' },
    options: [
      option('complete', 'Profit and loss and records are complete', 'El estado de pérdidas y ganancias y los registros están completos'),
      option('mostly_complete', 'Mostly complete but some items are missing', 'Mayormente completos, pero faltan algunos datos'),
      option('needs_cleanup', 'Records need cleanup or organization', 'Los registros necesitan limpieza u organización'),
      option('none', 'No bookkeeping has been completed', 'No se ha completado la contabilidad'),
      option('not_sure', "I'm not sure yet", 'No estoy seguro todavía')
    ]
  },
  {
    id: 'business_payroll_sales_tax', section: 'business', type: 'multi', required: true,
    when: (a) => answerHas(a, 'goal', 'business_return'),
    text: { en: 'Did the business have payroll, sales tax, or workers in more than one state?', es: '¿El negocio tuvo nómina, impuesto sobre ventas o trabajadores en más de un estado?' },
    hint: { en: 'Select every item that may apply.', es: 'Seleccione todos los elementos que puedan aplicar.' },
    why: { en: 'Payroll, sales tax, and multi-state activity can require separate filings and specialized review.', es: 'La nómina, el impuesto sobre ventas y la actividad en varios estados pueden requerir declaraciones separadas y revisión especializada.' },
    options: [
      option('payroll', 'Payroll or employees', 'Nómina o empleados'), option('sales_tax', 'Sales tax collection or filings', 'Cobro o declaraciones de impuesto sobre ventas'),
      option('multi_state', 'Workers or business activity in more than one state', 'Trabajadores o actividad en más de un estado'), option('none', 'None of these', 'Ninguno de estos'),
      option('not_sure', "I'm not sure yet", 'No estoy seguro todavía')
    ]
  },
  {
    id: 'childcare', section: 'credits', type: 'choice', required: true,
    when: (a) => answerHas(a, 'dependents', 'yes') && anyAnswer(a, 'goal', ['personal_return','prior_return_review','unfiled_returns']),
    text: { en: 'Did you pay for childcare or dependent care so you could work or look for work?', es: '¿Pagó cuidado de niños o dependientes para poder trabajar o buscar trabajo?' },
    hint: { en: 'This may include daycare, babysitting, day camp, or care for another qualifying person.', es: 'Esto puede incluir guardería, niñera, campamento diurno o cuidado de otra persona que califique.' },
    why: { en: 'These expenses may lead to additional credit questions.', es: 'Estos gastos pueden llevar a preguntas adicionales sobre créditos.' },
    options: [option('yes', 'Yes', 'Sí'), option('no', 'No', 'No'), option('not_sure', "I'm not sure yet", 'No estoy seguro todavía')]
  },
  {
    id: 'education', section: 'credits', type: 'choice', required: true,
    when: (a) => anyAnswer(a, 'goal', ['personal_return','prior_return_review','unfiled_returns']),
    text: { en: 'Did you, your spouse, or a dependent attend college or another eligible school?', es: '¿Usted, su cónyuge o un dependiente asistió a una universidad u otra escuela elegible?' },
    hint: { en: 'Include tuition statements such as Form 1098-T.', es: 'Incluya estados de matrícula como el Formulario 1098-T.' },
    why: { en: 'Education expenses may affect credits or deductions.', es: 'Los gastos de educación pueden afectar créditos o deducciones.' },
    options: [option('yes', 'Yes', 'Sí'), option('no', 'No', 'No'), option('not_sure', "I'm not sure yet", 'No estoy seguro todavía')]
  },
  {
    id: 'marketplace_health', section: 'credits', type: 'choice', required: true,
    when: (a) => anyAnswer(a, 'goal', ['personal_return','prior_return_review','unfiled_returns']),
    text: { en: 'Did anyone on the return have health insurance through a federal or state Marketplace?', es: '¿Alguna persona en la declaración tuvo seguro médico por un Mercado federal o estatal?' },
    hint: { en: 'You may receive Form 1095-A.', es: 'Puede recibir el Formulario 1095-A.' },
    why: { en: 'Marketplace coverage can require a premium tax credit calculation.', es: 'La cobertura del Mercado puede requerir un cálculo del crédito tributario de primas.' },
    options: [option('yes', 'Yes', 'Sí'), option('no', 'No', 'No'), option('not_sure', "I'm not sure yet", 'No estoy seguro todavía')]
  },
  {
    id: 'deduction_categories', section: 'deductions', type: 'multi', required: true,
    when: (a) => anyAnswer(a, 'goal', ['personal_return','prior_return_review','unfiled_returns']),
    text: { en: 'Which of these expenses or situations may apply?', es: '¿Cuáles de estos gastos o situaciones pueden aplicar?' },
    hint: { en: 'Select everything that may apply. This does not mean every item will create a deduction.', es: 'Seleccione todo lo que pueda aplicar. Esto no significa que cada elemento generará una deducción.' },
    why: { en: 'These answers help decide whether standard or itemized deduction questions should be explored.', es: 'Estas respuestas ayudan a decidir si deben explorarse preguntas sobre deducción estándar o detallada.' },
    options: [
      option('mortgage', 'Home mortgage interest or real estate taxes', 'Intereses hipotecarios o impuestos sobre bienes raíces'),
      option('charity', 'Charitable contributions', 'Contribuciones caritativas'), option('medical', 'Large medical or dental expenses', 'Gastos médicos o dentales importantes'),
      option('student_loan', 'Student loan interest', 'Intereses de préstamos estudiantiles'), option('ira_hsa', 'IRA or HSA contributions', 'Contribuciones a IRA o HSA'),
      option('none', 'None of these', 'Ninguno de estos'), option('not_sure', "I'm not sure yet", 'No estoy seguro todavía')
    ]
  },
  {
    id: 'foreign_activity', section: 'special', type: 'choice', required: true,
    when: (a) => anyAnswer(a, 'goal', ['personal_return','business_return','prior_return_review','unfiled_returns']),
    text: { en: 'Did you have foreign income, foreign accounts, foreign assets, or ownership in a foreign business?', es: '¿Tuvo ingresos, cuentas, activos o participación en un negocio extranjero?' },
    hint: { en: 'Choose “I’m not sure yet” if you had any account or property outside the United States.', es: 'Elija “No estoy seguro todavía” si tuvo alguna cuenta o propiedad fuera de Estados Unidos.' },
    why: { en: 'Foreign reporting can have separate forms and serious deadlines.', es: 'La información extranjera puede requerir formularios y plazos separados.' },
    options: [option('yes', 'Yes', 'Sí'), option('no', 'No', 'No'), option('not_sure', "I'm not sure yet", 'No estoy seguro todavía')]
  },
  {
    id: 'notice_agency', section: 'notice', type: 'choice', required: true,
    when: (a) => answerHas(a, 'goal', 'tax_notice'),
    text: { en: 'Who sent the notice?', es: '¿Quién envió el aviso?' },
    hint: { en: 'Look at the top of the first page.', es: 'Mire la parte superior de la primera página.' },
    why: { en: 'Different agencies use different deadlines, forms, and response methods.', es: 'Diferentes agencias usan distintos plazos, formularios y métodos de respuesta.' },
    options: [
      option('irs', 'IRS', 'IRS'), option('state', 'State tax agency', 'Agencia tributaria estatal'), option('city_local', 'City, county, or local tax agency', 'Agencia tributaria municipal, del condado o local'),
      option('other', 'Another agency', 'Otra agencia'), option('not_sure', "I'm not sure yet", 'No estoy seguro todavía')
    ]
  },
  {
    id: 'notice_number', section: 'notice', type: 'text', required: false, max_length: 120,
    when: (a) => answerHas(a, 'goal', 'tax_notice'),
    text: { en: 'What notice or letter number is shown?', es: '¿Qué número de aviso o carta aparece?' },
    hint: { en: 'Examples: CP14, CP2000, CP504, LT11, or a state notice number. Do not enter account numbers.', es: 'Ejemplos: CP14, CP2000, CP504, LT11 o un número de aviso estatal. No escriba números de cuenta.' },
    why: { en: 'The notice number helps identify the general issue and the correct response path.', es: 'El número ayuda a identificar el asunto general y el camino de respuesta.' }
  },
  {
    id: 'notice_deadline', section: 'notice', type: 'date_or_unknown', required: true,
    when: (a) => answerHas(a, 'goal', 'tax_notice'),
    text: { en: 'What response or payment date is shown?', es: '¿Qué fecha de respuesta o pago aparece?' },
    hint: { en: 'Use the date printed on the notice. Choose “I’m not sure yet” if the date is unclear.', es: 'Use la fecha impresa en el aviso. Elija “No estoy seguro todavía” si no está clara.' },
    why: { en: 'Tax-notice deadlines can affect available options and urgency.', es: 'Los plazos de avisos tributarios pueden afectar las opciones y la urgencia.' }
  },
  {
    id: 'notice_agreement', section: 'notice', type: 'choice', required: true,
    when: (a) => answerHas(a, 'goal', 'tax_notice'),
    text: { en: 'Do you agree with what the notice says?', es: '¿Está de acuerdo con lo que dice el aviso?' },
    hint: { en: 'Choose “I’m not sure yet” if you have not compared it with the return and records.', es: 'Elija “No estoy seguro todavía” si no lo ha comparado con la declaración y los registros.' },
    why: { en: 'The next steps can differ depending on whether the amount or explanation is correct.', es: 'Los próximos pasos pueden cambiar según si la cantidad o explicación es correcta.' },
    options: [option('yes', 'Yes', 'Sí'), option('no', 'No', 'No'), option('partly', 'Partly', 'En parte'), option('not_sure', "I'm not sure yet", 'No estoy seguro todavía')]
  },
  {
    id: 'debt_agencies', section: 'debt', type: 'multi', required: true,
    when: (a) => anyAnswer(a, 'goal', ['tax_debt','unfiled_returns']),
    text: { en: 'Which tax agencies may be owed money?', es: '¿A qué agencias tributarias podría deber dinero?' },
    hint: { en: 'Select every agency that may apply.', es: 'Seleccione todas las agencias que puedan aplicar.' },
    why: { en: 'Federal, state, and local tax debts may require separate plans or responses.', es: 'Las deudas federales, estatales y locales pueden requerir planes o respuestas separadas.' },
    options: [option('irs', 'IRS', 'IRS'), option('state', 'State tax agency', 'Agencia tributaria estatal'), option('city_local', 'City or local tax agency', 'Agencia municipal o local'), option('not_sure', "I'm not sure yet", 'No estoy seguro todavía')]
  },
  {
    id: 'unfiled_years', section: 'debt', type: 'choice', required: true,
    when: (a) => anyAnswer(a, 'goal', ['tax_debt','unfiled_returns']),
    text: { en: 'Are any tax returns still unfiled?', es: '¿Hay declaraciones de impuestos que todavía no se han presentado?' },
    hint: { en: 'Choose “I’m not sure yet” if you are unsure whether all years were filed.', es: 'Elija “No estoy seguro todavía” si no sabe si todos los años fueron presentados.' },
    why: { en: 'Many payment and relief options require missing returns to be filed first.', es: 'Muchas opciones de pago o alivio requieren presentar primero las declaraciones faltantes.' },
    options: [option('yes', 'Yes', 'Sí'), option('no', 'No', 'No'), option('not_sure', "I'm not sure yet", 'No estoy seguro todavía')]
  },
  {
    id: 'collection_action', section: 'debt', type: 'multi', required: true,
    when: (a) => answerHas(a, 'goal', 'tax_debt'),
    text: { en: 'Has any collection action started or been threatened?', es: '¿Ha comenzado o se ha amenazado alguna acción de cobro?' },
    hint: { en: 'Select every item that may apply.', es: 'Seleccione todos los elementos que puedan aplicar.' },
    why: { en: 'Levies, garnishments, liens, and final notices can require faster professional attention.', es: 'Embargos, retenciones de salario, gravámenes y avisos finales pueden requerir atención profesional más rápida.' },
    options: [
      option('levy', 'Bank levy or seizure threat', 'Embargo bancario o amenaza de incautación'), option('garnishment', 'Wage garnishment', 'Retención de salario'),
      option('lien', 'Tax lien', 'Gravamen tributario'), option('final_notice', 'Final notice or hearing deadline', 'Aviso final o plazo de audiencia'),
      option('none', 'None of these', 'Ninguno de estos'), option('not_sure', "I'm not sure yet", 'No estoy seguro todavía')
    ]
  },
  {
    id: 'prior_review_reason', section: 'prior', type: 'multi', required: true,
    when: (a) => answerHas(a, 'goal', 'prior_return_review') || answerHas(a, 'already_filed', 'yes'),
    text: { en: 'Why do you want the filed return reviewed?', es: '¿Por qué desea revisar la declaración ya presentada?' },
    hint: { en: 'Select every reason that may apply.', es: 'Seleccione todas las razones que puedan aplicar.' },
    why: { en: 'The reason helps identify the records and comparison questions needed before considering an amendment.', es: 'La razón ayuda a identificar los registros y preguntas necesarias antes de considerar una corrección.' },
    options: [
      option('missed_credit', 'Possible missed credit', 'Posible crédito omitido'), option('missed_deduction', 'Possible missed deduction or expense', 'Posible deducción o gasto omitido'),
      option('missing_income', 'Income may be missing or incorrect', 'Puede faltar ingreso o estar incorrecto'), option('dependent_status', 'Dependent or filing-status question', 'Pregunta sobre dependiente o estado civil tributario'),
      option('notice_received', 'A tax notice was received', 'Se recibió un aviso tributario'), option('business_issue', 'Business or self-employment issue', 'Asunto de negocio o trabajo por cuenta propia'),
      option('other', 'Another reason', 'Otra razón'), option('not_sure', "I'm not sure yet", 'No estoy seguro todavía')
    ]
  },
  {
    id: 'preferred_next_step', section: 'review', type: 'choice', required: true,
    text: { en: 'How would you like to continue after this guided start?', es: '¿Cómo desea continuar después de este inicio guiado?' },
    hint: { en: 'You can change your choice later. No paid work begins without clear scope and price.', es: 'Puede cambiar su elección después. Ningún trabajo pagado comienza sin alcance y precio claros.' },
    why: { en: 'This tells us whether to keep the next steps self-service or arrange human help.', es: 'Esto indica si los próximos pasos deben seguir en autoservicio o con ayuda humana.' },
    options: [
      option('continue_free', 'Continue with free self-service where available', 'Continuar con autoservicio gratis donde esté disponible'),
      option('free_consultation', 'Request a free consultation with a person', 'Solicitar una consulta gratis con una persona'),
      option('professional_review', 'Ask about tax-professional review', 'Preguntar por revisión de un profesional tributario'),
      option('decide_later', 'Decide later', 'Decidir después')
    ]
  }
];

const SECTION_LABELS = {
  start: { en: 'Your goal', es: 'Su objetivo' }, household: { en: 'You and your household', es: 'Usted y su hogar' },
  location: { en: 'Where you lived and worked', es: 'Dónde vivió y trabajó' }, income: { en: 'Income', es: 'Ingresos' },
  business: { en: 'Business information', es: 'Información del negocio' }, credits: { en: 'Family, education, and health', es: 'Familia, educación y salud' },
  deductions: { en: 'Expenses and deductions', es: 'Gastos y deducciones' }, special: { en: 'Special situations', es: 'Situaciones especiales' },
  notice: { en: 'Tax notice', es: 'Aviso tributario' }, debt: { en: 'Tax debt and unfiled returns', es: 'Deuda tributaria y declaraciones no presentadas' },
  prior: { en: 'Filed-return review', es: 'Revisión de declaración presentada' }, review: { en: 'Your next step', es: 'Su próximo paso' }
};

function questionApplies(question, answers = {}, journey = {}) {
  try { return !question.when || Boolean(question.when(answers, journey)); } catch { return false; }
}

function publicQuestion(question, language = 'English') {
  if (!question) return null;
  const allowsUncertainty = questionAllowsUncertainty(question);
  const options = (question.options || []).map((item) => ({
    id: item.id,
    label: item.id === 'not_sure'
      ? (langIsSpanish(language) ? 'No estoy seguro todavía' : "I'm not sure yet")
      : (langIsSpanish(language) ? item.label_es : item.label),
    is_uncertainty_option: item.id === 'not_sure'
  }));
  return {
    id: question.id,
    section: question.section,
    section_label: textFor(SECTION_LABELS[question.section], language),
    type: question.type,
    required: question.required !== false,
    text: textFor(question.text, language),
    hint: textFor(question.hint, language),
    why: textFor(question.why, language),
    max_length: question.max_length || null,
    options,
    allows_uncertainty: allowsUncertainty,
    uncertainty_reassurance: allowsUncertainty
      ? (langIsSpanish(language)
        ? 'Está bien no saberlo todavía. No adivine. Elija “No estoy seguro todavía” y guardaremos la pregunta para revisarla.'
        : "It is okay not to know yet. Do not guess. Choose “I'm not sure yet” and we will save the question for follow-up.")
      : '',
    uncertainty_prompt: langIsSpanish(language) ? '¿Qué le ayudaría?' : 'What would help?',
    uncertainty_prompt_note: langIsSpanish(language)
      ? 'Esto nos ayuda a darle el próximo paso correcto. Puede continuar sin usar IA.'
      : 'This helps us give you the right next step. You can continue without using AI.',
    uncertainty_reasons: allowsUncertainty
      ? ['unsure_general','need_explanation','need_document','answer_later','human_help'].map((key) => ({ key, label: uncertaintyReasonLabel(key, language) }))
      : []
  };
}

function normalizeAnswer(question, raw) {
  if (!question) return rawAnswerValue(raw);
  raw = rawAnswerValue(raw);
  if (question.type === 'multi') return Array.from(new Set(asArray(raw).map((value) => clean(value, 80)).filter(Boolean))).slice(0, 20);
  if (question.type === 'text') return clean(raw, question.max_length || 1200);
  if (question.type === 'date_or_unknown') {
    const value = clean(raw, 40);
    if (value === 'not_sure') return value;
    return value;
  }
  return clean(raw, 120);
}

function validateAnswer(question, raw) {
  if (!question) return { ok: false, error: 'Question not found.' };
  const value = normalizeAnswer(question, raw);
  if (question.required !== false && ((Array.isArray(value) && !value.length) || (!Array.isArray(value) && value === ''))) {
    return { ok: false, error: 'Please answer this question or choose “I’m not sure yet.”' };
  }
  if (question.options && question.options.length) {
    const allowed = new Set(question.options.map((item) => item.id));
    const submitted = Array.isArray(value) ? value : [value];
    const invalid = submitted.filter((item) => !allowed.has(item));
    if (invalid.length) return { ok: false, error: 'One or more selected answers are not available for this question.' };
    if (Array.isArray(value) && value.includes('none') && value.length > 1) return { ok: false, error: 'Choose “None” by itself or select the items that apply.' };
  }
  if (question.type === 'date_or_unknown' && value !== 'not_sure' && !/^\d{4}-\d{2}-\d{2}$/.test(value)) return { ok: false, error: 'Enter a date or choose “I’m not sure yet.”' };
  return { ok: true, value };
}

function applicableQuestions(journey = {}) {
  const answers = journey.answers || {};
  return QUESTIONS.filter((question) => questionApplies(question, answers, journey));
}

function nextQuestion(journey = {}) {
  const answers = journey.answers || {};
  return applicableQuestions(journey).find((question) => !isAnswered(answers, question.id)) || null;
}

function previousQuestionId(journey = {}) {
  const history = Array.isArray(journey.history) ? journey.history : [];
  return history.length ? history[history.length - 1] : '';
}

function buildProgress(journey = {}) {
  const applicable = applicableQuestions(journey);
  const answeredCount = applicable.filter((question) => isAnswered(journey.answers || {}, question.id)).length;
  const current = nextQuestion(journey);
  const sections = [];
  for (const [key, label] of Object.entries(SECTION_LABELS)) {
    const questions = applicable.filter((question) => question.section === key);
    if (!questions.length) continue;
    const answered = questions.filter((question) => isAnswered(journey.answers || {}, question.id)).length;
    sections.push({ key, label: textFor(label, journey.language), answered, known_questions: questions.length, status: answered === questions.length ? 'complete' : (current && current.section === key ? 'current' : 'upcoming') });
  }
  const uncertaintyReasons = journey.uncertainty_reasons || {};
  const uncertainQuestionIds = applicable.filter((question) => answerIsUncertain((journey.answers || {})[question.id])).map((question) => question.id);
  const uncertaintyCounts = { total: uncertainQuestionIds.length, documents: 0, explanations: 0, later: 0, human_help: 0 };
  for (const questionId of uncertainQuestionIds) {
    const reason = uncertaintyReasons[questionId] || 'unsure_general';
    if (reason === 'need_document') uncertaintyCounts.documents += 1;
    if (reason === 'need_explanation') uncertaintyCounts.explanations += 1;
    if (reason === 'answer_later' || reason === 'unsure_general') uncertaintyCounts.later += 1;
    if (reason === 'human_help') uncertaintyCounts.human_help += 1;
  }
  return {
    answered: answeredCount,
    known_questions: applicable.length,
    answers_to_confirm: uncertaintyCounts.total,
    documents_to_find: uncertaintyCounts.documents,
    explanations_requested: uncertaintyCounts.explanations,
    questions_for_later: uncertaintyCounts.later,
    human_help_items: uncertaintyCounts.human_help,
    percent: applicable.length ? Math.min(99, Math.round((answeredCount / applicable.length) * 100)) : 0,
    complete: !current,
    note: langIsSpanish(journey.language) ? 'Pueden aparecer nuevas preguntas si una respuesta abre otra sección.' : 'New questions may appear if an answer opens another section.',
    sections
  };
}

function answerLabel(questionId, answer, language = 'English') {
  const question = QUESTIONS.find((item) => item.id === questionId);
  if (!question || !question.options) return answer;
  const mapOne = (value) => {
    const selected = question.options.find((item) => item.id === value);
    return selected ? (langIsSpanish(language) ? selected.label_es : selected.label) : value;
  };
  return Array.isArray(answer) ? answer.map(mapOne) : mapOne(answer);
}

function buildTaxMap(journey = {}) {
  const a = journey.answers || {};
  const items = [];
  const add = (key, label, reason, category = 'federal') => { if (!items.some((item) => item.key === key)) items.push({ key, label, reason, category, status: 'may_apply' }); };
  const goal = a.goal;
  if (['personal_return','prior_return_review','unfiled_returns'].includes(goal)) add('1040', 'Federal individual income tax return', 'Personal-return facts are being gathered.');
  if (answerHas(a, 'income_categories', 'self_employment')) {
    add('schedule_c', 'Business income and expenses', 'You reported gig work, freelance work, or a business.');
    add('schedule_se', 'Self-employment tax', 'Self-employment income may create self-employment tax.');
    add('schedule_1', 'Additional income and adjustments', 'Business income may flow through additional federal schedules.');
  }
  if (answerHas(a, 'income_categories', 'interest_dividends')) add('schedule_b', 'Interest and dividend questions', 'You reported interest or dividends.');
  if (answerHas(a, 'income_categories', 'investments')) { add('schedule_d', 'Investment gains and losses', 'You reported investments or digital assets.'); add('form_8949', 'Sales and exchange details', 'Investment sales may require transaction details.'); }
  if (answerHas(a, 'income_categories', 'rental')) add('schedule_e', 'Rental income and expenses', 'You reported rental property.');
  if (answerHas(a, 'income_categories', 'k1')) add('k1_followup', 'K-1 and pass-through income questions', 'You reported a K-1 or pass-through interest.');
  if (answerHas(a, 'dependents', 'yes')) add('schedule_8812', 'Child and dependent credit questions', 'You may claim one or more dependents.');
  if (answerHas(a, 'childcare', 'yes')) add('form_2441', 'Child and dependent care questions', 'You reported care expenses connected with work.');
  if (answerHas(a, 'education', 'yes')) add('form_8863', 'Education credit questions', 'You reported eligible-school attendance.');
  if (answerHas(a, 'marketplace_health', 'yes')) add('form_8962', 'Marketplace health insurance questions', 'Marketplace coverage may require premium-credit reconciliation.');
  if (goal === 'prior_return_review' || answerHas(a, 'already_filed', 'yes')) add('1040x_review', 'Amended-return review', 'A return may already have been filed.');
  if (goal === 'tax_notice') add('notice_response', 'Tax notice review', 'A tax agency notice is involved.');
  if (goal === 'tax_debt') { add('payment_plan_review', 'Payment-plan and collection options', 'You reported taxes that may be unpaid.'); add('financial_information_review', 'Financial information organizer', 'Some collection options require income, expense, asset, and debt details.'); }
  if (goal === 'business_return') {
    const entityLabels = { sole_prop: 'Schedule C or single-member business return questions', partnership: 'Partnership return questions', s_corp: 'S corporation return questions', c_corp: 'C corporation return questions', nonprofit: 'Nonprofit return questions', other: 'Business return questions', not_sure: 'Business-structure review' };
    add(`business_${a.business_entity || 'unknown'}`, entityLabels[a.business_entity] || 'Business return questions', 'You selected a business return.', 'business');
  }
  if (a.residence_state && !answerIsUncertain(a.residence_state)) add('state_return', `State return review for ${clean(a.residence_state, 100)}`, 'Your residence may require a state return.', 'state_local');
  if (answerHas(a, 'moved_states', 'yes') || answerHas(a, 'worked_other_states', 'yes') || answerHas(a, 'business_payroll_sales_tax', 'multi_state')) add('multi_state', 'Additional state or local return review', 'More than one jurisdiction may be involved.', 'state_local');
  return items;
}

function buildContradictions(journey = {}) {
  const a = journey.answers || {};
  const issues = [];
  const add = (key, message) => issues.push({ key, message, status: 'needs_clarification' });
  if (answerHas(a, 'goal', 'prior_return_review') && answerHas(a, 'already_filed', 'no')) add('review_without_filing', 'You selected a filed-return review but also said no return was filed. We need to clarify which is correct.');
  if (answerHas(a, 'dependents', 'no') && answerHas(a, 'childcare', 'yes')) add('childcare_without_dependent', 'You reported childcare expenses but no possible dependent. We need to clarify who received the care.');
  if (answerHas(a, 'moved_states', 'no') && clean(a.states_involved) && !answerIsUncertain(a.states_involved)) add('state_move_conflict', 'You entered more than one state after saying you did not move between states.');
  if (answerHas(a, 'income_categories', 'none') && asArray(a.income_categories).length > 1) add('income_none_conflict', '“No income” cannot be combined with another income type.');
  if (answerHas(a, 'business_payroll_sales_tax', 'none') && asArray(a.business_payroll_sales_tax).length > 1) add('business_none_conflict', '“None of these” cannot be combined with another business item.');
  return issues;
}

function buildProfessionalSignals(journey = {}) {
  const a = journey.answers || {};
  const signals = [];
  const add = (key, reason, level = 'tax professional') => { if (!signals.some((item) => item.key === key)) signals.push({ key, reason, suggested_help: level }); };
  if (answerHas(a, 'moved_states', 'yes') || answerHas(a, 'worked_other_states', 'yes')) add('multi_state', 'More than one state may require residency or income-allocation review.');
  if (answerHas(a, 'income_categories', 'rental')) add('rental', 'Rental-property income, expenses, depreciation, and prior-year carryovers can be complex.', 'tax preparer or CPA');
  if (answerHas(a, 'income_categories', 'k1')) add('k1', 'K-1 and pass-through income may require entity and basis information.', 'CPA or experienced tax preparer');
  if (answerHas(a, 'foreign_activity', 'yes') || answerHas(a, 'foreign_activity', 'not_sure')) add('foreign', 'Foreign income, accounts, assets, or ownership may have separate reporting duties.', 'experienced tax professional');
  if (['partnership','s_corp','c_corp','nonprofit','other','not_sure'].includes(a.business_entity)) add('business_entity', 'This business structure generally needs professional return preparation or review.', 'CPA, EA, or qualified preparer');
  if (anyAnswer(a, 'business_payroll_sales_tax', ['payroll','sales_tax','multi_state'])) add('business_specialty', 'Payroll, sales tax, or multi-state business activity may require specialized help.', 'CPA, EA, or appropriate specialist');
  if (anyAnswer(a, 'collection_action', ['levy','garnishment','lien','final_notice'])) add('collection_action', 'A collection action or deadline may require prompt professional attention.', 'EA, CPA, or tax attorney as appropriate');
  if (a.notice_deadline && a.notice_deadline !== 'not_sure') {
    const days = Math.ceil((Date.parse(a.notice_deadline) - Date.now()) / 86400000);
    if (Number.isFinite(days) && days <= 14) add('near_deadline', 'The date entered is within about two weeks. Verify it against the notice and seek prompt help if needed.', 'qualified tax professional');
  }
  if (answerHas(a, 'preferred_next_step', 'professional_review')) add('requested_review', 'You asked about professional review.', 'tax professional');
  return signals;
}

function buildMissingChecklist(journey = {}) {
  const a = journey.answers || {};
  const items = [];
  const add = (key, label, reason = '') => { if (!items.some((item) => item.key === key)) items.push({ key, label, reason }); };
  if (answerHas(a, 'income_categories', 'w2')) add('w2_forms', 'All W-2 forms', 'Confirm each employer and withholding amount.');
  if (answerHas(a, 'income_categories', 'self_employment')) {
    add('business_income', 'Business or gig-work income records');
    add('business_expenses', 'Business expense records and receipts');
    if (!answerHas(a, 'self_employment_documents', 'mileage')) add('mileage_record', 'Mileage or vehicle-use records if a vehicle was used for work');
  }
  if (answerHas(a, 'income_categories', 'interest_dividends')) add('1099_int_div', '1099-INT and 1099-DIV forms');
  if (answerHas(a, 'income_categories', 'investments')) add('broker_statements', 'Brokerage or digital-asset sales statements');
  if (answerHas(a, 'income_categories', 'retirement')) add('1099_r', '1099-R and retirement distribution records');
  if (answerHas(a, 'income_categories', 'social_security')) add('ssa_1099', 'Social Security benefit statement');
  if (answerHas(a, 'income_categories', 'unemployment')) add('1099_g', 'Unemployment statement');
  if (answerHas(a, 'income_categories', 'rental')) add('rental_records', 'Rental income, expenses, property basis, and depreciation records');
  if (answerHas(a, 'income_categories', 'k1')) add('k1_forms', 'All Schedule K-1 forms and related basis information');
  if (answerHas(a, 'dependents', 'yes')) add('dependent_facts', 'Dependent relationship, age, residency, support, and school information');
  if (answerHas(a, 'childcare', 'yes')) add('care_provider', 'Care-provider name, address, taxpayer information, and amounts paid');
  if (answerHas(a, 'education', 'yes')) add('education_forms', '1098-T and eligible education expense records');
  if (answerHas(a, 'marketplace_health', 'yes')) add('1095_a', 'Form 1095-A');
  if (answerHas(a, 'deduction_categories', 'mortgage')) add('mortgage_tax_records', 'Mortgage interest and real estate tax records');
  if (answerHas(a, 'deduction_categories', 'charity')) add('charity_records', 'Charitable contribution records');
  if (answerHas(a, 'deduction_categories', 'medical')) add('medical_records', 'Medical and dental expense records');
  if (answerHas(a, 'goal', 'tax_notice')) { add('complete_notice', 'Every page of the tax notice'); add('notice_return', 'The return and supporting records for the year shown'); }
  if (answerHas(a, 'goal', 'prior_return_review') || answerHas(a, 'already_filed', 'yes')) { add('filed_return', 'A complete copy of the filed return'); add('changed_records', 'Documents supporting the possible change'); }
  if (answerHas(a, 'goal', 'tax_debt')) { add('tax_bills', 'Tax bills and collection notices for every year and agency'); add('financial_records', 'Current income, living expenses, assets, debts, and bank balance information'); }
  if (answerHas(a, 'goal', 'business_return')) { add('business_books', 'Profit and loss statement and business records'); add('prior_business_return', 'Prior business return if available'); }
  const uncertaintyReasons = journey.uncertainty_reasons || {};
  for (const [id, value] of Object.entries(a)) {
    if (!answerIsUncertain(value)) continue;
    const question = QUESTIONS.find((q) => q.id === id);
    const questionText = textFor(question && question.text, journey.language) || id;
    const reason = uncertaintyReasons[id] || 'unsure_general';
    const es = langIsSpanish(journey.language);
    const details = {
      need_document: { label: es ? `Encuentre un documento o registro para: ${questionText}` : `Find a document or record for: ${questionText}`, reason: es ? 'Pidió encontrar información de respaldo antes de responder.' : 'You asked to find supporting information before answering.', type: 'document_to_find' },
      need_explanation: { label: es ? `Revise una explicación para: ${questionText}` : `Review an explanation for: ${questionText}`, reason: es ? 'Pidió ayuda para entender esta pregunta.' : 'You asked for help understanding this question.', type: 'explanation_needed' },
      answer_later: { label: es ? `Responda después: ${questionText}` : `Answer later: ${questionText}`, reason: es ? 'Eligió volver a esta pregunta más tarde.' : 'You chose to return to this question later.', type: 'answer_later' },
      human_help: { label: es ? `Hable con una persona sobre: ${questionText}` : `Discuss with a person: ${questionText}`, reason: es ? 'Pidió ayuda humana con esta pregunta.' : 'You asked for human help with this question.', type: 'human_help' },
      unsure_general: { label: es ? `Confirme después: ${questionText}` : `Confirm later: ${questionText}`, reason: es ? 'Dijo que todavía no está seguro. Esto no se trató como “No”.' : 'You said you are not sure yet. This was not treated as “No.”', type: 'answer_to_confirm' }
    }[reason] || null;
    add(`clarify_${id}`, details.label, details.reason);
    const item = items.find((entry) => entry.key === `clarify_${id}`);
    if (item) { item.type = details.type; item.question_id = id; item.uncertainty_reason = reason; }
  }
  return items;
}

function buildJourneySummary(journey = {}) {
  const a = journey.answers || {};
  const taxMap = buildTaxMap(journey);
  const contradictions = buildContradictions(journey);
  const professionalSignals = buildProfessionalSignals(journey);
  const missing = buildMissingChecklist(journey);
  const goalLabels = QUESTIONS.find((q) => q.id === 'goal');
  return {
    title: langIsSpanish(journey.language) ? 'Su plan tributario inicial' : 'Your starting tax plan',
    goal: answerLabel('goal', a.goal, journey.language) || '',
    tax_year: answerLabel('tax_year', a.tax_year, journey.language) || '',
    current_cost: '$0',
    free_message: langIsSpanish(journey.language)
      ? 'Este inicio guiado es gratis. El autoservicio compatible permanece gratis. La ayuda humana o profesional se explica y cotiza antes de comenzar trabajo pagado.'
      : 'This guided start is free. Supported self-service stays free. Human or professional help is explained and priced before paid work begins.',
    assistance_mode: journey.assistance_mode,
    ai_preference: journey.ai_preference,
    no_ai_active: journey.assistance_mode === 'human_only' || journey.ai_preference === 'none',
    tax_map: taxMap,
    missing_information: missing,
    uncertainty_items: missing.filter((item) => item.uncertainty_reason),
    records_to_gather: missing.filter((item) => !item.uncertainty_reason),
    items_to_clarify: contradictions,
    professional_help: professionalSignals,
    professional_help_required: professionalSignals.some((item) => ['collection_action','foreign','business_entity','business_specialty','near_deadline'].includes(item.key)),
    selected_next_step: answerLabel('preferred_next_step', a.preferred_next_step, journey.language) || '',
    answers_to_confirm: buildProgress(journey).answers_to_confirm,
    uncertainty_message: buildProgress(journey).answers_to_confirm
      ? (langIsSpanish(journey.language)
        ? 'Puede continuar con su plan inicial, pero estas respuestas deben confirmarse antes de completar una declaración o formulario que dependa de ellas.'
        : 'You can continue with your starting plan, but these answers must be confirmed before completing a return or form that depends on them.')
      : '',
    preparation_status: 'not_filed_or_submitted',
    disclaimer: langIsSpanish(journey.language)
      ? 'Este plan inicial no es una declaración presentada, asesoramiento legal, representación ni garantía. Verifique los datos y obtenga ayuda profesional cuando corresponda.'
      : 'This starting plan is not a filed return, legal advice, representation, or a guarantee. Verify the facts and obtain professional help when appropriate.'
  };
}

function createJourneyRecord({ language = 'English', assistanceMode = 'guided', aiPreference = 'off', userId = '', referralCode = '', source = 'public_guided_journey' } = {}) {
  const mode = JOURNEY_MODES[assistanceMode] ? assistanceMode : 'guided';
  let ai = AI_PREFERENCES[aiPreference] ? aiPreference : 'off';
  if (mode === 'human_only') ai = 'none';
  if (mode === 'human_first' && ai === 'redacted_assistance') ai = 'off';
  const accessToken = crypto.randomBytes(32).toString('hex');
  const now = new Date().toISOString();
  return {
    accessToken,
    record: {
      id: `gj_${crypto.randomUUID()}`,
      version: VERSION,
      language: langIsSpanish(language) ? 'Español' : 'English',
      assistance_mode: mode,
      ai_preference: ai,
      ai_question_help_consent: false,
      ai_document_analysis_consent: false,
      user_id: userId || '',
      referral_code: clean(referralCode, 48).toUpperCase(),
      source,
      status: mode === 'guided' ? 'in_progress' : 'consultation_path_selected',
      answers: {},
      uncertainty_reasons: {},
      uncertainty_history: [],
      history: [],
      access_token_hash: crypto.createHash('sha256').update(accessToken).digest('hex'),
      created_at: now,
      updated_at: now,
      last_question_id: 'goal',
      completed_at: '',
      case_id: '',
      consultation_request_id: ''
    }
  };
}

function publicJourney(journey = {}) {
  const current = nextQuestion(journey);
  return {
    id: journey.id,
    version: journey.version || VERSION,
    language: journey.language || 'English',
    assistance_mode: journey.assistance_mode || 'guided',
    assistance_mode_label: textFor(JOURNEY_MODES[journey.assistance_mode] || JOURNEY_MODES.guided, journey.language),
    ai_preference: journey.ai_preference || 'off',
    ai_preference_label: textFor(AI_PREFERENCES[journey.ai_preference] || AI_PREFERENCES.off, journey.language),
    ai_question_help_consent: Boolean(journey.ai_question_help_consent),
    status: journey.status || 'in_progress',
    current_question: publicQuestion(current, journey.language),
    previous_question_id: previousQuestionId(journey),
    progress: buildProgress(journey),
    uncertainty_policy: {
      headline: langIsSpanish(journey.language) ? 'No tiene que saber cada respuesta ahora.' : 'You do not have to know every answer right now.',
      message: langIsSpanish(journey.language)
        ? 'Elija “No estoy seguro todavía” cuando lo necesite. Guardaremos la pregunta, le diremos qué puede ayudar y le permitiremos continuar cuando sea seguro. Nunca la trataremos automáticamente como “No”.'
        : "Choose “I'm not sure yet” whenever needed. We will save the question, tell you what may help, and let you continue whenever it is safe. We will never automatically treat it as “No.”",
      ai_required: false
    },
    uncertainty_reasons: { ...(journey.uncertainty_reasons || {}) },
    tax_map: buildTaxMap(journey),
    missing_information: buildMissingChecklist(journey),
    items_to_clarify: buildContradictions(journey),
    professional_help: buildProfessionalSignals(journey),
    summary: !current ? buildJourneySummary(journey) : null,
    answer_review: Object.entries(journey.answers || {}).map(([questionId, answer]) => ({ question_id: questionId, question: publicQuestion(QUESTIONS.find((q) => q.id === questionId), journey.language)?.text || questionId, answer: answerLabel(questionId, answer, journey.language) })),
    current_cost: '$0',
    free_status: langIsSpanish(journey.language) ? 'Su inicio guiado sigue siendo gratis.' : 'Your guided start remains free.',
    human_help_available: true,
    no_ai_active: journey.assistance_mode === 'human_only' || journey.ai_preference === 'none'
  };
}

function applyAnswer(journey = {}, questionId = '', rawAnswer) {
  const question = nextQuestion(journey);
  if (!question || question.id !== questionId) return { ok: false, error: 'Please answer the current question first.' };
  const validation = validateAnswer(question, rawAnswer);
  if (!validation.ok) return validation;
  const answers = { ...(journey.answers || {}), [question.id]: validation.value };
  const history = Array.isArray(journey.history) ? [...journey.history] : [];
  if (!history.includes(question.id)) history.push(question.id);
  const uncertaintyReasons = { ...(journey.uncertainty_reasons || {}) };
  const uncertaintyHistory = Array.isArray(journey.uncertainty_history) ? [...journey.uncertainty_history] : [];
  let confirmation = null;
  if (answerIsUncertain(validation.value)) {
    const reason = rawUncertaintyReason(rawAnswer) || 'unsure_general';
    uncertaintyReasons[question.id] = reason;
    confirmation = uncertaintyConfirmation(question, reason, journey.language);
    uncertaintyHistory.push({ question_id: question.id, reason, recorded_at: new Date().toISOString() });
  } else {
    delete uncertaintyReasons[question.id];
  }
  const updated = {
    ...journey,
    answers,
    uncertainty_reasons: uncertaintyReasons,
    uncertainty_history: uncertaintyHistory.slice(-200),
    history,
    last_question_id: question.id,
    last_uncertainty_confirmation: confirmation,
    updated_at: new Date().toISOString()
  };
  const next = nextQuestion(updated);
  updated.status = next ? 'in_progress' : 'guided_questions_complete';
  if (!next) updated.completed_at = new Date().toISOString();
  return { ok: true, journey: updated, uncertainty_confirmation: confirmation };
}

function goBack(journey = {}) {
  const history = Array.isArray(journey.history) ? [...journey.history] : [];
  const last = history.pop();
  if (!last) return { ok: true, journey };
  const answers = { ...(journey.answers || {}) };
  const uncertaintyReasons = { ...(journey.uncertainty_reasons || {}) };
  delete answers[last];
  delete uncertaintyReasons[last];
  const updated = {
    ...journey,
    answers,
    uncertainty_reasons: uncertaintyReasons,
    history,
    status: 'in_progress',
    completed_at: '',
    last_question_id: history[history.length - 1] || '',
    last_uncertainty_confirmation: null,
    updated_at: new Date().toISOString()
  };
  return { ok: true, journey: updated };
}

function setAiPreference(journey = {}, preference = 'off', consent = false) {
  if (journey.assistance_mode === 'human_only') return { ok: false, error: 'This journey is set to no AI. Start a guided journey to use optional AI explanations.' };
  const selected = AI_PREFERENCES[preference] ? preference : 'off';
  if (selected !== 'off' && selected !== 'none' && !consent) return { ok: false, error: 'Please confirm that you want optional AI help before enabling it.' };
  return {
    ok: true,
    journey: {
      ...journey,
      ai_preference: selected,
      ai_question_help_consent: selected === 'question_help_only' || selected === 'redacted_assistance',
      ai_document_analysis_consent: selected === 'redacted_assistance',
      updated_at: new Date().toISOString()
    }
  };
}

function deterministicQuestionHelp(question, language = 'English') {
  if (!question) return { title: '', explanation: '' };
  return {
    title: langIsSpanish(language) ? 'Por qué preguntamos esto' : 'Why we ask this',
    explanation: textFor(question.why, language) || textFor(question.hint, language),
    suggestion: langIsSpanish(language) ? 'Está bien no saberlo todavía. No adivine. Elija “No estoy seguro todavía” y díganos si necesita una explicación, un documento, más tiempo o ayuda humana.' : "It is okay not to know yet. Do not guess. Choose “I'm not sure yet” and tell us whether you need an explanation, a document, more time, or human help.",
    ai_used: false
  };
}

function buildHumanConsultationCase(payload = {}, { user = null, referralCode = '' } = {}) {
  const assistance = payload.assistance_mode === 'human_first' ? 'human_first' : 'human_only';
  const aiPreference = assistance === 'human_only' ? 'none' : (payload.ai_preference === 'question_help_only' ? 'question_help_only' : 'off');
  const caseId = `case_${crypto.randomUUID()}`;
  const now = new Date().toISOString();
  const name = clean(payload.name || (user && user.name) || '', 160);
  const email = clean(payload.email || (user && user.email) || '', 254).toLowerCase();
  const phone = clean(payload.phone || '', 60);
  const language = langIsSpanish(payload.language) ? 'Español' : 'English';
  const issue = clean(payload.issue_summary || payload.description || '', 1400);
  const helpType = ['tax_support_team','tax_professional','no_preference'].includes(payload.preferred_person) ? payload.preferred_person : 'no_preference';
  const meetingMode = ['phone','video','in_person','no_preference'].includes(payload.meeting_mode) ? payload.meeting_mode : 'no_preference';
  return {
    caseRecord: {
      id: caseId,
      user_id: user ? user.id : '',
      created_at: now,
      updated_at: now,
      status: 'free_human_consultation_requested',
      name, email, phone, language,
      pathway: 'human-consultation',
      selected_tier: 'free_human_consultation',
      assistance_mode: assistance,
      ai_preference: aiPreference,
      human_only_requested: assistance === 'human_only',
      ai_case_analysis_allowed: false,
      ai_document_analysis_choice: 'human_only',
      primary_concern: issue,
      description: issue,
      referral_code: clean(referralCode || payload.referral_code || '', 48).toUpperCase(),
      preferred_help_person: helpType,
      appointment_mode: meetingMode,
      preferred_times: clean(payload.preferred_times || '', 700),
      consultation_intro_price_cents: 0,
      payment_status: 'not_required_for_free_introductory_consultation',
      documents: [],
      document_count: 0,
      free_work_preserved: true,
      customer_status_copy: {
        label: 'Free consultation requested',
        headline: assistance === 'human_only' ? 'Your no-AI consultation request is saved.' : 'Your human-first consultation request is saved.',
        next_step: 'A person will review the contact request and follow up about an available time.'
      }
    },
    requestRecord: {
      id: `hcr_${crypto.randomUUID()}`,
      case_id: caseId,
      user_id: user ? user.id : '',
      name, email, phone, language,
      status: 'requested',
      assistance_mode: assistance,
      ai_preference: aiPreference,
      no_ai_guarantee_for_request: assistance === 'human_only',
      preferred_person: helpType,
      meeting_mode: meetingMode,
      preferred_times: clean(payload.preferred_times || '', 700),
      issue_summary: issue,
      free_introductory_consultation: true,
      paid_work_requires_separate_scope_and_approval: true,
      contact_consent: Boolean(payload.contact_consent),
      source: clean(payload.source || 'human_only_tax_help_page', 120),
      created_at: now
    },
    sessionRecord: {
      id: `sess_${crypto.randomUUID()}`,
      case_id: caseId,
      user_id: user ? user.id : '',
      email, name,
      requested_level: helpType === 'tax_professional' ? 'ptin_preparer_review' : 'human_intake_consultation',
      final_level: helpType === 'tax_professional' ? 'ptin_preparer_review' : 'human_intake_consultation',
      final_label: helpType === 'tax_professional' ? 'Tax professional consultation' : 'Human tax consultation',
      professional_reason: 'customer_requested_human_first_or_no_ai_help',
      customer_requested_professional: helpType === 'tax_professional',
      requested_reason: issue,
      preferred_times: clean(payload.preferred_times || '', 700),
      session_goal: assistance === 'human_only' ? 'Handle the matter without AI assistance.' : 'Begin with a person and use no AI unless the customer later gives separate permission.',
      status: 'free_introductory_consultation_requested',
      quote_status: 'not_required_for_free_introductory_consultation',
      payment_status: 'not_required_for_free_introductory_consultation',
      scheduling_status: 'requested',
      created_source: 'public_human_help_request',
      created_at: now
    },
    appointmentRecord: {
      id: `appt_${crypto.randomUUID()}`,
      case_id: caseId,
      user_id: user ? user.id : '',
      email,
      requested_help_mode: meetingMode,
      preferred_times: clean(payload.preferred_times || '', 700),
      appointment_status: 'requested',
      calendar_sync_status: 'manual_or_not_connected',
      appointment_timezone: clean(payload.timezone || 'America/New_York', 80),
      ai_assistance_allowed: false,
      privacy_note: assistance === 'human_only' ? 'Customer requested no AI for this matter.' : 'Customer requested a human-first consultation; AI remains off unless separately authorized.',
      created_at: now
    }
  };
}

function validateConsultationPayload(payload = {}) {
  const errors = [];
  if (!clean(payload.name, 160)) errors.push('Name is required.');
  const email = clean(payload.email, 254).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.push('A valid email address is required.');
  if (!clean(payload.phone, 60)) errors.push('A phone number is required for the free consultation request.');
  if (!payload.contact_consent) errors.push('Please confirm that we may contact you about the consultation.');
  return { ok: errors.length === 0, errors };
}

module.exports = {
  VERSION,
  CURRENT_RETURN_YEAR,
  JOURNEY_MODES,
  AI_PREFERENCES,
  UNCERTAINTY_REASONS,
  QUESTIONS,
  SECTION_LABELS,
  createJourneyRecord,
  publicJourney,
  applyAnswer,
  goBack,
  setAiPreference,
  nextQuestion,
  publicQuestion,
  buildProgress,
  buildTaxMap,
  buildMissingChecklist,
  buildContradictions,
  buildProfessionalSignals,
  buildJourneySummary,
  deterministicQuestionHelp,
  buildHumanConsultationCase,
  validateConsultationPayload,
  answerLabel,
  langIsSpanish,
  answerIsUncertain,
  questionAllowsUncertainty,
  uncertaintyConfirmation
};
