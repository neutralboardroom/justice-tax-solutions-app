'use strict';

const fs = require('fs');
const path = require('path');

const EVIDENCE_DIR = path.join(__dirname, '..', 'assets', 'release-evidence');
const PROVENANCE_PATH = path.join(EVIDENCE_DIR, 'dependency-provenance.json');
const SBOM_PATH = path.join(EVIDENCE_DIR, 'sbom.cdx.json');

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

function dependencyEvidenceSummary() {
  const provenance = readJson(PROVENANCE_PATH);
  return {
    schema_version: provenance.schema_version,
    application: provenance.application,
    version: provenance.version,
    generated_at: provenance.generated_at,
    node_runtime: provenance.node_runtime,
    npm_runtime: provenance.npm_runtime,
    package_lock_sha256: provenance.package_lock_sha256,
    package_json_sha256: provenance.package_json_sha256,
    component_count: provenance.component_count,
    direct_dependency_count: provenance.direct_dependency_count,
    development_dependency_count: provenance.development_dependency_count,
    npm_audit: provenance.npm_audit,
    modernization_checks: provenance.modernization_checks,
    sbom: provenance.sbom
  };
}

function dependencySbom() {
  return readJson(SBOM_PATH);
}

module.exports = {
  EVIDENCE_DIR,
  PROVENANCE_PATH,
  SBOM_PATH,
  dependencyEvidenceSummary,
  dependencySbom
};
