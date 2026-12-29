'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { levels, pack, unpack, keep, mask, addMark, removeMark, nameMark, setLoop, outside, lap } = require('../passages.js');
const { detector } = require('../playlog.js');

test('levels follow the loud and quiet parts, survive packing, and are never invented', () => {
 const d = Float32Array.from({ length: 8000 }, (_, i) => (i < 4000 ? .05 : .5) * (i % 2 ? 1 : -1)), l = levels([d, d]);
 assert.equal(l.length, 400); assert.equal(l[399], 255); assert.ok(l[0] > 20 && l[0] < 30);
 assert.deepEqual(unpack(pack(l)), l);
 assert.equal(levels([new Float32Array(8000)]), null, 'silence'); assert.equal(levels([new Float32Array(10)]), null, 'too short'); assert.equal(levels([]), null);
 const h = [...decodeURIComponent(mask(l, 10)).matchAll(/height="([\d.]+)"/g)].map(m => +m[1]); assert.equal(h.length, 10); assert.ok(h[0] < 4 && h[9] === 32);
});
test('the store keeps the newest songs only', () => {
 let s = []; for (let i = 0; i < 305; i++) s = keep(s, 'id' + i, 'x'); assert.equal(s.length, 300); assert.equal(s[0][0], 'id5');
 s = keep(s, 'id5', 'y'); assert.equal(s.length, 300); assert.deepEqual(s.at(-1), ['id5', 'y']);
});
test('moments are sorted, never doubled, named and removed', () => {
 let m = addMark(addMark([], 30), 10); assert.deepEqual(m.map(x => x.t), [10, 30]);
 assert.equal(addMark(m, 10.3), m); assert.equal(addMark(m, NaN), m); assert.equal(addMark(m, -1), m);
 m = nameMark(m, 10, '  the drop  '); assert.equal(m[0].n, 'the drop'); assert.equal(nameMark(m, 10, 'x'.repeat(99))[0].n.length, 40);
 assert.deepEqual(removeMark(m, 10).map(x => x.t), [30]);
});
test('the loop needs half a second, stays inside the song, and the third press clears it', () => {
 const a = setLoop(null, 20, 100); assert.deepEqual(a, { a: 20, b: null });
 assert.equal(setLoop(a, 20.3, 100), a, 'too close'); assert.deepEqual(setLoop(a, 8, 100), { a: 8, b: 20 }, 'B before A: swapped');
 assert.equal(setLoop(a, 100, 100).b, 99); assert.equal(setLoop(null, 99.5, 100), null); assert.equal(setLoop(null, 5, NaN), null);
 assert.equal(setLoop({ a: 1, b: 2 }, 50, 100), null);
});
test('a lap ends at B, and only a place outside counts as leaving', () => {
 const l = { a: 10, b: 20 };
 assert.equal(lap(l, 15), null); assert.ok(Math.abs(lap(l, 19.7) - .3) < 1e-9); assert.equal(lap(l, 19.96), 'wrap'); assert.equal(lap(l, 20.8), 'wrap');
 assert.equal(outside(l, 15), false); assert.equal(outside(l, 9.9), false); assert.equal(outside(l, 3), true); assert.equal(outside(l, 21), true); assert.equal(outside({ a: 10, b: null }, 3), false);
});
test('the rewind alarm lets the loop go back to A and nothing else', () => {
 const run = (seek, landed) => { const d = detector(), n = { track: 't', playing: true, rate: 1, duration: 100, session: 1 }; d.see({ ...n, pos: 20, t: 0 }); if (seek) d.seek(seek); return d.see({ ...n, pos: landed, t: 100 }); };
 const loop = { to: 10, user: false, by: 'passages.js:1' };
 assert.equal(run(loop, 10.1), null);
 assert.ok(run(loop, 2), 'landed somewhere else'); assert.ok(run({ ...loop, by: 'app.js:1' }, 10), 'another module'); assert.ok(run(null, 10), 'nobody asked');
 const d = detector(), n = { track: 't', playing: true, session: 1 }; d.see({ ...n, pos: 20, t: 0 }); d.seek(loop); d.seek({ to: 10, user: false, by: 'background.js:9' }); assert.equal(d.see({ ...n, pos: 10, t: 100 }), null, 'the swap to memory repeats it');
});
