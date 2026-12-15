// Afterhours lyrics finder (Claude-owned extension).
// When a track has no lyrics from its own source (.lrc import or manifest), and the
// owner has opted in, look up the exact recording on LRCLIB (lrclib.net), verify the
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
    return t.replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim();
  }
  function artists(s) {
    const a = String(s ?? '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase()
      .split(/\s*(?:,|;|\/|&|\bx\b|\band\b|\bfeat\.?|\bft\.?|\bfeaturing\b|\bwith\b|\bvs\.?)\s*/)
      .map(x => x.replace(/^the\s+/, '').replace(/[^a-z0-9]+/g, ' ').trim()).filter(Boolean);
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
    if (stripTitle(rec.trackName) !== stripTitle(track.title)) return false;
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
  const core = { stripTitle, artists, artistMatch, parse, verify, pick };
  if (typeof module !== 'undefined' && module.exports) { module.exports = core; }
  if (typeof document === 'undefined') return;

  // ---------- browser ----------
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const optedIn = () => { try { return localStorage.getItem(OPT_KEY) === '1'; } catch { return false; } };
  const setOpt = v => { try { localStorage.setItem(OPT_KEY, v ? '1' : '0'); } catch { } };
  const cur = () => { try { return current; } catch { return null; } };

  // IndexedDB cache, device-local: {id, source:'lrclib'|'manual'|'none', synced, plain, instrumental, lrclibId, rejected:[], at}
  let dbp;
  function db() {
    return dbp ||= new Promise((res, rej) => { const r = indexedDB.open('afterhours-lyrics', 1); r.onupgradeneeded = () => r.result.createObjectStore('lyrics', { keyPath: 'id' }); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  }
  async function cget(id) { try { const d = await db(); return await new Promise(r => { const q = d.transaction('lyrics').objectStore('lyrics').get(id); q.onsuccess = () => r(q.result || null); q.onerror = () => r(null); }); } catch { return null; } }
  async function cput(v) { try { const d = await db(); await new Promise(r => { const tx = d.transaction('lyrics', 'readwrite'); tx.objectStore('lyrics').put({ ...v, at: Date.now() }); tx.oncomplete = tx.onerror = r; }); } catch { } }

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

  function showLines(lines) {
    try { lyricLines = lines; activeLine = -1; } catch { return; }
    $('lyricPanel').innerHTML = lines.map((l, i) => '<button class="line" data-line="' + i + '">' + esc(l.text) + '</button>').join('') + footer();
    try { updateTime(); } catch { }
  }
  function showPlain(text) {
    try { lyricLines = []; activeLine = -1; } catch { }
    $('lyricPanel').innerHTML = '<div class="lyr-plain">' + String(text).split(/\r?\n/).map(l => '<p>' + (esc(l) || '&nbsp;') + '</p>').join('') + '</div>' + footer('Unsynced lyrics');
  }
  function showMsg(html, withFooter = true) { $('lyricPanel').innerHTML = '<div class="empty">' + html + '</div>' + (withFooter ? footer() : ''); }
  let lastSource = null;
  function footer(note) {
    const src = lastSource === 'lrclib' ? 'Lyrics from LRCLIB' : lastSource === 'manual' ? 'Your lyrics' : '';
    const wrong = lastSource === 'lrclib' ? '<button type="button" data-lyr="wrong">Wrong lyrics?</button>' : '';
    return '<div class="lyr-foot">' + [note, src].filter(Boolean).map(esc).join(' · ') + ' ' + wrong + '<button type="button" data-lyr="paste">' + (lastSource === 'manual' ? 'Edit lyrics' : 'Paste lyrics') + '</button></div>';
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
    if (!optedIn()) { lastSource = null; return showMsg('No lyrics for this track yet.<br><button type="button" class="green" data-lyr="enable">Find lyrics automatically</button><br><small>Sends this song\'s artist, title, album and length to LRCLIB.</small>'); }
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
      await cput(v); d.close(); if (cur()?.id === t.id) render(t, v);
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
    else if (act === 'wrong') {
      const c = await cget(t.id);
      await cput({ id: t.id, source: 'none', rejected: [...new Set([...(c?.rejected || []), c?.lrclibId].filter(x => x != null))], at: 0 });
      find(t, { force: true });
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
    s.textContent = '.lyr-foot{display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:center;margin:18px 0 8px;font-size:12px;opacity:.75}.lyr-foot button,.lyrics .empty button{font:inherit;font-size:12px;padding:4px 10px;border-radius:999px;border:1px solid currentColor;background:transparent;color:inherit;cursor:pointer}.lyrics .empty button.green{margin:10px 0 6px}.lyr-plain p{margin:0 0 6px;line-height:1.5}';
    document.head.append(s);
  }

  function start() {
    addStyle(); injectSettings();
    const panel = $('lyricPanel'); if (panel) panel.addEventListener('click', onPanelClick, true);
    new MutationObserver(() => injectSettings()).observe(document.body, { childList: true });
    // Hook: run after app.js's own loader; only fill in when the track's own source had no lyrics.
    const orig = root.loadLyrics;
    if (typeof orig === 'function' && !orig.__afterhoursLyrics) {
      const wrapped = async function (t) { const r = await orig.apply(this, arguments); try { if (t && cur()?.id === t.id && !(lyricLines && lyricLines.length)) await find(t); } catch { } return r; };
      wrapped.__afterhoursLyrics = true; root.loadLyrics = wrapped;
      const t = cur(); if (t && !(lyricLines && lyricLines.length)) find(t); // track restored before we loaded
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
  root.AfterhoursLyrics = { find, optedIn, setOpt, _core: core };
})(typeof window === 'undefined' ? globalThis : window);
