'use strict';
// Afterhours Discovery Radar: finds new recordings from real MusicBrainz metadata, ranked by what you actually
// play. It never requests anything by itself: "Request" opens the existing authorization dialog.
(() => {
 const CACHE_KEY = 'radar-v1', FB_KEY = 'radar-feedback-v1', DAY = 864e5, GAP = 1250, BUDGET = 32, RELS_KEY = 'radar-rels-v1', BANNER_KEY = 'radar-banner-v1', REL_ARTISTS = 5, REL_LOOKUPS = 3, REL_MONTHS = 18, PIPE_LIMIT_GB = 5, PIPE_WARN_GB = 4.5;
 const sonicKey = t => t?.vault?.requestNumber ? 'req-' + t.vault.requestNumber : t?.requestedNumber ? 'req-' + t.requestedNumber : t?.id;
 const N = s => String(s ?? '').normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
 const sleep = ms => new Promise(r => setTimeout(r, ms));
 const E = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
 const getL = (k, d) => { try { return get(k, d); } catch { return d; } };
 const putL = (k, v) => { try { save(k, v); } catch {} };
 const stats = () => window.AfterhoursStats;
 const ago = ts => { const s = Math.max(0, (Date.now() - ts) / 1000); if (s < 90) return 'just now'; if (s < 5400) return Math.round(s / 60) + ' min ago'; if (s < 129600) return Math.round(s / 3600) + ' h ago'; return Math.round(s / 86400) + ' days ago'; };
 const ms = v => { v = Number(v); return v && v < 1e12 ? v * 1000 : v; };
 const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');

 /* ---------------- library + taste (all local, real data) ---------------- */
 function lib() {
  const seen = new Set(), out = [];
  for (const t of [...(typeof requestedRows !== 'undefined' ? requestedRows : []), ...(typeof tracks !== 'undefined' ? tracks : [])]) { const k = sonicKey(t); if (!k || seen.has(k)) continue; seen.add(k); out.push(t); }
  return out;
 }
 function journal() { const a = window.AfterhoursDiscoveryAdapter; try { return a?.aggregate?.() || a?.journal?.() || { tracks: {} }; } catch { return { tracks: {} }; } }
 function taste() {
  const jt = journal().tracks || {}, L = lib(), fav = typeof favorites !== 'undefined' ? favorites : new Set();
  const am = new Map();
  for (const r of Object.values(jt)) {
   if (!r?.artist) continue; const k = N(r.artist), a = am.get(k) || { name: r.artist, plays: 0, comp: 0, skips: 0, favs: 0, score: 0 };
   a.plays += Number(r.count) || 0; a.comp += Number(r.completions) || 0; a.skips += Number(r.skips) || 0; am.set(k, a);
  }
  const tagW = new Map(), writerW = new Map(), tagN = new Map(), writerN = new Map();
  for (const t of L) {
   const plays = Number(jt[sonicKey(t)]?.count) || 0, liked = fav.has(t.id), w = plays + (liked ? 3 : 0);
   if (liked) { const k = N(t.artist), a = am.get(k); if (a) a.favs++; else if (t.artist) am.set(k, { name: t.artist, plays: 0, comp: 0, skips: 0, favs: 1, score: 0 }); }
   if (!w) continue;
   for (const g of t.vault?.features?.tags || []) { const k = N(g); if (!k) continue; tagW.set(k, (tagW.get(k) || 0) + w); tagN.set(k, g); }
   for (const x of t.vault?.features?.writers || []) { const k = N(x.name); if (!k) continue; writerW.set(k, (writerW.get(k) || 0) + w); writerN.set(k, x.name); }
  }
  for (const a of am.values()) a.score = Math.max(0, a.plays + Math.min(a.comp, a.plays) * .5 - a.skips * 1.5 + a.favs * 4);
  let tags = [...tagW].map(([k, w]) => ({ key: k, name: tagN.get(k), w })), writers = [...writerW].map(([k, w]) => ({ key: k, name: writerN.get(k), w }));
  try {
   const p = window.AfterhoursSound?.profile?.();
   if (p) {
    if (p.tags?.length) tags = p.tags.map(([n, w]) => ({ key: N(n), name: n, w: Number(w) || 0 }));
    if (p.writers?.length) writers = p.writers.map(([n, w]) => ({ key: N(n), name: n, w: Number(w) || 0 }));
    const mx = Math.max(0, ...[...am.values()].map(a => a.score)) || 1, pm = Math.max(0, ...(p.artists || []).map(x => Number(x[1]) || 0)) || 1;
    for (const [n, w] of p.artists || []) { const k = N(n), a = am.get(k) || { name: n, plays: 0, comp: 0, skips: 0, favs: 0, score: 0 }; a.score = (Number(w) || 0) / pm * mx; am.set(k, a); }
   }
  } catch {}
  try { const sp = window.AfterhoursSoundprint; if (sp?.artistBoost) for (const a of am.values()) { const b = sp.artistBoost(a.name); if (b && a.score > 0) a.score *= 1 + .12 * b; } } catch {}
  const artists = [...am.entries()].filter(([, a]) => a.score > 0).map(([key, a]) => ({ key, ...a })).sort((a, b) => b.score - a.score);
  tags = tags.filter(x => x.key && x.w > 0).sort((a, b) => b.w - a.w); writers = writers.filter(x => x.key && x.w > 0 && !/^(traditional|unknown|anonymous|publicdomain)$/.test(x.key)).sort((a, b) => b.w - a.w);
  const playedWith = (kind, key) => L.filter(t => (Number(jt[sonicKey(t)]?.count) || 0) > 0 && (kind === 'tag' ? (t.vault?.features?.tags || []).some(g => N(g) === key) : (t.vault?.features?.writers || []).some(x => N(x.name) === key))).length;
  return { artists, tags, writers, am, playedWith, tagKeys: new Map(tags.map(x => [x.key, x.w])), writerKeys: new Map(writers.map(x => [x.key, x.w])), maxA: artists[0]?.score || 1, maxT: tags[0]?.w || 1, maxW: writers[0]?.w || 1 };
 }
 const plain = new WeakMap(); // a song's compared name, worked out once and again only if the song is renamed
 const plainOf = t => { let k = plain.get(t); if (!k || k.t !== t.title || k.a !== t.artist) plain.set(t, k = { t: t.title, a: t.artist, title: N(t.title), artist: N(t.artist) }); return k; };
 function ownedSets() {
  const keys = new Set(), titles = new Set(), artists = new Set();
  for (const t of lib()) { const k = plainOf(t); keys.add(k.title + '|' + k.artist); titles.add(k.title); artists.add(k.artist); }
  for (const x of window.AfterhoursDiscovery?.requests?.() || []) keys.add(N(x.title) + '|' + N(x.artist));
  return { keys, titles, artists };
 }
 const feedback = () => { const f = getL(FB_KEY, null) || {}; return { artists: f.artists || {}, tags: f.tags || {}, ids: f.ids || [] }; };

 /* ---------------- junk-version filter ---------------- */
 const JUNK = { karaoke: /karaoke/i, 'made popular by': /made popular by|originally performed by|in the style of/i, tribute: /tribute/i, cover: /\bcover(?:s|ed)?\b/i, instrumental: /instrumental/i, '8-bit': /8[\s-]?bit/i, lullaby: /lullaby|lullabies/i, 'piano version': /piano (?:version|cover|tribute)/i, remix: /remix|\bre-?mix\b/i, live: /\((?:live|.*\blive\b[^)]*)\)|\[live|[-–]\s*live\b|\blive (?:at|from|in|on)\b/i, acoustic: /acoustic/i, 'sped up': /sped[\s-]?up|speed(?:ed)? up/i, slowed: /slowed|reverb version/i, nightcore: /nightcore/i };
 function allowedKinds() {
  const jt = journal().tracks || {}, ok = new Set();
  for (const t of lib()) { if (!(Number(jt[sonicKey(t)]?.count) > 0)) continue; for (const [k, re] of Object.entries(JUNK)) if (re.test(t.title || '')) ok.add(k); }
  return ok;
 }
 function isJunk(r, allowed) { const text = r.title + ' ' + r.artist; return Object.entries(JUNK).some(([k, re]) => re.test(text) && !allowed.has(k)); }

 /* ---------------- scan ---------------- */
 const S = { rels: [], relsAt: 0, cands: [], at: 0, seed: null, calls: 0, notes: [], locked: false, error: '', scanning: false, done: 0, total: 0, partial: false };
 let chain = Promise.resolve(), lastCall = 0, token = 0, scanPromise = null;
 function meta(route, params) {
  const run = async () => { const w = lastCall + GAP - Date.now(); if (w > 0) await sleep(w); lastCall = Date.now(); return stats().metadata(route, params); };
  const p = chain.then(run); chain = p.catch(() => {}); return p;
 }
 class Stop extends Error {}
 async function call(route, params, my) {
  if (my !== token) throw new Stop('closed');
  if (!stats()?.metadata) { const e = new Error('Metadata service unavailable.'); e.locked = true; throw e; }
  if (S.calls >= BUDGET) throw new Stop('budget');
  S.calls++;
  try {
   try { return await meta(route, params); }
   catch (e) { if (/busy/i.test(e.message) && S.calls < BUDGET) { S.calls++; await sleep(3000); return await meta(route, params); } throw e; }
  } catch (e) { if (/unlock/i.test(e.message)) e.locked = true; throw e; }
  finally { S.done = Math.min(S.total, S.done + 1); if (my === token) paint(); }
 }
 const PRIOR = { deeper: 1, writer: .9, related: .8, tag: .6 };
 function scoreCand(c, T, fb, owned) {
  let best = 0, why = [];
  for (const s of c.sources) {
   let aff = .35, p = PRIOR[s.type] || .5;
   if (s.type === 'deeper' || s.type === 'related') aff = s.seeded ? 1 : .4 + .6 * ((T.am.get(N(s.seed))?.score || 0) / T.maxA);
   else if (s.type === 'writer') aff = .4 + .6 * ((T.writerKeys.get(N(s.writer)) || 0) / T.maxW);
   else if (s.type === 'tag') aff = .4 + .6 * ((T.tagKeys.get(N(s.tag)) || 0) / T.maxT);
   best = Math.max(best, p * aff * 10);
  }
  let sc = best + (c.sources.length - 1);
  const overlap = (c.tags || []).map(g => N(g)).filter(k => T.tagKeys.has(k));
  sc += Math.min(6, overlap.reduce((n, k) => n + 2 * (T.tagKeys.get(k) / T.maxT), 0));
  if (c.sources.some(s => s.type === 'writer')) sc += 2;
  const newArtist = !owned.artists.has(N(c.artist)); if (newArtist) sc += 1.5;
  const pa = fb.artists[N(c.artist)]; if (pa) sc -= Math.min(10, pa.n * 6);
  for (const g of c.tags || []) sc -= Math.min(4, (fb.tags[N(g)] || 0) * 1.5);
  c.score = Math.round(sc * 100) / 100; c.lane = c.sources.some(s => s.type === 'writer') ? 'trail' : newArtist ? 'new' : 'deeper'; c.overlap = overlap.length;
  c.reasons = reasonsFor(c, T, newArtist);
 }
 function reasonsFor(c, T, newArtist) {
  const out = [];
  for (const s of c.sources) {
   if (s.type === 'deeper') { const a = T.am.get(N(s.seed)); out.push(s.seeded && !a?.plays ? 'You asked for more by ' + s.seed : s.seed + ' · ' + (a ? plural(a.plays, 'play') + (a.plays && (a.comp || a.skips) ? ', ' + Math.min(100, Math.round(100 * a.comp / a.plays)) + '% finished' : '') : 'in your library')); }
   else if (s.type === 'related') { const a = T.am.get(N(s.seed)); out.push((s.relation ? 'MusicBrainz: ' + s.via + ' ' + s.relation + ' ' : 'Related to ') + s.seed + (a?.plays ? ' · ' + plural(a.plays, 'play') + ' by you' : '')); }
   else if (s.type === 'writer') { const n = T.playedWith('writer', N(s.writer)); out.push('Written by ' + s.writer + (n ? ' — also wrote ' + plural(n, 'song') + ' you\'ve played' : ' — a writer credit from your taste profile')); }
   else if (s.type === 'tag') { const n = T.playedWith('tag', N(s.tag)); out.push('Tagged ' + s.tag + (n ? ' like ' + plural(n, 'track') + ' you play' : ' — one of your top tags')); }
  }
  const ov = (c.tags || []).filter(g => T.tagKeys.has(N(g)) && !out.some(r => r.includes(g)));
  if (ov.length) out.push('Also tagged ' + ov.slice(0, 3).join(', ') + ' (in your taste)');
  if (newArtist) out.push('New to your library');
  return [...new Set(out)];
 }

 /* ---------------- new releases (MusicBrainz release groups of artists you play) ---------------- */
 function parseDate(d) { const m = /^(\d{4})(?:-(\d{2}))?(?:-(\d{2}))?$/.exec(String(d || '')); if (!m) return 0; return Date.UTC(+m[1], m[2] ? +m[2] - 1 : 6, m[3] ? +m[3] : 1); }
 function newAge(d) { const days = Math.floor((Date.now() - parseDate(d)) / 864e5); if (days < 1) return 'today'; if (days < 14) return plural(days, 'day') + ' ago'; if (days < 60) return plural(Math.round(days / 7), 'week') + ' ago'; return plural(Math.round(days / 30.4), 'month') + ' ago'; }
 function recentEnough(d) { const t = parseDate(d), now = Date.now(), cut = new Date(now); cut.setMonth(cut.getMonth() - REL_MONTHS); return t && t <= now && t >= cut.getTime(); }
 function ownedAlbums() { const s = new Set(); for (const t of lib()) if (t.album) s.add(N(t.album)); return s; }
 function relOwned(r, owned, albums) { return owned.titles.has(N(r.title)) || albums.has(N(r.title)) || owned.keys.has(N(r.title) + '|' + N(r.artist)); }
 async function scanReleases(my, T, owned, fb) {
  const out = [], albums = ownedAlbums(), seen = new Set();
  let ok = true, bad = 0;
  for (const a of T.artists.filter(x => x.key !== 'afterhoursoriginals').slice(0, REL_ARTISTS)) {
   if (!ok) break;
   let d; try { d = await call('releases', { artist: a.name }, my); } catch (e) { if (e instanceof Stop || e.locked) throw e; if (++bad >= 2) ok = false; continue; }
   if (!d?.artist) continue;
   for (const g of d.releases || []) {
    if (!g.id || !g.title || !recentEnough(g.date) || seen.has(g.id) || fb.ids.includes('rg-' + g.id)) continue;
    const item = { id: 'rg-' + g.id, title: g.title, artist: d.artist.name || a.name, type: g.type || 'Release', date: g.date, rec: null, aff: a.score };
    if (relOwned(item, owned, albums) || isJunk(item, allowedKinds())) continue;
    seen.add(g.id); out.push(item);
   }
  }
  out.sort((x, y) => parseDate(y.date) - parseDate(x.date));
  // Resolve an exact recording for the freshest singles/EPs first (an album title rarely names a recording).
  const order = [...out].sort((x, y) => (/single|ep/i.test(y.type) - /single|ep/i.test(x.type)) || parseDate(y.date) - parseDate(x.date));
  let n = 0;
  for (const it of order) {
   if (n >= REL_LOOKUPS) break; n++;
   try {
    const d = await call('match', { title: it.title, artist: it.artist }, my);
    const rs = (d.recordings || []).filter(r => r.id && N(r.artist) === N(it.artist) && N(r.title) === N(it.title) && r.duration && r.releases?.length && !isJunk(r, allowedKinds())).sort((x, y) => ((y.releases || []).some(l => N(l.title) === N(it.title)) - (x.releases || []).some(l => N(l.title) === N(it.title))) || (y.releases?.length || 0) - (x.releases?.length || 0));
    if (rs[0]) it.rec = { id: rs[0].id, title: rs[0].title, artist: rs[0].artist, duration: rs[0].duration, releases: rs[0].releases, tags: rs[0].tags || [], date: rs[0].date || it.date };
   } catch (e) { if (e instanceof Stop || e.locked) throw e; S.notes.pop?.(); }
  }
  S.rels = out.filter(realRel).slice(0, 12); S.relsAt = Date.now(); putL(RELS_KEY, { at: S.relsAt, rels: S.rels });
  banner();
 }
 const visibleRels = () => { if (!S.rels.length) return []; const owned = ownedSets(), albums = ownedAlbums(), fb = feedback(); return S.rels.filter(r => recentEnough(r.date) && !relOwned(r, owned, albums) && !fb.ids.includes(r.id)); };
 // Only real MusicBrainz release groups (UUID ids) by real artists survive a cache load; this
// drops test fixtures and the bundled demo artist so a stale cache can never show fake releases.
 const REAL_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
 const realRel = r => r && REAL_ID.test(r.id || '') && r.artist && !/^afterhours originals$/i.test(r.artist) && (!r.rec || REAL_ID.test(r.rec.id || ''));
 function loadRels() { const c = getL(RELS_KEY, null); if (c?.rels && (!S.relsAt || S.relsAt < c.at)) { S.rels = c.rels.filter(realRel); S.relsAt = c.at; } }
 // Quiet background refresh (releases only, <= 8 calls) so the Library banner can appear without opening the Radar.
 async function refreshRelsQuiet() {
  if (S.scanning || isOpen || document.hidden || navigator.connection?.saveData || !stats()?.metadata) return;
  loadRels(); if (S.relsAt && Date.now() - S.relsAt < DAY) return;
  const T = taste(); if (!T.artists.length) return;
  const my = ++token; S.scanning = false; S.calls = 0; S.done = 0; S.total = REL_ARTISTS + REL_LOOKUPS; S.fails = 0;
  try { await scanReleases(my, T, ownedSets(), feedback()); } catch { /* locked, closed or unavailable: try again later */ }
 }
 async function runScan(opts, my) {
  const seed = opts.seed || null, T = taste(), allowed = allowedKinds(), owned = ownedSets(), fb = feedback(), map = new Map();
  S.calls = 0; S.done = 0; S.notes = []; S.error = ''; S.locked = false; S.partial = false; S.seed = seed;
  const seedKey = seed ? N(seed) : '';
  const deeperList = [...(seed ? [seed] : []), ...T.artists.map(a => a.name).filter(n => N(n) !== seedKey)].slice(0, 6);
  const relList = [...(seed ? [seed] : []), ...T.artists.map(a => a.name).filter(n => N(n) !== seedKey)].slice(0, 3);
  const writers = T.writers.slice(0, 3), tags = T.tags.slice(0, 3);
  S.total = Math.min(BUDGET, REL_ARTISTS + REL_LOOKUPS + deeperList.length + (relList.length ? relList.length + 3 : 0) + writers.length * 3 + tags.length);
  S.cands = [];
  const add = (r, src) => {
   if (!r?.id || !r.title || !r.artist) return;
   const key = N(r.title) + '|' + N(r.artist); if (owned.keys.has(key) || isJunk(r, allowed) || fb.ids.includes(r.id)) return;
   const c = map.get(key);
   if (c) { if (!c.sources.some(s => s.type === src.type && (s.seed || s.writer || s.tag) === (src.seed || src.writer || src.tag))) c.sources.push(src); if (!c.duration && r.duration) { c.duration = r.duration; c.releases = r.releases; c.id = r.id; } return; }
   map.set(key, { id: r.id, title: r.title, artist: r.artist, duration: r.duration || null, releases: r.releases || [], tags: r.tags || [], date: r.date || null, sources: [src] });
  };
  const rescore = () => { const list = [...map.values()]; for (const c of list) scoreCand(c, T, fb, owned); S.cands = list.sort((a, b) => b.score - a.score); };
  const tolerant = async fn => { try { await fn(); } catch (e) { if (e instanceof Stop) { if (e.message === 'closed') throw e; return; } if (e.locked) throw e; S.notes.push(e.message || 'error'); S.fails = (S.fails || 0) + 1; if (S.fails >= 5) throw Object.assign(new Error('Metadata is unavailable right now. Try again later.'), { fatal: true }); } };
  S.fails = 0;
  try {
   // 0. new releases (public release-group metadata for artists you play)
   if (!seed) await tolerant(() => scanReleases(my, T, owned, fb));
   // 1. deeper cuts
   for (const name of deeperList) await tolerant(async () => {
    const d = await call('discover', { artist: name }, my), k = N(name);
    for (const r of d.recordings || []) { const a = N(r.artist); if (a === k || (k.length > 3 && (a.includes(k) || k.includes(a)))) add(r, { type: 'deeper', seed: name, seeded: !!seed && N(name) === seedKey }); }
    rescore();
   });
   // 2. related artists (route may not be deployed yet: skip silently)
   if (relList.length) {
    const names = [];
    let relOk = true;
    for (const seedName of relList) { if (!relOk) break; await tolerant(async () => {
     let d; try { d = await call('related', { artist: seedName }, my); } catch (e) { if (e instanceof Stop || e.locked) throw e; relOk = false; S.notes.pop(); return; }
     const mine = (d.related || []).filter(x => x?.name && !owned.artists.has(N(x.name)) && N(x.name) !== N(seedName));
     names.push(mine.map(x => ({ name: x.name, relation: x.relation || '', seed: seedName })));
    }); }
    const picked = []; for (let i = 0; picked.length < 3 && i < 8; i++) for (const arr of names) { const x = arr[i]; if (x && picked.length < 3 && !picked.some(p => N(p.name) === N(x.name))) picked.push(x); }
    for (const x of picked) await tolerant(async () => {
     const d = await call('discover', { artist: x.name }, my), k = N(x.name);
     for (const r of d.recordings || []) if (N(r.artist) === k || N(r.artist).includes(k)) add(r, { type: 'related', seed: x.seed, via: x.name, relation: x.relation });
     rescore();
    });
   }
   // 3. songwriter network
   for (const w of writers) await tolerant(async () => {
    const d = await call('writer', { name: w.name }, my);
    const works = (d.works || []).filter(x => x.title && !owned.titles.has(N(x.title))).sort((a, b) => (b.type === 'Song') - (a.type === 'Song')).slice(0, 2);
    for (const wk of works) await tolerant(async () => {
     const dd = await call('discover', { title: wk.title }, my);
     const rs = (dd.recordings || []).filter(r => N(r.title) === N(wk.title)).sort((a, b) => (!!b.duration - !!a.duration) || ((b.releases?.length || 0) - (a.releases?.length || 0))).slice(0, 3);
     for (const r of rs) add(r, { type: 'writer', writer: w.name, work: wk.title });
     rescore();
    });
   });
   // 4. tag neighbours
   for (const g of tags) await tolerant(async () => {
    let d; try { d = await call('tag', { tag: g.name }, my); } catch (e) { if (e instanceof Stop || e.locked) throw e; S.notes.pop(); return; }
    for (const r of (d.recordings || []).slice(0, 30)) add(r, { type: 'tag', tag: g.name });
    rescore();
   });
  } catch (e) {
   if (e instanceof Stop && e.message === 'closed') throw e;
   if (e.locked) { S.locked = true; S.error = e.message; } else if (!(e instanceof Stop)) S.error = e.message;
  }
  rescore();
  S.at = Date.now(); S.cands = S.cands.slice(0, 80);
  if (!S.locked) putL(CACHE_KEY, { at: S.at, seed: S.seed, cands: S.cands, calls: S.calls, error: S.error });
 }
 function scan(opts = {}) {
  if (scanPromise) return scanPromise;
  if (!opts.force) { const c = loadCache(); if (c && Date.now() - c.at < DAY && !opts.seed) { paint(); return Promise.resolve(S.cands); } }
  const my = ++token; S.scanning = true; paint();
  scanPromise = runScan(opts, my).catch(e => { if (!(e instanceof Stop)) S.error = e.message || 'Scan failed.'; }).finally(() => { if (my === token || true) { S.scanning = false; scanPromise = null; } paint(); }).then(() => S.cands);
  return scanPromise;
 }

 function loadCache() { loadRels(); const c = getL(CACHE_KEY, null); if (c?.cands && c.at) { if (!S.at || S.at < c.at) { S.cands = c.cands; S.at = c.at; S.seed = c.seed || null; S.error = c.error || ''; } return c; } return null; }
 function visible() {
  if (!S.cands.length) return [];
  const owned = ownedSets(), fb = feedback();
  return S.cands.filter(c => !owned.keys.has(N(c.title) + '|' + N(c.artist)) && !fb.ids.includes(c.id));
 }

 /* ---------------- UI ---------------- */
 const css = `
 .rd-root{position:fixed;inset:0;z-index:86;display:flex;flex-direction:column;background:radial-gradient(1200px 700px at 20% -10%,color-mix(in srgb,var(--accent,#c3ef87) 14%,transparent),transparent 60%),color-mix(in srgb,var(--bg,#101013) 90%,transparent);backdrop-filter:blur(26px) saturate(1.3);-webkit-backdrop-filter:blur(26px) saturate(1.3);color:var(--text,#f4f4f6);font-family:'DM Sans',system-ui,sans-serif;opacity:0;pointer-events:none;transition:opacity .25s}
 .rd-root.on{opacity:1;pointer-events:auto}
 .rd-top{display:flex;align-items:center;gap:16px;padding:calc(18px + env(safe-area-inset-top)) max(24px,env(safe-area-inset-right)) 12px max(24px,env(safe-area-inset-left))}
 .rd-radar{position:relative;flex:none;width:64px;height:64px;border-radius:50%;border:1px solid var(--line,#ffffff22);background:repeating-radial-gradient(circle,transparent 0 10px,color-mix(in srgb,var(--accent,#c3ef87) 22%,transparent) 10px 11px);overflow:hidden}
 .rd-radar::after{content:"";position:absolute;inset:0;border-radius:50%;background:conic-gradient(from 0deg,transparent 0 70%,color-mix(in srgb,var(--accent,#c3ef87) 55%,transparent) 100%);opacity:.25}
 .rd-root.scanning .rd-radar::after{opacity:1;animation:rdSweep 2.2s linear infinite}
 .rd-radar i{position:absolute;left:50%;top:50%;width:6px;height:6px;margin:-3px;border-radius:50%;background:var(--accent,#c3ef87)}
 @keyframes rdSweep{to{transform:rotate(360deg)}}
 .rd-title{flex:1;min-width:0}.rd-title h2{margin:0;font:700 22px 'Space Grotesk',sans-serif;letter-spacing:-.01em}
 .rd-title p{margin:3px 0 0;font-size:13px;color:var(--muted,#9a9aa5);overflow:hidden;text-overflow:ellipsis}
 .rd-btn{font:600 13px 'DM Sans',sans-serif;color:var(--text,#f4f4f6);background:#ffffff10;border:1px solid var(--line,#ffffff22);border-radius:999px;padding:8px 14px;cursor:pointer;min-height:36px}
 .rd-btn:hover:not(:disabled){background:#ffffff1c}.rd-btn:disabled{opacity:.45;cursor:not-allowed}
 .rd-btn.pri{background:var(--accent,#c3ef87);color:#101013;border-color:transparent}
 .rd-tabs{display:flex;gap:6px;padding:4px max(24px,env(safe-area-inset-left)) 10px;overflow-x:auto}
 .rd-tabs button{flex:none}.rd-tabs button[aria-selected=true]{background:#ffffff26;border-color:var(--accent,#c3ef87)}
 .rd-body{flex:1;overflow-y:auto;padding:6px max(24px,env(safe-area-inset-right)) calc(40px + env(safe-area-inset-bottom)) max(24px,env(safe-area-inset-left))}
 .rd-lane{margin:8px 0 26px}.rd-lane h3{margin:0 0 4px;font:600 15px 'Space Grotesk',sans-serif;letter-spacing:.02em}.rd-lane>small{display:block;color:var(--muted,#9a9aa5);font-size:12.5px;margin-bottom:12px}
 .rd-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:12px}
 .rd-card{display:flex;flex-direction:column;gap:8px;padding:14px;border-radius:16px;border:1px solid var(--line,#ffffff1f);background:var(--card,#ffffff0a)}
 .rd-card strong{font-size:15px;line-height:1.25}.rd-card .rd-sub{font-size:12.5px;color:var(--muted,#9a9aa5)}
 .rd-why{margin:0;padding:0;list-style:none;display:flex;flex-direction:column;gap:3px;font-size:12.5px;color:#d8d8de}.rd-why li::before{content:"◦ ";color:var(--accent,#c3ef87)}
 .rd-acts{display:flex;flex-wrap:wrap;gap:6px;margin-top:auto}.rd-acts .rd-btn{padding:6px 11px;font-size:12.5px;min-height:32px}
 .rd-note{font-size:12px;color:var(--muted,#9a9aa5)}.rd-cred{font-size:12.5px;color:#d8d8de}
 .rd-empty{max-width:560px;margin:40px auto;text-align:center;color:var(--muted,#9a9aa5);line-height:1.5}.rd-empty h3{color:var(--text,#f4f4f6);font:600 18px 'Space Grotesk',sans-serif;margin:0 0 8px}
 .rd-empty input{font:inherit;color:inherit;background:#ffffff10;border:1px solid var(--line,#ffffff22);border-radius:999px;padding:9px 14px;min-width:200px;margin:4px}
 .rd-seed{display:inline-flex;align-items:center;gap:8px;margin:0 0 14px;font-size:13px;padding:6px 12px;border-radius:999px;background:#ffffff12}
 .rd-bar{height:4px;border-radius:2px;background:#ffffff18;overflow:hidden;margin:0 0 14px}.rd-bar i{display:block;height:100%;background:var(--accent,#c3ef87);transition:width .4s}
 .rd-req{display:flex;align-items:center;gap:12px;padding:12px 14px;border:1px solid var(--line,#ffffff1f);border-radius:14px;background:var(--card,#ffffff0a);margin-bottom:8px}.rd-req>div{flex:1;min-width:0}.rd-req small{display:block;color:var(--muted,#9a9aa5);font-size:12.5px}
 .rd-state{font:600 11.5px 'DM Sans';letter-spacing:.04em;text-transform:uppercase;padding:4px 9px;border-radius:999px;background:#ffffff14;white-space:nowrap}.rd-state.ok{background:color-mix(in srgb,var(--accent,#c3ef87) 28%,transparent)}
 .rd-pipe{border:1px solid var(--line,#ffffff1f);border-radius:16px;padding:14px 16px;margin-bottom:18px;background:var(--card,#ffffff0a);display:grid;gap:8px;font-size:13.5px}
 .rd-pipe h3{margin:0;font:600 15px 'Space Grotesk',sans-serif;display:flex;gap:10px;align-items:center}.rd-dot{width:9px;height:9px;border-radius:50%;background:#e66}.rd-dot.on{background:#6d6}
 .rd-pipe .rd-bar{margin:2px 0}.rd-pipe .warn{color:#f0b060}

 .rd-new{display:inline-block;font:600 11px 'DM Sans',sans-serif;letter-spacing:.04em;text-transform:uppercase;padding:3px 8px;border-radius:999px;background:color-mix(in srgb,var(--accent,#c3ef87) 28%,transparent);margin-right:6px}
 .rh-banner{display:flex;align-items:center;gap:6px;margin:0 0 14px;border:1px solid var(--line,#ffffff22);border-radius:14px;background:var(--card,#ffffff0a);color:var(--text,#f4f4f6);font:13.5px 'DM Sans',system-ui,sans-serif}
 .rh-banner button{font:inherit;color:inherit;background:none;border:0;cursor:pointer}
 .rh-banner .rh-open{flex:1;min-width:0;text-align:left;padding:11px 8px 11px 14px;min-height:44px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.rh-banner .rh-open b{color:var(--accent,#c3ef87);font-weight:600}
 .rh-banner .rh-x{flex:none;width:44px;height:44px;color:var(--muted,#9a9aa5)}
 @media (max-width:820px){.rd-top{padding-left:16px;padding-right:16px;gap:12px}.rd-tabs,.rd-body{padding-left:16px;padding-right:16px}.rd-grid{grid-template-columns:1fr}.rd-radar{width:52px;height:52px}.rd-title h2{font-size:19px}}
 @media (prefers-reduced-motion:reduce){.rd-root,.rd-bar i{transition:none}.rd-root.scanning .rd-radar::after{animation:none;opacity:.6}}
 `;
 let focusLane = '', root, bodyEl, titleP, tab = 'discover', built = false, isOpen = false, prevFocus = null, paintT = 0, pipeData, pipeAt = 0, pipeTimer = null, credits = new Map(), seedInput = '';
 function build() {
  if (built) return; built = true;
  const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
  root = document.createElement('div'); root.className = 'rd-root'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-label', 'Discovery Radar');
  root.innerHTML = `<div class="rd-top"><div class="rd-radar" aria-hidden="true"><i></i></div><div class="rd-title"><h2>Discovery Radar</h2><p></p></div><button class="rd-btn" data-act="rescan" type="button">Rescan</button><button class="rd-btn" data-act="close" type="button" aria-label="Close radar">✕</button></div>
  <div class="rd-tabs" role="tablist"><button class="rd-btn" role="tab" data-tab="discover" type="button">Discover</button><button class="rd-btn" role="tab" data-tab="requests" type="button">Requests &amp; pipeline</button></div><div class="rd-body" tabindex="-1"></div>`;
  document.body.appendChild(root);
  bodyEl = root.querySelector('.rd-body'); titleP = root.querySelector('.rd-title p');
  root.addEventListener('click', onClick);
  root.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches?.('.rd-empty input')) { seedInput = e.target.value; startManual(e.target.value); } });
  document.getElementById('discoveryDialog')?.addEventListener('close', () => paint());
 }
 const lanes = [['deeper', 'Deeper cuts', 'More from artists you already play'], ['new', 'New to you', 'Artists not in your library yet'], ['trail', 'Songwriter trail', 'Other songs by writers behind tracks you play']];
 function card(c) {
  const dis = !c.duration || !c.releases?.length, rel = c.releases?.[0];
  const meta = [c.duration ? fmt(c.duration) : 'Duration unknown', rel?.title ? rel.title + (rel.date ? ' · ' + rel.date : '') : 'No release metadata', ...(c.tags || []).slice(0, 2)].filter(Boolean).join(' · ');
  return `<div class="rd-card" data-id="${E(c.id)}"><div><strong>${E(c.title)}</strong><div class="rd-sub">${E(c.artist)}</div><div class="rd-sub">${E(meta)}</div></div>
  <ul class="rd-why">${c.reasons.map(r => '<li>' + E(r) + '</li>').join('')}</ul>${credits.has(c.id) ? '<div class="rd-cred">' + credits.get(c.id) + '</div>' : ''}
  <div class="rd-acts"><button class="rd-btn pri" data-act="request" ${dis ? 'disabled' : ''} type="button">⤓ Download</button><button class="rd-btn" data-act="credits" type="button">Credits</button><button class="rd-btn" data-act="seed" type="button">Seed from this</button><button class="rd-btn" data-act="dismiss" type="button">Not for me</button></div>
  ${dis ? '<div class="rd-note">Cannot request: MusicBrainz has no ' + (!c.duration ? 'exact duration' : 'release') + ' for this recording.</div>' : ''}</div>`;
 }
 function relCard(r) {
  const rec = r.rec, rel = rec?.releases?.[0];
  const meta = [r.type, r.date, rec?.duration ? fmt(rec.duration) : ''].filter(Boolean).join(' · ');
  return `<div class="rd-card" data-id="${E(r.id)}"><div><span class="rd-new">New · ${E(newAge(r.date))}</span><strong>${E(r.title)}</strong><div class="rd-sub">${E(r.artist)}</div><div class="rd-sub">${E(meta)}</div></div>
  <ul class="rd-why"><li>${E('New ' + String(r.type).toLowerCase() + ' by ' + r.artist + ', an artist you play')}</li></ul>${rec && credits.has(rec.id) ? '<div class="rd-cred">' + credits.get(rec.id) + '</div>' : ''}
  <div class="rd-acts"><button class="rd-btn pri" data-act="request" ${rec ? '' : 'disabled'} type="button">⤓ Download</button>${rec ? '<button class="rd-btn" data-act="credits" type="button">Credits</button>' : ''}<button class="rd-btn" data-act="seed" type="button">Seed from this</button><button class="rd-btn" data-act="dismiss" type="button">Not for me</button></div>
  ${rec ? '' : '<div class="rd-note">Cannot request yet: no exact recording with a duration and release was found for this title. Use Discovery to pick a specific track.</div>'}</div>`;
 }
 function paintDiscover() {
  const T = taste(), list = visible(), rels0 = visibleRels(), hasHist = T.artists.length > 0;
  let h = '';
  if (S.scanning) h += `<div class="rd-bar" role="progressbar" aria-valuemin="0" aria-valuemax="${S.total}" aria-valuenow="${S.done}"><i style="width:${S.total ? Math.round(100 * S.done / S.total) : 0}%"></i></div>`;
  if (S.seed) h += `<div class="rd-seed">Seeded on ${E(S.seed)} <button class="rd-btn" data-act="unseed" type="button" style="padding:3px 10px;min-height:0">Back to my taste</button></div>`;
  if (S.locked) return h + `<div class="rd-empty"><h3>Library locked</h3>Unlock your synced private library first. The Radar needs it to reach the public music metadata service. Nothing is scanned or sent while it is locked.</div>`;
  if (!list.length && !rels0.length && !S.scanning) {
   if (S.error) return h + `<div class="rd-empty"><h3>Scan incomplete</h3>${E(S.error)}<br><br><button class="rd-btn" data-act="rescan" type="button">Try again</button></div>`;
   if (!hasHist && !S.seed) {
    const top = window.AfterhoursDiscoveryAdapter?.topArtist?.() || '';
    return h + `<div class="rd-empty"><h3>The Radar learns from what you play</h3>There is no listening history on this device yet, so there is nothing to personalise from. Play a few songs, or search an artist by name to scan from them.<br><br><input type="text" placeholder="Artist name" aria-label="Artist to scan" value="${E(seedInput || top)}"><button class="rd-btn pri" data-act="manual" type="button">Scan this artist</button></div>`;
   }
   return h + `<div class="rd-empty"><h3>Nothing new found</h3>${S.at ? 'The last scan found no new recordings that are not already in your library or requests.' : 'No scan yet.'}<br><br><button class="rd-btn pri" data-act="rescan" type="button">Scan now</button></div>`;
  }
  const rels = visibleRels();
  if (rels.length) h += `<section class="rd-lane" data-lane="releases"><h3>New releases</h3><small>Recent releases by artists you play (MusicBrainz). Requests still need your exact-recording authorization.</small><div class="rd-grid">${rels.map(relCard).join('')}</div></section>`;
  for (const [id, name, sub] of lanes) {
   const items = list.filter(c => c.lane === id).slice(0, 12); if (!items.length) continue;
   h += `<section class="rd-lane"><h3>${name}</h3><small>${sub}</small><div class="rd-grid">${items.map(card).join('')}</div></section>`;
  }
  if (S.calls >= BUDGET && !S.scanning) h += `<p class="rd-note">Scan used its ${BUDGET}-request limit to stay polite to MusicBrainz.</p>`;
  return h;
 }
 function reqState(x) {
  const t = [...(typeof requestedRows !== 'undefined' ? requestedRows : []), ...(typeof tracks !== 'undefined' ? tracks : [])].find(t => N(t.title) === N(x.title) && N(t.artist) === N(x.artist) && playable(t));
  if (t) return { t, label: 'In library', ok: true, note: 'Now playable in your library' };
  if (x.licenseConfirmed) return { label: 'Authorized', note: 'Waiting for the library pipeline. Nothing is downloaded until it runs.' };
  return { label: 'Saved', note: 'Saved but not authorized. It will not be downloaded.' };
 }
 function pipeCard(d) {
  const at = ms(d.at), online = d.online !== false && at && Date.now() - at < 600000, bytes = (d.vaultBytes?.media || 0) + (d.vaultBytes?.stream || 0), gb = bytes / 1e9, pct = Math.min(100, gb / PIPE_LIMIT_GB * 100), arr = ms(d.lastArrivalAt);
  return `<div class="rd-pipe"><h3><span class="rd-dot ${online ? 'on' : ''}"></span>Library pipeline: ${online ? 'Online' : 'Offline'}</h3>
  <div>${at ? 'Last check-in ' + ago(at) : 'No check-in time'}${d.slskdConnected === false ? ' · download client disconnected' : ''}</div>
  <div>In progress: ${plural(Number(d.pending) || 0, 'pending item')}, ${Number(d.transferring) || 0} transferring</div>
  <div>${arr ? 'Last arrival ' + ago(arr) : 'No arrivals recorded yet'}</div>
  ${Number.isFinite(d.verifiedCloud) || Number.isFinite(d.requested) ? `<div>${Number.isFinite(d.verifiedCloud) ? d.verifiedCloud : '?'} verified in cloud${Number.isFinite(d.requested) ? ' of ' + d.requested + ' requested' : ''}</div>` : ''}
  ${bytes ? `<div class="rd-bar" aria-hidden="true"><i style="width:${pct}%"></i></div><div class="${gb > PIPE_WARN_GB ? 'warn' : ''}">Vault storage ${gb.toFixed(2)} GB of ${PIPE_LIMIT_GB} GB${gb > PIPE_WARN_GB ? ' — close to the limit' : ''}</div>` : ''}</div>`;
 }
 function paintRequests() {
  const rq = window.AfterhoursDiscovery?.requests?.() || [];
  let h = pipeData ? pipeCard(pipeData) : '';
  if (!rq.length) return h + `<div class="rd-empty"><h3>No requests yet</h3>Requests you authorize from the Radar or Discovery show up here with their real status.</div>`;
  return h + rq.slice().sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)).map(x => { const s = reqState(x); return `<div class="rd-req" data-rid="${E(x.id)}"><div><strong>${E(x.title)}</strong><small>${E(x.artist)}${x.album ? ' · ' + E(x.album) : ''} · ${E(s.note)}</small></div><span class="rd-state ${s.ok ? 'ok' : ''}">${s.label}</span>${s.t ? '<button class="rd-btn" data-act="play" type="button">Play</button>' : ''}</div>`; }).join('');
 }
 function paint() {
  if (!isOpen) return;
  const now = Date.now(); if (S.scanning && now - paintT < 350) { clearTimeout(paint.t); paint.t = setTimeout(paint, 360); return; } paintT = now;
  root.classList.toggle('scanning', S.scanning);
  root.querySelectorAll('[data-tab]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === tab)));
  const nr = (window.AfterhoursDiscovery?.requests?.() || []).length; root.querySelector('[data-tab=requests]').textContent = 'Requests & pipeline' + (nr ? ' (' + nr + ')' : '');
  root.querySelector('[data-act=rescan]').disabled = S.scanning;
  titleP.textContent = S.scanning ? `Scanning ${S.done}/${S.total} sources…` : S.locked ? 'Locked' : S.at ? `Scanned ${ago(S.at)} · ${plural(visible().length, 'new recording')} found from public MusicBrainz data` : 'Finds new music from your real listening';
  const y = bodyEl.scrollTop, focus = document.activeElement;
  if (focus && focus.matches?.('.rd-empty input')) return;
  bodyEl.innerHTML = tab === 'requests' ? paintRequests() : paintDiscover(); bodyEl.scrollTop = y;
  if (focusLane && tab === 'discover') { const el = bodyEl.querySelector('[data-lane=' + focusLane + ']'); if (el) { focusLane = ''; bodyEl.scrollTop = 0; el.scrollIntoView({ block: 'start' }); } }
 }
 async function refreshPipe() {
  if (!isOpen || tab !== 'requests') return;
  try { pipeData = (await stats()?.pipeline?.()) || null; } catch { pipeData = null; }
  pipeAt = Date.now(); paint();
 }
 function setTab(t) { tab = t; paint(); clearInterval(pipeTimer); if (t === 'requests') { refreshPipe(); pipeTimer = setInterval(refreshPipe, 60000); } }
 function startManual(name) { name = String(name || '').trim(); if (!name) return; seedInput = ''; scan({ force: true, seed: name }); }
 async function showCredits(c) {
  credits.set(c.id, 'Loading credits…'); paint();
  try {
   const d = await meta('credits', { recording: c.id });
   credits.set(c.id, d.writers?.length ? 'Written by ' + d.writers.map(w => E(w.name) + (w.role ? ' <span class="rd-note">(' + E(w.role) + ')</span>' : '')).join(', ') : 'No credits in MusicBrainz for this recording.');
  } catch (e) { credits.set(c.id, E(/unlock/i.test(e.message) ? 'Unlock your library to load credits.' : e.message || 'Credits unavailable.')); }
  paint();
 }
 function dismiss(c) {
  const f = feedback(), k = N(c.artist); f.artists[k] = { name: c.artist, n: (f.artists[k]?.n || 0) + 1 };
  for (const g of (c.tags || []).slice(0, 3)) f.tags[N(g)] = (f.tags[N(g)] || 0) + 1;
  f.ids = [...new Set([...f.ids, c.id])].slice(-300); putL(FB_KEY, f);
  const T = taste(), owned = ownedSets(); for (const x of S.cands) scoreCand(x, T, f, owned); S.cands.sort((a, b) => b.score - a.score); paint();
 }
 function onClick(e) {
  const tb = e.target.closest('[data-tab]'); if (tb) return setTab(tb.dataset.tab);
  const b = e.target.closest('[data-act]'); if (!b) return;
  const act = b.dataset.act, id = b.closest('[data-id]')?.dataset.id, c = id && S.cands.find(x => x.id === id), rl = id && S.rels.find(x => x.id === id);
  if (act === 'close') return close();
  if (act === 'rescan') return scan({ force: true, seed: null });
  if (act === 'unseed') return scan({ force: true, seed: null });
  if (act === 'manual') return startManual(bodyEl.querySelector('.rd-empty input')?.value);
  if (act === 'play') { const x = (window.AfterhoursDiscovery?.requests?.() || []).find(r => r.id === b.closest('[data-rid]')?.dataset.rid), s = x && reqState(x); if (s?.t) { playTrack(s.t); toast('Playing ' + s.t.title); } return; }
  if (rl && !c) {
   if (act === 'request') { if (!rl.rec) return; if (!window.AfterhoursDiscovery?.request) return toast('Discovery is not available here'); return window.AfterhoursDiscovery.request(rl.rec); }
   if (act === 'credits' && rl.rec) return showCredits(rl.rec);
   if (act === 'seed') return scan({ force: true, seed: rl.artist });
   if (act === 'dismiss') { const f = feedback(); f.ids = [...new Set([...f.ids, rl.id])].slice(-300); putL(FB_KEY, f); paint(); banner(); return; }
   return;
  }
  if (!c) return;
  if (act === 'request') { if (!window.AfterhoursDiscovery?.request) return toast('Discovery is not available here'); return window.AfterhoursDiscovery.request(c); }
  if (act === 'credits') return showCredits(c);
  if (act === 'seed') return scan({ force: true, seed: c.artist });
  if (act === 'dismiss') return dismiss(c);
 }
 const typing = e => { const t = e.target; return t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable); };
 function onKey(e) { if (e.key === 'Escape' && isOpen && !document.querySelector('dialog[open]')) { e.preventDefault(); close(); } }
 function open(opts) {
  build(); const o = typeof opts === 'string' ? { artist: opts } : opts || {};
  if (isOpen) { focusLane = o.lane || ''; if (o.tab) setTab(o.tab); else paint(); if (!o.artist) return; if (o.artist) scan({ force: true, seed: o.artist }); return; }
  isOpen = true; prevFocus = document.activeElement; loadCache(); tab = o.tab === 'requests' ? 'requests' : 'discover'; focusLane = o.lane || '';
  root.classList.add('on'); window.AfterhoursHub?.pushOverlay?.(root, null); document.addEventListener('keydown', onKey);
  setTab(tab); root.querySelector('[data-act=close]').focus();
  if (o.artist) scan({ force: true, seed: o.artist });
  else if (tab === 'discover' && (S.at ? Date.now() - S.at > DAY : taste().artists.length > 0)) scan({ force: true, seed: S.seed && S.at && Date.now() - S.at <= DAY ? S.seed : null });
 }
 function close() {
  if (!isOpen) return; isOpen = false; token++; clearInterval(pipeTimer); S.scanning = false; scanPromise = null;
  document.removeEventListener('keydown', onKey); root.classList.remove('on', 'scanning'); window.AfterhoursHub?.popOverlay?.(root);
  try { prevFocus?.focus?.(); } catch {}
 }
 /* ---------------- Library banner: quiet entry point when something is genuinely new ---------------- */
 function banner() {
  const host = document.getElementById('libraryListing'); if (!host) return;
  const rels = visibleRels(), sig = rels.map(r => r.id).sort().join(','), old = host.querySelector(':scope > .rh-banner');
  let dismissed = ''; try { dismissed = localStorage.getItem(BANNER_KEY) || ''; } catch {}
  const hide = !rels.length || (dismissed && sig.split(',').every(i => dismissed.split(',').includes(i)));
  if (hide) { old?.remove(); return; }
  const first = rels[0], text = rels.length === 1 ? `${E(first.title)} by ${E(first.artist)}` : `${E(first.title)} by ${E(first.artist)} and ${rels.length - 1} more`;
  if (old && old.dataset.sig === sig && host.firstElementChild === old) return;
  old?.remove();
  const b = document.createElement('div'); b.className = 'rh-banner'; b.dataset.sig = sig; b.setAttribute('role', 'region'); b.setAttribute('aria-label', 'New from artists you play');
  b.innerHTML = `<button class="rh-open" type="button"><b>New from artists you play</b> · ${text}</button><button class="rh-x" type="button" aria-label="Dismiss new releases">✕</button>`;
  b.querySelector('.rh-open').onclick = () => open({ lane: 'releases' });
  b.querySelector('.rh-x').onclick = () => { try { localStorage.setItem(BANNER_KEY, sig); } catch {} b.remove(); };
  host.prepend(b);
 }
 function initBanner() {
  const host = document.getElementById('libraryListing'); if (!host) return;
  const st = document.createElement('style'); st.textContent = css; // banner styles live in the shared sheet; build() adds it for the overlay
  if (!built) { document.head.appendChild(st); }
  loadRels(); banner();
  let t = 0; new MutationObserver(() => { clearTimeout(t); t = setTimeout(() => { if (!host.querySelector(':scope > .rh-banner') || host.firstElementChild?.className !== 'rh-banner') banner(); }, 120); }).observe(host, { childList: true });
  setTimeout(() => { refreshRelsQuiet().then(banner); }, 15000); setInterval(() => refreshRelsQuiet().then(banner), 3600000);
 }
 window.AfterhoursRadar = { releases: () => { loadRels(); return visibleRels().map(r => ({ ...r })); }, open, scan, candidates: () => { loadCache(); return visible().map(c => ({ ...c })); } };
 try { window.AfterhoursHub?.register({ id: 'radar', label: 'Discovery Radar', icon: '◎', hint: 'New music picked for you', order: 5, open: () => open() }); } catch {}
 if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initBanner); else initBanner();
 document.addEventListener('keydown', e => {
  if (isOpen || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || typing(e)) return;
  if ((e.key === 'r' || e.key === 'R') && !document.querySelector('dialog[open]') && !document.documentElement.classList.contains('hub-overlay-open')) { e.preventDefault(); open(); }
 });
})();
