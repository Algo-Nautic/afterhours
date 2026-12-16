const assert=require('node:assert/strict'),K=require('../keychain.js');
const F=['brain','importer'];
// new device: nothing local, cloud has both → both applied, nothing pushed
let r=K.reconcile({brain:{v:'',at:0},importer:{v:'',at:0}},{brain:{v:'lgw_a',at:5},importer:{v:'imp',at:6}},F);
assert.deepEqual(r.apply,['brain','importer']);assert.deepEqual(r.push,[]);assert.equal(r.out.brain.v,'lgw_a');
// first device: cloud empty → push what is set
r=K.reconcile({brain:{v:'lgw_a',at:1},importer:{v:'',at:0}},null,F);
assert.deepEqual(r.push,['brain']);assert.deepEqual(r.apply,[]);
// newer local change wins and is pushed; newer remote wins and is applied
r=K.reconcile({brain:{v:'lgw_new',at:20},importer:{v:'old',at:3}},{brain:{v:'lgw_a',at:10},importer:{v:'newer',at:9}},F);
assert.equal(r.out.brain.v,'lgw_new');assert.deepEqual(r.push,['brain']);assert.deepEqual(r.apply,['importer']);
// forgetting everywhere: newer empty value wins
r=K.reconcile({brain:{v:'lgw_a',at:5}},{brain:{v:'',at:9}},['brain']);
assert.deepEqual(r.apply,['brain']);assert.equal(r.out.brain.v,'');
// rejected on one device only: local empty with the same timestamp keeps cloud untouched (no push, no apply)
r=K.reconcile({brain:{v:'',at:9}},{brain:{v:'lgw_a',at:9}},['brain']);
assert.deepEqual(r.push,[]);assert.deepEqual(r.apply,[]);
// fingerprints differ for different values; uuid shape accepted by the Worker
assert.notEqual(K.fp('a'),K.fp('b'));assert.equal(K.fp(''),K.fp(''));
assert.match(K.uuidFrom(new Uint8Array(32).map((_,i)=>i*7)),/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
console.log('Keychain tests passed');
