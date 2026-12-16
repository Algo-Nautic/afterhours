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
    s.textContent = '.lyr-foot{display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:center;margin:18px 0 8px;font-size:12px;opacity:.75}.lyr-foot button,.lyrics .empty button{font:inherit;font-size:12px;padding:4px 10px;border-radius:999px;border:1px solid currentColor;background:transparent;color:inherit;cursor:pointer}.lyrics .empty button.green{margin:10px 0 6px}.lyr-plain p{margin:0 0 6px;line-height:1.5}'
      + '.lyr-chip{display:flex;align-items:center;justify-content:center;gap:7px;min-height:43px;padding:0 14px;border-radius:12px;border:1px solid #455b43;background:#263226;color:#d3f4ae;font-weight:700;white-space:nowrap;cursor:pointer;font-family:inherit}.lyr-chip i{font-style:normal;font-size:17px}.lyr-chip.on{background:var(--accent,#c3ef87);border-color:var(--accent,#c3ef87);color:#111412}'
      + '@media(max-width:760px){.lyr-chip{padding:0 10px}.lyr-chip .lyr-txt{display:none}}'
      + '.lyr-page{position:fixed;inset:0;z-index:900;display:none;flex-direction:column;background:radial-gradient(1100px 560px at 85% -10%,color-mix(in srgb,var(--accent,#c3ef87) 14%,transparent),transparent 60%),var(--bg,#111412);color:var(--text,#f3f5ec);overflow:hidden;font-family:"DM Sans",system-ui,sans-serif;animation:lyrIn .32s cubic-bezier(.2,1,.3,1)}@keyframes lyrIn{from{opacity:0;transform:translateY(14px)}}.lyr-page.open{display:flex}html.lyr-lock,html.lyr-lock body{overflow:hidden}'
      + '.lyr-bg{position:absolute;inset:-60px;filter:blur(70px) saturate(1.3);opacity:.35;pointer-events:none}.lyr-bg>*{width:100%;height:100%;border-radius:0!important}.lyr-page:before{content:"";position:absolute;inset:0;background:linear-gradient(180deg,rgba(17,20,18,.55),rgba(17,20,18,.88));pointer-events:none;z-index:0}'
      + '.lyr-head{position:relative;z-index:1;display:flex;align-items:center;gap:14px;padding:max(18px,env(safe-area-inset-top)) 22px 12px}.lyr-art{width:52px;height:52px;flex:none;border-radius:12px;overflow:hidden;box-shadow:0 8px 24px #0008}.lyr-art>*{width:100%;height:100%}.lyr-meta{display:flex;flex-direction:column;min-width:0;flex:1}.lyr-meta:before{content:"LYRICS";font:700 10px "DM Sans",sans-serif;letter-spacing:1.8px;color:var(--accent,#c3ef87);margin-bottom:3px}.lyr-meta strong{font:700 18px "Space Grotesk","DM Sans",sans-serif;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.lyr-meta span{color:var(--muted,#9da9a0);font-size:14px}'
      + '.lyr-close{width:42px;height:42px;border-radius:50%;border:1px solid #ffffff24;background:#ffffff0d;color:inherit;font-size:22px;cursor:pointer}.lyr-close:hover{border-color:var(--accent,#c3ef87);color:var(--accent,#c3ef87)}'
      + '.lyr-body{position:relative;scroll-behavior:auto;z-index:1;flex:1;overflow-y:auto;padding:0 max(22px,8vw) max(24px,env(safe-area-inset-bottom));outline:none;scrollbar-width:none;-webkit-mask-image:linear-gradient(transparent,#000 12%,#000 85%,transparent)}'
      + '.lyr-pad{height:38vh}.lyr-l{display:block;width:100%;text-align:left;background:none;border:0;color:inherit;font-family:"Space Grotesk","DM Sans",sans-serif;font-weight:700;font-size:clamp(24px,4.2vw,44px);line-height:1.2;letter-spacing:-.02em;padding:10px 0;opacity:.34;cursor:pointer;transition:opacity .3s,transform .3s;transform-origin:left center}.lyr-l.past{opacity:.22}.lyr-l.now{opacity:1;transform:scale(1.03);color:var(--accent,#c3ef87);text-shadow:0 0 28px color-mix(in srgb,var(--accent,#c3ef87) 45%,transparent)}.lyr-l:hover{opacity:.8}'
      + '.lyr-static{padding:20vh 0;font-size:clamp(18px,2.4vw,26px);line-height:1.6}.lyr-static .line{display:block;background:none;border:0;color:inherit;font:inherit;padding:4px 0;text-align:left}.lyr-static .lyr-foot{justify-content:flex-start;font-size:13px}'
      + '@media(prefers-reduced-motion:reduce){.lyr-l,.lyr-page{transition:none;animation:none}}';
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
    page.innerHTML = '<div class="lyr-bg"></div><header class="lyr-head"><div class="lyr-art"></div><div class="lyr-meta"><strong></strong><span></span></div><button type="button" class="lyr-close" aria-label="Close lyrics">×</button></header><div class="lyr-body" tabindex="-1"></div>';
    page.querySelector('.lyr-close').onclick = closePage;
    page.querySelector('.lyr-body').addEventListener('click', e => {
      const b = e.target.closest('[data-pl]'); const a = nowAudio(); const L = curLines();
      if (b && a && L[+b.dataset.pl]) { a.currentTime = L[+b.dataset.pl].time; if (a.paused) a.play().catch(() => { }); return; }
      const x = e.target.closest('[data-lyr]'); if (x) onPanelClick(e);
    });
    document.body.append(page);
    return page;
  }
  function renderPage() {
    if (!page?.classList.contains('open')) return;
    const t = cur();
    let artHTML = ''; try { artHTML = t ? art(t) : ''; } catch { }
    page.querySelector('.lyr-art').innerHTML = artHTML;
    page.querySelector('.lyr-bg').innerHTML = artHTML;
    page.querySelector('.lyr-meta strong').textContent = t?.title || 'Nothing playing';
    page.querySelector('.lyr-meta span').textContent = t?.artist || '';
    const body = page.querySelector('.lyr-body'), L = curLines();
    if (L.length) body.innerHTML = '<div class="lyr-pad"></div>' + L.map((l, i) => '<button type="button" class="lyr-l" data-pl="' + i + '">' + esc(l.text) + '</button>').join('') + '<div class="lyr-pad"></div>';
    else {
      const panel = $('lyricPanel'); const clone = panel ? panel.cloneNode(true) : document.createElement('div');
      clone.removeAttribute('id'); clone.className = 'lyr-static';
      body.innerHTML = ''; body.append(clone);
    }
    pageLine = -2; tick(true);
  }
  function tick(jump) {
    if (!page?.classList.contains('open')) return;
    const a = nowAudio(), L = curLines(); if (!a || !L.length) return;
    const i = L.findLastIndex(l => l.time <= a.currentTime);
    if (i === pageLine) return; pageLine = i;
    page.querySelectorAll('.lyr-l').forEach((b, j) => { b.classList.toggle('now', j === i); b.classList.toggle('past', j < i); });
    const el = page.querySelector('[data-pl="' + Math.max(i, 0) + '"]'), body = page.querySelector('.lyr-body');
    if (el && body) body.scrollTo({ top: el.offsetTop - body.clientHeight / 2 + el.offsetHeight / 2, behavior: jump || matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }
  function openPage() {
    buildPage(); page.classList.add('open'); chip?.classList.add('on'); chip?.setAttribute('aria-pressed', 'true');
    document.documentElement.classList.add('lyr-lock'); renderPage(); page.querySelector('.lyr-body').focus({ preventScroll: true });
    const t = cur(); if (t && !curLines().length) find(t);
  }
  function closePage() { if (!page) return; page.classList.remove('open'); chip?.classList.remove('on'); chip?.setAttribute('aria-pressed', 'false'); document.documentElement.classList.remove('lyr-lock'); }

  function start() {
    addStyle(); injectSettings(); buildChip();
    const a = nowAudio(); if (a) { a.addEventListener('timeupdate', () => tick(false)); a.addEventListener('seeked', () => tick(true)); }
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && page?.classList.contains('open')) { e.stopPropagation(); closePage(); } }, true);
    let rp = 0; const pnl = $('lyricPanel');
    if (pnl) new MutationObserver(() => { if (rp) return; rp = requestAnimationFrame(() => { rp = 0; renderPage(); }); }).observe(pnl, { childList: true, subtree: true });
    const panel = $('lyricPanel'); if (panel) panel.addEventListener('click', onPanelClick, true);
    // Tapping a lyric line (Now Playing tab) or the kinetic line over the artwork opens the scrollable page.
    if (panel) panel.addEventListener('click', e => { if (e.target.closest('[data-line]')) { e.stopPropagation(); openPage(); } }, true);
    document.addEventListener('click', e => { if (e.target.closest?.('.stage-line')) { e.preventDefault(); e.stopPropagation(); openPage(); } }, true);
    new MutationObserver(() => { injectSettings(); buildChip(); }).observe(document.body, { childList: true, subtree: true });
    // Hook: run after app.js's own loader; only fill in when the track's own source had no lyrics.
    const orig = root.loadLyrics;
    if (typeof orig === 'function' && !orig.__afterhoursLyrics) {
      const wrapped = async function (t) { const r = await orig.apply(this, arguments); try { if (t && cur()?.id === t.id && !(lyricLines && lyricLines.length)) await find(t); } catch { } return r; };
      wrapped.__afterhoursLyrics = true; root.loadLyrics = wrapped;
      const t = cur(); if (t && !(lyricLines && lyricLines.length)) find(t); // track restored before we loaded
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
  root.AfterhoursLyrics = { find, optedIn, setOpt, open: () => openPage(), close: () => closePage(), _core: core };
})(typeof window === 'undefined' ? globalThis : window);
