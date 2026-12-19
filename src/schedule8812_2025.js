'use strict';

const fs = require('fs');
const path = require('path');
const { PDFDocument, StandardFonts, rgb, degrees } = require('pdf-lib');

const VERSION = '0.1.99';
const TAX_YEAR = 2025;
const SOURCE = Object.freeze({
  formNumber: '1040-S8',
  title: '2025 Schedule 8812 (Form 1040) - Credits for Qualifying Children and Other Dependents',
  officialUrl: 'https://www.irs.gov/pub/irs-pdf/f1040s8.pdf',
  instructionsUrl: 'https://www.irs.gov/pub/irs-pdf/i1040s8.pdf',
  localPath: path.join(__dirname, '..', 'assets', 'official-forms', 'irs-individual-income-tax', 'f1040s8 Credits for Qualifying Children and Other Dependents.pdf')
});

const FIELD_MAP = Object.freeze({
  returnName: 'topmostSubform[0].Page1[0].f1_1[0]',
  returnSsn: 'topmostSubform[0].Page1[0].f1_2[0]',
  line1: 'topmostSubform[0].Page1[0].f1_3[0]',
  line2a: 'topmostSubform[0].Page1[0].f1_4[0]',
  line2b: 'topmostSubform[0].Page1[0].f1_5[0]',
  line2c: 'topmostSubform[0].Page1[0].f1_6[0]',
  line2d: 'topmostSubform[0].Page1[0].f1_7[0]',
  line3: 'topmostSubform[0].Page1[0].f1_8[0]',
  line4: 'topmostSubform[0].Page1[0].f1_9[0]',
  line5: 'topmostSubform[0].Page1[0].f1_10[0]',
  line6: 'topmostSubform[0].Page1[0].Line6ReadOrder[0].f1_11[0]',
  line7: 'topmostSubform[0].Page1[0].f1_12[0]',
  line8: 'topmostSubform[0].Page1[0].f1_13[0]',
  line9: 'topmostSubform[0].Page1[0].f1_14[0]',
  line10: 'topmostSubform[0].Page1[0].f1_15[0]',
  line11: 'topmostSubform[0].Page1[0].f1_16[0]',
  line12: 'topmostSubform[0].Page1[0].f1_17[0]',
  line12No: 'topmostSubform[0].Page1[0].c1_1[0]',
  line12Yes: 'topmostSubform[0].Page1[0].c1_1[1]',
  line13: 'topmostSubform[0].Page1[0].f1_18[0]',
  line14: 'topmostSubform[0].Page1[0].f1_19[0]',
  line15: 'topmostSubform[0].Page2[0].f2_1[0]',
  line16a: 'topmostSubform[0].Page2[0].f2_2[0]',
  line16bCount: 'topmostSubform[0].Page2[0].f2_3[0]',
  line16b: 'topmostSubform[0].Page2[0].f2_4[0]',
  line17: 'topmostSubform[0].Page2[0].f2_5[0]',
  line18a: 'topmostSubform[0].Page2[0].f2_6[0]',
  line18b: 'topmostSubform[0].Page2[0].f2_7[0]',
  line19No: 'topmostSubform[0].Page2[0].c2_1[0]',
  line19Yes: 'topmostSubform[0].Page2[0].c2_1[1]',
  line19: 'topmostSubform[0].Page2[0].f2_8[0]',
  line20: 'topmostSubform[0].Page2[0].f2_9[0]',
  threeChildNo: 'topmostSubform[0].Page2[0].c2_2[0]',
  threeChildYes: 'topmostSubform[0].Page2[0].c2_2[1]',
  line21: 'topmostSubform[0].Page2[0].f2_10[0]',
  line22: 'topmostSubform[0].Page2[0].f2_11[0]',
  line23: 'topmostSubform[0].Page2[0].f2_12[0]',
  line24: 'topmostSubform[0].Page2[0].f2_13[0]',
  line25: 'topmostSubform[0].Page2[0].f2_14[0]',
  line26: 'topmostSubform[0].Page2[0].f2_15[0]',
  line27: 'topmostSubform[0].Page2[0].f2_16[0]'
});

