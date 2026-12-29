'use strict';
// findall.js — "search everything, tap to play" (Claude-owned).
// Typing in #search shows songs, artists and albums from the whole Apple Music catalogue (public iTunes
// Search API, CORS-enabled, cover art + exact durations). A song already in the library plays at once.
// Tapping one that isn't: it's matched to the exact MusicBrainz recording + release (same rules as the
// discovery dialog), saved as an authorized request, sent to the Render importer immediately
// (AfterhoursTracker.kick), tracked live in the row, and played the moment it lands in the vault.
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
.fa-songs{display:grid;gap:2px}
.fa-song{display:grid;grid-template-columns:48px minmax(0,1fr) auto;gap:12px;align-items:center;padding:7px 8px;border-radius:12px;cursor:pointer}
.fa-song:hover,.fa-song:focus-visible{background:#ffffff0d;outline:none}
.fa-song img,.fa-art0{width:48px;height:48px;border-radius:8px;object-fit:cover;background:#ffffff12}
.fa-song strong{display:block;font-size:14px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.fa-song small{display:block;color:var(--muted,#9999a7);font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;margin-top:2px}
.fa-song small b{color:var(--accent,#c3ef87);font-weight:600}
.fa-act{border:1px solid color-mix(in srgb,var(--accent,#c3ef87) 60%,transparent);background:color-mix(in srgb,var(--accent,#c3ef87) 14%,transparent);color:var(--accent,#c3ef87);border-radius:999px;min-width:44px;height:36px;padding:0 13px;font:600 13px 'DM Sans',sans-serif;cursor:pointer;white-space:nowrap}
.fa-actions{display:flex;align-items:center;gap:4px}.fa-versions{font-size:12px;color:var(--accent);min-height:44px;padding:0 6px}.fa-act.lib{background:var(--accent,#c3ef87);color:#111}
.fa-act.busy{border-color:var(--line,#282830);background:none;color:var(--muted,#9999a7);font-weight:500;position:relative;overflow:hidden}
.fa-act.busy::after{content:'';position:absolute;left:0;bottom:0;height:2px;width:var(--p,30%);background:var(--accent,#c3ef87);transition:width .6s}
.fa-act.fail{border-color:#ff8a8a66;color:#ffb3b3;background:none}
.fa-albums{display:flex;gap:12px;overflow-x:auto;padding:2px 2px 8px;scroll-snap-type:x mandatory;scrollbar-width:none}.fa-albums::-webkit-scrollbar{display:none}
.fa-album{flex:0 0 128px;scroll-snap-align:start;cursor:pointer;border:0;background:none;color:inherit;text-align:left;padding:0}
.fa-album img{width:128px;height:128px;border-radius:10px;object-fit:cover;background:#ffffff12;display:block}
.fa-album strong{display:block;font-size:13px;margin-top:6px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.fa-album small{display:block;color:var(--muted,#9999a7);font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.fa-more{border:1px solid var(--line,#282830);background:none;color:var(--text,#f3f1f4);border-radius:999px;padding:8px 16px;margin:8px 2px;cursor:pointer;font:500 13px 'DM Sans',sans-serif}
.fa-msg{color:var(--muted,#9999a7);font-size:13px;padding:6px 2px}
.fa-note{color:var(--muted,#9999a7);font-size:11px;margin:10px 2px 0}.fa-note button{all:unset;color:var(--accent,#c3ef87);cursor:pointer;text-decoration:underline}
.fa-skel{height:56px;border-radius:12px;margin:3px 0;background:linear-gradient(90deg,#ffffff08,#ffffff15,#ffffff08);background-size:200% 100%;animation:fash 1.2s linear infinite}
.fa-back{all:unset;cursor:pointer;color:var(--accent,#c3ef87);font-size:14px;white-space:nowrap;flex:none}.fa-h:has(.fa-back){align-items:center}
#libraryListing:has(.fa-song) #empty{display:none!important}
@keyframes fash{to{background-position:-200% 0}}
#faVersions .fa-version-options{display:flex;flex-wrap:wrap;gap:8px;margin:16px 0}#faVersions .fa-version-options button{border:1px solid var(--line);border-radius:999px;padding:10px 14px;min-height:44px}#faConsent p{line-height:1.45}#faConsent .row{display:flex;gap:10px;justify-content:flex-end;margin-top:12px}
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
  function libraryTrack(t) {
    try { const x = W.AfterhoursAcquire?.libraryTrack?.(t); if (x && sameVersion(x,t)) return x; } catch {}
    let rows = []; try { rows = (tracks || []).concat(requestedRows || []); } catch {}
    const ok = x => { try { return playable(x); } catch { return !!(x.src || x.vault) && !x.missing; } };
    const k = keyOf(t), k2 = N(strip(t.title)) + '|' + N(firstArtist(t.artist));
    return rows.find(x => ok(x) && sameVersion(x,t) && (keyOf(x) === k || (N(strip(x.title)) + '|' + N(firstArtist(x.artist))) === k2)) || null;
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
  function groups(songs, query) {
    const qn = N(query), artists = new Map(), albums = new Map();
    songs.forEach((s, i) => {
      const w = 1 / (1 + i / 6);
      // Credits like "Pritam, Arijit Singh & Amitabh Bhattacharya" become one chip per person.
      String(s.artist).split(/\s*(?:,|&|\bx\b|\bfeat\.?|\bft\.?)\s*/i).map(x => x.trim()).filter(Boolean).forEach((name, j) => {
        const id = N(name), a = artists.get(id) || { name, id: null, art: s.art, w: 0 };
        a.w += w / (1 + j) + (id.includes(qn) || qn.includes(id) ? 2 : 0); artists.set(id, a);
      });
      const b = albums.get(s.albumId) || { title: s.album, artist: s.artist, id: s.albumId, art: s.art, year: s.year, w: 0 };
      b.w += w + (N(s.album).includes(qn) ? 1.5 : 0); albums.set(s.albumId, b);
    });
    return {
      artists: [...artists.values()].filter(a => a.name && !/various artists/i.test(a.name)).sort((x, y) => y.w - x.w).slice(0, 5),
      albums: [...albums.values()].filter(b => b.title && b.id).sort((x, y) => y.w - x.w).slice(0, 10),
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
  function pick(recs, s) {
    let best = null;
    for (const r of recs || []) {
      if (!r?.id || !r.duration || !r.releases?.length) continue;
      if (JUNK.test(r.title + ' ' + r.artist) && !JUNK.test(s.title)) continue;
      const dt = s.duration ? Math.abs(r.duration - s.duration) : 0;
      if (s.duration && dt > 6) continue;
      const ts = sim(r.title, s.title), as = artistSim(r.artist, s.artist);
      if (ts < 0.6 || as < 0.45) continue;
      const score = ts * 3 + as * 2 + (s.duration ? (dt <= 2 ? 3 : dt <= 4 ? 1.5 : 0.5) : 0) + 0.3 * Math.log2(1 + (r.releaseCount || r.releases.length));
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
  function resolve(s) {
    const k = keyOf(s) + '|' + versionKey(s) + '|' + s.duration;
    if (resolving.has(k)) return resolving.get(k);
    const p = (async () => {
      const meta = (route, params) => W.AfterhoursStats.metadata(route, params);
      if (!W.AfterhoursStats?.metadata) throw Error('Unlock your library first.');
      const title = strip(s.title);
      // Apple often credits composers first ("Mithoon & Arijit Singh"); MusicBrainz may credit only the singer.
      const parts = [...new Set(String(s.artist).split(/\s*(?:,|&|\bx\b|\bfeat\.?|\bft\.?|\bwith\b)\s*/i).map(x => x.trim()).filter(Boolean))].slice(0, 3);
      const tries = parts.map(artist => ({ title, artist }));
      if (parts.length > 1) tries.push({ title, artist: s.artist });
      for (const t of tries) { const d = await meta('match', t); const m = pick(d.recordings, s); if (m) return m; }
      const d = await meta('discover', { title }); return pick(d.recordings, s);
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
        d.innerHTML = `<h2>Get songs in one tap</h2><p>Tapping a song you don't have yet finds that exact recording, downloads it from Soulseek peers through your cloud importer, stores it encrypted in your private vault and plays it when it lands.</p><p><b>Each tap is your authorization for that one recording:</b> you confirm you have permission to download it and to store and stream it privately.</p><label class="discovery-license"><input type="checkbox" id="faConsentBox"> I understand, and I'll only tap songs I'm authorized to get.</label><div class="row"><button type="button" data-no>Not now</button><button type="button" class="green" data-yes disabled>Get it</button></div>`;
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
  for (const k in wanted) if (!wanted[k].id && wanted[k].phase === 'matching') delete wanted[k];
  const sKey = s => N(strip(s.title)) + '|' + N(s.artist) + '|' + (s.duration || '');
  // A requested song only auto-plays if nothing else was started since you asked (kept across reloads)
  // and it arrives within 20 minutes; otherwise it waits in your library with a toast.
  const LLS = 'afterhours.findall.lastLoad';
  let lastLoadStart = +lsGet(LLS, 0) || 0;
  W.addEventListener('afterhours:loadstart', () => { lastLoadStart = Date.now(); lsSet(LLS, lastLoadStart); });

  async function get(s) {
    const k = sKey(s), lib = libraryTrack(s);
    if (lib) { try { playTrack(lib); } catch {} return; }
    if (wanted[k] && !/fail|nomatch/.test(wanted[k].phase)) { if (W.AfterhoursTracker?.open && !wanted[k].id) return; return; }
    W.AfterhoursTracker?.warm?.();
    if (!(await consent())) return;
    wanted[k] = { s, phase: 'matching', at: Date.now(), asked: Date.now(), autoplay: true }; saveWanted(); paintRows();
    try {
      const m = await resolve(s);
      if (!m) { Object.assign(wanted[k], { phase: 'nomatch' }); saveWanted(); paintRows(); return; }
      const { r, rel } = m, id = r.id + ':' + rel.id;
      // If an earlier request already brought this recording in, just play it.
      const have = libraryTrack(r);
      if (have) { delete wanted[k]; saveWanted(); try { playTrack(have); } catch {} paintRows(); return; }
      const ad = W.AfterhoursDiscoveryAdapter;
      if (!ad) throw Error('Unlock your library first.');
      const journal = ad.journal();
      journal.discoveryRequests = journal.discoveryRequests || [];
      const already = (ad.aggregate()?.discoveryRequests || journal.discoveryRequests).some(x => x.id === id && x.licenseConfirmed);
      if (!already) {
        journal.discoveryRequests.push({ id, recordingId: r.id, releaseId: rel.id, title: r.title, artist: r.artist, album: rel.title, duration: r.duration, tags: r.tags || [], licenseConfirmed: true, licenseBasis: 'user_authorized_soulseek_download_and_private_cloud_storage', updatedAt: Date.now(), via: 'one-tap' });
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

  // Map importer state onto a wanted song. Phases: matching, nomatch, sending, nokey, queued, searching, downloading, saving, ready, fail.
  function phaseOf(w) {
    if (!w.id) return w;
    const st = W.AfterhoursTracker?.cloudState?.() || {}, sent = st.sent?.[w.id], c = st.cloud;
    if (sent?.error) return { phase: 'fail', error: sent.error };
    if (!sent?.number) return { phase: !st.connected || /rejected/i.test(st.error || '') ? 'nokey' : st.error ? 'waking' : 'sending' };
    const n = sent.number;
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
  function tick() {
    let changed = false;
    for (const k in wanted) {
      const w = wanted[k];
      const lib = w.id ? libraryTrack({ title: w.title, artist: w.artist }) || libraryTrack(w.s) : null;
      if (lib) {
        delete wanted[k]; saveWanted(); changed = true;
        const asked = w.asked || w.at, mine = w.autoplay && lastLoadStart <= asked && Date.now() - asked < 20 * 60000;
        if (mine) { try { playTrack(lib); } catch {} } else toastMsg('Ready: ' + lib.title + ' · tap it to play');
        continue;
      }
      if (!w.id || /fail|nomatch/.test(w.phase)) continue;
      const p = phaseOf(w);
      if (p.phase === 'saving' && Date.now() - lastRefresh > 5000) { lastRefresh = Date.now(); W.AfterhoursTracker?.refreshLibrary?.(); }
      if (p.phase !== w.phase || p.pct !== w.pct || p.pos !== w.pos || p.error !== w.error) { Object.assign(w, { pct: undefined, pos: undefined, error: undefined }, p); changed = true; }
    }
    if (changed) { saveWanted(); paintRows(); }
  }
  setInterval(() => { if (!doc.hidden && Object.keys(wanted).length) tick(); }, 1000);
  if (Object.values(wanted).some(w => w.id && !/fail|nomatch/.test(w.phase))) setTimeout(() => W.AfterhoursTracker?.kick?.(), 3000);

  // ---------- rendering ----------
  let panel = null, list = [], view = null, token = 0, shown = 20, more = false, versionMode = false;
  const alternate = s => versionMode || explicitVersion(input?.value || '') || versionKey(s) !== '00000';
  function host() { return q('#libraryListing'); }
  function mount() {
    if (panel?.isConnected) return panel;
    const h = host(); if (!h) return null;
    panel = doc.createElement('section'); panel.className = 'fa-panel'; panel.setAttribute('aria-live', 'polite');
    h.appendChild(panel); return panel;
  }
  function unmount() { token++; panel?.remove(); panel = null; list = []; view = null; }
  function actFor(s) {
    if (libraryTrack(s)) return `<div class="fa-actions"><button class="fa-versions" data-fa-versions="${list.indexOf(s)}" aria-label="Find other versions of ${E(s.title)}">Versions</button><button class="fa-act lib" data-fa="${list.indexOf(s)}" aria-label="Play ${E(s.title)}">▶</button></div>`;
    if (alternate(s)) return `<button class="fa-act" data-fa-import aria-label="Import your audio for ${E(s.title)}">＋ Import</button>`;
    const w = wanted[sKey(s)];
    if (!w) return `<button class="fa-act" data-fa="${list.indexOf(s)}" aria-label="Get ${E(s.title)}, not in your library yet">＋ Get</button>`;
    const label = { matching: 'Finding…', sending: 'Sending…', waking: 'Waking…', queued: w.pos ? 'Queued #' + w.pos : 'Queued', searching: 'Searching…', downloading: Math.round(w.pct || 0) + '%', saving: 'Almost…', nokey: 'Connect', nomatch: 'Not found', fail: 'Retry' }[w.phase] || '…';
    const cls = /fail|nomatch/.test(w.phase) ? 'fail' : w.phase === 'nokey' ? '' : 'busy';
    const pct = { matching: 10, sending: 18, waking: 15, queued: 22, searching: 35, downloading: 40 + 0.5 * (w.pct || 0), saving: 95 }[w.phase] || 0;
    return `<button class="fa-act ${cls}" style="--p:${pct}%" data-fa="${list.indexOf(s)}" title="${E(w.error || '')}" aria-label="${E(s.title)}: ${E(label)}">${E(label)}</button>`;
  }
  function subFor(s) {
    if (libraryTrack(s)) return `<b>In your library</b> · ${E(s.artist)}`;
    const w = wanted[sKey(s)];
    if (w?.phase === 'fail') return `<b style="color:#ffb3b3">${E(w.error || 'Failed')}</b>`;
    if (w?.phase === 'nomatch') return `<b style="color:#ffb3b3">No exact recording on MusicBrainz</b> · <span data-fa-deep="${list.indexOf(s)}" style="text-decoration:underline;cursor:pointer">detailed search</span>`;
    if (w?.phase === 'nokey') return `<b>Connect cloud downloads to finish</b> · it starts the moment you do`;
    if (w) return `<b>${E({ matching: 'Matching the exact recording', sending: 'Sending to your importer', waking: 'Waking the importer (~1 min the first time)', queued: 'Queued in the cloud', searching: 'Searching Soulseek', downloading: 'Downloading', saving: 'Encrypting into your vault' }[w.phase] || 'Working')}</b> · plays when ready`;
    return [E(s.artist), s.album && E(s.album), s.duration && fmtT(s.duration)].filter(Boolean).join(' · ');
  }
  const songHTML = s => `<div class="fa-song" role="button" tabindex="0" data-fa-row="${list.indexOf(s)}">${s.art ? `<img loading="lazy" alt="" src="${E(s.art)}">` : '<i class="fa-art0"></i>'}<div><strong>${E(s.title)}${s.explicit ? ' <small style="display:inline;font-size:10px">🅴</small>' : ''}</strong><small>${subFor(s)}</small></div>${actFor(s)}</div>`;
  function paintRows() {
    if (!panel) return;
    panel.querySelectorAll('[data-fa-row]').forEach(row => { const s = list[+row.dataset.faRow]; if (s) row.outerHTML = songHTML(s); });
  }
  function draw(query, songs, g, title) {
    const el = mount(); if (!el) return;
    list = songs.slice();
    const vis = songs.slice(0, shown);
    const head = view ? `<div class="fa-h"><button class="fa-back" data-fa-back>‹ Back</button><h3>${E(title)}</h3></div>` : '';
    el.innerHTML = head + (songs.length ? `
<div class="fa-h"><h3>${view ? 'Songs' : versionMode ? 'Other versions' : 'Songs everywhere'}</h3><span class="fa-hint">${view || versionMode || explicitVersion(query) ? '' : 'tap any song: it plays now if you have it, otherwise it’s fetched and plays when it lands'}</span></div>
<div class="fa-songs">${vis.map(songHTML).join('')}</div>${songs.length > shown || (more && !view) ? '<button class="fa-more" data-fa-more>Show more</button>' : ''}
${!view && g.artists.length ? `<div class="fa-h"><h3>Artists</h3></div><div class="fa-artists">${g.artists.map((a, i) => `<button class="fa-chip" data-fa-artist="${i}">${a.art ? `<img alt="" src="${E(a.art)}" loading="lazy">` : `<i>${E(a.name[0] || '?')}</i>`}${E(a.name)}</button>`).join('')}</div>` : ''}
${!view && g.albums.length ? `<div class="fa-h"><h3>Albums</h3></div><div class="fa-albums">${g.albums.map((b, i) => `<button class="fa-album" data-fa-album="${i}">${b.art ? `<img alt="" loading="lazy" src="${E(b.art.replace('200x200bb', '300x300bb'))}">` : '<i class="fa-art0" style="width:128px;height:128px;display:block"></i>'}<strong>${E(b.title)}</strong><small>${E(b.artist)}${b.year ? ' · ' + b.year : ''}</small></button>`).join('')}</div>` : ''}
${versionMode || explicitVersion(query) ? '<div class="fa-note">Catalogue metadata from Apple Music. <button data-fa-import>Import audio you own</button></div>' : '<div class="fa-note">Catalogue from Apple Music search; downloads are matched to the exact MusicBrainz recording. Not seeing it? <button data-fa-mb>Search MusicBrainz</button></div>'}`
      : `<div class="fa-msg">Nothing in the catalogue for “${E(query)}”.</div>${versionMode || explicitVersion(query) ? '<div class="fa-note"><button data-fa-import>Import audio you own</button></div>' : '<div class="fa-note"><button data-fa-mb>Search MusicBrainz instead</button></div>'}`);
    el.__g = g; el.__q = query;
  }
  function skeleton(query) { const el = mount(); if (!el || el.__q === query) return; list = []; el.__q = query; el.innerHTML = '<div class="fa-h"><h3>Catalogue</h3><span>Searching…</span></div>' + '<div class="fa-skel"></div>'.repeat(4); }
  const isCurrent = query => !input || input.value.trim() === query;
  function fallback(query, explicit = false) {
    if (!explicit && !isCurrent(query)) return;
    if (versionMode || explicitVersion(query)) { const el = mount(); if (el) { list = []; el.innerHTML = '<div class="fa-msg">Catalogue unavailable. Try again or import your own audio.</div><button class="fa-act" data-fa-import>Import audio</button>'; } return; }
    if (explicit && input) { input.value = query; W.render?.('library-search'); }
    unmount(); try { W.AfterhoursAcquire?.search?.(query, { updateInput: false }); } catch {}
  }

  // Never swap rows under a finger: the tap would land on a different song.
  let held = false;
  doc.addEventListener('pointerdown', e => { held = !!panel?.contains(e.target); }, true);
  for (const ev of ['pointerup', 'pointercancel']) doc.addEventListener(ev, () => setTimeout(() => { held = false; }, 60), true);
  const settled = async () => { const t = Date.now(); while (held && Date.now() - t < 3000) await new Promise(r => setTimeout(r, 30)); };

  async function run(query, limit = FIRST) {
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
  async function openView(kind, item) {
    const my = ++token, query = panel?.__q || '';
    view = { kind, item, query, g: panel?.__g }; shown = 50;
    const el = mount(); if (el) el.querySelector('.fa-songs')?.insertAdjacentHTML('afterbegin', '<div class="fa-skel"></div>');
    try {
      let songs = kind === 'album' ? await itunes({ id: item.id, entity: 'song', limit: 200 }) : await itunes({ term: item.name, entity: 'song', attribute: 'artistTerm', limit: 100 });
      if (kind === 'album') songs.sort((a, b) => (a.disc || 1) - (b.disc || 1) || (a.no || 0) - (b.no || 0));
      else songs = tidy(songs, '').filter(s => N(s.artist).includes(N(item.name)));
      if (my !== token || !isCurrent(query)) return;
      draw(query, songs, { artists: [], albums: [] }, kind === 'album' ? item.title + ' · ' + item.artist : item.name);
      panel?.scrollIntoView?.({ block: 'start', behavior: 'smooth' });
    } catch (e) { if (e?.name !== 'AbortError' && my === token) toastMsg('Couldn’t load that ' + kind + '.'); }
  }

  doc.addEventListener('click', e => {
    if (!panel || !panel.contains(e.target)) return;
    const t = e.target.closest('[data-fa],[data-fa-row],[data-fa-versions],[data-fa-import],[data-fa-artist],[data-fa-album],[data-fa-more],[data-fa-back],[data-fa-mb],[data-fa-deep]');
    if (!t) return;
    const d = t.dataset;
    if (d.faImport !== undefined) { e.stopPropagation(); q('#importDialog')?.showModal(); return; }
    if (d.faVersions !== undefined) { e.stopPropagation(); const s = list[+d.faVersions]; if (s) versions(s); return; }
    if (d.faDeep !== undefined) { const s = list[+d.faDeep]; e.stopPropagation(); if (s) fallback(strip(s.title) + ' - ' + firstArtist(s.artist), true); return; }
    if (d.fa !== undefined || d.faRow !== undefined) {
      const s = list[+(d.fa ?? d.faRow)]; if (!s) return;
      if (!libraryTrack(s) && alternate(s)) { q('#importDialog')?.showModal(); return; }
      const w = wanted[sKey(s)];
      if (w?.phase === 'nokey') return W.AfterhoursTracker?.open?.();
      if (w && /fail/.test(w.phase)) { delete wanted[sKey(s)]; saveWanted(); }
      if (w && w.phase === 'nomatch') return fallback(strip(s.title) + ' - ' + firstArtist(s.artist), true);
      return get(s);
    }
    if (d.faArtist !== undefined) return openView('artist', panel.__g.artists[+d.faArtist]);
    if (d.faAlbum !== undefined) return openView('album', panel.__g.albums[+d.faAlbum]);
    if (d.faMore !== undefined) { shown += 30; if (more && !view) return run(panel.__q, FULL); const g = panel.__g; draw(panel.__q, list, g, view ? (view.kind === 'album' ? view.item.title + ' · ' + view.item.artist : view.item.name) : ''); return; }
    if (d.faBack !== undefined) { const v = view; view = null; shown = 20; return v ? run(v.query) : null; }
    if (d.faMb !== undefined) return fallback(panel.__q);
  });
  doc.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('.fa-song')) { e.preventDefault(); e.target.click(); } });
  // Resolve the MusicBrainz match while the finger is still down: the tap then has nothing left to wait for.
  let pre = null;
  doc.addEventListener('pointercancel', () => { clearTimeout(pre); });
  doc.addEventListener('scroll', () => clearTimeout(pre), true);
  doc.addEventListener('pointerdown', e => { clearTimeout(pre); pre = setTimeout(() => prefetch(e), 150); }, { passive: true });
  function prefetch(e) {
    const row = panel?.contains(e.target) && e.target.closest('[data-fa-row]');
    const s = row && list[+row.dataset.faRow];
    if (s && !alternate(s) && !libraryTrack(s) && !wanted[sKey(s)] && lsGet(CONSENT, false)) resolve(s).catch(() => {});
  }

  let timer = null;
  const input = q('#search');
  function onInput() {
    clearTimeout(timer); ++token; view = null; shown = 20; more = false;
    const v = input.value.trim();
    if (v.length < 2) { versionMode = false; return unmount(); }
    W.AfterhoursAcquire?.clear?.();
    skeleton(v);
    timer = setTimeout(() => { if (isCurrent(v)) { const early = preview(v); if (early.length) draw(v, early, groups(early, v)); run(v); } }, pause());
  }
  input?.addEventListener('input', onInput);
  input?.addEventListener('focus', () => W.AfterhoursTracker?.warm?.());
  input?.addEventListener('keydown', e => { if (e.key === 'Enter') { clearTimeout(timer); const v = input.value.trim(); if (v.length >= 2) run(v); } });
  // app.js clears #search programmatically when switching views; drop the panel with it.
  setInterval(() => { if (panel && (!input || input.value.trim().length < 2)) clear(); }, 350);
  function clear() { clearTimeout(timer); versionMode = false; unmount(); W.AfterhoursAcquire?.clear?.(); }
  function versions(s) {
    let d = q('#faVersions');
    if (!d) { d = doc.createElement('dialog'); d.id = 'faVersions'; d.className = 'modal'; doc.body.appendChild(d); }
    d.innerHTML = '<button type="button" class="close" aria-label="Close">✕</button><h2>Find other versions</h2><p>' + E(s.title) + ' · ' + E(s.artist) + '</p><div class="fa-version-options">' + ['Instrumental','Acoustic','Live','Remix','Other versions'].map(v => '<button type="button" data-version="' + E(v) + '">' + E(v) + '</button>').join('') + '</div><p>Discover distinct recordings, then import audio you own or have permission to use.</p>';
    d.querySelector('.close').onclick = () => d.close();
    d.querySelector('.fa-version-options').onclick = e => { const v = e.target.closest('[data-version]')?.dataset.version; if (!v || !input) return; d.close(); versionMode = true; input.value = [strip(s.title), s.artist, v === 'Other versions' ? '' : v].filter(Boolean).join(' '); input.focus(); input.dispatchEvent(new Event('input', { bubbles:true })); };
    d.showModal();
  }
  W.AfterhoursFind = { search: v => { versionMode = false; if (input) input.value = v; clearTimeout(timer); return run(String(v).trim()); }, versions, clear, _versionKey: versionKey, _sameVersion: sameVersion, get, resolve, wanted: () => ({ ...wanted }), _pick: pick, _strip: strip, _preview: preview };
})();
