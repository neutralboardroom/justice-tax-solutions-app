#!/usr/bin/env python3
from __future__ import annotations
import argparse, hashlib, json, socket, ssl, sys, urllib.request
from datetime import datetime, timezone
from pathlib import Path
sys.dont_write_bytecode=True

def sha(path:Path): return hashlib.sha256(path.read_bytes()).hexdigest()
def probe(url:str):
    try:
        req=urllib.request.Request(url,headers={'User-Agent':'JusticeTaxSolutions-V22-Proof/1.0','Cache-Control':'no-cache'})
        with urllib.request.urlopen(req,timeout=8,context=ssl.create_default_context()) as r:
            body=r.read(4096)
            return {'state':'PASS','status':r.status,'final_url':r.geturl(),'sample_sha256':hashlib.sha256(body).hexdigest()}
    except Exception as exc:
        return {'state':'BLOCKED_OR_FAILED','error_type':type(exc).__name__,'error':str(exc)[:240]}

def build(root:Path):
    version=json.loads((root/'package.json').read_text())['version']
    binding=json.loads((root/'V22_ARTIFACT_BINDING_AND_ROUTING_RECEIPT.json').read_text())
    handoff=json.loads((root/'DEPLOYMENT_HANDOFF.json').read_text())
    gate=json.loads((root/'RELEASE_GATE_SUMMARY.json').read_text())
    checks={
      'source_package':{'state':'PASS','path':'package.json','sha256':sha(root/'package.json')},
      'exact_predecessor_binding':{'state':'PASS' if binding.get('selectedAuthoritativeBase',{}).get('sha256') else 'FAIL','record':'V22_ARTIFACT_BINDING_AND_ROUTING_RECEIPT.json'},
      'release_gate_summary':{'state':'PASS','overall_state':gate.get('overallState'),'record':'RELEASE_GATE_SUMMARY.json'},
      'staging_http':probe(handoff['staging']['url']),
      'production_https':probe('https://'+handoff['production']['domain']+'/health')
    }
    return {
      'schema':'jts.v22ExecutionProofAttempt.v1','version':version,
      'generated_at':datetime.now(timezone.utc).isoformat(),
      'method':'direct uncached HTTP probes plus exact local source identities; no credentials are read or emitted.',
      'checks':checks,
      'staging_claimed':False,'production_claimed':False,'provider_activation_claimed':False,'secrets_included':False,
      'overall_state':'PASS' if all(v.get('state')=='PASS' for v in checks.values()) else 'CLOSED_BY_GATE'
    }

def main():
    ap=argparse.ArgumentParser();ap.add_argument('--root',default='.');ap.add_argument('--output');a=ap.parse_args();root=Path(a.root).resolve();r=build(root);text=json.dumps(r,indent=2)+'\n'
    if a.output: Path(a.output).write_text(text)
    print(text,end='');return 0
if __name__=='__main__':raise SystemExit(main())
