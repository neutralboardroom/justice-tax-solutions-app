#!/usr/bin/env python3
from pathlib import Path
import argparse,json,hashlib,re,sys
def main():
 ap=argparse.ArgumentParser();ap.add_argument('--root',required=True);a=ap.parse_args();root=Path(a.root).resolve();pkg=json.loads((root/'package.json').read_text());v=pkg['version'];idx=json.loads((root/f'docs/v{v}-adapter-policy-closure-index.json').read_text());reg=json.loads((root/'assets/tax-case-readiness-snapshot-sources.json').read_text());js=(root/'public/tax-case-readiness-snapshot.js').read_text();issues=[];records=idx.get('records',[]);schemas=reg.get('supported_local_packet_adapters',[])
 if len(records)!=len(schemas):issues.append('adapter policy count mismatch')
 for r in records:
  base={k:r[k] for k in ('adapter_id','schema','allowed_prefill_fields','excluded_content','recursive_source_history_allowed')}
  got=hashlib.sha256(json.dumps(base,sort_keys=True,separators=(',',':')).encode()).hexdigest()
  if got!=r.get('policy_sha256'):issues.append('adapter policy closure mismatch: '+str(r.get('adapter_id')))
  if r.get('schema') not in schemas:issues.append('adapter schema missing from public registry: '+str(r.get('schema')))
  if not r.get('allowed_prefill_fields'):issues.append('adapter allowlist missing: '+str(r.get('adapter_id')))
  if not r.get('excluded_content'):issues.append('adapter exclusions missing: '+str(r.get('adapter_id')))
  if r.get('recursive_source_history_allowed') is not False:issues.append('recursive source history must be prohibited: '+str(r.get('adapter_id')))
  if r.get('schema') not in js:issues.append('adapter schema missing from implementation: '+str(r.get('schema')))
 prior=next((x for x in records if x.get('schema')=='jts.taxCaseReadinessSnapshotExport.v1'),None)
 if not prior or 'nested imported_source_packets' not in prior.get('excluded_content',[]):issues.append('prior snapshot recursion exclusion missing')
 if idx.get('summary',{}).get('deployment_claimed') is not False:issues.append('deployment boundary mismatch')
 out={'schema':'jts.adapterPolicyClosureValidation.v1','version':v,'ok':not issues,'adapter_count':len(records),'issues':issues};print(json.dumps(out,indent=2));return 0 if not issues else 1
if __name__=='__main__':raise SystemExit(main())
