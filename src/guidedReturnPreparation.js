'use strict';

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const PDFDocument = require('pdfkit');
const simple1040 = require('./form1040SimpleW2');
const eic2025 = require('./eic2025');
const creditsDependents = require('./creditsDependentsFormEngine');
const schedule8812 = require('./schedule8812_2025');

const VERSION = '0.1.94';
const TAX_YEAR = 2025;
const TAX_TABLE = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'assets', 'tax-rules', '2025-federal-income-tax-table.json'), 'utf8'));

const FILING_STATUSES = Object.freeze({
  single: { label: 'Single', label_es: 'Soltero/a', deduction: 15750, extra: 2000, table: 'single' },
  married_filing_jointly: { label: 'Married filing jointly', label_es: 'Casados declarando juntos', deduction: 31500, extra: 1600, table: 'marriedFilingJointlyOrQualifyingSurvivingSpouse' },
  married_filing_separately: { label: 'Married filing separately', label_es: 'Casados declarando por separado', deduction: 15750, extra: 1600, table: 'marriedFilingSeparately' },
  head_of_household: { label: 'Head of household', label_es: 'Cabeza de familia', deduction: 23625, extra: 2000, table: 'headOfHousehold' },
  qualifying_surviving_spouse: { label: 'Qualifying surviving spouse', label_es: 'Cónyuge sobreviviente que califica', deduction: 31500, extra: 1600, table: 'marriedFilingJointlyOrQualifyingSurvivingSpouse' }
});

const SECTIONS = Object.freeze({
  eligibility: { en: 'Confirm this return', es: 'Confirme esta declaración' },
  household: { en: 'You and your household', es: 'Usted y su hogar' },
  address: { en: 'Mailing address', es: 'Dirección postal' },
  wages: { en: 'W-2 income', es: 'Ingresos W-2' },
  interest: { en: 'Interest income', es: 'Ingresos por intereses' },
  dependents: { en: 'Dependents and child credits', es: 'Dependientes y créditos por hijos' },
  childcare: { en: 'Child and dependent care', es: 'Cuidado de hijos y dependientes' },
  education: { en: 'Education expenses', es: 'Gastos de educación' },
  checks: { en: 'Important checks', es: 'Verificaciones importantes' },
  review: { en: 'Review and next step', es: 'Revisión y próximo paso' }
});

