'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawnSync } = require('child_process');

const root = path.join(__dirname, '..');
const packagePath = path.join(root, 'package.json');
const lockPath = path.join(root, 'package-lock.json');
const outputDir = path.join(root, 'assets', 'release-evidence');
const sbomPath = path.join(outputDir, 'sbom.cdx.json');
const provenancePath = path.join(outputDir, 'dependency-provenance.json');

function sha256(filePath) {
  return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
}

function hexFromIntegrity(integrity) {
  const match = String(integrity || '').match(/^sha(256|384|512)-(.+)$/i);
  if (!match) return null;
  try {
    return { alg: `SHA-${match[1]}`, content: Buffer.from(match[2], 'base64').toString('hex') };
  } catch {
    return null;
  }
}

function purl(name, version) {
  const encodedName = String(name || '').startsWith('@')
    ? `%40${String(name).slice(1).split('/').map(encodeURIComponent).join('/')}`
    : encodeURIComponent(String(name || ''));
  return `pkg:npm/${encodedName}@${encodeURIComponent(String(version || '0.0.0'))}`;
}

function deterministicUuid(hex) {
  const value = String(hex).padEnd(32, '0').slice(0, 32).split('');
  value[12] = '4';
  value[16] = ['8', '9', 'a', 'b'][parseInt(value[16], 16) % 4];
  const joined = value.join('');
  return `${joined.slice(0, 8)}-${joined.slice(8, 12)}-${joined.slice(12, 16)}-${joined.slice(16, 20)}-${joined.slice(20, 32)}`;
}

function packageNameFromPath(packagePathKey, metadata) {
  if (metadata && metadata.name) return metadata.name;
  const marker = 'node_modules/';
  const index = String(packagePathKey).lastIndexOf(marker);
  if (index < 0) return '';
  return String(packagePathKey).slice(index + marker.length);
}

function npmVersion() {
  const result = spawnSync(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['--version'], { cwd: root, encoding: 'utf8' });
  return result.status === 0 ? String(result.stdout || '').trim() : 'unknown';
}

function sameJson(left, right) {
  return JSON.stringify(left || {}) === JSON.stringify(right || {});
}

function npmAudit({ previousEvidence = null, currentGraph = null } = {}) {
  const result = spawnSync(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['audit', '--json', '--audit-level=moderate'], {
    cwd: root,
    encoding: 'utf8',
    maxBuffer: 20 * 1024 * 1024
  });
  let parsed = null;
  try { parsed = JSON.parse(result.stdout || '{}'); } catch {}
  if (!parsed || !parsed.metadata || !parsed.metadata.vulnerabilities) {
    const allowFallback = process.env.ALLOW_VERIFIED_AUDIT_FALLBACK === 'true';
    const previousAudit = previousEvidence && previousEvidence.npm_audit;
    const graphMatches = Boolean(previousEvidence && currentGraph
      && Number(previousEvidence.component_count || 0) === Number(currentGraph.component_count || 0)
      && sameJson(previousEvidence.requested_dependencies, currentGraph.requested_dependencies)
      && sameJson(previousEvidence.requested_development_dependencies, currentGraph.requested_development_dependencies)
      && sameJson(previousEvidence.resolved_direct_dependency_versions, currentGraph.resolved_direct_dependency_versions)
      && sameJson(previousEvidence.resolved_development_dependency_versions, currentGraph.resolved_development_dependency_versions));
    const priorWasClean = Boolean(previousAudit
      && previousAudit.status === 'passed_zero_reported_vulnerabilities'
      && Number((previousAudit.vulnerabilities || {}).total || 0) === 0);
    if (!allowFallback || !graphMatches || !priorWasClean) {
      throw new Error(`Unable to create npm audit evidence. ${String(result.stderr || '').trim()}`);
    }
    return {
      ...previousAudit,
      source: 'verified_previous_snapshot_same_dependency_graph',
      previous_snapshot_generated_at: previousEvidence.generated_at || '',
      registry_recheck_pending: true,
      registry_error: String(result.stderr || 'npm audit endpoint unavailable').trim().slice(0, 1000),
      exit_status: result.status
    };
  }
  const vulnerabilities = parsed.metadata.vulnerabilities;
  return {
    status: Object.values(vulnerabilities).every((value) => Number(value || 0) === 0) ? 'passed_zero_reported_vulnerabilities' : 'reported_vulnerabilities_present',
    source: 'live_npm_audit',
    audit_level: 'moderate',
    vulnerabilities,
    dependencies: parsed.metadata.dependencies || {},
    registry_recheck_pending: false,
    exit_status: result.status
  };
}

