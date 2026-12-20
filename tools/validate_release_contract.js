#!/usr/bin/env node
'use strict';
const fs=require('fs'),path=require('path'),crypto=require('crypto'),cp=require('child_process');
function readJson(p){return JSON.parse(fs.readFileSync(p,'utf8'));}
function sha(p){return crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');}
function walk(root){const out=[];for(const name of fs.readdirSync(root).sort()){const p=path.join(root,name),s=fs.statSync(p);if(s.isDirectory())out.push(...walk(p));else out.push(p);}return out;}
function validateRoot(root,{requireManifest=false}={}){
  const issues=[];const add=(code,message)=>issues.push({code,message});
  const pkg=readJson(path.join(root,'package.json')),version=pkg.version,lock=readJson(path.join(root,'package-lock.json'));
  if(lock.version!==version||lock.packages?.['']?.version!==version)add('VERSION_LOCK','package-lock version does not match package.json');
  const directory=readJson(path.join(root,'assets/professional-directory.json'));
  const links=readJson(path.join(root,'assets/professional-firm-links.json'));
  const plan=readJson(path.join(root,`assets/profile-ingestion/profile-evidence-backfill-plan-v${version}.json`));
  const status=readJson(path.join(root,`docs/v${version}-release-status.json`));
  const dual=readJson(path.join(root,`docs/v${version}-product-and-prompt-dual-improvement-report.json`));
  const learning=readJson(path.join(root,`docs/v${version}-cross-version-learning-ledger.json`));
  const registry=readJson(path.join(root,'assets/tax-case-readiness-snapshot-sources.json'));
  for(const [label,v] of [['directory',directory.version],['links',links.version],['plan',plan.version],['status',status.version],['dual',dual.product?.version],['learning',learning.product?.current_version],['readiness adapter registry',registry.version]])if(v!==version)add('VERSION_MISMATCH',`${label} version ${v} does not match ${version}`);
  const individuals=directory.profiles.filter(x=>x.profile_type==='individual').length;
  const firms=directory.profiles.filter(x=>x.profile_type==='firm').length;
  const profiles=directory.profiles.length,relationships=links.links.length;
  const classified=plan.summary.profiles_already_classified,queued=plan.summary.profiles_needing_backfill;
  const expected=status.directory_counts||{};
  for(const [k,a] of Object.entries({individuals,firms,profiles,relationships,fully_classified_profiles:classified,profiles_needing_backfill:queued}))if(expected[k]!==a)add('COUNT_MISMATCH',`${k}: status=${expected[k]} actual=${a}`);
  if(classified+queued!==profiles)add('BACKFILL_RECONCILIATION',`classified ${classified} + queued ${queued} != profiles ${profiles}`);
  if(!dual.dual_track_gate?.product_platform_track_passed||!dual.dual_track_gate?.builder_prompt_system_track_passed||!dual.dual_track_gate?.ordinary_material_release_authorized)add('DUAL_GATE','dual-track release gate is not fully passed');
  if(!dual.hard_constraints_preserved)add('HARD_CONSTRAINTS','dual report does not preserve hard constraints');
  if(!Array.isArray(dual.product_platform_improvements)||!dual.product_platform_improvements.length)add('PRODUCT_TRACK','product track has no material improvement');
  if(!Array.isArray(dual.builder_prompt_system_improvements)||!dual.builder_prompt_system_improvements.length)add('PROMPT_TRACK','builder/prompt track has no material improvement');
  if(!Array.isArray(learning.lessons)||learning.lessons.length<1)add('LEARNING','cross-version learning ledger is empty');
  if(!Array.isArray(registry.supported_local_packet_adapters)||registry.supported_local_packet_adapters.length<22)add('ADAPTER_REGISTRY','fewer than twenty-two supported local packet adapters recorded');
  for(const schema of ['jts.taxIssueChronologySourceTrail.v1','jts.taxProfessionalReviewFollowUpLog.v1','jts.taxContactCommunicationLog.v1','jts.taxSourceQuestionCrossReference.v1','jts.taxRecordRequestFollowUpPlanner.v1','jts.taxFilingPaymentProofPacket.v1','jts.taxDateFollowUpTimeline.v1','jts.taxProfessionalConsultation.v1','jts.taxActionFilePreparationCheck.v1','jts.taxRecordReceiptReviewLog.v1','jts.taxAmountReconciliation.v1','jts.taxActionFileComparison.v1','jts.taxRecordsReadiness.v1','jts.taxNoticeResponsePlanner.v1','jts.priorReturnReviewPacket.v1','jts.taxCaseReadinessSnapshotExport.v1'])if(!registry.supported_local_packet_adapters.includes(schema))add('ADAPTER_REGISTRY',`missing required adapter ${schema}`);
  if(registry.adapter_controls?.prefill_only!==true||registry.adapter_controls?.automatic_snapshot_creation!==false||registry.controls?.network_requests!==0)add('ADAPTER_CONTROLS','local packet adapters do not preserve prefill-only, no-auto-create, device-only controls');
  const required=[
    `docs/v${version}-next-version-improvement-list.md`,
    `docs/Justice_Tax_Solutions_Continuation_After_v${version}.txt`,
    `docs/Justice_Tax_Solutions_Product_Specific_Builder_Prompt_v${version}.txt`,
    `docs/v${version}-continuous-self-improvement-and-innovation-plan.json`,
    `docs/v${version}-product-and-prompt-dual-improvement-report.json`,
    `docs/v${version}-cross-version-learning-ledger.json`,
    `docs/v${version}-constituent-test-results.json`,
    `assets/profile-ingestion/profile-evidence-backfill-batch-v${version}.json`,
    `tests/profile-evidence-backfill-v${version}.test.js`,
    `tests/release-contract-validator-v${version}.test.js`,
    `tests/tax-case-readiness-packet-adapters-v${version}.test.js`,
    `tests/release-acceptance-runner-v${version}.test.js`,
    `tests/release-acceptance-summary-v${version}.test.js`,
    `tests/release-acceptance-comparison-v${version}.test.js`,
    'tools/run_release_acceptance.py',
    'tools/summarize_release_acceptance.py',
    'tools/compare_release_acceptance.py',
    'tools/validate_v14_release_identity.py',
    'tools/seal_v14_release_identity.py',
    'tools/validate_v14_binding_lock.py',
    'tools/validate_current_release_references.py',
    'tools/validate_release_evidence_closure.py',
    'tools/validate_schema_registry_closure.py',
    'tools/validate_adapter_policy_closure.py',
    `docs/v${version}-adapter-policy-closure-index.json`,
    `tests/adapter-policy-closure-v${version}.test.js`,
    `docs/v${version}-schema-registry-closure-index.json`,
    `tests/schema-registry-closure-v${version}.test.js`,
    `docs/v${version}-release-evidence-closure.json`,
    `tests/release-evidence-closure-v${version}.test.js`,
    `docs/v${version}-current-release-reference-index.json`,
    `tests/current-release-reference-validator-v${version}.test.js`,
    'ARTIFACT_BINDING_AND_MODE_RECEIPT.json',
    'OWNER_RECEIPT.txt',
    'RELEASE_PAYLOAD_INVENTORY_SHA256.txt',
    `tests/v14-release-identity-v${version}.test.js`,
    `tests/v14-release-identity-seal-v${version}.test.js`,
    `tests/v14-binding-lock-v${version}.test.js`
  ];
  for(const rel of required)if(!fs.existsSync(path.join(root,rel)))add('MISSING_EVIDENCE',rel);
  const acceptanceRunnerSource=fs.readFileSync(path.join(root,'tools/run_release_acceptance.py'),'utf8');
  if(!acceptanceRunnerSource.includes('--summary')||!acceptanceRunnerSource.includes('render_summary'))add('ACCEPTANCE_SUMMARY','acceptance runner does not generate human-readable summaries');
  const summarySource=fs.readFileSync(path.join(root,'tools/summarize_release_acceptance.py'),'utf8');
  if(!summarySource.includes('Source of truth: the corresponding machine-readable JSON acceptance receipt.'))add('ACCEPTANCE_SUMMARY','human-readable summary does not preserve JSON source-of-truth boundary');
  const comparisonSource=fs.readFileSync(path.join(root,'tools/compare_release_acceptance.py'),'utf8');
  if(!comparisonSource.includes('json_receipts_remain_source_of_truth')||!comparisonSource.includes('deployment_claimed'))add('ACCEPTANCE_COMPARISON','cross-receipt comparator does not preserve evidence and deployment boundaries');

  const refResult=cp.spawnSync('python3',[path.join(root,'tools/validate_current_release_references.py'),'--root',root],{encoding:'utf8'});
  if(refResult.status!==0){let detail=refResult.stdout||refResult.stderr||'current-release reference validation failed';add('CURRENT_RELEASE_REFERENCES',detail.trim());}
  const referenceSource=fs.readFileSync(path.join(root,'tools/validate_current_release_references.py'),'utf8');
  if(!referenceSource.includes('unapproved predecessor token')||!referenceSource.includes('binding predecessor SHA-256 mismatch'))add('CURRENT_RELEASE_REFERENCES','fail-closed current-release reference validation is incomplete');

  const closureResult=cp.spawnSync('python3',[path.join(root,'tools/validate_release_evidence_closure.py'),'--root',root],{encoding:'utf8'});
  if(closureResult.status!==0){let detail=closureResult.stdout||closureResult.stderr||'release evidence closure validation failed';add('RELEASE_EVIDENCE_CLOSURE',detail.trim());}
  const closureSource=fs.readFileSync(path.join(root,'tools/validate_release_evidence_closure.py'),'utf8');
  if(!closureSource.includes('release evidence closure mismatch')||!closureSource.includes('deployment_claimed'))add('RELEASE_EVIDENCE_CLOSURE','fail-closed evidence closure is incomplete');

  const schemaClosureResult=cp.spawnSync('python3',[path.join(root,'tools/validate_schema_registry_closure.py'),'--root',root],{encoding:'utf8'});
  if(schemaClosureResult.status!==0)add('SCHEMA_REGISTRY_CLOSURE',(schemaClosureResult.stdout||schemaClosureResult.stderr||'schema registry closure failed').trim());
  const schemaClosureSource=fs.readFileSync(path.join(root,'tools/validate_schema_registry_closure.py'),'utf8');
  if(!schemaClosureSource.includes('schema registry closure mismatch')||!schemaClosureSource.includes('deployment boundary mismatch'))add('SCHEMA_REGISTRY_CLOSURE','fail-closed schema-registry closure is incomplete');

  const policyClosureResult=cp.spawnSync('python3',[path.join(root,'tools/validate_adapter_policy_closure.py'),'--root',root],{encoding:'utf8'});
  if(policyClosureResult.status!==0)add('ADAPTER_POLICY_CLOSURE',(policyClosureResult.stdout||policyClosureResult.stderr||'adapter policy closure failed').trim());
  const bindingLockSource=fs.readFileSync(path.join(root,'tools/validate_v14_binding_lock.py'),'utf8');
  if(!bindingLockSource.includes('binding lock mismatch')||!bindingLockSource.includes('current V22 authority drift'))add('V22_BINDING_LOCK','cryptographic binding-lock validation is missing');

  const sealSource=fs.readFileSync(path.join(root,'tools/seal_v14_release_identity.py'),'utf8');
  if(!sealSource.includes('atomic_write')||!sealSource.includes('stale or mismatched inventory'))add('V14_IDENTITY_SEAL','atomic V14 identity sealing/fail-closed stale-inventory protection is missing');

  const binding=readJson(path.join(root,'ARTIFACT_BINDING_AND_MODE_RECEIPT.json'));
  if(binding.selected_operating_mode!=='MODE_B_EXISTING_CHAT_PACKET_ONLY'||binding.v14_packet?.sha256!=='fce42ce0927748f94189692ef5b3bf8e0fe9f8d12273287f03a68eb7bccdad6f'||binding.current_authority_packet?.sha256!=='45604d5b445cb412bb691b3eb7b54338901dad7e66626a38c20452a08b741ee8')add('V22_BINDING','artifact binding or V14/V22 authority mismatch');
  const ownerReceipt=fs.readFileSync(path.join(root,'OWNER_RECEIPT.txt'),'utf8');
  if(!ownerReceipt.includes('FINAL_DELIVERY_ZIP_IDENTITY: REPORTED_AFTER_PACKAGING'))add('V14_OWNER_RECEIPT','owner receipt lacks non-self-referential final identity marker');
  const payloadInventory=fs.readFileSync(path.join(root,'RELEASE_PAYLOAD_INVENTORY_SHA256.txt'),'utf8');
  if(!payloadInventory.includes('  package.json'))add('V14_PAYLOAD_INVENTORY','release payload inventory is missing package.json');
  if(pkg.scripts?.[`test:release-${version}`]===undefined)add('MISSING_RELEASE_SCRIPT',`package.json test:release-${version}`);
  const manifestPath=path.join(root,`docs/v${version}-release-manifest.json`);
  if(requireManifest||fs.existsSync(manifestPath)){
    if(!fs.existsSync(manifestPath))add('MISSING_MANIFEST',path.basename(manifestPath));
    else{
      const m=readJson(manifestPath),entries=m.files||m.entries||[];if(m.version!==version)add('MANIFEST_VERSION','manifest version mismatch');
      const self=`docs/v${version}-release-manifest.json`;if(entries.some(x=>x.path===self))add('MANIFEST_SELF_REFERENCE','manifest includes itself');
      for(const e of entries){const p=path.join(root,e.path);if(!fs.existsSync(p)){add('MANIFEST_MISSING_FILE',e.path);continue;}if(e.sha256!==sha(p))add('MANIFEST_HASH',e.path);if(e.size_bytes!==fs.statSync(p).size)add('MANIFEST_SIZE',e.path);}
      const actual=walk(root).map(p=>path.relative(root,p).split(path.sep).join('/')).filter(x=>x!==self).sort(),listed=entries.map(x=>x.path).sort();if(JSON.stringify(actual)!==JSON.stringify(listed))add('MANIFEST_COVERAGE','manifest does not exactly cover the source tree excluding itself');
    }
  }
  return{ok:issues.length===0,version,counts:{individuals,firms,profiles,relationships,classified,queued},require_manifest:requireManifest,issues};
}
function parse(argv){const o={root:process.cwd(),requireManifest:false};for(let i=2;i<argv.length;i++){if(argv[i]==='--root')o.root=argv[++i];else if(argv[i]==='--require-manifest')o.requireManifest=true;}return o;}
if(require.main===module){const o=parse(process.argv),r=validateRoot(path.resolve(o.root),{requireManifest:o.requireManifest});process.stdout.write(JSON.stringify(r,null,2)+'\n');if(!r.ok)process.exit(1);}module.exports={validateRoot};
