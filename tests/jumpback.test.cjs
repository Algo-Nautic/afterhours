'use strict';
const assert = require('node:assert'), { remember } = require('../jumpback.js');
let l = []; l = remember(l, 'pl:a', 's1', 1); l = remember(l, 'album:b', 's2', 2); l = remember(l, 'pl:a', 's3', 3);
assert.deepStrictEqual(l.map(x => [x.v, x.id]), [['pl:a', 's3'], ['album:b', 's2']]);
for (const v of ['all', 'home', 'recent', undefined, 'pl:']) assert.strictEqual(remember(l, v, 's9', 4), l, 'only places you can go back to');
assert.strictEqual(remember(l, 'pl:a', undefined, 4), l); for (let i = 0; i < 30; i++) l = remember(l, 'pl:' + i, 's', i); assert.strictEqual(l.length, 12); assert.strictEqual(l[0].v, 'pl:29');
{
 const { albums } = require('../jumpback.js'), songs = [{ id: '1', key: 'k1', album: 'A' }, { id: '2', key: 'k2', album: 'B' }, { id: '3', key: 'k3' }], ev = ['k2', 'k2', 'k3', 'gone', 'k1'].map((trackKey, i) => ({ trackKey, startedAt: 100 - i }));
 assert.deepStrictEqual(albums([{ v: 'album:A', id: '1', at: 5 }], ev, songs).map(x => x.v), ['album:A', 'album:B']);
 assert.deepStrictEqual(albums([], ev, songs, 1).map(x => x.v), ['album:B']); assert.deepStrictEqual(albums([], null, songs), []);
}
console.log('jumpback ok');
