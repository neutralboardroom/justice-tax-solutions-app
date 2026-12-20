const assert=require('assert');const path=require('path');const {validateRoot}=require('../tools/validate_release_contract.js');
const root=path.join(__dirname,'..'),result=validateRoot(root,{requireManifest:false});assert.strictEqual(result.ok,true,JSON.stringify(result.issues,null,2));
assert.deepStrictEqual(result.counts,{individuals:662,firms:114,profiles:776,relationships:643,classified:386,queued:390});assert.strictEqual(result.version,'0.1.142');
console.log('v0.1.131 release-contract gate passed: versions, counts, backfill reconciliation, dual progress, learning, ten adapters, exact receipt summaries and comparison, prompt successor, continuation, and pre-package evidence are consistent.');
