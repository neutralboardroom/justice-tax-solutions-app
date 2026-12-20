#!/usr/bin/env python3
from __future__ import annotations
import argparse,hashlib,json,sys
from pathlib import Path
EXPECTED_CURRENT_PACKET='45604d5b445cb412bb691b3eb7b54338901dad7e66626a38c20452a08b741ee8'
EXPECTED_V14='fce42ce0927748f94189692ef5b3bf8e0fe9f8d12273287f03a68eb7bccdad6f'
def canonical(b):
 return {'selected_operating_mode':b.get('selected_operating_mode'),'selected_authoritative_base':b.get('selected_authoritative_base'),'v14_packet':{k:b.get('v14_packet',{}).get(k) for k in ('packet_id','sha256','exact_size_bytes')},'current_authority_packet':{k:b.get('current_authority_packet',{}).get(k) for k in ('packet_id','sha256','exact_size_bytes')},'product_role':b.get('product_role')}
def digest(v):return hashlib.sha256(json.dumps(v,sort_keys=True,separators=(',',':')).encode()).hexdigest()
def validate(root:Path):
 issues=[]
 try:b=json.loads((root/'ARTIFACT_BINDING_AND_MODE_RECEIPT.json').read_text())
 except Exception as e:return {'ok':False,'issues':['binding receipt unreadable: '+str(e)]}
 try:s=json.loads((root/f"docs/v{json.loads((root/'package.json').read_text())['version']}-release-status.json").read_text())
 except Exception as e:s={};issues.append('release status unreadable: '+str(e))
 lock=b.get('binding_lock',{});got=digest(canonical(b))
 if lock.get('algorithm')!='SHA-256' or lock.get('sha256')!=got:issues.append('binding lock mismatch')
 if b.get('selected_operating_mode')!='MODE_B_EXISTING_CHAT_PACKET_ONLY':issues.append('operating mode drift')
 if b.get('product_role')!='LEGAL_MICRO_PORTAL':issues.append('product role drift')
 if b.get('v14_packet',{}).get('sha256')!=EXPECTED_V14:issues.append('preserved V14 authority drift')
 if b.get('current_authority_packet',{}).get('sha256')!=EXPECTED_CURRENT_PACKET:issues.append('current V22 authority drift')
 base=b.get('selected_authoritative_base',{});sb=s.get('base',{})
 for k in ('version','sha256','size_bytes'):
  bk='exact_size_bytes' if k=='size_bytes' else k
  if sb and sb.get(k)!=base.get(bk):issues.append('release status base mismatch: '+k)
 if not b.get('single_execution_pass') or b.get('predecessor_routers_recursively_executed') is not False:issues.append('execution-mode boundary mismatch')
 return {'ok':not issues,'binding_lock_sha256':got,'base':base,'mode':b.get('selected_operating_mode'),'authority_packet':b.get('current_authority_packet'),'issues':issues}
def main():
 ap=argparse.ArgumentParser();ap.add_argument('--root',default='.');a=ap.parse_args();r=validate(Path(a.root).resolve());print(json.dumps(r,indent=2));raise SystemExit(0 if r['ok'] else 1)
if __name__=='__main__':main()
