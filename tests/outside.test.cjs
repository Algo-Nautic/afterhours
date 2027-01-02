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
// the most played: places from the importer, the rest from Apple's catalogue; a song that is not sold has no shop link
const E = require('../taste-engine.js'), it = (id, rank, x) => ({ id, rank, title: 'S' + id, artist: 'A' + id, date: '2026-12-01', genre: 'Pop', art: 'https://i.example/a/100x100bb.jpg', link: 'https://music.apple.com/' + id, ...x });
const pl = T.played([it('5', 1), it('6', 2), it('x', 3), it('7', 4)], { results: [{ trackId: 6, trackPrice: 15, currency: 'INR', previewUrl: 'https://p.example/6', collectionName: 'Al', primaryGenreName: 'Bollywood' }, { trackId: 5, trackPrice: -1, previewUrl: 'javascript:1' }] });
assert.deepStrictEqual(pl.map(r => [r.id, r.rank, r.price, r.url, r.link, r.genre]), [['ap:5', 1, '', '', '', 'Pop'], ['ap:6', 2, '₹15', 'https://p.example/6', 'https://music.apple.com/6', 'Bollywood'], ['ap:7', 4, '', '', '', 'Pop']]); assert.strictEqual(pl[0].art, 'https://i.example/a/300x300bb.jpg'); assert.deepStrictEqual(T.played(null, null), []);
// new and climbing, against the oldest day of the last week; on the first day nothing is called new
const at = Date.parse('2027-01-10T12:00:00Z'), R = [{ id: 'a', rank: 1 }, { id: 'b', rank: 2 }, { id: 'c', rank: 3 }], past = { '2026-12-01': { c: 9 }, '2027-01-05': { a: 40, b: 6 }, '2027-01-09': { a: 2, b: 2, c: 3 }, '2027-01-10': {} };
assert.deepStrictEqual(T.moves(R, past, at), [{ id: 'a', rank: 1, up: 39 }, { id: 'b', rank: 2 }, { id: 'c', rank: 3, fresh: true }]); assert.deepStrictEqual(T.moves(R, { '2027-01-10': {} }, at), R); assert.deepStrictEqual(Object.keys(T.keepDay(R, past, at)).sort(), ['2027-01-05', '2027-01-09', '2027-01-10']);
// famous now: two of yours, one from abroad, a big hit; never what you have, turned down or skip; two songs an artist
const on = Date.now(), lib = (id, artist, tags) => ({ id, artist, title: id, vault: { features: { tags } } }), pc = (c, k) => ({ count: c + k, completions: c, skips: k, last: on }), TA = E.build({ library: [lib('a', 'Fav', ['pop']), lib('b', 'Nope', ['rock'])], journal: { tracks: { a: { artist: 'Fav', ...pc(9, 0) }, b: { artist: 'Nope', ...pc(0, 9) } } }, now: on });
const f = (id, rank, by, genre) => ({ id, rank, title: 'T' + id, by, genre }), here = [f(1, 1, 'Nope', 'Pop'), f(2, 2, 'Big', 'Folk'), f(3, 3, 'P', 'Pop'), f(4, 4, 'P', 'Pop'), f(5, 5, 'P', 'Pop'), f(6, 6, 'Q', 'Pop'), f(7, 7, 'Own', 'Pop'), f(8, 8, 'Fav', 'Folk')], away = [f(3, 1, 'P', 'Pop'), f(9, 2, 'Far', 'Folk')];
const fam = T.famous(here, away, TA, E, { have: r => r.by === 'Own' }); assert.deepStrictEqual(fam.map(r => r.id), [8, 3, 4, 2, 6, 9]); assert(fam.at(-1).abroad && !fam[1].abroad);
assert.deepStrictEqual(T.famous([...here, f(10, 9, 'R', 'Pop')], [f(11, 1, 'U', 'Pop'), f(12, 2, 'V', 'Pop'), f(13, 3, 'W', 'Pop')], TA, E).slice(0, 7).map(r => r.id), [8, 3, 11, 2, 4, 6, 12], 'songs from abroad do not crowd out those from here');
assert.deepStrictEqual(T.famous([f(1, 1, 'Nope, Fav, Z', 'Folk'), f(2, 2, 'Nope, Y, Z', 'Pop')], [], TA, E).map(r => r.id), [1], 'one you like outweighs one you skip');
assert.deepStrictEqual(T.famous(here, away, null, E, { limit: 3, refused: r => r.id === 2 }).map(r => r.id), [1, 3, 4], 'without a taste: the chart'); assert.deepStrictEqual(T.famous([], [], null, E), []);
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
