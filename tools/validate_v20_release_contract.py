#!/usr/bin/env python3
from __future__ import annotations
import argparse,json,re,sys
from pathlib import Path
sys.dont_write_bytecode=True

def load(p): return json.loads(p.read_text())
def main():
  ap=argparse.ArgumentParser();ap.add_argument('--root',type=Path,default=Path('.'));a=ap.parse_args();r=a.root.resolve();issues=[]
  pkg=load(r/'package.json');v=pkg.get('version')
  if v!='0.1.142': issues.append('current package version must be 0.1.142')
  bind=load(r/'V20_ARTIFACT_BINDING_AND_ROUTING_RECEIPT.json')
  if bind.get('packet',{}).get('sha256')!='c0f328d2184c092b8a4ad68a18709e6890496788e15256549ccad700d82c9def': issues.append('preserved V20 packet identity mismatch')
  if bind.get('selected_authoritative_base',{}).get('sha256')!='eb37562856613ce3f7b3615886871be99ee3e95f7b00a9f81c0030390f989793': issues.append('preserved V20 base artifact identity mismatch')
  home=(r/'public/index.html').read_text();es=(r/'public/es/index.html').read_text()
  h1=re.search(r'<h1>(.*?)</h1>',home,re.S);eh1=re.search(r'<h1>(.*?)</h1>',es,re.S)
  if not h1 or len(re.findall(r"[\w’'-]+",re.sub('<[^>]+>','',h1.group(1))))>14: issues.append('English H1 exceeds inherited V20 target')
  if not eh1 or len(re.findall(r"[\wáéíóúñüÁÉÍÓÚÑÜ’'-]+",re.sub('<[^>]+>','',eh1.group(1))))>14: issues.append('Spanish H1 exceeds inherited V20 target')
  required=['V20_ARTIFACT_BINDING_AND_ROUTING_RECEIPT.json','docs/v0.1.139-live-capability-acceptance.json','docs/v0.1.139-homepage-simplicity-acceptance.json','docs/v0.1.139-spanish-live-acceptance.json','docs/v0.1.139-payment-readiness-acceptance.json','docs/v0.1.139-ai-tools-readiness-acceptance.json','docs/v0.1.139-data-continuity-acceptance.json','docs/v0.1.139-portfolio-product-record.json','public/v20-live-readiness.html','public/es/v20-live-readiness.html','src/v20LivePortfolio.js','DEPLOYMENT_HANDOFF.json']
  for rel in required:
    if not (r/rel).exists(): issues.append('missing '+rel)
  cap=load(r/'docs/v0.1.139-live-capability-acceptance.json')
  if cap.get('version')!='0.1.139' or cap.get('accepted') is not False or cap.get('homepage')!='PASS' or cap.get('spanish')!='FAIL': issues.append('historical V20 live capability evidence changed')
  portfolio=load(r/'docs/v0.1.139-portfolio-product-record.json')
  if portfolio.get('authoritativeVersion')!='0.1.139' or portfolio.get('state')!='BLOCKED_OWNER_SETUP' or portfolio.get('artifactSha256') is not None: issues.append('historical V20 portfolio record changed')
  hand=load(r/'DEPLOYMENT_HANDOFF.json')
  if hand.get('version')!='0.1.142' or hand.get('repository')!='neutralboardroom/justice-tax-solutions-app': issues.append('current V22 deployment handoff identity mismatch')
  if hand.get('staging',{}).get('state')!='NOT_STAGED' or hand.get('staging',{}).get('exactCommitVerified') is not False: issues.append('staging must remain unclaimed')
  if hand.get('production',{}).get('state')!='NOT_PROMOTED' or hand.get('production',{}).get('uncachedLiveVerified') is not False: issues.append('production must remain unclaimed')
  if hand.get('authorization',{}).get('state')!='DRAFT_NOT_ACTIVE' or hand.get('secretsIncluded') is not False: issues.append('current deployment handoff must remain inactive and secret-free')
  for p in r.rglob('*'):
    if p.is_file() and p.name in {'.env','.env.production','.env.local'}: issues.append('secret environment file packaged: '+p.relative_to(r).as_posix())
  out={'schema':'jts.v20PreservationUnderV22Validation.v1','version':v,'ok':not issues,'issues':issues}
  print(json.dumps(out,indent=2));return 0 if not issues else 1
if __name__=='__main__': raise SystemExit(main())
