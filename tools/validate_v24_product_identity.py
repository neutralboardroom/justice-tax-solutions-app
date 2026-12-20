#!/usr/bin/env python3
import json
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
EXPECTED={
 'version':'0.1.142','product_id':'justice-tax-solutions','repository':'neutralboardroom/justice-tax-solutions-app',
 'domain':'justicetaxsolutions.com','predecessor_sha':'24e5cfd9510f62a77b5b7f77bffc889f76cf2575f82a3379745408544b128253',
 'packet_sha':'3246e0cfb62aa75ecca4d18fe1a907fbbde2f1d98a5872f0545b1524330207c7'
}
def load(name): return json.loads((ROOT/name).read_text())
def validate():
    issues=[]
    pkg=load('package.json'); dec=load('BUILDER_SELECTION_DECLARATION.json'); clo=load('V24_PRODUCT_IDENTITY_CLOSURE.json'); hand=load('DEPLOYMENT_HANDOFF.json')
    if pkg.get('name')!='justice-tax-solutions' or pkg.get('version')!=EXPECTED['version']: issues.append('package identity mismatch')
    if dec.get('selected_role')!='PRODUCT_WORKER' or dec.get('selected_product_id')!=EXPECTED['product_id'] or dec.get('selected_workflow')!='EXISTING_LIVE_PRODUCT_UPGRADE' or dec.get('routing_confidence')!='HIGH' or dec.get('ambiguities')!=[]: issues.append('selection declaration mismatch')
    if clo.get('product_id')!=EXPECTED['product_id'] or clo.get('repository')!=EXPECTED['repository'] or clo.get('production_domain')!=EXPECTED['domain']: issues.append('product closure mismatch')
    if clo.get('predecessor',{}).get('sha256')!=EXPECTED['predecessor_sha'] or clo.get('authority',{}).get('sha256')!=EXPECTED['packet_sha']: issues.append('authority/predecessor mismatch')
    if hand.get('repository')!=EXPECTED['repository'] or hand.get('production',{}).get('domain')!=EXPECTED['domain']: issues.append('deployment handoff identity mismatch')
    return issues
if __name__=='__main__':
    issues=validate()
    if issues:
        print(json.dumps({'ok':False,'issues':issues},indent=2)); raise SystemExit(1)
    print(json.dumps({'ok':True,'version':EXPECTED['version'],'product_id':EXPECTED['product_id'],'role':'PRODUCT_WORKER','workflow':'EXISTING_LIVE_PRODUCT_UPGRADE'},indent=2))