function build() {
  const pkg = JSON.parse(fs.readFileSync(packagePath, 'utf8'));
  const lock = JSON.parse(fs.readFileSync(lockPath, 'utf8'));
  const lockHash = sha256(lockPath);
  const packageHash = sha256(packagePath);
  const components = [];
  const packageEntries = Object.entries(lock.packages || {}).filter(([key, value]) => key && value && value.version);

  for (const [packageKey, metadata] of packageEntries) {
    const name = packageNameFromPath(packageKey, metadata);
    if (!name) continue;
    const version = String(metadata.version);
    const component = {
      type: 'library',
      'bom-ref': `${purl(name, version)}?path=${encodeURIComponent(packageKey)}`,
      name,
      version,
      purl: purl(name, version),
      scope: metadata.dev ? 'optional' : 'required',
      properties: [
        { name: 'justice-tax-solutions:package-lock-path', value: packageKey },
        { name: 'justice-tax-solutions:development-only', value: String(Boolean(metadata.dev)) },
        { name: 'justice-tax-solutions:optional', value: String(Boolean(metadata.optional)) }
      ]
    };
    const hash = hexFromIntegrity(metadata.integrity);
    if (hash) component.hashes = [hash];
    components.push(component);
  }
  components.sort((a, b) => a['bom-ref'].localeCompare(b['bom-ref']));

  const rootLock = (lock.packages || {})[''] || {};
  const directNames = Object.keys(pkg.dependencies || {}).sort();
  const devNames = Object.keys(pkg.devDependencies || {}).sort();
  const directDependencyRefs = components
    .filter((component) => directNames.includes(component.name) && component.properties.some((item) => item.name.endsWith('package-lock-path') && item.value === `node_modules/${component.name}`))
    .map((component) => component['bom-ref']);
  const devDependencyRefs = components
    .filter((component) => devNames.includes(component.name) && component.properties.some((item) => item.name.endsWith('package-lock-path') && item.value === `node_modules/${component.name}`))
    .map((component) => component['bom-ref']);

  const generatedAt = new Date().toISOString();
  const appRef = purl(pkg.name, pkg.version);
  const sbom = {
    bomFormat: 'CycloneDX',
    specVersion: '1.6',
    serialNumber: `urn:uuid:${deterministicUuid(lockHash)}`,
    version: 1,
    metadata: {
      timestamp: generatedAt,
      tools: {
        components: [{ type: 'application', name: 'Justice Tax Solutions dependency-evidence builder', version: pkg.version }]
      },
      component: {
        type: 'application',
        'bom-ref': appRef,
        name: pkg.name,
        version: pkg.version,
        purl: appRef,
        hashes: [
          { alg: 'SHA-256', content: packageHash },
          { alg: 'SHA-256', content: lockHash }
        ]
      },
      properties: [
        { name: 'justice-tax-solutions:node-runtime', value: process.version },
        { name: 'justice-tax-solutions:npm-runtime', value: npmVersion() }
      ]
    },
    components,
    dependencies: [
      { ref: appRef, dependsOn: [...directDependencyRefs, ...devDependencyRefs].sort() }
    ]
  };

  const packageNames = new Set(components.map((component) => component.name));
  const resolvedVersions = Object.fromEntries(
    components
      .filter((component) => component.properties.some((item) => item.name.endsWith('package-lock-path') && item.value === `node_modules/${component.name}`))
      .map((component) => [component.name, component.version])
  );
  let previousEvidence = null;
  try { previousEvidence = JSON.parse(fs.readFileSync(provenancePath, 'utf8')); } catch {}
  const currentGraph = {
    component_count: components.length,
    requested_dependencies: rootLock.dependencies || pkg.dependencies || {},
    requested_development_dependencies: rootLock.devDependencies || pkg.devDependencies || {},
    resolved_direct_dependency_versions: Object.fromEntries(directNames.map((name) => [name, resolvedVersions[name] || null])),
    resolved_development_dependency_versions: Object.fromEntries(devNames.map((name) => [name, resolvedVersions[name] || null]))
  };
  const audit = npmAudit({ previousEvidence, currentGraph });

  const provenance = {
    schema_version: '1.0.0',
    application: pkg.name,
    version: pkg.version,
    generated_at: generatedAt,
    node_runtime: process.version,
    npm_runtime: npmVersion(),
    package_lock_sha256: lockHash,
    package_json_sha256: packageHash,
    lockfile_version: lock.lockfileVersion,
    component_count: components.length,
    direct_dependency_count: directNames.length,
    development_dependency_count: devNames.length,
    requested_dependencies: rootLock.dependencies || pkg.dependencies || {},
    requested_development_dependencies: rootLock.devDependencies || pkg.devDependencies || {},
    resolved_direct_dependency_versions: Object.fromEntries(directNames.map((name) => [name, resolvedVersions[name] || null])),
    resolved_development_dependency_versions: Object.fromEntries(devNames.map((name) => [name, resolvedVersions[name] || null])),
    npm_audit: audit,
    modernization_checks: {
      multer_legacy_1x_absent: !components.some((component) => component.name === 'multer' && /^1\./.test(component.version)),
      multer_resolved_version: resolvedVersions.multer || null,
      pdfkit_resolved_version: resolvedVersions.pdfkit || null,
      unsupported_jpeg_exif_absent: !packageNames.has('jpeg-exif')
    },
    sbom: {
      format: 'CycloneDX',
      spec_version: '1.6',
      relative_path: 'assets/release-evidence/sbom.cdx.json',
      serial_number: sbom.serialNumber
    },
    release_boundary: 'This evidence records the exact packaged dependency graph and npm audit snapshot. It does not prove production deployment, vendor approval, operating controls, or future vulnerability status.'
  };

  fs.mkdirSync(outputDir, { recursive: true });
  fs.writeFileSync(sbomPath, `${JSON.stringify(sbom, null, 2)}\n`);
  fs.writeFileSync(provenancePath, `${JSON.stringify(provenance, null, 2)}\n`);
  process.stdout.write(`Dependency evidence created for ${pkg.name} v${pkg.version}: ${components.length} components, npm audit ${audit.status}.\n`);
}

build();
