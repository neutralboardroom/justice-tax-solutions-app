const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { PDFDocument } = require('pdf-lib');

const VERSION = '0.1.84';
function sha256(buffer) { return crypto.createHash('sha256').update(buffer).digest('hex'); }
function hasXfa(buffer) { const text = buffer.toString('latin1'); return /\/XFA\b|<xdp:xdp\b|http:\/\/ns\.adobe\.com\/xfa\//i.test(text); }
function hasAcroForm(buffer) { return /\/AcroForm\b/.test(buffer.toString('latin1')); }
async function inspectPdf(filePath) {
  const buffer = fs.readFileSync(filePath);
  let pageCount = 0; let loadError = '';
  try { const pdf = await PDFDocument.load(buffer, { ignoreEncryption: false, updateMetadata: false }); pageCount = pdf.getPageCount(); } catch (error) { loadError = error.message; }
  const xfa = hasXfa(buffer);
  return { path: filePath, name: path.basename(filePath), sha256: sha256(buffer), size_bytes: buffer.length, page_count: pageCount, xfa_detected: xfa, acroform_detected: hasAcroForm(buffer), load_error: loadError, automated_population_allowed: !xfa && !loadError, release_rule: xfa ? 'professional_assisted_manual_or_approved_xfa_sdk_only' : (loadError ? 'blocked_manual_review' : 'standard_controlled_pdf_workflow'), visual_qa_required: true };
}
async function inventory(rootDir) {
  const files=[];
  function walk(dir) { for (const entry of fs.readdirSync(dir,{withFileTypes:true})) { const full=path.join(dir,entry.name); if(entry.isDirectory()) walk(full); else if(/\.pdf$/i.test(entry.name)) files.push(full); } }
  walk(rootDir);
  const records=[]; for (const file of files) records.push(await inspectPdf(file));
  return { version: VERSION, total_pdfs: records.length, xfa_count: records.filter(r=>r.xfa_detected).length, blocked_count: records.filter(r=>!r.automated_population_allowed).length, records, sdk_evaluation: { required_capabilities: ['preserve XFA datasets and templates','render dynamic XFA consistently','populate without flattening or field loss','server-side Linux support','commercial redistribution terms','security update policy','page-image regression support'], current_decision: 'No commercial SDK is approved in source. XFA forms remain professional-assisted and blocked from unattended paid release.' } };
}
module.exports = { VERSION, hasXfa, hasAcroForm, inspectPdf, inventory };
