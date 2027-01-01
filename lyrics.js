// Afterhours lyrics finder (Claude-owned extension).
// When a track has no lyrics from its own source (.lrc import or manifest), and the
// automatic lookup is on (default; can be turned off in Settings), look up the exact recording on LRCLIB (lrclib.net), verify the
// match (title, primary artist, duration) and cache it on this device only.
// Only the track's artist, title, album and duration are sent to LRCLIB.
(function (root) {
  'use strict';
  const API = 'https://lrclib.net/api';
  const OPT_KEY = 'afterhours:lyrics-online';
  const NEG_TTL = 7 * 864e5; // retry "not found" after a week
  const DUR_TOL = 3; // seconds

  // ---------- pure helpers (unit-tested) ----------
  const NOISE = /\b(remaster(ed)?|live|version|edit|mix|mono|stereo|deluxe|explicit|clean|bonus|demo|acoustic|radio|single|original|feat|ft|featuring|with|from|official|audio|video|lyrics?|hd|hq|\d{4})\b/;
  function stripTitle(s) {
    let t = String(s ?? '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase();
    t = t.replace(/[([{][^)\]}]*[)\]}]/g, m => (NOISE.test(m) ? ' ' : m)); // drop noisy bracketed parts
    t = t.replace(/\s[-–—]\s.*$/, m => (NOISE.test(m) ? ' ' : m)); // "Song - Remastered 2011"
    t = t.replace(/\b(feat|ft|featuring)\b\.?.*$/, ' ');
    return t.replace(/&/g, ' and ').replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();
  }
  function artists(s) {
    const a = String(s ?? '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase()
      .split(/\s*(?:,|;|\/|&|\bx\b|\band\b|\bfeat\.?|\bft\.?|\bfeaturing\b|\bwith\b|\bvs\.?)\s*/)
      .map(x => x.replace(/^the\s+/, '').replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim()).filter(Boolean);
    return a;
  }
  function artistMatch(mine, theirs) {
    const A = artists(mine), B = artists(theirs);
    if (!A.length || !B.length) return false;
    const whole = x => x.join(' ');
    return B.includes(A[0]) || A.includes(B[0]) || whole(A) === whole(B);
  }
  function parse(s) {
    const out = [];
    for (const raw of String(s ?? '').split(/\r?\n/)) {
      const tags = [...raw.matchAll(/\[(\d{1,3}):(\d{1,2}(?:[.:]\d{1,3})?)\]/g)];
      if (!tags.length) continue;
      const text = raw.replace(/\[[^\]]*\]/g, '').trim();
      for (const m of tags) out.push({ time: +m[1] * 60 + parseFloat(m[2].replace(':', '.')), text: text || '♪' });
    }
    return out.sort((a, b) => a.time - b.time);
  }
  // Is this LRCLIB record a correct match for the track?
  function verify(track, rec, duration) {
    if (!rec || typeof rec !== 'object') return false;
    const mt = stripTitle(track.title); if (!mt || stripTitle(rec.trackName) !== mt) return false;
    if (!artistMatch(track.artist, rec.artistName)) return false;
    if (Number.isFinite(duration) && duration > 0) {
      if (!Number.isFinite(rec.duration) || Math.abs(rec.duration - duration) > DUR_TOL) return false;
      if (rec.syncedLyrics) { const L = parse(rec.syncedLyrics); if (L.length && L[L.length - 1].time > duration + 5) return false; }
    }
    return !!(rec.instrumental || rec.syncedLyrics || rec.plainLyrics);
  }
  function pick(track, recs, duration, rejected = []) {
    const ok = (recs || []).filter(r => !rejected.includes(r.id) && verify(track, r, duration));
    const d = r => (Number.isFinite(duration) && Number.isFinite(r.duration) ? Math.abs(r.duration - duration) : 9);
    const album = r => (track.album && stripTitle(r.albumName) === stripTitle(track.album) ? 0 : 1);
    ok.sort((a, b) => (!!b.syncedLyrics - !!a.syncedLyrics) || (album(a) - album(b)) || (d(a) - d(b)));
    return ok[0] || null;
  }

  // ---------- Indic script -> Hinglish-style English letters ----------
  // Brahmic scripts share Devanagari's layout, so other blocks are mapped onto it by offset.
  const V = { 'अ': 'a', 'आ': 'aa', 'इ': 'i', 'ई': 'ee', 'उ': 'u', 'ऊ': 'oo', 'ऋ': 'ri', 'ए': 'e', 'ऐ': 'ai', 'ओ': 'o', 'औ': 'au', 'ऑ': 'o', 'ऍ': 'e', 'ऎ': 'e', 'ऒ': 'o' };
  const M = { 'ा': 'aa', 'ि': 'i', 'ी': 'ee', 'ु': 'u', 'ू': 'oo', 'ृ': 'ri', 'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au', 'ॉ': 'o', 'ॅ': 'e', 'ॆ': 'e', 'ॊ': 'o' };
  const C = { 'क': 'k', 'ख': 'kh', 'ग': 'g', 'घ': 'gh', 'ङ': 'n', 'च': 'ch', 'छ': 'chh', 'ज': 'j', 'झ': 'jh', 'ञ': 'n', 'ट': 't', 'ठ': 'th', 'ड': 'd', 'ढ': 'dh', 'ण': 'n', 'त': 't', 'थ': 'th', 'द': 'd', 'ध': 'dh', 'न': 'n', 'ऩ': 'n', 'प': 'p', 'फ': 'ph', 'ब': 'b', 'भ': 'bh', 'म': 'm', 'य': 'y', 'र': 'r', 'ऱ': 'r', 'ल': 'l', 'ळ': 'l', 'ऴ': 'l', 'व': 'v', 'श': 'sh', 'ष': 'sh', 'स': 's', 'ह': 'h' };
  const NUK = { 'क': 'q', 'ख': 'kh', 'ग': 'gh', 'ज': 'z', 'ड': 'd', 'ढ': 'dh', 'फ': 'f', 'य': 'y' };
  const INDIC = /[ऀ-෿]/;
  function toDeva(text) {
    let out = '';
    for (const ch of String(text).normalize('NFD')) {
      const c = ch.codePointAt(0);
      if (c === 0x0A70) out += 'ं'; // Gurmukhi tippi
      else if (c === 0x0A71) out += '\u0001'; // Gurmukhi addak: double the next consonant
      else if (c === 0x0A72 || c === 0x0A73) continue; // Gurmukhi vowel bearers
      else if (c >= 0x0980 && c <= 0x0DFF) out += String.fromCodePoint(0x0900 + ((c - 0x0900) % 0x80));
      else out += ch;
    }
    return out;
  }
  function romanWord(w, keepSchwa, punjabi) {
    const S = []; let pend = '', pendN = 0, gem = false;
    const chars = [...w];
    for (let i = 0; i < chars.length; i++) {
      const ch = chars[i], nx = chars[i + 1];
      if (ch === '\u0001') { gem = true; continue; }
      if (C[ch] !== undefined) {
        let r = C[ch];
        if (nx === '़') { r = NUK[ch] ?? r; i++; }
        if (ch === 'ज' && chars[i + 1] === '्' && chars[i + 2] === 'ञ') { r = 'gy'; i += 2; }
        if (gem) { r = r[0] + r; gem = false; }
        const n2 = chars[i + 1];
        if (n2 === '्') { pend += r; pendN++; i++; continue; }
        if (M[n2] !== undefined) { S.push({ c: pend + r, n: pendN + 1, v: M[n2] }); i++; }
        else S.push({ c: pend + r, n: pendN + 1, v: 'a', inh: true });
        pend = ''; pendN = 0; continue;
      }
      if (V[ch] !== undefined) { S.push({ c: pend, n: pendN, v: V[ch] }); pend = ''; pendN = 0; continue; }
      if (ch === 'ं' || ch === 'ँ') { if (S.length) S[S.length - 1].nas = true; continue; }
      if (ch === 'ः') { if (S.length) S[S.length - 1].v += 'h'; continue; }
      if (ch === 'ॐ') { S.push({ c: '', n: 0, v: 'om' }); continue; }
      if (ch === '़' || ch === '्' || ch === 'ऽ') continue;
    }
    if (pend) S.push({ c: pend, n: pendN, v: '' });
    const n = S.length;
    if (!keepSchwa) {
      const last = S[n - 1];
      if (n > 1 && last.inh && !last.nas && !(last.n >= 2 && /(r|y)$/.test(last.c) && !w.includes('़'))) last.v = ''; // dard, ishq; but mitra, satya
      for (let i = n - 2; i >= 1; i--) {
        const s = S[i], nxt = S[i + 1];
        if (s.inh && !s.nas && s.n === 1 && nxt.v && nxt.n >= 1 && S[i - 1].v && !S[i - 1].nas) s.v = '';
      }
    }
    let out = '';
    S.forEach((s, i) => {
      let v = s.v; const final = i === n - 1, closed = !final && !S[i + 1].v;
      let nas = s.nas;
      if (punjabi && final && nas && v === 'oo') { v = 'u'; nas = false; } // ਨੂੰ, ਮੈਨੂੰ → nu, mainu
      else if (final && !nas && (n > 1 || s.c)) v = v === 'aa' ? 'a' : v === 'ee' ? 'i' : v === 'oo' ? 'u' : v;
      else if (v === 'aa' && !s.nas && !closed && !final && s.c && i > 0) v = 'a'; // hamara, but jaane, saara
      if (nas && v === 'e') v = 'ei'; // mein, tumhein, aankhein
      out += s.c + v;
      if (nas) { const f = S[i + 1]?.c?.[0]; out += f === 'p' || f === 'b' || f === 'm' ? 'm' : 'n'; }
    });
    return out;
  }
  function romanize(text) {
    const src = toDeva(text);
    const punjabi = /[\u0A00-\u0A7F]/.test(String(text));
    const dravidian = /[஀-෿]/.test(String(text));
    let r = src.replace(/[ऀ-ॿ\u0001]+/g, w => romanWord(w, dravidian, punjabi).replace(/chchh/g, 'chh'))
      .replace(/[।॥]/g, '.').replace(/[०-९]/g, d => String(d.codePointAt(0) - 0x0966));
    return r.replace(/(^|[.!?]\s+)([a-z])/g, (m, a, b) => a + b.toUpperCase());
  }
  function scriptOf(lines) {
    const txt = (Array.isArray(lines) ? lines.map(l => (typeof l === 'string' ? l : l.text)).join(' ') : String(lines ?? ''));
    let ind = 0, lat = 0, blk = {};
    for (const ch of txt) { const c = ch.codePointAt(0); if (c >= 0x0900 && c <= 0x0DFF) { ind++; const b = (c - 0x0900) >> 7; blk[b] = (blk[b] || 0) + 1; } else if (/[A-Za-z]/.test(ch)) lat++; }
    if (ind < 8 || ind < lat * 0.25) return null;
    const top = +Object.entries(blk).sort((a, b) => b[1] - a[1])[0][0];
    return ['Hindi', 'Bengali', 'Punjabi', 'Gujarati', 'Odia', 'Tamil', 'Telugu', 'Kannada', 'Malayalam', 'Sinhala'][top] || 'Indic';
  }
  // ---------- timing nudge: synced lines that run early or late for one song ----------
  // The offset is added to every line's time (+ shows lyrics later, − earlier). Views read lyricLines, so shifting the
  // lines once moves the panel, the full-screen modes, the lock screen line and tap-to-seek together.
  const OFF_MAX = 15, OFF_STEP = .25;
  const clampOffset = v => { const n = Number(v); return Number.isFinite(n) ? Math.round(Math.max(-OFF_MAX, Math.min(OFF_MAX, n)) * 100) / 100 || 0 : 0; };
  const shiftLines = (lines, offset) => { const o = clampOffset(offset); return o ? lines.map(l => ({ ...l, time: l.time + o })) : lines; };
  // "This line is now": rounded down to 0.05 s, so the chosen line is the current one straight away.
  const offsetFor = (lineTime, position) => clampOffset(Math.floor((position - lineTime) * 20 + 1e-6) / 20);
  const formatOffset = v => { const n = clampOffset(v); return (n > 0 ? '+' : n < 0 ? '−' : '') + Math.abs(n).toFixed(2) + ' s'; };
  // Stored offsets are {song: {at, s}}; a reset is kept as s: 0 so it reaches the other devices. The newest wins.
  function adopt(mine, theirs, keep = 500) {
    const out = {};
    for (const src of [mine, theirs]) for (const [k, e] of Object.entries(src && typeof src === 'object' ? src : {})) {
      if (e && Number.isFinite(e.at) && (!out[k] || e.at > out[k].at)) out[k] = { at: e.at, s: clampOffset(e.s) };
    }
    return Object.fromEntries(Object.entries(out).sort((a, b) => b[1].at - a[1].at).slice(0, keep));
  }
  // ---------- search by words ----------
  // Spelling differs between people ("kyunki", "kyonki"; "aankhon", "ankhon") and between scripts, so both sides are folded.
  const fold = s => romanize(String(s ?? '')).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/['’]/g, '')
    .replace(/ee/g, 'i').replace(/oo/g, 'u').replace(/ph/g, 'f').replace(/w/g, 'v').replace(/([\p{L}])\1+/gu, '$1').split(/[^\p{L}\p{M}\p{N}]+/u).filter(Boolean);
  const indexLines = lines => { const at = [], all = []; lines.forEach((l, i) => fold(l).forEach(w => { all.push(w); at.push(i); })); return { lines, all, at }; };
  // Where the typed words stand together, in their order: {found: share of them, line}. One word in five may be missing or wrong.
  function matchWords(query, index) {
    const q = Array.isArray(query) ? query : fold(query), { lines, all, at } = index; let best = null;
    if (q.length < 2) return null;
    for (let i = 0; i < all.length; i++) {
      if (all[i] !== q[0] && all[i] !== q[1]) continue;
      let p = i, n = 0, last = i;
      for (const w of q) { for (let j = p; j < Math.min(all.length, p + 3); j++) if (all[j] === w || (w === q[q.length - 1] && w.length > 1 && all[j].startsWith(w))) { n++; last = j; p = j + 1; break; } }
      if (!best || n > best.n) best = { n, from: at[i], to: at[last] };
      if (n === q.length) break;
    }
    const found = best ? best.n / q.length : 0;
    return found >= (q.length < 5 ? 1 : .8) ? { found, line: lines.slice(best.from, Math.min(best.to, best.from + 1) + 1).join(' / ').slice(0, 160) } : null;
  }
  const core = { fold, indexLines, matchWords, stripTitle, artists, artistMatch, parse, verify, pick, romanize, scriptOf, clampOffset, shiftLines, offsetFor, formatOffset, adopt, OFF_STEP, OFF_MAX };
  if (typeof module !== 'undefined' && module.exports) { module.exports = core; }
  if (typeof document === 'undefined') return;

  // ---------- browser ----------
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const optedIn = () => { try { return localStorage.getItem(OPT_KEY) !== '0'; } catch { return true; } }; // on unless turned off
  const setOpt = v => { try { localStorage.setItem(OPT_KEY, v ? '1' : '0'); } catch { } };
  const cur = () => { try { return current; } catch { return null; } };

  // IndexedDB cache, device-local: {id, source:'lrclib'|'manual'|'none', synced, plain, instrumental, lrclibId, rejected:[], at}
  let dbp;
  function db() {
    return dbp ||= new Promise((res, rej) => { const r = indexedDB.open('afterhours-lyrics', 1); r.onupgradeneeded = () => r.result.createObjectStore('lyrics', { keyPath: 'id' }); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  }
  async function cget(id) { try { const d = await db(); return await new Promise(r => { const q = d.transaction('lyrics').objectStore('lyrics').get(id); q.onsuccess = () => r(q.result || null); q.onerror = () => r(null); }); } catch { return null; } }
  async function cput(v) { try { const d = await db(); await new Promise(r => { const tx = d.transaction('lyrics', 'readwrite'); tx.objectStore('lyrics').put({ ...v, at: Date.now() }); tx.oncomplete = tx.onerror = r; }); } catch { } }

  // Songs on this device whose lyrics hold the typed words. Nothing is sent anywhere.
  const indexed = new Map();
  async function search(text, limit = 5) {
    const q = fold(text); if (q.length < 2) return [];
    let rows = [], all = [];
    try { const d = await db(); rows = await new Promise(r => { const g = d.transaction('lyrics').objectStore('lyrics').getAll(); g.onsuccess = () => r(g.result || []); g.onerror = () => r([]); }); } catch { }
    try { all = tracks || []; } catch { }
    const saved = new Map(rows.filter(r => r.synced || r.plain).map(r => [r.id, r])), out = [];
    for (const t of all) {
      const c = saved.get(t.id), words = t.demo ? '' : t.lyrics || c?.synced || c?.plain; if (!words) continue;
      let x = indexed.get(t.id);
      if (x?.words !== words) { const L = parse(words); x = { words, ...indexLines(L.length ? L.map(l => l.text) : words.split(/\r?\n/).filter(l => l.trim())) }; indexed.set(t.id, x); }
      const m = matchWords(q, x); if (m) out.push({ track: t, ...m });
    }
    return out.sort((a, b) => b.found - a.found).slice(0, limit);
  }

  async function trackDuration(t) {
    if (Number.isFinite(t.duration) && t.duration > 0) return t.duration;
    const a = typeof audio !== 'undefined' ? audio : null;
    if (!a) return NaN;
    if (Number.isFinite(a.duration) && a.duration > 0) return a.duration;
    return await new Promise(r => { const done = () => { a.removeEventListener('loadedmetadata', done); r(Number.isFinite(a.duration) ? a.duration : NaN); }; a.addEventListener('loadedmetadata', done); setTimeout(done, 8000); });
  }
  async function getJSON(url) { const r = await fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer' }); if (r.status === 404) return null; if (!r.ok) throw Error('LRCLIB ' + r.status); return r.json(); }

  async function lookup(t, rejected = []) {
    const duration = await trackDuration(t);
    const q = new URLSearchParams({ artist_name: t.artist, track_name: t.title });
    if (t.album && !/^(local library|private server)$/i.test(t.album)) q.set('album_name', t.album);
    if (Number.isFinite(duration)) q.set('duration', String(Math.round(duration)));
    let rec = null;
    if (Number.isFinite(duration)) { try { rec = await getJSON(API + '/get?' + q); } catch { rec = null; } }
    if (rec && !rejected.includes(rec.id) && verify(t, rec, duration)) return rec;
    const s = new URLSearchParams({ track_name: stripTitle(t.title) || t.title, artist_name: artists(t.artist)[0] || t.artist });
    const list = await getJSON(API + '/search?' + s);
    return pick(t, list, duration, rejected);
  }

  // Hindi/Punjabi/other Indian scripts: original script by default, "Aa" shows them in English letters.
  const ROMAN_KEY = 'afterhours:lyrics-roman';
  const romanOn = () => { try { return localStorage.getItem(ROMAN_KEY) === '1'; } catch { return false; } };
  let shown = { kind: 'msg' }, curScript = null;

  // ---------- saved timing offsets ----------
  const OFFSETS_KEY = 'afterhours:lyrics-offsets-v1';
  let offsets = null, timingDoc = null;
  const readOffsets = () => { if (!offsets) { try { offsets = adopt(JSON.parse(localStorage.getItem(OFFSETS_KEY) || '{}')); } catch { offsets = {}; } } return offsets; };
  const writeOffsets = () => { try { localStorage.setItem(OFFSETS_KEY, JSON.stringify(offsets)); } catch { } }; // full storage: kept until the app closes
  // The same song has the same name on every device (library-sync's rule); a file that lives only here stays here ('l:').
  const songKey = t => root.AfterhoursLibrarySync?._core?.refOf(t.id, t) ?? 'l:' + t.id;
  const offsetOf = t => (t ? readOffsets()[songKey(t)]?.s || 0 : 0);
  const synced = () => shown.kind === 'lines' && !!cur() && shown.id === cur().id && shown.base.length > 0;
  const displayed = () => (curScript && romanOn() ? shown.base.map(l => ({ ...l, text: romanize(l.text) })) : shown.base);
  // Repaints with the new times. It never seeks or pauses.
  function applyTiming() {
    if (!synced()) return paintTiming();
    try { lyricLines = shiftLines(displayed(), offsetOf(cur())); activeLine = -2; updateTime(); } catch { return; }
    emit();
    try { root.AfterhoursWidgetLyrics?.sync(); } catch { }
  }
  function setOffset(t, value) {
    if (!t) return;
    const s = clampOffset(value), key = songKey(t), was = readOffsets()[key];
    if ((was?.s || 0) === s) return paintTiming();
    offsets = adopt(offsets, { [key]: { at: Math.max(Date.now(), (was?.at || 0) + 1), s } });
    writeOffsets(); if (!key.startsWith('l:')) timingDoc?.changed();
    applyTiming();
  }
  // The same encrypted documents as favourites and playlists (syncdoc.js); newest wins, song by song.
  function startTimingSync() {
    timingDoc ||= root.AfterhoursSync?.doc('lyrics-timing', {
      every: 120000,
      local: () => Object.fromEntries(Object.entries(readOffsets()).filter(([k]) => !k.startsWith('l:'))),
      apply: remote => { const before = offsetOf(cur()); offsets = adopt(readOffsets(), remote); writeOffsets(); if (offsetOf(cur()) !== before) applyTiming(); }
    }) || null;
  }
  function emit() { tabTiming(); try { root.dispatchEvent(new CustomEvent('afterhours:lyrics', { detail: { script: curScript, roman: romanOn() } })); } catch { } renderPage(); }
  function romanBtn() {
    if (!curScript) return '';
    return '<button type="button" class="lyr-rom' + (romanOn() ? ' on' : '') + '" data-lyr="roman" aria-pressed="' + romanOn() + '" title="Switch between ' + esc(curScript) + ' script and English letters">' + (romanOn() ? 'Show ' + esc(curScript) + ' script' : 'Aa · English letters') + '</button>';
  }
  const timingBtn = () => '<button type="button" data-lyr="timing" aria-label="Adjust lyric timing">Timing</button>';
  // On a phone the Timing button sits at the end of the Lyrics / Up next line; the panel's own one is hidden there (room.css).
  function tabTiming() {
    const tabs = $('lyricTab')?.parentElement; if (!tabs) return;
    let b = tabs.querySelector('.lyr-tabtime');
    if (!b) { tabs.insertAdjacentHTML('beforeend', timingBtn()); b = tabs.lastElementChild; b.className = 'lyr-tabtime'; b.onclick = onPanelClick; }
    b.hidden = shown.kind !== 'lines';
  }
  function showLines(lines) {
    shown = { kind: 'lines', base: lines, id: cur()?.id }; curScript = scriptOf(lines);
    const disp = displayed();
    try { lyricLines = shiftLines(disp, offsetOf(cur())); activeLine = -1; } catch { return; }
    $('lyricPanel').innerHTML = '<div class="lyr-foot lyr-top">' + romanBtn() + timingBtn() + '</div>' + disp.map((l, i) => '<button class="line" data-line="' + i + '">' + esc(l.text) + '</button>').join('') + footer();
    try { updateTime(); } catch { }
    emit();
  }
  function showPlain(text) {
    shown = { kind: 'plain', base: text }; curScript = scriptOf(text);
    const disp = curScript && romanOn() ? romanize(text) : String(text);
    try { lyricLines = []; activeLine = -1; } catch { }
    $('lyricPanel').innerHTML = (curScript ? '<div class="lyr-foot lyr-top">' + romanBtn() + '</div>' : '') + '<div class="lyr-plain">' + disp.split(/\r?\n/).map(l => '<p>' + (esc(l) || '&nbsp;') + '</p>').join('') + '</div>' + footer('Unsynced lyrics');
    emit();
  }
  function showMsg(html, withFooter = true) { shown = { kind: 'msg' }; curScript = null; $('lyricPanel').innerHTML = '<div class="empty">' + html + '</div>' + (withFooter ? footer() : ''); emit(); }
  function toggleRoman() {
    try { localStorage.setItem(ROMAN_KEY, romanOn() ? '0' : '1'); } catch { }
    if (shown.kind === 'lines') showLines(shown.base); else if (shown.kind === 'plain') showPlain(shown.base); else emit();
  }
  let lastSource = null;
  function footer(note) {
    if (lastSource === 'own') return ''; // the track's own .lrc or manifest lyrics: nothing to paste over
    const src = lastSource === 'lrclib' ? 'Lyrics from LRCLIB' : lastSource === 'manual' ? 'Your lyrics' : '';
    const wrong = lastSource === 'lrclib' ? '<button type="button" data-lyr="wrong">Wrong lyrics?</button>' : '';
    return '<div class="lyr-foot">' + [note, src].filter(Boolean).map(esc).join(' · ') + ' ' + romanBtn() + wrong + '<button type="button" data-lyr="paste">' + (lastSource === 'manual' ? 'Edit lyrics' : 'Paste lyrics') + '</button></div>';
  }
  function render(t, c) {
    lastSource = c.source;
    if (c.instrumental) return showMsg('♪ Instrumental');
    const L = parse(c.synced);
    if (L.length) return showLines(L);
    if (c.plain) return showPlain(c.plain);
    if (c.source === 'none') return showMsg('No verified lyrics found for this recording.');
  }

  let seq = 0;
  async function find(t, { force = false } = {}) {
    if (!t || t.demo) return;
    const my = ++seq, live = () => my === seq && cur()?.id === t.id;
    const c = await cget(t.id);
    if (!live()) return;
    if (c && c.source !== 'none') return render(t, c);
    if (!optedIn()) { lastSource = null; return showMsg('No lyrics for this track. Automatic lyrics are turned off in Settings.'); }
    if (c && !force && Date.now() - c.at < NEG_TTL) return render(t, c);
    showMsg('Finding lyrics…', false);
    try {
      const rec = await lookup(t, c?.rejected || []);
      if (!live()) return;
      const v = rec ? { id: t.id, source: 'lrclib', lrclibId: rec.id, synced: rec.syncedLyrics || '', plain: rec.plainLyrics || '', instrumental: !!rec.instrumental, rejected: c?.rejected || [] }
        : { id: t.id, source: 'none', rejected: c?.rejected || [] };
      await cput(v); if (live()) render(t, v);
    } catch { if (live()) { lastSource = null; showMsg('Couldn\'t reach the lyrics service. <button type="button" data-lyr="retry">Try again</button>'); } }
  }

  function pasteDialog(t) {
    let d = $('lyricsPaste');
    if (!d) {
      d = document.createElement('dialog'); d.id = 'lyricsPaste';
      d.innerHTML = '<button class="close" type="button" aria-label="Close">×</button><h2>Lyrics</h2><p>Paste synced LRC (<code>[01:23.45] line</code>) or plain lyrics. Saved on this device only.</p><textarea rows="12" style="width:100%"></textarea><p><button class="green" type="button" data-act="save">Save</button> <button type="button" data-act="clear">Remove my lyrics</button></p>';
      d.querySelector('.close').onclick = () => d.close();
      document.body.append(d);
    }
    const ta = d.querySelector('textarea');
    cget(t.id).then(c => { ta.value = c?.source === 'manual' ? (c.synced || c.plain || '') : ''; });
    d.querySelector('[data-act=save]').onclick = async () => {
      const s = ta.value.trim(); if (!s) return;
      const prev = await cget(t.id);
      const v = { id: t.id, source: 'manual', synced: parse(s).length ? s : '', plain: parse(s).length ? '' : s, rejected: prev?.rejected || [] };
      await cput(v); d.close(); setOffset(t, 0); if (cur()?.id === t.id) render(t, v);
    };
    d.querySelector('[data-act=clear]').onclick = async () => {
      const prev = await cget(t.id); await cput({ id: t.id, source: 'none', rejected: prev?.rejected || [], at: 0 });
      d.close(); if (cur()?.id === t.id) find(t, { force: true });
    };
    d.showModal();
  }

  async function onPanelClick(e) {
    const b = e.target.closest('[data-lyr]'); if (!b) return;
    e.stopPropagation();
    const t = cur(); if (!t) return;
    const act = b.dataset.lyr;
    if (act === 'enable') { setOpt(true); syncSetting(); find(t, { force: true }); }
    else if (act === 'retry') find(t, { force: true });
    else if (act === 'paste') pasteDialog(t);
    else if (act === 'roman') toggleRoman();
    else if (act === 'timing') { openPage(); toggleTiming(true); }
    else if (act === 'wrong') {
      const c = await cget(t.id);
      await cput({ id: t.id, source: 'none', rejected: [...new Set([...(c?.rejected || []), c?.lrclibId].filter(x => x != null))], at: 0 });
      setOffset(t, 0); find(t, { force: true });
    }
  }

  function syncSetting() { const cb = $('lyricsOnline'); if (cb) cb.checked = optedIn(); }
  function injectSettings() {
    const st = $('settings'); if (!st || st.querySelector('#lyricsSettings')) return;
    const w = document.createElement('div'); w.id = 'lyricsSettings';
    w.innerHTML = '<hr><h3>Lyrics</h3><label><input type="checkbox" id="lyricsOnline"> Find lyrics automatically</label><p><small>When a song has no lyrics, Afterhours looks up that exact recording on LRCLIB (lrclib.net) by artist, title, album and length, and keeps the result on this device. Nothing else is sent.</small></p>';
    st.append(w); syncSetting();
    w.querySelector('#lyricsOnline').onchange = e => { setOpt(e.target.checked); const t = cur(); if (t && e.target.checked) find(t, { force: true }); };
  }
  function addStyle() {
    if ($('lyricsStyle')) return;
    const s = document.createElement('style'); s.id = 'lyricsStyle';
    s.textContent = '.lyr-foot{display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:center;margin:18px 0 8px;font-size:12px;opacity:.75}.lyr-foot button,.lyrics .empty button{min-height:44px;font:inherit;font-size:12px;padding:4px 14px;border-radius:999px;border:1px solid currentColor;background:transparent;color:inherit;cursor:pointer}.lyrics .empty button.green{margin:10px 0 6px}.lyr-plain p{margin:0 0 6px;line-height:1.5}'
      + '.lyr-chip{display:flex;align-items:center;justify-content:center;gap:7px;min-height:43px;padding:0 14px;border-radius:12px;border:1px solid #455b43;background:#263226;color:#d3f4ae;font-weight:700;white-space:nowrap;cursor:pointer;font-family:inherit}.lyr-chip i{font-style:normal;font-size:17px}.lyr-chip.on{background:var(--accent,#c3ef87);border-color:var(--accent,#c3ef87);color:#111412}'
      + '@media(max-width:760px){.lyr-chip{padding:0 10px}.lyr-chip .lyr-txt{display:none}}'
      + '.lyr-page{position:fixed;inset:0;z-index:900;display:none;flex-direction:column;background:radial-gradient(1100px 560px at 85% -10%,color-mix(in srgb,var(--accent,#c3ef87) 14%,transparent),transparent 60%),var(--bg,#111412);color:var(--text,#f3f5ec);overflow:hidden;font-family:"DM Sans",system-ui,sans-serif;animation:lyrIn .32s cubic-bezier(.2,1,.3,1)}@keyframes lyrIn{from{opacity:0;transform:translateY(14px)}}.lyr-page.open{display:flex}html.lyr-lock,html.lyr-lock body{overflow:hidden}'
      + '.lyr-bg{position:absolute;inset:-60px;filter:blur(70px) saturate(1.3);opacity:.35;pointer-events:none}.lyr-bg>*{width:100%;height:100%;border-radius:0!important}.lyr-page:before{content:"";position:absolute;inset:0;background:linear-gradient(180deg,rgba(17,20,18,.55),rgba(17,20,18,.88));pointer-events:none;z-index:0}'
      + '.lyr-head{position:relative;z-index:1;display:flex;align-items:center;gap:14px;padding:max(18px,env(safe-area-inset-top)) 22px 12px}.lyr-art{width:52px;height:52px;flex:none;border-radius:12px;overflow:hidden;box-shadow:0 8px 24px #0008}.lyr-art>*{width:100%;height:100%}.lyr-meta{display:flex;flex-direction:column;min-width:0;flex:1}.lyr-meta:before{content:"LYRICS";font:700 10px "DM Sans",sans-serif;letter-spacing:1.8px;color:var(--accent,#c3ef87);margin-bottom:3px}.lyr-meta strong{font:700 18px "Space Grotesk","DM Sans",sans-serif;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.lyr-meta span{color:var(--muted,#9da9a0);font-size:14px}'
      + '.lyr-hrom{min-width:44px;height:44px;padding:0 12px;margin-right:8px;border-radius:999px;border:1px solid #ffffff24;background:#ffffff0d;color:inherit;font-weight:700;cursor:pointer}.lyr-hrom.on{background:var(--accent,#c3ef87);border-color:var(--accent,#c3ef87);color:#111412}.lyr-hrom[hidden]{display:none}.lyr-foot.lyr-top{margin:0 0 12px;justify-content:flex-start}.lyr-rom.on{background:currentColor}.lyr-rom.on{background:#f3f1f4;color:#111;border-color:#f3f1f4}'
      + '.lyr-close{flex:none;width:44px;height:44px;border-radius:50%;border:1px solid #ffffff24;background:#ffffff0d;color:inherit;font-size:22px;cursor:pointer}.lyr-close:hover{border-color:var(--accent,#c3ef87);color:var(--accent,#c3ef87)}'
      + '.lyr-body{position:relative;scroll-behavior:auto;z-index:1;flex:1;overflow-y:auto;padding:0 max(22px,8vw) max(24px,env(safe-area-inset-bottom));outline:none;scrollbar-width:none;-webkit-mask-image:linear-gradient(transparent,#000 12%,#000 85%,transparent)}'
      + '.lyr-pad{height:38vh}.lyr-l{display:block;width:100%;text-align:left;background:none;border:0;color:inherit;font-family:"Space Grotesk","DM Sans",sans-serif;font-weight:700;font-size:clamp(24px,4.2vw,44px);line-height:1.2;letter-spacing:-.02em;padding:10px 0;opacity:.55;cursor:pointer;transition:opacity .3s,transform .3s;transform-origin:left center}.lyr-l.past{opacity:.42}.lyr-l.now{opacity:1;transform:scale(1.03);color:var(--accent,#c3ef87);text-shadow:0 0 28px color-mix(in srgb,var(--accent,#c3ef87) 45%,transparent)}.lyr-l:not(.now):hover{color:inherit}@media(hover:hover){.lyr-l:not(.now):hover{opacity:.85}}.lyr-l.now .lyr-w{color:#ffffff5c;transition:color .15s}.lyr-l.now .lyr-w.sung{color:var(--accent,#c3ef87)}.lyr-l.now .lyr-w.sing{color:transparent;background:linear-gradient(90deg,var(--accent,#c3ef87) var(--p,0%),#ffffff5c var(--p,0%));-webkit-background-clip:text;background-clip:text}'
      + '.lyr-time{flex:none;height:44px;padding:0 14px;border-radius:999px;border:1px solid var(--edge,#ffffff24);background:transparent;color:var(--muted,#9da9a0);font:600 13px "DM Sans",sans-serif;cursor:pointer}.lyr-time.set,.lyr-time[aria-expanded=true]{color:var(--accent,#c3ef87);border-color:currentColor}.lyr-time[hidden],.lyr-tune[hidden]{display:none}'
      + '.lyr-tune{position:relative;z-index:1;display:flex;flex-direction:column;gap:var(--s2,8px);padding:var(--s3,12px) var(--s4,16px) max(var(--s4,16px),env(safe-area-inset-bottom));border-top:1px solid var(--edge,#ffffff17);background:var(--solid,#1b241d)}.lyr-tune p{margin:0;text-align:center;font-size:13px;color:#b3bdb2}.lyr-tune>div{display:flex;gap:var(--s2,8px);align-items:center;width:100%;max-width:440px;margin:0 auto}'
      + '.lyr-tune button{flex:1;min-height:44px;padding:0 var(--s3,12px);border-radius:var(--r2,14px);border:1px solid var(--edge,#ffffff17);background:var(--surface-2,#ffffff14);color:var(--text,#f3f5ec);font:600 14px "DM Sans",sans-serif;cursor:pointer}.lyr-tune button:disabled{opacity:.4;cursor:default}.lyr-tune button[aria-pressed=true]{background:var(--accent,#c3ef87);border-color:transparent;color:#14180f}.lyr-tune output{flex:none;min-width:88px;text-align:center;font:700 18px "Space Grotesk",sans-serif;font-variant-numeric:tabular-nums}'
      + '.lyr-page.picking .lyr-l:not(.now){opacity:.8}'
      + '.lyr-static{padding:20vh 0;font-size:clamp(18px,2.4vw,26px);line-height:1.6}.lyr-static .line{display:block;background:none;border:0;color:inherit;font:inherit;padding:4px 0;text-align:left}.lyr-static .lyr-foot{justify-content:flex-start;font-size:13px}'
      + '@media(prefers-reduced-motion:reduce){.lyr-l,.lyr-page{transition:none;animation:none}}'
      // Phone Now Playing: a steady page. Lyrics live in a fixed-height card that scrolls on its own,
      // the page itself never moves sideways, and the current line changes colour, not size (no re-wrapping).
      + '#right.mobile-open{overflow-x:hidden;touch-action:pan-y;overscroll-behavior:contain}'
      + '#right.mobile-open>#lyricPanel{height:min(52vh,430px);min-height:0;overflow-x:hidden;overflow-y:auto;overscroll-behavior:contain;scrollbar-width:none;padding:0 2px;-webkit-mask-image:linear-gradient(transparent,#000 14%,#000 82%,transparent);mask-image:linear-gradient(transparent,#000 14%,#000 82%,transparent)}'
      + '#right.mobile-open>#lyricPanel::-webkit-scrollbar{display:none}'
      + '#right.mobile-open>#lyricPanel>.line:first-of-type{margin-top:18vh}#right.mobile-open>#lyricPanel>.line:last-of-type{margin-bottom:22vh}'
      // the top row sits below the card's fade, so its buttons are not washed out
      + '#right.mobile-open>#lyricPanel>.lyr-top{margin:52px 0 0;opacity:1}#right.mobile-open>#lyricPanel>.lyr-top+.line{margin-top:6vh}'
      + '#right.mobile-open>#lyricPanel .line{font-size:21px;line-height:1.3;transition:color .25s,opacity .25s;opacity:.8}#right.mobile-open>#lyricPanel .line.current{color:var(--accent,#c3ef87)}#right.mobile-open>#lyricPanel .line.current{font-size:21px;opacity:1}'
      + '#right.mobile-open>#queuePanel{min-height:0}'
      + '@media(prefers-reduced-motion:reduce){#right.mobile-open>#lyricPanel .line{transition:none}}';
    document.head.append(s);
  }

  // ---------- full-screen Lyrics page (top-bar tab) ----------
  let page = null, chip = null, pageLine = -2;
  const nowAudio = () => (typeof audio !== 'undefined' ? audio : null);
  const curLines = () => { try { return Array.isArray(lyricLines) ? lyricLines : []; } catch { return []; } };
  function buildChip() {
    const anchor = $('djChip') || $('experienceAsk');
    if (!anchor || chip?.isConnected) return;
    chip = document.createElement('button'); chip.id = 'lyricsChip'; chip.type = 'button'; chip.className = 'lyr-chip';
    chip.title = 'Lyrics'; chip.setAttribute('aria-label', 'Open lyrics');
    chip.innerHTML = '<i aria-hidden="true">❝</i><span class="lyr-txt">Lyrics</span>';
    chip.onclick = () => (page?.classList.contains('open') ? closePage() : openPage());
    anchor.insertAdjacentElement('afterend', chip);
  }
  function buildPage() {
    if (page) return page;
    page = document.createElement('section'); page.id = 'lyricsPage'; page.className = 'lyr-page'; page.setAttribute('role', 'dialog'); page.setAttribute('aria-label', 'Lyrics');
    page.innerHTML = '<div class="lyr-bg"></div><header class="lyr-head"><div class="lyr-art"></div><div class="lyr-meta"><strong></strong><span></span></div><button type="button" class="lyr-hrom" hidden></button><button type="button" class="lyr-time" aria-expanded="false" hidden>Timing</button><button type="button" class="lyr-close" aria-label="Close lyrics">×</button></header><div class="lyr-body" tabindex="-1"></div>'
      + '<div class="lyr-tune" role="group" aria-label="Lyric timing" hidden><p role="status"></p><div><button type="button" data-lt="earlier" aria-label="Show lyrics 0.25 seconds earlier">Earlier</button><output aria-label="Timing offset"></output><button type="button" data-lt="later" aria-label="Show lyrics 0.25 seconds later">Later</button></div><div><button type="button" data-lt="now" aria-pressed="false">This line is now</button><button type="button" data-lt="reset" aria-label="Reset lyric timing">Reset</button></div></div>';
    page.querySelector('.lyr-close').onclick = closePage;
    page.querySelector('.lyr-hrom').onclick = toggleRoman;
    page.querySelector('.lyr-time').onclick = () => toggleTiming();
    page.querySelector('.lyr-tune').addEventListener('click', onTune);
    // Scrolling by hand holds the automatic follow for a few seconds, then it comes back by itself.
    for (const ev of ['touchstart', 'touchmove', 'wheel']) page.querySelector('.lyr-body').addEventListener(ev, holdFollow, { passive: true });
    page.querySelector('.lyr-body').addEventListener('click', e => {
      const b = e.target.closest('[data-pl]'); const a = nowAudio(); const L = curLines();
      if (b && armed && a && synced() && shown.base[+b.dataset.pl]) { // set the timing from here; the music is left alone
        const i = +b.dataset.pl, want = a.currentTime - shown.base[i].time;
        armed = false; handAt = 0; setOffset(cur(), offsetFor(shown.base[i].time, a.currentTime)); paintTiming();
        if (Math.abs(want) > OFF_MAX + .05) try { toast('Timing can move ' + OFF_MAX + ' seconds at most'); } catch { }
        return;
      }
      if (b && a && L[+b.dataset.pl]) { handAt = 0; AfterhoursPlayer.seek(L[+b.dataset.pl].time); AfterhoursPlayer.resume(); return; }
      const x = e.target.closest('[data-lyr]'); if (x) onPanelClick(e);
    });
    document.body.append(page);
    return page;
  }
  let armed = false, handAt = 0, handTimer = 0, tunedFor = null;
  function holdFollow() {
    handAt = Date.now(); clearTimeout(handTimer);
    handTimer = setTimeout(() => { pageLine = -2; tick(false); }, HOLD + 50);
  }
  const HOLD = 4000;
  function toggleTiming(open) {
    if (!page) return;
    const box = page.querySelector('.lyr-tune');
    box.hidden = !(open ?? box.hidden); armed = false; handAt = 0;
    paintTiming(); pageLine = -2; tick(true);
  }
  function paintTiming() {
    if (!page?.classList.contains('open')) return;
    const box = page.querySelector('.lyr-tune'), btn = page.querySelector('.lyr-time'), ok = synced() && curLines().length > 0, o = ok ? offsetOf(cur()) : 0;
    if (tunedFor !== cur()?.id || !ok) { tunedFor = cur()?.id; armed = false; }
    if (!ok) box.hidden = true;
    btn.hidden = !ok; btn.classList.toggle('set', !!o); btn.setAttribute('aria-expanded', String(!box.hidden));
    btn.setAttribute('aria-label', 'Lyric timing' + (o ? ', ' + formatOffset(o) : ''));
    box.querySelector('output').textContent = formatOffset(o);
    box.querySelector('p').textContent = armed ? 'Tap the line you are hearing now.' : 'Lyrics behind the singer? Press Earlier. Ahead? Press Later.';
    box.querySelector('[data-lt=earlier]').disabled = o <= -OFF_MAX;
    box.querySelector('[data-lt=later]').disabled = o >= OFF_MAX;
    box.querySelector('[data-lt=reset]').disabled = !o;
    box.querySelector('[data-lt=now]').setAttribute('aria-pressed', String(armed));
    page.classList.toggle('picking', armed);
  }
  function onTune(e) {
    const b = e.target.closest('[data-lt]'); if (!b || !synced()) return;
    const act = b.dataset.lt, t = cur();
    if (act === 'now') { armed = !armed; return paintTiming(); }
    armed = false; handAt = 0;
    setOffset(t, act === 'reset' ? 0 : offsetOf(t) + (act === 'later' ? OFF_STEP : -OFF_STEP));
    paintTiming();
  }
  function renderPage() {
    if (!page?.classList.contains('open')) return;
    const t = cur();
    let artHTML = ''; try { artHTML = t ? art(t) : ''; } catch { }
    page.querySelector('.lyr-art').innerHTML = artHTML;
    page.querySelector('.lyr-bg').innerHTML = artHTML;
    page.querySelector('.lyr-meta strong').textContent = t?.title || 'Nothing playing';
    page.querySelector('.lyr-meta span').textContent = t?.artist || '';
    const hr = page.querySelector('.lyr-hrom'); hr.hidden = !curScript;
    if (curScript) { hr.textContent = romanOn() ? curScript : 'Aa'; hr.title = romanOn() ? 'Show in ' + curScript + ' script' : 'Show in English letters'; hr.classList.toggle('on', romanOn()); hr.setAttribute('aria-pressed', String(romanOn())); }
    const body = page.querySelector('.lyr-body'), L = curLines();
    if (L.length) body.innerHTML = '<div class="lyr-pad"></div>' + L.map((l, i) => '<button type="button" class="lyr-l" data-pl="' + i + '">' + words(l.text) + '</button>').join('') + '<div class="lyr-pad"></div>';
    else {
      const panel = $('lyricPanel'); const clone = panel ? panel.cloneNode(true) : document.createElement('div');
      clone.removeAttribute('id'); clone.className = 'lyr-static';
      body.innerHTML = ''; body.append(clone);
    }
    paintTiming(); pageLine = -2; tick(true); karaKick();
  }
  // ---------- karaoke: words fill in as they are sung ----------
  // LRC timing is per line, so each word's moment is spread across the line by word length.
  const words = txt => String(txt || '').trim().split(/\s+/).filter(Boolean).map(w => '<span class="lyr-w">' + esc(w) + '</span>').join(' ');
  let karaRaf = 0, karaLine = -1, karaSpans = null, karaTimes = null;
  function karaPrep(L, i) {
    karaLine = i; karaSpans = null; karaTimes = null;
    const b = page?.querySelector('[data-pl="' + i + '"]'); if (!b || !L[i]) return;
    karaSpans = [...b.querySelectorAll('.lyr-w')]; if (!karaSpans.length) return;
    const start = L[i].time, gap = (L[i + 1]?.time ?? start + 6) - start;
    const chars = karaSpans.reduce((n, s) => n + s.textContent.length + 1, 0);
    const dur = Math.max(0.6, Math.min(gap * 0.92, Math.max(1, chars * 0.075)));
    let acc = 0; karaTimes = karaSpans.map(s => { const a = start + dur * acc / chars; acc += s.textContent.length + 1; return [a, start + dur * acc / chars]; });
  }
  function karaFrame() {
    karaRaf = 0;
    if (karaUpdate()) karaRaf = requestAnimationFrame(karaFrame);
  }
  function karaUpdate() {
    if (!page?.classList.contains('open')) return false;
    const a = nowAudio(), L = curLines();
    if (a && L.length) {
      const i = L.findLastIndex(l => l.time <= a.currentTime);
      if (i !== karaLine) { page.querySelectorAll('.lyr-w.sung,.lyr-w.sing').forEach(w => { w.classList.remove('sung', 'sing'); w.style.removeProperty('--p'); }); karaPrep(L, i); }
      if (karaSpans) { const t = a.currentTime; karaSpans.forEach((w, j) => { const [s0, s1] = karaTimes[j], p = Math.max(0, Math.min(1, (t - s0) / (s1 - s0))); w.classList.toggle('sung', p >= 1); w.classList.toggle('sing', p > 0 && p < 1); if (p > 0 && p < 1) w.style.setProperty('--p', (p * 100).toFixed(1) + '%'); }); }
      return !a.paused;
    }
    return false;
  }
  const karaKick = () => { karaLine = -1; if (!karaRaf) karaRaf = requestAnimationFrame(karaFrame); };
  function tick(jump) {
    if (!page?.classList.contains('open')) return;
    const a = nowAudio(), L = curLines(); if (!a || !L.length) return;
    const i = L.findLastIndex(l => l.time <= a.currentTime);
    if (i === pageLine) return; pageLine = i;
    page.querySelectorAll('.lyr-l').forEach((b, j) => { b.classList.toggle('now', j === i); b.classList.toggle('past', j < i); });
    if (armed || (!jump && Date.now() - handAt < HOLD)) return; // being read, or a line is being picked
    const el = page.querySelector('[data-pl="' + Math.max(i, 0) + '"]'), body = page.querySelector('.lyr-body');
    if (el && body) body.scrollTo({ top: el.offsetTop - body.clientHeight / 2 + el.offsetHeight / 2, behavior: jump || matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }
  function openPage() {
    buildPage(); page.classList.add('open'); chip?.classList.add('on'); chip?.setAttribute('aria-pressed', 'true');
    document.documentElement.classList.add('lyr-lock'); handAt = 0; renderPage(); page.querySelector('.lyr-body').focus({ preventScroll: true });
    const t = cur(); if (t && !curLines().length) find(t);
  }
  function closePage() { if (!page) return; armed = false; page.querySelector('.lyr-tune').hidden = true; page.classList.remove('open', 'picking'); chip?.classList.remove('on'); chip?.setAttribute('aria-pressed', 'false'); document.documentElement.classList.remove('lyr-lock'); }

  // app.js follows the current line with scrollIntoView, which also scrolls the whole Now Playing
  // sheet on a phone (the page jumps every line, even while you are reading the artwork).
  // Follow inside the lyrics box only, and not while the listener is scrolling it themselves.
  let userScrollAt = 0;
  function steadyFollow() {
    const proto = root.Element && Element.prototype, native = proto?.scrollIntoView;
    if (!native || native.__afterhoursSteady) return;
    const steady = function (opts) {
      const box = this.parentElement;
      if (box && box.id === 'lyricPanel' && this.classList?.contains('line')) {
        if (Date.now() - userScrollAt < 3500 || box.scrollHeight <= box.clientHeight + 1) return;
        const top = box.scrollTop + this.getBoundingClientRect().top - box.getBoundingClientRect().top - box.clientHeight * 0.4 + this.offsetHeight / 2;
        const smooth = opts?.behavior === 'smooth' && !matchMedia('(prefers-reduced-motion: reduce)').matches;
        box.scrollTo({ top: Math.max(0, top), behavior: smooth ? 'smooth' : 'auto' });
        return;
      }
      return native.apply(this, arguments);
    };
    steady.__afterhoursSteady = true; proto.scrollIntoView = steady;
    if (innerWidth > 720 && $('right')) $('right').scrollTop = 0; // a line shown before this ran may have moved the desktop panel
    const panel = $('lyricPanel');
    if (panel) ['touchstart', 'wheel', 'pointerdown'].forEach(ev => panel.addEventListener(ev, () => { userScrollAt = Date.now(); }, { passive: true }));
  }

  // The box on Now Playing is often off screen when a line changes: go to the current line when it comes into view.
  function followOnShow() {
    const panel = $('lyricPanel'); if (!panel || !root.IntersectionObserver) return;
    new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) panel.querySelector('.line.current')?.scrollIntoView({ block: 'nearest' }); }, { threshold: .15 }).observe(panel);
  }

  function start() {
    addStyle(); injectSettings(); buildChip(); steadyFollow(); followOnShow(); startTimingSync();
    const a = nowAudio(); if (a) { a.addEventListener('timeupdate', () => { tick(false); karaUpdate(); }); a.addEventListener('seeked', () => { tick(true); karaKick(); }); a.addEventListener('play', karaKick); }
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && page?.classList.contains('open')) { e.stopPropagation(); closePage(); } }, true);
    let rp = 0; const pnl = $('lyricPanel');
    if (pnl) new MutationObserver(() => { if (rp) return; rp = requestAnimationFrame(() => { rp = 0; renderPage(); }); }).observe(pnl, { childList: true, subtree: true });
    const panel = $('lyricPanel'); if (panel) panel.addEventListener('click', onPanelClick, true);
    // Tapping a lyric line (Now Playing tab) or the kinetic line over the artwork opens the scrollable page.
    if (panel) panel.addEventListener('click', e => { if (e.target.closest('[data-line]')) { e.stopPropagation(); openPage(); } }, true);
    document.addEventListener('click', e => { if (e.target.closest?.('.stage-line')) { e.preventDefault(); e.stopPropagation(); openPage(); } }, true);
    new MutationObserver(() => { injectSettings(); buildChip(); }).observe(document.body, { childList: true, subtree: true });
    const showOwn = () => { lastSource = scriptOf(lyricLines) ? null : 'own'; showLines(lyricLines); };
    // Hook: run after app.js's own loader; only fill in when the track's own source had no lyrics.
    const orig = root.loadLyrics;
    if (typeof orig === 'function' && !orig.__afterhoursLyrics) {
      const wrapped = async function (t) {
        const r = await orig.apply(this, arguments);
        try {
          if (!t || cur()?.id !== t.id) return r;
          if (lyricLines && lyricLines.length) showOwn(); // the track's own .lrc / manifest lyrics
          else await find(t);
        } catch { }
        return r;
      };
      wrapped.__afterhoursLyrics = true; root.loadLyrics = wrapped;
      const t = cur(); if (t && lyricLines && lyricLines.length) showOwn(); else if (t) find(t); // track restored before we loaded
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
  root.AfterhoursLyrics = { find, search, optedIn, setOpt, toggleRoman, state: () => ({ script: curScript, roman: romanOn() }), open: () => openPage(), close: () => closePage(), offset: () => offsetOf(cur()), _core: core };
})(typeof window === 'undefined' ? globalThis : window);
