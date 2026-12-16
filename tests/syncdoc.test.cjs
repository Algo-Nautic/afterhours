const assert = require('assert');
const { uuidFrom, mergeStamped } = require('../syncdoc.js');
assert.match(uuidFrom(new Uint8Array(32).fill(171)), /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-a[0-9a-f]{3}-[0-9a-f]{12}$/);
// newest change per key wins; restores (r:0) propagate
let m = mergeStamped({ a: { r: 1, at: 5 }, b: { r: 1, at: 1 } }, { b: { r: 0, at: 9 }, c: { r: 1, at: 2 } });
assert.deepStrictEqual(m.value, { a: { r: 1, at: 5 }, b: { r: 0, at: 9 }, c: { r: 1, at: 2 } });
assert.ok(m.pull && m.push);
m = mergeStamped({ a: { at: 3 } }, { a: { at: 3 } }); assert.ok(!m.pull && !m.push);
m = mergeStamped({}, null); assert.deepStrictEqual(m.value, {}); assert.ok(!m.push);
console.log('syncdoc ok');
