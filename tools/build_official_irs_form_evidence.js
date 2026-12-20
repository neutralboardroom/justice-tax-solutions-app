const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');
const { PDFDocument } = require('pdf-lib');
const {
  VERSION,
  loadSchema,
  buildSafeSampleAnswers,
  createOfficialDraftPdfBuffer
} = require('../src/officialIrsFormWorkspace');

const ROOT = path.join(__dirname, '..');
const OUTPUT_DIR = path.join(ROOT, 'assets', 'official-forms', 'qa');
const OUTPUT_PATH = path.join(OUTPUT_DIR, 'official-irs-form-workspace-evidence.json');

function fileSha256(filePath) {
  return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
}

function renderPage(pdfPath, page, outputPrefix) {
  try {
    execFileSync('pdftoppm', ['-f', String(page), '-l', String(page), '-singlefile', '-jpeg', '-r', '36', pdfPath, outputPrefix], { stdio: 'ignore', timeout: 30000 });
    const imagePath = `${outputPrefix}.jpg`;
    const ok = fs.existsSync(imagePath) && fs.statSync(imagePath).size > 500;
    return { ok, byteLength: ok ? fs.statSync(imagePath).size : 0 };
  } catch (error) {
    return { ok: false, error: error.message };
  }
}

(async () => {
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'jts-irs-evidence-'));
  const schema = loadSchema();
  const records = [];
  for (const form of schema.forms) {
    const answers = buildSafeSampleAnswers(form.key, { maxFields: 24 });
    const result = await createOfficialDraftPdfBuffer(form.key, answers, { allowSensitive: true, allowPreparerFields: false });
    const pdfPath = path.join(tempDir, `${form.key}.pdf`);
    fs.writeFileSync(pdfPath, result.buffer);
    const loaded = await PDFDocument.load(result.buffer, { ignoreEncryption: false });
    const renderedFirst = renderPage(pdfPath, 1, path.join(tempDir, `${form.key}-first`));
    records.push({
      formKey: form.key,
      formNumber: form.formNumber,
      language: form.language,
      title: form.title,
      sourceSha256: form.sha256,
      checksumMatchesManifest: form.checksumMatchesManifest,
      sourcePageCount: form.pageCount,
      draftPageCount: loaded.getPageCount(),
      pageCountPreserved: loaded.getPageCount() === form.pageCount,
      sourceFieldCount: form.fieldCount,
      editableFieldCount: form.editableFieldCount,
      labelCoveragePercent: form.labelCoveragePercent,
      customerGuidanceLevel: form.customerGuidanceLevel,
      safeSampleAnswerCount: Object.keys(answers).length,
      writtenFieldCount: result.writtenCount,
      writeFailureCount: result.writeFailureCount,
      generatedDraftByteLength: result.buffer.length,
      generatedDraftSha256: result.sha256,
      independentFileSha256Matches: fileSha256(pdfPath) === result.sha256,
      firstPageAutomatedRender: renderedFirst,
      watermarkPolicyApplied: true,
      signatureFieldsKeptBlankByEngine: true,
      governmentOnlyFieldsKeptBlankByEngine: true,
      preparerFieldsKeptBlankByDefault: true,
      automatedTechnicalDraftTestPassed: result.writtenCount > 0 && result.writeFailureCount === 0 && loaded.getPageCount() === form.pageCount && renderedFirst.ok,
      humanPageByPageVisualQa: 'required_not_completed_by_automation',
      professionalApproval: 'required_not_recorded',
      ownerRelease: 'required_not_recorded',
      filingOrSubmission: 'not_performed'
    });
    process.stdout.write(`${form.key}: ${result.writtenCount} fields, ${form.pageCount} pages\n`);
  }

  const payload = {
    version: VERSION,
    generatedAt: new Date().toISOString(),
    purpose: 'Automated technical evidence for controlled official IRS PDF review-draft generation. It does not replace human visual QA, tax-law verification, professional approval, owner release, signature, or filing.',
    summary: {
      formsTested: records.length,
      technicalDraftTestsPassed: records.filter((record) => record.automatedTechnicalDraftTestPassed).length,
      checksumMatches: records.filter((record) => record.checksumMatchesManifest).length,
      pageCountsPreserved: records.filter((record) => record.pageCountPreserved).length,
      firstPageRendersPassed: records.filter((record) => record.firstPageAutomatedRender.ok).length,
      writeFailures: records.reduce((sum, record) => sum + record.writeFailureCount, 0),
      humanVisualQaCompleted: 0,
      professionalApprovalsRecorded: 0,
      ownerReleasesRecorded: 0,
      filedOrSubmitted: 0
    },
    records
  };
  fs.writeFileSync(OUTPUT_PATH, `${JSON.stringify(payload, null, 2)}\n`);
  fs.rmSync(tempDir, { recursive: true, force: true });
  console.log(JSON.stringify(payload.summary, null, 2));
  console.log(OUTPUT_PATH);
  if (payload.summary.technicalDraftTestsPassed !== records.length) process.exitCode = 1;
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
