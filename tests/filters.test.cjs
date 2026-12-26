'use strict';
const assert = require('node:assert'), { narrow } = require('../filters.js');
const L = [{ id: 1, s: 1, l: 1, h: 1 }, { id: 2, s: 1 }, { id: 3, l: 1 }, { id: 4 }], is = { saved: t => !!t.s, loved: t => !!t.l, heard: t => !!t.h }, ids = (...k) => narrow(L, new Set(k), is).map(t => t.id);
assert.deepStrictEqual(ids(), [1, 2, 3, 4]); assert.deepStrictEqual(ids('saved'), [1, 2]); assert.deepStrictEqual(ids('loved'), [1, 3]); assert.deepStrictEqual(ids('fresh'), [2, 3, 4]); assert.deepStrictEqual(ids('saved', 'loved', 'fresh'), []); assert.deepStrictEqual(ids('saved', 'fresh'), [2]);
console.log('filters ok');
