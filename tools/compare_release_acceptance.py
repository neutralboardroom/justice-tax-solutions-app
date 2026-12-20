#!/usr/bin/env python3
"""Fail-closed comparison of two exact Justice Tax Solutions acceptance receipts."""
from __future__ import annotations
import argparse,json,re,sys
from pathlib import Path
sys.dont_write_bytecode=True
from summarize_release_acceptance import validate_receipt
SCHEMA='jts.releaseAcceptanceComparison.v1'
IDENTITY_FIELDS=('version','archive_sha256','archive_size_bytes','zip_entries','zip_files','zip_directories','runnable_tests_passed','dependency_blocked','total_tests','javascript_checked','json_checked','xml_checked','secret_hits','residue_hits','tree_digest_before','tree_digest_after')

def compare_receipts(left:dict,right:dict)->dict:
    issues=[]
    for side,r in [('left',left),('right',right)]:
        issues.extend(f'{side}: {x}' for x in validate_receipt(r))
    mismatches=[]
    for key in IDENTITY_FIELDS:
        if left.get(key)!=right.get(key):mismatches.append({'field':key,'left':left.get(key),'right':right.get(key)})
    if left.get('archive')==right.get('archive'): issues.append('archive names must be distinct independent build labels')
    if mismatches: issues.append('acceptance receipts disagree on exact release evidence')
    passed=not issues
    return {'schema':SCHEMA,'status':'PASS' if passed else 'FAIL','version':left.get('version') if left.get('version')==right.get('version') else None,'left_archive':left.get('archive'),'right_archive':right.get('archive'),'shared_archive_sha256':left.get('archive_sha256') if left.get('archive_sha256')==right.get('archive_sha256') else None,'compared_fields':list(IDENTITY_FIELDS),'mismatches':mismatches,'issues':issues,'json_receipts_remain_source_of_truth':True,'deployment_claimed':False}

def render(c:dict)->str:
    lines=['Justice Tax Solutions Acceptance Receipt Comparison',f"Status: {c['status']}",f"Left archive: {c.get('left_archive')}",f"Right archive: {c.get('right_archive')}",f"Shared SHA-256: {c.get('shared_archive_sha256') or 'none'}",f"Compared exact fields: {len(c.get('compared_fields',[]))}"]
    if c.get('issues'):lines+=['Blocking issues:']+[f'- {x}' for x in c['issues']]
    else:lines+=['The two independent acceptance receipts agree on archive identity, inventory, tests, static checks, safety counts, and tree digests.','This comparison does not claim deployment, live verification, or resolution of dependency-blocked tests.']
    lines.append('Source of truth: the two machine-readable JSON acceptance receipts.')
    return '\n'.join(lines)+'\n'

def self_test():
    base={'schema':'jts.releaseAcceptanceReceipt.v1','version':'0.1.131','archive':'A.zip','archive_sha256':'a'*64,'archive_size_bytes':1,'zip_entries':2,'zip_files':1,'zip_directories':1,'zip_safety_passed':True,'zip_crc_passed':True,'manifest_and_release_contract_passed':True,'runnable_tests_passed':2,'dependency_blocked':1,'total_tests':3,'javascript_checked':2,'json_checked':2,'xml_checked':0,'secret_hits':0,'residue_hits':0,'tree_mutation':False,'tree_digest_before':'b'*64,'tree_digest_after':'b'*64}
    other=dict(base,archive='B.zip')
    good=compare_receipts(base,other); bad=compare_receipts(base,dict(other,json_checked=3))
    return {'schema':'jts.releaseAcceptanceComparisonSelfTest.v1','matching_receipts_pass':good['status']=='PASS','mismatch_fails_closed':bad['status']=='FAIL' and bool(bad['mismatches']),'distinct_build_labels_required':compare_receipts(base,dict(other,archive='A.zip'))['status']=='FAIL','deterministic_output':compare_receipts(base,other)==good}

def main():
    ap=argparse.ArgumentParser();ap.add_argument('--left',type=Path);ap.add_argument('--right',type=Path);ap.add_argument('--output',type=Path);ap.add_argument('--summary',type=Path);ap.add_argument('--self-test',action='store_true');a=ap.parse_args()
    if a.self_test:
        r=self_test();print(json.dumps(r,indent=2));return 0 if all(v is True for k,v in r.items() if k!='schema') else 1
    if not a.left or not a.right:ap.error('--left and --right are required')
    c=compare_receipts(json.loads(a.left.read_text()),json.loads(a.right.read_text()))
    body=json.dumps(c,indent=2)+'\n'; text=render(c)
    if a.output:a.output.write_text(body)
    if a.summary:a.summary.write_text(text)
    print(body,end='')
    return 0 if c['status']=='PASS' else 1
if __name__=='__main__':raise SystemExit(main())
