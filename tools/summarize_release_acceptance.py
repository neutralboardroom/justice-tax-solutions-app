#!/usr/bin/env python3
"""Create a deterministic human-readable summary from an exact release acceptance receipt."""
from __future__ import annotations
import argparse, json, re
from pathlib import Path

RECEIPT_SCHEMA='jts.releaseAcceptanceReceipt.v1'
SUMMARY_SCHEMA='jts.releaseAcceptanceHumanSummary.v1'
SHA256_RE=re.compile(r'^[0-9a-f]{64}$')


def validate_receipt(r: dict)->list[str]:
    issues=[]
    if not isinstance(r,dict): return ['receipt is not a JSON object']
    if r.get('schema')!=RECEIPT_SCHEMA: issues.append('unexpected receipt schema')
    if not re.fullmatch(r'\d+\.\d+\.\d+',str(r.get('version',''))): issues.append('invalid version')
    if not str(r.get('archive','')).endswith('.zip'): issues.append('archive name is not a ZIP')
    if not SHA256_RE.fullmatch(str(r.get('archive_sha256',''))): issues.append('invalid archive SHA-256')
    for key in ('archive_size_bytes','zip_entries','zip_files','zip_directories','runnable_tests_passed','dependency_blocked','total_tests','javascript_checked','json_checked','xml_checked','secret_hits','residue_hits'):
        value=r.get(key)
        if not isinstance(value,int) or value<0: issues.append(f'{key} must be a nonnegative integer')
    for key in ('zip_safety_passed','zip_crc_passed','manifest_and_release_contract_passed'):
        if r.get(key) is not True: issues.append(f'{key} is not true')
    if r.get('tree_mutation') is not False: issues.append('tree_mutation is not false')
    if r.get('tree_digest_before')!=r.get('tree_digest_after'): issues.append('tree digests differ')
    if r.get('secret_hits')!=0: issues.append('secret findings are nonzero')
    if r.get('residue_hits')!=0: issues.append('residue findings are nonzero')
    if isinstance(r.get('runnable_tests_passed'),int) and isinstance(r.get('dependency_blocked'),int) and isinstance(r.get('total_tests'),int):
        if r['runnable_tests_passed']+r['dependency_blocked']!=r['total_tests']: issues.append('test counts do not reconcile')
    return issues


def render_summary(receipt: dict)->tuple[str,bool]:
    issues=validate_receipt(receipt)
    passed=not issues
    lines=[
        'Justice Tax Solutions Release Acceptance Summary',
        f"Summary schema: {SUMMARY_SCHEMA}",
        f"Status: {'PASS' if passed else 'FAIL'}",
        f"Archive: {receipt.get('archive','unknown')}",
        f"Version: {receipt.get('version','unknown')}",
        f"SHA-256: {receipt.get('archive_sha256','unknown')}",
        f"Exact size: {receipt.get('archive_size_bytes','unknown')} bytes",
        f"ZIP: {receipt.get('zip_entries','?')} entries; {receipt.get('zip_files','?')} files; {receipt.get('zip_directories','?')} directories",
        f"Tests: {receipt.get('runnable_tests_passed','?')} runnable passed; {receipt.get('dependency_blocked','?')} dependency-blocked; {receipt.get('total_tests','?')} total",
        f"Static checks: {receipt.get('javascript_checked','?')} JavaScript; {receipt.get('json_checked','?')} JSON; {receipt.get('xml_checked','?')} XML",
        f"Safety: ZIP path/CRC={'pass' if receipt.get('zip_safety_passed') and receipt.get('zip_crc_passed') else 'fail'}; manifest/release contract={'pass' if receipt.get('manifest_and_release_contract_passed') else 'fail'}; secrets={receipt.get('secret_hits','?')}; residue={receipt.get('residue_hits','?')}; tree mutation={receipt.get('tree_mutation','?')}",
    ]
    if issues:
        lines.append('Blocking issues:')
        lines.extend(f'- {issue}' for issue in issues)
    else:
        lines.extend([
            'Acceptance meaning: the exact archive passed the machine receipt gates recorded above.',
            'Scope boundary: this summary does not claim deployment, provider access, live production verification, or resolution of dependency-blocked tests.',
        ])
    lines.append('Source of truth: the corresponding machine-readable JSON acceptance receipt.')
    return '\n'.join(lines)+'\n',passed


def self_test()->dict:
    good={
      'schema':RECEIPT_SCHEMA,'version':'0.1.130','archive':'justice-tax-solutions-v0.1.130.zip','archive_sha256':'a'*64,'archive_size_bytes':1,
      'zip_entries':3,'zip_files':2,'zip_directories':1,'zip_safety_passed':True,'zip_crc_passed':True,'manifest_and_release_contract_passed':True,
      'runnable_tests_passed':2,'dependency_blocked':1,'total_tests':3,'javascript_checked':1,'json_checked':1,'xml_checked':0,
      'secret_hits':0,'residue_hits':0,'tree_mutation':False,'tree_digest_before':'b'*64,'tree_digest_after':'b'*64
    }
    text,passed=render_summary(good)
    bad=dict(good,tree_mutation=True,total_tests=4)
    bad_text,bad_passed=render_summary(bad)
    return {'schema':'jts.releaseAcceptanceHumanSummarySelfTest.v1','passing_receipt_summarized':passed and 'Status: PASS' in text,'failed_receipt_fail_closed':(not bad_passed) and 'Status: FAIL' in bad_text and 'Blocking issues:' in bad_text,'deterministic_output':render_summary(good)[0]==text}


def main()->int:
    ap=argparse.ArgumentParser();ap.add_argument('--receipt',type=Path);ap.add_argument('--output',type=Path);ap.add_argument('--self-test',action='store_true');args=ap.parse_args()
    if args.self_test:
        result=self_test();print(json.dumps(result,indent=2));return 0 if all(v is True for k,v in result.items() if k!='schema') else 1
    if not args.receipt: ap.error('--receipt is required unless --self-test is used')
    receipt=json.loads(args.receipt.read_text())
    text,passed=render_summary(receipt)
    if args.output: args.output.write_text(text)
    print(text,end='')
    return 0 if passed else 1

if __name__=='__main__': raise SystemExit(main())
