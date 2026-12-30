'use strict';
const assert = require('node:assert'), E = require('../taste-engine.js'), T = require('../trending.js');
const now = Date.parse('2026-12-30T12:00:00Z'), DAY = 864e5, ago = d => now - d * DAY;
const song = (id, artist, tags = [], writers = []) => ({ id, artist, title: id, vault: { features: { tags, writers: writers.map(name => ({ name })) } } });
const model = (library, tracks, x = {}) => E.build({ library, journal: { tracks, tasteFeedback: x.said || {} }, now, ...x });
// people
assert.deepStrictEqual(E.credits('A feat. B', new Set()), ['A', 'B']); assert.deepStrictEqual(E.credits('Tyler, The Creator', new Set(['drake'])), ['Tyler, The Creator']);
assert.deepStrictEqual(E.credits('Pritam & Arijit Singh', new Set(['arijitsingh'])), ['Pritam', 'Arijit Singh']); assert.deepStrictEqual(E.credits('Simon & Garfunkel', new Set()), ['Simon & Garfunkel']); assert.deepStrictEqual(E.credits('A, B & C', new Set()), ['A', 'B', 'C']); assert.deepStrictEqual(E.credits('Daft Punk', new Set()), ['Daft Punk']);
// one song under several names
assert.strictEqual(E.songKey('Hello (Remastered 2011)', 'A feat. B'), E.songKey('Hello', 'A')); assert.strictEqual(E.songKey('Hello - 2009 Remaster', 'A'), E.songKey('Hello', 'A')); assert.notStrictEqual(E.songKey('Hello (Part 2)', 'A'), E.songKey('Hello', 'A')); assert.ok(E.songKey('(From Afar)', 'A').startsWith('fromafar|'));
// finishing beats starting, new beats old, repeats fade, skips count against
const r = (count, completions, skips, days) => ({ count, completions, skips, last: ago(days) }), L = (x, o) => E.love(x, { now, ...o });
assert(L(r(5, 5, 0, 1)) > L(r(5, 0, 0, 1))); assert(L(r(5, 5, 0, 1)) > L(r(5, 5, 0, 200))); assert(L(r(5, 5, 0, 900)) > 0); assert(L(r(100, 100, 0, 1)) < 5 * L(r(10, 10, 0, 1))); assert(L(r(4, 0, 4, 1)) < 0); assert(L(r(1, 0, 1, 1)) >= 0, 'one skip says little'); assert(L(undefined, { said: 'more' }) > 0); assert(L(undefined, { said: 'hide' }) < 0); assert.strictEqual(L(undefined), 0);
// the old order was by plays alone: an artist you start often and skip came first
const lib = [song('s1', 'Skipped', ['noise']), song('f1', 'Finished', ['indie pop', 'dream pop', 'english'], ['W']), song('f2', 'Finished', ['indie pop']), song('o1', 'Other', ['soul'])];
const tracks = { s1: { artist: 'Skipped', ...r(30, 1, 27, 1) }, f1: { artist: 'Finished', ...r(8, 8, 0, 2) }, f2: { artist: 'Finished', ...r(6, 5, 0, 3) }, o1: { artist: 'Other', ...r(3, 2, 0, 5) } }, m = model(lib, tracks);
assert.deepStrictEqual(m.artists.map(a => a.name), ['Finished', 'Other']); assert(m.am.get('skipped').score < 0); assert.strictEqual(m.tags[0].name, 'indie pop'); assert(!m.tagKeys.has('noise') && m.badTags.has('noise')); assert(!m.tagKeys.has('english'), 'a language is not a sound'); assert.strictEqual(m.writers[0].name, 'W');
assert(!model(lib, tracks, { said: { f1: { value: 'hide' }, f2: { value: 'hide' } } }).artists.some(a => a.name === 'Finished'), 'Hide reaches discovery');
assert.strictEqual(model(lib, tracks, { said: { o1: { value: 'more' } }, liked: t => t.id === 'o1' }).artists[0].name, 'Other', 'More and a heart reach discovery');
assert(model([], {}, { requests: Array(50).fill({ title: 'x', artist: 'Bulk' }) }).am.get('bulk').score <= 1.5, 'a bulk import is not a love of one artist'); assert.deepStrictEqual(model([], {}).artists, []);
// other favourites get a turn, the first ones stay
const many = Array.from({ length: 20 }, (_, i) => ({ name: 'a' + i })), d1 = E.seeds(many, 5, 1), d2 = E.seeds(many, 5, 2); assert.deepStrictEqual(d1.slice(0, 3), many.slice(0, 3)); assert.strictEqual(new Set(d1).size, 5); assert.notDeepStrictEqual(d1, d2); assert.strictEqual(E.seeds(many.slice(0, 2), 5, 3).length, 2); assert.deepStrictEqual(E.seeds([], 5, 3), []);
// near two favourites beats near one; owned, skipped and dismissed artists stay out; yesterday's find steps back
const lists = [{ seed: 'Finished', artists: [{ name: 'Solo', match: .8 }, { name: 'Both', match: .6 }, { name: 'Skipped', match: 1 }, { name: 'Gone', match: 1 }, { name: 'Other', match: 1 }] }, { seed: 'Other', artists: [{ name: 'Both', match: .9 }] }], near = o => E.neighbours(lists, m, { owned: new Set(['other']), dismissed: { gone: { n: 1 } }, now, ...o }).map(x => x.name);
assert.deepStrictEqual(near(), ['Both', 'Solo']); assert.deepStrictEqual(near({ tried: { both: ago(1) } }), ['Solo', 'Both']); assert.deepStrictEqual(near({ tried: { both: ago(20) } }), ['Both', 'Solo']);
// songs you do not have
const m3 = model([...lib, song('x', 'Finished', ['shoegaze'])], { ...tracks, x: { artist: 'Finished', ...r(2, 2, 0, 1) } }), cand = (artist, sources, tags = []) => ({ title: 't', artist, sources, tags });
const sim = cand('Both', [{ type: 'similar', seed: 'Finished', match: 1 }], ['indie pop']), tag = cand('Random', [{ type: 'tag', tag: 'indie pop' }], ['indie pop']);
assert(E.fit(sim, m3) > E.fit(cand('Both', [{ type: 'similar', seed: 'Other', match: .2 }]), m3)); assert.strictEqual(E.fit(tag, m3), 0, 'one shared tag is a coincidence'); assert(E.fit({ ...tag, tags: ['indie pop', 'dream pop'] }, m3) > 0); assert(E.fit(cand('Skipped', [{ type: 'deeper', seed: 'Skipped' }]), m3) <= 0);
assert.strictEqual(E.fit(sim, m3, { tags: { indiepop: 9 } }), E.fit(sim, m3), 'dismissing songs does not turn you away from your best-loved style'); assert(E.fit(sim, m3, { artists: { both: { n: 1 } } }) < E.fit(sim, m3));
assert.deepStrictEqual(E.varied(['A', 'A', 'A feat. B', 'C'].map(artist => ({ artist })), 9).map(x => x.artist), ['A', 'A', 'C']);
// the chart
const rows = [['Hit', 'Nobody', 'Rap'], ['Bad', 'Skipped', 'Pop'], ['Mid', 'Someone', 'Indie Pop'], ['Mine', 'Other', 'Soul']].map(([title, by, genre], i) => ({ id: title, title, by, genre, rank: i + 1 }));
assert.deepStrictEqual(T.order(rows, T.loved(tracks), m, E).map(x => x.id), ['Mine', 'Mid', 'Hit', 'Bad']); assert.strictEqual(T.order(rows, new Map(), E.build({}), E)[0].id, 'Hit', 'no history: the chart as it is');
console.log('taste engine ok');
