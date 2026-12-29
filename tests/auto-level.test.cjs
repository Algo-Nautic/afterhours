const assert = require('node:assert/strict');
const { measuredTrim } = require('../foresight.js');
for (const feature of [null, {}, {estimated:true,energy:1}, {energy:NaN}, {energy:1.1}, {energy:-1}])
  assert.equal(measuredTrim(feature),null,'Never act on estimated or invalid features');
assert.equal(measuredTrim({energy:.1}),1,'Quiet tracks are never boosted');
assert.equal(measuredTrim({energy:2/3}),1,'-18 dBFS target');
assert.ok(Math.abs(measuredTrim({energy:.8}) - 10 ** (-4 / 20)) < 1e-8);
for(let i=0;i<=100;i++){
  const trim=measuredTrim({energy:i/100});
  assert.ok(trim<=1 && trim>=10 ** (-12/20),'Keep the reduction within 12 dB');
}
