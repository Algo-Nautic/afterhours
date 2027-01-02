'use strict';
const assert = require('node:assert/strict'), A = require('../arrived.js');
const at = (d, h = 12) => new Date(2027, 0, d, h).getTime(), now = at(10, 1), have = { 1: 'a', 2: 'b', 3: 'c', 4: 'd', 6: 'a' };
const r = (number, x) => ({ number, ...x }), days = A.byDay([r(1, { open: { addedAt: at(9, 23) } }), r(2, { soulseek: { addedAt: at(10, 0) + 1 } }), r(3, { discovery: { authorizedAt: new Date(at(1)).toISOString() } }), r(4, {}), r(5, { open: { addedAt: now } }), r(6, { owned: { addedAt: at(2) } }), r(7, { open: { addedAt: 'x' } })], x => have[x.number] && { id: have[x.number] });
assert.deepEqual(days.map(d => [new Date(d.day).getDate(), d.songs.map(s => s.id)]), [[10, ['b']], [9, ['a']], [1, ['c']]], 'midnight divides days; not here, undated and repeated songs are left out');
assert.equal(A.label(days[0].day, now), 'Today'); assert.equal(A.label(days[1].day, now), 'Yesterday'); assert(!/2027/.test(A.label(days[2].day, now))); assert(/2026/.test(A.label(new Date(2026, 5, 1).getTime(), now)));
assert.deepEqual(A.byDay(null, () => null), []);
console.log('arrived ok');
