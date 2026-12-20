'use strict';

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { PDFDocument } = require('pdf-lib');
const schedule8812 = require('../src/schedule8812_2025');
const packageVersion = require('../package.json').version;

function sample(overrides = {}) {
  return {
    taxYear: 2025,
    sampleMode: true,
    returnName: 'Sample Taxpayer',
    returnSsn: '000-00-0000',
    filingStatus: 'head_of_household',
    modifiedAgi: 30000,
    excludedPuertoRicoIncome: 0,
    form2555Income: 0,
    form4563Income: 0,
    qualifyingChildCount: 1,
    otherDependentCount: 0,
    creditLimitAmount: 1200,
    earnedIncome: 30000,
    nontaxableCombatPay: 0,
    socialSecurityMedicareTaxes: 2295,
    otherPartIIBTaxes: 0,
    eicAndSchedule3Line11: 3261,
    sourceVerificationComplete: true,
    controlledGuidedCalculation: true,
    w2Only: true,
    form2555Filed: false,
    bonaFidePuertoRicoResident: false,
    hasCreditLimitWorksheetBItems: false,
    hasAdditionalMedicareOrRrta: false,
    hasOtherSchedule3Credits: false,
    ...overrides
  };
}

assert.strictEqual(schedule8812.VERSION, packageVersion);
assert.strictEqual(schedule8812.TAX_YEAR, 2025);
assert.strictEqual(fs.existsSync(schedule8812.SOURCE.localPath), true);

const oneChild = schedule8812.calculate(sample());
assert.strictEqual(oneChild.supported, true, JSON.stringify(oneChild.validation));
assert.strictEqual(oneChild.lines.line5, 2200);
assert.strictEqual(oneChild.lines.line12, 2200);
assert.strictEqual(oneChild.lines.line14, 1200);
assert.strictEqual(oneChild.lines.line16a, 1000);
assert.strictEqual(oneChild.lines.line16b, 1700);
assert.strictEqual(oneChild.lines.line20, 4125);
assert.strictEqual(oneChild.lines.line27, 1000);
assert.strictEqual(oneChild.method, 'earned_income_method');

const phaseout = schedule8812.calculate(sample({ modifiedAgi: 201001, creditLimitAmount: 10000 }));
assert.strictEqual(phaseout.lines.line10, 2000);
assert.strictEqual(phaseout.lines.line11, 100);
assert.strictEqual(phaseout.lines.line12, 2100);

const threeChildren = schedule8812.calculate(sample({
  modifiedAgi: 10000,
  qualifyingChildCount: 3,
  creditLimitAmount: 1000,
  earnedIncome: 10000,
  socialSecurityMedicareTaxes: 3000,
  eicAndSchedule3Line11: 0
}));
assert.strictEqual(threeChildren.supported, true, JSON.stringify(threeChildren.validation));
assert.strictEqual(threeChildren.method, 'three_or_more_child_comparison');
assert.strictEqual(threeChildren.lines.line16b, 5100);
assert.strictEqual(threeChildren.lines.line20, 1125);
assert.strictEqual(threeChildren.lines.line25, 3000);
assert.strictEqual(threeChildren.lines.line26, 3000);
assert.strictEqual(threeChildren.lines.line27, 3000);
assert.strictEqual(threeChildren.checks.threeChildYes, true);

const unsupported = schedule8812.calculate(sample({ hasCreditLimitWorksheetBItems: true }));
assert.strictEqual(unsupported.supported, false);
assert(unsupported.validation.unsupported.some((item) => /Worksheet B/i.test(item)));

const unsafeIdentifier = schedule8812.calculate(sample({ returnSsn: '123-45-6789' }));
assert.strictEqual(unsafeIdentifier.supported, false);
assert(unsafeIdentifier.validation.errors.some((item) => /fictitious 000-series/i.test(item)));

(async () => {
  const bytes = await schedule8812.createDraftPdfBuffer(sample());
  assert(Buffer.isBuffer(bytes));
  assert.strictEqual(bytes.subarray(0, 4).toString(), '%PDF');
  const pdf = await PDFDocument.load(bytes);
  assert.strictEqual(pdf.getPageCount(), 2);
  assert.match(pdf.getTitle() || '', /SAMPLE.*Schedule 8812.*NOT FOR FILING/i);
  const form = pdf.getForm();
  assert.strictEqual(form.getTextField(schedule8812.FIELD_MAP.returnName).getText(), 'Sample Taxpayer');
  assert.strictEqual(form.getTextField(schedule8812.FIELD_MAP.returnSsn).getText(), '000-00-0000');
  assert.strictEqual(form.getTextField(schedule8812.FIELD_MAP.line5).getText(), '2200');
  assert.strictEqual(form.getTextField(schedule8812.FIELD_MAP.line14).getText(), '1200');
  assert.strictEqual(form.getTextField(schedule8812.FIELD_MAP.line27).getText(), '1000');

  const threeBytes = await schedule8812.createDraftPdfBuffer(sample({
    modifiedAgi: 10000, qualifyingChildCount: 3, creditLimitAmount: 1000,
    earnedIncome: 10000, socialSecurityMedicareTaxes: 3000, eicAndSchedule3Line11: 0
  }));
  const threePdf = await PDFDocument.load(threeBytes);
  const threeForm = threePdf.getForm();
  assert.strictEqual(threeForm.getTextField(schedule8812.FIELD_MAP.line26).getText(), '3000');
  assert.strictEqual(threeForm.getTextField(schedule8812.FIELD_MAP.line27).getText(), '3000');

  const outputDir = path.join(os.tmpdir(), 'jts-schedule-8812-tests');
  fs.mkdirSync(outputDir, { recursive: true });
  fs.writeFileSync(path.join(outputDir, 'schedule-8812-2025-controlled-sample.pdf'), bytes);
  console.log(`Justice Tax Solutions v${packageVersion} Schedule 8812 2025 tests passed`);
})().catch((error) => { console.error(error.stack || error); process.exitCode = 1; });
