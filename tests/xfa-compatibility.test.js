const assert = require('assert');
const xfa = require('../src/xfaCompatibility');
assert.strictEqual(xfa.hasXfa(Buffer.from('/XFA something','latin1')), true);
assert.strictEqual(xfa.hasXfa(Buffer.from('/AcroForm something','latin1')), false);
assert.strictEqual(xfa.hasAcroForm(Buffer.from('/AcroForm something','latin1')), true);
console.log('xfa-compatibility tests passed');
