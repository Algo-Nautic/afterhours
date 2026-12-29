'use strict';
// The sound maths around the network, with stand-ins for the network itself. What it does to a voice: tests/e2e/karaoke.e2e.mjs.
const assert = require('node:assert'), { Song, enough, RATE, STEP, SPAN } = require('../karaoke-model.js');
const n = RATE * 13, tone = (f, a) => Float32Array.from({ length: n }, (_, i) => a * Math.sin(2 * Math.PI * f * i / RATE)), L = tone(440, .4), R = tone(3000, .3);
const finish = async (song, from, run) => { const order = []; for (let k; (k = song.next(from)) >= 0;) { order.push(k); await song.work(k, run); } return order; };
const worst = (song, l, r) => { const o = new Int16Array(song.wav(), 44); let e = 0; for (let i = 0; i < n; i++) e = Math.max(e, Math.abs(o[2 * i] / 32767 - l[i]), Math.abs(o[2 * i + 1] / 32767 - r[i])); return e; };
(async () => {
 const same = new Song(L.slice(), R.slice()); assert.deepEqual(await finish(same, 7, async x => x.slice()), [1, 2, 0], 'the part being heard first'); assert(worst(same, L, R) < 2e-4, 'a network that changes nothing gives the song back, seams included: ' + worst(same, L, R));
 const half = new Song(L.slice(), R.slice()); await half.work(1, async x => x.map(v => v / 2)); let o = new Int16Array(half.wav(), 44); const peak = (a, b) => { let p = 0; for (let i = a * RATE | 0; i < b * RATE; i++) p = Math.max(p, Math.abs(o[2 * i]) / 32767); return p; };
 assert(Math.abs(peak(1, 5) - .4) < .01, 'not done yet: the song itself'); assert(Math.abs(peak(6, 10) - .2) < .01, 'done: what the network made');
 await finish(half, 0, async x => x.map(v => v / 2)); o = new Int16Array(half.wav(.5), 44); assert(Math.abs(peak(1, 12) - .3) < .01, 'half a singer lies between the two'); assert.equal(half.wav().byteLength, 44 + n * 4);
 const s = new Song(new Float32Array(RATE * 240), new Float32Array(RATE * 240)); assert(!enough(s, 60, 1)); const k = s.of(60); for (let i = 0; i < 12; i++) { s.done[k + i] = 1; s.left--; } assert(enough(s, 60, .9)); assert(!enough(s, 60, 5), 'a slow device waits longer'); assert(!enough(s, 200, .9), 'nothing done there');
 const tiny = new Song(new Float32Array(100), new Float32Array(100)); await finish(tiny, 0, async x => x.slice()); assert.equal(tiny.wav().byteLength, 444); assert(SPAN > STEP);
 console.log('karaoke model maths: ok');
})().catch(e => { console.error(e); process.exit(1); });
