'use strict';
const assert = require('node:assert'), { remember } = require('../jumpback.js');
let l = []; l = remember(l, 'pl:a', 's1', 1); l = remember(l, 'album:b', 's2', 2); l = remember(l, 'pl:a', 's3', 3);
assert.deepStrictEqual(l.map(x => [x.v, x.id]), [['pl:a', 's3'], ['album:b', 's2']]);
for (const v of ['all', 'home', 'recent', undefined, 'pl:']) assert.strictEqual(remember(l, v, 's9', 4), l, 'only places you can go back to');
assert.strictEqual(remember(l, 'pl:a', undefined, 4), l); for (let i = 0; i < 30; i++) l = remember(l, 'pl:' + i, 's', i); assert.strictEqual(l.length, 12); assert.strictEqual(l[0].v, 'pl:29');
console.log('jumpback ok');
