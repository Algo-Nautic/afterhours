'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), { busy, watch, LEAST, LAG } = require('./lib/spare.cjs');
test('a check counts only when the Mac had room to play', () => {
 assert.equal(busy({ idle: LEAST, lag: LAG }), false); assert.equal(busy({ idle: LEAST - 1, lag: 0 }), true); assert.equal(busy({ idle: 90, lag: LAG + 1 }), true);
});
test('it measures and starts again after each reading', async () => {
 const w = watch(); await new Promise(r => setTimeout(r, 1300)); const end = performance.now() + 1300; while (performance.now() < end); await new Promise(r => setTimeout(r, 50));
 const a = w.take(); assert.ok(a.idle < 100 && a.idle >= 0); assert.ok(a.lag > LAG && a.busy, 'a blocked second is noticed'); assert.deepEqual(w.take(), { idle: 100, lag: 0, busy: false }); w.stop();
});
