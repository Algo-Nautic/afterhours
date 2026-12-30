'use strict';
(() => {
  // Afterhours Sonic: on-device music intelligence (live Web Audio tap + offline/live feature extraction).
  // Nothing here ever leaves the device.
  const FEAT_KEY = 'afterhours:sonic-features-v1';
  const LIVE_KEY = 'afterhours:sonic-live';
  const MAX_BYTES = 25 * 1024 * 1024;
  const NOTES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
  const $id = id => document.getElementById(id);
  const sonicKey = t => t?.vault?.requestNumber ? 'req-' + t.vault.requestNumber : t?.requestedNumber ? 'req-' + t.requestedNumber : t?.id;
  const cur = () => { try { return typeof current !== 'undefined' ? current : null; } catch { return null; } };
  const lsGet = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  const toastMsg = m => { try { typeof toast === 'function' && toast(m); } catch {} };
  const audioEl = () => $id('audio');
  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

  const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
  const rng = seed => () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  const fold = bpm => { if (!bpm || !isFinite(bpm)) return null; while (bpm < 70) bpm *= 2; while (bpm > 180) bpm /= 2; return bpm; };

  // ---------- Camelot / key ----------
  const camelot = (pc, minor) => {
    const maj = minor ? (pc + 3) % 12 : pc;
    return ((7 + (maj * 7) % 12) % 12 + 1) + (minor ? 'A' : 'B');
  };
  const KK_MAJ = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
  const KK_MIN = [6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];
  const corr = (a, b) => {
    let ma = 0, mb = 0; for (let i = 0; i < 12; i++) { ma += a[i]; mb += b[i]; } ma /= 12; mb /= 12;
    let n = 0, da = 0, db = 0;
    for (let i = 0; i < 12; i++) { const x = a[i] - ma, y = b[i] - mb; n += x * y; da += x * x; db += y * y; }
    return da && db ? n / Math.sqrt(da * db) : 0;
  };
  function detectKey(chroma) {
    const scores = [];
    for (let p = 0; p < 12; p++) {
      const rotMaj = [], rotMin = [];
      for (let i = 0; i < 12; i++) { rotMaj[i] = KK_MAJ[(i - p + 12) % 12]; rotMin[i] = KK_MIN[(i - p + 12) % 12]; }
      scores.push({ pc: p, minor: false, r: corr(chroma, rotMaj) }, { pc: p, minor: true, r: corr(chroma, rotMin) });
    }
    scores.sort((a, b) => b.r - a.r);
    const best = scores[0], second = scores[1];
    return { pc: best.pc, minor: best.minor, confidence: clamp(0.5 * best.r + 4 * (best.r - second.r)) };
  }

  // ---------- store ----------
  let store = lsGet(FEAT_KEY, {}) || {};
  // Drop results from older analysis versions (ALGO is defined further down, so use the
  // literal here); they are re-analysed in the background with the current algorithm.
  for (const k of Object.keys(store)) if (!store[k] || (!store[k].estimated && (store[k].algo || 1) < 2)) delete store[k];
  const listeners = {};
  const emit = (ev, ...a) => (listeners[ev] || []).slice().forEach(cb => { try { cb(...a); } catch (e) { console.warn('sonic listener', e); } });
  const on = (ev, cb) => { (listeners[ev] = listeners[ev] || []).push(cb); return () => { listeners[ev] = listeners[ev].filter(x => x !== cb); }; };
  const persistStore = () => lsSet(FEAT_KEY, store);

  function estimate(t) {
    const seed = hash(`${t?.title || ''}|${t?.artist || ''}|${t?.album || ''}`);
    const r = rng(seed);
    const bpm = Math.round(80 + r() * 90);
    const pc = Math.floor(r() * 12), minor = r() < 0.45;
    return {
      bpm, key: NOTES[pc], mode: minor ? 'minor' : 'major', camelot: camelot(pc, minor),
      energy: +(0.25 + r() * 0.6).toFixed(2), brightness: +(0.25 + r() * 0.55).toFixed(2),
      danceability: +(0.3 + r() * 0.6).toFixed(2), valence: +(0.2 + r() * 0.65).toFixed(2),
      confidence: 0, estimated: true, analyzedAt: 0
    };
  }
  const estCache = new Map();
  // Key estimates below this confidence are too unreliable to show as fact
  // (spot-checks against published keys were often wrong under ~0.45).
  const KEY_CONF = 0.45;
  // Bump when the analysis changes so stored results from older versions are redone.
  const ALGO = 2;
  function features(t) {
    if (!t) return null;
    const k = sonicKey(t);
    if (store[k]) { const f = store[k]; if (f.keyConfident === undefined) f.keyConfident = !f.estimated && (f.confidence || 0) >= KEY_CONF; return f; }
    let e = estCache.get(k);
    if (!e) { e = estimate(t); estCache.set(k, e); }
    return e;
  }
  const isReal = t => { const k = sonicKey(t); return !!(k && store[k] && !store[k].estimated); };
  const analyzed = () => Object.values(store).filter(f => f && !f.estimated).length;
  const all = () => Object.entries(store);
  const hue = t => {
    const f = features(t);
    if (!f) return 200;
    const pc = NOTES.indexOf(f.key);
    if (pc < 0) return hash(String(t?.title || '')) % 360;
    const maj = f.mode === 'minor' ? (pc + 3) % 12 : pc;
    return ((maj * 7) % 12 * 30 + (f.mode === 'minor' ? 345 : 15) + 360) % 360;
  };
  function compat(a, b) {
    const fa = features(a), fb = features(b);
    if (!fa || !fb) return 0.5;
    const na = parseInt(fa.camelot), nb = parseInt(fb.camelot), la = fa.camelot.slice(-1), lb = fb.camelot.slice(-1);
    const d = Math.min((na - nb + 12) % 12, (nb - na + 12) % 12);
    let ks;
    if (d === 0 && la === lb) ks = 1;
    else if ((d === 1 && la === lb) || (d === 0 && la !== lb)) ks = 0.85;
    else if (d === 1) ks = 0.55;
    else if (d === 2 && la === lb) ks = 0.5;
    else ks = Math.max(0.1, 0.4 - 0.06 * d);
    if (fa.keyConfident === false || fb.keyConfident === false || fa.estimated || fb.estimated) ks = 0.5 + (ks - 0.5) * 0.3;
    const ratio = fa.bpm / fb.bpm;
    let best = 9; for (const m of [1, 2, 0.5]) best = Math.min(best, Math.abs(Math.log2(ratio * m)));
    const bs = clamp(1 - best * 6);
    const es = clamp(1 - Math.abs(fa.energy - fb.energy) * 1.2);
    return clamp(ks * 0.5 + bs * 0.3 + es * 0.2);
  }

  function saveFeatures(t, partial) {
    const k = sonicKey(t); if (!k) return null;
    const f = Object.assign({}, partial, { estimated: false, analyzedAt: Date.now() });
    f.bpm = Math.round(clamp(f.bpm, 60, 200));
    store[k] = f; estCache.delete(k); persistStore();
    emit('features', k, f); featDoc?.changed();
    return f;
  }
  // ---------- shared pre-calculated analysis (encrypted sync across devices) ----------
  const r3 = v => Math.round(clamp(+v || 0) * 1000);
  function exportFeatures() {
    const out = {};
    for (const [k, f] of Object.entries(store)) if (f && !f.estimated && (f.algo || 1) >= 2) out[k] = [f.bpm, Math.max(0, NOTES.indexOf(f.key)), f.mode === 'minor' ? 1 : 0, r3(f.energy), r3(f.brightness), r3(f.danceability), r3(f.valence), r3(f.confidence), f.algo || 2, Math.round((f.analyzedAt || 0) / 1000)];
    return out;
  }
  function importFeatures(map) {
    let n = 0;
    for (const [k, a] of Object.entries(map || {})) {
      if (!Array.isArray(a) || a.length < 9 || (a[8] || 0) < 2 || (store[k] && !store[k].estimated)) continue;
      const pc = Math.max(0, Math.min(11, a[1] | 0)), minor = !!a[2];
      store[k] = { bpm: a[0], key: NOTES[pc], mode: minor ? 'minor' : 'major', camelot: camelot(pc, minor), energy: a[3] / 1000, brightness: a[4] / 1000, danceability: a[5] / 1000, valence: a[6] / 1000, confidence: a[7] / 1000, algo: a[8], estimated: false, analyzedAt: (a[9] || 0) * 1000, source: 'synced' };
      estCache.delete(k); n++;
    }
    if (n) { persistStore(); for (const k of Object.keys(map)) if (store[k]?.source === 'synced') emit('features', k, store[k]); refreshLibUi(); }
    return n;
  }
  let featDoc = null;
  setTimeout(() => {
    featDoc = window.AfterhoursSync?.doc('sonic-features', {
      every: 120000,
      local: exportFeatures,
      merge: (local, remote) => { const value = { ...(remote || {}) }; let push = false, pull = false; for (const [k, a] of Object.entries(local)) if (!value[k]) { value[k] = a; push = true; } for (const k of Object.keys(remote || {})) if (!local[k]) pull = true; return { value, pull, push }; },
      apply: importFeatures
    }) || null;
  }, 0);
  function buildFeatures({ chroma, rms, centroid, bpm, regularity }) {
    const kd = detectKey(chroma);
    const energy = clamp((20 * Math.log10(Math.max(rms, 1e-5)) + 38) / 30);
    const brightness = clamp((centroid - 500) / 4500);
    const tempoSuit = Math.exp(-0.5 * Math.pow((bpm - 118) / 32, 2));
    const danceability = clamp(0.15 + 0.85 * clamp(regularity) * (0.45 + 0.55 * tempoSuit));
    const valence = clamp(0.2 + 0.3 * (kd.minor ? 0 : 1) + 0.3 * brightness + 0.2 * clamp((bpm - 70) / 100));
    const r2 = v => +v.toFixed(3);
    return {
      bpm: Math.round(bpm), key: NOTES[kd.pc], mode: kd.minor ? 'minor' : 'major', camelot: camelot(kd.pc, kd.minor),
      energy: r2(energy), brightness: r2(brightness), danceability: r2(danceability), valence: r2(valence),
      confidence: r2(kd.confidence), algo: ALGO
    };
  }

  // ---------- offline analysis ----------
  // Yield between ~7 ms work slices. The app animates continuously (ambient colour,
  // hub orb), so true idle periods are rare; a short timeout keeps analysis moving
  // (~10% of one core) while still giving every frame priority.
  const idle = () => new Promise(res => (window.requestIdleCallback ? requestIdleCallback(res, { timeout: 60 }) : setTimeout(res, 16)));
  const N = 2048, HOP = 512;
  const win = new Float32Array(N); for (let i = 0; i < N; i++) win[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / (N - 1));
  const rev = new Uint16Array(N); for (let i = 0, bits = Math.log2(N); i < N; i++) { let r = 0; for (let b = 0; b < bits; b++) if (i & (1 << b)) r |= 1 << (bits - 1 - b); rev[i] = r; }
  const cosT = new Float32Array(N / 2), sinT = new Float32Array(N / 2);
  for (let i = 0; i < N / 2; i++) { cosT[i] = Math.cos(2 * Math.PI * i / N); sinT[i] = -Math.sin(2 * Math.PI * i / N); }
  const re = new Float32Array(N), im = new Float32Array(N);
  function fft() {
    for (let i = 0; i < N; i++) { const j = rev[i]; if (j > i) { const t = re[i]; re[i] = re[j]; re[j] = t; } }
    for (let size = 2; size <= N; size <<= 1) {
      const half = size >> 1, step = N / size;
      for (let s = 0; s < N; s += size) {
        for (let k = 0, w = 0; k < half; k++, w += step) {
          const a = s + k, b = a + half;
          const tr = re[b] * cosT[w] - im[b] * sinT[w], ti = re[b] * sinT[w] + im[b] * cosT[w];
          re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
        }
      }
    }
  }
  async function decodeTrack(t) {
    let buf;
    if (t.blob) { if (t.blob.size > MAX_BYTES) return null; buf = await t.blob.arrayBuffer(); }
    else {
      const r = await fetch(t.src);
      if (!r.ok) return null;
      if ((+r.headers.get('content-length') || 0) > MAX_BYTES) return null;
      buf = await r.arrayBuffer();
      if (buf.byteLength > MAX_BYTES) return null;
    }
    return decodeBuffer(buf, 0, ab => { try { window.AfterhoursPassages?.decoded(t, ab); } catch {} });
  }
  async function decodeBuffer(buf, minSec, whole) {
    const Off = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    const sr = 22050;
    const oc = new Off(1, sr, sr);
    const ab = await new Promise((res, rej) => { const p = oc.decodeAudioData(buf, res, rej); p && p.then && p.then(res, rej); });
    if (minSec && ab.duration < minSec) return null;
    whole?.(ab); // passages.js draws the song from the same decode
    const len = ab.length, span = 90 * ab.sampleRate;
    const start = len > span ? Math.floor((len - span) / 2) : 0, end = Math.min(len, start + span);
    const mono = new Float32Array(end - start), chs = ab.numberOfChannels;
    for (let c = 0; c < chs; c++) { const d = ab.getChannelData(c); for (let i = start; i < end; i++) mono[i - start] += d[i] / chs; }
    return { data: mono, sr: ab.sampleRate };
  }
  async function analyseSamples({ data, sr }) {
    const frames = Math.max(0, Math.floor((data.length - N) / HOP));
    if (frames < 40) return null;
    const bw = sr / N, maxBin = Math.min(N / 2 - 1, Math.floor(4000 / bw));
    const chroma = new Float64Array(12), env = new Float32Array(frames), prev = new Float32Array(maxBin + 1);
    const pcOf = new Int8Array(N / 2).fill(-1);
    for (let b = 1; b < N / 2; b++) { const f = b * bw; if (f >= 65 && f <= 2000) pcOf[b] = ((Math.round(12 * Math.log2(f / 440) + 69) % 12) + 12) % 12; }
    let rmsSum = 0, cenNum = 0, cenDen = 0, i = 0;
    while (i < frames) {
      await idle();
      const t0 = performance.now();
      while (i < frames && performance.now() - t0 < 7) {
        const off = i * HOP; let e2 = 0;
        for (let k = 0; k < N; k++) { const v = data[off + k]; e2 += v * v; re[k] = v * win[k]; im[k] = 0; }
        rmsSum += e2 / N;
        fft();
        let flux = 0;
        for (let b = 1; b < N / 2; b++) {
          const m = Math.sqrt(re[b] * re[b] + im[b] * im[b]) / N;
          if (b <= maxBin) { const l = Math.log1p(m * 400); const d = l - prev[b]; if (d > 0) flux += d; prev[b] = l; }
          if (pcOf[b] >= 0) chroma[pcOf[b]] += m;
          cenNum += b * bw * m; cenDen += m;
        }
        env[i] = flux; i++;
      }
    }
    const rms = Math.sqrt(rmsSum / frames), centroid = cenDen ? cenNum / cenDen : 1500;
    const tempo = tempoFromEnv(env, sr / HOP);
    return buildFeatures({ chroma: Array.from(chroma), rms, centroid, bpm: tempo.bpm, regularity: tempo.regularity });
  }
  function tempoFromEnv(env, fr) {
    const n = env.length; let mean = 0; for (let i = 0; i < n; i++) mean += env[i]; mean /= n;
    const x = new Float32Array(n); for (let i = 0; i < n; i++) x[i] = env[i] - mean;
    const maxLag = Math.min(n - 2, Math.ceil(fr * 60 / 60) * 2 + 4), ac = new Float32Array(maxLag + 2);
    for (let l = 0; l <= maxLag; l++) { let s = 0; for (let i = 0; i + l < n; i++) s += x[i] * x[i + l]; ac[l] = s / (n - l); }
    const at = l => { const i = Math.floor(l), f = l - i; return i + 1 > maxLag ? 0 : ac[i] * (1 - f) + ac[i + 1] * f; };
    const score = bpm => {
      const lag = fr * 60 / bpm;
      const prior = Math.exp(-0.5 * Math.pow(Math.log2(bpm / 120) / 0.7, 2));
      return (at(lag) + 0.5 * at(lag * 2) + 0.25 * at(lag * 3)) * (0.6 + 0.4 * prior);
    };
    let best = 120, bestScore = -1e9;
    for (let bpm = 70; bpm <= 180; bpm += 0.5) { const sc = score(bpm); if (sc > bestScore) { bestScore = sc; best = bpm; } }
    // Half-time guard: autocorrelation favours slow multiples on busy material
    // (e.g. a 140 BPM pop track read as 70). Prefer double time when it fits nearly as well.
    // Only for genuinely slow reads: a 0.72 threshold at <95 doubled real 75–95 BPM ballads
    // (Yellow, Thinking Out Loud) in spot-checks against published tempos.
    if (best < 76 && best * 2 <= 180 && bestScore > 0 && score(best * 2) >= 0.8 * bestScore) best *= 2;
    return { bpm: fold(best), regularity: ac[0] > 0 ? clamp(at(fr * 60 / best) / ac[0] * 1.6) : 0 };
  }

  const inflight = new Set();
  async function analyze(t) {
    const k = sonicKey(t);
    if (!k || (store[k] && !store[k].estimated) || inflight.has(k)) return store[k] || null;
    if (!t.blob && !t.src) return null;
    inflight.add(k);
    try {
      const dec = await decodeTrack(t);
      if (!dec) return null;
      const f = await analyseSamples(dec);
      return f ? saveFeatures(t, f) : null;
    } catch (e) { return null; }
    finally { inflight.delete(k); }
  }
  const offlineEligible = t => t && !(store[sonicKey(t)] && !store[sonicKey(t)].estimated) &&
    (t.blob || (t.demo && t.src && !/^(https?:)?\/\//.test(t.src)) || (t.src && String(t.src).startsWith('blob:')));
  let scanning = false;
  async function scanQueue() {
    if (scanning) return; scanning = true;
    try {
      let list = [];
      try { list = list.concat(typeof tracks !== 'undefined' ? tracks : [], typeof requestedRows !== 'undefined' ? requestedRows : []); } catch {}
      const seen = new Set();
      for (const t of list) {
        const k = sonicKey(t); if (!k || seen.has(k)) continue; seen.add(k);
        if (!offlineEligible(t) || inflight.has(k) || failed.has(k)) continue;
        const f = await analyze(t);
        if (!f) failed.add(k);
        await new Promise(r => setTimeout(r, 1200));
      }
    } finally { scanning = false; }
  }
  const failed = new Set();

  // ---------- background library analysis (opt-in, vault parts) ----------
  const LIB_KEY = 'afterhours:sonic-library';
  const FAIL_KEY = 'afterhours:sonic-failed-v1';
  const PART_MB = 4.19, MIN_GAP = 4000, MIN_SEC = 10;
  // On by default on computers (results are shared with every device through the encrypted sync, so each
  // song is analysed once); phones stay opt-in to spare mobile data and battery.
  const coarse = (() => { try { return matchMedia('(hover:none) and (pointer:coarse)').matches; } catch { return false; } })();
  let libOn = (() => { const v = lsGet(LIB_KEY, null); return v === null ? !coarse : v === true; })();
  const libFailed = new Set(Array.isArray(lsGet(FAIL_KEY, [])) ? lsGet(FAIL_KEY, []) : []);
  const softFails = new Map();
  let libRunning = false, libTimer = null, libBusy = false;
  const saveFailed = () => lsSet(FAIL_KEY, [...libFailed]);
  function vaultList() {
    let list = [];
    try { list = list.concat(typeof tracks !== 'undefined' ? tracks : [], typeof requestedRows !== 'undefined' ? requestedRows : []); } catch {}
    const seen = new Map();
    for (const t of list) {
      const k = sonicKey(t);
      if (!k || seen.has(k) || !t?.vault?.parts?.length || !t.vault.id) continue;
      seen.set(k, t);
    }
    return seen;
  }
  // Analyse what is most likely to play next first: current, queue, the list playing, recent, favorites, playlists.
  function priorityOrder(m) {
    const out = new Map(), add = t => { const k = t && sonicKey(t); if (k && m.has(k) && !out.has(k)) out.set(k, m.get(k)); };
    try {
      const by = id => { try { return trackBy(id); } catch { return null; } };
      add(cur()); (typeof queue !== 'undefined' ? queue : []).forEach(id => add(by(id)));
      (window.AfterhoursConnect?.source?.() || []).forEach(add);
      (typeof recent !== 'undefined' ? recent : []).slice(0, 60).forEach(id => add(by(id)));
      (typeof favorites !== 'undefined' ? [...favorites] : []).forEach(id => add(by(id)));
      (typeof playlists !== 'undefined' ? playlists : []).forEach(p => (p.ids || []).forEach(id => add(by(id))));
    } catch {}
    for (const [k, t] of m) if (!out.has(k)) out.set(k, t);
    return out;
  }
  function progress() {
    const m = vaultList(); let analysedN = 0, failedN = 0;
    for (const [k] of m) { if (store[k] && !store[k].estimated) analysedN++; else if (libFailed.has(k)) failedN++; }
    return { enabled: libOn, analysed: analysedN, total: m.size, failed: failedN, running: libOn && libRunning };
  }
  function netBlocked() {
    const c = navigator.connection;
    return !!(c && (c.saveData || /^(slow-2g|2g|3g)$/.test(c.effectiveType || '')));
  }
  function userBuffering() {
    const a = audioEl(), t = cur();
    return !!(a && t?.vault && !a.paused && !a.ended && a.readyState < 3);
  }
  async function analyseVaultPart(t) {
    const v = t.vault, n = v.parts.length;
    const order = (/mp3/i.test(t.quality || '') || /mpeg|mp3/i.test(v.mime || '')) && n > 1 ? [Math.floor(n / 2), 0] : [0];
    for (const i of order) {
      let buf = await AfterhoursVault.readPart(v, i);   // vault errors propagate (locked / network)
      let dec = null;
      try { dec = await decodeBuffer(buf, MIN_SEC); } catch { dec = null; }
      buf = null;
      if (!dec) continue;
      const f = await analyseSamples(dec);
      if (f) return f;
    }
    return null;
  }
  function schedule(ms) { clearTimeout(libTimer); libTimer = libOn ? setTimeout(libTick, ms) : null; }
  async function libTick() {
    if (!libOn || libBusy) return;
    libRunning = false;
    if (!window.AfterhoursVault?.readPart || document.hidden || netBlocked() || userBuffering()) { refreshLibUi(); return schedule(5000); }
    const m = priorityOrder(vaultList()); let pick = null, pk = null;
    for (const [k, t] of m) { if (store[k] && !store[k].estimated || libFailed.has(k) || inflight.has(k) || (softFails.get(k) || 0) >= 3) continue; pick = t; pk = k; break; }
    if (!pick) { refreshLibUi(); return schedule(60000); }
    libBusy = true; libRunning = true; inflight.add(pk); refreshLibUi();
    const t0 = performance.now(); let wait = MIN_GAP;
    try {
      const f = await analyseVaultPart(pick);
      if (f) saveFeatures(pick, Object.assign({}, f, { source: 'vault-part' }));
      else { libFailed.add(pk); saveFailed(); }
    } catch (e) {
      if (!/Unlock/.test(e?.message || '')) softFails.set(pk, (softFails.get(pk) || 0) + 1); wait = 30000;   // locked or network: back off, retry later
    } finally { inflight.delete(pk); libBusy = false; libRunning = false; refreshLibUi(); }
    schedule(Math.max(wait, MIN_GAP - (performance.now() - t0)));
  }
  function setLibrary(v) {
    libOn = !!v; lsSet(LIB_KEY, libOn);
    const cb = $id('sonicLib'); if (cb) cb.checked = libOn;
    if (libOn) { softFails.clear(); schedule(500); } else { clearTimeout(libTimer); libTimer = null; libRunning = false; }
    refreshLibUi();
  }
  function refreshLibUi() {
    const p = progress();
    const note = $id('sonicLibNote');
    if (note) {
      const rem = Math.max(0, p.total - p.analysed - p.failed);
      note.textContent = `~4 MB per track \u00b7 ${p.analysed} of ${p.total} analysed \u00b7 est. ${(rem * PART_MB / 1024).toFixed(1)} GB remaining` + (p.failed ? ` \u00b7 ${p.failed} could not be analysed` : '');
    }
    const pill = $id('sonicLibPill');
    if (pill) {
      const show = libOn && p.total > 0 && p.analysed + p.failed < p.total;
      pill.hidden = !show;
      if (show) pill.textContent = `Analysing library ${p.analysed}/${p.total}`;
    }
  }

  // ---------- live tap ----------
  let liveWanted = lsGet(LIVE_KEY, null);
  if (liveWanted === null) liveWanted = !isIOS;
  let ctx = null, analyser = null, srcNode = null, tapped = false;
  // <audio> has no crossorigin, so a tapped element plays silence for other-origin media (server libraries).
  function foreignMedia() {
    try {
      return tracks.some(t => { try { const u = new URL(t.src, location.href); return /^https?:$/.test(u.protocol) && u.origin !== location.origin; } catch { return false; } });
    } catch { return false; }
  }
  function ensureTap(force) {
    if (tapped || !(liveWanted || force) || isIOS) return; // on iPhone, Web Audio routing silences music when the phone locks
    const a = audioEl(); if (!a || foreignMedia()) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      ctx = new AC();
      srcNode = ctx.createMediaElementSource(a);
      analyser = ctx.createAnalyser(); analyser.fftSize = 2048; analyser.smoothingTimeConstant = 0.75;
      srcNode.connect(analyser); analyser.connect(ctx.destination);
      // iOS interrupts the context when the screen locks; resume it so routed audio keeps sounding.
      ctx.onstatechange = () => { if (ctx.state !== 'running' && ctx.state !== 'closed' && !a.paused) ctx.resume().catch(() => {}); };
      fData = new Uint8Array(analyser.frequencyBinCount); wData = new Uint8Array(analyser.fftSize);
      tapped = true;
    } catch (e) { console.warn('sonic: live tap unavailable', e); tapped = false; }
  }
  const live = () => !!(liveWanted && tapped);
  function setLive(v) {
    v = !!v; const was = liveWanted; liveWanted = v; lsSet(LIVE_KEY, v);
    if (v) ensureTap();
    else if (was && tapped) { setAdaptiveTone(null); toastMsg('Live analysis off. Fully takes effect after reload.'); }
    emit('live', live());
    const cb = $id('sonicLive'); if (cb) cb.checked = v && !isIOS;
    return v;
  }

  // ---------- frame ----------
  let fData = new Uint8Array(1024), wData = new Uint8Array(2048);
  const out = {
    bass: 0, mid: 0, treble: 0, energy: 0, beatPulse: 0, beat: false, bpm: null,
    spectrum: new Uint8Array(1024), waveform: new Uint8Array(2048).fill(128), time: 0
  };
  const magLut = new Float32Array(256); for (let i = 0; i < 256; i++) magLut[i] = Math.pow(10, (i / 255 * 70 - 100) / 20) * 1000;
  let lastT = -1e9, lastNow = 0, lastBeatT = -1e9, lastBeatIdx = -1;
  const fluxHist = []; let prevBands = null;
  const onsets = []; let liveBpm = null;
  const smooth = (cur0, target, dt, up, down) => cur0 + (target - cur0) * (1 - Math.exp(-dt / (target > cur0 ? up : down)));
  let acc = null; // live accumulator for current track

  function resetAcc(t) {
    acc = t ? { key: sonicKey(t), t, chroma: new Float64Array(12), rms: 0, cen: 0, cenDen: 0, n: 0, audible: 0, iois: [], lastOn: null } : null;
  }
  function median(a) { const s = a.slice().sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; }
  function finalizeAcc(minAudible) {
    const a = acc; if (!a || a.audible < minAudible || a.n < 20) return;
    if (store[a.key] && !store[a.key].estimated) return;
    const iois = a.iois.filter(x => x > 0.2 && x < 1.5);
    const bpm = iois.length >= 8 ? fold(60 / median(iois)) : (features(a.t).bpm);
    let reg = 0.4;
    if (iois.length >= 8) { const m = median(iois); const dev = iois.reduce((s, x) => s + Math.abs(x - m), 0) / iois.length; reg = clamp(1 - dev / m * 1.5); }
    saveFeatures(a.t, buildFeatures({ chroma: Array.from(a.chroma), rms: a.rms / a.n, centroid: a.cenDen ? a.cen / a.cenDen : 1500, bpm, regularity: reg }));
    acc = { ...a, key: '' };
  }

  function frame() {
    const now = performance.now();
    if (now - lastNow < 7) return out;
    const dt = Math.min(0.1, Math.max(0.001, (now - lastNow) / 1000)); lastNow = now;
    const a = audioEl(), t = cur(), playing = !!(a && !a.paused && !a.ended && t);
    out.time = a ? a.currentTime : 0;
    const f = t ? features(t) : null;
    out.beat = false;
    if (live() && playing) liveFrame(dt, now, t);
    else synthFrame(dt, a, f, playing, now);
    out.beatPulse = out.beat ? 1 : Math.max(0, out.beatPulse - dt / 0.25);
    if (out.beat) emit('beat', out);
    return out;
  }

  function liveFrame(dt, now, t) {
    analyser.getByteFrequencyData(fData); analyser.getByteTimeDomainData(wData);
    out.spectrum.set(fData); out.waveform.set(wData);
    const bw = ctx.sampleRate / 2048, ix = hz => Math.max(1, Math.round(hz / bw));
    const b0 = ix(20), b1 = ix(250), b2 = ix(2000), b3 = Math.min(1023, ix(12000));
    const avg = (s, e) => { let sum = 0; for (let i = s; i < e; i++) sum += fData[i]; return e > s ? sum / (e - s) / 255 : 0; };
    const bass = avg(b0, b1), mid = avg(b1, b2), treble = avg(b2, b3);
    const g = v => clamp(Math.pow(v, 1.6) * 1.5);
    out.bass = smooth(out.bass, g(bass), dt, 0.04, 0.18); out.mid = smooth(out.mid, g(mid), dt, 0.05, 0.2); out.treble = smooth(out.treble, g(treble), dt, 0.05, 0.2);
    out.energy = smooth(out.energy, clamp(out.bass * 0.5 + out.mid * 0.35 + out.treble * 0.15), dt, 0.08, 0.3);
    // spectral flux onset detection on low+mid bands
    let flux = 0;
    if (!prevBands) prevBands = new Float32Array(b2 + 1);
    for (let i = b0; i < b2; i++) { const v = magLut[fData[i]]; const d = v - prevBands[i]; if (d > 0) flux += d; prevBands[i] = v; }
    fluxHist.push(flux); if (fluxHist.length > 43) fluxHist.shift();
    let mean = 0; for (const v of fluxHist) mean += v; mean /= fluxHist.length;
    let varr = 0; for (const v of fluxHist) varr += (v - mean) * (v - mean); const sd = Math.sqrt(varr / fluxHist.length);
    if (fluxHist.length > 10 && flux > mean + 1.4 * sd + 1e-4 && flux > 0.003 && now - lastBeatT > 300 && out.energy > 0.03) {
      out.beat = true;
      if (lastBeatT > 0 && now - lastBeatT < 2000) { onsets.push((now - lastBeatT) / 1000); if (onsets.length > 24) onsets.shift(); }
      lastBeatT = now;
      if (acc && acc.lastOn != null) acc.iois.push((now - acc.lastOn) / 1000);
      if (acc) acc.lastOn = now;
      if (onsets.length >= 6) liveBpm = fold(60 / median(onsets));
    }
    const fe = features(t);
    out.bpm = liveBpm && onsets.length >= 6 ? Math.round(liveBpm) : (fe ? fe.bpm : null);
    // accumulation for the current track
    const k = sonicKey(t);
    if (!acc || acc.key !== k) { if (acc) finalizeAcc(15); if (!(store[k] && !store[k].estimated)) resetAcc(t); else acc = null; onsets.length = 0; liveBpm = null; }
    if (acc && acc.key === k) {
      let sq = 0; for (let i = 0; i < wData.length; i += 4) { const v = (wData[i] - 128) / 128; sq += v * v; }
      const rms = Math.sqrt(sq / (wData.length / 4));
      if (rms > 0.01) {
        acc.audible += dt; acc.n++; acc.rms += rms;
        let cn = 0, cd = 0;
        for (let i = 1; i < 1024; i++) { const m = magLut[fData[i]]; cn += i * bw * m; cd += m; if (i >= 6 && i <= 190 && (acc.n & 1)) { const f = i * bw; const pc = ((Math.round(12 * Math.log2(f / 440) + 69) % 12) + 12) % 12; acc.chroma[pc] += m; } }
        acc.cen += cn; acc.cenDen += cd;
        if (acc.audible >= 30) finalizeAcc(30);
      }
    }
  }

  function synthFrame(dt, a, f, playing, now) {
    prevBands = null; fluxHist.length = 0;
    if (acc && !playing && a && a.ended) finalizeAcc(8);
    let tb = 0, tm = 0, tt = 0, te = 0, pulse = 0;
    if (playing && f) {
      const bpm = f.bpm || 110, ph = a.currentTime * bpm / 60, idx = Math.floor(ph), fr = ph - idx;
      pulse = Math.exp(-fr * 5);
      if (idx !== lastBeatIdx) { if (lastBeatIdx !== -1 && idx > lastBeatIdx && idx - lastBeatIdx < 3) out.beat = true; lastBeatIdx = idx; }
      const e = f.energy;
      te = e * (0.55 + 0.45 * pulse); tb = e * (0.3 + 0.7 * pulse); tm = e * (0.5 + 0.2 * Math.sin(a.currentTime * 1.7) + 0.2 * pulse); tt = f.brightness * e * (0.5 + 0.3 * Math.sin(a.currentTime * 3.1) + 0.2 * pulse);
      out.bpm = f.bpm;
    } else { lastBeatIdx = -1; out.bpm = f ? f.bpm : null; }
    out.bass = smooth(out.bass, tb, dt, 0.03, playing ? 0.15 : 0.2);
    out.mid = smooth(out.mid, clamp(tm), dt, 0.05, playing ? 0.2 : 0.2);
    out.treble = smooth(out.treble, clamp(tt), dt, 0.05, playing ? 0.2 : 0.2);
    out.energy = smooth(out.energy, te, dt, 0.08, playing ? 0.3 : 0.2);
    for (const k of ['bass', 'mid', 'treble', 'energy']) if (out[k] < 0.004) out[k] = 0;
    if (out.energy > 0.004) {
      const sp = out.spectrum, wv = out.waveform, tt2 = (a ? a.currentTime : 0);
      for (let i = 0; i < 1024; i++) {
        const v = out.bass * Math.exp(-i / 14) + out.mid * Math.exp(-Math.pow((i - 55) / 60, 2)) * 0.8 + out.treble * Math.exp(-Math.pow((i - 300) / 220, 2)) * 0.6;
        sp[i] = clamp(v * (0.85 + 0.15 * Math.sin(i * 0.9 + tt2 * 9))) * 255;
      }
      const amp = out.energy * 0.5;
      for (let i = 0; i < 2048; i++) wv[i] = 128 + amp * 100 * (Math.sin(i * 0.05 + tt2 * 20) * (0.6 + 0.4 * out.bass) + 0.4 * Math.sin(i * 0.31 + tt2 * 7));
    } else { out.spectrum.fill(0); out.waveform.fill(128); }
  }

  // ---------- Sonic DNA readout ----------
  let dna = null, dnaCanvas = null, dnaCtx = null, shownKey = null;
  function injectStyle() {
    const s = document.createElement('style');
    s.textContent = `
#sonicDna{margin:2px auto 10px;display:flex;flex-direction:column;align-items:center;gap:7px;max-width:100%}
#sonicDna[hidden]{display:none}
#sonicDna .sd-row{display:flex;flex-wrap:wrap;gap:6px;justify-content:center;align-items:center}
#sonicDna .sd-chip{font:600 11px/1 'Space Grotesk','DM Sans',sans-serif;letter-spacing:.04em;padding:5px 8px;border-radius:999px;background:#ffffff12;border:1px solid #ffffff14;color:var(--text,#eee);white-space:nowrap}
#sonicDna .sd-chip b{color:var(--accent,#c3ef87);font-weight:700}
#sonicDna .sd-bar{display:inline-block;vertical-align:middle;width:34px;height:5px;border-radius:3px;background:#ffffff1c;overflow:hidden;margin-left:5px}
#sonicDna .sd-bar i{display:block;height:100%;background:var(--accent,#c3ef87);border-radius:3px}
#sonicDna .sd-est{opacity:.6;font-weight:500}
#sonicDna canvas{width:min(100%,220px);height:22px;display:block;opacity:.9}`;
    document.head.appendChild(s);
  }
  function buildDna() {
    const anchor = $id('nowArtist'); if (!anchor || $id('sonicDna')) return;
    dna = document.createElement('div'); dna.id = 'sonicDna'; dna.hidden = true; dna.setAttribute('aria-label', 'Sonic DNA');
    dna.innerHTML = '<div class="sd-row"><span class="sd-chip" id="sdBpm"></span><span class="sd-chip" id="sdKey"></span><span class="sd-chip" id="sdEnergy"></span></div><canvas width="256" height="26" aria-hidden="true"></canvas>';
    anchor.insertAdjacentElement('afterend', dna);
    const pill = document.createElement('div'); pill.id = 'sonicLibPill'; pill.hidden = true;
    pill.style.cssText = "margin:0 auto 8px;width:max-content;max-width:100%;font:600 10px/1 'Space Grotesk','DM Sans',sans-serif;letter-spacing:.04em;padding:4px 8px;border-radius:999px;background:#ffffff0d;border:1px solid #ffffff12;color:var(--muted,#aaa)";
    dna.insertAdjacentElement('afterend', pill);
    dnaCanvas = dna.querySelector('canvas'); dnaCtx = dnaCanvas.getContext('2d');
  }
  function updateDna() {
    const t = cur();
    if (!dna) return;
    if (!t) { dna.hidden = true; shownKey = null; return; }
    const f = features(t), k = sonicKey(t) + (f.estimated ? '~' : '=') + (f.analyzedAt || 0);
    dna.hidden = false;
    const busy = f.estimated && (inflight.has(sonicKey(t)) || (offlineEligible(t) && !failed.has(sonicKey(t))) || (live() && acc && acc.key === sonicKey(t)));
    // Runs up to 30 times a second: write only what changed, because any write makes the browser restyle.
    const want = f.estimated ? 'estimate ' + busy : k;
    if (want === shownKey) return; shownKey = want;
    if (f.estimated) {
      const lbl = busy ? 'analysing…' : '—';
      dna.querySelector('#sdBpm').innerHTML = `<b>—</b> BPM`;
      dna.querySelector('#sdKey').innerHTML = `<b>—</b> Key`;
      dna.querySelector('#sdEnergy').innerHTML = `Energy <span class="sd-est">${lbl}</span>`;
      return;
    }
    dna.querySelector('#sdBpm').innerHTML = `<b>${Math.round(f.bpm)}</b> BPM`;
    dna.querySelector('#sdKey').innerHTML = f.keyConfident === false ? `<b>—</b> Key <span class="sd-est" title="Key analysis was not confident enough to show">uncertain</span>` : `<b>${f.camelot}</b> ${f.key} ${f.mode === 'minor' ? 'min' : 'maj'}`;
    dna.querySelector('#sdEnergy').innerHTML = `Energy<span class="sd-bar"><i style="width:${Math.round(f.energy * 100)}%"></i></span>`;
  }
  function drawDna() {
    if (!dna || dna.hidden || !dnaCtx || !dnaCanvas.offsetParent) return;
    const t = cur(), h = t ? hue(t) : 90, W = dnaCanvas.width, H = dnaCanvas.height, bars = 32, bw = W / bars;
    dnaCtx.clearRect(0, 0, W, H);
    const sp = out.spectrum;
    for (let i = 0; i < bars; i++) {
      const lo = Math.floor(Math.pow(i / bars, 2) * 280) + 1, hi = Math.floor(Math.pow((i + 1) / bars, 2) * 280) + 2;
      let s = 0; for (let j = lo; j < hi; j++) s += sp[j]; const v = clamp(s / (hi - lo) / 255 * 1.4);
      const bh = Math.max(2, v * H);
      dnaCtx.fillStyle = `hsl(${h} 80% ${60 + v * 15}% / ${0.45 + v * 0.5})`;
      dnaCtx.fillRect(i * bw + 1, H - bh, bw - 2, bh);
    }
  }
  let loopOn = false, lastDraw = 0;
  function loop(ts) {
    loopOn = false;
    if (document.hidden) return;
    const a = audioEl();
    frame();
    if (ts - lastDraw > 33) { lastDraw = ts; updateDna(); drawDna(); }
    if ((a && !a.paused) || out.energy > 0.004) { loopOn = true; requestAnimationFrame(loop); }
  }
  const wake = () => { if (!loopOn && !document.hidden) { loopOn = true; requestAnimationFrame(loop); } };

  // ---------- settings toggle ----------
  function injectSettings() {
    const anchor = $id('autoNext')?.closest('label'); if (!anchor || $id('sonicLiveRow')) return;
    const row = document.createElement('div'); row.id = 'sonicLiveRow'; row.style.cssText = 'margin:10px 0';
    row.innerHTML = '<label><input type="checkbox" id="sonicLive"> Live audio analysis</label><div class="sub" style="font-size:12px;opacity:.7;margin-top:3px;line-height:1.35">Powers beat-reactive visuals and learns key and tempo for streamed tracks.' + (isIOS ? ' Not available on iPhone, where it would stop playback when the screen locks.' : '') + '</div>';
    anchor.insertAdjacentElement('afterend', row);
    const cb = row.querySelector('input'); cb.checked = liveWanted && !isIOS; cb.disabled = isIOS;
    cb.onchange = () => { setLive(cb.checked); if (cb.checked && tapped) toastMsg('Live audio analysis on'); };
    const lrow = document.createElement('div'); lrow.id = 'sonicLibRow'; lrow.style.cssText = 'margin:10px 0';
    lrow.innerHTML = '<label><input type="checkbox" id="sonicLib"> Analyse whole library in background</label><div class="sub" id="sonicLibNote" style="font-size:12px;opacity:.7;margin-top:3px;line-height:1.35"></div>';
    row.insertAdjacentElement('afterend', lrow);
    const lc = lrow.querySelector('input'); lc.checked = libOn; lc.onchange = () => setLibrary(lc.checked);
    refreshLibUi();
  }

  // ---------- wiring ----------
  function init() {
    injectStyle(); buildDna(); injectSettings();
    const a = audioEl();
    if (a) {
      a.addEventListener('play', () => { ensureTap(); if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {}); wake(); });
      a.addEventListener('playing', () => { ensureTap(); if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {}); wake(); });
      a.addEventListener('loadstart', () => { updateDna(); wake(); const t = cur(); if (t && offlineEligible(t)) setTimeout(() => analyze(t), 1500); });
      a.addEventListener('pause', wake);
      a.addEventListener('ended', () => { finalizeAcc(8); wake(); });
    }
    on('features', () => { shownKey = null; updateDna(); refreshLibUi(); });
    if (libOn) schedule(6000);
    setInterval(refreshLibUi, 5000);
    document.addEventListener('visibilitychange', wake);
    document.addEventListener('click', () => { if (liveWanted && !tapped && a && !a.paused) ensureTap(); }, { passive: true });
    setTimeout(() => { scanQueue(); setInterval(() => { if (!document.hidden) scanQueue(); }, 60000); }, 4000);
    setInterval(() => { if (!document.hidden) updateDna(); }, 1000);
    updateDna();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();

  // Shared audio graph for effect modules (fx.js). Returns null until the live tap exists.
  // Chain: media source -> analyser -> [vocal remover, karaoke.js] -> [effect insert] -> destination. Only one insert at a time.
  // graph(true) builds it even when live analysis is off in Settings.
  let insertNodes = null, vocalNode = null, toneNodes = null;
  // Adaptive tone is a separate, attenuation-only final stage. It never replaces
  // a user effect or enables a live tap, and the analyzer sees the raw signal.
  // Do not route iOS through AudioContext merely to adjust tone.
  function setAdaptiveTone(profile, immediate = false) {
    if (!tapped || (profile && !liveWanted)) return false;
    if (!toneNodes && !profile) return !!(tapped && liveWanted);
    if (!toneNodes) {
      try {
        const low = ctx.createBiquadFilter(), high = ctx.createBiquadFilter();
        low.type = 'lowshelf'; low.frequency.value = 220;
        high.type = 'highshelf'; high.frequency.value = 4500;
        low.gain.value = high.gain.value = 0;
        low.connect(high); high.connect(ctx.destination);
        toneNodes = { low, high }; rewire();
      } catch { return false; }
    }
    const change = (param, value) => {
      const n = Number.isFinite(value) ? clamp(value, -3, 0) : 0;
      try { param.cancelScheduledValues(ctx.currentTime); if (immediate) param.setValueAtTime(n, ctx.currentTime); else param.setTargetAtTime(n, ctx.currentTime, .08); }
      catch { param.value = n; }
    };
    change(toneNodes.low.gain, profile?.low); change(toneNodes.high.gain, profile?.high);
    return true;
  }
  function graph(force) { ensureTap(force); return tapped ? { ctx, source: srcNode, analyser } : null; }
  function setInsert(input, output) {
    if (!tapped) return false;
    if (insertNodes) { try { insertNodes.output.disconnect(); } catch {} }
    insertNodes = input && output ? { input, output } : null;
    return rewire();
  }
  function setVocal(node) {
    if (!tapped) return false;
    if (vocalNode) { try { vocalNode.disconnect(); } catch {} }
    vocalNode = node || null;
    return rewire();
  }
  function rewire() {
    let end = analyser; try { analyser.disconnect(); } catch {}
    if (vocalNode) { try { vocalNode.disconnect(); } catch {} end.connect(vocalNode); end = vocalNode; }
    if (insertNodes) { end.connect(insertNodes.input); end = insertNodes.output; }
    // Existing effect outputs may already be connected to the old destination.
    // Remove that edge before adding the tone path; parallel paths would double gain.
    try { end.disconnect(ctx.destination); } catch {}
    if (toneNodes) { try { end.disconnect(toneNodes.low); } catch {} }
    end.connect(toneNodes ? toneNodes.low : ctx.destination);
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return true;
  }
  window.AfterhoursSonic = { exportFeatures, importFeatures, setLibrary, isReal, live, setLive, frame, features, analyzed, all, hue, compat, on, sonicKey, analyze, progress, graph, setInsert, setVocal, setAdaptiveTone, inserted: () => !!(insertNodes || vocalNode) };
})();
