#!/usr/bin/env python3
from __future__ import annotations
import argparse,hashlib,json,sys
from pathlib import Path
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def validate(root):
 issues=[];v=json.loads((root/'package.json').read_text())['version'];idxp=root/f'docs/v{v}-schema-registry-closure-index.json'
 try:idx=json.loads(idxp.read_text());reg=json.loads((root/'assets/tax-case-readiness-snapshot-sources.json').read_text());src=(root/'public/tax-case-readiness-snapshot.js').read_text();test=(root/f'tests/tax-case-readiness-packet-adapters-v{v}.test.js').read_text()
 except Exception as e:return {'ok':False,'issues':['schema registry closure unreadable: '+str(e)]}
 schemas=reg.get('supported_local_packet_adapters',[])
 if idx.get('version')!=v:issues.append('schema registry closure version mismatch')
 if len(idx.get('records',[]))!=len(schemas):issues.append('schema registry closure record count mismatch')
 if idx.get('summary',{}).get('exact_adapter_count')!=len(schemas):issues.append('schema registry closure summary count mismatch')
 by={r.get('schema'):r for r in idx.get('records',[])}
 for schema in schemas:
  r=by.get(schema)
  if not r:issues.append('missing schema registry closure record: '+schema);continue
  p=root/r.get('producer_path','')
  if not p.exists():issues.append('missing schema producer: '+schema);continue
  if sha(p)!=r.get('producer_sha256'):issues.append('schema registry closure mismatch: '+schema)
  if schema not in src:issues.append('adapter source missing schema: '+schema)
  if schema not in test:issues.append('current adapter test missing schema: '+schema)
 if idx.get('summary',{}).get('deployment_claimed') is not False:issues.append('schema registry closure deployment boundary mismatch')
 return {'ok':not issues,'version':v,'adapter_count':len(schemas),'issues':issues}
def main():
 ap=argparse.ArgumentParser();ap.add_argument('--root',default='.');a=ap.parse_args();r=validate(Path(a.root).resolve());print(json.dumps(r,indent=2));raise SystemExit(0 if r['ok'] else 1)
if __name__=='__main__':main()
