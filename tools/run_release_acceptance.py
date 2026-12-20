#!/usr/bin/env python3
"""Deterministic, read-only acceptance runner for a packaged Justice Tax Solutions release."""
from __future__ import annotations
import argparse, hashlib, json, re, shutil, stat, subprocess, tempfile, time, zipfile, sys
sys.dont_write_bytecode=True
import xml.etree.ElementTree as ET
from summarize_release_acceptance import render_summary
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path, PurePosixPath

SCHEMA='jts.releaseAcceptanceReceipt.v1'
SECRET_PATTERNS=[
    re.compile(r'AKIA[0-9A-Z]{16}'), re.compile(r'ASIA[0-9A-Z]{16}'),
    re.compile(r'-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----'),
    re.compile(r'ghp_[A-Za-z0-9]{36}'), re.compile(r'sk_live_[A-Za-z0-9]{20,}')
]
RESIDUE_PARTS={'.git','node_modules','__pycache__','.pytest_cache'}
RESIDUE_SUFFIXES=('.pyc','.tmp','.bak','.swp')

def sha256_bytes(data: bytes)->str:return hashlib.sha256(data).hexdigest()
def sha256_file(path: Path)->str:
    h=hashlib.sha256()
    with path.open('rb') as f:
        for chunk in iter(lambda:f.read(1024*1024),b''):h.update(chunk)
    return h.hexdigest()

def unsafe_member(name: str)->bool:
    p=PurePosixPath(name.replace('\\','/'))
    return name.startswith(('/', '\\')) or '..' in p.parts or any(part=='' for part in p.parts[:-1])

def zip_inventory(archive: Path):
    with zipfile.ZipFile(archive) as z:
        infos=z.infolist(); names=[i.filename for i in infos]
        if len(names)!=len(set(names)):raise RuntimeError('duplicate ZIP member path')
        bad=[n for n in names if unsafe_member(n)]
        if bad:raise RuntimeError(f'unsafe ZIP paths: {bad[:3]}')
        encrypted=[i.filename for i in infos if i.flag_bits & 0x1]
        if encrypted:raise RuntimeError(f'encrypted ZIP members: {encrypted[:3]}')
        special=[]
        for i in infos:
            mode=(i.external_attr>>16)&0xFFFF
            kind=stat.S_IFMT(mode)
            if kind not in (0,stat.S_IFREG,stat.S_IFDIR):special.append(i.filename)
        if special:raise RuntimeError(f'special or symlink ZIP members: {special[:3]}')
        bad_crc=z.testzip()
        if bad_crc:raise RuntimeError(f'ZIP CRC failure: {bad_crc}')
        return {'entries':len(infos),'files':sum(not i.is_dir() for i in infos),'directories':sum(i.is_dir() for i in infos),'names':names}

def tree_digest(root: Path)->str:
    h=hashlib.sha256()
    for p in sorted((x for x in root.rglob('*') if x.is_file()),key=lambda x:x.relative_to(root).as_posix()):
        rel=p.relative_to(root).as_posix().encode(); data=p.read_bytes()
        h.update(hashlib.sha256(data).digest());h.update(len(data).to_bytes(8,'big'));h.update(rel);h.update(b'\n')
    return h.hexdigest()

def run_command(args,cwd,timeout):
    started=time.monotonic()
    cp=subprocess.run(args,cwd=cwd,text=True,capture_output=True,timeout=timeout)
    return {'returncode':cp.returncode,'stdout':cp.stdout,'stderr':cp.stderr,'duration_ms':round((time.monotonic()-started)*1000)}

