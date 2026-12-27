'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { settle, spring, dim, lum, read } = require('../room.js');

test('a sheet comes to rest where it was heading', () => {
 assert.equal(settle(.2, 0), 0); assert.equal(settle(.7, 0), 1);
 assert.equal(settle(.2, 3), 1, 'thrown up from low down'); assert.equal(settle(.9, -3), 0, 'thrown down from high up');
});
test('the spring reaches its end soon, never passes it from rest, and keeps the speed of the finger', () => {
 let s = { p: 0, v: 0 }, most = 0; for (let i = 0; i < 40; i++) { s = spring(s, 1, 1 / 60); most = Math.max(most, s.p); }
 assert.ok(Math.abs(s.p - 1) < .01, 'there within 0.7 s'); assert.ok(most < 1.02);
 assert.ok(spring({ p: .5, v: 5 }, 1, .016).p > spring({ p: .5, v: 0 }, 1, .016).p);
 assert.ok(Math.abs(spring({ p: 0, v: 0 }, 1, .032).p - spring(spring({ p: 0, v: 0 }, 1, .016), 1, .016).p) < 1e-9, 'a missed frame changes nothing');
});
test('text on the light of any cover keeps 4.5 to 1', () => {
 const ink = [[0xf4, 0xf1, 0xea], [0xd4, 0xd0, 0xc7], [0xb5, 0xb0, 0xa6]];
 for (let r = 0; r < 256; r += 51) for (let g = 0; g < 256; g += 51) for (let b = 0; b < 256; b += 51) {
  const c = dim([r, g, b, 255], .05), l = lum(c[0], c[1], c[2]); assert.ok(l <= .0501, [r, g, b] + ' → ' + c);
  for (const t of ink) assert.ok((lum(...t) + .05) / (l + .05) >= 4.5);
 }
 assert.deepEqual([...dim([10, 12, 9, 255], .05)], [10, 12, 9, 255], 'a dark cover is left alone');
});
test('a sign at the start of a control becomes an icon; the words stay as they were', () => {
 assert.deepEqual(read('▶ Play'), ['play', '▶', ' Play']); assert.deepEqual(read('⤓ Keep offline'), ['keep', '⤓', ' Keep offline']);
 assert.equal(read('Play'), null); assert.equal(read(''), null);
 for (const t of ['♥ Loved', '▶\uFE0E Play', ' ＋ New']) { const r = read(t); assert.equal(r[1] + r[2], t); }
});
