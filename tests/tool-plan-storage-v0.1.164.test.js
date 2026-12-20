const assert=require('node:assert/strict');
const {savePlan,loadPlan,clearPlan}=require('../public/tax-help-tool-finder');
const plan={schema:'jts-tax-tool-plan-v1',tools:[{id:'refund'}]};
assert.throws(()=>savePlan(plan));assert.throws(()=>clearPlan());
const store=new Map();global.localStorage={setItem:(k,v)=>store.set(k,v),getItem:k=>store.get(k)??null,removeItem:k=>store.delete(k)};
savePlan(plan);assert.deepEqual(loadPlan(),plan);clearPlan();assert.equal(loadPlan(),null);
global.localStorage.setItem=()=>{throw Error('blocked')};assert.throws(()=>savePlan(plan));
console.log('PASS storage availability and plan round trip');
