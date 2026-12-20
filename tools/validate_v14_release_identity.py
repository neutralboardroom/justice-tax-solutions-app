#!/usr/bin/env python3
from __future__ import annotations
import argparse,json,subprocess,sys
from pathlib import Path
EXPECTED_BASE='24e5cfd9510f62a77b5b7f77bffc889f76cf2575f82a3379745408544b128253'
EXPECTED_V22='45604d5b445cb412bb691b3eb7b54338901dad7e66626a38c20452a08b741ee8'
def run_json(tool:Path,root:Path,issues:list,label:str):
 if not tool.exists():issues.append('missing '+label);return {}
 p=subprocess.run([sys.executable,str(tool),'--root',str(root)],capture_output=True,text=True)
 try:r=json.loads(p.stdout)
 except Exception:r={'issues':['invalid '+label+' output']}
 if p.returncode or not r.get('ok'):issues.extend(r.get('issues') or [label+' failed'])
 return r
def validate(root):
 issues=[];version=json.loads((root/'package.json').read_text())['version']
 run_json(root/'tools/validate_current_release_references.py',root,issues,'current-release reference validator')
 run_json(root/'tools/validate_release_evidence_closure.py',root,issues,'release evidence closure validator')
 run_json(root/'tools/validate_schema_registry_closure.py',root,issues,'schema-registry closure validator')
 run_json(root/'tools/validate_adapter_policy_closure.py',root,issues,'adapter-policy closure validator')
 run_json(root/'tools/validate_v14_binding_lock.py',root,issues,'V14 binding-lock validator')
 run_json(root/'tools/validate_v22_activation_evidence.py',root,issues,'V22 activation-evidence validator')
 run_json(root/'tools/validate_v22_release_contract.py',root,issues,'V22 release-contract validator')
 binding=root/'ARTIFACT_BINDING_AND_MODE_RECEIPT.json'
 if not binding.exists():issues.append('missing ARTIFACT_BINDING_AND_MODE_RECEIPT.json');b={}
 else:b=json.loads(binding.read_text())
 if b.get('selected_operating_mode')!='MODE_B_EXISTING_CHAT_PACKET_ONLY':issues.append('wrong operating mode')
 if b.get('selected_authoritative_base',{}).get('sha256')!=EXPECTED_BASE:issues.append('wrong predecessor binding')
 if b.get('current_authority_packet',{}).get('sha256')!=EXPECTED_V22:issues.append('wrong V22 packet binding')
 tool=root/'tools/seal_v14_release_identity.py'
 if not tool.exists():issues.append('missing atomic identity sealer');seal={'inventory_records':0}
 else:
  p=subprocess.run([sys.executable,str(tool),'--root',str(root)],capture_output=True,text=True)
  try:seal=json.loads(p.stdout)
  except Exception:seal={'inventory_records':0,'issues':['invalid seal output']}
  if p.returncode or not seal.get('ok'):issues.extend(seal.get('issues') or ['identity seal validation failed'])
 return {'ok':not issues,'version':version,'issues':issues,'inventory_records':seal.get('inventory_records',0),'inventory_sha256':seal.get('inventory_sha256')}
def main():
 ap=argparse.ArgumentParser();ap.add_argument('--root',default='.');a=ap.parse_args();r=validate(Path(a.root).resolve());print(json.dumps(r,indent=2));raise SystemExit(0 if r['ok'] else 1)
if __name__=='__main__':main()
