'use strict';
const assert = require('node:assert'), deck = require('../deck.js'), rf = require('../riffle.js'), panel = require('../panel.js');
// deck.js: where a pull ends
assert.strictEqual(deck.rest(.5, 0), 1); assert.strictEqual(deck.rest(-.5, 0), -1); assert.strictEqual(deck.rest(.2, 0), 0, 'a short pull goes back');
assert.strictEqual(deck.rest(.15, 3), 1, 'a quick flick'); assert.strictEqual(deck.rest(.15, -3), 0, 'thrown back'); assert.strictEqual(deck.rest(.02, 9), 0, 'a tremble');
const flat = deck.pose(0); assert.deepStrictEqual([flat.x, flat.scale, flat.turn, flat.dark].map(Math.abs), [0, 1, 0, 0]); assert.strictEqual(deck.pose(.4).x, .4, 'follows the finger one to one'); assert(deck.pose(-1).turn < 0 && deck.pose(1).turn > 0);
assert(Math.abs(deck.stretch(1)) < .25 && deck.stretch(-1) < 0 && deck.stretch(2) > deck.stretch(1));
{ let s = { p: 0, v: 0 }, top = 0; for (let i = 0; i < 90; i++) { s = deck.spring(s, 1, 1 / 60); top = Math.max(top, s.p); } assert(Math.abs(s.p - 1) < .002 && Math.abs(s.v) < .02, 'comes to rest'); assert(top > 1 && top < 1.06, 'a breath of overshoot'); }
// riffle.js
const songs = [{ id: 1, album: 'Beta', artist: 'X, Y' }, { id: 2, album: 'beta', artist: 'Z' }, { id: 3, album: 'Älpha', artist: 'Y' }, { id: 4, album: '', artist: 'Y' }, { id: 5, album: 'Unknown Album', artist: null }, { id: 6, album: '99', artist: 'X' }];
const al = rf.records(songs, 'album'); assert.deepStrictEqual(al.map(r => [r.name, r.n, !!r.mixed]), [['99', 1, false], ['Älpha', 1, false], ['Beta', 2, true]]);
assert.deepStrictEqual(rf.records(songs, 'artist', s => String(s ?? '').split(', ')).map(r => [r.name, r.n]), [['X', 2], ['Y', 3], ['Z', 1]]);
assert.deepStrictEqual(rf.letters(al), [{ l: '#', i: 0 }, { l: 'A', i: 1 }, { l: 'B', i: 2 }]); assert.deepStrictEqual(rf.records([], 'album'), []);
assert.strictEqual(Math.abs(rf.stand(0).turn), 0); assert(rf.stand(1).turn < 0 && rf.stand(-1).turn > 0); assert(rf.stand(2).x > rf.stand(1).x && rf.stand(3).z < rf.stand(2).z); assert(!rf.stand(7).show);
assert.strictEqual(rf.lean(99), 13); assert.strictEqual(rf.lean(-99), -13);
// panel.js
const T = 2 * Math.PI; assert.strictEqual(panel.turned(30, T / 2), 60); assert.strictEqual(panel.turned(110, T), 120); assert.strictEqual(panel.turned(10, -T), 0); assert.strictEqual(panel.shownAs(0), 5); assert.strictEqual(panel.shownAs(33), 35);
assert(Math.abs(panel.between(T - .1, .1) - .2) < 1e-9, 'across twelve o’clock'); assert(Math.abs(panel.between(.1, T - .1) + .2) < 1e-9);
console.log('hands ok');
