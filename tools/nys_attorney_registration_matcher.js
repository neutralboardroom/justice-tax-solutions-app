'use strict';

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const CURRENT_STATUSES = new Set(['currently registered', 'registered', 'active']);
const BLOCKED_STATUS_TERMS = /suspend|disbar|resign|deceas|incapacit|delinquen|retir|inactive|revok|terminated/i;
const REQUIRED_OFFICIAL_FIELDS = ['registration_number', 'first_name', 'last_name', 'registration_status'];
const OFFICIAL_FIELD_ALIASES = {
  registration_number: ['registration_number', 'registration number'],
  first_name: ['first_name', 'first name'],
  middle_name: ['middle_name', 'middle name'],
  last_name: ['last_name', 'last name'],
  suffix: ['suffix'],
  company_name: ['company_name', 'company name'],
  street_1: ['street_1', 'street 1'],
  street_2: ['street_2', 'street 2'],
  city: ['city'],
  state: ['state'],
  zip: ['zip'],
  zip_plus_four: ['zip_plus_four', 'zip plus four'],
  country: ['country'],
  county: ['county'],
  phone_number: ['phone_number', 'phone number'],
  year_admitted: ['year_admitted', 'year admitted'],
  judicial_department: ['judicial_department', 'judicial department', 'judicial department of admission'],
  law_school: ['law_school', 'law school'],
  registration_status: ['registration_status', 'registration status', 'status'],
  next_registration: ['next_registration', 'next registration']
};

function normalize(value = '') {
  return String(value ?? '').replace(/\s+/g, ' ').trim();
}

