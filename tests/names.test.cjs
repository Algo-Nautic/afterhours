'use strict';
const assert = require('node:assert/strict'), N = require('../names.js');
const lib = { id: 'vault-1', title: 'Trk 01', artist: 'X', album: 'A', vault: { requestNumber: 7 } }, row = { ...lib, requestedNumber: 7 }, other = { id: 'vault-2', title: 'Trk 01', artist: 'X', vault: {} };
assert.equal(N.keyOf(lib), 'req-7'); assert.equal(N.keyOf(row), 'req-7'); assert.equal(N.keyOf(other), 'vault-2');
const e = N.entry(lib, '  My   song\n', 'X', 5); assert.deepEqual(e, { at: 5, t: 'My song', a: '' }, 'only what differs is kept');
const seen = new WeakMap(), [a, b, c] = N.over([lib, row, other], { 'req-7': e }, seen);
assert.deepEqual([a.title, a.artist, a.album, b.title, c], ['My song', 'X', 'A', 'My song', other], 'every copy of the song, no other'); assert.equal(lib.title, 'Trk 01', 'the row itself is untouched');
assert.equal(N.over([lib], { 'req-7': e }, seen)[0], a, 'the same copy each time'); assert.equal(a.vault, lib.vault);
assert.deepEqual(N.faces(a).map(x => x.title), ['My song', 'Trk 01']); assert.deepEqual(N.faces(lib), [lib]);
// renaming a renamed song starts from its own name; empty or its own name takes yours away
assert.equal(N.over([a], { 'req-7': { at: 6, t: 'Third', a: 'Y' } })[0].named.title, 'Trk 01'); assert.deepEqual(N.entry(a, 'Trk 01', '', 9), { at: 9, t: '', a: '' }); assert.equal(N.over([lib], { 'req-7': { at: 9, t: '', a: '' } })[0], lib);
assert.equal(N.over([{ ...lib, demo: true }], { 'req-7': e })[0].title, 'Trk 01'); assert.equal(N.clean('x'.repeat(500)).length, 200);
console.log('names ok');
