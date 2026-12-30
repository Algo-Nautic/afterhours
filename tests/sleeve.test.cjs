'use strict';
const assert = require('node:assert'), { thrown, tab, way } = require('../sleeve.js');
assert(thrown(-130, 0, 390)); assert(!thrown(-60, 0, 390)); assert(thrown(-60, -.8, 390), 'a quick flick'); assert(!thrown(-60, .8, 390), 'coming back'); assert(!thrown(5, 2, 390), 'a tremble');
assert.deepStrictEqual(['home', 'all', 'album:x', 'pl:a', 'favorites', 'studio'].map(tab), [0, 1, 1, 2, 2, 3]); assert.strictEqual(way('home', 'studio'), 1); assert.strictEqual(way('playlists', 'all'), -1); assert.strictEqual(way('all', 'album:x'), 0);
console.log('sleeve ok');
