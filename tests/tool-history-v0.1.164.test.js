const assert=require('node:assert/strict');
const {recent}=require('../public/tool-catalog');
const now=Date.now();
assert.deepEqual(recent([{id:'refund',time:now-5},{id:'records',time:now-2},{id:'refund',time:now-1}],now),[{id:'refund',time:now-1},{id:'records',time:now-2}]);
assert.deepEqual(recent([null,{id:'refund',time:now+1},{id:'records',time:now-604800000},{id:'bogus',time:now},{id:'refund',time:'invalid'}],now),[]);
assert.deepEqual(recent({id:'refund'},now),[]);
assert.deepEqual(recent([{id:'refund',time:now,private:'discard'}],now),[{id:'refund',time:now}]);
console.log('PASS history ordering, expiration, invalid input and field minimization');
