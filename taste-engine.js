'use strict';
// taste-engine.js: what you like, worked out on this device from what you finish, skip, heart and mark More, Less or Hide.
// Pure functions shared by the Discovery Radar and Trending. Nothing here reaches the network.
(function (G) {
 const N = s => String(s ?? '').normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]/gu, ''), DAY = 864e5, num = v => Math.max(0, Number(v) || 0);
 const FEAT = /\s*(?:;|\(?\bfeat(?:\.|uring\b|\b)|\(?\bft(?:\.|\b))\s*/i, JOIN = /\s*(?:,|&|\s[x×]\s)\s*/i;
 // Tags that say where, when or who, not how it sounds.
 const VAGUE = /^(\d{2,4}s?|music|songs?|favou?rites?|seenlive|awesome|english|hindi|american|british|indian|usa?|uk|india|malevocalists?|femalevocalists?|spotify|albums?ihave|fixmetags?|unknown|other)$/;
 // “A feat. B” is two people; “Tyler, The Creator” is one. A comma or “&” splits only when a part is known by itself, or three or more are named.
 function credits(name, known) {
  return String(name ?? '').split(FEAT).map(s => s.replace(/[()[\]]+$/, '').trim()).filter(Boolean).flatMap(s => { const p = s.split(JOIN).filter(Boolean); return p.length > 2 || p.length === 2 && p.some(x => known?.has(N(x))) ? p : [s]; });
 }
 const lead = s => String(s ?? '').split(FEAT)[0].split(JOIN)[0] || '';
 const EDITION = /\s*[([][^)\]]*\b(?:remaster(?:ed)?|version|edit|mono|stereo|deluxe|explicit|from|feat\.?|ft\.?)\b[^)\]]*[)\]]|\s+-\s+(?:.*\bremaster(?:ed)?\b.*|single version|radio edit)$/gi;
 // The same song under another edition's name is still the same song.
 const songKey = (title, artist) => (N(String(title ?? '').replace(EDITION, '')) || N(title)) + '|' + N(lead(artist));
 // One song: finishing it counts most, repeats count less and less, old love fades to a third, and skipping it again and again counts against it.
 function love(r, { liked = false, said = '', now = Date.now() } = {}) {
  const n = num(r?.count), c = Math.min(n, num(r?.completions)), s = Math.min(n, num(r?.skips)), share = n ? s / n : 0;
  const age = r?.last ? Math.max(0, now - r.last) / DAY : Infinity;
  let v = Math.sqrt(c + .4 * Math.max(0, n - c - s)) * (1 - .5 * share) * (.35 + .65 * Math.pow(.5, age / 60));
  if (s >= 2 && s > c) v -= 1.2 * Math.sqrt(s) * share;
  return v + (liked ? 1.5 : 0) + ({ more: 2.5, less: -2.5, hide: -3 }[said] || 0);
 }
 function build({ library = [], journal = {}, key = t => t.id, liked = () => false, requests = [], now = Date.now() } = {}) {
  const plays = journal.tracks || {}, said = journal.tasteFeedback || {}, byKey = new Map(library.map(t => [key(t), t])), am = new Map(), tagW = new Map(), writerW = new Map();
  const known = new Set([...library, ...Object.values(plays)].map(x => N(x?.artist)).filter(Boolean));
  const put = (m, name, w) => { const k = N(name); if (!k || !w) return; const x = m.get(k) || { key: k, name, w: 0 }; x.w += w; m.set(k, x); };
  const person = (name, w, r = {}, fav = 0) => { const k = N(name); if (!k) return; const a = am.get(k) || { key: k, name, plays: 0, comp: 0, skips: 0, favs: 0, score: 0 }; a.score += w; a.plays += num(r.count); a.comp += num(r.completions); a.skips += num(r.skips); a.favs += fav; am.set(k, a); };
  for (const k of new Set([...byKey.keys(), ...Object.keys(plays), ...Object.keys(said)])) {
   const t = byKey.get(k), r = plays[k], fav = !!t && !!liked(t), w = love(r, { liked: fav, said: said[k]?.value, now });
   if (!w && !num(r?.count)) continue;
   credits(t?.artist || r?.artist, known).forEach((n, i) => person(n, i ? w / 2 : w, r, fav ? 1 : 0));
   for (const g of new Set(t?.vault?.features?.tags || [])) if (!VAGUE.test(N(g))) put(tagW, g, w);
   for (const x of new Set((t?.vault?.features?.writers || []).map(x => x?.name))) put(writerW, x, w);
  }
  const asked = new Map(); // songs you asked for: a small vote each, at most two for one artist
  for (const x of requests) { const n = lead(x?.artist), k = N(n), c = asked.get(k) || 0; if (k && c < 2) { asked.set(k, c + 1); person(credits(x.artist, known)[0], .75); } }
  const best = m => [...m.values()].filter(x => x.w > 0).sort((a, b) => b.w - a.w || a.key.localeCompare(b.key));
  const artists = [...am.values()].filter(a => a.score > 0).sort((a, b) => b.score - a.score || a.key.localeCompare(b.key)), tags = best(tagW), writers = best(writerW).filter(x => !/^(traditional|unknown|anonymous|publicdomain)$/.test(x.key));
  return { artists, tags, writers, am, known, badTags: new Map([...tagW.values()].filter(x => x.w < 0).map(x => [x.key, -x.w])), tagKeys: new Map(tags.map(x => [x.key, x.w])), writerKeys: new Map(writers.map(x => [x.key, x.w])), maxA: artists[0]?.score || 1, maxT: tags[0]?.w || 1, maxW: writers[0]?.w || 1 };
 }
 // Whom to look from today: your very favourites every time, and a different few of the others each day.
 function seeds(artists, n, day = 0) {
  const top = artists.slice(0, Math.ceil(n / 2)), rest = artists.slice(top.length, top.length + 12), out = [...top];
  for (let i = 0; out.length < n && i < rest.length; i++) out.push(rest[(day * (n - top.length) + i) % rest.length]);
  return out;
 }
 // lists: [{seed, artists: [{name, match 0..1}]}]. An artist near several of your favourites beats one that is near a single one.
 function neighbours(lists, T, { owned = new Set(), dismissed = {}, tried = {}, now = Date.now(), limit = 6 } = {}) {
  const m = new Map();
  for (const { seed, artists } of lists) for (const x of artists || []) {
   const k = N(x?.name); if (!k || owned.has(k) || dismissed[k] || (T.am.get(k)?.score || 0) < 0) continue;
   const v = m.get(k) || { key: k, name: x.name, score: 0, match: 0, seeds: [] }, match = Math.min(1, Math.max(0, Number(x.match) || 0));
   v.score += match * (.3 + .7 * Math.max(0, T.am.get(N(seed))?.score || 0) / T.maxA); v.match = Math.max(v.match, match); v.seeds.push(seed); m.set(k, v);
  }
  for (const v of m.values()) if (now - (tried[v.key] || 0) < 14 * DAY) v.score *= .4; // shown lately: let others have a turn
  return [...m.values()].sort((a, b) => b.score - a.score || a.key.localeCompare(b.key)).slice(0, limit);
 }
 const PRIOR = { similar: 1, deeper: 1, writer: .9, related: .6, tag: .5 };
 // How well a song you do not have fits you. 0 or less: do not show it.
 function fit(c, T, { artists = {}, tags = {}, isNew = false } = {}) {
  const share = (m, k, max) => Math.max(0, m.get(k) || 0) / max, who = credits(c.artist, T.known).map(N), fans = s => Math.max(0, T.am.get(N(s))?.score || 0) / T.maxA;
  const keys = [...new Set((c.tags || []).map(N))], hits = keys.filter(k => T.tagKeys.has(k)); let best = 0;
  for (const s of c.sources) {
   const aff = s.seeded ? 1 : s.type === 'similar' ? (.5 + .5 * (s.match || 0)) * (.4 + .6 * Math.max(...[s.seed, ...s.seeds || []].map(fans))) : s.type === 'writer' ? .4 + .6 * share(T.writerKeys, N(s.writer), T.maxW) : s.type === 'tag' ? .4 + .6 * share(T.tagKeys, N(s.tag), T.maxT) : .4 + .6 * fans(s.seed);
   best = Math.max(best, (PRIOR[s.type] || .5) * aff * 10);
  }
  // One shared tag, and no person you know behind it, is a coincidence.
  if (T.tags.length >= 3 && hits.length < 2 && c.sources.every(s => s.type === 'tag')) return 0;
  let v = best + (c.sources.length - 1) + Math.min(6, hits.reduce((n, k) => n + 2 * share(T.tagKeys, k, T.maxT), 0)) + (isNew ? 1.5 : 0) + Math.min(1.5, .4 * Math.log2(1 + num(c.releaseCount)));
  for (const k of who) { v -= Math.min(10, 6 * (artists[k]?.n || 0)); v -= Math.min(10, 4 * Math.max(0, -(T.am.get(k)?.score || 0))); }
  // “Not for me” on one song must not turn you away from a style you love.
  for (const k of keys) v -= Math.min(4, 1.5 * (tags[k] || 0)) * (1 - share(T.tagKeys, k, T.maxT)) + Math.min(3, T.badTags.get(k) || 0);
  return Math.round(v * 100) / 100;
 }
 // Best first, with no more than a few from one artist.
 function varied(list, n, per = 2) { const c = new Map(); return list.filter(x => { const k = N(lead(x.artist)), i = c.get(k) || 0; c.set(k, i + 1); return i < per; }).slice(0, n); }
 // How much a genre name such as “Indie Pop” is yours, 0 to 1.
 function genre(name, T) { const k = N(name); if (!k) return 0; let v = 0; for (const [g, w] of T.tagKeys) if (g === k) v = Math.max(v, w / T.maxT); else if (k.length > 2 && g.length > 2 && (g.includes(k) || k.includes(g))) v = Math.max(v, .6 * w / T.maxT); return v; }
 const api = { N, credits, lead, songKey, love, build, seeds, neighbours, fit, varied, genre };
 if (typeof module !== 'undefined' && module.exports) module.exports = api; else G.AfterhoursTasteEngine = Object.freeze(api);
})(typeof window === 'undefined' ? globalThis : window);
