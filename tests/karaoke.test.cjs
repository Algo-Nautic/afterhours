'use strict';
// The vocal remover on made-up sound: a centred "voice", instruments left and right, a centred bass.
const assert = require('node:assert'), { VocalCut, render, LATENCY } = require('../karaoke-dsp.js');
const rate = 44100, n = rate * 8, sig = f => Float32Array.from({ length: n }, (_, i) => f(i / rate)), S = (f, a) => t => a * Math.sin(2 * Math.PI * f * t);
const voice = sig(t => .25 * Math.sin(2 * Math.PI * 440 * t + 3 * Math.sin(2 * Math.PI * 5 * t)) + .1 * Math.sin(2 * Math.PI * 1320 * t)), left = sig(S(620, .2)), right = sig(S(930, .2)), bass = sig(S(70, .25));
const mix = (...x) => Float32Array.from({ length: n }, (_, i) => x.reduce((s, a) => s + a[i], 0));
const read = buf => { const p = new Int16Array(buf, 44); return [0, 1].map(c => Float32Array.from({ length: p.length / 2 }, (_, i) => p[2 * i + c] / 32767)); };
const db = x => 20 * Math.log10(x), A = rate, B = n - rate; // away from the edges
// How much of x is in y, at the same instant: 0 dB is untouched. Also proves the output is in time.
const level = (y, x) => { let xy = 0, xx = 0; for (let i = A; i < B; i++) { xy += x[i] * y[i]; xx += x[i] * x[i]; } return db(Math.abs(xy / xx) + 1e-9); };
const L = mix(voice, left, bass), R = mix(voice, right, bass), wav = render(L, R, rate), [l, r] = read(wav);
assert.equal(wav.byteLength, 44 + n * 4, 'as long as the original');
for (const [name, y, x] of [['left', l, left], ['right', r, right]]) {
 assert(level(y, voice) < -20, name + ' voice ' + level(y, voice)); assert(Math.abs(level(y, x)) < 1, name + ' instrument ' + level(y, x)); assert(Math.abs(level(y, bass)) < .5, name + ' bass ' + level(y, bass));
}
assert(level(l, right) < -30, 'stereo stays: nothing leaks across');
// amount 0 gives the song back untouched, only late
{ const c = new VocalCut(rate, { amount: 0 }), a = new Float32Array(n), b = new Float32Array(n); for (let i = 0; i < n; i += 128) c.process(L.subarray(i, i + 128), R.subarray(i, i + 128), a.subarray(i, i + 128), b.subarray(i, i + 128));
 let worst = 0; for (let i = A; i < B; i++) worst = Math.max(worst, Math.abs(a[i] - L[i - LATENCY]), Math.abs(b[i] - R[i - LATENCY])); assert(worst < 1e-5, 'identical ' + worst); }
// mono recordings are refused when rendering, and play on untouched live, after a moment
assert.equal(render(L, L, rate), null);
{ const c = new VocalCut(rate), a = new Float32Array(n), b = new Float32Array(n); for (let i = 0; i < n; i += 128) c.process(L.subarray(i, i + 128), L.subarray(i, i + 128), a.subarray(i, i + 128), b.subarray(i, i + 128));
 assert(c.mono); let e = 0; for (let i = n - 4410; i < n; i++) e = Math.max(e, Math.abs(a[i] - L[i - LATENCY])); assert(e < 1e-2, 'mono plays normally ' + e); c.reset(); assert(!c.mono, 'the next song starts fresh'); }
{ const t = process.hrtime.bigint(); render(L, R, rate); const s = Number(process.hrtime.bigint() - t) / 1e9; assert(s < 4, '8 s of music took ' + s + ' s'); console.log('karaoke: ok, voice ' + level(l, voice).toFixed(1) + ' dB, ' + (8 / s).toFixed(0) + 'x real time'); }
