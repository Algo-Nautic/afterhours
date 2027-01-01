'use strict';
const assert = require('node:assert/strict'), P = require('../picks.js');
const DAY = 864e5, now = new Date(2027, 0, 2, 21).getTime();
const song = (id, artist, tags = [], sound = null) => ({ id, title: id, artist, sound, vault: { features: { tags } } });
let n = 0; const play = (trackKey, artist, ago, how, x = {}) => ({ id: 'e' + n++, trackKey, artist, startedAt: now - ago, endedAt: now - ago + 1000, localHour: 21, duration: 200, listenedSeconds: how === 'done' ? 200 : how === 'skip' ? 3 : 100, completed: how === 'done', earlySkip: how === 'skip', ...x });
const totals = ev => { const t = {}; for (const e of ev) { const r = t[e.trackKey] ||= { artist: e.artist, count: 0, completions: 0, skips: 0, last: 0 }; r.count++; if (e.completed) r.completions++; if (e.earlySkip) r.skips++; r.last = Math.max(r.last, e.startedAt); } return t; };
const make = (library, events, x = {}) => P.model({ library, journal: { events, tracks: totals(events), tasteFeedback: x.said || {} }, now, feature: t => t.sound, ...x });
const ids = r => r.map(x => x.id);
// what a play says
assert.equal(P.outcome({ completed: true }), 1); assert.equal(P.outcome({ earlySkip: true }), 0); assert.equal(P.outcome({ duration: 200, listenedSeconds: 100, endedAt: 1 }), .5); assert.equal(P.outcome({ duration: 200, listenedSeconds: 5 }), null, 'a song still playing says nothing');
// an artist you finish lifts a song of theirs you never played; one you skip lowers it
const lib = [song('a1', 'Good'), song('a2', 'Good'), song('b1', 'Bad'), song('b2', 'Bad'), song('c1', 'New')];
const ev = []; for (let i = 1; i < 7; i++) ev.push(play('a1', 'Good', i * DAY, 'done'), play('b1', 'Bad', i * DAY + 36e5, 'skip'));
let m = make(lib, ev); assert(m.chance(lib[1]).p > m.chance(lib[4]).p && m.chance(lib[4]).p > m.chance(lib[3]).p);
assert(m.chance(lib[0]).p > m.chance(lib[1]).p, 'its own plays count most');
// flicking through songs to find one is not disliking them
const slow = [1, 2, 3, 4].map(i => play('b1', 'Bad', i * 36e5, 'skip')), fast = [1, 2, 3, 4].map(i => play('b1', 'Bad', 36e5 + i * 4000, 'skip'));
assert(make(lib, fast).chance(lib[2]).p > make(lib, slow).chance(lib[2]).p + .05);
// one skip says little
assert(make(lib, [...ev, play('a2', 'Good', DAY, 'skip')]).chance(lib[1]).p > m.chance(lib[3]).p);
// songs that sound like those you finish, with no artist or tag in common
const calm = { energy: .2, valence: .3, bpm: 80 }, loud = { energy: .9, valence: .8, bpm: 170 }, sl = [...Array(10)].flatMap((_, i) => [song('s' + i, 'A' + i, [], calm), song('l' + i, 'B' + i, [], loud)]), sev = sl.map((t, i) => play(t.id, t.artist, (i + 1) * 36e5, t.sound === calm ? 'done' : 'skip'));
const q = song('q', 'X', [], { energy: .25, valence: .3, bpm: 82 }), z = song('z', 'Y', [], { energy: .85, valence: .8, bpm: 168 }), sm = make([...sl, q, z], sev);
assert(sm.chance(q).p > sm.chance(z).p + .2); assert.equal(P.score(sm, q).why, 'Sounds like songs you finish');
assert(P.alike(calm, { ...calm, bpm: 160 }) > .99, 'double time is the same pace');
// Hide, More, Less, the heart
m = make(lib, ev, { said: { a2: { value: 'hide' }, c1: { value: 'more' }, a1: { value: 'less' } } }); assert(!ids(P.rank(m, lib)).includes('a2')); assert.equal(P.rank(m, lib)[0].id, 'c1'); assert.equal(P.score(m, lib[0]).why, 'You asked for less like this');
assert(P.score(make(lib, ev, { liked: t => t.id === 'c1' }), lib[4]).s > P.score(make(lib, ev), lib[4]).s);
// heard a moment ago: not again yet
const again = [...ev, play('a1', 'Good', 6e4, 'done')]; assert(P.score(make(lib, again), lib[0]).s < P.score(make(lib, ev), lib[0]).s);
// modes
m = make(lib, ev); assert(['a2', 'c1'].includes(P.rank(m, lib, { mode: 'explore' })[0].id)); assert.equal(P.rank(m, lib, { mode: 'loved' })[0].id, 'a1');
const old = make(lib, [play('c1', 'New', 40 * DAY, 'done'), play('a1', 'Good', 2 * DAY, 'done')]); assert.equal(P.rank(old, lib, { mode: 'rediscover' })[0].id, 'c1');
// a list never belongs to one artist, holds each song once, leaves out what is playing and is the same every time
const many = [...Array(8)].map((_, i) => song('g' + i, 'Good')).concat([...Array(8)].map((_, i) => song('o' + i, 'Other' + i))), mm = make([lib[0], ...many], ev), r = P.rank(mm, [...many, ...many], { limit: 8, skip: 'o0' });
assert.equal(new Set(ids(r)).size, 8); assert(r.filter(x => x.t.artist === 'Good').length <= 5 && !ids(r).includes('o0')); assert.deepEqual(ids(r), ids(P.rank(mm, many, { limit: 8, skip: 'o0' })));
// totals also hold plays that left the limited log, and count none of them twice
const tr = { a1: { artist: 'Good', count: 9, completions: 9, skips: 0, last: now - DAY } }; assert(P.model({ library: lib, journal: { tracks: tr, events: [] }, now }).chance(lib[0]).p > .7);
const both = P.model({ library: lib, journal: { tracks: totals(ev), events: ev }, now }), only = P.model({ library: lib, journal: { events: ev }, now }); assert.equal(both.plays, only.plays);
// nothing known, nothing broken
assert.equal(make(lib, []).chance(lib[0]).p, .5); assert.deepEqual(P.rank(make([], []), []), []); assert.equal(P.rank(P.model({ library: lib }), lib).length, 5); assert.equal(P.rank(make(lib, []), lib)[0].why, 'Not played yet');
// the replay never looks ahead, and sees the difference between a good guess and a coin
let peek = false; const rp = P.replay({ library: sl, journal: { events: [...sev, ...sev.map(e => ({ ...e, id: e.id + 'x', startedAt: e.startedAt + 30 * 36e5 }))] }, from: 20, score: (j, t, e) => { peek ||= j.events.some(x => x.startedAt > e.startedAt); return P.model({ library: sl, journal: j, now: e.startedAt, feature: x => x.sound }).chance(t).p; } });
assert(!peek && rp.auc > .9 && rp.finished && rp.skipped); assert.equal(P.replay({ library: sl, journal: { events: sev }, from: 5, score: () => 1 }).auc, .5);
// a big library stays quick
const big = [...Array(5000)].map((_, i) => song('k' + i, 'R' + i % 700, [], { energy: i % 10 / 10, valence: .5, bpm: 60 + i % 120 })), bev = [...Array(1000)].map((_, i) => play('k' + i, 'R' + i % 700, i * 6e5, i % 3 ? 'skip' : 'done')), t0 = Date.now(); P.rank(make(big, bev), big, { limit: 24 }); assert(Date.now() - t0 < 3000, 'took ' + (Date.now() - t0) + ' ms'); console.log('picks ok, 5000 songs in ' + (Date.now() - t0) + ' ms');
