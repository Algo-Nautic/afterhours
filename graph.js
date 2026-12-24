'use strict';
// Afterhours personal music graph: recordings, artists and writers/composers joined by edges that each carry
// provenance. Evidence (credits, listening) is kept visibly separate from derived links and from the one
// "measured similarity" kind, which comes only from analysed Sonic features. Nothing here is guessed.
(() => {
 const CACHE_KEY = 'afterhours:graph-v1', TTL = 30 * 864e5, GAP = 1300;
 const sonicKey = t => t?.vault?.requestNumber ? 'req-' + t.vault.requestNumber : t?.requestedNumber ? 'req-' + t.requestedNumber : t?.id;
 const N = s => String(s ?? '').normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
 const E = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
 const NOT_PERSON = /^(traditional|unknown|anonymous|publicdomain|unknownwriter|various|variousartists|nodata)$/;
 const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
 const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

 /* edge vocabulary: kind says how much to trust it */
 const TYPES = {
  'performed-by': { label: 'Performed by', color: '#8fa3c7', kind: 'evidence', note: 'Library metadata' },
  'written-by': { label: 'Written by', color: '#c3ef87', kind: 'evidence', note: 'MusicBrainz credit' },
  'composed-by': { label: 'Composed by', color: '#f2c55c', kind: 'evidence', note: 'MusicBrainz credit' },
  'member-of': { label: 'Member of', color: '#d68cff', kind: 'evidence', note: 'MusicBrainz artist relation' },
  'collaboration': { label: 'Collaboration', color: '#ff7ad9', kind: 'evidence', note: 'MusicBrainz artist relation' },
  'listened-together': { label: 'Listened together', color: '#ff9a5c', kind: 'evidence', note: 'Your play journal' },
  'shares-writer': { label: 'Shares a writer', color: '#6fe0b0', kind: 'derived', note: 'Derived from two credits' },
  'similar-sound': { label: 'Measured similarity', color: '#7af0ff', kind: 'measured', note: 'Sonic analysis, not credits' }
 };
 const KIND_LABEL = { evidence: 'Evidence', derived: 'Derived from evidence', measured: 'Measured (not a credit)' };

 /* ---------- storage: public metadata only ---------- */
 let cache = null;
 function loadCache() {
  if (cache) return cache;
  try { const c = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null'); if (c?.v === 1) { cache = { v: 1, credits: c.credits || {}, related: c.related || {} }; return cache; } } catch { }
  return cache = { v: 1, credits: {}, related: {} };
 }
 function saveCache() { try { localStorage.setItem(CACHE_KEY, JSON.stringify(cache)); } catch { } }
 const fresh = r => r && Date.now() - (r.at || 0) < TTL;

 /* ---------- inputs ---------- */
 function library() {
  try {
   const rq = typeof requestedRows !== 'undefined' ? requestedRows.filter(playable) : [];
   return rq.length ? rq : (typeof tracks !== 'undefined' ? tracks.filter(playable) : []);
  } catch { return []; }
 }
 function journal() { const a = window.AfterhoursDiscoveryAdapter; try { return a?.aggregate?.() || a?.journal?.() || {}; } catch { return {}; } }
 const sonic = () => window.AfterhoursSonic;
 function measured(t) { const S = sonic(); try { if (!S?.isReal?.(t)) return null; const f = S.features(t); return f && !f.estimated && Number.isFinite(f.bpm) && Number.isFinite(f.energy) ? f : null; } catch { return null; } }

 /* ---------- build ---------- */
 let G = null, sig = '';
 function signature(lib) {
  const j = journal(); let a = 0; try { a = sonic()?.analyzed?.() || 0; } catch { }
  const c = loadCache();
  return [lib.length, lib.reduce((n, t) => n + (t.vault?.features?.writers?.length || 0), 0), (j.events || []).length, a, Object.keys(c.credits).length, Object.keys(c.related).length].join('|');
 }
 function writersOf(t) {
  const f = t.vault?.features, own = f?.writers || [];
  if (own.length) return { list: own, source: 'MusicBrainz credits in your library' };
  const c = f?.recordingId && loadCache().credits[f.recordingId];
  if (c?.writers?.length) return { list: c.writers, source: 'MusicBrainz credits (fetched on demand)' };
  return { list: [], source: '' };
 }
 function build() {
  const lib = library(), s = signature(lib);
  if (G && s === sig) return G;
  sig = s;
  const g = { nodes: new Map(), edges: [], adj: new Map(), byName: { artist: new Map(), writer: new Map() }, tracks: new Map(), lib };
  const node = (id, kind, label, extra) => { let n = g.nodes.get(id); if (!n) { n = { id, kind, label, ...extra }; g.nodes.set(id, n); g.adj.set(id, []); } return n; };
  const edge = (a, b, type, source, evidence, extra) => {
   const x = { id: g.edges.length, a, b, type, kind: TYPES[type].kind, source, evidence, ...extra };
   g.edges.push(x); g.adj.get(a).push(x); g.adj.get(b).push(x); return x;
  };
  const artistNode = name => { const k = N(name); if (!k) return null; const n = node('a:' + k, 'artist', name); g.byName.artist.set(k, n.id); return n; };
  const writerNode = w => { const k = N(w.name); if (!k || NOT_PERSON.test(k)) return null; const n = node('w:' + (w.id || 'n' + k), 'writer', w.name, { mbid: w.id || null }); g.byName.writer.set(k, n.id); return n; };

  const writersByNode = new Map();
  for (const t of lib) {
   const key = sonicKey(t); if (!key) continue;
   const tn = node('t:' + key, 'track', t.title, { key, track: t }); g.tracks.set(key, tn);
   const an = artistNode(t.artist || '');
   if (an) edge(tn.id, an.id, 'performed-by', 'Library metadata', `Library metadata lists ${t.artist} as the artist`);
  }
  for (const t of lib) {
   const key = sonicKey(t), tn = g.tracks.get(key); if (!tn) continue;
   const { list, source } = writersOf(t), seen = new Set();
   for (const w of list) {
    const wn = writerNode(w); if (!wn || seen.has(wn.id)) continue; seen.add(wn.id);
    const role = String(w.role || 'writer').toLowerCase(), type = /compos/.test(role) ? 'composed-by' : 'written-by';
    edge(tn.id, wn.id, type, source, `MusicBrainz work credit: ${role}`, { role });
    (writersByNode.get(wn.id) || writersByNode.set(wn.id, []).get(wn.id)).push({ tn, role });
   }
  }
  // shares-writer: derived from two specific credits, evidence names the writer
  for (const [wid, list] of writersByNode) {
   if (list.length < 2) continue; const wn = g.nodes.get(wid);
   for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    if (list[i].tn.track.artist && N(list[i].tn.track.artist) === N(list[j].tn.track.artist) && false) continue;
    edge(list[i].tn.id, list[j].tn.id, 'shares-writer', 'Derived from two MusicBrainz credits', `Both credit ${wn.label}: ${list[i].role} on "${list[i].tn.label}", ${list[j].role} on "${list[j].tn.label}"`, { writer: wn.id });
   }
  }
  // artist-artist: cached MusicBrainz relations only
  for (const [k, r] of Object.entries(loadCache().related)) {
   const from = g.byName.artist.get(k); if (!from || !r?.related) continue;
   for (const x of r.related) {
    if (!x?.name || N(x.name) === k) continue;
    const ok = N(x.name); let to = g.byName.artist.get(ok);
    if (!to) { to = 'a:' + ok; node(to, 'artist', x.name, { ext: true }); g.byName.artist.set(ok, to); }
    const type = x.type === 'member of band' ? 'member-of' : 'collaboration';
    if (g.adj.get(from).some(e => (e.a === to || e.b === to) && e.type === type)) continue;
    edge(from, to, type, 'MusicBrainz artist relation (fetched on demand)', `MusicBrainz: ${r.name || k} ${x.relation || x.type || 'related to'} ${x.name}`, { relation: x.relation || x.type || '' });
   }
  }
  // listened-together: consecutive real plays in the journal
  const ev = (journal().events || []).filter(e => e && e.trackKey && Number.isFinite(e.startedAt) && (Number(e.listenedSeconds) || 0) >= 20).sort((a, b) => a.startedAt - b.startedAt);
  const pairs = new Map();
  for (let i = 0; i + 1 < ev.length; i++) {
   const a = ev[i], b = ev[i + 1]; if (a.trackKey === b.trackKey) continue;
   const end = a.endedAt || a.updatedAt || a.startedAt; if (b.startedAt - end > 300000) continue;
   const k = [a.trackKey, b.trackKey].sort().join('>'); const p = pairs.get(k) || { a: a.trackKey, b: b.trackKey, n: 0, last: 0 }; p.n++; p.last = Math.max(p.last, b.startedAt); pairs.set(k, p);
  }
  for (const p of pairs.values()) {
   const A = g.tracks.get(p.a), B = g.tracks.get(p.b); if (!A || !B) continue;
   edge(A.id, B.id, 'listened-together', 'Your play journal', `You played these back-to-back ${plural(p.n, 'time')}`, { count: p.n, last: p.last });
  }
  // similar-sound: only tracks with real analysed features, top 2 per track
  const real = []; for (const tn of g.tracks.values()) { const f = measured(tn.track); if (f) real.push({ tn, f }); }
  const cand = new Map();
  for (let i = 0; i < real.length; i++) for (let j = i + 1; j < real.length; j++) {
   const a = real[i].f, b = real[j].f, db = Math.abs(a.bpm - b.bpm) / Math.max(a.bpm, b.bpm), de = Math.abs(a.energy - b.energy), dr = Math.abs((a.brightness ?? .5) - (b.brightness ?? .5)), dv = Math.abs((a.valence ?? .5) - (b.valence ?? .5));
   if (db > .05 || de > .1 || dr > .15 || dv > .2) continue;
   const d = db * 4 + de + dr * .7 + dv * .5; (cand.get(i) || cand.set(i, []).get(i)).push([d, j]); (cand.get(j) || cand.set(j, []).get(j)).push([d, i]);
  }
  const used = new Set();
  for (const [i, arr] of cand) for (const [, j] of arr.sort((x, y) => x[0] - y[0]).slice(0, 2)) {
   const k = i < j ? i + '-' + j : j + '-' + i; if (used.has(k)) continue; used.add(k);
   const a = real[i].f, b = real[j].f, keyBoth = a.keyConfident !== false && b.keyConfident !== false && a.camelot && a.camelot === b.camelot;
   edge(real[i].tn.id, real[j].tn.id, 'similar-sound', 'Sonic analysis of both recordings', `Measured similarity: ${Math.round(a.bpm)} vs ${Math.round(b.bpm)} BPM, energy ${a.energy.toFixed(2)} vs ${b.energy.toFixed(2)}, brightness ${(a.brightness ?? 0).toFixed(2)} vs ${(b.brightness ?? 0).toFixed(2)}${keyBoth ? ', both in ' + a.camelot : ''}. Not a credit.`);
  }
  g.stats = computeStats(g);
  return G = g;
 }
 function computeStats(g) {
  const nodes = { track: 0, artist: 0, writer: 0, externalArtist: 0 }, edges = {};
  for (const n of g.nodes.values()) { if (n.ext) nodes.externalArtist++; else nodes[n.kind]++; }
  for (const e of g.edges) edges[e.type] = (edges[e.type] || 0) + 1;
  const c = loadCache(), lib = g.lib, withW = lib.filter(t => writersOf(t).list.length).length;
  return { nodes, edges, totalNodes: g.nodes.size, totalEdges: g.edges.length, tracksWithCredits: withW, tracks: lib.length, cachedCredits: Object.keys(c.credits).length, cachedArtists: Object.keys(c.related).length, byKind: Object.entries(edges).reduce((o, [t, n]) => (o[TYPES[t].kind] = (o[TYPES[t].kind] || 0) + n, o), {}) };
 }

 /* ---------- queries ---------- */
 function resolve(x) {
  const g = build();
  if (!x) return null;
  if (typeof x === 'string') { if (g.nodes.has(x)) return g.nodes.get(x); const k = N(x); const a = g.byName.artist.get(k) || g.byName.writer.get(k); return a ? g.nodes.get(a) : null; }
  if (x.writer) { const id = g.byName.writer.get(N(x.writer)); return id && g.nodes.get(id) || null; }
  if (x.artist) { const id = g.byName.artist.get(N(x.artist)); return id && g.nodes.get(id) || null; }
  if (x.id && g.nodes.has(x.id)) return g.nodes.get(x.id);
  const k = sonicKey(x); return k ? g.tracks.get(k) || null : null;
 }
 const pub = n => n && { id: n.id, kind: n.kind, label: n.label, track: n.track || undefined, external: !!n.ext };
 const ORDER = ['written-by', 'composed-by', 'performed-by', 'member-of', 'collaboration', 'listened-together', 'shares-writer', 'similar-sound'];
 function edgesFor(x) {
  const g = build(), n = resolve(x); if (!n) return [];
  return g.adj.get(n.id).slice().sort((a, b) => ORDER.indexOf(a.type) - ORDER.indexOf(b.type) || (b.count || 0) - (a.count || 0));
 }
 function neighbors(x, opts = {}) {
  const g = build(), n = resolve(x); if (!n) return [];
  return edgesFor(n).filter(e => !opts.types || opts.types.includes(e.type)).map(e => ({ node: pub(g.nodes.get(e.a === n.id ? e.b : e.a)), edge: e }));
 }
 function path(a, b, opts = {}) {
  const g = build(), s = resolve(a), t = resolve(b); if (!s || !t) return { found: false, hops: [] };
  const allowed = opts.types || Object.keys(TYPES).filter(k => k !== 'similar-sound' || opts.measured);
  const prev = new Map([[s.id, null]]); let q = [s.id];
  for (let d = 0; d < (opts.maxHops || 6) && q.length && !prev.has(t.id); d++) {
   const nq = [];
   for (const id of q) for (const e of g.adj.get(id)) { if (!allowed.includes(e.type)) continue; const o = e.a === id ? e.b : e.a; if (prev.has(o)) continue; prev.set(o, { id, e }); nq.push(o); }
   q = nq;
  }
  if (!prev.has(t.id)) return { found: false, hops: [] };
  const hops = []; for (let c = t.id; prev.get(c);) { const p = prev.get(c); hops.unshift({ from: pub(g.nodes.get(p.id)), to: pub(g.nodes.get(c)), edge: p.e }); c = p.id; }
  return { found: true, hops };
 }
 const stats = () => build().stats;
 function legend() {
  const g = build(), c = g.stats.edges;
  return Object.entries(TYPES).map(([type, v]) => ({ type, ...v, count: c[type] || 0 }));
 }
 function songsByWriter(name, except) {
  const g = build(), id = g.byName.writer.get(N(name)); if (!id) return [];
  const exceptKey = except && sonicKey(except);
  return g.adj.get(id).filter(e => e.type === 'written-by' || e.type === 'composed-by').map(e => ({ track: g.nodes.get(e.a === id ? e.b : e.a).track, edge: e })).filter(x => x.track && sonicKey(x.track) !== exceptKey);
 }

 /* ---------- on-demand public lookups (throttled, cached) ---------- */
 let chain = Promise.resolve(), lastCall = 0;
 const stat = () => window.AfterhoursStats;
 function throttled(route, params) {
  const run = async () => { const w = lastCall + GAP - Date.now(); if (w > 0) await new Promise(r => setTimeout(r, w)); try { return await stat().metadata(route, params); } finally { lastCall = Date.now(); } };
  const p = chain.then(run, run); chain = p.catch(() => { }); return p;
 }
 async function enrichCredits(t) {
  const id = t?.vault?.features?.recordingId; if (!id) return { status: 'no-id' };
  if (t.vault.features.writers?.length) return { status: 'have' };
  const c = loadCache(); if (fresh(c.credits[id])) return { status: 'cached' };
  if (!stat()?.metadata) return { status: 'locked' };
  try {
   const d = await throttled('credits', { recording: id });
   c.credits[id] = { at: Date.now(), writers: (d.writers || []).filter(w => w?.name).map(w => ({ name: w.name, role: w.role || 'writer', id: w.id || null })).slice(0, 12) };
   saveCache(); return { status: 'fetched' };
  } catch (e) { return { status: 'error', message: e.message }; }
 }
 async function enrichArtist(name) {
  const k = N(name); if (!k) return { status: 'no-name' };
  const c = loadCache(); if (fresh(c.related[k])) return { status: 'cached' };
  if (!stat()?.metadata) return { status: 'locked' };
  try {
   const d = await throttled('related', { name });
   c.related[k] = { at: Date.now(), name: d.artist?.name || name, id: d.artist?.id || null, related: (d.related || []).slice(0, 25).map(x => ({ id: x.id, name: x.name, type: x.type, relation: x.relation })) };
   saveCache(); return { status: 'fetched' };
  } catch (e) { return { status: 'error', message: e.message }; }
 }
 async function enrich(t) { const r = await Promise.all([enrichCredits(t), enrichArtist(t?.artist)]); build(); return { credits: r[0], related: r[1] }; }

 /* ---------- force-directed layout (for the Galaxy "Graph" layout) ---------- */
 let layoutCache = { sig: '', out: null };
 function layout3d(keys, opts = {}) {
  const g = build(), R = opts.radius || 100, want = new Set(keys);
  const sk = sig + '|' + keys.length + '|' + R; if (layoutCache.sig === sk) return layoutCache.out;
  const ids = [], idx = new Map(), add = id => { if (!idx.has(id)) { idx.set(id, ids.length); ids.push(id); } };
  for (const k of keys) if (g.tracks.has(k)) add('t:' + k);
  const links = [];
  for (const e of g.edges) {
   if (e.type === 'shares-writer') continue; // hubs already show it
   const ea = g.nodes.get(e.a), eb = g.nodes.get(e.b);
   const ina = ea.kind === 'track' ? want.has(ea.key) : !ea.ext, inb = eb.kind === 'track' ? want.has(eb.key) : !eb.ext;
   if (!ina || !inb) continue;
   if (ea.kind === 'track' && eb.kind === 'track' || e.type === 'performed-by' || e.type === 'written-by' || e.type === 'composed-by' || ea.kind === 'artist' && eb.kind === 'artist') links.push(e);
  }
  const used = new Set(); for (const e of links) { used.add(e.a); used.add(e.b); }
  for (const id of used) if (!idx.has(id)) { const n = g.nodes.get(id); if (n.kind !== 'track') add(id); }
  // member/collaboration edges only matter if both artists are present
  const Ls = links.filter(e => idx.has(e.a) && idx.has(e.b));
  const n = ids.length, X = new Float32Array(n * 3), V = new Float32Array(n * 3);
  const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967296; };
  ids.forEach((id, i) => { const u = hash(id + 'u') * 2 - 1, p = hash(id + 'p') * 6.2832, r = Math.sqrt(1 - u * u), rad = R * (.3 + .7 * hash(id + 'r')); X[i * 3] = r * Math.cos(p) * rad; X[i * 3 + 1] = u * rad; X[i * 3 + 2] = r * Math.sin(p) * rad; });
  const LEN = { 'performed-by': 11, 'written-by': 20, 'composed-by': 20, 'member-of': 34, 'collaboration': 40, 'listened-together': 26, 'similar-sound': 32 }, K = { 'performed-by': .09, 'written-by': .05, 'composed-by': .05, 'member-of': .03, 'collaboration': .025, 'listened-together': .03, 'similar-sound': .012 };
  const iters = opts.iterations || 130, rep = 90;
  const repel = (i, j) => {
   let dx = X[i * 3] - X[j * 3], dy = X[i * 3 + 1] - X[j * 3 + 1], dz = X[i * 3 + 2] - X[j * 3 + 2];
   const d2 = dx * dx + dy * dy + dz * dz + .5; if (d2 > 3600) return;
   const f = rep / d2 / Math.sqrt(d2); dx *= f; dy *= f; dz *= f;
   V[i * 3] += dx; V[i * 3 + 1] += dy; V[i * 3 + 2] += dz; V[j * 3] -= dx; V[j * 3 + 1] -= dy; V[j * 3 + 2] -= dz;
  };
  // Big libraries: repulsion stops at distance 60, so bucket into 60-unit cells and only compare neighbouring cells.
  const HALF = [];
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) if (a * 1048576 + b * 1024 + c > 0) HALF.push(a * 1048576 + b * 1024 + c);
  const repelGrid = () => {
   const grid = new Map();
   for (let i = 0; i < n; i++) {
    const k = Math.floor(X[i * 3] / 60) * 1048576 + Math.floor(X[i * 3 + 1] / 60) * 1024 + Math.floor(X[i * 3 + 2] / 60);
    const c = grid.get(k); if (c) c.push(i); else grid.set(k, [i]);
   }
   for (const [k, c] of grid) {
    for (let p = 0; p < c.length; p++) for (let q = p + 1; q < c.length; q++) repel(c[p], c[q]);
    for (const o of HALF) { const d = grid.get(k + o); if (d) for (const i of c) for (const j of d) repel(i, j); }
   }
  };
  for (let it = 0; it < iters; it++) {
   const cool = 1 - it / iters, step = .55 * (.25 + .75 * cool);
   if (n > 800) repelGrid();
   else for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) repel(i, j);
   for (const e of Ls) {
    const a = idx.get(e.a) * 3, b = idx.get(e.b) * 3, dx = X[b] - X[a], dy = X[b + 1] - X[a + 1], dz = X[b + 2] - X[a + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz) + .01;
    const f = K[e.type] * (d - LEN[e.type]) / d * (e.type === 'listened-together' ? Math.min(2.5, 1 + (e.count || 1) * .3) : 1);
    V[a] += dx * f; V[a + 1] += dy * f; V[a + 2] += dz * f; V[b] -= dx * f; V[b + 1] -= dy * f; V[b + 2] -= dz * f;
   }
   for (let i = 0; i < n * 3; i++) { V[i] -= X[i] * .004; X[i] += Math.max(-6, Math.min(6, V[i] * step)); V[i] *= .55; }
  }
  let mx = 1; for (let i = 0; i < n; i++) mx = Math.max(mx, Math.hypot(X[i * 3], X[i * 3 + 1], X[i * 3 + 2]));
  const sc = R * 1.15 / mx, pos = new Map(), hubs = [], deg = new Map();
  for (const e of Ls) { deg.set(e.a, (deg.get(e.a) || 0) + 1); deg.set(e.b, (deg.get(e.b) || 0) + 1); }
  ids.forEach((id, i) => { const p = [X[i * 3] * sc, X[i * 3 + 1] * sc, X[i * 3 + 2] * sc], nd = g.nodes.get(id); if (nd.kind === 'track') pos.set(nd.key, p); else hubs.push({ id, kind: nd.kind, label: nd.label, x: p[0], y: p[1], z: p[2], deg: deg.get(id) || 0 }); });
  const edges = Ls.map(e => ({ a: e.a, b: e.b, type: e.type, color: TYPES[e.type].color, kind: e.kind }));
  const out = { pos, hubs, edges, legend: legend() };
  layoutCache = { sig: sk, out }; return out;
 }

 /* ---------- UI: the Connections sheet ---------- */
 const css = `
 .gr-dlg{max-width:520px;width:calc(100% - 20px);max-height:min(86vh,720px);background:#1c1c22;color:var(--text,#f3f1f4);border:1px solid #3a3a44;border-radius:20px;padding:0;overflow:hidden}
 .gr-dlg::backdrop{background:#000b}
 .gr-dlg[open]{display:flex;flex-direction:column}
 .gr-hd{padding:18px 20px 10px;display:flex;gap:10px;align-items:flex-start}
 .gr-hd h2{margin:0;font:700 19px 'Space Grotesk',sans-serif;letter-spacing:.2px}
 .gr-hd p{margin:3px 0 0;color:var(--muted,#9999a7);font-size:13px}
 .gr-x{margin-left:auto;flex:none;width:36px;height:36px;border-radius:50%;border:1px solid #ffffff22;background:#ffffff10;color:inherit;cursor:pointer;font-size:15px}
 .gr-body{overflow:auto;padding:0 20px 18px;overscroll-behavior:contain}
 .gr-sec{margin:14px 0 0}
 .gr-sec h3{margin:0 0 6px;font:600 11.5px 'DM Sans',sans-serif;letter-spacing:.09em;text-transform:uppercase;color:var(--accent,#c3ef87)}
 .gr-sec h3 small{color:var(--muted,#9999a7);text-transform:none;letter-spacing:0;font-weight:500;margin-left:6px}
 .gr-row{display:block;width:100%;text-align:left;background:#ffffff08;border:1px solid #ffffff10;border-radius:12px;padding:9px 12px;margin:0 0 6px;color:inherit;font:500 14px 'DM Sans',sans-serif;cursor:pointer}
 .gr-row:hover,.gr-row:focus-visible{background:#ffffff12;border-color:#ffffff30}
 .gr-row .sw{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:8px;vertical-align:1px}
 .gr-prov{display:block;margin-top:3px;color:var(--muted,#9999a7);font:400 11.5px/1.35 'DM Sans',sans-serif}
 .gr-prov b{font-weight:600;color:#cfcfda}
 .gr-sub{margin:4px 0 8px 12px;padding-left:10px;border-left:2px solid #ffffff18}
 .gr-sub .gr-row{background:transparent;padding:7px 10px}
 .gr-go{background:none;border:0;color:var(--accent,#c3ef87);font:600 12.5px 'DM Sans',sans-serif;padding:4px 0;cursor:pointer}
 .gr-empty{color:var(--muted,#9999a7);font-size:12.5px;margin:2px 0 6px;line-height:1.4}
 .gr-note{border-top:1px solid #ffffff14;margin-top:14px;padding-top:10px;color:var(--muted,#9999a7);font-size:11.5px;line-height:1.45}
 .gr-link{display:block;margin:5px 0 2px;padding:2px 0;background:none;border:0;color:var(--muted,#9a9aa5);font:500 11.5px 'DM Sans',sans-serif;letter-spacing:.02em;cursor:pointer;text-align:left}
 .gr-link:hover,.gr-link:focus-visible{color:var(--accent,#c3ef87)}
 #trackActions .gr-conn{display:block}
 @media (max-width:560px){.gr-dlg{width:calc(100% - 14px);max-height:84vh}.gr-hd{padding:16px 16px 8px}.gr-body{padding:0 16px 16px}}`;
 let dlg = null, token = 0, curTrack = null;
 function ensureDlg() {
  if (dlg) return dlg;
  if (!document.getElementById('graph-style')) { const s = document.createElement('style'); s.id = 'graph-style'; s.textContent = css; document.head.appendChild(s); }
  dlg = document.createElement('dialog'); dlg.className = 'gr-dlg'; dlg.setAttribute('aria-labelledby', 'grTitle');
  dlg.innerHTML = '<div class="gr-hd"><div style="min-width:0"><h2 id="grTitle">Connections</h2><p id="grSub"></p></div><button class="gr-x" type="button" aria-label="Close connections">✕</button></div><div class="gr-body" id="grBody"></div>';
  document.body.appendChild(dlg);
  dlg.querySelector('.gr-x').onclick = () => dlg.close();
  dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
  dlg.addEventListener('close', () => { token++; });
  dlg.addEventListener('click', onClick);
  return dlg;
 }
 const prov = (e, extra) => `<span class="gr-prov"><b>${E(TYPES[e.type].label)}</b> · ${E(e.evidence)}${extra || ''}${e.source && e.kind === 'evidence' ? ' · ' + E(e.source) : ''}</span>`;
 const dot = type => `<span class="sw" style="background:${TYPES[type].color}"></span>`;
 const trackRow = (t, e, attr) => `<button class="gr-row" type="button" ${attr || 'data-play'}="${E(t.id)}">${dot(e.type)}${E(t.title)} <span style="color:var(--muted,#9999a7)">· ${E(t.artist || '')}</span>${prov(e)}</button>`;

 function paint(t, state) {
  const body = dlg.querySelector('#grBody'), g = build(), tn = g.tracks.get(sonicKey(t));
  dlg.querySelector('#grTitle').textContent = t.title;
  dlg.querySelector('#grSub').textContent = t.artist || '';
  if (!tn) { body.innerHTML = '<p class="gr-empty">This song is not in the playable library yet.</p>'; return; }
  const es = edgesFor(tn), other = e => g.nodes.get(e.a === tn.id ? e.b : e.a);
  const writers = es.filter(e => e.type === 'written-by' || e.type === 'composed-by');
  let h = '';
  // writers
  h += '<div class="gr-sec"><h3>Credited writers<small>MusicBrainz credits</small></h3>';
  if (writers.length) {
   h += writers.map(e => { const w = other(e), more = songsByWriter(w.label, t); return `<div><button class="gr-row" type="button" data-writer="${E(w.label)}" aria-expanded="false">${dot(e.type)}${E(w.label)} <span style="color:var(--muted,#9999a7)">· ${E(e.role)}</span>${prov(e, more.length ? ` · ${plural(more.length, 'other song')} in your library` : ' · no other song in your library')}</button><div class="gr-sub" hidden></div></div>`; }).join('');
  } else h += `<p class="gr-empty">${state.credits === 'pending' ? 'Looking up credits on MusicBrainz…' : state.credits === 'locked' ? 'No credits stored for this song, and the synced library is locked so none can be fetched.' : t.vault?.features?.recordingId ? 'MusicBrainz lists no writer credits for this recording.' : 'No MusicBrainz match is stored for this song, so there are no credits to show.'}</p>`;
  h += '</div>';
  // artist relations
  const rel = g.byName.artist.get(N(t.artist)), relEdges = rel ? g.adj.get(rel).filter(e => e.type === 'member-of' || e.type === 'collaboration') : [];
  h += `<div class="gr-sec"><h3>${E(t.artist || 'Artist')}<small>members and collaborators</small></h3>`;
  if (relEdges.length) h += relEdges.slice(0, 10).map(e => { const o = g.nodes.get(e.a === rel ? e.b : e.a), inLib = !o.ext, n = inLib ? [...g.tracks.values()].filter(x => g.adj.get(x.id).some(y => y.type === 'performed-by' && (y.a === o.id || y.b === o.id))).length : 0; return `<div class="gr-row" style="cursor:default">${dot(e.type)}${E(o.label)}${inLib ? ` <span style="color:var(--muted,#9999a7)">· ${plural(n, 'song')} in your library</span>` : ''}${prov(e)}</div>`; }).join('');
  else h += `<p class="gr-empty">${state.related === 'pending' ? 'Looking up members and collaborators on MusicBrainz…' : state.related === 'locked' ? 'Unlock the synced library to look up collaborators.' : state.related === 'error' ? 'MusicBrainz could not be reached just now. Try again later.' : 'MusicBrainz lists no members or collaborators for this artist.'}</p>`;
  h += '</div>';
  // listened together
  const lt = es.filter(e => e.type === 'listened-together');
  h += '<div class="gr-sec"><h3>Listened together<small>from your play journal</small></h3>';
  h += lt.length ? lt.slice(0, 8).map(e => trackRow(other(e).track, e)).join('') : '<p class="gr-empty">No recorded back-to-back plays with this song yet. This fills in as you listen.</p>';
  h += '</div>';
  // similar sound
  const ss = es.filter(e => e.type === 'similar-sound');
  h += '<div class="gr-sec"><h3>Measured similarity<small>sound only, not credits</small></h3>';
  h += ss.length ? ss.slice(0, 6).map(e => trackRow(other(e).track, e)).join('') : `<p class="gr-empty">${measured(t) ? 'No close match among analysed songs.' : 'This song has not been analysed yet, so there is nothing measured to compare. Play it once.'}</p>`;
  h += '</div>';
  h += '<div class="gr-note">Credits, relations and listening are evidence, each with its source above. Measured similarity comes from audio analysis and is shown separately. Nothing here is inferred or guessed.</div>';
  body.innerHTML = h;
 }
 async function open(t) {
  t = t || curTrack; if (!t) return; ensureDlg(); curTrack = t;
  try { document.getElementById('trackDialog')?.open && document.getElementById('trackDialog').close(); } catch { }
  const my = ++token, state = { credits: 'pending', related: 'pending' };
  const needC = !t.vault?.features?.writers?.length && !!t.vault?.features?.recordingId, needR = !!t.artist;
  if (!needC) state.credits = 'done'; build(); paint(t, state);
  if (!dlg.open) dlg.showModal();
  const again = () => { if (token !== my || !dlg.open) return false; build(); paint(t, state); return true; };
  const jobs = [];
  if (needC) jobs.push(enrichCredits(t).then(r => { state.credits = r.status === 'locked' ? 'locked' : 'done'; again(); }));
  jobs.push(enrichArtist(t.artist).then(r => { state.related = r.status === 'error' ? 'error' : r.status === 'locked' ? 'locked' : 'done'; again(); }));
  await Promise.all(jobs); again();
 }
 function onClick(e) {
  const w = e.target.closest('[data-writer]'), play = e.target.closest('[data-play]'), go = e.target.closest('[data-radar]');
  if (go) { const name = go.dataset.radar; dlg.close(); try { window.AfterhoursRadar?.open?.({ writer: name }); } catch { } return; }
  if (play) { const t = typeof trackBy === 'function' ? trackBy(play.dataset.play) : null; if (t) { dlg.close(); try { playTrack(t); } catch { } } return; }
  if (w) {
   const sub = w.nextElementSibling, name = w.dataset.writer, open = sub.hidden;
   w.setAttribute('aria-expanded', String(open));
   if (!open) { sub.hidden = true; return; }
   const list = songsByWriter(name, curTrack);
   sub.innerHTML = (list.length ? list.slice(0, 12).map(x => trackRow(x.track, x.edge)).join('') : `<p class="gr-empty">No other song by ${E(name)} in your library.</p>`) + `<button class="gr-go" type="button" data-radar="${E(name)}">Find more by this writer →</button>`;
   sub.hidden = false;
  }
 }

 /* ---------- injection points ---------- */
 function injectOptions() {
  const box = document.getElementById('trackActions'); if (!box || box.querySelector('.gr-conn')) return;
  const b = document.createElement('button'); b.type = 'button'; b.className = 'nav gr-conn'; b.textContent = 'Connections →'; b.title = 'Credited writers, collaborators, songs you play together, measured similarity';
  b.onclick = () => { const t = typeof chosen !== 'undefined' ? chosen : null; if (t) open(t); };
  box.appendChild(b);
 }
 function injectNow() {
  const d = document.getElementById('sonicDna'); if (!d || d.querySelector('.gr-link')) return;
  const b = document.createElement('button'); b.type = 'button'; b.className = 'gr-link'; b.textContent = 'Connections →';
  b.onclick = () => { const c = typeof current !== 'undefined' ? current : null; if (c) open(c); };
  const more = d.querySelector('.sp-more'); if (more) more.after(b); else d.appendChild(b);
 }
 function inject() { try { injectOptions(); injectNow(); } catch { } }
 let mo = null, pending = 0;
 function init() {
  if (!document.getElementById('graph-style')) { const s = document.createElement('style'); s.id = 'graph-style'; s.textContent = css; document.head.appendChild(s); }
  inject();
  mo = new MutationObserver(() => { if (pending) return; pending = requestAnimationFrame(() => { pending = 0; inject(); }); });
  mo.observe(document.body, { childList: true, subtree: true });
 }
 if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();

 window.AfterhoursGraph = { build: () => { const g = build(); return { nodes: [...g.nodes.values()].map(pub), edges: g.edges, stats: g.stats }; }, neighbors, path, edgesFor, stats, legend, layout3d, open, enrich, enrichCredits, enrichArtist, songsByWriter, types: TYPES, kinds: KIND_LABEL };
})();
