'use strict';
// karaoke-dsp.js: turns the lead vocal down in a stereo recording. One engine, three homes: an AudioWorklet (live, computers and
// Android), a Worker (whole song at once, iPhone) and Node (tests/karaoke.test.cjs).
// How: lead vocals are almost always mixed equally into left and right. For every short moment and every pitch, the part that is
// identical in both channels is estimated and taken away; what differs between them stays, in stereo. Everything below about 100 Hz
// stays too, so the bass and kick survive. It is not a studio stem: centred instruments (snare, solo) drop as well, and the echo of
// a voice, or a voice mixed to one side, remains.
(G => {
 const N = 4096, HOP = 1024, HALF = N / 2, LATENCY = N, HOLD = .3, OVER = 1.3;
 const WIN = Float64Array.from({ length: N }, (_, i) => .5 - .5 * Math.cos(2 * Math.PI * i / N));
 const COS = new Float64Array(HALF), SIN = new Float64Array(HALF), REV = new Uint16Array(N);
 for (let i = 0; i < HALF; i++) { COS[i] = Math.cos(2 * Math.PI * i / N); SIN[i] = Math.sin(2 * Math.PI * i / N); }
 for (let i = 0, bits = Math.log2(N); i < N; i++) { let r = 0; for (let b = 0; b < bits; b++) if (i >> b & 1) r |= 1 << (bits - 1 - b); REV[i] = r; }
 function fft(re, im) {
  for (let i = 0; i < N; i++) { const j = REV[i]; if (j > i) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
  for (let size = 2; size <= N; size <<= 1) { const h = size >> 1, step = N / size;
   for (let i = 0; i < N; i += size) for (let k = 0, w = 0; k < h; k++, w += step) { const c = COS[w], s = SIN[w], p = i + k, j = p + h, xr = re[j] * c + im[j] * s, xi = im[j] * c - re[j] * s;
    re[j] = re[p] - xr; im[j] = im[p] - xi; re[p] += xr; im[p] += xi; } }
 }
 const smooth = (x, a, b) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
 class VocalCut {
  constructor(rate, { amount = 1 } = {}) {
   this.inL = new Float32Array(N); this.inR = new Float32Array(N); this.outL = new Float32Array(N); this.outR = new Float32Array(N);
   this.re = new Float64Array(N); this.im = new Float64Array(N); this.s2 = new Float64Array(HALF + 1); this.d2 = new Float64Array(HALF + 1); this.pos = 0; this.fill = 0; this.amount = this.now = amount; this.rate = rate;
   // How much of the shared sound may go at each pitch: none in the bass, all where voices live, half in the very highest treble.
   this.band = Float64Array.from({ length: HALF + 1 }, (_, k) => { const f = k * rate / N; return smooth(f, 90, 150) * (1 - .5 * smooth(f, 10000, 15000)); });
   this.reset();
  }
  // Mono watch: with identical channels nothing tells voice from band, and removing the middle would remove the song.
  reset() { this.side = this.mid = 0; this.heard = 0; this.mono = false; }
  // Any block length; the output is LATENCY samples late.
  process(L, R, oL, oR) {
   for (let i = 0; i < L.length; i++) {
    const p = this.pos; oL[i] = this.outL[p]; oR[i] = this.outR[p]; this.outL[p] = this.outR[p] = 0; this.inL[p] = L[i]; this.inR[p] = R[i];
    this.pos = (p + 1) & (N - 1); if (++this.fill === HOP) { this.fill = 0; this.frame(); }
   }
  }
  frame() {
   const { re, im, inL, inR, outL, outR, band, pos } = this;
   for (let i = 0; i < N; i++) { const p = (pos + i) & (N - 1); re[i] = inL[p] * WIN[i]; im[i] = inR[p] * WIN[i]; }
   this.now += (((this.mono ? 0 : this.amount)) - this.now) * .35; // no clicks when the amount moves
   const amount = this.now; let side = 0, mid = 0;
   fft(re, im); // left in the real part, right in the imaginary one: one transform for both
   // Energy of the sum and of the difference of the channels, averaged a little over neighbouring pitches and moments.
   const { s2, d2 } = this;
   for (let k = 1; k < HALF; k++) { const m = N - k, lr = re[k] + re[m], li = im[k] - im[m], rr = im[k] + im[m], ri = re[m] - re[k], sr = lr + rr, si = li + ri, dr = lr - rr, di = li - ri, S = sr * sr + si * si, D = dr * dr + di * di;
    s2[k] = s2[k] * HOLD + S; d2[k] = d2[k] * HOLD + D; if (band[k]) { mid += S; side += D; } }
   for (let k = 1; k < HALF; k++) {
    const g = band[k]; if (!g) continue; const m = N - k, S = s2[k - 1] + 2 * s2[k] + s2[k + 1], D = d2[k - 1] + 2 * d2[k] + d2[k + 1];
    if (D >= S) continue; // nothing shared here
    // If the instruments differ between the channels, D is what they add to S: the rest of S is shared (a Wiener estimate).
    const a = amount * g * .25 * Math.min(1, OVER * (1 - D / S)), cr = a * (re[k] + re[m] + im[k] + im[m]), ci = a * (im[k] - im[m] + re[m] - re[k]);
    // L -= c and R -= c, written back into the packed spectrum (z = L + iR)
    re[k] -= cr - ci; im[k] -= ci + cr; re[m] -= cr + ci; im[m] -= cr - ci;
   }
   mid /= 4; side /= 4;
   if (mid > 1e-2) { this.heard++; this.side = this.side * .995 + side; this.mid = this.mid * .995 + mid;
    const r = this.side / this.mid; if (this.heard > 5 * this.rate / HOP && r < 5e-4) this.mono = true; else if (r > 1e-3) this.mono = false; }
   for (let i = 0; i < N; i++) im[i] = -im[i]; fft(re, im); // inverse
   const scale = 1 / (N * 1.5);
   for (let i = 0; i < N; i++) { const p = (pos + i) & (N - 1), w = WIN[i] * scale; outL[p] += re[i] * w; outR[p] -= im[i] * w; }
  }
 }
 // A whole song to a 16-bit WAV, in time with the original. null: a mono recording.
 function render(L, R, rate) {
  let s = 0, m = 0; for (let i = 0; i < L.length; i += 7) { const a = L[i] - R[i], b = L[i] + R[i]; s += a * a; m += b * b; } if (s < m * 5e-4) return null;
  const n = L.length, buf = new ArrayBuffer(44 + n * 4), v = new DataView(buf), pcm = new Int16Array(buf, 44), cut = new VocalCut(rate), B = 8192;
  const text = (o, t) => { for (let i = 0; i < t.length; i++) v.setUint8(o + i, t.charCodeAt(i)); };
  text(0, 'RIFF'); v.setUint32(4, 36 + n * 4, true); text(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 2, true); v.setUint32(24, rate, true); v.setUint32(28, rate * 4, true); v.setUint16(32, 4, true); v.setUint16(34, 16, true); text(36, 'data'); v.setUint32(40, n * 4, true);
  const il = new Float32Array(B), ir = new Float32Array(B), ol = new Float32Array(B), or = new Float32Array(B), c16 = x => Math.round(Math.max(-1, Math.min(1, x)) * 32767);
  cut.mono = false; cut.heard = -Infinity; // already decided above
  for (let at = 0; at < n + LATENCY; at += B) {
   il.fill(0); ir.fill(0); if (at < n) { il.set(L.subarray(at, at + B)); ir.set(R.subarray(at, at + B)); }
   cut.process(il, ir, ol, or);
   for (let i = 0; i < B; i++) { const o = at + i - LATENCY; if (o >= 0 && o < n) { pcm[2 * o] = c16(ol[i]); pcm[2 * o + 1] = c16(or[i]); } }
  }
  return buf;
 }
 if (typeof module !== 'undefined' && module.exports) { module.exports = { VocalCut, render, LATENCY }; return; }
 if (typeof AudioWorkletProcessor !== 'undefined') {
  registerProcessor('afterhours-karaoke', class extends AudioWorkletProcessor {
   constructor(o) {
    super(); this.cut = new VocalCut(sampleRate, { amount: o.processorOptions?.amount ?? 1 }); this.told = false; this.live = true;
    this.port.onmessage = ({ data: d }) => { if ('amount' in d) this.cut.amount = d.amount; if (d.song) { this.cut.reset(); this.told = false; } if (d.stop) this.live = false; };
   }
   process([i], [o]) {
    if (!i.length) { this.quiet ||= new Float32Array(128); i = [this.quiet]; }
    this.cut.process(i[0], i[1] || i[0], o[0], o[1]);
    if (this.cut.mono !== this.told) this.port.postMessage({ mono: this.told = this.cut.mono });
    return this.live;
   }
  });
  return;
 }
 G.onmessage = ({ data: { id, L, R, rate } }) => { try { const wav = render(L, R, rate); G.postMessage({ id, wav }, wav ? [wav] : []); } catch (e) { G.postMessage({ id, error: String(e?.message || e) }); } };
})(globalThis);
