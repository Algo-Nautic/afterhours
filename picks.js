'use strict';
// picks.js: one ranker for the songs you have. Home, the mixes, the DJ and Flow all ask it the same question:
// “if this song came on now, would you let it play to the end?” Worked out on this device from your own plays.
// Each level leans on the one above it until it has evidence of its own: all your plays → how songs that sound or are tagged
// like it did → the artist → the song itself. So one unlucky skip says little, and a song never played still gets a fair guess.
(function (G) {
 const N = s => String(s ?? '').normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]/gu, ''), DAY = 864e5, num = v => Math.max(0, Number(v) || 0);
 const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), HALF = 45 * DAY, FLICK = 15000;
 // How much an observation is trusted against the level above it.
 const K = { artist: 3, sound: 4, tag: 4, song: 2, hour: 6 };
 // What one play says: 1 finished, 0 skipped early, between them how far you got. null: says nothing (still playing, or no length known).
 function outcome(e) {
  if (e?.completed) return 1; if (e?.earlySkip) return 0;
  const d = num(e?.duration), s = num(e?.listenedSeconds); return d && e?.endedAt ? clamp(s / d, .1, .9) : null;
 }
 const people = s => String(s ?? '').split(/\s*(?:,|;|&|\bfeat(?:\.|uring\b|\b)|\bft(?:\.|\b))\s*/i).map(N).filter(Boolean);
 const hourOf = e => Number.isInteger(e.localHour) && e.localHour >= 0 && e.localHour < 24 ? e.localHour : new Date(e.startedAt).getHours();
 const apart = (a, b) => { const d = Math.abs(a - b); return Math.min(d, 24 - d); };
 // How alike two measured songs sound, 0 to 1. Only real measurements are ever passed in.
 // Plain arithmetic on purpose: a library is compared with your last plays, some hundred thousand pairs, while a song may be starting.
 const SOUND = [['energy', 14], ['valence', 7], ['brightness', 7], ['danceability', 5]];
 const shape = f => { const v = new Float64Array(5); for (let i = 0; i < 4; i++) v[i] = Number.isFinite(f[SOUND[i][0]]) ? f[SOUND[i][0]] : NaN; v[4] = f.bpm > 0 ? Math.log2(f.bpm) : NaN; return v; };
 function near(a, b) {
  let d = 0, x; for (let i = 0; i < 4; i++) { x = a[i] - b[i]; if (x === x) d += SOUND[i][1] * x * x; }
  x = Math.abs(a[4] - b[4]); if (x === x) { x = Math.min(x, Math.abs(x - 1)); d += 6 * x * x; } // half or double time is the same pace
  return Math.exp(-d);
 }
 const alike = (a, b) => near(shape(a), shape(b));
 const mean = (sum, w, prior, k) => (sum + k * prior) / (w + k);
 const into = (m, k, y, w) => { const c = m.get(k) || [0, 0]; c[0] += w * y; c[1] += w; m.set(k, c); };
 // feature(t): measured sound or null. liked(t): a heart. Nothing here reaches the network.
 function model({ library = [], journal = {}, key = t => t.id, feature = () => null, liked = () => false, now = Date.now(), hour = new Date(now).getHours() } = {}) {
  const byKey = new Map(library.map(t => [key(t), t])), tracks = journal?.tracks || {}, said = journal?.tasteFeedback || {};
  const feats = new Map(); const sound = t => { const k = key(t); if (!feats.has(k)) { let f = null; try { f = feature(t); f = f ? shape(f) : null; } catch { f = null; } feats.set(k, f); } return feats.get(k); };
  const all = [0, 0], artist = new Map(), tag = new Map(), song = new Map(), when = new Map(), heard = [], seen = new Map();
  const learn = (k, name, y, w, e) => {
   const t = byKey.get(k); all[0] += w * y; all[1] += w; into(song, k, y, w);
   for (const a of new Set(people(name || t?.artist))) { into(artist, a, y, w); if (e) { const c = 1 - apart(hourOf(e), hour) / 4; if (c > 0) into(when, a, y, w * c); } }
   if (t) { for (const g of new Set((t.vault?.features?.tags || []).map(N))) if (g) into(tag, g, y, w); const f = sound(t); if (f) heard.push([f, y, w]); }
  };
  // Skip after skip within seconds is looking for a song, not turning each of them down: those count a quarter.
  const events = (Array.isArray(journal?.events) ? journal.events : []).filter(e => e?.trackKey && e.startedAt > 0 && e.startedAt <= now).sort((a, b) => a.startedAt - b.startedAt);
  for (let i = 0; i < events.length; i++) {
   const e = events[i], b = events[i - 1], y = outcome(e); if (y === null) continue;
   const flick = e.earlySkip && b?.earlySkip && e.startedAt - b.startedAt < FLICK ? .25 : 1;
   const s = seen.get(e.trackKey) || { c: 0, s: 0 }; if (e.completed) s.c++; else if (e.earlySkip) s.s++; seen.set(e.trackKey, s);
   learn(e.trackKey, e.artist, y, flick * .5 ** ((now - e.startedAt) / HALF), e);
  }
  // The play log is limited in length; totals also hold what has already left it.
  for (const [k, r] of Object.entries(tracks)) {
   const s = seen.get(k) || { c: 0, s: 0 }, w = .5 ** (Math.max(0, now - num(r?.last)) / HALF), c = Math.min(20, num(r?.completions) - s.c), x = Math.min(20, num(r?.skips) - s.s);
   if (c > 0) learn(k, r.artist, 1, c * w); if (x > 0) learn(k, r.artist, 0, x * w);
  }
  heard.splice(0, heard.length - 300); // the latest say enough, and a large library stays quick
  const base = mean(all[0], all[1], .5, 4), made = new Map();
  // The chance that you let it play, and where that guess comes from.
  function chance(t) {
   const k = key(t); if (made.has(k)) return made.get(k);
   const f = sound(t), from = []; let p = base;
   if (f && heard.length >= 8) { let s = 0, w = 0; for (const [g, y, v] of heard) { const a = near(f, g) * v; s += a * y; w += a; } p = mean(s, w, p, K.sound); from.push(['sound', p - base, w]); }
   const gs = [...new Set((t.vault?.features?.tags || []).map(N))].map(g => tag.get(g)).filter(Boolean);
   if (gs.length) { const q = gs.reduce((n, c) => n + mean(c[0], c[1], p, K.tag), 0) / gs.length; from.push(['tag', q - base, gs.length]); p = q; }
   const as = [...new Set(people(t.artist))].map(a => [a, artist.get(a)]).filter(x => x[1]);
   if (as.length) {
    const was = p; p = as.reduce((n, [, c]) => n + mean(c[0], c[1], was, K.artist), 0) / as.length; from.push(['artist', p - base, as[0][1][1]]);
    const hs = as.map(([a]) => when.get(a)).filter(Boolean); if (hs.length) { const q = hs.reduce((n, c) => n + mean(c[0], c[1], p, K.hour), 0) / hs.length; from.push(['hour', q - p, hs[0][1]]); p = q; }
   }
   const own = song.get(k); if (own) { p = mean(own[0], own[1], p, K.song); from.push(['song', p - base, own[1]]); }
   const out = { p: clamp(p, .01, .99), from, base }; made.set(k, out); return out;
  }
  return { chance, base, tracks, said, now, key, liked, sound, plays: all[1], artistChance: a => { const c = artist.get(N(a)); return c ? mean(c[0], c[1], base, K.artist) : base; } };
 }
 // The chance, then what a good host would add: hearts, More and Less, a rest after a play, and some air for songs not heard yet.
 const MODES = { balanced: { fresh: .05, old: .05 }, explore: { fresh: .45, old: 0 }, rediscover: { fresh: -.4, old: .35 }, loved: { fresh: -.5, old: 0, heart: .25, own: .25 } };
 function score(M, t, mode = 'balanced') {
  const k = M.key(t), say = M.said[k]?.value; if (say === 'hide') return null;
  const m = MODES[mode] || MODES.balanced, r = M.tracks[k] || {}, n = num(r.count), days = r.last ? Math.max(0, M.now - num(r.last)) / DAY : Infinity, c = M.chance(t), heart = !!M.liked(t);
  let s = c.p + (heart ? .1 + (m.heart || 0) : 0) + (say === 'more' ? .35 : say === 'less' ? -.35 : 0);
  if (!n) s += m.fresh; else {
   s -= .35 * .5 ** (days / .5); // heard a moment ago: not again yet
   if (days > 14) s += m.old * Math.min(1, days / 45);
   if (m.own) s += m.own * Math.min(1, num(r.completions) / 4);
   if (mode === 'explore') s -= Math.min(.3, n * .05);
  }
  return { s, p: c.p, why: reason(M, t, c, { n, days, heart, say }) };
 }
 // Only what really moved the guess is named.
 function reason(M, t, c, { n, days, heart, say }) {
  if (say === 'more') return 'You asked for more like this'; if (say === 'less') return 'You asked for less like this';
  const r = M.tracks[M.key(t)] || {}, up = Object.fromEntries(c.from.filter(x => x[1] > .03 && x[2] >= .5).map(x => [x[0], x[1]]));
  if (num(r.skips) >= 2 && num(r.skips) > num(r.completions)) return 'Lower priority after skips';
  if (heart) return days > 14 && n ? 'A favorite you have not played lately' : 'One of your favorites';
  if (up.song && num(r.completions) >= 2) return 'You finish it ' + Math.min(num(r.completions), n) + ' of ' + n + ' times';
  if (up.hour) return 'You finish this artist around this time';
  if (up.artist) return 'You usually finish ' + t.artist;
  if (up.sound) return 'Sounds like songs you finish';
  if (up.tag) return 'Close to styles you finish';
  return !n ? 'Not played yet' : days > 14 ? 'Not played recently' : 'From your library';
 }
 // Best first. Each further song of the same artist has to be that much better, so a list never belongs to one of them.
 function rank(M, songs, { mode = 'balanced', limit = 12, skip = null, jitter = 0, random = Math.random, bonus = () => 0 } = {}) {
  const seen = new Set(), rows = [], out = [], used = new Map();
  for (const t of songs) { const id = M.key(t); if (!id || seen.has(id) || id === skip) continue; seen.add(id); const r = score(M, t, mode); if (r) rows.push({ t, id, ...r, score: r.s + bonus(t) + (jitter ? (random() - .5) * jitter : 0), a: N(t.artist), who: people(t.artist) }); }
  rows.sort((x, y) => y.score - x.score || (x.id < y.id ? -1 : 1));
  while (out.length < limit && rows.length) {
   let at = 0, best = -Infinity;
   for (let i = 0; i < rows.length; i++) { if (rows[i].score <= best) break; const v = rows[i].score - .12 * Math.max(0, ...rows[i].who.map(a => used.get(a) || 0)); if (v > best) { best = v; at = i; } }
   const r = rows.splice(at, 1)[0]; for (const a of r.who) used.set(a, (used.get(a) || 0) + 1); out.push(r);
  }
  return out;
 }
 // How well a scorer tells songs you finished from songs you skipped: replays your plays in order, each guess made only from what came
 // before it. .5 is a coin, 1 is perfect. score(journalSoFar, song, event) gives a number.
 function replay({ library, journal, key = t => t.id, score: f, from = 20 }) {
  const byKey = new Map(library.map(t => [key(t), t])), evs = (journal?.events || []).filter(e => e?.trackKey && e.startedAt).sort((a, b) => a.startedAt - b.startedAt), tracks = {}, past = [], yes = [], no = [];
  for (const e of evs) {
   const t = byKey.get(e.trackKey);
   if (past.length >= from && t && (e.completed || e.earlySkip)) { const v = f({ tracks, events: past, tasteFeedback: {} }, t, e); if (Number.isFinite(v)) (e.completed ? yes : no).push(v); }
   past.push(e); const r = tracks[e.trackKey] ||= { artist: e.artist, count: 0, completions: 0, skips: 0, listenedSeconds: 0, last: 0 }; r.count++; r.listenedSeconds += num(e.listenedSeconds); r.last = e.startedAt; if (e.completed) r.completions++; if (e.earlySkip) r.skips++;
  }
  let w = 0; for (const a of yes) for (const b of no) w += a > b ? 1 : a === b ? .5 : 0;
  return { auc: yes.length && no.length ? w / (yes.length * no.length) : null, finished: yes.length, skipped: no.length };
 }
 const api = { model, score, rank, replay, outcome, alike };
 if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
 const feature = t => { const S = G.AfterhoursSonic; return S?.isReal?.(t) ? S.features(t) : null; };
 // Everyone who asks shares one model. It is made again when a play ends, the library or your feedback changes, or ten minutes pass.
 let kept = null, sig = '';
 function now() {
  const a = G.AfterhoursTasteAdapter; if (!a) return null; const library = a.library(), journal = a.journal() || {}, ev = journal.events || [], ended = ev.reduce((n, e) => n + (e?.endedAt ? 1 : 0), 0);
  const s = [library.length, ev.length, ended, JSON.stringify(journal.tasteFeedback || {}), Math.floor(Date.now() / 6e5)].join('|');
  if (s !== sig || !kept) { kept = model({ library, journal, key: a.key, feature, liked: a.favorite }); sig = s; } return kept;
 }
 G.AfterhoursPicks = Object.freeze({ ...api, feature, now });
})(typeof window === 'undefined' ? globalThis : window);
