'use strict';
const assert = require('node:assert/strict'), { ofDay, arc, beatMs, SHAPES } = require('../drive.js'), { LINES, MOODS } = require('../drive-lines.js'), { VIDEOS } = require('../drive-videos.js'), { asQuery, searchUrl, results } = require('../drive-watch.js');
// words
assert(LINES.length >= 200); assert.equal(new Set(LINES.map(l => l.text)).size, LINES.length, 'no line twice');
for (const l of LINES) { assert(MOODS.some(m => m.id === l.mood)); assert(l.text.length <= 120, l.text); }
for (const m of MOODS) assert(LINES.filter(l => l.mood === m.id).length >= 20, m.id);
const a = new Date(2027, 0, 1, 1), b = new Date(2027, 0, 1, 23), week = new Set([...Array(7)].map((_, i) => ofDay(LINES, new Date(2027, 0, 1 + i))));
assert.equal(ofDay(LINES, a), ofDay(LINES, b), 'the same all day'); assert(week.size >= 6, 'another one most days');
// missions
const songs = [...Array(60)].map((_, i) => ({ id: 's' + i, artist: 'A' + i % 7, secs: 180 + i % 5 * 20, e: i / 59 })), sum = l => l.reduce((n, s) => n + s.secs, 0), avg = l => l.reduce((n, s) => n + s.e, 0) / l.length;
for (const mins of [10, 25, 45, 90]) for (const shape of Object.keys(SHAPES)) { const l = arc(songs, mins, shape, () => 0); assert.equal(new Set(l).size, l.length); assert(Math.abs(sum(l) - mins * 60) <= 140, `${mins} ${shape} ${sum(l)}`); l.slice(1).forEach((s, i) => assert.notEqual(s.artist, l[i].artist)); }
const push = arc(songs, 45, 'push', () => 0), ease = arc(songs, 45, 'ease', () => 0); assert(avg(push.slice(-4)) > avg(push.slice(0, 4)) + .15, 'it builds'); assert(avg(ease.slice(-4)) < avg(ease.slice(0, 4)) - .15, 'it winds down');
assert.deepEqual(arc([], 25, 'push'), []); assert.equal(arc([{ id: 'x', artist: 'a', secs: 9000, e: null }], 10, 'push').length, 1, 'one very long song is still a mission'); assert.equal(arc(songs.slice(0, 2), 90, 'push').length, 2, 'a small library plays what it has');
// nothing may flicker: at most two words a second
for (const bpm of [null, 0, NaN, 40, 60, 90, 128, 174, 250]) { const ms = beatMs(bpm); assert(ms >= 500 && ms <= 1100, bpm + ' ' + ms); } assert.equal(beatMs(120), 500);
// videos
assert.equal(new Set(VIDEOS.map(v => v.id)).size, VIDEOS.length); for (const v of VIDEOS) { assert(/^[A-Za-z0-9_]+$/.test(v.id)); assert(v.secs > 30 && v.title); assert(v.mood === 'music' || MOODS.some(m => m.id === v.mood)); }
assert.deepEqual(asQuery('grit") OR collection:(x AND *'), ['grit', 'collection', 'x']); assert.equal(searchUrl(' ") '), '');
const q = new URL(searchUrl('jazz piano')).searchParams.get('q'); assert(q.startsWith('mediatype:movies AND collection:tedtalks AND ') && q.includes('title:"jazz"'));
assert.deepEqual(results({ response: { docs: [{ identifier: 'Ok_1', title: 'T' }, { identifier: '../x"', title: 'bad' }, { identifier: 'no' }] } }).map(x => x.id), ['Ok_1']); assert.deepEqual(results(null), []);
// pep talks
const { FEEL, TOPICS, SHOWS, BOOKS, fit, choose } = require('../drive-talks.js');
for (const m of MOODS) { assert(FEEL[m.id] && SHOWS[m.id]?.length, m.id); assert(BOOKS.some(b => b.mood === m.id), m.id + ' has a talk without any podcast'); assert(VIDEOS.some(v => v.mood === m.id), m.id + ' has a video'); }
for (const [m, l] of Object.entries(SHOWS)) { assert(FEEL[m] || TOPICS[m], m); assert.equal(new Set(l).size, l.length); assert(l.length >= 4 && l.every(id => /^\d{6,12}$/.test(id)), m); } for (const m of Object.keys(TOPICS)) assert(SHOWS[m], m); assert(new Set(Object.values(SHOWS).flat()).size >= 40);
assert.equal(new Set(BOOKS.map(b => b.url)).size, BOOKS.length);
assert.deepEqual(fit([{ id: 1, dur: 20 }, { id: 2, dur: 600 }, { id: 3, dur: 9000 }, { id: 4 }]).map(x => x.id), [2, 4]); assert.deepEqual(fit([{ id: 3, dur: 9000 }]).map(x => x.id), [3], 'long ones when there is nothing else');
assert.equal(choose([{ id: 'a' }, { id: 'b' }], ['a'], () => 0).id, 'b', 'not one you just heard'); assert.equal(choose([{ id: 'a' }], ['a']).id, 'a'); assert.equal(choose([], []), null);
// Pep radio
const { after, ending, SONGS } = require('../drive-radio.js'); let s = { phase: 'talk', left: 0 }; const order = [s.phase]; for (let i = 0; i < 6; i++) order.push((s = after(s)).phase);
assert.deepEqual(order, ['talk', 'song', 'song', 'talk', 'song', 'song', 'talk']); assert.equal(SONGS, 2); assert(ending(99.7, 100) && !ending(95, 100) && !ending(1, NaN) && !ending(1, Infinity) && !ending(0, 0));
console.log('drive ok');
