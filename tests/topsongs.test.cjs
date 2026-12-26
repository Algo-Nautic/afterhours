'use strict';
const assert = require('node:assert'), { top } = require('../topsongs.js');
const list = ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map(id => ({ id, k: id })).concat({ id: 'a2', k: 'a' }), key = t => t.k;
const plays = { a: { count: 2, last: 1 }, b: { count: 9 }, c: { count: 2, last: 5 }, d: { count: 1 }, e: { count: 1 }, f: { count: 1 }, g: { count: 0 } };
assert.deepStrictEqual(top(list, plays, key).map(x => [x.t.id, x.count]), [['b', 9], ['c', 2], ['a', 2], ['d', 1], ['e', 1]], 'most played first, latest breaks a tie, one per recording');
assert.deepStrictEqual(top(list, {}, key), []); assert.deepStrictEqual(top(list, undefined, key), []);
console.log('topsongs ok');
