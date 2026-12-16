'use strict';
// Afterhours Inhale (Claude-owned): paste a YouTube link and the song lands in your library.
//  • Paste a YouTube link anywhere (⌘V outside a text field), into the search box, on the Requests
//    page, or open  …/afterhours/?inhale=<link>  (handy from an iOS Shortcut / share sheet).
//  • The link is only used to identify the song: this browser reads the video's public title from
//    YouTube oEmbed, then acquire.js ranks exact MusicBrainz recordings (originals first).
//  • "Get" opens the usual authorization dialog; the saved request goes to the cloud importer, which
//    downloads FLAC / 320 kbps from Soulseek. Audio is never downloaded from YouTube (YouTube blocks
//    cloud servers, and the quality is better this way).
(() => {
  if (window.AfterhoursInhale) return;
  const W = window, doc = document, q = s => doc.querySelector(s);
  const E = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const HOSTS = /^(?:www\.|m\.|music\.)?(?:youtube\.com|youtu\.be)$/i;
  function videoId(text) {
    const m = String(text || '').match(/https?:\/\/[^\s<>"']+/); if (!m) return null;
    let u; try { u = new URL(m[0]); } catch { return null; }
    if (!HOSTS.test(u.hostname)) return null;
    const id = /youtu\.be$/i.test(u.hostname) ? u.pathname.split('/')[1] : u.pathname === '/watch' ? u.searchParams.get('v') : (u.pathname.match(/^\/(?:shorts|live|embed|v)\/([^/?#]+)/) || [])[1];
    return /^[A-Za-z0-9_-]{11}$/.test(id || '') ? id : null;
  }
  const fmtT = s => { s = Math.round(Number(s) || 0); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const clip = (s, n = 200) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, n);
  // Strip upload noise ("(Official Video)", "[Lyrics]", "| Label") so the search finds the real song.
  const NOISE = /\s*[\[(](?:official\s*(?:music\s*)?(?:video|audio|visuali[sz]er|lyric(?:s)?\s*video)|lyrics?|lyric\s*video|audio|hd|hq|4k|mv|m\/v|video\s*oficial|visuali[sz]er|explicit|[^\])]*remaster(?:ed)?[^\])]*)[\])]/ig;
  function guess(videoTitle, channel) {
    const ch = clip(String(channel || '').replace(/\s*-\s*Topic$/i, '').replace(/VEVO$/i, '').replace(/\s*(?:official)$/i, ''));
    const t = clip(String(videoTitle || '').replace(NOISE, '').replace(/\s*\|\s*.*$/, '').replace(/\s*#[\p{L}\p{N}_]+/gu, ''));
    const m = t.match(/^(.+?)\s+[-–—]\s+(.+)$/);
    return m ? { title: clip(m[2]), artist: clip(m[1]) } : { title: t, artist: ch };
  }

  const css = doc.createElement('style');
  css.textContent = `
.inh{position:fixed;inset:0;z-index:95;display:grid;place-items:center;padding:max(18px,env(safe-area-inset-top)) 16px calc(18px + env(safe-area-inset-bottom));background:radial-gradient(800px 500px at 50% 0%,#ff3d5a22,transparent 65%),#0b0b0ff2;backdrop-filter:blur(18px);-webkit-backdrop-filter:blur(18px);color:var(--text,#f3f1f4);font-family:'DM Sans',system-ui,sans-serif;overflow-y:auto;animation:inhIn .3s ease-out}
@keyframes inhIn{from{opacity:0}}
.inh-card{width:min(560px,100%);border:1px solid #ffffff1f;border-radius:26px;background:linear-gradient(160deg,#ffffff10,#ffffff04);padding:20px;position:relative}
.inh-card h2{margin:0 0 4px;font:700 28px/1.1 'Space Grotesk','DM Sans',sans-serif;letter-spacing:-.4px}
.inh-card h2 span{background:linear-gradient(90deg,#ff5a6e,var(--accent,#c3ef87),#7af0ff);-webkit-background-clip:text;background-clip:text;color:transparent}
.inh-sub{color:var(--muted,#9999a7);font-size:13px;margin:0 0 14px}
.inh-x{position:absolute;top:14px;right:14px;width:40px;height:40px;border-radius:50%;border:1px solid #ffffff24;background:#ffffff0d;color:inherit;font-size:17px;cursor:pointer}
.inh-thumb{position:relative;aspect-ratio:16/9;border-radius:18px;overflow:hidden;background:#000 center/cover no-repeat;margin-bottom:14px;box-shadow:0 18px 50px #0008}
.inh-thumb::after{content:'';position:absolute;inset:0;background:radial-gradient(circle at 50% 50%,transparent 30%,#0009)}
.inh-thumb.breathe{animation:inhBreathe 2.4s ease-in-out infinite}
@keyframes inhBreathe{50%{transform:scale(.965);filter:saturate(1.4)}}
.inh-vid{display:flex;gap:12px;align-items:center;margin-bottom:12px}
.inh-vid .inh-thumb{width:120px;flex:none;margin:0;border-radius:12px;box-shadow:none}
.inh-vid b{display:block;font-size:14px;line-height:1.3}.inh-vid small{color:var(--muted,#9999a7);font-size:12px}
.inh label{display:block;font-size:12px;color:var(--muted,#9999a7);margin:10px 2px 4px}
.inh input{width:100%;box-sizing:border-box;border-radius:14px;border:1px solid #ffffff24;background:#0000004d;color:inherit;padding:11px 14px;font-size:16px}
.inh-row{display:flex;gap:8px}.inh-row input{flex:1}
.inh-row button,.inh-get{border-radius:999px;border:1px solid var(--accent,#c3ef87);background:var(--accent,#c3ef87);color:#111;font:700 14px 'DM Sans',sans-serif;padding:0 16px;min-height:42px;cursor:pointer;white-space:nowrap}
.inh-get.ghost{background:none;color:var(--accent,#c3ef87)}.inh-get:disabled{opacity:.45;cursor:default;border-color:#ffffff24;color:var(--muted,#9999a7);background:none;font-weight:500;font-size:12px}
.inh-list{display:grid;gap:8px;margin-top:12px}
.inh-item{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:10px;align-items:center;padding:11px 12px;border:1px solid #ffffff17;border-radius:14px;background:#00000026}
.inh-item:first-child{border-color:color-mix(in srgb,var(--accent,#c3ef87) 55%,transparent)}
.inh-item strong{display:block;font-size:14px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.inh-item small{display:block;margin-top:3px;color:var(--muted,#9999a7);font-size:12px}
.inh-item em{font-style:normal;color:var(--accent,#c3ef87);font-size:12px}
.inh-skel{height:58px;border-radius:14px;background:linear-gradient(90deg,#ffffff08,#ffffff18,#ffffff08);background-size:200% 100%;animation:inhSh 1.4s linear infinite}
@keyframes inhSh{to{background-position:-200% 0}}
.inh-msg{min-height:20px;font-size:13px;margin-top:10px;color:var(--muted,#9999a7)}.inh-msg.err{color:#ff8a8a}
.inh-foot{font-size:11.5px;color:var(--muted,#9999a7);margin:12px 2px 0}
@media(max-width:520px){.inh-item{grid-template-columns:1fr}.inh-item .inh-get{justify-self:start}.inh-vid .inh-thumb{width:96px}}
@media(prefers-reduced-motion:reduce){.inh,.inh-thumb.breathe,.inh-skel{animation:none}}`;
  doc.head.appendChild(css);

  let root = null;
  function close() { if (!root) return; const n = root; root = null; W.AfterhoursHub?.popOverlay?.(n); n.remove(); }
  doc.addEventListener('keydown', e => { if (e.key === 'Escape' && root) { e.stopPropagation(); close(); } }, true);

  // Public video title + channel, read by this browser (YouTube oEmbed allows the app's origin).
  async function oembed(id) {
    const r = await fetch('https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent('https://www.youtube.com/watch?v=' + id), { credentials: 'omit', referrerPolicy: 'no-referrer' });
    if (r.status === 401 || r.status === 403 || r.status === 404) throw Error('private');
    if (!r.ok) throw Error('http ' + r.status);
    const d = await r.json();
    return { title: clip(d.title), channel: clip(d.author_name) };
  }

  function open(link) {
    close();
    root = doc.createElement('div'); root.className = 'inh'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-label', 'Inhale from YouTube');
    doc.body.appendChild(root); W.AfterhoursHub?.pushOverlay?.(root, () => {});
    const self = root;
    let vid = null, video = null, list = [], token = 0;
    const live = () => root === self;
    const paint = html => { if (live()) self.innerHTML = `<div class="inh-card"><button class="inh-x" aria-label="Close">✕</button><h2>Inhale <span>a song</span></h2><p class="inh-sub">Paste a YouTube link. We find the exact song and fetch it in full quality (FLAC when available).</p>${html}</div>`; };
    const linkForm = (val, note, err) => {
      paint(`<label for="inhUrl">YouTube link</label><form class="inh-row" data-link><input id="inhUrl" type="url" inputmode="url" placeholder="https://youtu.be/…" value="${E(val || '')}" required><button>Find</button></form><div class="inh-msg${err ? ' err' : ''}" role="status">${E(note || '')}</div>`);
      self.querySelector('#inhUrl')?.focus();
    };
    async function read(v) {
      const id = videoId(v); if (!id) return linkForm(v, 'That does not look like a YouTube video link.', true);
      vid = id;
      paint(`<div class="inh-thumb breathe" style="background-image:url('https://i.ytimg.com/vi/${id}/hqdefault.jpg')"></div><div class="inh-msg" role="status">Reading the video…</div>`);
      try { video = await oembed(id); }
      catch (e) { video = null; if (!live()) return; return searchView('', /private/.test(e.message) ? 'This video is private or unavailable. Type the song instead.' : 'Couldn’t read the video title. Type the song instead.'); }
      if (!live()) return;
      const g = guess(video.title, video.channel);
      searchView(g.artist ? g.title + ' - ' + g.artist : g.title);
    }
    function searchView(query, note) {
      paint(`${vid ? `<div class="inh-vid"><div class="inh-thumb" style="background-image:url('https://i.ytimg.com/vi/${vid}/mqdefault.jpg')"></div><div><b>${E(video?.title || 'YouTube video')}</b><small>${E(video?.channel || '')}</small></div></div>` : ''}
<label for="inhQ">Song (title - artist)</label><form class="inh-row" data-search><input id="inhQ" type="search" value="${E(query)}" placeholder="Title - Artist" required><button>Search</button></form>
<div class="inh-msg" role="status">${E(note || '')}</div><div class="inh-list" aria-live="polite"></div>
<p class="inh-foot">Matches come from public MusicBrainz data, originals first. Pick the right one: the cloud importer then gets that exact recording from Soulseek after you authorize it.</p>`);
      if (query) search(query); else self.querySelector('#inhQ')?.focus();
    }
    async function search(query) {
      const box = self.querySelector('.inh-list'), msg = self.querySelector('.inh-msg'); if (!box) return;
      const my = ++token;
      msg.textContent = ''; msg.classList.remove('err');
      box.innerHTML = '<div class="inh-skel"></div><div class="inh-skel"></div><div class="inh-skel"></div>';
      try {
        if (!W.AfterhoursAcquire?.find) throw Error('Song search is not available on this page.');
        list = await W.AfterhoursAcquire.find(query);
        if (!live() || my !== token) return;
        box.innerHTML = list.length ? list.map(itemHTML).join('') : '';
        if (!list.length) { msg.textContent = 'No exact recordings found. Edit the title or artist and search again.'; }
      } catch (e) {
        if (!live() || my !== token) return;
        const m = String(e?.message || e);
        box.innerHTML = ''; msg.classList.add('err');
        msg.textContent = /unlock/i.test(m) ? 'Unlock your library first, then paste the link again.' : /busy|429|rate/i.test(m) ? 'The music directory is busy. Search again in a moment.' : 'Couldn’t reach the music directory. Check your connection and search again.';
      }
    }
    function itemHTML(r, i) {
      const A = W.AfterhoursAcquire, rel = A.firstRelease?.(r), y = A.yearOf?.(r), st = A.statusOf?.(r) || 'ok';
      const bits = [r.duration ? fmtT(r.duration) : 'duration unknown'];
      if (rel?.title) bits.push(E(rel.title) + (y ? ' (' + y + ')' : '')); else if (y) bits.push(String(y));
      const act = st === 'library' ? `<button class="inh-get ghost" data-play="${i}">▶ In your library</button>`
        : st === 'requested' ? '<em>Already requested</em>'
        : st === 'unverifiable' ? `<button class="inh-get" disabled>${!r.duration ? 'No duration, can’t verify' : 'No release, can’t verify'}</button>`
        : `<button class="inh-get" data-get="${i}" aria-label="Get ${E(r.title)} by ${E(r.artist)}">Get</button>`;
      return `<div class="inh-item"><div><strong>${E(r.title)}</strong><small>${E(r.artist)}</small><small>${bits.join(' · ')}</small></div>${act}</div>`;
    }
    self.addEventListener('click', e => {
      if (e.target.closest('.inh-x') || e.target === self) return close();
      const g = e.target.closest('[data-get]');
      if (g) { const r = list[+g.dataset.get]; if (!r) return; close(); W.AfterhoursAcquire.get(r); return; }
      const p = e.target.closest('[data-play]');
      if (p) { const t = W.AfterhoursAcquire.libraryTrack?.(list[+p.dataset.play]); if (t) { try { playTrack(t); } catch {} close(); } }
    });
    self.addEventListener('submit', e => {
      e.preventDefault();
      if (e.target.closest('[data-link]')) read(self.querySelector('#inhUrl').value.trim());
      else if (e.target.closest('[data-search]')) { const v = self.querySelector('#inhQ').value.trim(); if (v.length >= 2) search(v); }
    });
    if (link) read(link); else linkForm('');
  }

  // ⌘V / Ctrl+V a YouTube link anywhere outside a text field.
  doc.addEventListener('paste', e => {
    const t = e.target, editing = t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
    if (editing || root) return;
    const text = e.clipboardData?.getData('text') || '';
    if (videoId(text)) { e.preventDefault(); open(text.trim()); }
  });
  // A YouTube link typed or pasted into the library search box.
  const hookSearch = () => {
    const s = q('#search'); if (!s || s.dataset.inhale) return !!s; s.dataset.inhale = '1';
    s.addEventListener('input', () => { const v = s.value.trim(); if (videoId(v) && /^https?:\/\/\S+$/.test(v)) { s.value = ''; s.dispatchEvent(new Event('input')); open(v); } });
    return true;
  };
  if (!hookSearch()) { const mo = new MutationObserver(() => { if (hookSearch()) mo.disconnect(); }); mo.observe(doc.documentElement, { childList: true, subtree: true }); setTimeout(() => mo.disconnect(), 15000); }
  // …/afterhours/?inhale=<link>  (iOS Shortcut / bookmarklet). The param is removed from the address bar.
  try {
    const p = new URLSearchParams(location.search), v = p.get('inhale');
    if (v !== null) { p.delete('inhale'); history.replaceState(null, '', location.pathname + (p.toString() ? '?' + p : '') + location.hash); setTimeout(() => open(videoId(v) ? v : ''), 600); }
  } catch {}

  try { W.AfterhoursHub?.register?.({ id: 'inhale', label: 'Inhale from YouTube', icon: '◉', hint: 'Paste a YouTube link', order: 5, open: () => open() }); } catch {}
  W.AfterhoursInhale = { open, videoId, guess };
})();
