'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), { SIZE, keep, turn, top, names, tilt } = require('../pile.js');
test('the pile keeps its order while new picks go underneath', () => {
 assert.deepEqual(keep(['a', 'b'], ['c', 'b', 'd']), ['a', 'b', 'c', 'd']);
 assert.deepEqual(keep(['a', 'b'], ['c'], id => id !== 'a'), ['b', 'c']);
 assert.equal(keep([], Array.from({ length: 30 }, (_, i) => 's' + i)).length, SIZE);
});
test('turning goes round and back', () => {
 assert.deepEqual(turn(['a', 'b', 'c'], 1), ['b', 'c', 'a']); assert.deepEqual(turn(turn(['a', 'b', 'c'], 1), -1), ['a', 'b', 'c']); assert.deepEqual(turn([], 1), []);
});
test('a song comes to the top once', () => { assert.deepEqual(top(['a', 'b', 'c'], 'b'), ['b', 'c', 'a']); assert.deepEqual(top(['a'], 'x'), ['x', 'a']); });
test('what follows, in words', () => {
 assert.equal(names([], 0), ''); assert.equal(names(['One'], 0), 'Then One'); assert.equal(names(['One', 'Two'], 0), 'Then One and Two'); assert.equal(names(['One', 'Two'], 9), 'Then One, Two and 9 more');
});
test('a sleeve always lies at the same angle', () => { assert.equal(tilt('abc'), tilt('abc')); for (const x of ['a', 'b7', 'zz']) assert(Math.abs(tilt(x)) <= 2.5); });
