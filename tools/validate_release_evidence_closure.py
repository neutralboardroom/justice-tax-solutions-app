#!/usr/bin/env python3
from __future__ import annotations
import argparse,hashlib,json,os,tempfile
from pathlib import Path

def sha(p:Path):return hashlib.sha256(p.read_bytes()).hexdigest()
def atomic(path:Path,data:bytes):
 fd,tmp=tempfile.mkstemp(prefix=path.name+'.',dir=path.parent);os.close(fd)
 try:Path(tmp).write_bytes(data);os.replace(tmp,path)
 finally:
  if os.path.exists(tmp):os.unlink(tmp)
def paths(root:Path,v:str):return [
 f'docs/v{v}-constituent-test-results.json',f'docs/v{v}-static-and-safety-results.json',f'docs/v{v}-npm-ci-attempt.json',f'docs/v{v}-npm-audit-attempt.json',f'docs/v{v}-change-map.json',f'docs/v{v}-release-status.json',f'docs/v{v}-release-evidence.json',f'docs/v{v}-release-evidence-index.json']
def expected(root:Path):
 v=json.loads((root/'package.json').read_text())['version'];issues=[];records=[]
 for rel in paths(root,v):
  p=root/rel
  if not p.exists():issues.append('missing evidence carrier: '+rel);continue
  records.append({'path':rel,'sha256':sha(p),'size_bytes':p.stat().st_size})
 summary={}
 try:
  c=json.loads((root/f'docs/v{v}-constituent-test-results.json').read_text())['summary']; summary['tests']={k:c.get(k) for k in ('total','passed','dependency_blocked','failed','timed_out')}
  st=json.loads((root/f'docs/v{v}-static-and-safety-results.json').read_text()); summary['static']={k:st.get(k) for k in ('javascript_checked','expected_json_checked_after_manifest','xml_checked','python_checked','secret_hits','residue_hits')}
  cm=json.loads((root/f'docs/v{v}-change-map.json').read_text())['summary']; summary['changes']={k:cm.get(k) for k in ('added','modified','removed')}
  rs=json.loads((root/f'docs/v{v}-release-status.json').read_text())
  rt=rs.get('tests',{}); expected_tests={'total':rt.get('total_constituents'),'passed':rt.get('passed'),'dependency_blocked':rt.get('dependency_blocked'),'failed':rt.get('source_failures'),'timed_out':rt.get('timeouts')}
  if summary['tests']!=expected_tests:issues.append('test summary mismatch between constituent results and release status')
  if rs.get('change_map_summary')!=summary['changes']:issues.append('change-map summary mismatch between change map and release status')
  re=json.loads((root/f'docs/v{v}-release-evidence.json').read_text())
  if re.get('constituent_summary')!=summary['tests']:issues.append('constituent summary mismatch in release evidence')
  if re.get('change_map_summary')!=summary['changes']:issues.append('change-map summary mismatch in release evidence')
  summary['dependency']={'npm_ci':json.loads((root/f'docs/v{v}-npm-ci-attempt.json').read_text()).get('status'),'npm_audit':json.loads((root/f'docs/v{v}-npm-audit-attempt.json').read_text()).get('status')}
 except Exception as e:issues.append('evidence summary unreadable: '+str(e))
 return {'schema':'jts.releaseEvidenceClosure.v1','version':v,'generated_at':'2026-08-03T19:42:00-04:00','source_of_truth':'The listed machine-readable evidence carriers; final outer ZIP identity is reported only after packaging.','records':records,'summary':summary,'deployment_claimed':False},issues
def check(root:Path):
 exp,issues=expected(root);p=root/f"docs/v{exp['version']}-release-evidence-closure.json"
 if not p.exists():issues.append('missing release evidence closure')
 else:
  try:got=json.loads(p.read_text())
  except Exception as e:got={};issues.append('release evidence closure unreadable: '+str(e))
  for k in ('schema','version','source_of_truth','records','summary','deployment_claimed'):
   if got.get(k)!=exp.get(k):issues.append('release evidence closure mismatch: '+k)
 return {'ok':not issues,'version':exp['version'],'record_count':len(exp['records']),'closure_sha256':sha(p) if p.exists() else None,'issues':issues}
def write(root:Path):
 exp,issues=expected(root)
 if issues:return {'ok':False,'version':exp['version'],'issues':issues}
 p=root/f"docs/v{exp['version']}-release-evidence-closure.json";atomic(p,(json.dumps(exp,indent=2)+'\n').encode());return check(root)
def main():
 ap=argparse.ArgumentParser();ap.add_argument('--root',default='.');ap.add_argument('--write',action='store_true');a=ap.parse_args();r=write(Path(a.root).resolve()) if a.write else check(Path(a.root).resolve());print(json.dumps(r,indent=2));raise SystemExit(0 if r['ok'] else 1)
if __name__=='__main__':main()