function clean(value, max = 120) {
  return String(value == null ? '' : value).replace(/[\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}
function whole(value) {
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? Math.round(number) : null;
}
function count(value) {
  const number = Number(value);
  return Number.isInteger(number) && number >= 0 && number <= 20 ? number : null;
}
function dollars(value) { return String(Math.max(0, Math.round(Number(value || 0)))); }
function sampleSsn(value) { return /^000-\d{2}-\d{4}$/.test(clean(value, 20)); }

function validateInput(raw = {}) {
  const input = { ...raw };
  const missing = [];
  const errors = [];
  const unsupported = [];
  if (Number(input.taxYear) !== TAX_YEAR) unsupported.push('Only the 2025 Schedule 8812 is supported in this controlled lane.');
  if (input.sampleMode !== true) unsupported.push('Schedule 8812 output is limited to controlled sample mode.');
  if (!clean(input.returnName, 120)) missing.push('returnName');
  if (!sampleSsn(input.returnSsn)) errors.push('returnSsn must be a clearly fictitious 000-series sample SSN.');
  if (!['single', 'married_filing_jointly', 'married_filing_separately', 'head_of_household', 'qualifying_surviving_spouse'].includes(input.filingStatus)) errors.push('filingStatus is not supported.');
  for (const key of ['modifiedAgi', 'excludedPuertoRicoIncome', 'form2555Income', 'form4563Income', 'creditLimitAmount', 'earnedIncome', 'nontaxableCombatPay', 'socialSecurityMedicareTaxes', 'otherPartIIBTaxes', 'eicAndSchedule3Line11']) {
    if (whole(input[key]) === null) errors.push(`${key} must be a nonnegative whole-dollar amount.`);
  }
  if (count(input.qualifyingChildCount) === null) errors.push('qualifyingChildCount must be a whole number from 0 through 20.');
  if (count(input.otherDependentCount) === null) errors.push('otherDependentCount must be a whole number from 0 through 20.');
  if ((count(input.qualifyingChildCount) || 0) + (count(input.otherDependentCount) || 0) === 0) unsupported.push('At least one qualifying child or other dependent is needed for this controlled Schedule 8812 lane.');
  if (input.sourceVerificationComplete !== true) missing.push('sourceVerificationComplete');
  if (input.controlledGuidedCalculation !== true) missing.push('controlledGuidedCalculation');
  if (input.w2Only !== true) unsupported.push('The controlled Schedule 8812 sample currently supports W-2 earned income only.');
  if (input.form2555Filed === true || whole(input.form2555Income) > 0) unsupported.push('Form 2555 situations require a different review path and cannot use this controlled ACTC output.');
  if (input.bonaFidePuertoRicoResident === true || whole(input.excludedPuertoRicoIncome) > 0) unsupported.push('Bona fide Puerto Rico resident calculations require a different Schedule 8812 path.');
  if (whole(input.form4563Income) > 0) unsupported.push('Form 4563 income is outside this controlled Schedule 8812 lane.');
  if (whole(input.nontaxableCombatPay) > 0) unsupported.push('Nontaxable combat pay requires a separately verified earned-income calculation.');
  if (input.hasCreditLimitWorksheetBItems === true) unsupported.push('Credit Limit Worksheet B items require a separate calculation and review.');
  if (input.hasAdditionalMedicareOrRrta === true) unsupported.push('Additional Medicare Tax or tier 1 RRTA tax requires the separate worksheet.');
  if (input.hasOtherSchedule3Credits === true) unsupported.push('Other Schedule 3 credits must be completed before this controlled Schedule 8812 sample.');
  return { ok: missing.length === 0 && errors.length === 0 && unsupported.length === 0, missing, errors, unsupported };
}

function calculate(raw = {}) {
  const validation = validateInput(raw);
  const input = {
    ...raw,
    modifiedAgi: whole(raw.modifiedAgi) || 0,
    excludedPuertoRicoIncome: whole(raw.excludedPuertoRicoIncome) || 0,
    form2555Income: whole(raw.form2555Income) || 0,
    form4563Income: whole(raw.form4563Income) || 0,
    qualifyingChildCount: count(raw.qualifyingChildCount) || 0,
    otherDependentCount: count(raw.otherDependentCount) || 0,
    creditLimitAmount: whole(raw.creditLimitAmount) || 0,
    earnedIncome: whole(raw.earnedIncome) || 0,
    nontaxableCombatPay: whole(raw.nontaxableCombatPay) || 0,
    socialSecurityMedicareTaxes: whole(raw.socialSecurityMedicareTaxes) || 0,
    otherPartIIBTaxes: whole(raw.otherPartIIBTaxes) || 0,
    eicAndSchedule3Line11: whole(raw.eicAndSchedule3Line11) || 0
  };
  const line1 = input.modifiedAgi;
  const line2a = input.excludedPuertoRicoIncome;
  const line2b = input.form2555Income;
  const line2c = input.form4563Income;
  const line2d = line2a + line2b + line2c;
  const line3 = line1 + line2d;
  const line4 = input.qualifyingChildCount;
  const line5 = line4 * 2200;
  const line6 = input.otherDependentCount;
  const line7 = line6 * 500;
  const line8 = line5 + line7;
  const line9 = input.filingStatus === 'married_filing_jointly' ? 400000 : 200000;
  const excess = Math.max(0, line3 - line9);
  const line10 = excess > 0 ? Math.ceil(excess / 1000) * 1000 : 0;
  const line11 = Math.round(line10 * 0.05);
  const line12 = Math.max(0, line8 - line11);
  const line13 = input.creditLimitAmount;
  const line14 = Math.min(line12, line13);
  const line15 = 0;
  const line16a = Math.max(0, line12 - line14);
  const line16b = line4 * 1700;
  const line17 = Math.min(line16a, line16b);
  const line18a = input.earnedIncome;
  const line18b = input.nontaxableCombatPay;
  const line19 = line18a > 2500 ? line18a - 2500 : 0;
  const line20 = Math.round(line19 * 0.15);
  const threeOrMore = line16b >= 5100;
  const line21 = threeOrMore ? input.socialSecurityMedicareTaxes : 0;
  const line22 = threeOrMore ? input.otherPartIIBTaxes : 0;
  const line23 = line21 + line22;
  const line24 = threeOrMore ? input.eicAndSchedule3Line11 : 0;
  const line25 = threeOrMore ? Math.max(0, line23 - line24) : 0;
  const line26 = threeOrMore ? Math.max(line20, line25) : 0;
  const line27 = line17 <= 0 ? 0 : Math.min(line17, threeOrMore ? line26 : line20);
  return {
    version: VERSION,
    taxYear: TAX_YEAR,
    validation,
    supported: validation.ok,
    method: line4 >= 3 ? 'three_or_more_child_comparison' : 'earned_income_method',
    lines: { line1, line2a, line2b, line2c, line2d, line3, line4, line5, line6, line7, line8, line9, line10, line11, line12, line13, line14, line15, line16a, line16b, line17, line18a, line18b, line19, line20, line21, line22, line23, line24, line25, line26, line27 },
    checks: { line12Yes: line8 > line11, line19Yes: line18a > 2500, threeChildYes: threeOrMore },
    summary: { childTaxCreditAndOtherDependentCredit: line14, additionalChildTaxCredit: line27, totalChildRelatedCredits: line14 + line27 },
    warnings: [
      'This controlled calculation does not establish dependency, filing-status, identification-number, prior-disallowance, or professional eligibility.',
      'The sample is not signed, filed, transmitted, or accepted by the IRS.',
      'Real taxpayer identifiers and professional verification remain separate.'
    ]
  };
}

function buildCompletionPlan(raw = {}) {
  const calculation = calculate(raw);
  return {
    ok: calculation.supported,
    version: VERSION,
    source: SOURCE,
    validation: calculation.validation,
    calculation,
    release: {
      sampleModeOnly: true,
      realIdentifiersAllowed: false,
      professionalVerificationComplete: false,
      ownerReleaseComplete: false,
      filingComplete: false,
      status: calculation.supported ? 'controlled_sample_ready' : 'blocked'
    }
  };
}

function setText(form, name, value) {
  form.getTextField(name).setText(String(value == null ? '' : value));
}
function setCheck(form, name, checked) {
  const field = form.getCheckBox(name);
  if (checked) field.check(); else field.uncheck();
}

async function createDraftPdfBuffer(raw = {}) {
  const plan = buildCompletionPlan(raw);
  if (!plan.ok) throw new Error(`Schedule 8812 sample blocked: ${[...plan.validation.missing, ...plan.validation.errors, ...plan.validation.unsupported].join(' | ')}`);
  const sourceBytes = fs.readFileSync(SOURCE.localPath);
  const pdf = await PDFDocument.load(sourceBytes, { ignoreEncryption: true, updateMetadata: true });
  const form = pdf.getForm();
  const lines = plan.calculation.lines;
  setText(form, FIELD_MAP.returnName, clean(raw.returnName, 120));
  setText(form, FIELD_MAP.returnSsn, clean(raw.returnSsn, 20));
  for (const key of ['line1','line2a','line2b','line2c','line2d','line3','line4','line5','line6','line7','line8','line9','line10','line11','line12','line13','line14','line15','line16a','line16b','line17','line18a','line18b','line19','line20','line21','line22','line23','line24','line25','line26','line27']) {
    setText(form, FIELD_MAP[key], dollars(lines[key]));
  }
  setText(form, FIELD_MAP.line16bCount, String(lines.line4));
  setCheck(form, FIELD_MAP.line12No, !plan.calculation.checks.line12Yes);
  setCheck(form, FIELD_MAP.line12Yes, plan.calculation.checks.line12Yes);
  setCheck(form, FIELD_MAP.line19No, !plan.calculation.checks.line19Yes);
  setCheck(form, FIELD_MAP.line19Yes, plan.calculation.checks.line19Yes);
  setCheck(form, FIELD_MAP.threeChildNo, !plan.calculation.checks.threeChildYes);
  setCheck(form, FIELD_MAP.threeChildYes, plan.calculation.checks.threeChildYes);
  const font = await pdf.embedFont(StandardFonts.HelveticaBold);
  for (const page of pdf.getPages()) {
    const { width, height } = page.getSize();
    page.drawText('SAMPLE / INTERNAL QA - NOT FOR FILING', { x: width * 0.08, y: height * 0.47, size: 27, font, color: rgb(0.55, 0.55, 0.55), opacity: 0.15, rotate: degrees(35) });
  }
  pdf.setTitle('SAMPLE - 2025 Schedule 8812 - NOT FOR FILING');
  pdf.setSubject('Controlled guided-return Schedule 8812 sample using fictitious identifiers; not filed or professionally approved.');
  pdf.setProducer(`Justice Tax Solutions v${VERSION}`);
  return Buffer.from(await pdf.save({ useObjectStreams: false, addDefaultPage: false, updateFieldAppearances: true }));
}

function fieldMapReport() {
  return { version: VERSION, source: SOURCE, mappedFieldCount: Object.keys(FIELD_MAP).length, fieldMap: FIELD_MAP, humanVerificationRequired: true, status: 'engineered_controlled_sample_map' };
}

function readiness() {
  const sourcePresent = fs.existsSync(SOURCE.localPath);
  return {
    version: VERSION,
    sourcePresent,
    deterministicCalculationImplemented: true,
    oneAndTwoChildMethodImplemented: true,
    threeOrMoreChildComparisonImplemented: true,
    controlledPdfOutputImplemented: true,
    humanSemanticVerificationApproved: false,
    humanVisualQaApproved: false,
    professionalApprovalRecorded: false,
    ownerReleaseRecorded: false,
    realUserOutputReady: false,
    status: sourcePresent ? 'controlled_sample_qa_only' : 'blocked_missing_source'
  };
}

module.exports = { VERSION, TAX_YEAR, SOURCE, FIELD_MAP, validateInput, calculate, buildCompletionPlan, createDraftPdfBuffer, fieldMapReport, readiness };
