'use strict';
// picked.js: “Picked for you” on the New songs page. Well-known songs you do not have: by artists that people who play your favourites also
// play (ListenBrainz), more by your favourites themselves, and recent hits from the charts in styles you play. You hear a preview and
// decide: nothing here downloads by itself. Worked out once a day, when you open the page.
(function (G) {
 const DAY = 864e5, N = s => String(s ?? '').normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]/gu, ''), text = v => typeof v === 'string' ? v.trim().slice(0, 300) : '', list = v => Array.isArray(v) ? v : v ? [v] : [];
 const ODD = /\b(?:karaoke|tribute|cover|instrumental|remix|mix|live|skit|intro|interlude|sped up|slowed|lullaby|acapella|a cappella|commentary|made famous|re-?recorded)\b/i;
 const web = v => { try { const u = new URL(v); return u.protocol === 'https:' ? u.href : ''; } catch { return ''; } };
 // The name without “(feat. …)”, “- Single Version” and the like: one song, however it is written.
 const bare = t => N(String(t ?? '').replace(/\s*[([][^)\]]*[)\]]/g, '').replace(/\s+-\s+.*$/, '')) || N(t);
 // Pure. Apple's answer for one artist: that artist's own songs, best known first, each once, the full version before the cleaned one.
 function songs(data, artist, lead = x => x) {
  const m = new Map(); for (const x of list(data?.results)) {
   if (x?.kind !== 'song' || !x.trackId || !x.trackName || N(lead(x.artistName)) !== N(artist) || ODD.test(x.trackName) || ODD.test(x.collectionName || '')) continue;
   const k = bare(x.trackName), r = { id: 'ap:' + x.trackId, kind: 'preview', title: text(x.trackName), by: text(x.artistName), album: text(x.collectionName), genre: text(x.primaryGenreName), art: web(text(x.artworkUrl100).replace(/\/\d+x\d+bb/, '/300x300bb')), url: web(x.previewUrl), link: web(x.trackViewUrl), price: '', clean: x.trackExplicitness === 'cleaned' };
   const had = m.get(k); if (!had) m.set(k, r); else if (had.clean && !r.clean) m.set(k, r);
  } return [...m.values()].map(({ clean, ...r }) => r);
 }
 // Pure. Charts: what came out in the last year and a half, in a style or by an artist you play. rows: trending.js chart(), with their dates.
 function hits(rows, T, E, now = Date.now()) {
  const seen = new Set(), liked = r => E.credits(r.by, T.known).map(a => T.am.get(N(a))?.score || 0);
  return rows.filter(r => r.date && now - r.date < 548 * DAY && r.date <= now + DAY && !ODD.test(r.title)).map(r => { const l = liked(r), g = E.genre(r.genre, T); return { ...r, fit: Math.min(0, ...l) < 0 ? 0 : Math.max(0, ...l) / T.maxA * 2 + g, rank: r.rank }; })
   .filter(r => r.fit >= .3).sort((a, b) => b.fit - b.rank / 200 - (a.fit - a.rank / 200)).filter(r => { const k = bare(r.title) + '|' + N(E.lead(r.by)); return !seen.has(k) && seen.add(k); });
 }
 // Pure. The three kinds in turn, no more than two songs by one artist, nothing you have or turned down.
 function mix(kinds, { have = () => false, no = {}, lead = x => x, limit = 24 } = {}) {
  const left = kinds.map(k => [...k]), out = [], seen = new Set(), per = new Map();
  while (out.length < limit && left.some(k => k.length)) for (const k of left) for (let r; (r = k.shift());) {
   const a = N(lead(r.by)), key = bare(r.title) + '|' + a; if (seen.has(key) || no[key] || (per.get(a) || 0) >= 2 || (no['|' + a] || 0) >= 2 || have(r)) continue;
   seen.add(key); per.set(a, (per.get(a) || 0) + 1); if (out.length < limit) out.push(r); break;
  } return out;
 }
 if (typeof module !== 'undefined' && module.exports) module.exports = { songs, hits, mix, bare };
 if (typeof window === 'undefined') return;
 const O = G.AfterhoursOutside, E = G.AfterhoursTasteEngine, TR = G.AfterhoursTrending; if (!O || !E || !TR?.card) return;
 const KEY = 'picked-v1', NO = 'picked-no-v1', wait = ms => new Promise(r => setTimeout(r, ms));
 let st = get(KEY, null), no = get(NO, {}), busy = false, tried = 0, failed = false; if (!Array.isArray(st?.kinds) || st.country !== O.country) st = { ids: st?.ids || {}, kinds: [], at: 0 }; if (!no || typeof no !== 'object') no = {};
 const have = r => { try { return !!(G.AfterhoursAcquire?.libraryTrack?.({ title: r.title, artist: r.by }) || G.AfterhoursFind?.have({ title: r.title, artist: r.by, album: r.album })); } catch { return false; } };
 const refuse = r => { const a = N(E.lead(r.by)); no[bare(r.title) + '|' + a] = 1; no['|' + a] = (no['|' + a] || 0) + 1; save(NO, no); document.querySelector('#outNow[open]')?.close(); O.close(); again(); };
 const rows = () => mix(st.kinds, { have, no, lead: E.lead }).map(r => ({ ...r, refuse: () => refuse(r) }));
 const again = () => { if (view === 'new') O.paint(); };
 // The artist's public number, then who else their listeners play.
 async function near(name) {
  const k = N(name); let id = st.ids[k]; if (!id) { const d = await G.AfterhoursStats.metadata('related', { artist: name }); id = d?.artist?.id; if (!/^[0-9a-f-]{36}$/.test(id || '')) return []; st.ids[k] = id; await wait(1250); }
  const l = list(await O.json('https://labs.api.listenbrainz.org/similar-artists/json?artist_mbids=' + id + '&algorithm=session_based_days_7500_session_300_contribution_5_threshold_10_limit_100_filter_True_skip_30')).filter(x => x?.name && x.score > 0).slice(0, 40), top = Math.max(1, ...l.map(x => x.score));
  return l.map(x => ({ name: text(x.name), match: x.score / top }));
 }
 const best = async name => songs(await O.json('https://itunes.apple.com/search?' + new URLSearchParams({ term: name, media: 'music', entity: 'song', attribute: 'artistTerm', country: O.country, limit: '40' })), name, E.lead);
 const charts = async c => { const f = await O.json(`https://itunes.apple.com/${c}/rss/topsongs/limit=100/json`), at = new Map(list(f?.feed?.entry).map(e => ['ap:' + e.id?.attributes?.['im:id'], Date.parse(e['im:releaseDate']?.label || '') || 0])); return TR.chart(f).map(r => ({ ...r, date: at.get(r.id) || 0 })); };
 async function refresh() {
  if (busy || document.hidden || Date.now() - st.at < DAY || Date.now() - tried < 6e5 || (globalThis.AfterhoursNetwork?.offline() ?? navigator.onLine === false)) return;
  const a = G.AfterhoursTasteAdapter, lib = a?.library?.() || []; if (!lib.length) return; busy = true; tried = Date.now(); failed = false;
  try {
   const T = E.build({ library: lib, journal: a.journal(), key: a.key, liked: a.favorite }), day = Math.floor(Date.now() / DAY), seeds = E.seeds(T.artists, 6, day).map(x => x.name), owned = new Set(tracks.map(t => N(E.lead(t.artist)))), lists = [], like = [], more = [];
   const got = await Promise.allSettled([...new Set(['us', O.country])].map(charts)), hot = hits(got.flatMap(x => x.status === 'fulfilled' ? x.value : []), T, E).slice(0, 20).map(r => ({ ...r, why: 'Recent hit' }));
   for (const s of seeds) try { lists.push({ seed: s, artists: await near(s) }); } catch {}
   const take = async (name, why, to) => { try { const l = (await best(name)).filter(r => !have(r)).slice(0, 3); to.push(l.map(r => ({ ...r, why }))); } catch {} await wait(900); };
   for (const x of E.neighbours(lists, T, { owned, limit: 8 })) await take(x.name, 'Like ' + x.seeds[0], like); for (const s of seeds.slice(0, 4)) await take(s, 'You play them', more);
   // one song of each artist first, then the second of each
   const turn = l => [0, 1, 2].flatMap(i => l.map(x => x[i]).filter(Boolean)), kinds = [turn(like), hot, turn(more)];
   if (kinds.some(k => k.length)) { st = { ids: st.ids, country: O.country, kinds, at: like.length ? Date.now() : Date.now() - DAY + 36e5 }; save(KEY, st); } else failed = true;
  } catch { failed = true; } finally { busy = false; again(); }
 }
 TR.source(rows);
 G.AfterhoursPicked = Object.freeze({
  refresh, rows, sign: () => [busy, failed, rows().map(r => [r.id, O.playing(r.id), O.on(r.id), TR.label(r)])],
  html: () => { const l = rows(); return '<section class="nw-picked" aria-labelledby="nwPicked"><h2 id="nwPicked">Picked for you</h2>' + (l.length ? '<div class="o-cards">' + l.map(r => TR.card(r, r.why)).join('') + '</div>' : '<p class="o-sub" role="status">' + (busy ? 'Looking for songs close to yours…' : failed ? 'Couldn’t look for songs right now. It tries again in a while.' : 'Play a few more songs and this fills up.') + '</p>') + '</section>'; },
  click: e => TR.click(e, rows()),
 });
})(typeof window === 'undefined' ? globalThis : window);
