#!/usr/bin/env python3
"""Fail-closed current-release carrier and stale-reference validator."""
from __future__ import annotations
import argparse,json,re,sys
from pathlib import Path
sys.dont_write_bytecode=True

def read_json(path:Path):return json.loads(path.read_text())
def get_path(value,path):
    cur=value
    for part in path.split('.'):
        if isinstance(cur,list):cur=cur[int(part)]
        elif isinstance(cur,dict) and part in cur:cur=cur[part]
        else:raise KeyError(path)
    return cur

def validate(root:Path):
    issues=[]
    try:pkg=read_json(root/'package.json');version=str(pkg['version'])
    except Exception as e:return {'ok':False,'version':None,'issues':[f'package unreadable: {e}']}
    index_path=root/f'docs/v{version}-current-release-reference-index.json'
    if not index_path.exists():return {'ok':False,'version':version,'issues':[f'missing {index_path.relative_to(root)}']}
    try:index=read_json(index_path)
    except Exception as e:return {'ok':False,'version':version,'issues':[f'index unreadable: {e}']}
    predecessor=str(index.get('predecessor',{}).get('version',''))
    if index.get('version')!=version:issues.append('reference index version mismatch')
    for rel in index.get('required_current_files',[]):
        if not (root/rel).exists():issues.append('missing current release file: '+rel)
    vars={'$CURRENT_VERSION':version,'$PREDECESSOR_VERSION':predecessor,'$PREDECESSOR_SHA256':index.get('predecessor',{}).get('sha256')}
    for rule in index.get('json_expectations',[]):
        rel=rule.get('path','');p=root/rel
        if not p.exists():continue
        try:data=read_json(p)
        except Exception as e:issues.append(f'JSON unreadable {rel}: {e}');continue
        for dotted,want in rule.get('expect',{}).items():
            want=vars.get(want,want)
            try:got=get_path(data,dotted)
            except Exception:issues.append(f'missing JSON carrier {rel}:{dotted}');continue
            if got!=want:issues.append(f'JSON carrier mismatch {rel}:{dotted} expected {want!r} got {got!r}')
    allowed=re.compile(index.get('allowed_predecessor_line_regex',r'predecessor|rollback|base|supersed|bound|after'),re.I)
    for rel in index.get('current_text_files',[]):
        p=root/rel
        if not p.exists():continue
        body=p.read_text(errors='ignore')
        if version not in body:issues.append(f'current version token missing from {rel}')
        if predecessor:
            for num,line in enumerate(body.splitlines(),1):
                if predecessor in line and not allowed.search(line):issues.append(f'unapproved predecessor token in {rel}:{num}')
    script=pkg.get('scripts',{}).get(f'test:release-{version}')
    if not script:issues.append(f'missing package script test:release-{version}')
    binding_path=root/'ARTIFACT_BINDING_AND_MODE_RECEIPT.json'
    if binding_path.exists():
        try:b=read_json(binding_path);base=b.get('selected_authoritative_base',{})
        except Exception as e:issues.append(f'binding receipt unreadable: {e}');base={}
        if base.get('version')!=predecessor:issues.append('binding predecessor version mismatch')
        if base.get('sha256')!=index.get('predecessor',{}).get('sha256'):issues.append('binding predecessor SHA-256 mismatch')
    identity=root/'tools/validate_v14_release_identity.py'
    if identity.exists() and index.get('predecessor',{}).get('sha256') not in identity.read_text():issues.append('V14 identity validator does not bind the indexed predecessor SHA-256')
    return {'ok':not issues,'version':version,'predecessor_version':predecessor,'required_file_count':len(index.get('required_current_files',[])),'json_expectation_count':sum(len(x.get('expect',{})) for x in index.get('json_expectations',[])),'text_file_count':len(index.get('current_text_files',[])),'issues':issues}

def main():
    ap=argparse.ArgumentParser();ap.add_argument('--root',default='.');a=ap.parse_args();r=validate(Path(a.root).resolve());print(json.dumps(r,indent=2));raise SystemExit(0 if r['ok'] else 1)
if __name__=='__main__':main()
