'use strict';
const assert = require('node:assert/strict'), S = require('../stock.js'), E = require('../taste-engine.js');
const now = Date.now(), cc = 'http://creativecommons.org/licenses/by/3.0/', song = (id, artist, tags) => ({ id, artist, title: id, vault: { features: { tags } } });
const lib = [song('a', 'A', ['hip hop', 'pop rap']), song('b', 'B', ['contemporary r&b', 'soul']), song('c', 'C', ['reggae']), song('d', 'D', ['blues']), song('e', 'E', ['jazz'])], r = n => ({ count: n, completions: n, skips: 0, last: now });
const T = E.build({ library: lib, journal: { tracks: { a: { artist: 'A', ...r(9) }, b: { artist: 'B', ...r(4) }, c: { artist: 'C', ...r(2) }, d: { artist: 'D', ...r(1) }, e: { artist: 'E', ...r(1) }, z: { artist: 'Skipped', count: 9, completions: 0, skips: 9, last: now } } }, now }), W = S.styles(T);
// many names, one style
assert.deepEqual(['Gangsta Rap', 'contemporary r&b', 'dance-pop', 'pop rock', 'seen live', 'indie pop'].map(S.styleOf), ['hiphop', 'rnb', 'dance', 'poprock', '', 'indie']);
assert.equal([...W.keys()][0], 'hiphop'); assert.equal(W.get('hiphop'), 1); assert.equal(S.styles({ tags: [] }).size, 0);
// the strongest two every day, others in turn
const d1 = S.ask(W, 1), d2 = S.ask(W, 2); assert.deepEqual(d1.slice(0, 2), d2.slice(0, 2)); assert.notDeepEqual(d1, d2); assert(d1.length <= 4 && new Set(d1).size === d1.length); assert.deepEqual(S.ask(new Map(), 3), []);
const it = (title, artist, tags, x = {}) => ({ title, artist, tags, duration: 200, licence: cc, rank: 10, ...x }), pick = (items, o = {}) => S.choose(items, { S: W, T, ...o }).map(x => x.title);
assert.deepEqual(pick([it('Blue', 'X', ['blues']), it('Rap', 'Y', ['hiphop'])]), ['Rap', 'Blue'], 'your style first');
assert.deepEqual(pick([it('Low', 'X', ['hiphop'], { rank: 90 }), it('Top', 'Y', ['hiphop'], { rank: 1 })]), ['Top', 'Low']);
// no licence, other people's songs, skits, mixes, artists you skip, songs you have or were given
assert.deepEqual(pick([it('NoLicence', 'X', ['hiphop'], { licence: '' }), it('Fake', 'X', ['hiphop'], { licence: 'https://evil.example/creativecommons.org/licenses/by' }), it('Hit (Remix)', 'X', ['hiphop']), it('Hit cover', 'X', ['hiphop']), it('Skit', 'X', ['hiphop'], { duration: 30 }), it('Mix', 'X', ['hiphop'], { duration: 3600 }), it('No', 'Skipped', ['hiphop']), it('Mine', 'X', ['hiphop']), it('Given', 'X', ['hiphop']), it('Yes', 'X', ['hiphop'])], { have: x => x.title === 'Mine', log: { 'given|x': { a: 'Z', at: 1 } } }), ['Yes']);
// another artist's turn
assert.deepEqual(pick([it('Again', 'X', ['hiphop'], { rank: 1 }), it('Other', 'Y', ['hiphop'], { rank: 30 })], { log: { 'q|x': { a: 'X', at: 1 } } }), ['Other', 'Again']);
assert.deepEqual(pick([it('Far', 'X', ['polka'], { rank: 90 })]), [], 'nothing fits: nothing is fetched'); assert.deepEqual(pick(undefined), []);
// “5 or more”: what is left of the songs' half, over the days left; 5 when little or nothing is known
const day = d => new Date('2027-01-' + d + 'T12:00:00Z'), use = (mb, month = '2027-01') => ({ month, rawBytesReserved: mb * 1e6, maxRawBytes: 2.5e9 });
assert.equal(S.daily(use(63), day('02')), 6); assert.equal(S.daily(use(700), day('02')), 5); assert.equal(S.daily(use(2400), day('02')), 5); assert.equal(S.daily(use(300), day('25')), 12, 'never a flood');
assert.equal(S.daily(use(2400, '2026-12'), day('02')), 6, 'a new month starts at nothing'); assert.equal(S.daily(null, day('02')), 5);
console.log('stock ok');
