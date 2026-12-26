// The picker behind "Keep the songs I play most" (habit.js).
const assert = require('node:assert'), { pick, DAY } = require('../habit.js');
const now = 1.8e12, song = (id, more) => ({ id, key: id, bytes: 100, ...more }), played = (count, ago = 1, skips = 0) => ({ count, last: now - ago * DAY, skips });
const journal = (tracks, events = []) => ({ tracks, events }), run = (o) => pick({ now, budget: 1000, ...o }).ids;

// empty history: nothing, unless a song is a favourite or new
assert.deepEqual(run({ songs: [song('a'), song('b')], journal: {} }), []);
assert.deepEqual(run({ songs: [song('a'), song('b', { favorite: true }), song('c', { added: true })] }), ['b', 'c']);

// most played and most recent first; songs that are skipped stay out
const j = journal({ a: played(20), b: played(3), old: played(20, 400), skip: played(10, 1, 9) });
assert.deepEqual(run({ songs: ['b', 'skip', 'old', 'a'].map(id => song(id)), journal: j }), ['a', 'b']);
const ev = (id, ago, how) => ({ trackKey: id, startedAt: now - ago * DAY, completed: how === 'done', earlySkip: how === 'skip' });
assert.deepEqual(run({ songs: [song('a'), song('b')], journal: journal({}, [ev('a', 1, 'skip'), ev('a', 1, 'skip'), ev('b', 2, 'done'), ev('b', 3, 'done')]) }), ['b']);

// budget: never over, and a song too big is passed over for one that fits
const r = pick({ now, budget: 250, songs: [song('a'), song('big', { bytes: 500 }), song('b'), song('c')], journal: journal({ a: played(30), big: played(25), b: played(10), c: played(4) }) });
assert.deepEqual(r.ids, ['a', 'b']); assert.equal(r.bytes, 200);
assert.deepEqual(run({ budget: 0, songs: [song('a')], journal: j }), []);

// hysteresis: a slightly better newcomer does not push out a kept song, a clearly better one does
const two = [song('a'), song('b')], close = journal({ a: played(10), b: played(11) });
assert.deepEqual(run({ budget: 100, songs: two, journal: close }), ['b']);
assert.deepEqual(run({ budget: 100, songs: two, journal: close, kept: ['a'] }), ['a']);
assert.deepEqual(run({ budget: 100, songs: two, journal: journal({ a: played(2), b: played(40) }), kept: ['a'] }), ['b']);
// ...and a kept song that fades a little stays while a new one as weak would not get in
const faded = journal({ a: played(2, 40) });
assert.deepEqual(run({ songs: [song('a')], journal: faded }), []);
assert.deepEqual(run({ songs: [song('a')], journal: faded, kept: ['a'] }), ['a']);

// "Keep offline" songs are separate: not picked, and they take nothing from the budget
assert.deepEqual(run({ budget: 100, songs: two, journal: journal({ a: played(40), b: played(5) }), pinned: ['a'], kept: ['a'] }), ['b']);
// removed by hand: out for 30 days, even as a favourite
const fav = [song('a', { favorite: true })];
assert.deepEqual(run({ songs: fav, removed: { a: now + DAY } }), []);
assert.deepEqual(run({ songs: fav, removed: { a: now - 1 } }), ['a']);
// the same input gives the same answer, in any order
const many = Array.from({ length: 30 }, (_, i) => song('s' + i)), same = journal(Object.fromEntries(many.map(t => [t.id, played(5)])));
assert.deepEqual(run({ songs: many, journal: same }), run({ songs: [...many].reverse(), journal: same }));
console.log('habit picker: all checks passed');
