#!/usr/bin/env python3
from __future__ import annotations
import argparse, hashlib, json, os, re, tempfile
from pathlib import Path
EXCLUDED={'OWNER_RECEIPT.txt','RELEASE_PAYLOAD_INVENTORY_SHA256.txt'}
def sha_bytes(data:bytes)->str:return hashlib.sha256(data).hexdigest()
def sha_file(p:Path)->str:
 h=hashlib.sha256()
 with p.open('rb') as f:
  for b in iter(lambda:f.read(1024*1024),b''):h.update(b)
 return h.hexdigest()
def payload_paths(root:Path,version:str):
 excluded=set(EXCLUDED)|{f'docs/v{version}-release-manifest.json'}
 return sorted(p.relative_to(root).as_posix() for p in root.rglob('*') if p.is_file() and p.relative_to(root).as_posix() not in excluded and '__pycache__' not in p.parts and not p.name.endswith('.pyc'))
def inventory_bytes(root:Path,version:str)->bytes:
 return ''.join(f'{sha_file(root/rel)}  {rel}\n' for rel in payload_paths(root,version)).encode()
def owner_bytes(root:Path,version:str,inventory_hash:str,records:int)->bytes:
 binding=json.loads((root/'ARTIFACT_BINDING_AND_MODE_RECEIPT.json').read_text())
 base=binding['selected_authoritative_base']; status=json.loads((root/f'docs/v{version}-release-status.json').read_text()); authority=binding.get('current_authority_packet',{})
 improvements=status.get('material_improvements',[])
 lines=['JUSTICE TAX SOLUTIONS OWNER RECEIPT','', 'PRODUCT: Justice Tax Solutions / JusticeTaxSolutions.com',f'VERSION: {version}',f'PREDECESSOR_ARTIFACT_SHA256: {base["sha256"]}',f'OPERATING_MODE: {binding["selected_operating_mode"]}',f'V14_PACKET_SHA256: {binding["v14_packet"]["sha256"]}',f'CURRENT_AUTHORITY_PACKET_ID: {authority.get("packet_id","UNBOUND")}',f'CURRENT_AUTHORITY_PACKET_SHA256: {authority.get("sha256","UNBOUND")}','RELEASE_PAYLOAD_INVENTORY: RELEASE_PAYLOAD_INVENTORY_SHA256.txt',f'RELEASE_PAYLOAD_INVENTORY_SHA256: {inventory_hash}',f'RELEASE_PAYLOAD_INVENTORY_RECORDS: {records}','SOURCE_COMMIT_IDENTITY: NOT_PROVEN','STAGING_IDENTITY: NOT_PROVEN','DEPLOYMENT_IDENTITY: NOT_PROVEN','PRODUCTION_AUTHORIZATION: DRAFT_NOT_ACTIVE','FINAL_DELIVERY_ZIP_IDENTITY: REPORTED_AFTER_PACKAGING','','ACCEPTED IMPROVEMENTS:']
 lines += [f'- {x}' for x in improvements]
 lines += ['','EXTERNAL STATES:','- Managed persistence/private storage: CLOSED_BY_GATE','- Payments and attorney membership: CLOSED_BY_GATE','- Smarter Justice AI gateway: CLOSED_BY_GATE','- Transactional email: CLOSED_BY_GATE','- Protected staging: NOT_VERIFIED','- Production promotion: NOT_AUTHORIZED_OR_PERFORMED','- Uncached live verification: NOT_VERIFIED','- Automatic profile publication: CLOSED_BY_DESIGN','',f'ROLLBACK: {base["filename"]} / {base["sha256"]}','OWNER ACTION: Complete the exact single action in OWNER_ACTION.json without placing credentials in chat or source. ',f'NEXT VERSION IMPROVEMENT LIST: docs/v{version}-next-version-improvement-list.md','']
 return '\n'.join(lines).encode()
def atomic_write(path:Path,data:bytes):
 fd,tmp=tempfile.mkstemp(prefix=path.name+'.',dir=path.parent);os.close(fd)
 try:
  Path(tmp).write_bytes(data);os.replace(tmp,path)
 finally:
  if os.path.exists(tmp):os.unlink(tmp)
def seal(root:Path):
 version=json.loads((root/'package.json').read_text())['version']; inv=inventory_bytes(root,version); ih=sha_bytes(inv); owner=owner_bytes(root,version,ih,len(inv.splitlines()))
 atomic_write(root/'RELEASE_PAYLOAD_INVENTORY_SHA256.txt',inv);atomic_write(root/'OWNER_RECEIPT.txt',owner)
 return check(root)
def check(root:Path):
 issues=[];version=json.loads((root/'package.json').read_text())['version'];expected=inventory_bytes(root,version);inv=root/'RELEASE_PAYLOAD_INVENTORY_SHA256.txt';owner=root/'OWNER_RECEIPT.txt'
 if not inv.exists():issues.append('missing inventory')
 elif inv.read_bytes()!=expected:issues.append('stale or mismatched inventory')
 ih=sha_bytes(expected);records=len(expected.splitlines())
 if not owner.exists():issues.append('missing owner receipt')
 else:
  t=owner.read_text()
  for required in [f'VERSION: {version}',f'RELEASE_PAYLOAD_INVENTORY_SHA256: {ih}',f'RELEASE_PAYLOAD_INVENTORY_RECORDS: {records}','FINAL_DELIVERY_ZIP_IDENTITY: REPORTED_AFTER_PACKAGING']:
   if required not in t:issues.append('owner receipt mismatch: '+required)
  if re.search(r'FINAL_(?:DELIVERY_)?ZIP_(?:SHA256|SIZE)\s*:\s*[0-9a-f]{16,}',t,re.I):issues.append('owner receipt embeds final outer ZIP identity')
 return {'ok':not issues,'version':version,'inventory_sha256':ih,'inventory_records':records,'issues':issues}
def main():
 ap=argparse.ArgumentParser();ap.add_argument('--root',default='.');ap.add_argument('--write',action='store_true');a=ap.parse_args();r=seal(Path(a.root).resolve()) if a.write else check(Path(a.root).resolve());print(json.dumps(r,indent=2));raise SystemExit(0 if r['ok'] else 1)
if __name__=='__main__':main()
