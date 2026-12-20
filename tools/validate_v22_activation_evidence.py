#!/usr/bin/env python3
from __future__ import annotations
import argparse,json,subprocess,sys
from pathlib import Path
sys.dont_write_bytecode=True

def main():
    ap=argparse.ArgumentParser();ap.add_argument('--root',default='.');a=ap.parse_args();root=Path(a.root).resolve();issues=[]
    version=json.loads((root/'package.json').read_text())['version']
    proof_path=root/f'docs/v{version}-execution-proof-attempt.json'
    activation_path=root/f'docs/v{version}-provider-activation-evidence.json'
    for p in [proof_path,activation_path]:
        if not p.exists(): issues.append('missing '+p.relative_to(root).as_posix())
    proof=json.loads(proof_path.read_text()) if proof_path.exists() else {}
    activation=json.loads(activation_path.read_text()) if activation_path.exists() else {}
    if proof.get('version')!=version: issues.append('execution proof version mismatch')
    if proof.get('staging_claimed') is not False or proof.get('production_claimed') is not False: issues.append('execution proof overclaims deployment')
    if proof.get('secrets_included') is not False: issues.append('execution proof includes secrets')
    if activation.get('version')!=version: issues.append('activation evidence version mismatch')
    required={'account-and-data','private-documents','ai-assistance','payments-and-membership','professional-messaging'}
    steps={x.get('id') for x in activation.get('steps',[])}
    if steps!=required: issues.append('activation evidence step set mismatch')
    for step in activation.get('steps',[]):
        if step.get('state') not in {'VERIFIED_OPEN','CLOSED_BY_GATE'}: issues.append('invalid activation state '+str(step.get('id')))
        if step.get('state')=='VERIFIED_OPEN': issues.append('provider capability may not be marked open without external acceptance')
        if not step.get('required_evidence'): issues.append('missing required evidence '+str(step.get('id')))
    if activation.get('provider_credentials_present') is not False or activation.get('production_claimed') is not False: issues.append('activation evidence overclaims provider/live state')
    result={'schema':'jts.v22ActivationEvidenceValidation.v1','version':version,'ok':not issues,'step_count':len(steps),'issues':issues}
    print(json.dumps(result,indent=2));return 0 if not issues else 1
if __name__=='__main__':raise SystemExit(main())
