'use strict';
// findall.js — "search everything, tap to play" (Claude-owned).
// Typing in #search shows songs, artists and albums from the whole Apple Music catalogue (public iTunes
// Search API, CORS-enabled, cover art + exact durations). A song already in the library plays at once.
// Tapping one that isn't: it's matched to the exact MusicBrainz recording + release (same rules as the
// discovery dialog), saved as an authorized request, sent to the Render importer immediately
// (AfterhoursTracker.kick), tracked live in the row, and played the moment it lands in the vault.
// “Get another” on a song you own lists its other versions; one of those is requested as “another”, so owning the
// song never counts as already having that version. Trending uses download() and status() for its own buttons.
// “Search Soulseek” stands above every search, also when you own the song: it asks Soulseek itself for the typed words,
// and the open sources (Internet Archive, Audius, Jamendo) with it. A song from that list is fetched as it was listed, in any
// format (AfterhoursTracker.grab); so is a catalogue song MusicBrainz does not know.
// What you get from a search is heard before it is stored (hold): it waits at the importer, plays from there, and only “Keep it”
// puts it in the vault. “Wrong song” deletes it; asking again brings another copy. Songs that play from their open source skip this.
// Typing an artist's name, also slightly misspelled, puts that artist first: one tap lists their songs and albums. “AI artists”
// lists acts that the press has reported as made with AI.
// Words of a song find it too: first in the lyrics kept on this device, then, from four words on or when asked, through the
// importer (AfterhoursTracker.lyrics). Those songs stand above the catalogue, each with the line that matched.
// Typing also wakes Render and logs Soulseek in ahead of the tap (AfterhoursTracker.warm).
(() => {
  if (window.AfterhoursFind) return;
  const W = window, doc = document, q = s => doc.querySelector(s);
  const CONSENT = 'afterhours:onetap-consent-v1', WANT = 'afterhours:find-wanted-v1';
  const JUNK = /\b(karaoke|tribute|made popular by|in the style of|8[\s-]?bit|lullaby|sped[\s-]?up|slowed|nightcore|originally performed|backing track)\b/i;
  const E = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const N = s => String(s ?? '').normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
  const fmtT = s => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
  const lsGet = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  const toastMsg = m => { try { toast(m); } catch {} };
  // Indian store when the device is in India: it carries Bollywood/regional catalogues and international pop.
  const COUNTRY = /Calcutta|Kolkata/.test(Intl.DateTimeFormat().resolvedOptions().timeZone || '') ? 'in' : 'us';

  const style = doc.createElement('style');
  style.textContent = `
.fa-panel{margin:14px 0 10px;font-family:'DM Sans',system-ui,sans-serif}
.fa-h{display:flex;align-items:baseline;gap:10px;margin:14px 2px 8px}.fa-h h3{margin:0;font:600 16px 'Space Grotesk','DM Sans',sans-serif}.fa-h span{color:var(--muted,#9999a7);font-size:12px}
.fa-artists{display:flex;gap:8px;flex-wrap:wrap}
.fa-chip{display:flex;align-items:center;gap:8px;border:1px solid var(--line,#282830);background:#ffffff08;color:var(--text,#f3f1f4);border-radius:999px;padding:5px 14px 5px 5px;font:500 13px 'DM Sans',sans-serif;cursor:pointer}
.fa-chip img,.fa-chip i{width:28px;height:28px;border-radius:50%;object-fit:cover;background:#ffffff14;display:grid;place-items:center;font-style:normal;font-size:12px}
.fa-who{display:grid;grid-template-columns:56px minmax(0,1fr) auto;gap:12px;align-items:center;width:100%;margin:10px 0 4px;padding:10px;border:1px solid var(--line,#282830);border-radius:14px;background:#ffffff08;color:var(--text,#f3f1f4);font:500 13px 'DM Sans',sans-serif;text-align:left;cursor:pointer}
.fa-who img,.fa-who i{width:56px;height:56px;border-radius:50%;object-fit:cover;background:#ffffff14;display:grid;place-items:center;font-style:normal;font-size:20px}
.fa-who strong{display:block;font-size:16px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.fa-who small{display:block;color:var(--muted,#9999a7);font-size:12px;margin-top:2px}.fa-who b{color:var(--accent,#c3ef87);font-weight:600;white-space:nowrap}
.fa-songs{display:grid;gap:2px}
.fa-song{display:grid;grid-template-columns:48px minmax(0,1fr) auto;gap:12px;align-items:center;padding:7px 8px;border-radius:12px;cursor:pointer}
.fa-song:hover,.fa-song:focus-visible{background:#ffffff0d;outline:none}
.fa-song img,.fa-art0{width:48px;height:48px;border-radius:8px;object-fit:cover;background:#ffffff12}
.fa-song strong{display:block;font-size:14px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.fa-song small{display:block;color:var(--muted,#9999a7);font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;margin-top:2px}
.fa-song small b{color:var(--accent,#c3ef87);font-weight:600}
.fa-act{border:1px solid color-mix(in srgb,var(--accent,#c3ef87) 60%,transparent);background:color-mix(in srgb,var(--accent,#c3ef87) 14%,transparent);color:var(--accent,#c3ef87);border-radius:999px;min-width:44px;height:36px;padding:0 13px;font:600 13px 'DM Sans',sans-serif;cursor:pointer;white-space:nowrap}
.fa-hear{flex:none;min-width:44px;height:44px;padding:0;border:0;border-radius:99px;background:#ffffff12;color:inherit;font-size:14px}.fa-actions{display:flex;align-items:center;gap:4px}.fa-versions{font-size:12px;color:var(--accent);min-height:44px;padding:0 6px}.fa-act.lib{background:var(--accent,#c3ef87);color:#111}
.fa-act.busy{border-color:var(--line,#282830);background:none;color:var(--muted,#9999a7);font-weight:500;position:relative;overflow:hidden}
.fa-act.busy::after{content:'';position:absolute;left:0;bottom:0;height:2px;width:var(--p,30%);background:var(--accent,#c3ef87);transition:width .6s}
.fa-act.fail{border-color:#ff8a8a66;color:#ffb3b3;background:none}
.fa-check{grid-column:1/-1;display:flex;flex-wrap:wrap;gap:8px;padding:2px 0 4px}.fa-check .fa-act{min-height:44px}.fa-next[aria-pressed=false],.fa-wrong{border-color:var(--line,#282830);background:none;color:var(--text,#f3f1f4)}
.fa-albums{display:flex;gap:12px;overflow-x:auto;padding:2px 2px 8px;scroll-snap-type:x mandatory;scrollbar-width:none}.fa-albums::-webkit-scrollbar{display:none}
.fa-album{flex:0 0 128px;scroll-snap-align:start;cursor:pointer;border:0;background:none;color:inherit;text-align:left;padding:0}
.fa-album img{width:128px;height:128px;border-radius:10px;object-fit:cover;background:#ffffff12;display:block}
.fa-album strong{display:block;font-size:13px;margin-top:6px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.fa-album small{display:block;color:var(--muted,#9999a7);font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.fa-by{border-color:var(--accent,#c3ef87)!important;min-height:44px}.fa-more,.fa-by{border:1px solid var(--line,#282830);background:none;color:var(--text,#f3f1f4);border-radius:999px;padding:8px 16px;margin:8px 2px;cursor:pointer;font:500 13px 'DM Sans',sans-serif}
.fa-msg{color:var(--muted,#9999a7);font-size:13px;padding:6px 2px}
.fa-note{color:var(--muted,#9999a7);font-size:11px;margin:10px 2px 0}.fa-note button{all:unset;color:var(--accent,#c3ef87);cursor:pointer;text-decoration:underline}
.fa-skel{height:56px;border-radius:12px;margin:3px 0;background:linear-gradient(90deg,#ffffff08,#ffffff15,#ffffff08);background-size:200% 100%;animation:fash 1.2s linear infinite}
.fa-back{all:unset;cursor:pointer;color:var(--accent,#c3ef87);font-size:14px;white-space:nowrap;flex:none}.fa-h:has(.fa-back){align-items:center}
#libraryListing:has(.fa-song) #empty{display:none!important}
.fa-slsk{display:none;margin:6px 0 14px}.fa-slsk.on,.searching .fa-slsk{display:block}.fa-ask:disabled{opacity:.55;cursor:default}.fa-ask{display:block;width:100%;text-align:left;border:1px solid var(--line,#282830);background:#ffffff08;color:var(--text,#f3f1f4);border-radius:12px;min-height:44px;padding:10px 14px;font:500 14px 'DM Sans',sans-serif;cursor:pointer;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.fa-ask b{color:var(--accent,#c3ef87);font-weight:600}.fa-slsk .fa-song{cursor:default}
.fa-lyr{margin:6px 0 14px;font-family:'DM Sans',system-ui,sans-serif}.fa-lyr .fa-song{cursor:default}.fa-lyr .art{width:48px!important;height:48px!important;border-radius:8px}.fa-song small.fa-line{color:var(--text,#f3f1f4);opacity:.82;white-space:normal;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
@keyframes fash{to{background-position:-200% 0}}
#faVersions{width:min(560px,calc(100vw - 24px))}#faVersions .fa-song{cursor:default}#faVersions .fa-version-options{display:flex;flex-wrap:wrap;gap:8px;margin:16px 0}#faVersions .fa-version-options button{border:1px solid var(--line);border-radius:999px;padding:10px 14px;min-height:44px}#faConsent p{line-height:1.45}#faConsent .row{display:flex;gap:10px;justify-content:flex-end;margin-top:12px}
@media(max-width:820px){.fa-lyr .art{width:44px!important;height:44px!important}}
@media(max-width:820px){.fa-hint{display:none}.fa-song{grid-template-columns:44px minmax(0,1fr) auto;gap:10px;padding:7px 4px}.fa-song img,.fa-art0{width:44px;height:44px}.fa-album{flex-basis:112px}.fa-album img{width:112px;height:112px}}
@media(prefers-reduced-motion:reduce){.fa-skel{animation:none}}`;
  doc.head.appendChild(style);

  // ---------- library helpers ----------
  const keyOf = t => N(t.title) + '|' + N(t.artist);
  const strip = s => String(s || '').replace(/\s*[([](?:from|feat|ft|with|featuring)\b[^)\]]*[)\]]/gi, '').replace(/\s+[-–]\s+(?:\d{4}\s+)?remaster.*$/i, '').replace(/\s*[([](?:\d{4}\s+)?remaster[^)\]]*[)\]]/gi, '').replace(/\s*[([](?:original motion picture soundtrack|ost|deluxe[^)\]]*|expanded[^)\]]*)[)\]]/gi, '').trim();
  const firstArtist = s => String(s || '').split(/\s*(?:,|&|\bx\b|\bfeat\.?|\bft\.?|\bwith\b|\band\b)\s*/i)[0].trim() || s;
  const versionKinds = [/\b(?:instrumental|no vocals)\b/i, /\b(?:acoustic|unplugged)\b/i, /\b(?:live|concert)\b/i, /\b(?:remix|radio edit|extended mix)\b/i, /\b(?:karaoke|backing track)\b/i];
  const versionSuffix = /\b(instrumental|no vocals|acoustic|unplugged|live|concert|remix|radio edit|extended mix|karaoke|backing track)(?: version)?\s*$/i;
  const versionText = t => [String(t?.title || '').match(versionSuffix)?.[0], ...String(t?.title || '').matchAll(/[([]([^)\]]+)[)\]]/g)].map(v => Array.isArray(v) ? v[1] : v).concat(t?.album, t?.disambiguation).filter(Boolean).join(' ');
  const versionKey = t => versionKinds.map(re => re.test(versionText(t)) ? '1' : '0').join('');
  const sameVersion = (a, b) => versionKey(a) === versionKey(b);
  const explicitVersion = q => versionSuffix.test(q);
  const requestedKind = query => { const suffix = query.match(versionSuffix)?.[0]; return suffix ? versionKinds.findIndex(re => re.test(suffix)) : -1; };
  const faces = t => W.AfterhoursNames?.faces(t) || [t];   // a song you renamed is still found by its own name (names.js)
  function libraryTrack(t) {
    try { const x = W.AfterhoursAcquire?.libraryTrack?.(t); if (x && faces(x).some(f => sameVersion(f,t))) return x; } catch {}
    let rows = []; try { rows = (tracks || []).concat(requestedRows || []); } catch {}
    const ok = x => { try { return playable(x); } catch { return !!(x.src || x.vault) && !x.missing; } };
    const k = keyOf(t), k2 = N(strip(t.title)) + '|' + N(firstArtist(t.artist));
    return rows.find(r => ok(r) && faces(r).some(x => sameVersion(x,t) && (keyOf(x) === k || (N(strip(x.title)) + '|' + N(firstArtist(x.artist))) === k2))) || null;
  }

  const isOk = x => { try { return playable(x); } catch { return !!(x.src || x.vault) && !x.missing; } };
  // The song's name without the part that says which version it is: "Song (Acoustic)" and "Song" are both "Song".
  const base = t => strip(t).replace(/\s*[([][^)\]]*[)\]]/g, m => versionKinds.some(re => re.test(m)) ? '' : m).replace(versionSuffix, '').replace(/[\s–-]+$/, '').trim() || strip(t);
  // The copy you own of exactly this version: same kind and about the same length, not just the same name.
  function ownedCopy(t) {
    let rows = []; try { rows = (tracks || []).concat(requestedRows || []); } catch {}
    const k = N(base(t.title)), a = N(firstArtist(t.artist));
    return rows.find(r => isOk(r) && faces(r).some(x => N(base(x.title)) === k && N(firstArtist(x.artist)) === a && sameVersion(x, t) && (!x.duration || !t.duration || Math.abs(x.duration - t.duration) <= 5))) || null;
  }
  // The same answer as libraryTrack for long lists: the library is indexed once, not read again for every row.
  let index = null, indexOf = [];
  function have(t) {
    let a = [], b = []; try { a = tracks || []; b = requestedRows || []; } catch {}
    const sig = [a, a.length, b, b.length];
    if (!index || sig.some((x, i) => x !== indexOf[i])) {
      index = new Map(); indexOf = sig;
      for (const r of a.concat(b)) for (const x of faces(r)) { const k = N(strip(x.title)) + '|' + N(firstArtist(x.artist)), l = index.get(k); l ? l.push([r, x]) : index.set(k, [[r, x]]); }
    }
    return (index.get(N(strip(t.title)) + '|' + N(firstArtist(t.artist))) || []).find(([r, x]) => isOk(r) && sameVersion(x, t))?.[0] || null;
  }

  // ---------- catalogue search (one request per query: artists and albums are derived from songs) ----------
  // Answers are kept for 3 days on the device, so repeating a search needs no network. Text searches ask for
  // 25 songs first (about a third quicker than 50); "Show more" fetches the rest.
  const CACHE = 'afterhours:find-cache-v1', CACHE_MS = 3 * 86400000, FIRST = 25, FULL = 50;
  const cache = new Map(lsGet(CACHE, []).filter(x => Array.isArray(x) && Array.isArray(x[1]?.songs) && Date.now() - x[1].at < CACHE_MS));
  let saveTimer = 0;
  const saveCache = () => { clearTimeout(saveTimer); saveTimer = setTimeout(() => lsSet(CACHE, [...cache].filter(([, v]) => v.songs.length <= FULL).slice(-40)), 800); };
  const words = s => String(s ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(/[^\p{L}\p{N}\p{M}]+/u).filter(Boolean);
  // Songs already seen in earlier answers that contain every typed word: shown while the real answer loads.
  function preview(query) {
    const ws = words(query), seen = new Set(), out = [];
    if (!ws.length) return out;
    for (const { songs } of [...cache.values()].reverse()) for (const s of songs) {
      const hay = words(s.title + ' ' + s.artist + ' ' + s.album), k = sKey(s);
      if (!seen.has(k) && ws.every(w => hay.some(h => h.startsWith(w)))) { seen.add(k); out.push(s); }
    }
    return tidy(out, query).slice(0, 12);
  }
  const calls = [];   // times of recent catalogue requests: Apple allows about 20 a minute
  const pause = () => { const now = Date.now(); while (calls.length && now - calls[0] > 60000) calls.shift(); return calls.length < 10 ? 160 : calls.length < 15 ? 300 : 600; };
  let ctrl = null, flying = null;
  function itunes(params) {
    const key = JSON.stringify(params);
    if (flying?.key === key) return flying.p;   // Enter pressed while the same search is already on its way
    const mine = { key }; mine.p = load(params).finally(() => { if (flying === mine) flying = null; });
    flying = mine; return mine.p;
  }
  async function load(params) {
    const u = new URL('https://itunes.apple.com/' + (params.id ? 'lookup' : 'search'));
    Object.entries({ media: 'music', country: COUNTRY, ...params }).forEach(([k, v]) => u.searchParams.set(k, v));
    const key = u.search;
    ctrl?.abort(); ctrl = null;
    const hit = cache.get(key);
    if (hit && Date.now() - hit.at < CACHE_MS) { cache.delete(key); cache.set(key, hit); return hit.songs.slice(); }
    ctrl = new AbortController(); calls.push(Date.now());
    const r = await fetch(u, { signal: ctrl.signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
    if (!r.ok) throw Object.assign(Error('catalogue ' + r.status), { status: r.status });
    const d = await r.json();
    const songs = (d.results || []).filter(x => x.wrapperType === 'track' && x.kind === 'song' && x.trackName && x.artistName).map(x => ({
      title: x.trackName, artist: x.artistName, album: x.collectionName || '', albumId: x.collectionId, artistId: x.artistId,
      duration: x.trackTimeMillis ? Math.round(x.trackTimeMillis / 1000) : null, art: (x.artworkUrl100 || '').replace('100x100bb', '200x200bb'),
      year: parseInt(String(x.releaseDate || '').slice(0, 4), 10) || null, explicit: x.trackExplicitness === 'explicit', disc: x.discNumber, no: x.trackNumber,
    }));
    cache.set(key, { at: Date.now(), songs });
    if (cache.size > 80) cache.delete(cache.keys().next().value);
    saveCache();
    return songs.slice();
  }
  // Originals before remixes, live cuts, covers and session versions, unless the query asks for one.
  const VARIANT = /\b(remix|mix|edit|version|live|acoustic|unplugged|sessions?|cover|reprise|lofi|lo-fi|instrumental|feat\.?|ft\.?|with)\b/i;
  function tidy(songs, query) {
    const wantJunk = JUNK.test(query), seen = new Set(), qv = VARIANT.test(query), kind = requestedKind(query);
    const freq = new Map(); songs.forEach(s => freq.set(s.artistId, (freq.get(s.artistId) || 0) + 1));
    // An artist with many hits for this query is usually the one people mean (popularity proxy).
    songs = songs.map((s, i) => ({ s, k: i - 2 * Math.min(5, freq.get(s.artistId) - 1) + (!qv && VARIANT.test(s.title.replace(/\((?:from|feat|ft)[^)]*\)/gi, '')) ? 12 : 0) })).sort((a, b) => a.k - b.k).map(x => x.s);
    return songs.filter(s => {
      if (!wantJunk && JUNK.test(s.title + ' ' + s.artist + ' ' + s.album)) return false;
      if (kind >= 0 && versionKey(s)[kind] !== '1') return false;
      const k = N(strip(s.title)) + '|' + N(s.artist) + '|' + versionKey(s) + '|' + Math.round((s.duration || 0) / 4);
      if (seen.has(k)) return false; seen.add(k); return true;
    });
  }
  // Everyone a song names: the credit as it stands, each person in it, and guests named in the title.
  const SPLIT = /\s*(?:,|&|\bx\b|\bfeat\.?|\bft\.?)\s*/i, bare = n => N(String(n).replace(/^the\s+/i, ''));
  const credits = s => [s.artist, ...String(s.artist).split(SPLIT), ...(String(s.title).match(/[([](?:feat|ft)\.?\s+([^)\]]+)/i)?.[1] || '').split(SPLIT)].map(x => String(x || '').trim()).filter(Boolean);
  function slips(a, b) {   // letters to add, drop or change to get from a to b
    let row = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) { const next = [i]; for (let j = 1; j <= b.length; j++) next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); row = next; }
    return row[b.length];
  }
  // The artist the typed words name, or null. Spelled right, two of the songs found must be theirs; a beginning or a slip needs more.
  function artistOf(songs, query) {
    const typed = bare(String(query).trim().replace(/^(?:(?:all )?(?:songs|music) )?by\s+/i, '').replace(/\s+(?:(?:all )?songs|discography)$/i, '')), all = new Map();
    if (typed.length < 2) return null;
    for (const s of songs) for (const id of new Set(credits(s).map(bare))) {
      const a = all.get(id) || { name: credits(s).find(n => bare(n) === id), id: null, art: '', n: 0 };
      a.n++; if (!a.art || !a.own && bare(s.artist) === id) { a.art = s.art; a.own = bare(s.artist) === id; } all.set(id, a);
    }
    let best = null;
    for (const [id, a] of all) {
      const off = id === typed ? 0 : typed.length >= 4 && id.startsWith(typed) ? 1 : typed.length >= 5 && Math.abs(id.length - typed.length) <= 2 && slips(typed, id) <= Math.floor(typed.length / 4) ? 2 : 9;
      if (off > 2 || a.n < (off ? Math.max(3, songs.length * .3) : 2)) continue;
      if (!best || off < best.off || off === best.off && a.n > best.n) best = { ...a, off };
    }
    return best && { name: best.name, id: null, art: best.art };
  }
  const isBy = (s, name) => credits(s).some(n => bare(n) === bare(name));
  // Acts the press (Billboard, CNN, MusicRadar, 2025) reported as made with AI. Nothing in a catalogue says so by itself.
  const AI_ACTS = ['Xania Monet', 'Breaking Rust', 'The Velvet Sundown', 'Cain Walker', 'Juno Skye', 'Unbound Music'].map(name => ({ name, id: null, art: '' }));
  const asksAI = query => /^(?:(?:top|best)\s+)?(?:ai|a\.i\.|artificial intelligence)(?:[\s-]+(?:generated|made))?\s+(?:artists?|singers?|musicians?|bands?|music|songs?)$/i.test(String(query).trim());
  function groups(songs, query, most = 10) {
    const qn = N(query), artists = new Map(), albums = new Map();
    songs.forEach((s, i) => {
      const w = 1 / (1 + i / 6);
      // Credits like "Pritam, Arijit Singh & Amitabh Bhattacharya" become one chip per person.
      String(s.artist).split(SPLIT).map(x => x.trim()).filter(Boolean).forEach((name, j) => {
        const id = N(name), a = artists.get(id) || { name, id: null, art: s.art, w: 0 };
        a.w += w / (1 + j) + (id.includes(qn) || qn.includes(id) ? 2 : 0); artists.set(id, a);
      });
      const b = albums.get(s.albumId) || { title: s.album, artist: s.artist, id: s.albumId, art: s.art, year: s.year, w: 0 };
      b.w += w + (N(s.album).includes(qn) ? 1.5 : 0); albums.set(s.albumId, b);
    });
    return {
      top: asksAI(query) ? null : artistOf(songs, query), ai: asksAI(query) ? AI_ACTS : [],
      artists: [...artists.values()].filter(a => a.name && !/various artists/i.test(a.name)).sort((x, y) => y.w - x.w).slice(0, 5),
      albums: [...albums.values()].filter(b => b.title && b.id).sort((x, y) => y.w - x.w).slice(0, most),
    };
  }

  // ---------- one-tap get: exact MusicBrainz recording + release ----------
  const sim = (a, b) => {
    const x = N(strip(a)), y = N(strip(b));
    if (!x || !y) return 0; if (x === y) return 1;
    if (x.includes(y) || y.includes(x)) return 0.6 + 0.3 * Math.min(x.length, y.length) / Math.max(x.length, y.length);
    const A = new Set(strip(a).toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean)), B = new Set(strip(b).toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean));
    let n = 0; A.forEach(t => B.has(t) && n++); const u = A.size + B.size - n; return u ? 0.7 * n / u : 0;
  };
  const artistSim = (mb, it) => Math.max(sim(mb, it), sim(mb, firstArtist(it)), ...String(it).split(/\s*(?:,|&)\s*/).map(p => sim(mb, p)));
  // exact: another version was asked for, so a recording (with its release) of a different kind is never good enough.
  function pick(recs, s, exact = false) {
    let best = null;
    for (let r of recs || []) {
      if (exact && r?.releases) r = { ...r, releases: r.releases.filter(x => sameVersion({ title: r.title, album: x?.title }, s)) };
      if (!r?.id || !r.duration || !r.releases?.length) continue;
      if (JUNK.test(r.title + ' ' + r.artist) && !JUNK.test(s.title)) continue;
      const dt = s.duration ? Math.abs(r.duration - s.duration) : 0;
      if (s.duration && dt > 6) continue;
      const ts = exact ? Math.max(sim(r.title, s.title), sim(base(r.title), base(s.title))) : sim(r.title, s.title), as = s.path && N(r.artist).length > 1 && N(s.path).includes(N(r.artist)) ? 1 : artistSim(r.artist, s.artist);
      if (ts < 0.6 || as < 0.45) continue;
      const score = ts * 3 + as * 2 + (exact ? sim(r.title, s.title) : 0) + (s.duration ? (dt <= 2 ? 3 : dt <= 4 ? 1.5 : 0.5) : 0) + 0.3 * Math.log2(1 + (r.releaseCount || r.releases.length));
      if (!best || score > best.score) best = { r, score };
    }
    if (!best) return null;
    const r = best.r, album = strip(s.album);
    const rels = r.releases.filter(x => x?.id);
    const byAlbum = rels.map(x => ({ x, v: sim(x.title, album) })).sort((a, b) => b.v - a.v)[0];
    const rel = byAlbum && byAlbum.v >= 0.6 ? byAlbum.x : rels.slice().sort((a, b) => (a.date ? 0 : 1) - (b.date ? 0 : 1) || String(a.date || '').localeCompare(String(b.date || '')))[0];
    return rel ? { r, rel } : null;
  }
  const resolving = new Map();
  function resolve(s, exact = false) {
    const k = exact + '|' + keyOf(s) + '|' + versionKey(s) + '|' + s.duration;
    if (resolving.has(k)) return resolving.get(k);
    const p = (async () => {
      const meta = (route, params) => W.AfterhoursStats.metadata(route, params);
      if (!W.AfterhoursStats?.metadata) throw Error('Unlock your library first.');
      const title = strip(s.title);
      // Apple often credits composers first ("Mithoon & Arijit Singh"); MusicBrainz may credit only the singer.
      const parts = [...new Set(String(s.artist).split(/\s*(?:,|&|\bx\b|\bfeat\.?|\bft\.?|\bwith\b)\s*/i).map(x => x.trim()).filter(Boolean))].slice(0, 3);
      // A Soulseek file may not name its artist: then only the title is asked for, below.
      const tries = parts.map(artist => ({ title, artist }));
      if (parts.length > 1) tries.push({ title, artist: s.artist });
      if (exact && s.artist && base(s.title) !== title) tries.push({ title: base(s.title), artist: parts[0] || s.artist });
      for (const t of tries) { const d = await meta('match', t); const m = pick(d.recordings, s, exact); if (m) return m; }
      const d = await meta('discover', { title }); return pick(d.recordings, s, exact);
    })();
    resolving.set(k, p); p.catch(() => resolving.delete(k));
    return p;
  }

  function consent() {
    if (lsGet(CONSENT, false)) return Promise.resolve(true);
    return new Promise(done => {
      let d = q('#faConsent');
      if (!d) {
        d = doc.createElement('dialog'); d.id = 'faConsent'; d.className = 'modal';
        d.innerHTML = `<h2>Get songs in one tap</h2><p>Tapping a song you don't have yet finds that exact recording, downloads it from Soulseek peers or open music sources such as the Internet Archive and Audius through your cloud importer and lets you hear it. Say it is the right one and it is stored encrypted in your private vault; otherwise it is deleted.</p><p><b>Each tap is your authorization for that one recording:</b> you confirm you have permission to download it and to store and stream it privately.</p><label class="discovery-license"><input type="checkbox" id="faConsentBox"> I understand, and I'll only tap songs I'm authorized to get.</label><div class="row"><button type="button" data-no>Not now</button><button type="button" class="green" data-yes disabled>Get it</button></div>`;
        doc.body.appendChild(d);
        d.querySelector('#faConsentBox').onchange = e => { d.querySelector('[data-yes]').disabled = !e.target.checked; };
      }
      d.querySelector('#faConsentBox').checked = false; d.querySelector('[data-yes]').disabled = true;
      const finish = v => { d.onclose = null; if (d.open) d.close(); done(v); };
      d.querySelector('[data-yes]').onclick = () => { lsSet(CONSENT, Date.now()); finish(true); };
      d.querySelector('[data-no]').onclick = () => finish(false);
      d.onclose = () => done(false);
      d.showModal();
    });
  }

  // ---------- wanted songs: live state per row ----------
  let wanted = lsGet(WANT, {});   // key -> { s, phase, id, title, artist, at, autoplay, error }
  const saveWanted = () => { const now = Date.now(); for (const k in wanted) if (now - wanted[k].at > 6 * 3600000) delete wanted[k]; lsSet(WANT, wanted); };
  for (const k in wanted) if (!wanted[k].id && wanted[k].phase === 'matching') delete wanted[k]; else if (wanted[k].phase === 'dropping') wanted[k].phase = 'check';
  const sKey = s => N(strip(s.title)) + '|' + N(s.artist) + '|' + (s.duration || '');
  // A requested song only auto-plays if nothing else was started since you asked (kept across reloads)
  // and it arrives within 20 minutes; otherwise it waits in your library with a toast.
  const LLS = 'afterhours.findall.lastLoad';
  let lastLoadStart = +lsGet(LLS, 0) || 0;
  W.addEventListener('afterhours:loadstart', () => { lastLoadStart = Date.now(); lsSet(LLS, lastLoadStart); });

  // another: you may own this song already, but not this version. autoplay: play it the moment it lands.
  // hold: listen first, store it when you say it is the right song.
  async function get(s, { another = versionKey(s) !== '00000', autoplay = true, hold = false, next = false } = {}) {
    const k = sKey(s), lib = another ? ownedCopy(s) : libraryTrack(s);
    if (lib) { try { playTrack(lib); } catch {} return; }
    if (wanted[k] && !/fail|nomatch/.test(wanted[k].phase)) { if (W.AfterhoursTracker?.open && !wanted[k].id) return; return; }
    W.AfterhoursTracker?.warm?.();
    if (!(await consent())) return;
    // Nothing is playing: it is heard at once. A song that is on is never interrupted; ▶ beside it does that.
    if (s.stream && !hearing(s) && (() => { try { return audio.paused; } catch { return false; } })()) hear(s);
    if ((s.listed || hold) && !noGrab) { wanted[k] = { s, phase: 'sending', at: Date.now(), asked: Date.now(), autoplay, another, next, grab: { ...grabOf(s), ...(hold && !s.stream ? { hold: true } : {}) } }; saveWanted(); paintRows(); return sendGrab(k); }
    wanted[k] = { s, phase: 'matching', at: Date.now(), asked: Date.now(), autoplay, another, next }; saveWanted(); paintRows();
    try {
      const m = await resolve(s, another);
      if (!m) {
        if (!s.artist || noGrab) { Object.assign(wanted[k], { phase: 'nomatch' }); saveWanted(); paintRows(); return; }
        Object.assign(wanted[k], { phase: 'sending', at: Date.now(), grab: grabOf(s) }); saveWanted(); paintRows(); return sendGrab(k);
      }
      const { r, rel } = m, id = r.id + ':' + rel.id;
      // If an earlier request already brought this recording in, just play it.
      const mine = another ? ownedCopy({ ...r, album: rel.title }) : libraryTrack(r);
      if (mine) { const go = wanted[k]?.next; delete wanted[k]; saveWanted(); if (go) playReady(mine); else if (autoplay) try { playTrack(mine); } catch {} else toastMsg('You already have this one: ' + mine.title); paintRows(); return; }
      const ad = W.AfterhoursDiscoveryAdapter;
      if (!ad) throw Error('Unlock your library first.');
      const journal = ad.journal();
      journal.discoveryRequests = journal.discoveryRequests || [];
      const already = (ad.aggregate()?.discoveryRequests || journal.discoveryRequests).some(x => x.id === id && x.licenseConfirmed && (!another || x.another));
      if (!already) {
        journal.discoveryRequests.push({ id, recordingId: r.id, releaseId: rel.id, title: r.title, artist: r.artist, album: rel.title, duration: r.duration, tags: r.tags || [], licenseConfirmed: true, licenseBasis: 'user_authorized_soulseek_download_and_private_cloud_storage', updatedAt: Date.now(), via: 'one-tap', ...(another ? { another: true } : {}) });
        ad.save();
        try { W.AfterhoursDiscovery?.render?.(); } catch {}
      }
      Object.assign(wanted[k], { id, title: r.title, artist: r.artist, phase: 'sending', at: Date.now() }); saveWanted(); paintRows();
      if (!W.AfterhoursTracker?.cloudState?.().connected) { Object.assign(wanted[k], { phase: 'nokey' }); saveWanted(); paintRows(); return; }
      const cs = W.AfterhoursTracker.cloudState(), prev = cs.sent?.[id], c = cs.cloud;
      const live = prev?.number && (c?.queue || []).includes(prev.number) || (c?.busy && c?.job?.requestNumber === prev?.number);
      if (prev && !live && W.AfterhoursTracker.retry) await W.AfterhoursTracker.retry(id); // an earlier try failed or was lost: send it again
      await W.AfterhoursTracker.kick();
    } catch (e) {
      Object.assign(wanted[k], { phase: 'fail', error: /unlock/i.test(e?.message) ? 'Unlock your library first' : /busy|429/i.test(e?.message) ? 'Music directory busy, tap to retry' : 'Couldn’t reach the music directory, tap to retry' });
      saveWanted(); paintRows();
    }
  }

  // ---------- songs fetched as they were listed, without a MusicBrainz recording ----------
  let noGrab = false;   // an importer from before /v1/grab
  const grabOf = s => ({ title: s.listed ? s.title : strip(s.title), artist: s.listed ? s.artist : firstArtist(s.artist), album: s.album || '', duration: s.duration || null, text: s.listed || '', ...(s.origin ? { origin: s.origin } : {}), ...(s.listed ? {} : { catalogue: true }),
    licenseConfirmed: true, licenseBasis: 'user_authorized_soulseek_download_and_private_cloud_storage' });
  const grabbing = () => Object.values(wanted).some(w => w.grab && w.number && !/fail|nomatch/.test(w.phase));
  async function sendGrab(k) {
    const w = wanted[k], T = W.AfterhoursTracker; if (!w?.grab || w.number) return;
    if (!T?.cloudState?.().connected) { if (w.phase !== 'nokey') { w.phase = 'nokey'; saveWanted(); paintRows(); } return; }
    w.triedAt = Date.now(); let r = null; try { r = await T.grab(w.grab); } catch {}
    if (wanted[k] !== w) return;
    if (r?.status === 404) {
      noGrab = true; delete wanted[k]; saveWanted();
      if (w.s.listed || w.grab.hold) return get(w.s, { another: w.another, autoplay: w.autoplay, next: w.next });
      wanted[k] = { s: w.s, phase: 'nomatch', at: Date.now() };
    } else if (r?.status === 200 || r?.status === 202) Object.assign(w, { number: r.data.requestNumber, sentAt: Date.now(), phase: 'queued' }, r.data.publishedNumber ? { done: r.data.publishedNumber } : {});
    else if (r?.status === 401) w.phase = 'nokey';
    else if (r && r.status < 500 && r.status !== 429 || r?.status === 503 && r.data?.error) Object.assign(w, { phase: 'fail', error: r.data?.error || 'The importer refused this song' });
    else w.phase = 'waking';
    saveWanted(); paintRows();
    if (w.number) T.kick?.();
  }

  // Map importer state onto a wanted song. Phases: matching, nomatch, sending, nokey, queued, searching, downloading, saving, ready, fail.
  const turned = new Set();   // addresses of copies you answered “Wrong song” to: an older status may still name them
  const heldFor = w => w.number && lastCloud()?.held?.find?.(h => h.requestNumber === w.number && !turned.has(h.hear)) || null;
  function phaseOf(w) {
    if (!w.id && !w.number) return w;
    const st = W.AfterhoursTracker?.cloudState?.() || {}, sent = w.number ? w : st.sent?.[w.id], c = st.cloud;
    if (sent?.error && !w.number) return { phase: 'fail', error: sent.error };
    if (!sent?.number) return { phase: !st.connected || /rejected/i.test(st.error || '') ? 'nokey' : st.error ? 'waking' : 'sending' };
    const n = sent.number, h = heldFor(w);
    if (h) return h.state === 'keeping' || w.kept && !h.error ? { phase: 'saving' } : { phase: 'check', error: h.error, held: { hear: h.hear, name: [h.title, h.artist].filter(Boolean).join(' · '), about: [Number(h.duration) && fmtT(h.duration), h.quality].filter(Boolean).join(' · ') } };
    if (c?.job?.requestNumber === n && c.busy) {
      const p = String(c.job.phase || '');
      if (/download/i.test(p)) return { phase: 'downloading', pct: c.job.transferPercent || 0 };
      if (/publish|encrypt|reserv|verif|check/i.test(p)) return { phase: 'saving' };
      return { phase: 'searching' };
    }
    if (c?.job?.requestNumber === n && c.job.phase === 'published') return { phase: 'saving' };
    const pos = (c?.queue || []).indexOf(n);
    if (pos >= 0) return { phase: 'queued', pos: pos + 1 + (c.busy ? 1 : 0) };
    const att = (c?.recentAttempts || []).find(a => a.requestNumber === n);
    if (att && att.phase === 'failed' && Date.parse(att.updatedAt) > w.at) return { phase: 'fail', error: att.error || 'Not found on Soulseek' };
    if (att && att.phase === 'published') return { phase: 'saving' };
    return { phase: c ? 'queued' : 'waking' };
  }
  let lastRefresh = 0;
  // “Play when ready”: next in the queue, or at once when nothing is on. A song you kept was heard already, so it never starts by itself.
  function playReady(t, heard) {
    const quiet = (() => { try { return audio.paused && !W.AfterhoursOutside?.on?.(); } catch { return false; } })();
    try { if (quiet && !heard) playTrack(t); else W.AfterhoursConnect.playNext(t); } catch { toastMsg('Ready: ' + t.title + ' · tap it to play'); }
  }
  const lastCloud = () => W.AfterhoursTracker?.cloudState?.().cloud;
  const forgotten = w => { const st = W.AfterhoursTracker?.cloudState?.() || {}, c = st.cloud; return !!c && !st.error && Date.now() - w.sentAt > 30000 && !heldFor(w) && c.job?.requestNumber !== w.number && !(c.queue || []).includes(w.number); };
  const numbered = n => { let rows = []; try { rows = (tracks || []).concat(requestedRows || []); } catch {} return rows.find(x => isOk(x) && Number(x.vault?.requestNumber) === Number(n)) || null; };
  function tick() {
    let changed = false;
    for (const k in wanted) {
      const w = wanted[k];
      if (w.grab && !w.number && !/fail|nomatch/.test(w.phase) && Date.now() - (w.triedAt || 0) > 5000) { sendGrab(k); continue; }
      const seen = w.number && lastCloud()?.recentAttempts?.find(a => a.requestNumber === w.number);
      if (seen?.phase === 'published' && seen.publishedNumber) w.done = seen.publishedNumber;
      // The importer restarted and forgot this song: ask again, three times at most.
      if (w.number && !w.done && !seen && forgotten(w)) { if (w.held) Object.assign(w, { phase: 'fail', error: 'It waited too long and was not stored, tap to get it again' }); else if ((w.again = (w.again || 0) + 1) > 3) Object.assign(w, { phase: 'fail', error: 'The importer lost this song, tap to retry' }); else { delete w.number; w.triedAt = 0; } changed = true; continue; }
      const lib = w.done ? numbered(w.done) : w.number ? null : w.id ? w.another ? W.AfterhoursTracker?.inLibrary?.({ id: w.id, another: true }) : libraryTrack({ title: w.title, artist: w.artist }) || libraryTrack(w.s) : null;
      if (lib) {
        delete wanted[k]; saveWanted(); changed = true;
        const asked = w.asked || w.at, mine = w.autoplay && lastLoadStart <= asked && Date.now() - asked < 20 * 60000;
        if (w.next) playReady(lib, w.kept); else if (mine) { try { playTrack(lib); } catch {} } else toastMsg('Ready: ' + lib.title + ' · tap it to play');
        continue;
      }
      if (!w.id && !w.number || /fail|nomatch|dropping/.test(w.phase)) continue;
      const p = w.done ? { phase: 'saving' } : phaseOf(w);
      if (p.phase === 'saving' && Date.now() - lastRefresh > 5000) { lastRefresh = Date.now(); W.AfterhoursTracker?.refreshLibrary?.(); }
      if (p.phase !== w.phase || p.pct !== w.pct || p.pos !== w.pos || p.error !== w.error || p.held && p.held.hear !== w.held?.hear) { Object.assign(w, { pct: undefined, pos: undefined, error: undefined }, p); if (p.phase === 'check') offerCheck(k, w); changed = true; }
    }
    if (changed) { saveWanted(); paintRows(); }
  }
  setInterval(() => { if (!doc.hidden && Object.keys(wanted).length) tick(); }, 1000);

  // ---------- is this the right song? ----------
  const checkId = w => 'ck:' + w.held?.hear, checking = w => !!W.AfterhoursOutside?.playing?.(checkId(w));
  function hearCheck(k) {
    const w = wanted[k], url = w?.held && W.AfterhoursTracker?.hearUrl?.(w.held.hear); if (!url) return;
    W.AfterhoursOutside?.play({ id: checkId(w), kind: 'song', title: w.s.title, by: w.s.artist, art: w.s.art || '', note: 'Is this the right song?', url,
      actions: () => wanted[k]?.phase === 'check' && wanted[k].held?.hear === w.held.hear ? [{ label: 'Keep it', main: true, run: () => answer(k, true) }, { label: 'Wrong song', run: () => answer(k, false) }] : [] });
  }
  // It has arrived: it starts by itself when nothing is on and nothing was started since you asked.
  function offerCheck(k, w) {
    w.kept = false; if (w.offered === w.held.hear) return; w.offered = w.held.hear;
    const free = (() => { try { return audio.paused && !W.AfterhoursOutside?.on?.(); } catch { return false; } })();
    if (free && lastLoadStart <= (w.asked || w.at) && Date.now() - (w.asked || w.at) < 20 * 60000) hearCheck(k); else toastMsg('Ready to check: ' + w.s.title);
  }
  async function answer(k, yes) {
    const w = wanted[k], at = w?.held?.hear; if (w?.phase !== 'check') return;
    // You have heard it, so it does not start again when it lands. What is playing goes on.
    if (yes) Object.assign(w, { phase: 'saving', kept: true, autoplay: false, error: undefined });
    else { if (W.AfterhoursOutside?.on?.(checkId(w))) W.AfterhoursOutside.close(); Object.assign(w, { phase: 'dropping' }); }
    saveWanted(); paintRows(); W.AfterhoursOutside?.repaint?.();
    let r = null; try { r = await W.AfterhoursTracker.keep(w.number, yes); } catch {}
    if (wanted[k] !== w) return;
    if (r?.status === 410) { turned.add(at); Object.assign(w, { phase: 'fail', error: 'It waited too long and was not stored, tap to get it again' }); }
    else if (r?.status === 200 || r?.status === 202) { if (!yes) { turned.add(at); Object.assign(w, { phase: 'fail', wrong: true, error: 'Not the right song, so it was not stored' }); } }
    else { Object.assign(w, { phase: 'check', kept: false }); toastMsg('The importer did not answer. Try again.'); }
    saveWanted(); paintRows(); W.AfterhoursOutside?.repaint?.(); W.AfterhoursTracker?.kick?.();
  }
  const checkHTML = s => {
    const k = sKey(s), w = wanted[k];
    if (w && !/check|fail|nomatch|nokey|dropping/.test(w.phase)) return `<div class="fa-check"><button type="button" class="fa-act fa-next" data-next="${E(k)}" aria-pressed="${!!w.next}" aria-label="Play ${E(s.title)} when ready">${w.next ? '✓' : '＋'} Play when ready</button></div>`;
    if (w?.phase !== 'check' || !w.held) return ''; const on = checking(w);
    return `<div class="fa-check" role="group" aria-label="Is this the right song?"><button type="button" class="fa-act" data-check="hear" data-key="${E(k)}" aria-label="${on ? 'Pause' : 'Listen to'} ${E(s.title)}">${on ? 'Ⅱ Pause' : '▶ Listen'}</button><button type="button" class="fa-act lib" data-check="keep" data-key="${E(k)}" aria-label="Keep ${E(s.title)}">Keep it</button><button type="button" class="fa-act fa-wrong" data-check="drop" data-key="${E(k)}" aria-label="Wrong song: ${E(s.title)}">Wrong song</button></div>`;
  };
  W.addEventListener('click', e => {
    const n = e.target.closest?.('[data-next]');
    if (n) {
      e.stopPropagation(); e.preventDefault(); const k = n.dataset.next, w = wanted[k], at = n.closest('.fa-songs'); if (!w) return;
      w.next = !w.next; saveWanted(); paintRows(); toastMsg(w.next ? (w.grab?.hold ? 'Plays next once you keep it: ' : 'Plays when ready: ') + w.s.title : 'It will not be queued: ' + w.s.title);
      [...(at?.isConnected ? at : doc).querySelectorAll('[data-next]')].find(b => b.dataset.next === k)?.focus({ preventScroll: true }); return;
    }
    const b = e.target.closest?.('[data-check]'); if (!b) return; e.stopPropagation(); e.preventDefault();
    const k = b.dataset.key; b.dataset.check === 'hear' ? hearCheck(k) : answer(k, b.dataset.check === 'keep');
  }, true);
  W.addEventListener('afterhours:outside', () => { for (const b of doc.querySelectorAll('[data-check="hear"]')) { const w = wanted[b.dataset.key], on = !!w && checking(w), text = on ? 'Ⅱ Pause' : '▶ Listen'; if (w && b.textContent !== text) { b.textContent = text; b.setAttribute('aria-label', (on ? 'Pause ' : 'Listen to ') + w.s.title); } } });
  if (Object.values(wanted).some(w => (w.id || w.number) && !/fail|nomatch/.test(w.phase))) setTimeout(() => W.AfterhoursTracker?.kick?.(), 3000);

  // ---------- rendering ----------
  let panel = null, list = [], view = null, token = 0, shown = 20, more = false, versionMode = false;
  let others = [];   // the rows of the “Get another version” window
  const owned = (s, exact) => exact ? ownedCopy(s) : libraryTrack(s);
  function host() { return q('#libraryListing'); }
  function mount() {
    if (panel?.isConnected) return panel;
    const h = host(); if (!h) return null;
    panel = doc.createElement('section'); panel.className = 'fa-panel'; panel.setAttribute('aria-live', 'polite');
    h.appendChild(panel); return panel;
  }
  function unmount() { token++; panel?.remove(); panel = null; list = []; view = null; }
  function stateOf(w) {
    const label = { matching: 'Finding…', sending: 'Sending…', waking: 'Waking…', queued: w.pos ? 'Queued #' + w.pos : 'Queued', searching: 'Searching…', downloading: Math.round(w.pct || 0) + '%', saving: 'Almost…', nokey: 'Connect', check: 'Listen', dropping: 'Removing…', nomatch: 'Not found', fail: w.wrong ? 'Try another' : 'Retry' }[w.phase] || '…';
    return { label, phase: w.phase, error: w.error || '', cls: /fail|nomatch/.test(w.phase) ? 'fail' : w.phase === 'nokey' ? '' : 'busy',
      pct: { matching: 10, sending: 18, waking: 15, queued: 22, searching: 35, downloading: 40 + 0.5 * (w.pct || 0), check: 100, dropping: 95, saving: 95 }[w.phase] || 0 };
  }
  // exact: this list shows versions, so only this very version counts as yours. at: which list the row is in.
  function actFor(s, exact = versionMode, at = `data-fa="${list.indexOf(s)}"`) {
    if (owned(s, exact)) return `<div class="fa-actions">${exact ? '' : `<button class="fa-versions" data-fa-versions="${list.indexOf(s)}" aria-label="Get another version of ${E(s.title)}">Get another</button>`}<button class="fa-act lib" ${at} aria-label="Play ${E(s.title)}">▶</button></div>`;
    const w = wanted[sKey(s)];
    if (!w) return `<button class="fa-act" ${at} aria-label="Get ${E(s.title)}, not in your library yet">＋ Get</button>`;
    if (w.phase === 'check') return '<span></span>';   // its buttons stand below it
    const { label, cls, pct } = stateOf(w);
    return `<button class="fa-act ${cls}" style="--p:${pct}%" ${at} title="${E(w.error || '')}" aria-label="${E(s.title)}: ${E(label)}">${E(label)}</button>`;
  }
  function subFor(s, exact = versionMode) {
    if (owned(s, exact)) return `<b>In your library</b> · ${E(exact && s.album || s.artist)}`;
    const w = wanted[sKey(s)];
    if (w?.phase === 'fail') return `<b style="color:#ffb3b3">${E(w.error || 'Failed')}</b>`;
    if (w?.phase === 'nomatch') return `<b style="color:#ffb3b3">No exact recording on MusicBrainz</b> · <span data-fa-deep="${list.indexOf(s)}" style="text-decoration:underline;cursor:pointer">detailed search</span>`;
    if (w?.phase === 'nokey') return `<b>Connect cloud downloads to finish</b> · it starts the moment you do`;
    if (w?.phase === 'check') return `<b>${w.error ? E(w.error) : 'Is this the right song?'}</b>${w.held?.about ? ' · ' + E(w.held.about) : ''}${w.held?.name ? ' · ' + E(w.held.name) : ''}`;
    if (w) return `<b>${E({ dropping: 'Removing it', matching: 'Matching the exact recording', sending: 'Sending to your importer', waking: 'Waking the importer (~1 min the first time)', queued: 'Queued in the cloud', searching: 'Searching Soulseek', downloading: 'Downloading', saving: 'Encrypting into your vault' }[w.phase] || 'Working')}</b>${w.grab?.hold && w.phase !== 'saving' && w.phase !== 'dropping' ? ' · you hear it first' : w.autoplay ? ' · plays when ready' : ''}`;
    return [E(s.artist), s.album && E(s.album), s.duration && fmtT(s.duration)].filter(Boolean).join(' · ');
  }
  const songHTML = s => `<div class="fa-song" role="button" tabindex="0" data-fa-row="${list.indexOf(s)}">${s.art ? `<img loading="lazy" alt="" src="${E(s.art)}">` : '<i class="fa-art0"></i>'}<div><strong>${E(s.title)}${s.explicit ? ' <small style="display:inline;font-size:10px">🅴</small>' : ''}</strong><small>${subFor(s)}</small></div>${actFor(s)}${checkHTML(s)}</div>`;
  // A song from an open source plays in full straight from there, in the player for outside sound, while the importer stores it.
  const hearId = s => 'os:' + sKey(s), hearing = s => !!W.AfterhoursOutside?.playing?.(hearId(s));
  // The songs below it are buffered next, so going down the list stays quick.
  const soon = (from, n) => { if (ask) ask.found.slice(from, from + 8).filter(s => s.stream && !owned(s, true)).slice(0, n).forEach(s => W.AfterhoursOutside?.ready(s.stream)); };
  const hear = s => { W.AfterhoursOutside?.play({ id: hearId(s), kind: 'song', title: s.title, by: s.artist, note: s.origin, url: s.stream }); const i = ask ? ask.found.indexOf(s) : -1; if (i >= 0) soon(i + 1, 3); };
  const otherHTML = (s, i, at = 'fv') => `<div class="fa-song">${s.art ? `<img loading="lazy" alt="" src="${E(s.art)}">` : '<i class="fa-art0"></i>'}<div><strong>${E(s.title)}</strong><small>${owned(s, true) || wanted[sKey(s)] ? subFor(s, true) : [at === 'fs' && s.artist && E(s.artist), s.album && E(s.album), s.year, s.duration && fmtT(s.duration), s.note].filter(Boolean).join(' · ')}</small></div>${at === 'fs' && s.stream && !owned(s, true) ? `<div class="fa-actions"><button class="fa-hear" data-hear="${i}" aria-label="${hearing(s) ? 'Pause' : 'Listen to'} ${E(s.title)}">${hearing(s) ? 'Ⅱ' : '▶'}</button>${actFor(s, true, `data-${at}="${i}"`)}</div>` : actFor(s, true, `data-${at}="${i}"`)}${checkHTML(s)}</div>`;
  function paintRows() {
    const box = q('#faVersions[open] .fa-songs');
    if (box) { const had = box.contains(doc.activeElement) && doc.activeElement.dataset.fv; box.innerHTML = others.map((s, i) => otherHTML(s, i)).join(''); if (had) box.querySelector(`[data-fv="${had}"]`)?.focus({ preventScroll: true }); }
    if (ask?.found.length) paintFound();
    paintLyrics();
    try { W.dispatchEvent(new CustomEvent('afterhours:find')); } catch {}
    if (!panel) return;
    panel.querySelectorAll('[data-fa-row]').forEach(row => { const s = list[+row.dataset.faRow]; if (s) row.outerHTML = songHTML(s); });
  }
  function draw(query, songs, g, title) {
    const el = mount(); if (!el) return;
    if (!view && g.ai?.length) { songs = songs.filter(s => g.ai.some(a => isBy(s, a.name))); g = { ...g, artists: [], albums: [] }; }   // the words themselves only find unrelated songs
    if (lyr) lyr.el.hidden = !!view;
    list = songs.slice();
    const vis = songs.slice(0, shown);
    const head = view ? `<div class="fa-h"><button class="fa-back" data-fa-back>‹ Back</button><h3>${E(title)}</h3></div>` : '';
    const chips = (who, at) => `<div class="fa-artists">${who.map((a, i) => `<button class="fa-chip" ${at}="${i}">${a.art ? `<img alt="" src="${E(a.art)}" loading="lazy">` : `<i>${E(a.name[0] || '?')}</i>`}${E(a.name)}</button>`).join('')}</div>`;
    const albums = g.albums.length ? `<div class="fa-h"><h3>Albums</h3></div><div class="fa-albums">${g.albums.map((b, i) => `<button class="fa-album" data-fa-album="${i}">${b.art ? `<img alt="" loading="lazy" src="${E(b.art.replace('200x200bb', '300x300bb'))}">` : '<i class="fa-art0" style="width:128px;height:128px;display:block"></i>'}<strong>${E(b.title)}</strong><small>${E(b.artist)}${b.year ? ' · ' + b.year : ''}</small></button>`).join('')}</div>` : '';
    const top = !versionMode && g.top, first = view ? albums : top ? `<button class="fa-who" data-fa-top>${top.art ? `<img alt="" src="${E(top.art)}">` : `<i>${E(top.name[0])}</i>`}<span style="min-width:0"><strong>${E(top.name)}</strong><small>Artist</small></span><b>All songs ›</b></button>`
      : g.ai?.length ? `<div class="fa-h"><h3>AI artists</h3><span>reported as made with AI</span></div>${chips(g.ai, 'data-fa-ai')}` : '';
    el.innerHTML = head + first + (songs.length ? `
<div class="fa-h"><h3>${view ? 'Songs' : versionMode ? 'Other versions' : 'Songs everywhere'}</h3><span class="fa-hint">${view || versionMode || explicitVersion(query) ? '' : 'tap any song: it plays now if you have it, otherwise it’s fetched and you hear it before it is kept'}</span></div>
<div class="fa-songs">${vis.map(songHTML).join('')}</div>${songs.length > shown || (more && !view) ? '<button class="fa-more" data-fa-more>Show more</button>' : ''}
${!view && g.artists.length ? `<div class="fa-h"><h3>Artists</h3></div>${chips(g.artists, 'data-fa-artist')}` : ''}
${view ? '' : albums}
${versionMode || explicitVersion(query) ? '<div class="fa-note">Catalogue metadata from Apple Music. <button data-fa-import>Import audio you own</button></div>' : '<div class="fa-note">Catalogue from Apple Music search; you hear a download before it is stored. Not seeing it? <button data-fa-mb>Search MusicBrainz</button></div>'}`
      : g.ai?.length && !view ? '' : `<div class="fa-msg">Nothing in the catalogue for “${E(query)}”.</div>${versionMode || explicitVersion(query) ? '<div class="fa-note"><button data-fa-import>Import audio you own</button></div>' : '<div class="fa-note"><button data-fa-mb>Search MusicBrainz instead</button></div>'}`);
    el.__g = g; el.__q = query;
    if (!view) { known = { query, who: g.top || null }; paintWho(); }
  }
  let known = null;   // the artist the typed words name
  function skeleton(query) { const el = mount(); if (!el || el.__q === query) return; list = []; el.__q = query; el.innerHTML = '<div class="fa-h"><h3>Catalogue</h3><span>Searching…</span></div>' + '<div class="fa-skel"></div>'.repeat(4); }
  const isCurrent = query => !input || input.value.trim() === query;
  function fallback(query, explicit = false) {
    if (!explicit && !isCurrent(query)) return;
    if (versionMode || explicitVersion(query)) { const el = mount(); if (el) { list = []; el.innerHTML = '<div class="fa-msg">Catalogue unavailable. Try again or import your own audio.</div><button class="fa-act" data-fa-import>Import audio</button>'; } return; }
    if (explicit && input) { input.value = query; offer(query); W.render?.('library-search'); }
    unmount(); try { W.AfterhoursAcquire?.search?.(query, { updateInput: false }); } catch {}
  }

  // Never swap rows under a finger: the tap would land on a different song.
  let held = false;
  doc.addEventListener('pointerdown', e => { held = !!(panel?.contains(e.target) || ask?.el.contains(e.target) || lyr?.el.contains(e.target)); }, true);
  for (const ev of ['pointerup', 'pointercancel']) doc.addEventListener(ev, () => setTimeout(() => { held = false; }, 60), true);
  const settled = async () => { const t = Date.now(); while (held && Date.now() - t < 3000) await new Promise(r => setTimeout(r, 30)); };

  async function run(query, limit = FIRST) {
    if (W.AfterhoursPersonalSearch?.parseIntent(query)) { clearTimeout(timer); ctrl?.abort(); versionMode = false; return unmount(); }
    const my = ++token; view = null;
    if (limit === FIRST) {
      shown = 20; more = false;
      if (panel?.__q !== query) {   // typing has usually drawn the preview already
        const early = preview(query);
        if (early.length) draw(query, early, groups(early, query)); else skeleton(query);
      }
    }
    try {
      const raw = await itunes({ term: query, entity: 'song', limit });
      await settled();
      if (my !== token || !isCurrent(query)) return;
      more = limit === FIRST && raw.length >= FIRST;
      const songs = tidy(raw, query);
      draw(query, songs, groups(songs, query));
    } catch (e) {
      if (e?.name === 'AbortError' || my !== token || !isCurrent(query)) return;
      if (limit !== FIRST) { toastMsg('Couldn’t load more songs.'); return; }
      fallback(query);   // offline, blocked or rate-limited (Apple allows ~20 searches/min per IP)
    }
  }
  async function openView(kind, item, from = null) {
    const my = ++token, query = panel?.__q || '', was = view;
    view = { kind, item, query, from }; shown = 50;
    const el = mount(); if (el) el.querySelector('.fa-songs')?.insertAdjacentHTML('afterbegin', '<div class="fa-skel"></div>');
    try {
      let songs = kind === 'album' ? await itunes({ id: item.id, entity: 'song', limit: 200 }) : await itunes({ term: item.name, entity: 'song', attribute: 'artistTerm', limit: 200 });
      if (kind === 'album') songs.sort((a, b) => (a.disc || 1) - (b.disc || 1) || (a.no || 0) - (b.no || 0));
      else songs = tidy(songs, '').filter(s => isBy(s, item.name));
      if (my !== token || !isCurrent(query)) return;
      draw(query, songs, { artists: [], albums: kind === 'artist' ? groups(songs, '', 20).albums : [] }, kind === 'album' ? item.title + ' · ' + item.artist : item.name);
      panel?.scrollIntoView?.({ block: 'start', behavior: 'smooth' });
    } catch (e) { if (my !== token) return; view = was; panel?.querySelector('.fa-skel')?.remove(); if (e?.name !== 'AbortError') toastMsg('Couldn’t load that ' + kind + '.'); }
  }

  // ---------- Search Soulseek: the typed words, asked of Soulseek itself, whatever the library already has ----------
  let ask = null;   // { el, query, found, run }
  const nap = ms => new Promise(r => setTimeout(r, ms));
  // The bar keeps its place from the first letter on (on a phone from the tap on the box), so typing never moves the list.
  let bar = null;
  function theBar() {
    if (bar?.isConnected) return bar;
    const h = host(); if (!h) return null;
    bar = doc.createElement('section'); bar.className = 'fa-slsk';
    bar.innerHTML = '<button type="button" class="fa-ask" disabled>Search Soulseek</button><p class="fa-msg" role="status" hidden></p><button type="button" class="fa-by" hidden></button><div class="fa-songs"></div><button type="button" class="fa-more" hidden>Show more</button>';
    let at = q('#rows')?.closest('table'); while (at && at.parentNode !== h) at = at.parentNode;
    h.insertBefore(bar, at || h.firstChild);
    bar.querySelector('.fa-ask').onclick = () => { if (ask) askSoulseek(ask); };
    bar.querySelector('.fa-songs').onclick = e => { const b = e.target.closest('[data-fs]'), s = b && ask?.found[+b.dataset.fs]; if (s) press(s, { another: true, autoplay: false }); const h = e.target.closest('[data-hear]'), x = h && ask?.found[+h.dataset.hear]; if (x) hear(x); };
    for (const type of ['pointerdown', 'pointerover']) bar.querySelector('.fa-songs').addEventListener(type, e => { const b = e.target.closest('[data-hear],[data-fs]'); const s = b && ask?.found[+(b.dataset.hear ?? b.dataset.fs)]; if (s?.stream) W.AfterhoursOutside?.ready(s.stream); }, { passive: true });
    addEventListener('afterhours:outside', () => { if (ask?.found.some(s => s.stream)) for (const b of ask.el.querySelectorAll('[data-hear]')) { const s = ask.found[+b.dataset.hear], on = s && hearing(s); if (s) { b.textContent = on ? 'Ⅱ' : '▶'; b.setAttribute('aria-label', (on ? 'Pause ' : 'Listen to ') + s.title); } } });
    bar.querySelector('.fa-by').onclick = () => { if (ask && known?.query === ask.query && known.who && mount()) openView('artist', known.who); };
    bar.querySelector('.fa-more').onclick = () => { if (ask) { ask.shown += 30; paintFound(); } };
    return bar;
  }
  function offer(query) {
    if (W.AfterhoursPersonalSearch?.isPrivateDraft(query)) query = '';
    byLyrics(query);
    const el = theBar(); if (!el) return;
    el.classList.toggle('on', !!query);
    if (query.replace(/\s/g, '').length < 3) query = '';
    if ((ask?.query || '') === query) return;
    if (ask) { ask.run++; W.AfterhoursOutside?.unready?.(); }
    ask = query ? { el, query, found: [], run: 0, shown: 30 } : null;
    const b = el.querySelector('.fa-ask'), p = el.querySelector('.fa-msg');
    b.disabled = !query; b.innerHTML = query ? `Search Soulseek for <b>“${E(query)}”</b>` : 'Search Soulseek';
    p.textContent = ''; p.hidden = true; el.querySelector('.fa-songs').replaceChildren(); el.querySelector('.fa-more').hidden = true; paintWho();
  }
  // Soulseek had nothing for an artist's name: their songs, each searched for by itself, are one tap away.
  function paintWho() {
    const b = bar?.querySelector('.fa-by'); if (!b) return;
    const who = ask?.none && known?.query === ask.query ? known.who : null;
    b.hidden = !who; b.textContent = who ? 'See songs by ' + who.name : '';
  }
  function paintFound() {
    const box = ask.el.querySelector('.fa-songs'), had = box.contains(doc.activeElement) && doc.activeElement.dataset.fs;
    box.innerHTML = ask.found.slice(0, ask.shown).map((s, i) => otherHTML(s, i, 'fs')).join('');
    ask.el.querySelector('.fa-more').hidden = ask.found.length <= ask.shown;
    if (had) box.querySelector(`[data-fs="${had}"]`)?.focus({ preventScroll: true });
  }
  async function askSoulseek(a) {
    const T = W.AfterhoursTracker, my = ++a.run, here = () => ask === a && a.run === my;
    const say = m => { const p = a.el.querySelector('.fa-msg'); if (p.textContent !== m) p.textContent = m; p.hidden = !m; };
    if (!T?.cloudState?.().connected) { say('Connect cloud downloads first, then search again.'); return T?.open?.(); }
    a.found = []; a.shown = 30; a.none = false; paintFound(); paintWho(); say('Searching Soulseek…');
    const until = Date.now() + 150000; let shownFor = '';
    while (here() && Date.now() < until) {
      let r = null; try { r = await T.soulseek(a.query); } catch {}
      if (!here()) return;
      if (r?.status === 401) return say('The importer key was rejected. Enter it again on the Requests page.');
      if (r?.status === 404) return say('Your importer is an older version without Soulseek search. Update it, then try again.');
      if (r?.status === 422) return say(r.data.error || 'Try other words.');
      if (r?.status !== 200) say(r?.status === 429 ? 'Waiting for another search to finish…' : 'Waking the importer (~1 min the first time)…');
      else {
        const items = Array.isArray(r.data.items) ? r.data.items : [], sig = JSON.stringify(items);
        await settled(); if (!here()) return;
        if (sig !== shownFor) { shownFor = sig; a.found = items.map(x => ({ title: String(x.title || ''), artist: String(x.artist || ''), album: String(x.album || ''), duration: Number(x.duration) || null, path: String(x.path || ''), listed: a.query, origin: x.origin ? String(x.origin) : '', stream: x.origin && /^https:\/\//.test(x.stream) ? String(x.stream) : '', note: String(x.format || (x.flac ? 'FLAC' : 'MP3 320')) + ' · ' + (x.origin ? String(x.origin) : (Number(x.peers) || 1) + (x.peers > 1 ? ' people have it' : ' person has it')) })); paintFound(); soon(0, 4); }
        if (r.data.state === 'failed') return say('Soulseek did not answer. Tap to search again.');
        if (r.data.state === 'done') { a.none = !r.data.soulseekDown && !items.some(x => !x.origin); paintWho(); }
        if (r.data.state === 'done') return say(items.length ? r.data.soulseekDown ? 'Soulseek did not answer. These come from the other sources.' : '' : 'Nothing on Soulseek or the other sources for these words. Try fewer words.');
        say(a.found.some(s => !s.origin) ? 'Looking for more…' : 'Searching Soulseek…');
      }
      await nap(r?.status !== 200 ? 4000 : a.found.some(s => !s.origin) ? 1500 : 600);
    }
    if (here()) say('The importer did not answer. Tap to search again.');
  }

  // ---------- by lyrics: a line you remember finds the song ----------
  let lyr = null, lyrTimer = null;   // { el, query, mine, found, state }
  const lyrCache = new Map(), AUTO = 4;
  const lyrOwned = s => s.track || libraryTrack(s);
  function dropLyrics() { clearTimeout(lyrTimer); lyr?.el.remove(); lyr = null; }
  function byLyrics(query) {
    const ws = words(query).length, h = host();
    if (lyr?.query === query && lyr.el.isConnected) return;
    if (ws < 2 || query.replace(/\s/g, '').length < 6 || query.length > 160 || !h || versionMode || explicitVersion(query) || asksAI(query) || W.AfterhoursPersonalSearch?.parseIntent(query)) return dropLyrics();
    clearTimeout(lyrTimer); lyr?.el.remove();
    const el = doc.createElement('section'); el.className = 'fa-lyr'; el.setAttribute('aria-live', 'polite');
    const l = lyr = { el, query, mine: [], found: lyrCache.get(query) || [], state: lyrCache.has(query) ? 'done' : ws >= AUTO ? 'wait' : ws === 3 ? 'ask' : 'off' };   // two words are mostly a name: only your own songs are looked through

    if (!W.AfterhoursTracker?.cloudState?.().connected && l.state !== 'done') l.state = 'off';
    if (panel?.parentNode === h) h.insertBefore(el, panel); else h.appendChild(el);
    el.onclick = e => {
      if (e.target.closest('[data-lyr-ask]')) return askLyrics(l);
      const b = e.target.closest('[data-fl]'), s = b && rowsOf(l)[+b.dataset.fl]; if (!s) return;
      const t = lyrOwned(s); if (t) { try { playTrack(t); } catch {} } else press(s);
    };
    paintLyrics();
    lyrTimer = setTimeout(async () => {
      let mine = []; try { mine = await W.AfterhoursLyrics?.search?.(query) || []; } catch {}
      if (lyr !== l) return;
      if (mine.length) { await settled(); if (lyr !== l) return; l.mine = mine.map(m => ({ title: m.track.title, artist: m.track.artist, album: m.track.album, duration: m.track.duration, art: '', line: m.line, track: m.track })); paintLyrics(); }
      if (l.state === 'wait') lyrTimer = setTimeout(() => { if (lyr === l) askLyrics(l); }, 450);
    }, 250);
  }
  const rowsOf = l => l.mine.concat(l.found.filter(s => { const t = libraryTrack(s); return !t || !l.mine.some(m => m.track === t); }));
  function paintLyrics() {
    const l = lyr; if (!l) return;
    const rows = rowsOf(l), had = l.el.contains(doc.activeElement) && doc.activeElement.dataset.fl;
    const html = (rows.length || l.state === 'busy' || l.state === 'wait' ? `<div class="fa-h"><h3>By lyrics</h3>${l.state === 'busy' || l.state === 'wait' ? '<span>Searching…</span>' : ''}</div>` : '') + (rows.length ? `<div class="fa-songs">${rows.map((s, i) => {
      const t = lyrOwned(s);
      return `<div class="fa-song">${t ? art(t) : s.art ? `<img loading="lazy" alt="" referrerpolicy="no-referrer" src="${E(s.art)}">` : '<i class="fa-art0"></i>'}<div><strong>${E(s.title)}</strong><small>${t ? '<b>In your library</b> · ' + E(s.artist) : wanted[sKey(s)] ? subFor(s) : [E(s.artist), s.duration && fmtT(s.duration)].filter(Boolean).join(' · ')}</small>${s.line ? `<small class="fa-line">“${E(s.line)}”</small>` : ''}</div>${t ? `<button class="fa-act lib" data-fl="${i}" aria-label="Play ${E(s.title)}">▶</button>` : actFor(s, false, `data-fl="${i}"`) + checkHTML(s)}</div>`;
    }).join('')}</div>` : l.state === 'busy' || l.state === 'wait' ? '<div class="fa-skel"></div>' : '')
      + (l.state === 'ask' ? '<button type="button" class="fa-more" data-lyr-ask>Search lyrics for these words</button>' : l.state === 'none' ? '<div class="fa-msg">No song found with these words in its lyrics.</div>' : l.state === 'fail' ? '<button type="button" class="fa-more" data-lyr-ask>Lyrics search did not answer. Try again</button>' : '');
    if (l.html === html) return;
    l.html = html; l.el.innerHTML = html;
    if (had) l.el.querySelector(`[data-fl="${had}"]`)?.focus({ preventScroll: true });
  }
  async function askLyrics(l) {
    const asked = l.state === 'ask' || l.state === 'fail';   // a tap gets an answer in words, also when there is nothing
    l.state = 'busy'; paintLyrics();
    let r = null; try { r = await W.AfterhoursTracker.lyrics(l.query); } catch {}
    if (r?.status === 200 && Array.isArray(r.data.items)) {
      const items = r.data.items.filter(x => x?.title && x.artist).map(x => ({ title: String(x.title), artist: String(x.artist), album: String(x.album || ''), duration: Number(x.duration) || null, art: /^https:/.test(x.art) ? x.art : '', line: String(x.line || '') }));
      lyrCache.set(l.query, items); if (lyrCache.size > 50) lyrCache.delete(lyrCache.keys().next().value);
      await settled(); l.found = items; l.state = items.length || !asked ? 'done' : 'none';
    } else { await settled(); l.state = r?.status === 404 || r?.status === 401 || r?.status === 422 ? 'off' : 'fail'; }
    if (lyr === l) paintLyrics();
  }

  // One tap on a song's button: get it, try again, or show what is missing.
  function press(s, options) {
    const w = wanted[sKey(s)]; if (w?.next) options = { next: true, ...options };   // trying again keeps what you asked for
    if (w?.phase === 'nokey') return W.AfterhoursTracker?.open?.();
    if (w?.phase === 'check') return hearCheck(sKey(s));
    if (w && /fail/.test(w.phase)) { delete wanted[sKey(s)]; saveWanted(); }
    if (w && w.phase === 'nomatch') { delete wanted[sKey(s)]; saveWanted(); return fallback(strip(s.title) + ' - ' + firstArtist(s.artist), true); }
    return get(s, { hold: true, ...options });
  }

  doc.addEventListener('click', e => {
    if (!panel || !panel.contains(e.target)) return;
    const t = e.target.closest('[data-fa],[data-fa-row],[data-fa-versions],[data-fa-import],[data-fa-artist],[data-fa-album],[data-fa-top],[data-fa-ai],[data-fa-more],[data-fa-back],[data-fa-mb],[data-fa-deep]');
    if (!t) return;
    const d = t.dataset;
    if (d.faImport !== undefined) { e.stopPropagation(); q('#importDialog')?.showModal(); return; }
    if (d.faVersions !== undefined) { e.stopPropagation(); const s = list[+d.faVersions]; if (s) versions(s); return; }
    if (d.faDeep !== undefined) { const s = list[+d.faDeep]; e.stopPropagation(); if (s) fallback(strip(s.title) + ' - ' + firstArtist(s.artist), true); return; }
    if (d.fa !== undefined || d.faRow !== undefined) {
      const s = list[+(d.fa ?? d.faRow)]; if (!s) return;
      return press(s, versionMode ? { another: true } : {});
    }
    if (d.faTop !== undefined) return openView('artist', panel.__g.top);
    if (d.faAi !== undefined) return openView('artist', panel.__g.ai[+d.faAi]);
    if (d.faArtist !== undefined) return openView('artist', panel.__g.artists[+d.faArtist]);
    if (d.faAlbum !== undefined) return openView('album', panel.__g.albums[+d.faAlbum], view);
    if (d.faMore !== undefined) { shown += 30; if (more && !view) return run(panel.__q, FULL); const g = panel.__g; draw(panel.__q, list, g, view ? (view.kind === 'album' ? view.item.title + ' · ' + view.item.artist : view.item.name) : ''); return; }
    if (d.faBack !== undefined) { const v = view; if (v?.from) return openView(v.from.kind, v.from.item, v.from.from); view = null; shown = 20; return v ? run(v.query) : null; }
    if (d.faMb !== undefined) return fallback(panel.__q);
  });
  doc.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('.fa-song')) { e.preventDefault(); e.target.click(); } });
  // An older importer needs the exact recording first: resolve the MusicBrainz match while the finger is still down: the tap then has nothing left to wait for.
  let pre = null;
  doc.addEventListener('pointercancel', () => { clearTimeout(pre); });
  doc.addEventListener('scroll', () => clearTimeout(pre), true);
  doc.addEventListener('pointerdown', e => { clearTimeout(pre); pre = setTimeout(() => prefetch(e), 150); }, { passive: true });
  function prefetch(e) {
    const row = panel?.contains(e.target) && e.target.closest('[data-fa-row]');
    const s = row && list[+row.dataset.faRow];
    if (s && noGrab && !owned(s, versionMode) && !wanted[sKey(s)] && lsGet(CONSENT, false)) resolve(s, versionMode || versionKey(s) !== '00000').catch(() => {});
  }

  let timer = null;
  const input = q('#search');
  theBar();
  // Cancel immediately, including the gap before the next debounced lookup.
  // Detach the shared promise too, so typing ab → abc → ab starts a fresh request.
  let composing = false;
  function cancelLookup() {
    clearTimeout(timer); ++token;
    flying = null; ctrl?.abort(); ctrl = null;
  }
  function onInput(event) {
    cancelLookup(); view = null; shown = 20; more = false;
    if (composing || event?.isComposing) return;
    const v = input.value.trim();
    offer(v);
    if (W.AfterhoursPersonalSearch?.isPrivateDraft(v)) { ctrl?.abort(); versionMode = false; W.AfterhoursAcquire?.clear?.(); return unmount(); }
    if (v.length < 2) { versionMode = false; return unmount(); }
    W.AfterhoursAcquire?.clear?.();
    skeleton(v);
    timer = setTimeout(() => { if (isCurrent(v)) { const early = preview(v); if (early.length) draw(v, early, groups(early, v)); run(v); } }, pause());
  }
  input?.addEventListener('compositionstart', () => { composing = true; cancelLookup(); });
  input?.addEventListener('compositionend', () => { composing = false; onInput(); });
  input?.addEventListener('input', onInput);
  input?.addEventListener('focus', () => W.AfterhoursTracker?.warm?.());
  input?.addEventListener('keydown', e => { if (e.key === 'Enter' && !composing && !e.isComposing) { clearTimeout(timer); const v = input.value.trim(); if (v.length >= 2) run(v); } });
  // app.js clears #search programmatically when switching views; drop the panel with it.
  setInterval(() => { if ((panel || ask || bar?.classList.contains('on') && !input?.value.trim()) && (!input || input.value.trim().length < 2)) clear(); }, 350);
  function clear() { cancelLookup(); versionMode = false; offer(''); unmount(); W.AfterhoursAcquire?.clear?.(); }
  function versions(s) {
    let d = q('#faVersions');
    if (!d) { d = doc.createElement('dialog'); d.id = 'faVersions'; d.className = 'modal'; doc.body.appendChild(d); }
    d.innerHTML = '<button type="button" class="close" aria-label="Close">✕</button><h2>Get another version</h2><p>' + E(s.title) + ' · ' + E(s.artist) + '</p><div class="fa-version-options">' + ['Instrumental','Acoustic','Live','Remix','Other versions'].map(v => '<button type="button" data-version="' + E(v) + '">' + E(v) + '</button>').join('') + '</div><div class="fa-songs" aria-live="polite"></div><p class="fa-msg" role="status">Looking for other versions…</p><p class="fa-note">Each one is searched on Soulseek and added next to the copy you have. <button type="button" data-own>Import audio you own</button></p>';
    others = [];
    d.querySelector('[data-own]').onclick = () => { d.close(); q('#importDialog')?.showModal(); };
    d.querySelector('.fa-songs').onclick = e => { const b = e.target.closest('[data-fv]'), x = b && others[+b.dataset.fv]; if (!x) return; const w = wanted[sKey(x)]; if (owned(x, true) || /nokey|nomatch/.test(w?.phase || '')) d.close(); press(x, { another: true, autoplay: false }); };
    d.querySelector('.close').onclick = () => d.close();
    d.querySelector('.fa-version-options').onclick = e => { const v = e.target.closest('[data-version]')?.dataset.version; if (!v || !input) return; d.close(); versionMode = true; input.value = [strip(s.title), s.artist, v === 'Other versions' ? '' : v].filter(Boolean).join(' '); input.focus(); input.dispatchEvent(new Event('input', { bubbles:true })); };
    d.onclose = () => { others = []; d.querySelector('.fa-songs').replaceChildren(); };
    d.showModal(); listOthers(d, s);
  }
  async function listOthers(d, s) {
    const msg = d.querySelector('.fa-msg'), name = base(s.title), who = firstArtist(s.artist), here = () => d.open && d.contains(msg);
    try {
      const found = await itunes({ term: name + ' ' + who, entity: 'song', limit: FULL });
      if (!here()) return;
      others = tidy(found.filter(x => N(base(x.title)) === N(name) && artistSim(x.artist, s.artist) >= .45), name + ' version').slice(0, 25);
      msg.textContent = others.length ? '' : 'No other versions in the catalogue. Try one of the buttons above.'; msg.hidden = !!others.length;
      paintRows();
    } catch { if (here()) msg.textContent = 'Couldn’t load the versions. Try one of the buttons above.'; }
  }
  // For lists elsewhere (Trending). s.ref is that list's own id for the song.
  const download = s => press(s, { autoplay: false, hold: false });
  const status = ref => { const w = Object.values(wanted).find(w => w.s?.ref === ref); return w ? { ...stateOf(w), song: w.s } : null; };
  function search(v) {
    const query = String(v).trim();
    // A focused draft belongs to the keyboard. Never replay an older query over it.
    if (input && (composing || (doc.activeElement === input && input.value && !isCurrent(query)))) return;
    versionMode = false;
    if (input) {
      if (!isCurrent(query)) input.value = v;
      offer(query);
    }
    clearTimeout(timer);
    return run(query);
  }
  W.AfterhoursFind = { search, versions, clear, _versionKey: versionKey, _sameVersion: sameVersion, get, download, status, have, _ownedCopy: ownedCopy, resolve, wanted: () => ({ ...wanted }), grabbing, _pick: pick, _strip: strip, _preview: preview, _artist: artistOf, _asksAI: asksAI };
})();
