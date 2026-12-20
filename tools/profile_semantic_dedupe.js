'use strict';
const fs = require('fs');

function fold(v = '') {
  return String(v).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

const CREDENTIALS = new Set(['cpa', 'jd', 'j.d', 'llm', 'll.m', 'esq', 'esquire', 'ea', 'mst', 'mba', 'phd']);

function tokens(v = '') {
  return fold(v)
    .replace(/\bj\s*\.?\s*d\b/g, ' ')
    .replace(/\bll\s*\.?\s*m\b/g, ' ')
    .replace(/[“”‘’'".,()\[\]{}]/g, ' ')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .filter((x) => !CREDENTIALS.has(x));
}

function normalizedName(v = '') {
  return tokens(v).join(' ');
}

function semanticNameKey(v = '') {
  const t = tokens(v);
  if (t.length < 2) return t.join(' ');
  const suffix = /^(jr|sr|ii|iii|iv|v)$/.test(t[t.length - 1]) ? t.pop() : '';
  const key = `${t[0]} ${t[t.length - 1]}`;
  return suffix ? `${key} ${suffix}` : key;
}

function normalizedFirm(v = '') {
  return tokens(v)
    .filter((x) => !['llc', 'llp', 'pllc', 'pc', 'inc', 'company', 'group'].includes(x))
    .join(' ');
}

function evaluateCandidates(directory, candidates) {
  const profiles = Array.isArray(directory) ? directory : (directory.profiles || []);
  const exact = new Map();
  const semantic = new Map();

  for (const p of profiles) {
    const e = normalizedName(p.name);
    const s = semanticNameKey(p.name);
    if (e) exact.set(e, p);
    if (s) {
      if (!semantic.has(s)) semantic.set(s, []);
      semantic.get(s).push(p);
    }
  }

  const accepted = [];
  const rejected = [];
  for (const c of candidates) {
    const e = normalizedName(c.name);
    const s = semanticNameKey(c.name);
    const firm = normalizedFirm(c.firm_name || c.firmName || '');
    let match = exact.get(e) || null;

    if (!match && semantic.has(s)) {
      match = semantic.get(s).find((p) => {
        if (!firm) return true;
        return normalizedFirm(p.firm_name || p.name || '') === firm;
      }) || semantic.get(s)[0];
    }

    if (match) {
      rejected.push({
        candidate_slug: c.slug,
        candidate_name: c.name,
        decision: 'REJECT_DUPLICATE',
        matched_slug: match.slug,
        matched_name: match.name,
        normalized_name: e,
        semantic_name_key: s
      });
    } else {
      accepted.push({ ...c, decision: 'ACCEPT_UNIQUE', normalized_name: e, semantic_name_key: s });
      exact.set(e, c);
      if (!semantic.has(s)) semantic.set(s, []);
      semantic.get(s).push(c);
    }
  }

  return {
    accepted,
    rejected,
    counts: {
      candidates: candidates.length,
      accepted: accepted.length,
      rejected_duplicates: rejected.length
    }
  };
}

if (require.main === module) {
  const args = process.argv.slice(2);
  const d = args.indexOf('--directory');
  const c = args.indexOf('--candidates');
  const o = args.indexOf('--output');
  if (d < 0 || c < 0) throw new Error('Use --directory FILE --candidates FILE [--output FILE]');
  const directory = JSON.parse(fs.readFileSync(args[d + 1], 'utf8'));
  const raw = JSON.parse(fs.readFileSync(args[c + 1], 'utf8'));
  const result = evaluateCandidates(directory, raw.candidates || raw);
  const text = `${JSON.stringify(result, null, 2)}\n`;
  if (o >= 0) fs.writeFileSync(args[o + 1], text);
  else process.stdout.write(text);
  if (result.rejected.length) process.exitCode = 2;
}

module.exports = { fold, tokens, normalizedName, semanticNameKey, normalizedFirm, evaluateCandidates };
