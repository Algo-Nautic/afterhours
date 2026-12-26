'use strict';
const assert = require('node:assert'), { narrow, typed } = require('../filters.js');
const L = [{ id: 1, s: 1, l: 1, h: 1 }, { id: 2, s: 1 }, { id: 3, l: 1 }, { id: 4 }], is = { saved: t => !!t.s, loved: t => !!t.l, heard: t => !!t.h }, ids = (...k) => narrow(L, new Set(k), is).map(t => t.id);
assert.deepStrictEqual(ids(), [1, 2, 3, 4]); assert.deepStrictEqual(ids('saved'), [1, 2]); assert.deepStrictEqual(ids('loved'), [1, 3]); assert.deepStrictEqual(ids('fresh'), [2, 3, 4]); assert.deepStrictEqual(ids('saved', 'loved', 'fresh'), []); assert.deepStrictEqual(ids('saved', 'fresh'), [2]);
const T = [{ k: 'b side one' }, { k: 'one love' }, { k: 'two' }], f = x => x.toLowerCase(), key = t => t.k;
assert.deepStrictEqual(typed(T, ' ONE ', f, key), [T[0], T[1]], 'keeps the order of the list'); assert.deepStrictEqual(typed(T, 'one b', f, key), [T[0]]); assert.strictEqual(typed(T, '  ', f, key), T);
console.log('filters ok');
