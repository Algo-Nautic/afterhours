'use strict';
// song-video.js: the music video of the song that is on, without sound, moving where its cover is. Apple's public catalogue has a
// 30-second piece of many official videos; it is repeated while the song plays. Nothing here touches the song's audio element.
//  - asked for only while the cover can be seen and the song has already been heard for a moment, so it never delays the sound;
//  - the same recording comes first; without one, another version of the song by the same artist does, because the video is silent.
//    Another artist's song of the same name is never shown;
//  - a switch on the cover turns it off and on; off, nothing is asked. Until you choose, it stays off with Reduce Motion or Save Data.
(function (G) {
 const fold = s => String(s ?? '').normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
 const FEAT = /\b(?:feat\.?|ft\.|featuring|with)\s+([^()[\]]+)/i;
 const names = s => String(s ?? '').split(/\s*(?:,|;|&|\/|\bfeat\.?|\bft\.|\bfeaturing\b|\band\b|\bx\b)\s*/i).map(fold).filter(Boolean);
 // Pure. A title without what stands in brackets or after a dash: "Song (From “Film”) - Remastered 2011" is "Song".
 const plain = s => { const t = String(s ?? '').replace(/\s*[([][^)\]]*[)\]]/g, '').replace(/\s+[-–—]\s+.*$/, '').trim(); return t || String(s ?? '').trim(); };
 // Pure. What makes it another recording, looked for only outside the name itself, so "Live Forever" is not a live version.
 const KINDS = /\b(remix|mix|live|acoustic|cover|karaoke|instrumental|unplugged|reprise|slowed|sped|lo-?fi|demo|mashup)\b/gi;
 const kinds = s => { const all = String(s ?? ''), extra = (all.match(/[([][^)\]]*[)\]]/g) || []).join(' ') + ' ' + (/\s[-–—]\s+(.*)$/.exec(all)?.[1] || ''); return [...new Set((extra.match(KINDS) || []).map(fold))].sort().join(); };
 // Pure. Only Apple's own video servers.
 const clip = u => { try { const x = new URL(u); return x.protocol === 'https:' && !x.username && !x.port && /(^|\.)(itunes\.apple|mzstatic)\.com$/.test(x.hostname) ? x.href : ''; } catch { return ''; } };
 // Pure. The address of this song's video among Apple's answers, or ''. Of several, the one closest in length.
 function pick(results, t) {
  const title = fold(plain(t?.title)), full = fold(t?.title), by = new Set([...names(t?.artist), ...names(FEAT.exec(t?.title || '')?.[1])]); if (!title || !by.size) return '';
  const far = r => t.duration > 0 && r.trackTimeMillis > 0 ? Math.abs(r.trackTimeMillis / 1000 - t.duration) : 999;
  const same = r => +(kinds(r.trackName) === kinds(t.title));
  return (Array.isArray(results) ? results : []).filter(r => r?.kind === 'music-video' && clip(r.previewUrl) && (fold(plain(r.trackName)) === title || fold(r.trackName) === full) && names(r.artistName).some(n => by.has(n))).sort((a, b) => same(b) - same(a) || far(a) - far(b)).map(r => clip(r.previewUrl))[0] || '';
 }
 // Pure. For the full-screen visuals: another video by an artist of the song, always the same one for the same song. {url, of: its name}
 function other(results, t) {
  const by = names(t?.artist), all = by.length ? (Array.isArray(results) ? results : []).filter(r => r?.kind === 'music-video' && clip(r.previewUrl) && r.trackName && names(r.artistName).some(n => by.includes(n))) : [];
  if (!all.length) return null; let h = 0; for (const c of fold(t.title)) h = (h * 31 + c.codePointAt(0)) % 9973; const r = all[h % all.length]; return { url: clip(r.previewUrl), of: String(r.trackName).slice(0, 120) };
 }
 const ask = (t, country) => 'https://itunes.apple.com/search?' + new URLSearchParams({ term: (String(t.artist).split(/\s*[,;&]\s*/)[0] + ' ' + plain(t.title)).slice(0, 150), entity: 'musicVideo', limit: '25', country });
 // Pure. Black bars that are part of one picture of a film, as a share of its height (or width). light: 0-255, each row's average (or
 // column's). A real bar is black, ends sharply and is the same on both sides; anything else, or more than a fifth, is a dark scene.
 function bars(light) {
  const side = l => { let n = 0; while (n < l.length && l[n] <= 10) n++; return n && l[n + 1] >= l[n - 1] + 8 ? n : 0; }, a = side([...light]), b = side([...light].reverse()), n = Math.max(a, b) / (light.length || 1);
  return a && b && Math.abs(a - b) <= 1 && n <= .2 ? n : 0;
 }
 // Pure. Some films change shape from scene to scene: the largest bar that was there at least three times and in a fifth of what was seen counts.
 const steady = seen => [...seen].sort((a, b) => b - a)[Math.max(2, Math.floor(seen.length / 5))] || 0;
 // Pure. The size a film of w×h gets so that all of its picture, without its bars (x at each side, y above and below), fits in W×H.
 const fit = (W, H, w, h, x, y) => { const s = Math.min(W / (w * (1 - 2 * x)), H / (h * (1 - 2 * y))); return { w: w * s, h: h * s, seen: { w: w * s * (1 - 2 * x), h: h * s * (1 - 2 * y) } }; };
 // Pure. Whom to look up: the name as it stands (a band may have an "&" in it), then the first two people in it.
 const people = s => [...new Set([String(s ?? '').trim(), ...String(s ?? '').split(/\s*(?:,|;|&|\/|\bfeat\.?|\bft\.|\bfeaturing\b|\band\b|\bx\b)\s*/i).slice(0, 2)])].filter(Boolean);
 if (typeof module !== 'undefined' && module.exports) module.exports = { people, plain, kinds, names, clip, pick, other, ask, bars, steady, fit };
 if (typeof window === 'undefined') return;

 const D = document, now = D.getElementById('nowArt'), O = G.AfterhoursOutside; if (!now || !O) return;
 const KEY = 'song-video-v1', WANT = 'song-video-on', DAY = 864e5, KEEP = 400, still = matchMedia('(prefers-reduced-motion:reduce)');
 const offline = () => G.AfterhoursNetwork?.offline() ?? navigator.onLine === false;
 const wanted = () => { const w = get(WANT, null); return typeof w === 'boolean' ? w : !still.matches && !navigator.connection?.saveData; };

 // ---------- which video ----------
 // song → [address or '', when, another video by the artist or null]. A "nothing" without the last mark is from an older way of looking and is asked again.
 // What was not found is asked again after two weeks.
 const known = t => { const k = get(KEY, {})?.[t.id]; return Array.isArray(k) && (k[0] || k[3] === 1) && Date.now() - k[1] < (k[0] ? 30 : 14) * DAY ? k[0] && clip(k[0]) : null; };
 function keep(t, url, more = null) { const all = get(KEY, {}) || {}; delete all[t.id]; if (url !== null) all[t.id] = [url, Date.now(), more, 1]; for (const k of Object.keys(all).slice(0, -KEEP)) delete all[k]; save(KEY, all); }
 // Asked by the cover and by the full-screen visuals (void.js), often for the same song at once: one question to Apple for both.
 const going = new Map();
 function find(t) { let p = going.get(t.id); if (!p) { p = look(t).finally(() => going.delete(t.id)); going.set(t.id, p); } return p; }
 // Apple's search answers only a few questions a minute and then refuses for a good while. So the artist is looked up instead: one question
 // brings all their videos, also those the search leaves out, and the browser keeps the answer for a day. Wikidata knows Apple's number of an artist.
 const WHO = 'song-video-artists-v1', REST = 'song-video-rest', lists = new Map();
 async function numbers(t) {
  const who = people(t.artist), all = get(WHO, {}) || {}, missing = who.filter(n => !(Array.isArray(all[fold(n)]) && Date.now() - all[fold(n)][1] < (all[fold(n)][0].length ? 180 : 14) * DAY));
  if (missing.length) {
   const q = 'SELECT ?n ?id ?k WHERE { VALUES ?n { ' + missing.map(n => JSON.stringify(n)).map(n => n + '@en ' + n + '@mul').join(' ') + ' } ?a rdfs:label ?n; wdt:P2850 ?id; wikibase:sitelinks ?k } ORDER BY DESC(?k) LIMIT 30';
   const rows = (await O.json('https://query.wikidata.org/sparql?' + new URLSearchParams({ format: 'json', query: q })))?.results?.bindings || [];
   for (const n of missing) { delete all[fold(n)]; all[fold(n)] = [[...new Set(rows.filter(b => fold(b.n?.value) === fold(n) && /^\d{1,15}$/.test(b.id?.value || '')).map(b => b.id.value))].slice(0, 2), Date.now()]; }
   for (const k of Object.keys(all).slice(0, -KEEP)) delete all[k]; save(WHO, all);
  }
  return [...new Set(who.flatMap(n => all[fold(n)]?.[0] || []))].slice(0, 4);
 }
 function videos(id) { // kept only while it is good, and only for the last few artists
  let p = lists.get(id); if (!p) { p = O.json('https://itunes.apple.com/lookup?' + new URLSearchParams({ id, entity: 'musicVideo', limit: '200', country: O.country })).then(r => r?.results || []); p.catch(() => lists.delete(id)); lists.set(id, p); if (lists.size > 12) lists.delete(lists.keys().next().value); } return p;
 }
 async function look(t) {
  const k = known(t); if (k !== null) return k;
  let more = null, failed = null;
  try { for (const id of await numbers(t)) try { const r = await videos(id), url = pick(r, t); if (url) { keep(t, url); return url; } more ||= other(r, t); } catch (e) { failed = e; } } catch (e) { failed = e; }
  // The song may stand under somebody else's name, or the artist is not known there: one search.
  if (Date.now() > (get(REST, 0) || 0)) try { const r = (await O.json(ask(t, O.country)))?.results, url = pick(r, t); if (url) { keep(t, url); return url; } more ||= other(r, t); } catch (e) { failed = e; if (/40[39]|429/.test(e.message)) save(REST, Date.now() + 15 * 60000); } else failed ||= Error('search rests');
  if (failed && !more) throw failed; // nothing is remembered, and it is asked again
  keep(t, '', more); if (failed) { const all = get(KEY, {}); all[t.id][1] = Date.now() - 13 * DAY; save(KEY, all); } // not everything was asked: again tomorrow
  return '';
 }



 // ---------- on the cover ----------
 const style = D.createElement('style');
 style.textContent = '#nowArt{position:relative}#nowArt>.mv-clip{position:absolute;z-index:1;inset:0;width:100%;height:100%;object-fit:cover;border-radius:5px;opacity:0;pointer-events:none;transition:opacity .6s,scale .5s cubic-bezier(.3,1.5,.5,1)}#nowArt>.mv-clip.in{opacity:1}#nowArt.pk-scratching>:is(.mv-clip,.mv-switch){opacity:0!important}'
  + '#nowArt>.mv-switch{position:absolute;z-index:3;left:8px;bottom:8px;min-height:44px;padding:0 6px;border:0;background:none;color:#fff}.mv-switch span{display:flex;align-items:center;gap:6px;height:30px;padding:0 12px;border-radius:99px;background:#0b0b0eb8;font:600 12px "DM Sans",sans-serif}.mv-switch span::before{content:"";width:7px;height:7px;border-radius:50%;box-shadow:inset 0 0 0 1.5px currentColor}.mv-switch[aria-pressed=true] span::before{background:var(--accent);box-shadow:none}'
  + '@media(max-width:720px) and (orientation:portrait){html.rm:not(.ah-playing) #right.mobile-open:not(.rm-moving) #nowArt>.mv-clip{scale:.93}}@media(prefers-reduced-motion:reduce){#nowArt>.mv-clip{transition:none}}';
 D.head.append(style);
 const button = D.createElement('button'); button.type = 'button'; button.className = 'mv-switch'; button.innerHTML = '<span>Video</span>'; button.setAttribute('aria-label', 'Show the music video on the cover');

 let song = null, url = '', video = null, seen = false, asking = false, since = 0, tries = 0, picked = null;
 function drop() { const v = video; video = null; if (!v) return; v.pause(); v.remove(); v.removeAttribute('src'); v.load(); }
 function make() {
  const v = D.createElement('video'), mine = song; v.className = 'mv-clip'; v.muted = v.defaultMuted = v.loop = v.playsInline = true; v.setAttribute('playsinline', ''); v.setAttribute('aria-hidden', 'true'); v.tabIndex = -1; v.disablePictureInPicture = true; v.disableRemotePlayback = true; v.preload = 'auto';
  v.addEventListener('playing', () => v.classList.add('in'));
  // Apple moved it, or this browser cannot show it: the cover is back. A new address is looked for once.
  v.addEventListener('error', () => { if (video !== v) return; drop(); url = ''; if (offline()) { song = null; return; } const t = current; if (t?.id === mine) keep(t, tries ? '' : null); if (tries++) paint(); else since = Date.now(); });
  v.src = url; return v;
 }
 const able = t => !t.demo && !!t.title && !!t.artist;
 function paint() {
  // Off, the switch stays on every cover, because nothing is asked any more; on, it is there only when there is a video.
  const mine = !!current && current.id === song, has = mine && !!url, sw = has || mine && !wanted() && able(current); if (sw) { if (button.parentNode !== now) now.append(button); const on = String(wanted()); if (button.getAttribute('aria-pressed') !== on) button.setAttribute('aria-pressed', on); } else button.remove();
  if (!has || !wanted()) return drop();
  const run = seen && !D.hidden && !audio.paused && !D.documentElement.classList.contains('hub-overlay-open');
  if (!video) { if (!run) return; video = make(); }
  if (video.parentNode !== now) now.append(video);
  if (run && video.paused) video.play().catch(() => {}); else if (!run && !video.paused) video.pause();
 }
 function check() {
  const t = current; if (t?.id !== song) { drop(); url = ''; song = t?.id ?? null; since = Date.now(); tries = 0; }
  paint(); if (!t || url || asking || tries > 1 || !wanted() || !able(t) || !seen || D.hidden || audio.paused || offline() || Date.now() - since < 2500) return;
  asking = true; find(t).then(u => { if (current?.id !== t.id || song !== t.id) return; url = u; if (!u) { tries = 2; if (picked === t.id) toast('No video for this song'); } paint(); }, () => { if (song === t.id) since = Date.now() + 30000; }).finally(() => { asking = false; });
 }
 button.addEventListener('click', e => { e.stopPropagation(); save(WANT, !wanted()); picked = wanted() ? current?.id : null; check(); });
 // The player draws its cover anew many times per song; the same video goes back on top before anything is shown.
 new MutationObserver(l => { if (l.some(m => [...m.addedNodes, ...m.removedNodes].some(n => n !== video && n !== button))) check(); }).observe(now, { childList: true });
 new IntersectionObserver(es => { seen = es.at(-1).isIntersecting; check(); }).observe(now);
 for (const e of ['play', 'pause', 'timeupdate', 'emptied']) audio.addEventListener(e, check); D.addEventListener('visibilitychange', check); still.addEventListener('change', check);
 G.AfterhoursSongVideo = Object.freeze({ rules: { plain, kinds, names }, bars, steady, fit, find: t => able(t) ? find(t) : Promise.resolve(''),
  // the song's own video, or another by its artist: {url, of}, or null
  any: async t => { if (!able(t)) return null; const url = await find(t); if (url) return { url, of: '' }; const m = get(KEY, {})?.[t.id]?.[2]; return m && clip(m.url) ? { url: clip(m.url), of: String(m.of || '') } : null; }, forget: (t, gone) => keep(t, gone ? '' : null), state: () => ({ song, url, on: wanted(), playing: !!video && !video.paused, shown: !!video?.classList.contains('in') }) });
})(typeof window === 'undefined' ? globalThis : window);
