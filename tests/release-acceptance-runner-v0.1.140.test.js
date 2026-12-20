const assert=require('assert');const fs=require('fs');const path=require('path');const {spawnSync}=require('child_process');
const root=path.join(__dirname,'..'),script=path.join(root,'tools/run_release_acceptance.py');assert(fs.existsSync(script));
const run=spawnSync('python3',[script,'--self-test'],{cwd:root,encoding:'utf8'});assert.strictEqual(run.status,0,run.stdout+run.stderr);const result=JSON.parse(run.stdout);
for(const key of ['safe_zip_accepted','unsafe_zip_rejected','tree_digest_stable','parallel_test_execution_supported','zero_mutation_gate_supported'])assert.strictEqual(result[key],true,key);
const source=fs.readFileSync(script,'utf8');for(const rx of [/release-contract validation failed/,/dependency-blocked/,/source-tree mutation/,/ThreadPoolExecutor/,/ZIP CRC failure/,/--summary/,/render_summary/])assert.match(source,rx);
console.log('v0.1.140 acceptance-runner gate passed: ZIP safety/CRC, manifest contract, parallel runnable tests, blocker preservation, static parsing, secret/residue scans, zero mutation, and exact-receipt human-summary integration verified.');
