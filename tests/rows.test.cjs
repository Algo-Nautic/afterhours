'use strict';
const assert = require('node:assert'), { heights, pad, range, enough, picked, middle } = require('../rows.js');
// heights: against a plain list of numbers
let seed = 7; const rnd = n => (seed = seed * 1103515245 + 12345 & 0x7fffffff) % n;
for (const n of [1, 2, 7, 64, 1000, 12008]) {
 const m = heights(n, 57), plain = Array(n).fill(57); assert.strictEqual(m.total, n * 57);
 for (let k = 0; k < 200; k++) { const i = rnd(n), h = 40 + rnd(90); assert.strictEqual(m.set(i, h), h - plain[i]); plain[i] = h; }
 const tops = [0]; for (const h of plain) tops.push(tops.at(-1) + h);
 for (let k = 0; k < 300; k++) { const i = rnd(n + 1); assert.strictEqual(m.top(i), tops[i]); if (i < n) { assert.strictEqual(m.at(tops[i]), i, 'a row starts at its top'); assert.strictEqual(m.at(tops[i] + plain[i] - .5), i, 'and ends before the next'); } }
 assert.strictEqual(m.at(-500), 0); assert.strictEqual(m.at(1e9), n - 1); assert.strictEqual(m.total, tops[n]);
}
{ const m = heights(10, 50); for (const h of [0, -4, NaN, undefined, 50.01]) assert.strictEqual(m.set(3, h), 0); assert.strictEqual(m.total, 500, 'a hidden or unchanged row changes nothing'); }
// what to draw
const m = heights(12000, 68), view = 844;
for (const dir of [-1, 0, 1]) for (const y of [-3000, 0, 5, 400000, 12000 * 68 - view, 1e8]) {
 const [a, b] = range(m, y, view, dir); assert(a >= 0 && b <= 12000 && b > a && b - a < 60, [y, a, b].join()); assert(enough(m, a, b, y, view, dir), 'a fresh range is enough');
 if (y >= 0 && y < 12000 * 68) assert(m.top(a) <= y && m.top(b) >= Math.min(m.total, y + view), 'the screen is covered');
}
const [a, b] = range(m, 400000, view, 1); assert(m.top(b) - 400000 - view > 400000 - m.top(a), 'more is drawn where you are going');
assert(enough(m, a, b, 400000 + 100, view, 1), 'a small scroll changes nothing'); assert(!enough(m, a, b, 400000 + 1200, view, 1)); assert(!enough(m, a, b, 300000, view, -1));
assert.deepStrictEqual(range(heights(0, 68), 0, view), [0, 0]); assert.deepStrictEqual(range(heights(3, 68), 0, view), [0, 3]); assert(pad(800, 1)[1] > pad(800, 1)[0] && pad(800, -1)[0] > pad(800, -1)[1]);
// rows being held stay, with their neighbours
assert.deepStrictEqual(picked(5, 8, [], 100), [5, 6, 7]); assert.deepStrictEqual(picked(5, 8, [0, 6], 100), [0, 1, 5, 6, 7]); assert.deepStrictEqual(picked(5, 8, [99], 100), [5, 6, 7, 98, 99]); assert.deepStrictEqual(picked(5, 8, [8], 100), [5, 6, 7, 8, 9]);
assert.strictEqual(middle([57, 107, 57, 81, 57]), 57);
console.log('rows ok');
