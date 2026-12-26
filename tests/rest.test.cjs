'use strict';
const assert = require('node:assert'), { resting, prune, monthAfter } = require('../rest.js');
const at = (y, m, d) => new Date(y, m - 1, d, 12).getTime(), date = t => { const d = new Date(t); return [d.getFullYear(), d.getMonth() + 1, d.getDate()]; };
assert.deepStrictEqual(date(monthAfter(at(2026, 12, 26))), [2027, 1, 26]); assert.deepStrictEqual(date(monthAfter(at(2026, 1, 31))), [2026, 2, 28]); assert.deepStrictEqual(date(monthAfter(at(2028, 1, 31))), [2028, 2, 29]);
const map = { a: 100, b: 50 }; assert.equal(resting(map, 'a', 99), true); assert.equal(resting(map, 'a', 100), false, 'back on the date'); assert.equal(resting(map, 'zz', 0), false); assert.equal(resting(undefined, 'a', 0), false);
assert.deepStrictEqual(prune(map, 60), { a: 100 }); for (const bad of [null, [], 'x', 5]) assert.deepStrictEqual(prune(bad, 0), {});
console.log('rest ok');
