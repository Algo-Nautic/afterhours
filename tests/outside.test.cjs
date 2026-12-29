'use strict';
const assert = require('node:assert'), { safe, clock, nextRate, beside, resumeAt } = require('../outside.js'), T = require('../trending.js'), P = require('../podcasts.js');
// only https reaches the player or a link
assert.strictEqual(safe('http://a.example/x.mp3'), 'https://a.example/x.mp3');
for (const bad of ['javascript:alert(1)', 'data:audio/mp3,x', 'file:///etc/passwd', 'https://user:pw@a.example/', '', null, undefined, '/relative']) assert.strictEqual(safe(bad), '', String(bad));
assert.strictEqual(clock(3725), '1:02:05'); assert.strictEqual(clock(65), '1:05'); assert.strictEqual(clock(NaN), '0:00');
assert.strictEqual(nextRate(1), 1.25); assert.strictEqual(nextRate(.8), 1); assert.strictEqual(nextRate(9), 1);
const l = [{ id: 'a' }, { id: 'b' }]; assert.strictEqual(beside(l, 'a', 1).id, 'b'); assert.strictEqual(beside(l, 'b', 1), null); assert.strictEqual(beside(l, 'z', 1), null);
assert.strictEqual(resumeAt(5, 100), 0); assert.strictEqual(resumeAt(50, 100), 50); assert.strictEqual(resumeAt(95, 100), 0);
// the chart
const song = (id, title, by, genre) => ({ id: { attributes: { 'im:id': id } }, 'im:name': { label: title }, 'im:artist': { label: by }, 'im:price': { label: '₹\u00a015' }, category: { attributes: { label: genre } }, 'im:image': [{ label: 'https://i.example/a/55x55bb.png' }, { label: 'https://i.example/a/170x170bb.png' }], link: [{ attributes: { rel: 'alternate', href: 'https://music.example/1' } }, { attributes: { rel: 'enclosure', href: 'https://p.example/1.m4a' } }] });
const rows = T.chart({ feed: { entry: [song('1', 'One', 'Nobody', 'Pop'), song('2', 'Two', 'Arijit Singh & Other', 'Bollywood'), song('3', '', 'x', 'Pop'), song('4', 'Four', 'Someone', 'Bollywood')] } });
assert.deepStrictEqual(rows.map(r => [r.id, r.rank]), [['ap:1', 1], ['ap:2', 2], ['ap:4', 4]]); assert.strictEqual(rows[0].price, '₹ 15'); assert.strictEqual(rows[0].art, 'https://i.example/a/300x300bb.jpg'); assert.strictEqual(rows[0].url, 'https://p.example/1.m4a');
assert.deepStrictEqual(T.chart(null), []); assert.deepStrictEqual(T.chart({ feed: {} }), []); assert.strictEqual(T.chart({ feed: { entry: song('1', 'A', 'B', 'C') } }).length, 1, 'one entry comes without a list');
const love = T.loved({ x: { artist: 'Arijit Singh', count: 4 }, y: { artist: 'Arijit Singh, Pritam', count: 1 }, z: null });
assert.deepStrictEqual(T.order(rows, love).map(r => [r.id, r.yours]), [['ap:2', 5], ['ap:1', 0], ['ap:4', 0]]); assert.deepStrictEqual(T.genres(rows), ['Bollywood', 'Pop']);
const au = (id, x) => ({ id, title: 't' + id, user: { name: 'n' }, is_streamable: true, permalink: '/n/t', ...x });
assert.deepStrictEqual(T.free({ data: [au('A1'), au('B2', { is_stream_gated: true }), au('../x'), au('C3', { is_streamable: false }), au('D4', { permalink: '//evil.example' })] }).map(r => [r.id, r.link]), [['au:A1', 'https://audius.co/n/t'], ['au:D4', '']]);
// podcasts
const ep = (id, day, x) => ({ kind: 'podcast-episode', trackId: id, collectionId: 7, trackName: 'E' + id, episodeUrl: 'https://h.example/' + id, releaseDate: day, trackTimeMillis: 60000, episodeContentType: 'audio', ...x });
const eps = P.episodes({ results: [{ kind: 'podcast', collectionId: 7 }, ep(1, '2026-12-01T00:00:00Z'), ep(2, '2026-12-20T00:00:00Z'), ep(2, '2026-12-20T00:00:00Z'), ep(3, '2026-12-22T00:00:00Z', { episodeContentType: 'video' }), ep(4, '2026-12-23T00:00:00Z', { episodeUrl: '' })] });
assert.deepStrictEqual(eps.map(e => e.id), ['2', '1'], 'newest first, once each, only ones with sound'); assert.strictEqual(eps[0].dur, 60);
const now = Date.parse('2026-12-27'); assert.deepStrictEqual(P.fresh(eps, {}, now).map(e => e.id), ['2']); assert.deepStrictEqual(P.fresh(eps, { 'e:2': { at: 1 } }, now), []);
const doc = { 's:7': { at: 5, name: 'Show' }, 's:8': { at: 5, name: 'Gone', gone: 1 }, 'e:1': { at: 1, pos: 40, e: eps[1] }, 'e:2': { at: 9, pos: 50, e: eps[0] }, 'e:3': { at: 10, done: 1, pos: 0 }, junk: 1, 'x:1': {} };
assert.deepStrictEqual(P.follows(doc).map(s => s.id), ['7']); assert.deepStrictEqual(P.going(doc).map(e => [e.id, e.pos]), [['2', 50], ['1', 40]]);
assert.deepStrictEqual(Object.keys(P.trim(doc, 3)).sort(), ['e:3', 's:7', 's:8'], 'shows stay, the oldest places go first'); assert.deepStrictEqual(P.trim(null), {});
assert(P.isDone(3599, 3600)); assert(P.isDone(1, 0, true)); assert(!P.isDone(3000, 3600)); assert(!P.isDone(50, 0));
assert.deepStrictEqual(P.top({}), []); assert.deepStrictEqual(P.found({ results: [{ kind: 'podcast', collectionId: 7, collectionName: 'S' }, { kind: 'podcast', collectionId: '7"><', collectionName: 'S' }] }).map(s => s.id), ['7']);
console.log('outside ok');