function clean(value, max = 500) { return String(value == null ? '' : value).replace(/[\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max); }
function spanish(language = '') { return /^es|español|spanish/i.test(String(language || '')); }
function t(value, language = 'English') { if (!value) return ''; return spanish(language) ? (value.es || value.label_es || value.en || value.label || '') : (value.en || value.label || value.es || value.label_es || ''); }

function localizeCustomerMessage(message, language = 'English') {
  if (!spanish(language)) return String(message || '');
  const exact = {
    'This guided return service currently supports an original personal return.': 'Este servicio guiado actualmente admite una declaración personal original.',
    'This guided return service currently uses the 2025 federal rules and forms.': 'Este servicio guiado actualmente usa las reglas y los formularios federales de 2025.',
    'A return already filed needs the amendment or prior-return review path.': 'Una declaración ya presentada necesita el proceso de revisión de enmienda o de declaración anterior.',
    'Part-year, nonresident, and multistate calculations are not yet available through this guided service.': 'Los cálculos de parte del año, no residente y múltiples estados todavía no están disponibles en este servicio guiado.',
    'One or more income categories currently require an organizer or professional-completion path.': 'Una o más categorías de ingresos actualmente requieren un organizador o ayuda profesional para completar la declaración.',
    'The original 2025 return confirmation is not complete.': 'No se ha confirmado que esta sea una declaración original de 2025.',
    'Filing status is not confirmed.': 'El estado civil tributario no está confirmado.',
    'The standard deduction must be compared with Schedule A itemized deductions.': 'La deducción estándar debe compararse con las deducciones detalladas del Anexo A.',
    'Qualified-tip deductions on Schedule 1-A must be reviewed before this return can be completed.': 'Las deducciones por propinas calificadas del Anexo 1-A deben revisarse antes de completar esta declaración.',
    'Qualified-overtime deductions on Schedule 1-A must be reviewed before this return can be completed.': 'Las deducciones por horas extras calificadas del Anexo 1-A deben revisarse antes de completar esta declaración.',
    'Qualifying vehicle-loan interest on Schedule 1-A must be reviewed before this return can be completed.': 'Los intereses de préstamos de vehículos que califican en el Anexo 1-A deben revisarse antes de completar esta declaración.',
    'The enhanced senior deduction on Schedule 1-A must be calculated before this return can be completed.': 'La deducción mejorada para personas mayores del Anexo 1-A debe calcularse antes de completar esta declaración.',
    'The filer identification-number requirements for the child tax credit must be confirmed.': 'Deben confirmarse los requisitos de números de identificación de los declarantes para el crédito tributario por hijos.',
    'The taxpayer-identification-number requirements for education credits must be confirmed.': 'Deben confirmarse los requisitos de números de identificación tributaria para los créditos educativos.',
    'Form 8962 is not yet calculated through this guided service.': 'El Formulario 8962 todavía no se calcula en este servicio guiado.',
    'Digital-asset reporting requires a different preparation path.': 'La información sobre activos digitales requiere otro proceso de preparación.',
    'Additional income schedules require a different preparation path.': 'Los anexos de ingresos adicionales requieren otro proceso de preparación.',
    'Dependent standard-deduction rules require another calculation path.': 'Las reglas de deducción estándar para dependientes requieren otro cálculo.',
    'Main-home information must be confirmed before refundable child-related credits can be completed.': 'Debe confirmar la información sobre su hogar principal antes de completar los créditos reembolsables relacionados con hijos.',
    'Foreign income, accounts, assets, or business interests require a different preparation path.': 'Los ingresos, cuentas, activos o intereses comerciales extranjeros requieren otro proceso de preparación.',
    'Schedule B is required for this amount of taxable interest and is not yet generated by this guided service.': 'Se requiere el Anexo B para esta cantidad de intereses tributables y este servicio guiado todavía no lo genera.',
    'The qualifying person for the childcare credit must be confirmed before the credit can be calculated.': 'Debe confirmar la persona que califica para el crédito por cuidado antes de calcular el crédito.',
    'The special refundable-education-credit rules for taxpayers under age 24 require review.': 'Las reglas especiales de créditos educativos reembolsables para contribuyentes menores de 24 años requieren revisión.',
    'One or more answers still need confirmation.': 'Todavía debe confirmar una o más respuestas.',
    'Taxable income of $100,000 or more requires the separate tax-computation worksheet.': 'Un ingreso tributable de $100,000 o más requiere la hoja de cálculo tributario correspondiente.',
    'The tax-table result is not available for this filing status and income.': 'El resultado de la tabla tributaria no está disponible para este estado civil e ingreso.',
    'At least one dependent or child-credit classification still needs review.': 'Todavía debe revisarse la clasificación de al menos un dependiente o crédito por hijos.',
    'The three-or-more-child ACTC comparison is not yet included in this guided service.': 'La comparación del crédito tributario adicional por tres o más hijos todavía no está incluida en este servicio guiado.',
    'The Schedule 8812 calculation needs answers about combat pay, Puerto Rico residency, special taxes, and other credit-limit items.': 'El cálculo del Anexo 8812 necesita respuestas sobre paga de combate, residencia en Puerto Rico, impuestos especiales y otros elementos del límite de créditos.',
    'This Schedule 8812 situation requires a different calculation or professional review.': 'Esta situación del Anexo 8812 requiere otro cálculo o revisión profesional.',
    'Schedule 8812 must be generated and verified before this return can be treated as complete.': 'El Anexo 8812 debe generarse y verificarse antes de considerar completa esta declaración.',
    'Childcare expense or earned-income information is incomplete.': 'La información sobre gastos de cuidado o ingresos del trabajo está incompleta.',
    'Care-provider information must be confirmed before Form 2441 can be completed.': 'Debe confirmar la información del proveedor de cuidado antes de completar el Formulario 2441.',
    'Married-filing-separately childcare-credit exceptions require professional review.': 'Las excepciones del crédito por cuidado para casados que declaran por separado requieren revisión profesional.',
    'Education credits are not available in this calculation for married filing separately.': 'Los créditos de educación no están disponibles en este cálculo para casados que declaran por separado.',
    'Customer document and accuracy verification is not complete.': 'No se ha completado la verificación de los documentos y la exactitud de las respuestas.',
    'Each entered W-2 and interest statement must be compared with the original document.': 'Cada W-2 y estado de intereses ingresado debe compararse con el documento original.',
    'The household facts needed to check filing status are not complete.': 'Los datos del hogar necesarios para verificar el estado civil tributario no están completos.',
    'The selected filing status does not match the common household facts entered so far.': 'El estado civil tributario seleccionado no coincide con los datos comunes del hogar ingresados hasta ahora.',
    'Head of household needs a qualifying person. This guided path has not confirmed one.': 'El estado de cabeza de familia necesita una persona que califique. Este proceso guiado todavía no ha confirmado una.',
    'Head of household generally requires paying more than half the cost of keeping up the home.': 'El estado de cabeza de familia generalmente requiere pagar más de la mitad del costo de mantener el hogar.',
    'The common qualifying surviving spouse requirements have not all been confirmed.': 'Todavía no se han confirmado todos los requisitos comunes para cónyuge sobreviviente que califica.',
    'Age, blindness, and dependent status must be confirmed for the standard deduction.': 'La edad, la ceguera y la condición de dependiente deben confirmarse para la deducción estándar.',
    'Spouse age and blindness must be confirmed for the joint standard deduction.': 'La edad y la ceguera del cónyuge deben confirmarse para la deducción estándar conjunta.',
    'Dependent status must be confirmed.': 'Debe confirmarse la condición de dependiente.',
    'A prior American Opportunity Credit disallowance must be resolved before that credit can be claimed again.': 'Debe resolverse un rechazo anterior del Crédito de Oportunidad Americana antes de volver a reclamar ese crédito.',
    'Earned Income Credit eligibility still needs a required follow-up or tiebreaker review.': 'La elegibilidad para el Crédito por Ingreso del Trabajo todavía necesita una verificación requerida o revisión de desempate.',
    'Schedule EIC must be generated and verified before this return can be treated as complete.': 'El Anexo EIC debe generarse y verificarse antes de considerar completa esta declaración.',
    'Schedule EIC is required. A controlled sample can be generated here, but real identifying numbers and professional verification are still separate.': 'Se requiere el Anexo EIC. Aquí puede generarse una muestra controlada, pero los números de identificación reales y la verificación profesional siguen siendo procesos separados.',
    'Dependent-care benefits, prior-year expenses, student/disability deemed income, and provider-employment-tax issues require separate review when applicable.': 'Los beneficios de cuidado de dependientes, gastos de años anteriores, ingresos atribuidos por estudios o discapacidad y posibles impuestos laborales del proveedor requieren revisión por separado cuando correspondan.',
    'Institution EIN, taxpayer identification numbers, tax-free assistance, support, refundable-credit age rules, and prior-year recapture require final verification. A student cannot receive both AOTC and LLC for the same year.': 'El EIN de la institución, los números de identificación tributaria, la ayuda educativa no tributable, el sustento, las reglas de edad para créditos reembolsables y posibles recuperaciones de años anteriores requieren verificación final. Un estudiante no puede recibir AOTC y LLC para el mismo año.'
  };
  if (exact[message]) return exact[message];
  const student = String(message || '').match(/^Education-credit facts for student (\d+) need review or do not meet the common AOTC or Lifetime Learning Credit questions supported here\.$/);
  if (student) return `Los datos del crédito educativo del estudiante ${student[1]} necesitan revisión o no cumplen las preguntas comunes del Crédito de Oportunidad Americana o del Crédito de Aprendizaje Permanente admitidas aquí.`;
  return String(message || '');
}
function option(id, en, es) { return { id, label: en, label_es: es }; }
function money(value) { const n = Number(value); return Number.isFinite(n) && n >= 0 ? Math.round(n) : null; }
function integer(value, min = 0, max = 100) { const n = Number(value); return Number.isInteger(n) && n >= min && n <= max ? n : null; }
function answerValue(raw) { return raw && typeof raw === 'object' && !Array.isArray(raw) && Object.prototype.hasOwnProperty.call(raw, 'value') ? raw.value : raw; }
function uncertaintyReason(raw) { return raw && typeof raw === 'object' && !Array.isArray(raw) ? clean(raw.uncertainty_reason || '', 60) : ''; }
function uncertain(value) { return value === 'not_sure'; }
function answered(answers, id) { return Object.prototype.hasOwnProperty.call(answers || {}, id) && answers[id] !== '' && answers[id] !== null && answers[id] !== undefined; }
function yn(id, section, en, es, whyEn, whyEs, when = null) {
  return { id, section, type: 'choice', required: true, when, text: { en, es }, why: { en: whyEn, es: whyEs }, options: [option('yes', 'Yes', 'Sí'), option('no', 'No', 'No'), option('not_sure', "I'm not sure yet", 'No estoy seguro todavía')] };
}
function textQuestion(id, section, en, es, hintEn, hintEs, max = 160, when = null, required = true) {
  return { id, section, type: 'text', required, when, text: { en, es }, hint: { en: hintEn, es: hintEs }, max_length: max, allow_uncertainty: true };
}
function amountQuestion(id, section, en, es, hintEn, hintEs, when = null) {
  return { id, section, type: 'money', required: true, when, text: { en, es }, hint: { en: hintEn, es: hintEs }, allow_uncertainty: true };
}
function numberQuestion(id, section, en, es, hintEn, hintEs, min, max, when = null) {
  return { id, section, type: 'number', required: true, when, text: { en, es }, hint: { en: hintEn, es: hintEs }, min, max, allow_uncertainty: true };
}

function buildInitialAssessment(guidedAnswers = {}) {
  const categories = Array.isArray(guidedAnswers.income_categories) ? guidedAnswers.income_categories : [];
  const blockers = [];
  const warnings = [];
  if (guidedAnswers.goal && guidedAnswers.goal !== 'personal_return') blockers.push('This guided return service currently supports an original personal return.');
  if (guidedAnswers.tax_year && guidedAnswers.tax_year !== '2025') blockers.push('This guided return service currently uses the 2025 federal rules and forms.');
  if (guidedAnswers.already_filed === 'yes') blockers.push('A return already filed needs the amendment or prior-return review path.');
  if (guidedAnswers.moved_states === 'yes' || guidedAnswers.worked_other_states === 'yes') blockers.push('Part-year, nonresident, and multistate calculations are not yet available through this guided service.');
  if (guidedAnswers.foreign_activity === 'yes' || guidedAnswers.foreign_activity === 'not_sure') blockers.push('Foreign income, accounts, assets, or business interests require a different preparation path.');
  const unsupportedIncome = categories.filter((item) => ['self_employment','retirement','social_security','unemployment','investments','rental','k1','other'].includes(item));
  if (unsupportedIncome.length) blockers.push('One or more income categories currently require an organizer or professional-completion path.');
  if (guidedAnswers.deduction_categories && Array.isArray(guidedAnswers.deduction_categories) && guidedAnswers.deduction_categories.some((item) => ['mortgage','charity','medical','other'].includes(item))) warnings.push('Possible itemized deductions must be compared before this return can be treated as complete.');
  return {
    tax_year: TAX_YEAR,
    lane: blockers.length ? 'organizer_and_review' : 'first_guided_federal_lane',
    calculation_available: blockers.length === 0,
    blockers,
    warnings,
    allowed_income: ['w2', 'interest_dividends'],
    state_module_status: 'identified_but_not_released',
    filing_status: 'not_filed_or_submitted'
  };
}

function countAnswer(answers, key, max) {
  const n = integer(answers[key], 0, max);
  return n === null ? 0 : n;
}

function buildQuestionList(record = {}) {
  const a = record.answers || {};
  const q = [];
  q.push({ id: 'tax_year_confirm', section: 'eligibility', type: 'choice', required: true, text: { en: 'Are you preparing an original 2025 federal personal return?', es: '¿Está preparando una declaración federal personal original de 2025?' }, hint: { en: 'A filed return, another year, or a business return uses a different path.', es: 'Una declaración ya presentada, otro año o una declaración de negocio usa otro camino.' }, options: [option('yes', 'Yes', 'Sí'), option('no', 'No', 'No'), option('not_sure', "I'm not sure yet", 'No estoy seguro todavía')] });
  q.push({ id: 'marital_status_dec31', section: 'household', type: 'choice', required: true, text: { en: 'What was your marital situation on December 31, 2025?', es: '¿Cuál era su situación matrimonial el 31 de diciembre de 2025?' }, hint: { en: 'We use this and later household questions to check which filing statuses may apply.', es: 'Usamos esta respuesta y preguntas posteriores del hogar para verificar qué estados civiles tributarios pueden corresponder.' }, options: [option('never_married', 'Never married', 'Nunca casado/a'), option('married', 'Married', 'Casado/a'), option('divorced_or_legally_separated', 'Divorced or legally separated under a final decree', 'Divorciado/a o legalmente separado/a bajo decreto final'), option('widowed', 'Widowed', 'Viudo/a'), option('not_sure', "I'm not sure yet", 'No estoy seguro todavía')] });
  const maritalSituation = a.marital_status_dec31;
  q.push({ id: 'spouse_died_year', section: 'household', type: 'choice', required: true, text: { en: 'In which year did your spouse die?', es: '¿En qué año falleció su cónyuge?' }, hint: { en: 'The year can affect whether a joint return or qualifying surviving spouse status may be available.', es: 'El año puede afectar si puede usar una declaración conjunta o el estado de cónyuge sobreviviente que califica.' }, options: [option('2025', '2025', '2025'), option('2024', '2024', '2024'), option('2023', '2023', '2023'), option('before_2023', 'Before 2023', 'Antes de 2023'), option('not_sure', "I'm not sure yet", 'No estoy seguro todavía')], when: () => maritalSituation === 'widowed' });
  q.push(yn('remarried_by_year_end', 'household', 'Did you remarry before the end of 2025?', '¿Volvió a casarse antes del final de 2025?', 'Remarriage changes which filing status may be available.', 'Volver a casarse cambia los estados civiles tributarios que pueden estar disponibles.', () => maritalSituation === 'widowed'));
  const jointDecisionNeeded = maritalSituation === 'married' || (maritalSituation === 'widowed' && a.spouse_died_year === '2025' && a.remarried_by_year_end === 'no');
  q.push(yn('filing_jointly_with_spouse', 'household', 'Do you plan to file a joint 2025 return with your spouse?', '¿Planea presentar una declaración conjunta de 2025 con su cónyuge?', 'A joint return generally reports both spouses’ income and deductions.', 'Una declaración conjunta generalmente informa los ingresos y deducciones de ambos cónyuges.', () => jointDecisionNeeded));
  q.push(yn('lived_apart_last_six_months', 'household', 'Did you live apart from your spouse for all of the last six months of 2025?', '¿Vivió separado/a de su cónyuge durante los últimos seis meses completos de 2025?', 'This can affect head-of-household status and the special EIC rule for separated spouses.', 'Esto puede afectar el estado de cabeza de familia y la regla especial del EIC para cónyuges separados.', () => maritalSituation === 'married' && a.filing_jointly_with_spouse === 'no'));
  q.push(yn('written_legal_separation', 'household', 'Were you legally separated under state law by a written separation agreement or decree of separate maintenance?', '¿Estaba legalmente separado/a bajo la ley estatal mediante acuerdo escrito o decreto de manutención separada?', 'This can affect the special EIC rule for separated spouses.', 'Esto puede afectar la regla especial del EIC para cónyuges separados.', () => maritalSituation === 'married' && a.filing_jointly_with_spouse === 'no' && a.lived_apart_last_six_months !== 'yes'));
  q.push(yn('same_household_end_year', 'household', 'Did you and your spouse live in the same household at the end of 2025?', '¿Vivían usted y su cónyuge en el mismo hogar al final de 2025?', 'A legally separated spouse using the special EIC rule cannot have lived in the same household at year end.', 'Un cónyuge legalmente separado que usa la regla especial del EIC no puede haber vivido en el mismo hogar al final del año.', () => maritalSituation === 'married' && a.filing_jointly_with_spouse === 'no' && a.written_legal_separation === 'yes'));
  q.push({ id: 'filing_status', section: 'household', type: 'choice', required: true, text: { en: 'Which filing status do you expect to use?', es: '¿Qué estado civil tributario espera usar?' }, hint: { en: 'Choose the best answer you can. We will compare it with your household facts and explain any mismatch.', es: 'Elija la mejor respuesta posible. La compararemos con los datos de su hogar y explicaremos cualquier diferencia.' }, options: Object.entries(FILING_STATUSES).map(([id, item]) => option(id, item.label, item.label_es)).concat([option('not_sure', "I'm not sure yet", 'No estoy seguro todavía')]) });
  q.push(numberQuestion('taxpayer_age', 'household', 'How old were you at the end of 2025?', '¿Qué edad tenía al final de 2025?', 'Age affects the standard deduction and the Earned Income Credit rules.', 'La edad afecta la deducción estándar y las reglas del Crédito por Ingreso del Trabajo.', 0, 120));
  q.push(yn('taxpayer_blind', 'household', 'Were you considered blind under the tax rules at the end of 2025?', '¿Se consideraba ciego/a según las reglas tributarias al final de 2025?', 'Blindness can increase the standard deduction.', 'La ceguera puede aumentar la deducción estándar.'));
  q.push(yn('taxpayer_claimed_as_dependent', 'household', 'Can another taxpayer claim you as a dependent for 2025?', '¿Puede otro contribuyente reclamarlo como dependiente para 2025?', 'A dependent may have a different standard-deduction calculation and may not qualify for certain credits.', 'Un dependiente puede tener una deducción estándar diferente y quizá no califique para ciertos créditos.'));
  q.push(yn('main_home_us', 'household', 'Was your main home in the United States for more than half of 2025?', '¿Estuvo su hogar principal en Estados Unidos durante más de la mitad de 2025?', 'This can affect refundable child-related credits and the Earned Income Credit.', 'Esto puede afectar créditos reembolsables por hijos y el Crédito por Ingreso del Trabajo.'));
  const joint = a.filing_status === 'married_filing_jointly';
  q.push(numberQuestion('spouse_age', 'household', 'How old was your spouse at the end of 2025?', '¿Qué edad tenía su cónyuge al final de 2025?', 'Age can affect the joint standard deduction and the Earned Income Credit.', 'La edad puede afectar la deducción estándar conjunta y el Crédito por Ingreso del Trabajo.', 0, 120, () => joint));
  q.push(yn('spouse_blind', 'household', 'Was your spouse considered blind under the tax rules at the end of 2025?', '¿Se consideraba ciego/a su cónyuge según las reglas tributarias al final de 2025?', 'This can increase the joint standard deduction.', 'Esto puede aumentar la deducción estándar conjunta.', () => joint));
  q.push(yn('spouse_main_home_us', 'household', 'Was your spouse’s main home in the United States for more than half of 2025?', '¿Estuvo el hogar principal de su cónyuge en Estados Unidos durante más de la mitad de 2025?', 'This matters for a self-only Earned Income Credit on a joint return.', 'Esto importa para un Crédito por Ingreso del Trabajo sin hijo en una declaración conjunta.', () => joint));
  q.push(textQuestion('taxpayer_first_name', 'household', 'What is your first name?', '¿Cuál es su nombre?', 'Use the name that should appear on the return.', 'Use el nombre que debe aparecer en la declaración.', 35));
  q.push(textQuestion('taxpayer_last_name', 'household', 'What is your last name?', '¿Cuál es su apellido?', 'Use the name that should appear on the return.', 'Use el apellido que debe aparecer en la declaración.', 35));
  q.push(textQuestion('spouse_first_name', 'household', "What is your spouse's first name?", '¿Cuál es el nombre de su cónyuge?', 'Use the name that should appear on the joint return.', 'Use el nombre que debe aparecer en la declaración conjunta.', 35, () => joint));
  q.push(textQuestion('spouse_last_name', 'household', "What is your spouse's last name?", '¿Cuál es el apellido de su cónyuge?', 'Use the name that should appear on the joint return.', 'Use el apellido que debe aparecer en la declaración conjunta.', 35, () => joint));
  q.push(textQuestion('street', 'address', 'What is your mailing street address?', '¿Cuál es su dirección postal?', 'Do not enter a Social Security number or bank information.', 'No escriba un número de Seguro Social ni información bancaria.', 80));
  q.push(textQuestion('apartment', 'address', 'Apartment or unit number, if any?', '¿Número de apartamento o unidad, si corresponde?', 'Leave this blank when there is no apartment or unit.', 'Déjelo en blanco si no hay apartamento o unidad.', 20, null, false));
  q.push(textQuestion('city', 'address', 'What city or town should appear on the return?', '¿Qué ciudad o pueblo debe aparecer en la declaración?', 'Enter the mailing city or town.', 'Escriba la ciudad o pueblo postal.', 50));
  q.push(textQuestion('state', 'address', 'What is the two-letter state abbreviation?', '¿Cuál es la abreviatura estatal de dos letras?', 'Example: NY, NJ, or FL.', 'Ejemplo: NY, NJ o FL.', 2));
  q.push(textQuestion('zip', 'address', 'What is the ZIP code?', '¿Cuál es el código postal?', 'Enter five digits or ZIP+4.', 'Escriba cinco dígitos o ZIP+4.', 10));
  q.push(numberQuestion('w2_count', 'wages', 'How many W-2 forms will you enter?', '¿Cuántos formularios W-2 ingresará?', 'Enter 0 if you had no W-2 wages.', 'Escriba 0 si no tuvo salarios W-2.', 0, 10));
  const w2Count = countAnswer(a, 'w2_count', 10);
  for (let i = 1; i <= w2Count; i += 1) {
    q.push(textQuestion(`w2_${i}_employer`, 'wages', `W-2 ${i}: employer name?`, `W-2 ${i}: ¿nombre del empleador?`, 'Use the name printed on the W-2.', 'Use el nombre impreso en el W-2.', 120));
    q.push(amountQuestion(`w2_${i}_wages`, 'wages', `W-2 ${i}: wages from box 1?`, `W-2 ${i}: ¿salarios de la casilla 1?`, 'Enter whole dollars for this guided calculation.', 'Escriba dólares enteros para este cálculo guiado.'));
    q.push(amountQuestion(`w2_${i}_withholding`, 'wages', `W-2 ${i}: federal income tax withheld from box 2?`, `W-2 ${i}: ¿impuesto federal retenido de la casilla 2?`, 'Enter 0 if box 2 is blank.', 'Escriba 0 si la casilla 2 está en blanco.'));
    q.push(amountQuestion(`w2_${i}_ss_tax`, 'wages', `W-2 ${i}: Social Security tax withheld from box 4?`, `W-2 ${i}: ¿impuesto del Seguro Social retenido de la casilla 4?`, 'This is used only for certain child-credit checks.', 'Esto se usa solamente para ciertas verificaciones del crédito por hijos.'));
    q.push(amountQuestion(`w2_${i}_medicare_tax`, 'wages', `W-2 ${i}: Medicare tax withheld from box 6?`, `W-2 ${i}: ¿impuesto de Medicare retenido de la casilla 6?`, 'This is used only for certain child-credit checks.', 'Esto se usa solamente para ciertas verificaciones del crédito por hijos.'));
    q.push(yn(`w2_${i}_verified`, 'wages', `W-2 ${i}: did you compare these amounts with the original W-2?`, `W-2 ${i}: ¿comparó estas cantidades con el W-2 original?`, 'We will show this source check in your final review.', 'Mostraremos esta verificación de fuente en su revisión final.'));
  }
  q.push(numberQuestion('interest_count', 'interest', 'How many taxable-interest statements will you enter?', '¿Cuántos estados de intereses tributables ingresará?', 'This can include Forms 1099-INT and bank interest statements. Enter 0 if none.', 'Esto puede incluir formularios 1099-INT y estados bancarios. Escriba 0 si no tiene.', 0, 20));
  const interestCount = countAnswer(a, 'interest_count', 20);
  for (let i = 1; i <= interestCount; i += 1) {
    q.push(textQuestion(`interest_${i}_payer`, 'interest', `Interest statement ${i}: payer name?`, `Estado de intereses ${i}: ¿nombre del pagador?`, 'Example: the bank or financial institution.', 'Ejemplo: el banco o institución financiera.', 120));
    q.push(amountQuestion(`interest_${i}_taxable`, 'interest', `Interest statement ${i}: taxable interest?`, `Estado de intereses ${i}: ¿interés tributable?`, 'Usually shown in box 1 of Form 1099-INT.', 'Generalmente aparece en la casilla 1 del Formulario 1099-INT.'));
    q.push(amountQuestion(`interest_${i}_tax_exempt`, 'interest', `Interest statement ${i}: tax-exempt interest, if any?`, `Estado de intereses ${i}: ¿interés exento, si corresponde?`, 'Enter 0 if none. State treatment may differ.', 'Escriba 0 si no tiene. El tratamiento estatal puede ser diferente.'));
    q.push(amountQuestion(`interest_${i}_withholding`, 'interest', `Interest statement ${i}: federal tax withheld, if any?`, `Estado de intereses ${i}: ¿impuesto federal retenido, si corresponde?`, 'Enter 0 if none.', 'Escriba 0 si no tiene.'));
    q.push(yn(`interest_${i}_verified`, 'interest', `Interest statement ${i}: did you compare these amounts with the original statement?`, `Estado de intereses ${i}: ¿comparó estas cantidades con el estado original?`, 'We will show this source check in your final review.', 'Mostraremos esta verificación de fuente en su revisión final.'));
  }
  q.push(numberQuestion('dependent_count', 'dependents', 'How many people do you expect to claim as dependents?', '¿Cuántas personas espera reclamar como dependientes?', 'Enter 0 if none. Do not enter Social Security numbers here.', 'Escriba 0 si no tiene. No escriba números de Seguro Social aquí.', 0, 4));
  const dependentCount = countAnswer(a, 'dependent_count', 4);
  q.push(yn('ctc_filer_id_requirements', 'dependents', 'If a child credit may apply, will the required filer identification numbers be issued by the return due date?', 'Si puede aplicar un crédito por hijos, ¿se emitirán los números de identificación requeridos de los declarantes antes de la fecha límite?', 'For 2025, the Child Tax Credit and Additional Child Tax Credit have filer Social Security number requirements. Do not enter any number here.', 'Para 2025, el Crédito Tributario por Hijos y el Crédito Tributario Adicional por Hijos tienen requisitos de Seguro Social para los declarantes. No escriba ningún número aquí.', () => dependentCount > 0));
  q.push(yn('actc_nontaxable_combat_pay', 'dependents', 'Did you or your spouse receive nontaxable combat pay during 2025?', '¿Recibió usted o su cónyuge paga de combate no tributable durante 2025?', 'Combat pay can change the earned-income amount used on Schedule 8812. Do not enter a dollar amount here.', 'La paga de combate puede cambiar el ingreso del trabajo usado en el Anexo 8812. No escriba una cantidad aquí.', () => dependentCount > 0));
  q.push(yn('actc_bona_fide_puerto_rico', 'dependents', 'Were you a bona fide resident of Puerto Rico during 2025?', '¿Fue residente bona fide de Puerto Rico durante 2025?', 'Puerto Rico residents use additional Schedule 8812 rules that need a separate path.', 'Los residentes de Puerto Rico usan reglas adicionales del Anexo 8812 que necesitan otro proceso.', () => dependentCount > 0));
  q.push(yn('actc_credit_limit_b_items', 'dependents', 'Are you claiming a mortgage-interest credit, adoption credit, residential clean-energy credit, or District of Columbia first-time-homebuyer credit?', '¿Reclama un crédito por intereses hipotecarios, adopción, energía limpia residencial o compra de primera vivienda del Distrito de Columbia?', 'These credits can require Credit Limit Worksheet B before Schedule 8812 line 13 is complete.', 'Estos créditos pueden requerir la Hoja de Límite de Crédito B antes de completar la línea 13 del Anexo 8812.', () => dependentCount > 0));
  q.push(yn('actc_additional_medicare_rrta', 'dependents', 'Did you or your spouse have Additional Medicare Tax or tier 1 RRTA tax for 2025?', '¿Tuvo usted o su cónyuge Impuesto Adicional de Medicare o impuesto RRTA de nivel 1 para 2025?', 'Three-or-more-child ACTC calculations may require a separate tax worksheet.', 'Los cálculos del ACTC con tres o más hijos pueden requerir una hoja tributaria separada.', () => dependentCount > 0));
  for (let i = 1; i <= dependentCount; i += 1) {
    q.push(textQuestion(`dep_${i}_first_name`, 'dependents', `Dependent ${i}: first name?`, `Dependiente ${i}: ¿nombre?`, 'Do not enter a taxpayer identification number.', 'No escriba un número de identificación tributaria.', 35));
    q.push(textQuestion(`dep_${i}_last_name`, 'dependents', `Dependent ${i}: last name?`, `Dependiente ${i}: ¿apellido?`, 'Use the name shown on the person’s records. Do not enter a taxpayer identification number.', 'Use el apellido que aparece en los registros de la persona. No escriba un número de identificación tributaria.', 40));
    q.push({ id: `dep_${i}_relationship`, section: 'dependents', type: 'choice', required: true, text: { en: `Dependent ${i}: relationship to you?`, es: `Dependiente ${i}: ¿relación con usted?` }, options: [option('child', 'Child, stepchild, foster child, or descendant', 'Hijo/a, hijastro/a, hijo/a de crianza o descendiente'), option('sibling', 'Sibling, stepsibling, or descendant', 'Hermano/a, hermanastro/a o descendiente'), option('parent', 'Parent or ancestor', 'Padre, madre o antepasado'), option('other_relative', 'Other relative', 'Otro familiar'), option('nonrelative', 'Other person who lived with me', 'Otra persona que vivió conmigo'), option('not_sure', "I'm not sure yet", 'No estoy seguro todavía')] });
    q.push(numberQuestion(`dep_${i}_age`, 'dependents', `Dependent ${i}: age at the end of 2025?`, `Dependiente ${i}: ¿edad al final de 2025?`, 'Enter age in whole years. Special birth or death rules can be reviewed later.', 'Escriba la edad en años completos. Las reglas especiales de nacimiento o fallecimiento pueden revisarse después.', 0, 120));
    q.push(numberQuestion(`dep_${i}_months`, 'dependents', `Dependent ${i}: how many months did this person live with you in 2025?`, `Dependiente ${i}: ¿cuántos meses vivió esta persona con usted en 2025?`, 'Temporary absences can count as time living with you.', 'Las ausencias temporales pueden contar como tiempo viviendo con usted.', 0, 12));
    q.push(yn(`dep_${i}_student`, 'dependents', `Dependent ${i}: was this person a full-time student for at least five months?`, `Dependiente ${i}: ¿fue estudiante de tiempo completo durante al menos cinco meses?`, 'Student status can matter for older children.', 'La condición de estudiante puede importar para hijos mayores.'));
    q.push(yn(`dep_${i}_disabled`, 'dependents', `Dependent ${i}: was this person permanently and totally disabled?`, `Dependiente ${i}: ¿estaba esta persona total y permanentemente incapacitada?`, 'Disability can affect age and care rules.', 'La discapacidad puede afectar las reglas de edad y cuidado.'));
    q.push(yn(`dep_${i}_own_support`, 'dependents', `Dependent ${i}: did this person provide more than half of their own support?`, `Dependiente ${i}: ¿proporcionó esta persona más de la mitad de su propia manutención?`, 'A qualifying child generally cannot provide more than half of their own support.', 'Un hijo que califica generalmente no puede proporcionar más de la mitad de su propia manutención.'));
    q.push(yn(`dep_${i}_citizen_resident`, 'dependents', `Dependent ${i}: was this person a U.S. citizen, U.S. national, or U.S. resident alien?`, `Dependiente ${i}: ¿era ciudadano, nacional o residente extranjero de EE. UU.?`, 'Citizenship or residency rules affect dependent credits.', 'Las reglas de ciudadanía o residencia afectan los créditos por dependientes.'));
    q.push(yn(`dep_${i}_younger_than_taxpayer`, 'dependents', `Dependent ${i}: was this person younger than you and, if filing jointly, younger than your spouse?`, `Dependiente ${i}: ¿era esta persona menor que usted y, si presentan juntos, menor que su cónyuge?`, 'The qualifying-child rules generally include an age comparison, with a special rule for permanent and total disability.', 'Las reglas de hijo calificado generalmente incluyen una comparación de edad, con una regla especial para incapacidad total y permanente.'));
    q.push(yn(`dep_${i}_joint_return`, 'dependents', `Dependent ${i}: did this person file a joint return with a spouse for a reason other than claiming a refund of tax withheld or estimated tax paid?`, `Dependiente ${i}: ¿presentó esta persona una declaración conjunta con un cónyuge por una razón distinta de reclamar un reembolso de impuestos retenidos o estimados pagados?`, 'A joint return can prevent someone from being claimed as a dependent unless the return was filed only to claim a refund.', 'Una declaración conjunta puede impedir reclamar a una persona como dependiente, salvo cuando se presentó solamente para reclamar un reembolso.'));
    q.push(yn(`dep_${i}_valid_ssn`, 'dependents', `Dependent ${i}: will this person have a valid Social Security number issued by the return due date?`, `Dependiente ${i}: ¿tendrá esta persona un número de Seguro Social válido emitido para la fecha límite?`, 'A valid SSN is required for the 2025 child tax credit and to use the child for a higher Earned Income Credit. Do not enter the number here.', 'Se requiere un SSN válido para el crédito tributario por hijos de 2025 y para usar al hijo en un Crédito por Ingreso del Trabajo mayor. No escriba el número aquí.'));
    q.push(yn(`dep_${i}_valid_tin`, 'dependents', `Dependent ${i}: will this person have an allowed taxpayer identification number by the return due date?`, `Dependiente ${i}: ¿tendrá esta persona un número de identificación tributaria permitido antes de la fecha límite?`, 'This can be an SSN, ITIN, or ATIN when the tax rules allow it. Do not enter the number here.', 'Puede ser un SSN, ITIN o ATIN cuando las reglas tributarias lo permiten. No escriba el número aquí.'));
    q.push(textQuestion(`dep_${i}_relationship_detail`, 'dependents', `Dependent ${i}: what exact relationship should appear on a tax form?`, `Dependiente ${i}: ¿qué relación exacta debe aparecer en un formulario tributario?`, 'Examples: son, daughter, grandchild, brother, sister, niece, nephew, or eligible foster child.', 'Ejemplos: hijo, hija, nieto, nieta, hermano, hermana, sobrino, sobrina o hijo de crianza elegible.', 40));
    q.push(yn(`dep_${i}_other_person_could_claim`, 'dependents', `Dependent ${i}: could another person also meet the qualifying-child tests for this person?`, `Dependiente ${i}: ¿podría otra persona también cumplir las pruebas de hijo calificado para esta persona?`, 'When more than one person can claim the same child, special tiebreaker rules may apply.', 'Cuando más de una persona puede reclamar al mismo hijo, pueden aplicar reglas especiales de desempate.'));
    q.push(yn(`dep_${i}_tiebreaker_resolved`, 'dependents', `Dependent ${i}: has it been confirmed that you are the person entitled to use this child for the Earned Income Credit?`, `Dependiente ${i}: ¿se confirmó que usted es la persona con derecho a usar a este hijo para el Crédito por Ingreso del Trabajo?`, 'This should be confirmed before the EIC is calculated with this child.', 'Esto debe confirmarse antes de calcular el EIC con este hijo.', () => a[`dep_${i}_other_person_could_claim`] === 'yes'));
    q.push(numberQuestion(`dep_${i}_schedule_eic_us_months`, 'dependents', `Dependent ${i}: how many months did this person live with you in the United States during 2025?`, `Dependiente ${i}: ¿cuántos meses vivió esta persona con usted en Estados Unidos durante 2025?`, 'Schedule EIC generally uses an entry from 7 through 12 after its temporary-absence and special rules are applied.', 'El Anexo EIC generalmente usa una cantidad de 7 a 12 después de aplicar sus reglas de ausencia temporal y reglas especiales.', 7, 12, () => classifyDependent(a, i).possible_eic_child));
    q.push(yn(`dep_${i}_schedule_eic_verified`, 'dependents', `Dependent ${i}: did you compare the name, birth year, exact relationship, and months lived with you in the United States with reliable records?`, `Dependiente ${i}: ¿comparó el nombre, año de nacimiento, relación y meses de residencia en EE. UU. con registros confiables?`, 'This source check is required before the controlled Schedule EIC sample can be generated.', 'Esta verificación de fuentes es necesaria antes de generar la muestra controlada del Anexo EIC.', () => classifyDependent(a, i).possible_eic_child));
  }
  q.push(yn('paid_more_than_half_home_cost', 'household', 'Did you pay more than half the cost of keeping up your home for 2025?', '¿Pagó más de la mitad del costo de mantener su hogar durante 2025?', 'This can affect head-of-household and qualifying surviving spouse status.', 'Esto puede afectar el estado de cabeza de familia y de cónyuge sobreviviente que califica.'));
  q.push(yn('qss_child_lived_all_year', 'household', 'Did your child or stepchild live in your home all year, apart from temporary absences?', '¿Vivió su hijo/a o hijastro/a en su hogar todo el año, aparte de ausencias temporales?', 'This is one of the common qualifying surviving spouse requirements.', 'Este es uno de los requisitos comunes para el estado de cónyuge sobreviviente que califica.', () => a.filing_status === 'qualifying_surviving_spouse'));
  const earnedIncomeSoFar = sumAnswers(a, 'w2', 'wages', w2Count);
  const preliminaryEicChildCount = Math.min(3, dependentCount);
  const preliminaryEicLimit = eic2025.incomeLimit(a.filing_status, preliminaryEicChildCount) || 68675;
  const possibleEicCheck = earnedIncomeSoFar > 0 && earnedIncomeSoFar < preliminaryEicLimit;
  q.push(yn('eic_taxpayer_valid_ssn', 'dependents', 'Will you have a Social Security number valid for the Earned Income Credit by the return due date?', '¿Tendrá un número de Seguro Social válido para el Crédito por Ingreso del Trabajo antes de la fecha límite?', 'An ITIN does not qualify for the EIC. Do not enter the number here.', 'Un ITIN no califica para el EIC. No escriba el número aquí.', () => possibleEicCheck));
  q.push(yn('eic_spouse_valid_ssn', 'dependents', 'Will your spouse have a Social Security number valid for the Earned Income Credit by the return due date?', '¿Tendrá su cónyuge un número de Seguro Social válido para el Crédito por Ingreso del Trabajo antes de la fecha límite?', 'Both spouses need valid SSNs on a joint return. Do not enter the number here.', 'Ambos cónyuges necesitan SSN válidos en una declaración conjunta. No escriba el número aquí.', () => possibleEicCheck && joint));
  q.push(yn('eic_citizen_resident_all_year', 'dependents', 'Were you a U.S. citizen or resident alien for all of 2025?', '¿Fue ciudadano estadounidense o residente extranjero durante todo 2025?', 'A special joint-return election may apply when a spouse was a nonresident alien, but that requires separate review.', 'Puede aplicar una elección especial de declaración conjunta cuando un cónyuge fue extranjero no residente, pero eso requiere revisión por separado.', () => possibleEicCheck));
  q.push(yn('eic_form2555', 'dependents', 'Will you file Form 2555 for foreign earned income?', '¿Presentará el Formulario 2555 por ingresos ganados en el extranjero?', 'A taxpayer who files Form 2555 cannot claim the EIC.', 'Un contribuyente que presenta el Formulario 2555 no puede reclamar el EIC.', () => possibleEicCheck));
  q.push(amountQuestion('eic_other_investment_income', 'dependents', 'How much investment income did you have in addition to the interest entered here?', '¿Cuánto ingreso de inversiones tuvo además de los intereses ingresados aquí?', 'Include dividends, capital gains, royalties, and other investment income. Enter 0 if none.', 'Incluya dividendos, ganancias de capital, regalías y otros ingresos de inversiones. Escriba 0 si no hubo ninguno.', () => possibleEicCheck));
  q.push(yn('eic_taxpayer_qualifying_child_of_another', 'dependents', 'Could you be the qualifying child of another taxpayer for 2025?', '¿Podría usted ser el hijo calificado de otro contribuyente para 2025?', 'A person who is another taxpayer’s qualifying child generally cannot claim the EIC.', 'Una persona que es hijo calificado de otro contribuyente generalmente no puede reclamar el EIC.', () => possibleEicCheck));
  q.push(yn('eic_prior_disallowed', 'dependents', 'Was your Earned Income Credit reduced or disallowed for a year after 1996 for a reason other than a math or clerical error?', '¿Se redujo o rechazó su Crédito por Ingreso del Trabajo para un año posterior a 1996 por una razón distinta de un error matemático o administrativo?', 'Form 8862 may be required before claiming the credit again.', 'Puede requerirse el Formulario 8862 antes de volver a reclamar el crédito.', () => possibleEicCheck));
  q.push(yn('eic_8862_resolved', 'dependents', 'If Form 8862 is required, has that requirement been reviewed and completed?', 'Si se requiere el Formulario 8862, ¿se revisó y completó ese requisito?', 'The return should not claim the EIC until this is resolved.', 'La declaración no debe reclamar el EIC hasta resolverlo.', () => possibleEicCheck && a.eic_prior_disallowed === 'yes'));
  q.push(yn('childcare_paid', 'childcare', 'Did you pay for care so you could work or look for work?', '¿Pagó cuidado para poder trabajar o buscar trabajo?', 'These expenses may qualify for the child and dependent care credit.', 'Estos gastos pueden calificar para el crédito por cuidado de hijos y dependientes.'));
  q.push(amountQuestion('childcare_expenses', 'childcare', 'How much did you pay for qualifying care during 2025?', '¿Cuánto pagó por cuidado que califica durante 2025?', 'Enter only expenses paid for care that allowed you to work or look for work.', 'Escriba solamente gastos de cuidado que le permitieron trabajar o buscar trabajo.', () => a.childcare_paid === 'yes'));
  q.push(numberQuestion('childcare_person_count', 'childcare', 'How many qualifying people received the care?', '¿Cuántas personas que califican recibieron el cuidado?', 'The expense limit is different for one person and two or more people.', 'El límite de gastos es diferente para una persona y para dos o más.', 1, 4, () => a.childcare_paid === 'yes'));
  q.push(yn('childcare_provider_info', 'childcare', 'Do you have the care provider’s name, address, and taxpayer information?', '¿Tiene el nombre, dirección e información tributaria del proveedor de cuidado?', 'Form 2441 generally requires provider information. Do not enter the identifying number here.', 'El Formulario 2441 generalmente requiere información del proveedor. No escriba el número de identificación aquí.', () => a.childcare_paid === 'yes'));
  q.push(amountQuestion('childcare_spouse_earned_income', 'childcare', "What was your spouse's earned income for 2025?", '¿Cuál fue el ingreso ganado de su cónyuge para 2025?', 'This limit applies to a joint return. Student or disability deemed-income rules require review.', 'Este límite aplica a una declaración conjunta. Las reglas de ingreso atribuido por estudios o discapacidad requieren revisión.', () => a.childcare_paid === 'yes' && a.filing_status === 'married_filing_jointly'));
  q.push(yn('education_paid', 'education', 'Did you pay qualified college or other postsecondary education expenses?', '¿Pagó gastos calificados de universidad u otra educación postsecundaria?', 'These expenses may qualify for an education credit.', 'Estos gastos pueden calificar para un crédito educativo.'));
  q.push(numberQuestion('education_student_count', 'education', 'For how many students did you pay education expenses?', '¿Para cuántos estudiantes pagó gastos de educación?', 'This guided service currently reviews up to two students.', 'Este servicio guiado actualmente revisa hasta dos estudiantes.', 1, 2, () => a.education_paid === 'yes'));
  q.push(yn('education_claimant_under24', 'education', 'Were you, the person claiming the education credit, under age 24 at the end of 2025?', '¿Tenía usted, la persona que reclama el crédito educativo, menos de 24 años al final de 2025?', 'Special rules can limit the refundable part of the American Opportunity Credit for some taxpayers under age 24.', 'Reglas especiales pueden limitar la parte reembolsable del Crédito de Oportunidad Americana para algunos contribuyentes menores de 24 años.', () => a.education_paid === 'yes'));
  q.push(yn('education_tin_requirements', 'education', 'Will you and each student have a Social Security number, ITIN, or other permitted taxpayer identification number issued by the return due date?', '¿Tendrán usted y cada estudiante un Seguro Social, ITIN u otro número de identificación tributaria permitido emitido antes de la fecha límite?', 'Education credits generally require timely taxpayer identification numbers. Do not enter the numbers here.', 'Los créditos educativos generalmente requieren números de identificación tributaria emitidos a tiempo. No escriba los números aquí.', () => a.education_paid === 'yes'));
  const educationCount = a.education_paid === 'yes' ? countAnswer(a, 'education_student_count', 2) : 0;
  for (let i = 1; i <= educationCount; i += 1) {
    q.push(textQuestion(`edu_${i}_name`, 'education', `Student ${i}: name?`, `Estudiante ${i}: ¿nombre?`, 'Do not enter a Social Security number here.', 'No escriba un número de Seguro Social aquí.', 70));
    q.push(amountQuestion(`edu_${i}_expenses`, 'education', `Student ${i}: how much was paid for tuition, required enrollment fees, and required course materials?`, `Estudiante ${i}: ¿cuánto se pagó por matrícula, cuotas obligatorias de inscripción y materiales requeridos del curso?`, 'Include eligible books, supplies, and equipment needed for enrollment or attendance. We will ask separately about tax-free assistance.', 'Incluya libros, suministros y equipo elegibles necesarios para la inscripción o asistencia. Preguntaremos por separado sobre ayuda educativa no tributable.'));
    q.push(amountQuestion(`edu_${i}_tax_free_assistance`, 'education', `Student ${i}: how much tax-free education assistance paid these expenses?`, `Estudiante ${i}: ¿cuánta ayuda educativa no tributable pagó estos gastos?`, 'Examples can include tax-free scholarships, grants, and employer educational assistance. Enter 0 if none.', 'Ejemplos pueden incluir becas, subvenciones y ayuda educativa del empleador no tributables. Escriba 0 si no hubo ninguna.'));
    q.push(yn(`edu_${i}_1098t`, 'education', `Student ${i}: did the student receive Form 1098-T?`, `Estudiante ${i}: ¿recibió el Formulario 1098-T?`, 'Form 1098-T and the school EIN are generally needed.', 'Generalmente se necesitan el Formulario 1098-T y el EIN de la escuela.'));
    q.push(yn(`edu_${i}_half_time`, 'education', `Student ${i}: was the student enrolled at least half-time in a degree or credential program?`, `Estudiante ${i}: ¿estuvo matriculado al menos medio tiempo en un programa de grado o credencial?`, 'This is one of the American Opportunity Credit requirements.', 'Este es uno de los requisitos del Crédito de Oportunidad Americana.'));
    q.push(yn(`edu_${i}_first_four_complete`, 'education', `Student ${i}: had the student completed the first four years of postsecondary education before 2025?`, `Estudiante ${i}: ¿había completado los primeros cuatro años de educación postsecundaria antes de 2025?`, 'A student who completed the first four years before 2025 generally cannot use the American Opportunity Credit.', 'Un estudiante que completó los primeros cuatro años antes de 2025 generalmente no puede usar el Crédito de Oportunidad Americana.'));
    q.push(yn(`edu_${i}_four_prior_aotc`, 'education', `Student ${i}: was the American Opportunity Credit claimed for this student in four prior tax years?`, `Estudiante ${i}: ¿se reclamó el Crédito de Oportunidad Americana para este estudiante en cuatro años anteriores?`, 'The credit generally cannot be claimed for more than four tax years per student.', 'El crédito generalmente no puede reclamarse por más de cuatro años tributarios por estudiante.'));
    q.push(yn(`edu_${i}_felony`, 'education', `Student ${i}: was the student convicted of a felony drug offense before the end of 2025?`, `Estudiante ${i}: ¿fue condenado por un delito grave de drogas antes del final de 2025?`, 'This can prevent the American Opportunity Credit.', 'Esto puede impedir el Crédito de Oportunidad Americana.'));
    q.push(yn(`edu_${i}_claimed_by_other`, 'education', `Student ${i}: can another taxpayer claim this student as a dependent for 2025?`, `Estudiante ${i}: ¿puede otro contribuyente reclamar a este estudiante como dependiente para 2025?`, 'The person entitled to claim the student generally claims the education credit.', 'La persona con derecho a reclamar al estudiante generalmente reclama el crédito educativo.'));
    q.push(yn(`edu_${i}_llc_eligible`, 'education', `Student ${i}: were the courses taken at an eligible school for postsecondary education or to acquire or improve job skills?`, `Estudiante ${i}: ¿se tomaron los cursos en una institución elegible para educación postsecundaria o para adquirir o mejorar habilidades laborales?`, 'This can qualify for the Lifetime Learning Credit even when the American Opportunity Credit does not apply.', 'Esto puede calificar para el Crédito de Aprendizaje Permanente aun cuando no corresponda el Crédito de Oportunidad Americana.'));
    q.push(amountQuestion(`edu_${i}_llc_expenses`, 'education', `Student ${i}: how much qualified Lifetime Learning Credit expense was paid before tax-free assistance?`, `Estudiante ${i}: ¿cuánto gasto calificado se pagó para el Crédito de Aprendizaje Permanente antes de la ayuda educativa no tributable?`, 'Include tuition and required fees. Include books or supplies only when they had to be paid to the school as a condition of enrollment or attendance.', 'Incluya matrícula y cuotas obligatorias. Incluya libros o suministros solamente cuando debían pagarse a la institución como condición de inscripción o asistencia.', () => a[`edu_${i}_llc_eligible`] === 'yes'));
  }
  q.push(yn('education_prior_disallowed', 'education', 'Was an American Opportunity Credit reduced or disallowed for a year after 2015 for a reason other than a math or clerical error?', '¿Se redujo o rechazó un Crédito de Oportunidad Americana para un año posterior a 2015 por una razón distinta de un error matemático o administrativo?', 'Form 8862 may be required before claiming the credit again.', 'Puede requerirse el Formulario 8862 antes de volver a reclamar el crédito.', () => a.education_paid === 'yes'));
  q.push(yn('education_8862_resolved', 'education', 'If Form 8862 is required for the education credit, has that requirement been reviewed and completed?', 'Si se requiere el Formulario 8862 para el crédito educativo, ¿se revisó y completó ese requisito?', 'The return should not claim the credit until this is resolved.', 'La declaración no debe reclamar el crédito hasta resolverlo.', () => a.education_paid === 'yes' && a.education_prior_disallowed === 'yes'));
  q.push(yn('itemize_possible', 'checks', 'Do you think itemized deductions may be larger than the standard deduction?', '¿Cree que las deducciones detalladas pueden ser mayores que la deducción estándar?', 'Mortgage interest, state and local taxes, large medical expenses, and charity can require Schedule A.', 'Los intereses hipotecarios, impuestos estatales y locales, gastos médicos grandes y caridad pueden requerir Schedule A.'));
  q.push(yn('qualified_tips_possible', 'checks', 'Did you receive tips during 2025 that may qualify for the federal qualified-tips deduction?', '¿Recibió propinas durante 2025 que podrían calificar para la deducción federal por propinas calificadas?', 'Beginning in 2025, some qualified tips may be deductible on Schedule 1-A. The deduction has additional requirements and limits.', 'A partir de 2025, algunas propinas calificadas pueden ser deducibles en el Anexo 1-A. La deducción tiene requisitos y límites adicionales.'));
  q.push(yn('qualified_overtime_possible', 'checks', 'Did you receive overtime compensation during 2025 that may qualify for the federal overtime deduction?', '¿Recibió compensación por horas extras durante 2025 que podría calificar para la deducción federal por horas extras?', 'Beginning in 2025, the qualified overtime premium may be deductible on Schedule 1-A. Not every overtime payment qualifies.', 'A partir de 2025, la parte calificada de horas extras puede ser deducible en el Anexo 1-A. No todo pago de horas extras califica.'));
  q.push(yn('qualified_vehicle_loan_interest_possible', 'checks', 'Did you pay interest on a loan for a qualifying personal vehicle purchased in 2025?', '¿Pagó intereses de un préstamo para un vehículo personal que califica y fue comprado en 2025?', 'A new 2025 deduction may apply to certain qualifying passenger-vehicle loan interest.', 'Una nueva deducción de 2025 puede aplicar a ciertos intereses de préstamos para vehículos de pasajeros que califican.'));
  q.push(yn('marketplace_1095a', 'checks', 'Did anyone on the return receive health coverage through the Marketplace and Form 1095-A?', '¿Alguien en la declaración recibió cobertura del Mercado y Formulario 1095-A?', 'Marketplace coverage generally requires Form 8962, which is not yet calculated in this first guided service.', 'La cobertura del Mercado generalmente requiere el Formulario 8962, que todavía no se calcula en este primer servicio guiado.'));
  q.push(yn('digital_assets', 'checks', 'Did you receive, sell, exchange, or otherwise dispose of a digital asset during 2025?', '¿Recibió, vendió, intercambió o dispuso de un activo digital durante 2025?', 'Digital-asset activity can require additional reporting.', 'La actividad con activos digitales puede requerir informes adicionales.'));
  q.push(yn('other_income', 'checks', 'Did you have income other than the W-2 wages and interest entered here?', '¿Tuvo ingresos aparte de los salarios W-2 e intereses ingresados aquí?', 'Other income can require additional schedules and calculations.', 'Otros ingresos pueden requerir formularios y cálculos adicionales.'));
  q.push(yn('documents_verified', 'review', 'Have you compared every amount entered here to the source document?', '¿Comparó cada cantidad ingresada aquí con el documento original?', 'Customer verification helps prevent transcription errors.', 'La verificación del cliente ayuda a evitar errores de transcripción.'));
  q.push(yn('answers_truthful', 'review', 'To the best of your knowledge, are the answers complete and accurate?', 'Según su leal saber y entender, ¿las respuestas están completas y son correctas?', 'This confirms your review of the information; it does not sign or file a return.', 'Esto confirma su revisión de la información; no firma ni presenta una declaración.'));
  q.push({ id: 'review_choice', section: 'review', type: 'choice', required: true, text: { en: 'What would you like to do after reviewing the draft?', es: '¿Qué desea hacer después de revisar el borrador?' }, hint: { en: 'Your free work remains saved whichever option you choose.', es: 'Su trabajo gratis permanece guardado sin importar la opción que elija.' }, options: [option('continue_free', 'Continue with free self-service', 'Continuar con autoservicio gratis'), option('paid_review', 'Ask for an optional Return Confidence Check', 'Solicitar una revisión opcional de confianza'), option('human_help', 'Talk with a person before deciding', 'Hablar con una persona antes de decidir'), option('not_sure', "I'm not sure yet", 'No estoy seguro todavía')] });
  return q.filter((item) => {
    try { return !item.when || item.when(a, record); } catch { return false; }
  });
}

function publicQuestion(question, language = 'English') {
  if (!question) return null;
  return {
    id: question.id,
    section: question.section,
    section_label: t(SECTIONS[question.section] || { en: 'Your return', es: 'Su declaración' }, language),
    type: question.type,
    required: question.required !== false,
    text: t(question.text, language),
    hint: t(question.hint, language),
    why: t(question.why, language),
    options: (question.options || []).map((item) => ({ id: item.id, label: spanish(language) ? item.label_es : item.label, is_uncertainty_option: item.id === 'not_sure' })),
    min: question.min,
    max: question.max,
    max_length: question.max_length || null,
    allows_uncertainty: question.allow_uncertainty !== false,
    uncertainty_message: spanish(language) ? 'Está bien no saberlo todavía. No adivine; guárdelo para seguimiento.' : 'It is okay not to know yet. Do not guess; save it for follow-up.'
  };
}

function nextQuestion(record = {}) { return buildQuestionList(record).find((question) => !answered(record.answers || {}, question.id)) || null; }

function normalizeAnswer(question, raw) {
  const value = answerValue(raw);
  if (value === 'not_sure') return 'not_sure';
  if (question.type === 'money') return money(value);
  if (question.type === 'number') return integer(Number(value), question.min, question.max);
  if (question.type === 'text') { const cleaned = clean(value, question.max_length || 500); return !cleaned && question.required === false ? 'none' : cleaned; }
  if (question.type === 'choice') return clean(value, 80);
  return value;
}

function validateAnswer(question, raw) {
  if (!question) return { ok: false, error: 'Question not found.' };
  const value = normalizeAnswer(question, raw);
  if (value === 'not_sure') return { ok: true, value, uncertainty_reason: uncertaintyReason(raw) || 'unsure_general' };
  if (question.type === 'money' && value === null) return { ok: false, error: 'Enter a nonnegative whole-dollar amount or choose “I’m not sure yet.”' };
  if (question.type === 'number' && value === null) return { ok: false, error: `Enter a whole number from ${question.min} through ${question.max}, or choose “I’m not sure yet.”` };
  if (question.type === 'text' && !value && question.required !== false) return { ok: false, error: 'Enter an answer or choose “I’m not sure yet.”' };
  if (question.type === 'text' && question.id === 'state' && value && !/^[A-Za-z]{2}$/.test(value)) return { ok: false, error: 'Enter a two-letter state abbreviation.' };
  if (question.type === 'text' && question.id === 'zip' && value && !/^\d{5}(?:-\d{4})?$/.test(value)) return { ok: false, error: 'Enter a five-digit ZIP code or ZIP+4.' };
  if (question.type === 'choice' && !(question.options || []).some((item) => item.id === value)) return { ok: false, error: 'Choose one of the available answers.' };
  return { ok: true, value, uncertainty_reason: '' };
}

function createRecord({ journey, userId = '', caseId = '', sampleMode = true } = {}) {
  const token = crypto.randomBytes(32).toString('hex');
  const now = new Date().toISOString();
  const assessment = buildInitialAssessment((journey && journey.answers) || {});
  return {
    accessToken: token,
    record: {
      id: `grp_${crypto.randomUUID()}`,
      version: VERSION,
      journey_id: journey ? journey.id : '',
      case_id: caseId || (journey && journey.case_id) || '',
      user_id: userId || (journey && journey.user_id) || '',
      language: journey ? journey.language : 'English',
      assistance_mode: journey ? journey.assistance_mode : 'guided',
      ai_preference: journey ? journey.ai_preference : 'off',
      sample_mode: Boolean(sampleMode),
      status: 'in_progress',
      initial_guided_answers: journey ? { ...(journey.answers || {}) } : {},
      lane_assessment: assessment,
      answers: {},
      uncertainty_reasons: {},
      history: [],
      verification: { sections: {}, final_confirmed: false, confirmed_at: '' },
      access_token_hash: '',
      created_at: now,
      updated_at: now,
      completed_at: '',
      review_requested_at: '',
      review_request_id: ''
    }
  };
}

function applyAnswer(record = {}, questionId = '', raw) {
  const current = nextQuestion(record);
  if (!current) return { ok: false, error: 'The guided return questions are already complete.' };
  if (current.id !== questionId) return { ok: false, error: 'Please answer the question currently shown before moving ahead.' };
  const validated = validateAnswer(current, raw);
  if (!validated.ok) return validated;
  const answers = { ...(record.answers || {}), [questionId]: validated.value };
  const reasons = { ...(record.uncertainty_reasons || {}) };
  if (validated.value === 'not_sure') reasons[questionId] = validated.uncertainty_reason;
  else delete reasons[questionId];
  const history = [...(record.history || []), questionId];
  const updated = { ...record, answers, uncertainty_reasons: reasons, history, updated_at: new Date().toISOString() };
  const upcoming = nextQuestion(updated);
  updated.status = upcoming ? 'in_progress' : 'questions_complete_review_needed';
  if (!upcoming) updated.completed_at = new Date().toISOString();
  return { ok: true, record: updated, uncertainty_confirmation: validated.value === 'not_sure' ? { question_id: questionId, message: spanish(record.language) ? 'Guardamos esta respuesta para seguimiento y no la tratamos como “No”.' : 'We saved this answer for follow-up and did not treat it as “No”.', reason: validated.uncertainty_reason } : null };
}

function goBack(record = {}) {
  const history = [...(record.history || [])];
  const last = history.pop();
  if (!last) return { ok: true, record };
  const answers = { ...(record.answers || {}) };
  const reasons = { ...(record.uncertainty_reasons || {}) };
  delete answers[last]; delete reasons[last];
  return { ok: true, record: { ...record, answers, uncertainty_reasons: reasons, history, status: 'in_progress', completed_at: '', updated_at: new Date().toISOString() } };
}

function sumAnswers(answers, prefix, suffix, count) {
  let total = 0;
  for (let i = 1; i <= count; i += 1) {
    const value = money(answers[`${prefix}_${i}_${suffix}`]);
    if (value !== null) total += value;
  }
  return total;
}

function lookupTax(taxableIncome, filingStatus) {
  const amount = Math.round(Number(taxableIncome || 0));
  const status = FILING_STATUSES[filingStatus];
  if (!status || amount < 0 || amount >= 100000) return null;
  let low = 0; let high = TAX_TABLE.rows.length - 1;
  while (low <= high) {
    const mid = Math.floor((low + high) / 2); const row = TAX_TABLE.rows[mid];
    if (amount < row.atLeast) high = mid - 1;
    else if (amount >= row.lessThan) low = mid + 1;
    else return { tax: row[status.table], interval: { at_least: row.atLeast, less_than: row.lessThan, source_page: row.sourcePdfPage } };
  }
  return null;
}

function ageAtEndOfYear(value) {
  return integer(value, 0, 120);
}

function qualifyingChildForHousehold(item = {}) {
  return Boolean(item.common_qualifying_child && item.tiebreaker_clear);
}

function filingStatusAssessment(answers = {}, dependents = []) {
  const selected = answers.filing_status || '';
  const marital = answers.marital_status_dec31 || '';
  const qualifyingChildCount = dependents.filter(qualifyingChildForHousehold).length;
  const paysHome = answers.paid_more_than_half_home_cost === 'yes';
  const possible = new Set();
  const reasons = [];
  const warnings = [];
  let factsComplete = ![marital, selected, answers.paid_more_than_half_home_cost].some((value) => uncertain(value) || !value);

  const addUnmarriedChoices = () => {
    possible.add('single');
    if (paysHome && qualifyingChildCount > 0) possible.add('head_of_household');
  };

  if (marital === 'never_married' || marital === 'divorced_or_legally_separated') {
    addUnmarriedChoices();
  } else if (marital === 'married') {
    if (answers.filing_jointly_with_spouse === 'yes') {
      possible.add('married_filing_jointly');
    } else if (answers.filing_jointly_with_spouse === 'no') {
      possible.add('married_filing_separately');
      if (answers.lived_apart_last_six_months === 'yes' && paysHome && qualifyingChildCount > 0) possible.add('head_of_household');
      if (answers.lived_apart_last_six_months === 'not_sure') factsComplete = false;
    } else {
      factsComplete = false;
    }
  } else if (marital === 'widowed') {
    if (answers.remarried_by_year_end === 'yes') {
      warnings.push('Remarriage requires the filing-status facts for the current spouse.');
      factsComplete = false;
    } else if (answers.spouse_died_year === '2025') {
      if (answers.filing_jointly_with_spouse === 'yes') possible.add('married_filing_jointly');
      else addUnmarriedChoices();
    } else if (['2024', '2023'].includes(answers.spouse_died_year)) {
      addUnmarriedChoices();
      if (paysHome && answers.qss_child_lived_all_year === 'yes' && qualifyingChildCount > 0) possible.add('qualifying_surviving_spouse');
    } else if (answers.spouse_died_year === 'before_2023') {
      addUnmarriedChoices();
    } else {
      factsComplete = false;
    }
  } else {
    factsComplete = false;
  }

  if (selected && !uncertain(selected) && possible.size && !possible.has(selected)) {
    reasons.push('The selected filing status does not match the common household facts entered so far.');
  }
  if (selected === 'head_of_household' && qualifyingChildCount === 0) {
    reasons.push('Head of household needs a qualifying person. This guided path has not confirmed one.');
  }
  if (selected === 'head_of_household' && !paysHome) {
    reasons.push('Head of household generally requires paying more than half the cost of keeping up the home.');
  }
  if (selected === 'qualifying_surviving_spouse' && !(paysHome && answers.qss_child_lived_all_year === 'yes' && ['2024','2023'].includes(answers.spouse_died_year))) {
    reasons.push('The common qualifying surviving spouse requirements have not all been confirmed.');
  }

  const possibleStatuses = [...possible];
  return {
    selected_status: selected,
    selected_status_label: FILING_STATUSES[selected]?.label || '',
    possible_statuses: possibleStatuses,
    recommended_status: possibleStatuses.length === 1 ? possibleStatuses[0] : (possible.has(selected) ? selected : ''),
    common_facts_complete: factsComplete,
    common_path_supported: factsComplete && reasons.length === 0 && possible.has(selected),
    qualifying_person_count: qualifyingChildCount,
    reasons,
    warnings
  };
}

function standardDeduction(answers = {}, earnedIncome = 0) {
  const status = FILING_STATUSES[answers.filing_status];
  if (!status) return { amount: null, supported: false, warning: 'Filing status must be confirmed.' };
  const taxpayerAge = ageAtEndOfYear(answers.taxpayer_age);
  const spouseAge = ageAtEndOfYear(answers.spouse_age);
  if (taxpayerAge === null || uncertain(answers.taxpayer_blind) || uncertain(answers.taxpayer_claimed_as_dependent)) {
    return { amount: null, supported: false, warning: 'Age, blindness, and dependent status must be confirmed for the standard deduction.' };
  }
  const taxpayerExtra = (taxpayerAge >= 65 ? 1 : 0) + (answers.taxpayer_blind === 'yes' ? 1 : 0);
  let spouseExtra = 0;
  if (answers.filing_status === 'married_filing_jointly') {
    if (spouseAge === null || uncertain(answers.spouse_blind)) return { amount: null, supported: false, warning: 'Spouse age and blindness must be confirmed for the joint standard deduction.' };
    spouseExtra = (spouseAge >= 65 ? 1 : 0) + (answers.spouse_blind === 'yes' ? 1 : 0);
  }
  const additionalBoxes = taxpayerExtra + spouseExtra;
  const additional = additionalBoxes * status.extra;
  if (answers.taxpayer_claimed_as_dependent === 'yes') {
    const earned = Math.max(0, Math.round(Number(earnedIncome || 0)));
    const dependentBase = Math.min(status.deduction, Math.max(1350, earned + 450));
    return {
      amount: dependentBase + additional,
      base: dependentBase,
      normal_base_cap: status.deduction,
      dependent_worksheet_used: true,
      earned_income_used: earned,
      additional_boxes: additionalBoxes,
      additional_per_box: status.extra,
      supported: true
    };
  }
  if (answers.taxpayer_claimed_as_dependent !== 'no') return { amount: null, supported: false, warning: 'Dependent status must be confirmed.' };
  return { amount: status.deduction + additional, base: status.deduction, dependent_worksheet_used: false, additional_boxes: additionalBoxes, additional_per_box: status.extra, supported: true };
}

function classifyDependent(answers, index) {
  const get = (key) => answers[`dep_${index}_${key}`];
  const age = integer(get('age'), 0, 120);
  const months = integer(get('months'), 0, 12);
  const relationship = get('relationship');
  const childRelation = ['child','sibling'].includes(relationship);
  const permanentlyDisabled = get('disabled') === 'yes';
  const ageTest = age !== null && (age < 19 || (age < 24 && get('student') === 'yes') || permanentlyDisabled);
  const youngerTest = permanentlyDisabled || get('younger_than_taxpayer') === 'yes';
  const jointReturnTest = get('joint_return') === 'no';
  const commonChild = childRelation && ageTest && youngerTest && jointReturnTest && months !== null && months >= 7 && get('own_support') === 'no' && get('citizen_resident') === 'yes';
  const validSsn = get('valid_ssn') === 'yes';
  const validTin = get('valid_tin') === 'yes' || validSsn;
  const tiebreakerClear = get('other_person_could_claim') === 'no' || (get('other_person_could_claim') === 'yes' && get('tiebreaker_resolved') === 'yes');
  const ctc = commonChild && tiebreakerClear && age < 17 && validSsn;
  const odc = commonChild && tiebreakerClear && !ctc && age !== null && age >= 17 && validTin;
  const possibleEicChild = commonChild && tiebreakerClear && validSsn;
  const possibleCarePerson = commonChild && tiebreakerClear && (age < 13 || permanentlyDisabled);
  const requiredKeys = ['first_name','last_name','relationship','relationship_detail','age','months','student','disabled','own_support','citizen_resident','younger_than_taxpayer','joint_return','valid_ssn','valid_tin','other_person_could_claim'];
  if (get('other_person_could_claim') === 'yes') requiredKeys.push('tiebreaker_resolved');
  const uncertainty = requiredKeys.some((key) => uncertain(get(key)) || get(key) == null);
  return {
    index,
    name: [clean(get('first_name'), 35), clean(get('last_name'), 40)].filter(Boolean).join(' ') || `Dependent ${index}`,
    first_name: clean(get('first_name'), 35),
    last_name: clean(get('last_name'), 40),
    relationship: clean(get('relationship_detail'), 40) || clean(relationship, 40),
    months_with_taxpayer: months,
    schedule_eic_us_months: integer(get('schedule_eic_us_months'), 7, 12),
    schedule_eic_source_verified: get('schedule_eic_verified') === 'yes',
    age,
    classification: uncertainty ? 'needs_confirmation' : (ctc ? 'possible_ctc' : (odc ? 'possible_odc' : 'not_classified')),
    common_qualifying_child: Boolean(commonChild),
    tiebreaker_clear: Boolean(tiebreakerClear),
    possible_ctc: Boolean(ctc),
    possible_odc: Boolean(odc),
    possible_eic_child: Boolean(possibleEicChild),
    possible_care_qualifying_person: Boolean(possibleCarePerson),
    needs_professional_review: uncertainty || (!ctc && !odc),
    reasons: [
      !childRelation ? 'Relationship may require the qualifying-relative rules.' : '',
      age !== null && age >= 17 ? 'The person is not under age 17 for the child tax credit.' : '',
      months !== null && months < 7 ? 'The residency test may not be met without an exception.' : '',
      !youngerTest ? 'The qualifying-child age comparison has not been met.' : '',
      !jointReturnTest ? 'The joint-return test needs review.' : '',
      !tiebreakerClear ? 'Another person may also be able to claim this child, and the tiebreaker result is not confirmed.' : '',
      get('valid_ssn') !== 'yes' ? 'A valid SSN by the due date has not been confirmed for the child tax credit or child-based EIC.' : '',
      get('valid_tin') !== 'yes' && !validSsn ? 'An allowed taxpayer identification number has not been confirmed for the other-dependent credit.' : ''
    ].filter(Boolean)
  };
}

function creditPhaseFactor(agi, filingStatus) {
  const cap = filingStatus === 'married_filing_jointly' ? 400000 : 200000;
  if (agi <= cap) return 0;
  return Math.ceil((agi - cap) / 1000) * 50;
}

function childcareRate(agi) {
  if (agi <= 15000) return 0.35;
  if (agi > 43000) return 0.20;
  return Math.max(0.20, 0.35 - Math.ceil((agi - 15000) / 2000) * 0.01);
}

function educationPhaseFactor(agi, filingStatus) {
  if (filingStatus === 'married_filing_separately') return 0;
  const top = filingStatus === 'married_filing_jointly' ? 180000 : 90000;
  const span = filingStatus === 'married_filing_jointly' ? 20000 : 10000;
  const difference = top - agi;
  if (difference <= 0) return 0;
  return Math.min(1, difference / span);
}

function calculate(record = {}) {
  const a = record.answers || {};
  const unresolved = Object.entries(a).filter(([, value]) => uncertain(value)).map(([id]) => id);
  const blockers = [...((record.lane_assessment && record.lane_assessment.blockers) || [])];
  if (a.tax_year_confirm !== 'yes') blockers.push('The original 2025 return confirmation is not complete.');
  if (!FILING_STATUSES[a.filing_status]) blockers.push('Filing status is not confirmed.');
  if (a.itemize_possible === 'yes') blockers.push('The standard deduction must be compared with Schedule A itemized deductions.');
  if (a.qualified_tips_possible !== 'no') blockers.push('Qualified-tip deductions on Schedule 1-A must be reviewed before this return can be completed.');
  if (a.qualified_overtime_possible !== 'no') blockers.push('Qualified-overtime deductions on Schedule 1-A must be reviewed before this return can be completed.');
  if (a.qualified_vehicle_loan_interest_possible !== 'no') blockers.push('Qualifying vehicle-loan interest on Schedule 1-A must be reviewed before this return can be completed.');
  const taxpayerAge = ageAtEndOfYear(a.taxpayer_age);
  const spouseAge = ageAtEndOfYear(a.spouse_age);
  if ((taxpayerAge !== null && taxpayerAge >= 65) || (a.filing_status === 'married_filing_jointly' && spouseAge !== null && spouseAge >= 65)) blockers.push('The enhanced senior deduction on Schedule 1-A must be calculated before this return can be completed.');
  if (a.marketplace_1095a === 'yes') blockers.push('Form 8962 is not yet calculated through this guided service.');
  if (a.digital_assets === 'yes') blockers.push('Digital-asset reporting requires a different preparation path.');
  if (a.other_income === 'yes') blockers.push('Additional income schedules require a different preparation path.');
  if (a.main_home_us !== 'yes') blockers.push('Main-home information must be confirmed before refundable child-related credits can be completed.');
  if (unresolved.length) blockers.push('One or more answers still need confirmation.');

  const w2Count = countAnswer(a, 'w2_count', 10);
  const interestCount = countAnswer(a, 'interest_count', 20);
  const wages = sumAnswers(a, 'w2', 'wages', w2Count);
  const w2Withholding = sumAnswers(a, 'w2', 'withholding', w2Count);
  const socialSecurityAndMedicareWithheld = sumAnswers(a, 'w2', 'ss_tax', w2Count) + sumAnswers(a, 'w2', 'medicare_tax', w2Count);
  const taxableInterest = sumAnswers(a, 'interest', 'taxable', interestCount);
  const taxExemptInterest = sumAnswers(a, 'interest', 'tax_exempt', interestCount);
  const interestWithholding = sumAnswers(a, 'interest', 'withholding', interestCount);
  const w2SourcesVerified = Array.from({ length: w2Count }, (_, offset) => a[`w2_${offset + 1}_verified`] === 'yes');
  const interestSourcesVerified = Array.from({ length: interestCount }, (_, offset) => a[`interest_${offset + 1}_verified`] === 'yes');
  const sourceVerification = {
    w2_verified_count: w2SourcesVerified.filter(Boolean).length,
    w2_total_count: w2Count,
    interest_verified_count: interestSourcesVerified.filter(Boolean).length,
    interest_total_count: interestCount,
    all_entered_sources_verified: w2SourcesVerified.every(Boolean) && interestSourcesVerified.every(Boolean)
  };
  if (!sourceVerification.all_entered_sources_verified) blockers.push('Each entered W-2 and interest statement must be compared with the original document.');
  if (taxableInterest > 1500) blockers.push('Schedule B is required for this amount of taxable interest and is not yet generated by this guided service.');

  const totalIncome = wages + taxableInterest;
  const agi = totalIncome;
  const dependentCount = countAnswer(a, 'dependent_count', 4);
  const dependents = [];
  for (let i = 1; i <= dependentCount; i += 1) dependents.push(classifyDependent(a, i));
  const filingAssessment = filingStatusAssessment(a, dependents);
  for (const reason of filingAssessment.reasons) blockers.push(reason);
  if (!filingAssessment.common_facts_complete) blockers.push('The household facts needed to check filing status are not complete.');

  const deduction = standardDeduction(a, wages);
  if (!deduction.supported && deduction.warning) blockers.push(deduction.warning);
  const taxableIncome = deduction.supported ? Math.max(0, agi - deduction.amount) : null;
  const taxLookup = taxableIncome !== null ? lookupTax(taxableIncome, a.filing_status) : null;
  if (taxableIncome !== null && taxableIncome >= 100000) blockers.push('Taxable income of $100,000 or more requires the separate tax-computation worksheet.');
  if (taxableIncome !== null && !taxLookup) blockers.push('The tax-table result is not available for this filing status and income.');
  const taxBeforeCredits = taxLookup ? taxLookup.tax : null;

  const ctcCount = dependents.filter((d) => d.possible_ctc).length;
  const odcCount = dependents.filter((d) => d.possible_odc && !d.possible_ctc).length;
  if (ctcCount > 0 && a.ctc_filer_id_requirements !== 'yes') blockers.push('The filer identification-number requirements for the child tax credit must be confirmed.');
  if (dependents.some((d) => d.needs_professional_review)) blockers.push('At least one dependent or child-credit classification still needs review.');
  const initialChildCredits = ctcCount * 2200 + odcCount * 500;
  const phaseReduction = creditPhaseFactor(agi, a.filing_status);
  const childCreditsAfterPhaseout = Math.max(0, initialChildCredits - phaseReduction);
  let nonrefChildCredit = taxBeforeCredits === null ? null : Math.min(childCreditsAfterPhaseout, taxBeforeCredits);
  const unusedChildCredit = nonrefChildCredit === null ? 0 : Math.max(0, childCreditsAfterPhaseout - nonrefChildCredit);
  let actc = 0;
  let actcStatus = 'not_applicable';
  if (ctcCount > 0) {
    if (ctcCount >= 3) actcStatus = 'three_or_more_children_comparison_pending_schedule_8812';
    else {
      actc = Math.min(unusedChildCredit, ctcCount * 1700, Math.max(0, Math.round((wages - 2500) * 0.15)));
      actcStatus = 'common_one_or_two_child_method_calculated';
    }
  }

  let remainingTax = taxBeforeCredits === null ? null : Math.max(0, taxBeforeCredits - (nonrefChildCredit || 0));
  let childcare = { claimed: false, provisional_credit: 0, rate: 0, qualified_expense_limit: 0, warnings: [] };
  if (a.childcare_paid === 'yes') {
    const expenses = money(a.childcare_expenses);
    const personCount = integer(a.childcare_person_count, 1, 4);
    const spouseIncomeForCare = a.filing_status === 'married_filing_jointly' ? money(a.childcare_spouse_earned_income) : wages;
    const supportedCarePersonCount = dependents.filter((item) => item.possible_care_qualifying_person).length;
    if (expenses === null || personCount === null || spouseIncomeForCare === null) {
      blockers.push('Childcare expense or earned-income information is incomplete.');
    } else if (personCount > supportedCarePersonCount) {
      blockers.push('The qualifying person for the childcare credit must be confirmed before the credit can be calculated.');
    } else if (a.childcare_provider_info !== 'yes') {
      blockers.push('Care-provider information must be confirmed before Form 2441 can be completed.');
    } else if (a.filing_status === 'married_filing_separately') {
      blockers.push('Married-filing-separately childcare-credit exceptions require professional review.');
    } else {
      const expenseCap = personCount >= 2 ? 6000 : 3000;
      const eligibleExpenses = Math.min(expenses, expenseCap, wages, spouseIncomeForCare);
      const rate = childcareRate(agi);
      const provisional = Math.round(eligibleExpenses * rate);
      const allowed = remainingTax === null ? 0 : Math.min(provisional, remainingTax);
      childcare = { claimed: true, expenses, qualifying_people: personCount, qualified_expense_limit: eligibleExpenses, rate, provisional_credit_before_tax_limit: provisional, provisional_credit: allowed, warnings: ['Dependent-care benefits, prior-year expenses, student/disability deemed income, and provider-employment-tax issues require separate review when applicable.'] };
      if (remainingTax !== null) remainingTax = Math.max(0, remainingTax - allowed);
    }
  }

  let education = { claimed: false, students: [], selected_credit: 'none', refundable_aotc: 0, nonrefundable_education_credit: 0, lifetime_learning_credit: 0, warnings: [] };
  if (a.education_paid === 'yes') {
    const studentCount = countAnswer(a, 'education_student_count', 2);
    if (a.education_tin_requirements !== 'yes') blockers.push('The taxpayer-identification-number requirements for education credits must be confirmed.');
    const priorAotcRequirementResolved = a.education_prior_disallowed === 'no' || (a.education_prior_disallowed === 'yes' && a.education_8862_resolved === 'yes');
    if (!priorAotcRequirementResolved) blockers.push('A prior American Opportunity Credit disallowance must be resolved before that credit can be claimed again.');
    const students = [];
    let grossAotc = 0;
    let grossLlcExpenses = 0;
    for (let i = 1; i <= studentCount; i += 1) {
      const paidExpenses = money(a[`edu_${i}_expenses`]);
      const taxFreeAssistance = money(a[`edu_${i}_tax_free_assistance`]);
      const adjustedExpenses = paidExpenses === null || taxFreeAssistance === null ? null : Math.max(0, paidExpenses - taxFreeAssistance);
      const claimedByOther = a[`edu_${i}_claimed_by_other`] === 'yes';
      const aotcEligible = adjustedExpenses !== null && !claimedByOther && a.education_tin_requirements === 'yes' && priorAotcRequirementResolved && a[`edu_${i}_1098t`] === 'yes' && a[`edu_${i}_half_time`] === 'yes' && a[`edu_${i}_first_four_complete`] === 'no' && a[`edu_${i}_four_prior_aotc`] === 'no' && a[`edu_${i}_felony`] === 'no';
      const aotcBase = aotcEligible ? Math.min(2500, Math.min(adjustedExpenses, 2000) + Math.max(0, Math.min(adjustedExpenses, 4000) - 2000) * 0.25) : 0;
      const llcEntered = money(a[`edu_${i}_llc_expenses`]);
      const llcAdjusted = llcEntered === null ? null : Math.max(0, llcEntered - (taxFreeAssistance || 0));
      const llcEligible = !claimedByOther && a.education_tin_requirements === 'yes' && a[`edu_${i}_llc_eligible`] === 'yes' && llcAdjusted !== null;
      const selectedForStudent = aotcEligible ? 'aotc' : (llcEligible ? 'llc' : 'none');
      if (selectedForStudent === 'aotc') grossAotc += aotcBase;
      else if (selectedForStudent === 'llc') grossLlcExpenses += llcAdjusted;
      students.push({
        index: i,
        name: clean(a[`edu_${i}_name`], 70) || `Student ${i}`,
        paid_expenses: paidExpenses,
        tax_free_assistance: taxFreeAssistance,
        adjusted_qualified_expenses: adjustedExpenses,
        common_aotc_eligibility_met: aotcEligible,
        preliminary_aotc_before_phaseout: Math.round(aotcBase),
        common_llc_eligibility_met: llcEligible,
        adjusted_llc_expenses: llcAdjusted,
        selected_credit: selectedForStudent
      });
      if (selectedForStudent === 'none') blockers.push(`Education-credit facts for student ${i} need review or do not meet the common AOTC or Lifetime Learning Credit questions supported here.`);
    }
    const factor = educationPhaseFactor(agi, a.filing_status);
    if (a.filing_status === 'married_filing_separately') blockers.push('Education credits are not available in this calculation for married filing separately.');
    const aotcAfterPhaseout = Math.round(grossAotc * factor);
    const refundableEligibilityConfirmed = a.education_claimant_under24 === 'no';
    if (grossAotc > 0 && !refundableEligibilityConfirmed) blockers.push('The special refundable-education-credit rules for taxpayers under age 24 require review.');
    const refundableAotc = refundableEligibilityConfirmed ? Math.round(aotcAfterPhaseout * 0.40) : 0;
    const nonrefAotcBeforeLimit = refundableEligibilityConfirmed ? aotcAfterPhaseout - refundableAotc : aotcAfterPhaseout;
    const llcBeforePhaseout = Math.round(Math.min(10000, grossLlcExpenses) * 0.20);
    const llcAfterPhaseout = Math.round(llcBeforePhaseout * factor);
    const combinedNonrefBeforeLimit = nonrefAotcBeforeLimit + llcAfterPhaseout;
    const nonrefAllowed = remainingTax === null ? 0 : Math.min(combinedNonrefBeforeLimit, remainingTax);
    const nonrefAotcAllowed = combinedNonrefBeforeLimit > 0 ? Math.round(nonrefAllowed * (nonrefAotcBeforeLimit / combinedNonrefBeforeLimit)) : 0;
    const llcAllowed = Math.max(0, nonrefAllowed - nonrefAotcAllowed);
    education = {
      claimed: grossAotc > 0 || grossLlcExpenses > 0,
      students,
      selected_credit: grossAotc > 0 && grossLlcExpenses > 0 ? 'aotc_and_llc_for_different_students' : (grossAotc > 0 ? 'aotc' : (grossLlcExpenses > 0 ? 'llc' : 'none')),
      phaseout_factor: Number(factor.toFixed(3)),
      total_aotc_before_phaseout: Math.round(grossAotc),
      total_aotc_after_phaseout: aotcAfterPhaseout,
      refundable_aotc: refundableAotc,
      nonrefundable_aotc_before_tax_limit: nonrefAotcBeforeLimit,
      nonrefundable_aotc_allowed: nonrefAotcAllowed,
      lifetime_learning_expenses_used: Math.min(10000, grossLlcExpenses),
      lifetime_learning_credit_before_phaseout: llcBeforePhaseout,
      lifetime_learning_credit_after_phaseout: llcAfterPhaseout,
      lifetime_learning_credit: llcAllowed,
      nonrefundable_before_tax_limit: combinedNonrefBeforeLimit,
      nonrefundable_education_credit: nonrefAllowed,
      warnings: ['Institution EIN, taxpayer identification numbers, tax-free assistance, support, refundable-credit age rules, and prior-year recapture require final verification. A student cannot receive both AOTC and LLC for the same year.']
    };
    if (remainingTax !== null) remainingTax = Math.max(0, remainingTax - nonrefAllowed);
  }

  const eicChildren = dependents.filter((item) => item.possible_eic_child);
  const eicChildCount = Math.min(3, eicChildren.length);
  const eicTiebreakerClear = dependents.filter((item) => item.common_qualifying_child && item.possible_eic_child).every((item) => item.tiebreaker_clear);
  const separatedSpouseRuleMet = a.filing_status !== 'married_filing_separately' || (
    eicChildCount > 0 && (
      a.lived_apart_last_six_months === 'yes' ||
      (a.written_legal_separation === 'yes' && a.same_household_end_year === 'no')
    )
  );
  const eicPriorResolved = a.eic_prior_disallowed === 'no' || (a.eic_prior_disallowed === 'yes' && a.eic_8862_resolved === 'yes');
  const eicInvestmentIncome = taxableInterest + taxExemptInterest + Math.max(0, money(a.eic_other_investment_income) || 0);
  const eic = eic2025.calculate({
    filing_status: a.filing_status,
    qualifying_children_with_valid_ssn: eicChildCount,
    earned_income: wages,
    agi,
    investment_income: eicInvestmentIncome,
    separated_spouse_rule_met: separatedSpouseRuleMet,
    taxpayer_valid_ssn: a.eic_taxpayer_valid_ssn === 'yes',
    spouse_valid_ssn: a.eic_spouse_valid_ssn === 'yes',
    citizen_or_resident_all_year: a.eic_citizen_resident_all_year === 'yes',
    form2555_filed: a.eic_form2555 === 'yes',
    can_be_claimed_as_dependent: a.taxpayer_claimed_as_dependent === 'yes',
    qualifying_child_of_another: a.eic_taxpayer_qualifying_child_of_another === 'yes',
    prior_disallowance_resolved: eicPriorResolved,
    child_tiebreaker_clear: eicTiebreakerClear,
    taxpayer_age: taxpayerAge,
    spouse_age: spouseAge,
    main_home_us_more_than_half_year: a.main_home_us === 'yes' || (a.filing_status === 'married_filing_jointly' && a.spouse_main_home_us === 'yes')
  });
  const eicMissingOrReviewReasons = new Set(['prior_disallowance_not_resolved','child_tiebreaker_not_clear']);
  const eicIncomeLimit = eic2025.incomeLimit(a.filing_status, eicChildCount) || 0;
  const eicPotentialByIncome = wages > 0 && eicIncomeLimit > 0 && wages < eicIncomeLimit && agi < eicIncomeLimit;
  if (eicPotentialByIncome && (eic.reasons || []).some((reason) => eicMissingOrReviewReasons.has(reason))) blockers.push('Earned Income Credit eligibility still needs a required follow-up or tiebreaker review.');
  const scheduleEicRequired = Boolean(eic.eligible && eic.qualifying_children_with_valid_ssn > 0);
  const scheduleEicChildren = eicChildren.slice(0, 3);
  const scheduleEicSourceVerified = scheduleEicRequired && scheduleEicChildren.length > 0 && scheduleEicChildren.every((child) => child.schedule_eic_source_verified && Number.isInteger(child.schedule_eic_us_months));
  const scheduleEicControlledLaneSupported = scheduleEicRequired && scheduleEicChildren.every((child) => a[`dep_${child.index}_other_person_could_claim`] === 'no' && a[`dep_${child.index}_joint_return`] === 'no');
  const scheduleEicControlledSampleAvailable = Boolean(record.sample_mode && scheduleEicRequired && scheduleEicSourceVerified && scheduleEicControlledLaneSupported);
  if (scheduleEicRequired) blockers.push('Schedule EIC is required. A controlled sample can be generated here, but real identifying numbers and professional verification are still separate.');
  if (scheduleEicRequired && !scheduleEicControlledLaneSupported) blockers.push('This Schedule EIC situation includes a multiple-person qualifying-child or joint-return issue that is outside the controlled sample lane.');

  const schedule8812QuestionsComplete = ['actc_nontaxable_combat_pay','actc_bona_fide_puerto_rico','actc_credit_limit_b_items','actc_additional_medicare_rrta'].every((key) => ['yes','no'].includes(a[key]));
  if ((ctcCount > 0 || odcCount > 0) && !schedule8812QuestionsComplete) blockers.push('The Schedule 8812 calculation needs answers about combat pay, Puerto Rico residency, special taxes, and other credit-limit items.');
  const schedule8812CoreInput = {
    taxYear: TAX_YEAR,
    sampleMode: true,
    returnName: [clean(a.taxpayer_first_name, 35), clean(a.taxpayer_last_name, 35), a.filing_status === 'married_filing_jointly' ? clean(a.spouse_first_name, 35) : '', a.filing_status === 'married_filing_jointly' ? clean(a.spouse_last_name, 35) : ''].filter(Boolean).join(' '),
    returnSsn: '000-00-0000',
    filingStatus: a.filing_status,
    modifiedAgi: agi,
    excludedPuertoRicoIncome: 0,
    form2555Income: 0,
    form4563Income: 0,
    qualifyingChildCount: ctcCount,
    otherDependentCount: odcCount,
    creditLimitAmount: taxBeforeCredits || 0,
    earnedIncome: wages,
    nontaxableCombatPay: 0,
    socialSecurityMedicareTaxes: socialSecurityAndMedicareWithheld,
    otherPartIIBTaxes: 0,
    eicAndSchedule3Line11: eic.amount || 0,
    sourceVerificationComplete: true,
    controlledGuidedCalculation: true,
    w2Only: a.other_income === 'no',
    form2555Filed: a.eic_form2555 === 'yes',
    bonaFidePuertoRicoResident: a.actc_bona_fide_puerto_rico === 'yes',
    hasCreditLimitWorksheetBItems: a.actc_credit_limit_b_items === 'yes',
    hasAdditionalMedicareOrRrta: a.actc_additional_medicare_rrta === 'yes',
    hasOtherSchedule3Credits: a.childcare_paid === 'yes' || a.education_paid === 'yes' || a.marketplace_1095a === 'yes'
  };
  if (a.actc_nontaxable_combat_pay === 'yes') schedule8812CoreInput.nontaxableCombatPay = 1;
  const schedule8812Calculation = schedule8812.calculate(schedule8812CoreInput);
  const schedule8812Required = ctcCount > 0 || odcCount > 0;
  const schedule8812CoreSupported = schedule8812Required && schedule8812QuestionsComplete && schedule8812Calculation.supported;
  if (schedule8812CoreSupported) {
    nonrefChildCredit = schedule8812Calculation.lines.line14;
    actc = schedule8812Calculation.lines.line27;
    actcStatus = ctcCount >= 3 ? 'three_or_more_children_comparison_calculated' : (ctcCount > 0 ? 'one_or_two_child_schedule_8812_method_calculated' : 'not_applicable');
  } else if (ctcCount >= 3) {
    actc = 0;
    actcStatus = 'three_or_more_children_method_requires_review';
    blockers.push('This Schedule 8812 situation requires a different calculation or professional review.');
  }
  const schedule8812SourceVerified = sourceVerification.all_entered_sources_verified && !dependents.some((item) => item.needs_professional_review) && (ctcCount === 0 || a.ctc_filer_id_requirements === 'yes') && a.documents_verified === 'yes' && a.answers_truthful === 'yes';
  const schedule8812ControlledSampleAvailable = Boolean(record.sample_mode && schedule8812CoreSupported && schedule8812SourceVerified);
  if (schedule8812Required) blockers.push('Schedule 8812 must be generated and verified before this return can be treated as complete.');

  const totalNonrefundableCredits = (nonrefChildCredit || 0) + (childcare.provisional_credit || 0) + (education.nonrefundable_education_credit || 0);
  const totalTax = taxBeforeCredits === null ? null : Math.max(0, taxBeforeCredits - totalNonrefundableCredits);
  const totalWithholding = w2Withholding + interestWithholding;
  const refundableCredits = actc + (education.refundable_aotc || 0) + (eic.amount || 0);
  const totalPayments = totalWithholding + refundableCredits;
  const refund = totalTax === null ? null : Math.max(0, totalPayments - totalTax);
  const amountOwed = totalTax === null ? null : Math.max(0, totalTax - totalPayments);

  const verificationComplete = sourceVerification.all_entered_sources_verified && a.documents_verified === 'yes' && a.answers_truthful === 'yes';
  if (!verificationComplete) blockers.push('Customer document and accuracy verification is not complete.');
  const uniqueBlockers = [...new Set(blockers)].map((message) => localizeCustomerMessage(message, record.language));
  childcare.warnings = (childcare.warnings || []).map((message) => localizeCustomerMessage(message, record.language));
  education.warnings = (education.warnings || []).map((message) => localizeCustomerMessage(message, record.language));
  return {
    version: VERSION,
    tax_year: TAX_YEAR,
    status: uniqueBlockers.length ? 'draft_with_items_to_resolve' : 'calculation_complete_pending_release_controls',
    calculation_complete: taxBeforeCredits !== null,
    eligible_for_official_simple_1040_sample: Boolean(record.sample_mode && uniqueBlockers.length === 0 && a.filing_status && ['single','married_filing_jointly'].includes(a.filing_status) && dependentCount === 0 && interestCount === 0 && taxpayerAge !== null && taxpayerAge < 65 && a.taxpayer_blind === 'no' && (!jointOrFalse(a.filing_status) || (spouseAge !== null && spouseAge < 65 && a.spouse_blind === 'no')) && a.itemize_possible === 'no' && a.digital_assets === 'no' && a.other_income === 'no' && !eic.eligible),
    filing_status: a.filing_status || '',
    filing_status_label: spanish(record.language) ? (FILING_STATUSES[a.filing_status]?.label_es || '') : (FILING_STATUSES[a.filing_status]?.label || ''),
    filing_status_assessment: filingAssessment,
    income: { wages, taxable_interest: taxableInterest, tax_exempt_interest: taxExemptInterest, total_income: totalIncome, adjusted_gross_income: agi },
    source_verification: sourceVerification,
    deduction,
    taxable_income: taxableIncome,
    tax_table: taxLookup,
    tax_before_credits: taxBeforeCredits,
    dependents,
    child_credit: { qualifying_child_count: ctcCount, other_dependent_count: odcCount, base_credit: initialChildCredits, phaseout_reduction: phaseReduction, credit_after_phaseout: childCreditsAfterPhaseout, nonrefundable_credit: nonrefChildCredit || 0, additional_child_tax_credit: actc, actc_status: actcStatus, social_security_and_medicare_withheld: socialSecurityAndMedicareWithheld },
    childcare_credit: childcare,
    education_credit: education,
    earned_income_credit: eic,
    schedule_eic: { required: scheduleEicRequired, qualifying_child_count: scheduleEicChildren.length, source_verification_complete: scheduleEicSourceVerified, controlled_lane_supported: scheduleEicControlledLaneSupported, controlled_sample_available: scheduleEicControlledSampleAvailable, real_identifiers_collected: false, professional_verification_complete: false, status: scheduleEicRequired ? (scheduleEicControlledSampleAvailable ? 'controlled_sample_available_real_output_blocked' : (scheduleEicControlledLaneSupported ? 'source_verification_needed' : 'professional_review_required')) : 'not_required' },
    schedule_8812: { required: schedule8812Required, calculation_supported: schedule8812CoreSupported, source_verification_complete: schedule8812SourceVerified, controlled_sample_available: schedule8812ControlledSampleAvailable, method: schedule8812Calculation.method, lines: schedule8812Calculation.lines, summary: schedule8812Calculation.summary, real_identifiers_collected: false, professional_verification_complete: false, status: schedule8812Required ? (schedule8812ControlledSampleAvailable ? 'controlled_sample_available_real_output_blocked' : (schedule8812CoreSupported ? 'source_verification_needed' : 'professional_review_required')) : 'not_required' },
    total_nonrefundable_credits: totalNonrefundableCredits,
    total_tax: totalTax,
    withholding: { w2: w2Withholding, interest: interestWithholding, total: totalWithholding },
    refundable_credits: { additional_child_tax_credit: actc, refundable_aotc: education.refundable_aotc || 0, earned_income_credit: eic.amount || 0, total: refundableCredits },
    total_payments: totalPayments,
    refund,
    amount_owed: amountOwed,
    eic_review_required: Boolean((eic.reasons || []).some((reason) => eicMissingOrReviewReasons.has(reason)) || (eic.eligible && eic.qualifying_children_with_valid_ssn > 0)),
    unresolved_questions: unresolved,
    blockers: uniqueBlockers,
    customer_verification_complete: verificationComplete,
    preparation_status: 'not_signed_not_filed_not_submitted',
    sources: [
      '2025 Form 1040 and 1040-SR Instructions',
      '2025 Publication 501',
      '2025 Publication 596 and the 2025 EIC table',
      '2025 Schedule 8812 and Instructions',
      '2025 Form 2441 and Instructions',
      '2025 Form 8863 and Instructions',
      '2025 federal income tax table packaged with the platform'
    ]
  };
}

function jointOrFalse(status) { return status === 'married_filing_jointly'; }

function progress(record = {}) {
  const questions = buildQuestionList(record);
  const answeredCount = questions.filter((q) => answered(record.answers || {}, q.id)).length;
  const uncertainCount = Object.values(record.answers || {}).filter((value) => uncertain(value)).length;
  const sectionOrder = Object.keys(SECTIONS);
  const sectionProgress = sectionOrder.map((section) => {
    const sectionQuestions = questions.filter((q) => q.section === section);
    const done = sectionQuestions.filter((q) => answered(record.answers || {}, q.id)).length;
    return { key: section, label: t(SECTIONS[section], record.language), answered: done, total: sectionQuestions.length, complete: sectionQuestions.length > 0 && done === sectionQuestions.length };
  }).filter((item) => item.total > 0);
  return { answered: answeredCount, total: questions.length, percent: questions.length ? Math.round(answeredCount / questions.length * 100) : 0, uncertain: uncertainCount, complete: !nextQuestion(record), sections: sectionProgress, note: spanish(record.language) ? 'El número de preguntas puede cambiar según sus respuestas.' : 'The number of questions may change as your answers open or skip sections.' };
}

function publicRecord(record = {}) {
  const calculation = calculate(record);
  return {
    id: record.id,
    version: record.version || VERSION,
    journey_id: record.journey_id || '',
    case_id: record.case_id || '',
    language: record.language || 'English',
    sample_mode: Boolean(record.sample_mode),
    status: record.status || 'in_progress',
    lane_assessment: record.lane_assessment || buildInitialAssessment(record.initial_guided_answers || {}),
    current_question: publicQuestion(nextQuestion(record), record.language),
    previous_question_id: (record.history || []).slice(-1)[0] || '',
    progress: progress(record),
    calculation,
    review_choice: record.answers?.review_choice || '',
    free_status: spanish(record.language) ? 'Costo actual: $0 para este autoservicio guiado.' : 'Current cost: $0 for this guided self-service work.',
    preparation_status: 'not_signed_not_filed_not_submitted',
    review_draft_available: !nextQuestion(record),
    official_sample_available: calculation.eligible_for_official_simple_1040_sample,
    schedule_eic_sample_available: calculation.schedule_eic?.controlled_sample_available === true,
    schedule_eic_required: calculation.schedule_eic?.required === true,
    schedule_8812_sample_available: calculation.schedule_8812?.controlled_sample_available === true,
    schedule_8812_required: calculation.schedule_8812?.required === true,
    paid_review_optional: record.answers?.review_choice === 'paid_review',
    human_help_requested: record.answers?.review_choice === 'human_help'
  };
}

function maskName(value) { const s = clean(value, 80); return s ? `${s.slice(0, 1)}${'*'.repeat(Math.max(2, Math.min(8, s.length - 1)))}` : ''; }
function currency(value, language = 'English') { return value == null ? (spanish(language) ? 'No calculado' : 'Not calculated') : `$${Number(value || 0).toLocaleString(spanish(language) ? 'es-US' : 'en-US', { maximumFractionDigits: 0 })}`; }

function createReviewDraftPdf(record = {}) {
  return new Promise((resolve, reject) => {
    try {
      const calc = calculate(record); const a = record.answers || {};
      const es = spanish(record.language);
      const L = (en, esText) => es ? esText : en;
      const title = L('2025 Federal Return Review Draft', 'Borrador de revisión de la declaración federal de 2025');
      const doc = new PDFDocument({ size: 'LETTER', margins: { top: 52, bottom: 52, left: 54, right: 54 }, info: { Title: `Justice Tax Solutions - ${title}`, Subject: L('Customer review draft; not filed or submitted', 'Borrador para revisión del cliente; no presentado ni enviado'), Producer: `Justice Tax Solutions v${VERSION}` } });
      const chunks = []; doc.on('data', (chunk) => chunks.push(chunk)); doc.on('end', () => resolve(Buffer.concat(chunks))); doc.on('error', reject);
      const pageWatermark = () => { const priorX = doc.x; const priorY = doc.y; doc.save(); doc.opacity(0.09).font('Helvetica').fontSize(34).rotate(-34, { origin: [306, 396] }).text(L('DRAFT - NOT FILED', 'BORRADOR - NO PRESENTADO'), 75, 350, { width: 470, align: 'center' }); doc.restore(); doc.x = priorX; doc.y = priorY; doc.opacity(1).font('Helvetica').fontSize(10).fillColor('#333333'); };
      doc.on('pageAdded', pageWatermark); pageWatermark();
      doc.font('Helvetica-Bold').fontSize(20).fillColor('#143A52').text(title);
      doc.font('Helvetica').fontSize(10).fillColor('#333333').text(L('Prepared for customer verification. This is not signed, filed, transmitted, accepted, or professionally approved.', 'Preparado para la verificación del cliente. No está firmado, presentado, transmitido, aceptado ni aprobado por un profesional.'));
      doc.moveDown();
      doc.font('Helvetica-Bold').fontSize(13).fillColor('#143A52').text(L('Return overview', 'Resumen de la declaración'));
      const rows = [
        [L('Taxpayer', 'Contribuyente'), record.sample_mode ? `${clean(a.taxpayer_first_name)} ${clean(a.taxpayer_last_name)}` : `${maskName(a.taxpayer_first_name)} ${maskName(a.taxpayer_last_name)}`],
        [L('Tax year', 'Año tributario'), '2025'], [L('Filing status', 'Estado civil tributario'), calc.filing_status_label || L('Needs confirmation', 'Necesita confirmación')], [L('Preparation status', 'Estado de preparación'), L('Draft - not filed or submitted', 'Borrador - no presentado ni enviado')], [L('Current software cost', 'Costo actual del programa'), '$0']
      ];
      for (const [label, value] of rows) { doc.font('Helvetica-Bold').fontSize(10).fillColor('#333333').text(`${label}: `, { continued: true }); doc.font('Helvetica').text(String(value || '')); }
      doc.moveDown();
      doc.font('Helvetica-Bold').fontSize(13).fillColor('#143A52').text(L('Income and calculation', 'Ingresos y cálculo'));
      const calculationRows = [
        [L('W-2 wages', 'Salarios W-2'), currency(calc.income.wages, record.language)], [L('Taxable interest', 'Intereses tributables'), currency(calc.income.taxable_interest, record.language)], [L('Adjusted gross income', 'Ingreso bruto ajustado'), currency(calc.income.adjusted_gross_income, record.language)], [L('Standard deduction', 'Deducción estándar'), currency(calc.deduction.amount, record.language)], [L('Taxable income', 'Ingreso tributable'), currency(calc.taxable_income, record.language)], [L('Tax before credits', 'Impuesto antes de créditos'), currency(calc.tax_before_credits, record.language)], [L('Child and other dependent credit', 'Crédito por hijos y otros dependientes'), currency(calc.child_credit.nonrefundable_credit, record.language)], [L('Child/dependent care credit', 'Crédito por cuidado de hijos o dependientes'), currency(calc.childcare_credit.provisional_credit, record.language)], [L('Nonrefundable education credit', 'Crédito educativo no reembolsable'), currency(calc.education_credit.nonrefundable_education_credit, record.language)], [L('Lifetime Learning Credit included', 'Crédito de Aprendizaje Permanente incluido'), currency(calc.education_credit.lifetime_learning_credit, record.language)], [L('Earned Income Credit', 'Crédito por Ingreso del Trabajo'), currency(calc.earned_income_credit.amount, record.language)], [L('Total tax', 'Impuesto total'), currency(calc.total_tax, record.language)], [L('Federal withholding', 'Retención federal'), currency(calc.withholding.total, record.language)], [L('Refundable credits calculated here', 'Créditos reembolsables calculados aquí'), currency(calc.refundable_credits.total, record.language)], [L('Estimated refund', 'Reembolso estimado'), currency(calc.refund, record.language)], [L('Estimated amount owed', 'Cantidad estimada por pagar'), currency(calc.amount_owed, record.language)]
      ];
      const tableLeft = doc.page.margins.left;
      const amountWidth = 110;
      const labelWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right - amountWidth - 12;
      for (const [label, value] of calculationRows) {
        if (doc.y > doc.page.height - doc.page.margins.bottom - 24) doc.addPage();
        const rowY = doc.y;
        doc.font('Helvetica').fontSize(9.2).fillColor('#333333');
        const labelHeight = doc.heightOfString(label, { width: labelWidth, lineGap: -1 });
        doc.text(label, tableLeft, rowY, { width: labelWidth, lineGap: -1 });
        doc.font('Helvetica-Bold').fontSize(9.2).text(value, tableLeft + labelWidth + 12, rowY, { width: amountWidth, align: 'right', lineGap: -1 });
        doc.x = tableLeft;
        doc.y = rowY + Math.max(11, labelHeight) + 1;
      }
      doc.x = tableLeft;
      doc.moveDown(0.6);
      if (doc.y > doc.page.height - doc.page.margins.bottom - 125) doc.addPage();
      doc.font('Helvetica-Bold').fontSize(13).fillColor('#143A52').text(L('Items to verify or resolve', 'Puntos por verificar o resolver'));
      if (!calc.blockers.length) doc.font('Helvetica').fontSize(10).fillColor('#333333').text(L('No additional calculation issue was identified in the questions completed here. State returns, signatures, filing, and professional review remain separate.', 'No se identificó otro problema de cálculo en las preguntas completadas aquí. Las declaraciones estatales, firmas, presentación y revisión profesional siguen siendo procesos separados.'));
      else for (const item of calc.blockers) doc.font('Helvetica').fontSize(10).fillColor('#333333').text(`• ${item}`, { indent: 8 });
      doc.moveDown();
      doc.font('Helvetica-Bold').fontSize(13).fillColor('#143A52').text(L('Where the numbers came from', 'De dónde provinieron las cantidades'));
      const w2Count = countAnswer(a, 'w2_count', 10);
      for (let i = 1; i <= w2Count; i += 1) doc.font('Helvetica').fontSize(9.5).fillColor('#333333').text(es
        ? `• W-2 ${i}: ${clean(a[`w2_${i}_employer`], 80) || 'Empleador no confirmado'} - salarios ${currency(a[`w2_${i}_wages`], record.language)}; retención federal ${currency(a[`w2_${i}_withholding`], record.language)}.`
        : `• W-2 ${i}: ${clean(a[`w2_${i}_employer`], 80) || 'Employer not confirmed'} - wages ${currency(a[`w2_${i}_wages`], record.language)}; federal withholding ${currency(a[`w2_${i}_withholding`], record.language)}.`);
      const interestCount = countAnswer(a, 'interest_count', 20);
      for (let i = 1; i <= interestCount; i += 1) doc.font('Helvetica').fontSize(9.5).fillColor('#333333').text(es
        ? `• Interés ${i}: ${clean(a[`interest_${i}_payer`], 80) || 'Pagador no confirmado'} - interés tributable ${currency(a[`interest_${i}_taxable`], record.language)}.`
        : `• Interest ${i}: ${clean(a[`interest_${i}_payer`], 80) || 'Payer not confirmed'} - taxable interest ${currency(a[`interest_${i}_taxable`], record.language)}.`);
      doc.moveDown();
      doc.font('Helvetica-Bold').fontSize(13).fillColor('#143A52').text(L('Customer verification', 'Verificación del cliente'));
      doc.font('Helvetica').fontSize(10).fillColor('#333333').text(`${L('Each entered W-2 and interest statement compared', 'Cada W-2 y estado de intereses ingresado comparado')}: ${calc.source_verification.all_entered_sources_verified ? L('Yes', 'Sí') : L('Not yet confirmed', 'Todavía no confirmado')}`);
      doc.text(`${L('Overall source-document review confirmed', 'Revisión general de documentos confirmada')}: ${a.documents_verified === 'yes' ? L('Yes', 'Sí') : L('Not yet confirmed', 'Todavía no confirmado')}`);
      doc.text(`${L('Answers reviewed for completeness', 'Respuestas revisadas para confirmar que estén completas')}: ${a.answers_truthful === 'yes' ? L('Yes', 'Sí') : L('Not yet confirmed', 'Todavía no confirmado')}`);
      if (calc.schedule_eic?.required) {
        doc.text(`${L('Schedule EIC child facts compared with records', 'Datos de los hijos para el Anexo EIC comparados con registros')}: ${calc.schedule_eic.source_verification_complete ? L('Yes', 'Sí') : L('Not yet confirmed', 'Todavía no confirmado')}`);
        doc.text(`${L('Controlled Schedule EIC sample available', 'Muestra controlada del Anexo EIC disponible')}: ${calc.schedule_eic.controlled_sample_available ? L('Yes - sample identifiers only', 'Sí - solo identificadores de muestra') : L('Not yet', 'Todavía no')}`);
      }
      if (calc.schedule_8812?.required) {
        doc.text(`${L('Schedule 8812 calculation method', 'Método de cálculo del Anexo 8812')}: ${calc.schedule_8812.method || L('Needs review', 'Necesita revisión')}`);
        doc.text(`${L('Child tax credit and other-dependent credit', 'Crédito por hijos y otros dependientes')}: ${currency(calc.schedule_8812.summary?.childTaxCreditAndOtherDependentCredit, record.language)}`);
        doc.text(`${L('Additional child tax credit', 'Crédito tributario adicional por hijos')}: ${currency(calc.schedule_8812.summary?.additionalChildTaxCredit, record.language)}`);
        doc.text(`${L('Controlled Schedule 8812 sample available', 'Muestra controlada del Anexo 8812 disponible')}: ${calc.schedule_8812.controlled_sample_available ? L('Yes - fictional return SSN only', 'Sí - solo SSN ficticio de la declaración') : L('Not yet', 'Todavía no')}`);
      }
      const nextStepLabels = es
        ? { continue_free: 'Continuar con autoservicio gratis', paid_review: 'Revisión opcional de confianza', human_help: 'Hablar con una persona', not_sure: 'Todavía no decidido' }
        : { continue_free: 'Continue free self-service', paid_review: 'Optional Return Confidence Check', human_help: 'Talk with a person', not_sure: 'Not decided yet' };
      doc.text(`${L('Selected next step', 'Próximo paso seleccionado')}: ${nextStepLabels[a.review_choice] || L('Not selected', 'No seleccionado')}`);
      doc.moveDown();
      doc.font('Helvetica-Bold').fontSize(10).fillColor('#8A3B12').text(L('Important: This draft does not include every federal, state, or local rule. Controlled Schedule EIC and Schedule 8812 samples use clearly fictitious identifiers and are not filing output; real identifiers and professional verification remain separate. State and local returns, e-file, signatures, agency submission, and government acceptance are not completed by this draft.', 'Importante: Este borrador no incluye todas las reglas federales, estatales o locales. Las muestras controladas del Anexo EIC y del Anexo 8812 usan identificadores ficticios y no son formularios para presentar; los identificadores reales y la verificación profesional siguen siendo procesos separados. Este borrador no completa las declaraciones estatales o locales, la presentación electrónica, las firmas, el envío a una agencia ni la aceptación gubernamental.'));
      doc.end();
    } catch (error) { reject(error); }
  });
}

function scheduleEicSampleInput(record = {}) {
  const calculation = calculate(record);
  if (!record.sample_mode) return { ok: false, error: 'The controlled Schedule EIC output is available only in sample mode.' };
  if (!calculation.schedule_eic?.required) return { ok: false, error: 'Schedule EIC is not required for the facts calculated in this guided return.' };
  if (!calculation.schedule_eic?.source_verification_complete) return { ok: false, error: 'Compare each qualifying child’s name, birth year, relationship, and residency months with reliable records before generating the controlled Schedule EIC sample.' };
  const a = record.answers || {};
  const qualifyingChildren = calculation.dependents.filter((item) => item.possible_eic_child).slice(0, 3);
  const returnName = [clean(a.taxpayer_first_name, 35), clean(a.taxpayer_last_name, 35), a.filing_status === 'married_filing_jointly' ? clean(a.spouse_first_name, 35) : '', a.filing_status === 'married_filing_jointly' ? clean(a.spouse_last_name, 35) : ''].filter(Boolean).join(' ');
  const children = qualifyingChildren.map((child, offset) => ({
    firstName: child.first_name,
    lastName: child.last_name,
    ssn: `000-00-${String(1001 + offset).padStart(4, '0')}`,
    birthYear: TAX_YEAR - child.age,
    youngerThanTaxpayerOrSpouse: true,
    under24StudentAndYounger: child.age < 24 && a[`dep_${child.index}_student`] === 'yes' && a[`dep_${child.index}_younger_than_taxpayer`] === 'yes',
    permanentlyAndTotallyDisabled: a[`dep_${child.index}_disabled`] === 'yes',
    relationship: child.relationship,
    monthsEntry: child.schedule_eic_us_months,
    didNotFileJointReturnUnlessOnlyForRefund: a[`dep_${child.index}_joint_return`] === 'no',
    possibleQualifyingChildOfAnotherPerson: a[`dep_${child.index}_other_person_could_claim`] === 'yes'
  }));
  const input = {
    taxYear: TAX_YEAR,
    sampleMode: true,
    returnName,
    returnSsn: '000-00-0000',
    eligibilityConfirmedByQualifiedReviewer: false,
    eligibilitySupportedByControlledGuidedCalculation: true,
    eicAmountDeterminedSeparately: calculation.earned_income_credit?.eligible === true && Number(calculation.earned_income_credit?.amount || 0) > 0,
    children
  };
  const plan = creditsDependents.buildEicCompletionPlan(input, { allowControlledGuidedCalculation: true });
  if (!plan.ok) return { ok: false, error: [...plan.validation.missing, ...plan.validation.errors, ...plan.validation.unsupported].join(' | '), input, plan };
  return { ok: true, input, plan, calculation };
}

async function createOfficialScheduleEicSample(record = {}) {
  const prepared = scheduleEicSampleInput(record);
  if (!prepared.ok) throw new Error(prepared.error);
  return creditsDependents.createEicDraftPdfBuffer(prepared.input, { allowControlledGuidedCalculation: true });
}

function schedule8812SampleInput(record = {}) {
  const calculation = calculate(record);
  if (!record.sample_mode) return { ok: false, error: 'The controlled Schedule 8812 output is available only in sample mode.' };
  if (!calculation.schedule_8812?.required) return { ok: false, error: 'Schedule 8812 is not required for the facts calculated in this guided return.' };
  if (!calculation.schedule_8812?.calculation_supported) return { ok: false, error: 'This Schedule 8812 situation requires a different calculation or professional review.' };
  if (!calculation.schedule_8812?.source_verification_complete) return { ok: false, error: 'Compare the W-2 and dependent facts with reliable records and complete the customer verification before generating the controlled Schedule 8812 sample.' };
  const a = record.answers || {};
  const input = {
    taxYear: TAX_YEAR,
    sampleMode: true,
    returnName: [clean(a.taxpayer_first_name, 35), clean(a.taxpayer_last_name, 35), a.filing_status === 'married_filing_jointly' ? clean(a.spouse_first_name, 35) : '', a.filing_status === 'married_filing_jointly' ? clean(a.spouse_last_name, 35) : ''].filter(Boolean).join(' '),
    returnSsn: '000-00-0000',
    filingStatus: calculation.filing_status,
    modifiedAgi: calculation.income.adjusted_gross_income,
    excludedPuertoRicoIncome: 0,
    form2555Income: 0,
    form4563Income: 0,
    qualifyingChildCount: calculation.child_credit.qualifying_child_count,
    otherDependentCount: calculation.child_credit.other_dependent_count,
    creditLimitAmount: calculation.tax_before_credits || 0,
    earnedIncome: calculation.income.wages,
    nontaxableCombatPay: 0,
    socialSecurityMedicareTaxes: calculation.child_credit.social_security_and_medicare_withheld,
    otherPartIIBTaxes: 0,
    eicAndSchedule3Line11: calculation.earned_income_credit.amount || 0,
    sourceVerificationComplete: true,
    controlledGuidedCalculation: true,
    w2Only: true,
    form2555Filed: false,
    bonaFidePuertoRicoResident: false,
    hasCreditLimitWorksheetBItems: false,
    hasAdditionalMedicareOrRrta: false,
    hasOtherSchedule3Credits: false
  };
  const plan = schedule8812.buildCompletionPlan(input);
  if (!plan.ok) return { ok: false, error: [...plan.validation.missing, ...plan.validation.errors, ...plan.validation.unsupported].join(' | '), input, plan };
  return { ok: true, input, plan, calculation };
}

async function createOfficialSchedule8812Sample(record = {}) {
  const prepared = schedule8812SampleInput(record);
  if (!prepared.ok) throw new Error(prepared.error);
  return schedule8812.createDraftPdfBuffer(prepared.input);
}

function simple1040SampleInput(record = {}) {
  const a = record.answers || {};
  const calc = calculate(record);
  if (!calc.eligible_for_official_simple_1040_sample) return { ok: false, error: 'This preparation does not fit the current controlled official Form 1040 sample.' };
  const w2Count = countAnswer(a, 'w2_count', 10);
  const w2s = [];
  for (let i = 1; i <= w2Count; i += 1) w2s.push({ employerName: clean(a[`w2_${i}_employer`], 120), box1Wages: money(a[`w2_${i}_wages`]), box2FederalIncomeTaxWithheld: money(a[`w2_${i}_withholding`]) });
  return {
    ok: true,
    input: {
      taxYear: TAX_YEAR,
      sampleMode: true,
      filingStatus: a.filing_status,
      taxpayer: { firstName: clean(a.taxpayer_first_name, 35), lastName: clean(a.taxpayer_last_name, 35), ssn: '000-00-0000', address: { street: clean(a.street, 80), apartment: a.apartment === 'none' ? '' : clean(a.apartment, 12), city: clean(a.city, 45), state: clean(a.state, 2).toUpperCase(), zip: clean(a.zip, 10) } },
      spouse: a.filing_status === 'married_filing_jointly' ? { firstName: clean(a.spouse_first_name, 35), lastName: clean(a.spouse_last_name, 35), ssn: '000-00-0001' } : {},
      mainHomeInUSMoreThanHalfYear: true,
      presidentialElection: { taxpayer: false, spouse: false },
      w2s,
      eligibility: { noDependents: true, noOtherIncome: true, standardDeductionOnly: true, noAgeOrBlindnessAdjustment: true, noCreditsOrOtherTaxes: true, professionalNoEicConfirmation: true, noDigitalAssetActivity: true, noDirectDeposit: true, domesticAddressOnly: true, notDependentOfAnotherTaxpayer: true, noDualStatusOrNonresidentElection: true }
    }
  };
}

async function createOfficialSimple1040Sample(record = {}) {
  const prepared = simple1040SampleInput(record);
  if (!prepared.ok) throw new Error(prepared.error);
  return simple1040.createDraftPdfBuffer(prepared.input, { allowLiveSensitiveData: false });
}

function buildReviewRequest(record = {}, { caseId = '', userId = '', email = '', name = '' } = {}) {
  const calc = calculate(record);
  return {
    id: `sess_${crypto.randomUUID()}`,
    case_id: caseId || record.case_id || '',
    user_id: userId || record.user_id || '',
    email: clean(email, 254).toLowerCase(),
    name: clean(name, 160),
    requested_level: 'ptin_preparer_review',
    final_level: 'ptin_preparer_review',
    final_label: 'Return Confidence Check',
    professional_reason: 'customer_requested_optional_review_of_guided_return_draft',
    customer_requested_professional: true,
    requested_reason: 'Review the guided 2025 federal return draft, source-document entries, calculations, unresolved questions, and release limitations.',
    status: 'review_requested_quote_needed',
    quote_status: 'requested',
    payment_status: 'not_requested_until_scope_and_price_are_approved',
    preparation_id: record.id,
    calculation_status: calc.status,
    unresolved_count: calc.blockers.length,
    schedule_eic_required: calc.schedule_eic?.required === true,
    schedule_eic_controlled_sample_available: calc.schedule_eic?.controlled_sample_available === true,
    schedule_eic_real_output_ready: false,
    schedule_8812_required: calc.schedule_8812?.required === true,
    schedule_8812_controlled_sample_available: calc.schedule_8812?.controlled_sample_available === true,
    schedule_8812_real_output_ready: false,
    created_source: 'guided_return_preparation',
    created_at: new Date().toISOString()
  };
}

module.exports = {
  VERSION,
  TAX_YEAR,
  FILING_STATUSES,
  SECTIONS,
  buildInitialAssessment,
  buildQuestionList,
  publicQuestion,
  nextQuestion,
  createRecord,
  applyAnswer,
  goBack,
  standardDeduction,
  classifyDependent,
  calculate,
  progress,
  publicRecord,
  createReviewDraftPdf,
  scheduleEicSampleInput,
  createOfficialScheduleEicSample,
  schedule8812SampleInput,
  createOfficialSchedule8812Sample,
  simple1040SampleInput,
  createOfficialSimple1040Sample,
  buildReviewRequest,
  spanish
};
