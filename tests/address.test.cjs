'use strict';
const assert = require('assert'), { toHash, toView } = require('../address.js');
for (const v of ['home', 'all', 'requestAll', 'available', 'lossless', 'unavailable', 'favorites', 'recent', 'studio', 'playlists', 'trending', 'new', 'podcasts', 'drive', 'pl:import-9', 'artist:AC/DC', 'album:50% & more #1?', 'artist:A: B', 'show:123', 'artist:प्रतीक']) assert.strictEqual(toView(toHash(v)), v, v);
assert.strictEqual(toHash('home'), ''); assert.strictEqual(toHash('artist:AC/DC'), '#/artist/AC%2FDC'); assert.strictEqual(toView('#/'), 'home');
for (const h of ['#top', '#/nowhere', '#/artist/', '#/artist/a/b', '#/artist/%E0%A4%A', '#/constructor', '#/__proto__/x']) assert.strictEqual(toView(h), null, h);
console.log('address: ok');
