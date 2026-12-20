#!/usr/bin/env python3
from __future__ import annotations
import argparse, hashlib, json, re, sys
from pathlib import Path
sys.dont_write_bytecode = True

VERSION='0.1.142'
PRODUCT='justice-tax-solutions'
REPO='neutralboardroom/justice-tax-solutions-app'
ZERO40='0'*40
PACKET_SHA='45604d5b445cb412bb691b3eb7b54338901dad7e66626a38c20452a08b741ee8'
BASE_SHA='24e5cfd9510f62a77b5b7f77bffc889f76cf2575f82a3379745408544b128253'

def load(path: Path): return json.loads(path.read_text())
def sha(path: Path): return hashlib.sha256(path.read_bytes()).hexdigest()

def main():
    ap=argparse.ArgumentParser(); ap.add_argument('--root',type=Path,default=Path('.')); args=ap.parse_args(); root=args.root.resolve(); issues=[]
    pkg=load(root/'package.json')
    if pkg.get('version') != VERSION: issues.append('package version must be '+VERSION)
    lock=load(root/'package-lock.json')
    if lock.get('version') != VERSION or lock.get('packages',{}).get('',{}).get('version') != VERSION: issues.append('lockfile version carriers must match')
    bind=load(root/'V22_ARTIFACT_BINDING_AND_ROUTING_RECEIPT.json')
    if bind.get('authorityPacket',{}).get('sha256') != PACKET_SHA: issues.append('V22 packet identity mismatch')
    if bind.get('selectedAuthoritativeBase',{}).get('sha256') != BASE_SHA: issues.append('exact predecessor identity mismatch')
    if bind.get('releaseCommit') != ZERO40 or bind.get('releaseCommitState') != 'UNCOMMITTED_SOURCE_ARTIFACT': issues.append('uncommitted source identity must remain explicit')
    if bind.get('stagingClaimed') is not False or bind.get('productionClaimed') is not False: issues.append('binding receipt overclaims deployment')
    auth=load(root/'PRODUCTION_AUTHORIZATION.json')
    if auth.get('status') != 'DRAFT' or auth.get('conditions',{}).get('exactVersion') != VERSION or auth.get('conditions',{}).get('exactCommit') != ZERO40: issues.append('production authorization must be exact and inactive')
    gate=load(root/'RELEASE_GATE_SUMMARY.json')
    expected={'identity','product','user_data','revenue','ai','operations','quality','staging','authorization','production'}
    if set(gate.get('gates',{})) != expected: issues.append('release gate matrix must contain all ten V22 gates')
    if gate.get('overallState') != 'CLOSED_BY_GATE': issues.append('release gate summary must remain closed before staging and authorization')
    if gate.get('gates',{}).get('product',{}).get('state') != 'PASS': issues.append('source product gate must pass')
    for name in expected-{'product'}:
        if gate.get('gates',{}).get(name,{}).get('state') == 'PASS': issues.append(f'{name} gate may not pass without external evidence')
    hand=load(root/'DEPLOYMENT_HANDOFF.json')
    if hand.get('version') != VERSION or hand.get('repository') != REPO or hand.get('commit') != ZERO40: issues.append('deployment handoff identity mismatch')
    if hand.get('staging',{}).get('state') != 'NOT_STAGED' or hand.get('production',{}).get('state') != 'NOT_PROMOTED': issues.append('deployment handoff overclaims environment state')
    if hand.get('secretsIncluded') is not False: issues.append('deployment handoff must be secret-free')
    owner=load(root/'OWNER_ACTION.json')
    if owner.get('state') != 'OPEN' or owner.get('actionId') != 'JTS-V22-OWNER-001': issues.append('exact owner action missing')
    if len(owner.get('completionEvidence',[])) < 3: issues.append('owner action completion evidence incomplete')
    portfolio=load(root/'PORTFOLIO_PRODUCT_RECORD.json')
    if portfolio.get('productId') != PRODUCT or portfolio.get('production',{}).get('liveVerified') is not False: issues.append('portfolio product record mismatch')
    execution=load(root/'EXECUTION_PROOF_STATUS.json')
    if execution.get('deployed') is not False or execution.get('liveVerified') is not False or execution.get('noFalseCompletion') is not True: issues.append('execution proof truth mismatch')
    flags=load(root/'config/v22-feature-flags.json')
    if flags.get('defaultPolicy') != 'FAIL_CLOSED' or len(flags.get('flags',{})) != 5: issues.append('feature-flag policy incomplete')
    for name, policy in flags.get('flags',{}).items():
        if policy.get('defaultEnabled') is not False or not policy.get('killSwitchVariable'): issues.append('unsafe feature policy '+name)
    bilingual=load(root/'assets/v22-bilingual-content.json')
    if bilingual.get('version') != VERSION: issues.append('bilingual source version mismatch')
    for key,value in bilingual.get('strings',{}).items():
        if not value.get('en') or not value.get('es') or value.get('en') == value.get('es'): issues.append('bilingual string mismatch '+key)
    required=[
      'src/v22ControlPlane.js','public/v22-control-plane.html','public/es/v22-control-plane.html','public/v22-control-plane.js',
      'docs/v0.1.142-homepage-simplicity-performance.json','docs/v0.1.142-spanish-parity-acceptance.json',
      'docs/v0.1.142-payment-readiness-acceptance.json','docs/v0.1.142-ai-readiness-acceptance.json',
      'docs/v0.1.142-data-continuity-acceptance.json','docs/v0.1.142-recovery-readiness.json',
      'docs/v0.1.142-supply-chain-acceptance.json','docs/v0.1.142-live-audit-attempt.json',
      'src/v22ActivationReadiness.js','public/v22-activation-readiness.html','public/es/v22-activation-readiness.html','public/v22-activation-readiness.js',
      'docs/v0.1.142-provider-activation-evidence.json','docs/v0.1.142-execution-proof-attempt.json','tools/collect_v22_execution_proof.py','tools/validate_v22_activation_evidence.py'
    ]
    for rel in required:
        if not (root/rel).is_file(): issues.append('missing '+rel)
    server=(root/'server.js').read_text()
    for token in ["require('./src/v22ControlPlane')","require('./src/v22ActivationReadiness')","/api/v22/control-plane","/api/v22/owner-control-plane","/api/v22/release-gates","/api/v22/activation-readiness","/api/v22/owner-activation-readiness"]:
        if token not in server: issues.append('server integration missing '+token)
    for rel in ['public/index.html','public/es/index.html']:
        text=(root/rel).read_text()
        if 'v22-control-plane' not in text: issues.append('homepage status link missing '+rel)

    # Activation evidence must remain fail-closed and secret-free.
    activation=load(root/'docs/v0.1.142-provider-activation-evidence.json') if (root/'docs/v0.1.142-provider-activation-evidence.json').exists() else {}
    if activation.get('version') != VERSION or activation.get('provider_credentials_present') is not False or activation.get('production_claimed') is not False: issues.append('provider activation evidence overclaims state')
    if len(activation.get('steps',[])) != 5 or any(step.get('state') != 'CLOSED_BY_GATE' for step in activation.get('steps',[])): issues.append('activation checklist must contain five closed evidence-bound steps')
    proof=load(root/'docs/v0.1.142-execution-proof-attempt.json') if (root/'docs/v0.1.142-execution-proof-attempt.json').exists() else {}
    if proof.get('version') != VERSION or proof.get('staging_claimed') is not False or proof.get('production_claimed') is not False or proof.get('secrets_included') is not False: issues.append('execution proof attempt overclaims live state')

    # No embedded secret files.
    for p in root.rglob('*'):
        if p.is_file() and p.name in {'.env','.env.production','.env.local'}: issues.append('secret environment file packaged: '+p.relative_to(root).as_posix())
    result={'schema':'jts.v22ReleaseContractValidation.v1','version':VERSION,'ok':not issues,'issues':issues,'packageLockSha256':sha(root/'package-lock.json')}
    print(json.dumps(result,indent=2)); return 0 if not issues else 1
if __name__=='__main__': raise SystemExit(main())
