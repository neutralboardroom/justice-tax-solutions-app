'use strict';

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const matcher = require('./nys_attorney_registration_matcher');

const FIELDS = [
  'registration_number', 'first_name', 'middle_name', 'last_name', 'suffix', 'company_name',
  'street_1', 'street_2', 'city', 'state', 'zip', 'zip_plus_four', 'country', 'county',
  'phone_number', 'year_admitted', 'judicial_department', 'law_school', 'registration_status',
  'next_registration'
];

function csvCell(value = '') {
  const text = String(value ?? '');
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function sha256File(filename) {
  return crypto.createHash('sha256').update(fs.readFileSync(filename)).digest('hex');
}

function run({ queue, official, output, metadataOutput, generatedAt } = {}) {
  if (!queue) throw new Error('--queue is required');
  if (!official) throw new Error('--official is required');
  if (!output) throw new Error('--output is required');
  const queueData = JSON.parse(fs.readFileSync(queue, 'utf8'));
  const officialData = matcher.readOfficialRows(official, queueData.candidates || []);
  if (officialData.schemaErrors.length) throw new Error('Official snapshot has missing required identity or status values.');
  const rows = [...officialData.selectedRows].sort((left, right) =>
    String(left.registration_number).localeCompare(String(right.registration_number))
  );
  const csv = [FIELDS.join(','), ...rows.map((row) => FIELDS.map((field) => csvCell(row[field])).join(','))].join('\n') + '\n';
  fs.writeFileSync(output, csv);
  const metadata = {
    schema: 'jts.nysAttorneyNameMatchSubsetReceipt.v1',
    version: '0.1.123',
    generated_at: generatedAt || new Date().toISOString(),
    dataset_id: 'eqw2-r5nb',
    publisher: 'NYS Unified Court System',
    full_snapshot: {
      filename: path.basename(official),
      sha256: sha256File(official),
      size_bytes: fs.statSync(official).size,
      rows: officialData.totalRows
    },
    queue: {
      filename: path.basename(queue),
      sha256: sha256File(queue),
      candidates: (queueData.candidates || []).length
    },
    retained_subset: {
      filename: path.basename(output),
      sha256: sha256File(output),
      size_bytes: fs.statSync(output).size,
      rows: rows.length,
      selection_rule: 'all official rows whose normalized first and last names exactly equal at least one queued candidate'
    },
    controls: {
      public_directory_mutated: false,
      automatic_publication: false,
      subset_is_not_a_complete_official_dataset: true
    }
  };
  if (metadataOutput) fs.writeFileSync(metadataOutput, `${JSON.stringify(metadata, null, 2)}\n`);
  return metadata;
}

function parseArgs(argv) {
  const out = {};
  for (let index = 2; index < argv.length; index += 1) {
    const key = argv[index];
    if (!key.startsWith('--')) continue;
    const name = key.slice(2).replace(/-([a-z])/g, (_, char) => char.toUpperCase());
    const value = argv[index + 1] && !argv[index + 1].startsWith('--') ? argv[++index] : true;
    out[name] = value;
  }
  return out;
}

if (require.main === module) {
  try {
    const result = run(parseArgs(process.argv));
    process.stdout.write(`${JSON.stringify(result.retained_subset)}\n`);
  } catch (error) {
    process.stderr.write(`${error.message}\n`);
    process.exit(1);
  }
}

module.exports = { FIELDS, csvCell, run };