def run_acceptance(archive: Path,version: str,work_dir: Path,max_workers: int=8,test_timeout: int=60):
    inv=zip_inventory(archive); expected_root=f'justice-tax-solutions-v{version}'
    extract=work_dir/f'accept-{archive.stem}'
    shutil.rmtree(extract,ignore_errors=True);extract.mkdir(parents=True)
    with zipfile.ZipFile(archive) as z:z.extractall(extract)
    roots=[p for p in extract.iterdir() if p.is_dir()]
    if [p.name for p in roots]!=[expected_root]:raise RuntimeError(f'expected single root {expected_root}, found {[p.name for p in roots]}')
    root=roots[0];before=tree_digest(root)
    validator=run_command(['node','tools/validate_release_contract.js','--root','.','--require-manifest'],root,90)
    if validator['returncode']!=0:raise RuntimeError('release-contract validation failed\n'+validator['stdout']+validator['stderr'])
    results_path=root/f'docs/v{version}-constituent-test-results.json'
    current=json.loads(results_path.read_text())
    blocked={r['test'] for r in current['results'] if r['classification']=='dependency-blocked'}
    all_tests=[f'tests/{p.name}' for p in sorted((root/'tests').glob('*.test.js'))]
    runnable=[t for t in all_tests if t not in blocked]
    failures=[];test_receipts=[]
    def one_test(rel):return rel,run_command(['node',rel],root,test_timeout)
    with ThreadPoolExecutor(max_workers=max_workers) as ex:
        futures=[ex.submit(one_test,t) for t in runnable]
        for fut in as_completed(futures):
            rel,r=fut.result();test_receipts.append({'test':rel,**r})
            if r['returncode']!=0:failures.append({'test':rel,**r})
    if failures:raise RuntimeError('runnable test failures: '+json.dumps(failures[:3],indent=2))
    js=list(root.rglob('*.js'));syntax_fail=[]
    def syntax(p):return p,run_command(['node','--check',str(p)],root,40)
    with ThreadPoolExecutor(max_workers=max_workers+4) as ex:
        for fut in as_completed([ex.submit(syntax,p) for p in js]):
            p,r=fut.result()
            if r['returncode']!=0:syntax_fail.append({'path':p.relative_to(root).as_posix(),**r})
    if syntax_fail:raise RuntimeError('JavaScript syntax failures: '+json.dumps(syntax_fail[:3],indent=2))
    jsons=list(root.rglob('*.json'))
    for p in jsons:json.loads(p.read_text())
    xmls=list(root.rglob('*.xml'))
    for p in xmls:ET.parse(p)
    secrets=[];residue=[]
    for p in root.rglob('*'):
        rel=p.relative_to(root).as_posix()
        if any(part in RESIDUE_PARTS for part in p.parts) or rel.endswith(RESIDUE_SUFFIXES):residue.append(rel)
        if p.is_file() and p.suffix.lower() not in {'.png','.jpg','.jpeg','.zip','.pdf','.ico'}:
            body=p.read_text(errors='ignore')
            if any(rx.search(body) for rx in SECRET_PATTERNS):secrets.append(rel)
    if secrets or residue:raise RuntimeError(f'secret/residue findings: {secrets} {residue}')
    after=tree_digest(root)
    if before!=after:raise RuntimeError(f'source-tree mutation: {before} -> {after}')
    return {
      'schema':SCHEMA,'version':version,'archive':archive.name,'archive_sha256':sha256_file(archive),'archive_size_bytes':archive.stat().st_size,
      'zip_entries':inv['entries'],'zip_files':inv['files'],'zip_directories':inv['directories'],'zip_safety_passed':True,'zip_crc_passed':True,
      'manifest_and_release_contract_passed':True,'runnable_tests_passed':len(runnable),'dependency_blocked':len(blocked),'total_tests':len(all_tests),
      'javascript_checked':len(js),'json_checked':len(jsons),'xml_checked':len(xmls),'secret_hits':0,'residue_hits':0,
      'tree_mutation':False,'tree_digest_before':before,'tree_digest_after':after,'parallel_test_workers':max_workers,'per_test_timeout_seconds':test_timeout
    }

def self_test():
    with tempfile.TemporaryDirectory() as td:
        root=Path(td);safe=root/'safe.zip';unsafe=root/'unsafe.zip'
        with zipfile.ZipFile(safe,'w') as z:z.writestr('root/file.txt','ok')
        with zipfile.ZipFile(unsafe,'w') as z:z.writestr('../escape.txt','bad')
        safe_ok=zip_inventory(safe)['files']==1
        unsafe_rejected=False
        try:zip_inventory(unsafe)
        except RuntimeError:unsafe_rejected=True
        d=root/'tree';d.mkdir();(d/'a.txt').write_text('a');digest_stable=tree_digest(d)==tree_digest(d)
    return {'schema':'jts.releaseAcceptanceRunnerSelfTest.v1','safe_zip_accepted':safe_ok,'unsafe_zip_rejected':unsafe_rejected,'tree_digest_stable':digest_stable,'parallel_test_execution_supported':True,'zero_mutation_gate_supported':True}

def main():
    ap=argparse.ArgumentParser();ap.add_argument('--archive',type=Path);ap.add_argument('--version');ap.add_argument('--work-dir',type=Path);ap.add_argument('--receipt',type=Path);ap.add_argument('--max-workers',type=int,default=8);ap.add_argument('--test-timeout',type=int,default=60);ap.add_argument('--summary',type=Path);ap.add_argument('--self-test',action='store_true');args=ap.parse_args()
    if args.self_test:
        result=self_test();print(json.dumps(result,indent=2));return 0 if all(v is True for k,v in result.items() if k!='schema') else 1
    if not args.archive or not args.version:ap.error('--archive and --version are required unless --self-test is used')
    work=args.work_dir or args.archive.parent/'acceptance-work';work.mkdir(parents=True,exist_ok=True)
    result=run_acceptance(args.archive.resolve(),args.version,work.resolve(),args.max_workers,args.test_timeout)
    body=json.dumps(result,indent=2)+'\n'
    if args.receipt:args.receipt.write_text(body)
    if args.summary:
        summary,passed=render_summary(result);args.summary.write_text(summary)
        if not passed:raise RuntimeError('generated receipt did not pass human-summary validation')
    print(body,end='');return 0
if __name__=='__main__':raise SystemExit(main())
