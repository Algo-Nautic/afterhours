'use strict';
const assert = require('node:assert/strict'), P = require('../picked.js'), E = require('../taste-engine.js');
const s = (id, t, by = '50 Cent', x = {}) => ({ kind: 'song', trackId: id, trackName: t, artistName: by, collectionName: 'Album', primaryGenreName: 'Hip-Hop/Rap', artworkUrl100: 'https://a.test/x/100x100bb.jpg', previewUrl: 'https://a.test/p.m4a', trackViewUrl: 'https://music.apple.com/x', ...x });
// only the artist's own songs, once, the full version before the cleaned one; odd versions and unsafe links are left out
const l = P.songs({ results: [s(1, 'In da Club', '50 Cent', { trackExplicitness: 'cleaned' }), s(2, 'In da Club (Explicit)', '50 Cent', { trackExplicitness: 'explicit' }), s(3, 'Down On Me', 'Jeremih'), s(4, 'P.I.M.P. (Remix)'), s(5, '21 Questions (feat. Nate Dogg)', '50 Cent & Nate Dogg'), s(6, 'Intro'), s(7, 'Many Men', '50 Cent', { previewUrl: 'javascript:alert(1)' }), { kind: 'music-video', trackId: 8, trackName: 'V', artistName: '50 Cent' }] }, '50 Cent', E.lead);
assert.deepEqual(l.map(x => x.id), ['ap:2', 'ap:5', 'ap:7']); assert.equal(l[0].art, 'https://a.test/x/300x300bb.jpg'); assert.equal(l[2].url, ''); assert.deepEqual(P.songs(null, 'X'), []);
// hits: recent, in your styles or by your artists; never an artist you turn down
const now = Date.now(), DAY = 864e5, song = (id, artist, tags) => ({ id, artist, title: id, vault: { features: { tags } } }), r = (c, k) => ({ count: c + k, completions: c, skips: k, last: now });
const T = E.build({ library: [song('a', 'Fav', ['pop', 'dance pop']), song('b', 'Nope', ['rock'])], journal: { tracks: { a: { artist: 'Fav', ...r(9, 0) }, b: { artist: 'Nope', ...r(0, 9) } } }, now });
const h = (id, title, by, genre, days, rank = 5) => ({ id, title, by, genre, rank, date: now - days * DAY }), ids = x => x.map(y => y.id);
assert.deepEqual(ids(P.hits([h(1, 'New pop', 'X', 'Pop', 30), h(2, 'Old pop', 'X', 'Pop', 3000), h(3, 'Hymn', 'Y', 'Christian', 30), h(4, 'Theirs', 'Fav', 'Christian', 30), h(5, 'Skip', 'Nope', 'Pop', 30), { ...h(6, 'No date', 'Z', 'Pop', 1), date: 0 }, h(7, 'New pop (Deluxe)', 'X', 'Pop', 30, 9)], T, E)), [4, 1]);
// kinds take turns, two songs an artist, nothing you have or turned down; an artist turned down twice is gone
const k = (id, by) => ({ id, title: 'T' + id, by }), K = [[k(1, 'A'), k(2, 'A'), k(3, 'A'), k(4, 'B')], [k(5, 'C')], [k(6, 'D'), k(7, 'D')]];
assert.deepEqual(ids(P.mix(K)), [1, 5, 6, 2, 7, 4]); assert.deepEqual(ids(P.mix(K, { have: x => x.id === 5, no: { 't1|a': 1, '|a': 1, '|d': 2 } })), [2, 3, 4]); assert.equal(P.mix(K, { limit: 2 }).length, 2);
console.log('picked ok');
