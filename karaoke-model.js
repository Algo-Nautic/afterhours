'use strict';
// karaoke-model.js: a worker that takes every voice out of a song with a neural network trained for it (UVR-MDX-NET Inst HQ 4, run
// by ONNX Runtime on the graphics chip) and leaves the instruments. Files in karaoke/. Nothing is uploaded.
// A song is cut in pieces of about 5 s. The piece you are listening to goes first, so a first copy is ready long before the whole song:
// what is not done yet still has the original sound in it. In: {id, L, R} a song at 44.1 kHz; {want, at} which song and second is being
// heard; {blend, guide} the singer back at this level; {drop}. Out: {id, wav, whole}, {id, done} from 0 to 1, {loading}, {error}.
(G => {
 const RATE = 44100, N = 5120, M = N / 5, HALF = N / 2, HOP = 1024, T = 256, F = 2560, P = F * T, SPAN = HOP * (T - 1), EDGE = 6144, FADE = 4096, STEP = SPAN - 2 * EDGE - FADE;
 const TAU = 2 * Math.PI, WIN = Float64Array.from({ length: N }, (_, i) => .5 - .5 * Math.cos(TAU * i / N)), COS = Float64Array.from({ length: N }, (_, i) => Math.cos(TAU * i / N)), SIN = Float64Array.from({ length: N }, (_, i) => Math.sin(TAU * i / N));
 const BITS = Math.log2(M), REV = Uint16Array.from({ length: M }, (_, i) => { let r = 0; for (let b = 0; b < BITS; b++) if (i >> b & 1) r |= 1 << (BITS - 1 - b); return r; });
 const C1 = Math.cos(TAU / 5), C2 = Math.cos(2 * TAU / 5), S1 = Math.sin(TAU / 5), S2 = Math.sin(2 * TAU / 5);
 const sr = new Float64Array(N), si = new Float64Array(N);
 // Five transforms of 1024 points, joined: 5120 is what the network was trained on. In place, forward.
 function fft(re, im) {
  for (let q = 0; q < 5; q++) { const o = q * M; for (let i = 0; i < M; i++) { const j = REV[i] * 5 + q; sr[o + i] = re[j]; si[o + i] = im[j]; }
   for (let size = 2; size <= M; size <<= 1) { const h = size >> 1, step = N / size; for (let i = o; i < o + M; i += size) for (let k = 0, w = 0; k < h; k++, w += step) { const c = COS[w], s = SIN[w], a = i + k, b = a + h, x = sr[b] * c + si[b] * s, y = si[b] * c - sr[b] * s; sr[b] = sr[a] - x; si[b] = si[a] - y; sr[a] += x; si[a] += y; } } }
  for (let k = 0; k < M; k++) {
   const a = M + k, b = a + M, c = b + M, d = c + M, w2 = 2 * k, w3 = 3 * k, w4 = 4 * k;
   const x0 = sr[k], y0 = si[k], x1 = sr[a] * COS[k] + si[a] * SIN[k], y1 = si[a] * COS[k] - sr[a] * SIN[k], x2 = sr[b] * COS[w2] + si[b] * SIN[w2], y2 = si[b] * COS[w2] - sr[b] * SIN[w2];
   const x3 = sr[c] * COS[w3] + si[c] * SIN[w3], y3 = si[c] * COS[w3] - sr[c] * SIN[w3], x4 = sr[d] * COS[w4] + si[d] * SIN[w4], y4 = si[d] * COS[w4] - sr[d] * SIN[w4];
   const px = x1 + x4, py = y1 + y4, qx = x2 + x3, qy = y2 + y3, ux = x1 - x4, uy = y1 - y4, vx = x2 - x3, vy = y2 - y3;
   const ax = x0 + C1 * px + C2 * qx, ay = y0 + C1 * py + C2 * qy, bx = x0 + C2 * px + C1 * qx, by = y0 + C2 * py + C1 * qy, ex = S1 * uy + S2 * vy, ey = S1 * ux + S2 * vx, gx = S2 * uy - S1 * vy, gy = S2 * ux - S1 * vx;
   re[k] = x0 + px + qx; im[k] = y0 + py + qy; re[a] = ax + ex; im[a] = ay - ey; re[d] = ax - ex; im[d] = ay + ey; re[b] = bx + gx; im[b] = by - gy; re[c] = bx - gx; im[c] = by + gy;
  }
 }
 const NORM = new Float64Array(SPAN + N); for (let t = 0; t < T; t++) for (let i = 0; i < N; i++) NORM[t * HOP + i] += WIN[i] * WIN[i];
 const re = new Float64Array(N), im = new Float64Array(N);
 // One piece of SPAN samples through the network. run: spectrum in, spectrum out.
 async function piece(l, r, run) {
  const x = new Float32Array(4 * P), at = i => i < 0 ? -i : i >= SPAN ? 2 * SPAN - 2 - i : i;
  for (let t = 0; t < T; t++) {
   for (let i = 0; i < N; i++) { const j = at(t * HOP - HALF + i); re[i] = l[j] * WIN[i]; im[i] = r[j] * WIN[i]; }
   fft(re, im); // left in the real part, right in the imaginary one
   for (let k = 0; k < F; k++) { const m = (N - k) % N, z = k * T + t; x[z] = (re[k] + re[m]) / 2; x[P + z] = (im[k] - im[m]) / 2; x[2 * P + z] = (im[k] + im[m]) / 2; x[3 * P + z] = (re[m] - re[k]) / 2; }
  }
  // The network works without the lowest three rows (under 25 Hz): no voice there, so they come from the song itself.
  const low = [0, 1, 2, 3].map(c => x.slice(c * P, c * P + 3 * T)); for (let c = 0; c < 4; c++) x.fill(0, c * P, c * P + 3 * T);
  const y = await run(x); low.forEach((v, c) => y.set(v, c * P));
  const a = new Float64Array(SPAN + N), b = new Float64Array(SPAN + N);
  for (let t = 0; t < T; t++) {
   re.fill(0); im.fill(0);
   for (let k = 0; k < F; k++) { const z = k * T + t, lr = y[z], li = y[P + z], rr = y[2 * P + z], ri = y[3 * P + z]; re[k] = lr - ri; im[k] = -(li + rr); if (k) { re[N - k] = lr + ri; im[N - k] = li - rr; } }
   fft(re, im); // of the conjugate: the inverse
   for (let i = 0, o = t * HOP; i < N; i++, o++) { const w = WIN[i] / N; a[o] += re[i] * w; b[o] -= im[i] * w; }
  }
  const ol = new Float32Array(SPAN), or = new Float32Array(SPAN); for (let i = 0; i < SPAN; i++) { const n = NORM[i + HALF]; ol[i] = a[i + HALF] / n; or[i] = b[i + HALF] / n; }
  return [ol, or];
 }
 const c16 = v => Math.round(Math.max(-1, Math.min(1, v)) * 32767);
 class Song {
  constructor(L, R) { this.L = L; this.R = R; this.n = L.length; this.oL = L.slice(); this.oR = R.slice(); this.count = Math.max(1, Math.ceil((this.n - FADE) / STEP)); this.done = new Uint8Array(this.count); this.left = this.count; this.told = false; }
  of(second) { return Math.max(0, Math.min(this.count - 1, Math.floor(second * RATE / STEP))); }
  next(second) { const k = this.of(second); for (let i = 0; i < this.count; i++) { const j = (k + i) % this.count; if (!this.done[j]) return j; } return -1; }
  ahead(second) { let k = this.of(second); while (k < this.count && this.done[k]) k++; return k === this.count ? Infinity : Math.max(0, k * STEP / RATE - second); }
  // Neighbouring pieces fade into each other; each adds its share of (instruments - song) to the song.
  async work(k, run) {
   const { L, R, n } = this, from = k * STEP - EDGE, l = new Float32Array(SPAN), r = new Float32Array(SPAN), a = Math.max(0, from), b = Math.min(n, from + SPAN); l.set(L.subarray(a, b), a - from); r.set(R.subarray(a, b), a - from);
   const [x, y] = await piece(l, r, run), size = STEP + FADE;
   for (let i = 0; i < size; i++) { const p = k * STEP + i; if (p >= n) break; let w = 1; if (i < FADE && k) w = (i + .5) / FADE; else if (i >= STEP && k < this.count - 1) w = 1 - (i - STEP + .5) / FADE;
    const j = i + EDGE; this.oL[p] += w * (x[j] - L[p]); this.oR[p] += w * (y[j] - R[p]); }
   this.done[k] = 1; if (!--this.left) this.pack();
  }
  // Finished: 16 bits are enough from here on, at half the memory.
  pack() { const f = (l, r) => { const o = new Int16Array(2 * this.n); for (let i = 0; i < this.n; i++) { o[2 * i] = c16(l[i]); o[2 * i + 1] = c16(r[i]); } return o; }; this.song = f(this.L, this.R); this.band = f(this.oL, this.oR); this.L = this.R = this.oL = this.oR = null; }
  wav(guide = 0) {
   const n = this.n, buf = new ArrayBuffer(44 + n * 4), v = new DataView(buf), o = new Int16Array(buf, 44), text = (p, t) => { for (let i = 0; i < t.length; i++) v.setUint8(p + i, t.charCodeAt(i)); };
   text(0, 'RIFF'); v.setUint32(4, 36 + n * 4, true); text(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 2, true); v.setUint32(24, RATE, true); v.setUint32(28, RATE * 4, true); v.setUint16(32, 4, true); v.setUint16(34, 16, true); text(36, 'data'); v.setUint32(40, n * 4, true);
   if (this.band) { if (!guide) o.set(this.band); else for (let i = 0; i < o.length; i++) o[i] = Math.round(this.band[i] + guide * (this.song[i] - this.band[i])); }
   else for (let i = 0; i < n; i++) { o[2 * i] = c16(this.oL[i] + guide * (this.L[i] - this.oL[i])); o[2 * i + 1] = c16(this.oR[i] + guide * (this.R[i] - this.oR[i])); }
   return buf;
  }
 }
 // Is enough done to start listening? What is ready must last until the rest is, with room to spare.
 const enough = (song, second, perPiece) => { const a = song.ahead(second); return a === Infinity || a >= Math.max(8, 1.5 * song.left * perPiece + 2); };
 if (typeof module !== 'undefined' && module.exports) { module.exports = { Song, piece, enough, RATE, STEP, SPAN }; return; }

 const songs = new Map(); let close = null, want = null, at = 0, guide = 0, busy = false, session = null, pace = 1;
 const post = (m, t) => G.postMessage(m, t || []), send = (id, song) => { const wav = song.wav(guide); post({ id, wav, whole: !song.left }, [wav]); };
 async function files() {
  // Kept on the device after the first time: about 37 MB to download.
  const get = async f => { const u = new URL('karaoke/' + f + '?v=1', G.location.href).href; let c = null; try { c = await caches.open('afterhours-karaoke-1'); const hit = await c.match(u); if (hit) return new Uint8Array(await hit.arrayBuffer()); } catch {}
   const r = await fetch(u); if (!r.ok) throw Error('download ' + r.status); const all = +r.headers.get('content-length') || 0, parts = []; let n = 0;
   for (const s = r.body.getReader(); ;) { const { done, value } = await s.read(); if (done) break; parts.push(value); n += value.length; if (f === 'weights.bin' && all) post({ loading: Math.min(1, n / all) }); }
   const b = new Blob(parts); try { await c?.put(u, new Response(b)); } catch {} return new Uint8Array(await b.arrayBuffer()); };
  return Promise.all([get('vocals.onnx'), get('weights.bin'), get('ort.wasm')]);
 }
 async function open() {
  if (!G.ort) G.importScripts('karaoke/ort.js?v=1'); const o = G.ort; o.env.wasm.numThreads = 1; o.env.wasm.wasmPaths = { mjs: new URL('karaoke/ort-wasm.js?v=1', G.location.href).href }; o.env.logLevel = 'error';
  const [graph, data, wasm] = await files(); o.env.wasm.wasmBinary = wasm.buffer; const s = await o.InferenceSession.create(graph, { executionProviders: [{ name: 'webgpu', storageBufferCacheMode: 'simple' }], externalData: [{ path: 'weights.bin', data }] });
  close = () => s.release();
  return async x => { const t = new o.Tensor('float32', x, [1, 4, F, T]), r = (await s.run({ input: t })).output, y = await r.getData(); r.dispose(); return y; };
 }
 async function go() {
  if (busy) return; busy = true;
  try {
   for (let bad = 0; ;) {
    const run = await (session ||= open());
    let id = songs.get(want)?.left ? want : null; if (id === null) for (const [k, s] of songs) if (s.left) { id = k; break; } if (id === null) break;
    const song = songs.get(id), here = () => id === want ? at : 0, t = performance.now(); 
    // The graphics chip can fail a piece when memory is short: that piece again, on a fresh start, before giving up.
    try { await song.work(song.next(here()), run); bad = 0; } catch (e) { if (++bad > 2) throw e; session = null; try { await close?.(); } catch {} await new Promise(r => setTimeout(r, 300 * bad)); continue; } pace = pace * .5 + (performance.now() - t) / 2000;
    if (songs.get(id) !== song) continue; post({ id, done: 1 - song.left / song.count });
    if (!song.left) send(id, song); else if (id === want && !song.told && enough(song, at, pace)) { song.told = true; send(id, song); }
    await new Promise(r => setTimeout(r)); // let messages in
   }
  } catch (e) { session = null; post({ error: String(e?.message || e) }); } finally { busy = false; }
 }
 G.onmessage = ({ data: d }) => {
  if ('guide' in d) guide = d.guide; if ('want' in d) { want = d.want; at = d.at || 0; const s = songs.get(want); if (s?.left && s.told && !s.done[s.of(at)]) s.told = false; }
  if ('drop' in d) songs.delete(d.drop); if (d.L) songs.set(d.id, new Song(d.L, d.R || d.L.slice()));
  if ('blend' in d) { const s = songs.get(d.blend); if (s && (s.told || !s.left)) send(d.blend, s); } go();
 };
})(globalThis);
