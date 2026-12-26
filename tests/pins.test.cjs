'use strict';
const assert = require('node:assert'), { MAX, clean, toggle, move } = require('../pins.js');
assert.deepStrictEqual(clean(['pl:a', 'album:b', 'pl:a', 'all', 7, null, 'pl:']), ['pl:a', 'album:b']); assert.deepStrictEqual(clean({ x: 1 }), []);
let l = toggle(toggle(toggle([], 'pl:a'), 'album:b'), 'artist:c'); assert.deepStrictEqual(l, ['pl:a', 'album:b', 'artist:c']);
assert.deepStrictEqual(toggle(l, 'album:b'), ['pl:a', 'artist:c']); assert.strictEqual(toggle(l, 'home'), l, 'only places can be pinned');
const full = Array.from({ length: MAX }, (_, i) => 'pl:' + i); assert.strictEqual(toggle(full, 'pl:x'), full); assert.strictEqual(toggle(full, 'pl:0').length, MAX - 1);
assert.deepStrictEqual(move(l, 'artist:c', -1), ['pl:a', 'artist:c', 'album:b']); assert.strictEqual(move(l, 'pl:a', -1), l); assert.strictEqual(move(l, 'artist:c', 1), l); assert.strictEqual(move(l, 'pl:no', 1), l);
assert.deepStrictEqual(move(l, 'pl:a', 1, ['pl:a', 'artist:c']), ['artist:c', 'album:b', 'pl:a'], 'a hidden pin (deleted playlist) keeps its place');
console.log('pins ok');