function fold(value = '') {
  return normalize(value)
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function canonicalHeader(value = '') {
  return normalize(value).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function tokens(value = '') {
  return fold(value).split(' ').filter(Boolean);
}

function sha256File(filename) {
  return crypto.createHash('sha256').update(fs.readFileSync(filename)).digest('hex');
}

function readQueue(filename) {
  const parsed = JSON.parse(fs.readFileSync(filename, 'utf8'));
  if (!Array.isArray(parsed.candidates)) throw new Error('Queue must contain a candidates array.');
  return parsed;
}

function parseCandidateName(name = '') {
  const parts = tokens(name);
  if (parts.length < 2) return { first: '', middle: [], last: '' };
  return { first: parts[0], middle: parts.slice(1, -1), last: parts.at(-1) };
}

function buildHeaderMap(headers = []) {
  const observed = new Map(headers.map((header, index) => [canonicalHeader(header), index]));
  const map = {};
  for (const [field, aliases] of Object.entries(OFFICIAL_FIELD_ALIASES)) {
    const match = aliases.map(canonicalHeader).find((alias) => observed.has(alias));
    if (match) map[field] = observed.get(match);
  }
  return map;
}

function canonicalizeOfficialRow(row = {}, headerMap = null) {
  if (Array.isArray(row)) {
    const result = {};
    for (const field of Object.keys(OFFICIAL_FIELD_ALIASES)) {
      result[field] = normalize(headerMap && Number.isInteger(headerMap[field]) ? row[headerMap[field]] : '');
    }
    return result;
  }
  const observed = new Map(Object.entries(row).map(([key, value]) => [canonicalHeader(key), value]));
  const result = {};
  for (const [field, aliases] of Object.entries(OFFICIAL_FIELD_ALIASES)) {
    const match = aliases.map(canonicalHeader).find((alias) => observed.has(alias));
    result[field] = normalize(match ? observed.get(match) : '');
  }
  return result;
}

function parseCsvSelected(text, wantedNameKeys = null) {
  let row = [];
  let field = '';
  let quoted = false;
  let headers = null;
  let headerMap = null;
  let totalRows = 0;
  const selectedRows = [];
  const schemaErrors = [];
  const missingFieldCounts = Object.fromEntries(REQUIRED_OFFICIAL_FIELDS.map((fieldName) => [fieldName, 0]));

  function acceptRow(values) {
    if (!headers) {
      headers = values.map(normalize);
      headerMap = buildHeaderMap(headers);
      const missingHeaders = REQUIRED_OFFICIAL_FIELDS.filter((fieldName) => !Number.isInteger(headerMap[fieldName]));
      if (missingHeaders.length) {
        throw new Error(`Official snapshot is missing required column(s): ${missingHeaders.join(', ')}.`);
      }
      return;
    }
    if (!values.some((value) => normalize(value))) return;
    totalRows += 1;
    const canonical = canonicalizeOfficialRow(values, headerMap);
    const missing = REQUIRED_OFFICIAL_FIELDS.filter((fieldName) => !normalize(canonical[fieldName]));
    for (const fieldName of missing) missingFieldCounts[fieldName] += 1;
    if (missing.length && schemaErrors.length < 100) schemaErrors.push({ index: totalRows - 1, missing_fields: missing });
    const key = `${fold(canonical.first_name)}|${fold(canonical.last_name)}`;
    if (!wantedNameKeys || wantedNameKeys.has(key)) selectedRows.push(canonical);
  }

  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    const next = text[index + 1];
    if (quoted) {
      if (character === '"' && next === '"') {
        field += '"';
        index += 1;
      } else if (character === '"') {
        quoted = false;
      } else {
        field += character;
      }
    } else if (character === '"') {
      quoted = true;
    } else if (character === ',') {
      row.push(field);
      field = '';
    } else if (character === '\n') {
      row.push(field.replace(/\r$/, ''));
      acceptRow(row);
      row = [];
      field = '';
    } else {
      field += character;
    }
  }
  if (field || row.length) {
    row.push(field.replace(/\r$/, ''));
    acceptRow(row);
  }
  return { selectedRows, totalRows, schemaErrors, missingFieldCounts, headers, headerMap };
}

function readOfficialRows(filename, queueCandidates = []) {
  const wantedNameKeys = new Set(queueCandidates.map((candidate) => {
    const name = parseCandidateName(candidate.name);
    return `${name.first}|${name.last}`;
  }));
  const raw = fs.readFileSync(filename, 'utf8');
  if (/\.csv$/i.test(filename)) return parseCsvSelected(raw, wantedNameKeys);

  const parsed = JSON.parse(raw);
  const sourceRows = Array.isArray(parsed) ? parsed : parsed.rows || parsed.data || parsed.results || [];
  const selectedRows = [];
  const schemaErrors = [];
  const missingFieldCounts = Object.fromEntries(REQUIRED_OFFICIAL_FIELDS.map((fieldName) => [fieldName, 0]));
  sourceRows.forEach((sourceRow, index) => {
    const row = canonicalizeOfficialRow(sourceRow);
    const missing = REQUIRED_OFFICIAL_FIELDS.filter((fieldName) => !normalize(row[fieldName]));
    for (const fieldName of missing) missingFieldCounts[fieldName] += 1;
    if (missing.length && schemaErrors.length < 100) schemaErrors.push({ index, missing_fields: missing });
    const key = `${fold(row.first_name)}|${fold(row.last_name)}`;
    if (wantedNameKeys.has(key)) selectedRows.push(row);
  });
  return {
    selectedRows,
    totalRows: sourceRows.length,
    schemaErrors,
    missingFieldCounts,
    headers: sourceRows.length ? Object.keys(sourceRows[0]) : [],
    headerMap: null
  };
}

function officialName(row = {}) {
  return normalize([row.first_name, row.middle_name, row.last_name, row.suffix].filter(Boolean).join(' '));
}

function officialStatus(row = {}) {
  return normalize(row.registration_status || row.status).toLowerCase();
}

function isCurrentStatus(row = {}) {
  const status = officialStatus(row);
  return Boolean(status && !BLOCKED_STATUS_TERMS.test(status) && CURRENT_STATUSES.has(status));
}

function candidateLocationHints(candidate = {}) {
  const raw = normalize(candidate.city_or_region || candidate.location_label || '');
  return raw
    .split(/\s+(?:and|or)\s+|[,;/]/i)
    .map(fold)
    .filter(Boolean);
}

function rowLocationValues(row = {}) {
  return [row.city, row.county, row.state, row.company_name].map(fold).filter(Boolean);
}

function middleScore(candidateMiddle, rowMiddle) {
  if (!candidateMiddle.length) return 0;
  const rowTokens = tokens(rowMiddle);
  if (!rowTokens.length) return 0;
  const candidateJoined = candidateMiddle.join(' ');
  const rowJoined = rowTokens.join(' ');
  if (candidateJoined === rowJoined) return 20;
  if (candidateMiddle.length === 1 && rowTokens[0].startsWith(candidateMiddle[0])) return 15;
  if (candidateMiddle.every((item, index) => rowTokens[index] && rowTokens[index].startsWith(item))) return 12;
  return -25;
}

function scoreRow(candidate, row) {
  const name = parseCandidateName(candidate.name);
  const first = fold(row.first_name);
  const last = fold(row.last_name);
  if (!name.first || !name.last || first !== name.first || last !== name.last) return null;

  let score = 100;
  score += middleScore(name.middle, row.middle_name);
  const hints = candidateLocationHints(candidate);
  const rowLocations = rowLocationValues(row);
  if (hints.length && hints.some((hint) => rowLocations.some((value) => value.includes(hint) || hint.includes(value)))) score += 10;
  if (fold(candidate.firm_or_company) && fold(row.company_name) === fold(candidate.firm_or_company)) score += 8;
  return score;
}

function validateOfficialRows(rows) {
  const errors = [];
  rows.forEach((row, index) => {
    const canonical = canonicalizeOfficialRow(row);
    const missing = REQUIRED_OFFICIAL_FIELDS.filter((field) => !normalize(canonical[field]));
    if (missing.length) errors.push({ index, missing_fields: missing });
  });
  return errors;
}

function publicOfficialRecord(row) {
  return {
    registration_number: normalize(row.registration_number),
    name: officialName(row),
    registration_status: normalize(row.registration_status || row.status),
    company_name: normalize(row.company_name),
    city: normalize(row.city),
    state: normalize(row.state),
    zip: normalize(row.zip),
    county: normalize(row.county),
    phone_number: normalize(row.phone_number),
    year_admitted: normalize(row.year_admitted),
    judicial_department: normalize(row.judicial_department),
    law_school: normalize(row.law_school),
    next_registration: normalize(row.next_registration)
  };
}

function matchCandidate(candidate, rows) {
  const scored = rows
    .map((row) => ({ row, score: scoreRow(candidate, row) }))
    .filter((item) => item.score !== null)
    .sort((a, b) => b.score - a.score || normalize(a.row.registration_number).localeCompare(normalize(b.row.registration_number)));

  const current = scored.filter((item) => isCurrentStatus(item.row));
  const blocked = scored.filter((item) => !isCurrentStatus(item.row));
  if (!current.length) {
    return {
      candidate_id: candidate.candidate_id,
      name: candidate.name,
      result: blocked.length ? 'BLOCKED_STATUS_ONLY' : 'NO_CURRENT_OFFICIAL_MATCH',
      publication_status: 'review',
      automatic_publication: false,
      official_match_count: 0,
      blocked_status_rows: blocked.map((item) => publicOfficialRecord(item.row)),
      reason: blocked.length
        ? 'Name-matched official rows exist, but none has an accepted current registration status.'
        : 'No exact first-and-last-name current official row was found.'
    };
  }

  const bestScore = current[0].score;
  const best = current.filter((item) => item.score === bestScore);
  if (best.length !== 1) {
    return {
      candidate_id: candidate.candidate_id,
      name: candidate.name,
      result: 'AMBIGUOUS_CURRENT_MATCH',
      publication_status: 'review',
      automatic_publication: false,
      official_match_count: best.length,
      candidates: best.map((item) => ({ score: item.score, official: publicOfficialRecord(item.row) })),
      reason: 'More than one current official row has the same best deterministic identity score.'
    };
  }

  const winner = best[0];
  const practiceEvidenceAcceptable = /^https:\/\//i.test(normalize(candidate.practice_evidence_url))
    && normalize(candidate.practice_evidence_status) === 'individual-specific-first-party';
  return {
    candidate_id: candidate.candidate_id,
    name: candidate.name,
    result: 'MATCHED_UNIQUE_CURRENT',
    publication_status: 'manual-profile-draft-eligible',
    automatic_publication: false,
    owner_or_staff_review_required: true,
    practice_evidence_acceptable: practiceEvidenceAcceptable,
    official_match_count: 1,
    deterministic_score: winner.score,
    official: publicOfficialRecord(winner.row),
    evidence: {
      official_registration_match: true,
      current_registration_status: true,
      individual_specific_tax_practice_source: practiceEvidenceAcceptable
    },
    reason: practiceEvidenceAcceptable
      ? 'Unique current official row and existing individual-specific tax-practice evidence are both present; manual profile drafting may begin.'
      : 'Unique current official row found, but individual-specific tax-practice evidence must be corrected before drafting.'
  };
}

function run({ queue, official, output, checkedAt, sourceMetadata = null } = {}) {
  if (!queue) throw new Error('--queue is required');
  if (!official) throw new Error('--official is required');
  const queueData = readQueue(queue);
  const officialData = readOfficialRows(official, queueData.candidates);
  if (officialData.schemaErrors.length) {
    const totalErrors = Object.values(officialData.missingFieldCounts).reduce((sum, count) => sum + count, 0);
    const error = new Error(`Official snapshot schema validation failed with ${totalErrors} missing required value(s).`);
    error.details = officialData.schemaErrors;
    error.missingFieldCounts = officialData.missingFieldCounts;
    throw error;
  }

  const matches = queueData.candidates
    .map((candidate) => matchCandidate(candidate, officialData.selectedRows))
    .sort((a, b) => String(a.candidate_id).localeCompare(String(b.candidate_id)));
  const counts = matches.reduce((acc, item) => {
    acc[item.result] = (acc[item.result] || 0) + 1;
    return acc;
  }, {});
  const result = {
    schema: 'jts.nysAttorneyOfficialMatchReceipt.v2',
    version: '0.1.123',
    checked_at: checkedAt || new Date().toISOString(),
    official_source: {
      dataset_id: 'eqw2-r5nb',
      publisher: 'NYS Unified Court System',
      queue_sha256: sha256File(queue),
      snapshot_sha256: sha256File(official),
      snapshot_filename: path.basename(official),
      snapshot_bytes: fs.statSync(official).size,
      snapshot_rows: officialData.totalRows,
      candidate_name_rows_considered: officialData.selectedRows.length,
      required_value_missing_counts: officialData.missingFieldCounts,
      source_metadata: sourceMetadata
    },
    controls: {
      automatic_publication: false,
      manual_review_required: true,
      exact_first_last_name_required: true,
      current_registration_status_required: true,
      individual_specific_tax_practice_evidence_required: true,
      ambiguous_matches_remain_unpublished: true,
      suppressed_or_removed_profiles_must_not_be_restored: true,
      optional_business_location_fields_may_be_blank_in_official_source: true
    },
    queue_rows: queueData.candidates.length,
    result_counts: counts,
    matches
  };
  if (output) fs.writeFileSync(output, `${JSON.stringify(result, null, 2)}\n`);
  return result;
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
  if (typeof out.sourceMetadata === 'string' && fs.existsSync(out.sourceMetadata)) {
    out.sourceMetadata = JSON.parse(fs.readFileSync(out.sourceMetadata, 'utf8'));
  }
  return out;
}

if (require.main === module) {
  try {
    const options = parseArgs(process.argv);
    const result = run(options);
    process.stdout.write(`${JSON.stringify({ queue_rows: result.queue_rows, result_counts: result.result_counts, snapshot_rows: result.official_source.snapshot_rows })}\n`);
  } catch (error) {
    process.stderr.write(`${error.message}\n`);
    process.exit(1);
  }
}

module.exports = {
  CURRENT_STATUSES,
  REQUIRED_OFFICIAL_FIELDS,
  OFFICIAL_FIELD_ALIASES,
  fold,
  canonicalHeader,
  parseCandidateName,
  buildHeaderMap,
  canonicalizeOfficialRow,
  parseCsvSelected,
  readOfficialRows,
  candidateLocationHints,
  middleScore,
  scoreRow,
  validateOfficialRows,
  isCurrentStatus,
  matchCandidate,
  run
};
