'use strict';
// Afterhours Inhale (Claude-owned): paste a YouTube link and its audio is inhaled into your library.
//  • Paste a YouTube link anywhere (⌘V outside a text field), into the search box, on the Requests
//    page, or open  …/afterhours/?inhale=<link>  (handy from an iOS Shortcut / share sheet).
//  • The cloud importer reads the video, you confirm title / artist / album, and Render saves the
//    video's AAC audio (~128 kbps, tagged "YT AAC") to your encrypted vault. It then shows up in
//    Requests like any other download. A later FLAC of the same song can replace it.
//  • Uses the importer key the Requests page already stores on this device. Nothing else leaves it.
(() => {
  if (window.AfterhoursInhale) return;
  const W = window, doc = document, q = s => doc.querySelector(s);
  const E = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const lsGet = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  const RENDER = 'https://afterhours-https-import.onrender.com/';
  const KEY_LS = 'afterhours:importer-key-v1', SENT_LS = 'afterhours:cloud-requests-v1', ITEMS_LS = 'afterhours:inhaled-v1';
  const BASIS = 'user_authorized_youtube_audio_and_private_storage';
  const key = () => lsGet(KEY_LS, '');
  const HOSTS = /^(?:www\.|m\.|music\.)?(?:youtube\.com|youtu\.be)$/i;
  function videoId(text) {
    const m = String(text || '').match(/https?:\/\/[^\s<>"']+/); if (!m) return null;
    let u; try { u = new URL(m[0]); } catch { return null; }
    if (!HOSTS.test(u.hostname)) return null;
    let id = /youtu\.be$/i.test(u.hostname) ? u.pathname.split('/')[1] : u.pathname === '/watch' ? u.searchParams.get('v') : (u.pathname.match(/^\/(?:shorts|live|embed|v)\/([^/?#]+)/) || [])[1];
    return /^[A-Za-z0-9_-]{11}$/.test(id || '') ? id : null;
  }
  const items = () => lsGet(ITEMS_LS, []);
  const fmtT = s => { s = Math.round(Number(s) || 0); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };

  const css = doc.createElement('style');
  css.textContent = `
.inh{position:fixed;inset:0;z-index:95;display:grid;place-items:center;padding:max(18px,env(safe-area-inset-top)) 16px calc(18px + env(safe-area-inset-bottom));background:radial-gradient(800px 500px at 50% 0%,#ff3d5a22,transparent 65%),#0b0b0ff2;backdrop-filter:blur(18px);-webkit-backdrop-filter:blur(18px);color:var(--text,#f3f1f4);font-family:'DM Sans',system-ui,sans-serif;overflow-y:auto;animation:inhIn .3s ease-out}
@keyframes inhIn{from{opacity:0}}
.inh-card{width:min(520px,100%);border:1px solid #ffffff1f;border-radius:26px;background:linear-gradient(160deg,#ffffff10,#ffffff04);padding:20px;position:relative}
.inh-card h2{margin:0 0 4px;font:700 28px/1.1 'Space Grotesk','DM Sans',sans-serif;letter-spacing:-.4px}
.inh-card h2 span{background:linear-gradient(90deg,#ff5a6e,var(--accent,#c3ef87),#7af0ff);-webkit-background-clip:text;background-clip:text;color:transparent}
.inh-sub{color:var(--muted,#9999a7);font-size:13px;margin:0 0 14px}
.inh-x{position:absolute;top:14px;right:14px;width:40px;height:40px;border-radius:50%;border:1px solid #ffffff24;background:#ffffff0d;color:inherit;font-size:17px;cursor:pointer}
.inh-thumb{position:relative;aspect-ratio:16/9;border-radius:18px;overflow:hidden;background:#000 center/cover no-repeat;margin-bottom:14px;box-shadow:0 18px 50px #0008}
.inh-thumb::after{content:'';position:absolute;inset:0;background:radial-gradient(circle at 50% 50%,transparent 30%,#0009)}
.inh-thumb.breathe{animation:inhBreathe 2.4s ease-in-out infinite}
@keyframes inhBreathe{50%{transform:scale(.965);filter:saturate(1.4)}}
.inh-thumb.gone{animation:inhGone .9s cubic-bezier(.6,0,.4,1) forwards}
@keyframes inhGone{60%{transform:scale(.25) rotate(-8deg);border-radius:50%;opacity:.9}100%{transform:scale(0) rotate(-20deg);border-radius:50%;opacity:0}}
.inh label{display:block;font-size:12px;color:var(--muted,#9999a7);margin:10px 2px 4px}
.inh input[type=text],.inh input[type=url],.inh input[type=password]{width:100%;box-sizing:border-box;border-radius:14px;border:1px solid #ffffff24;background:#0000004d;color:inherit;padding:11px 14px;font-size:16px}
.inh-grid{display:grid;grid-template-columns:1fr 1fr;gap:0 10px}.inh-grid .full{grid-column:1/-1}
.inh-lic{display:flex;gap:10px;align-items:flex-start;font-size:13px;margin:14px 2px;color:var(--text,#f3f1f4)}
.inh-lic input{margin-top:3px;width:18px;height:18px;accent-color:var(--accent,#c3ef87)}
.inh-go{width:100%;min-height:50px;border-radius:999px;border:0;background:linear-gradient(90deg,#ff5a6e,var(--accent,#c3ef87));color:#111;font:700 16px 'DM Sans',sans-serif;cursor:pointer}
.inh-go:disabled{opacity:.45;cursor:default}
.inh-msg{min-height:20px;font-size:13px;margin-top:10px;color:var(--muted,#9999a7)}.inh-msg.err{color:#ff8a8a}
.inh-meta{font-size:12px;color:var(--muted,#9999a7);margin-top:8px}
.inh-row{display:flex;gap:8px}.inh-row input{flex:1}
.inh-row button{border-radius:999px;border:1px solid var(--accent,#c3ef87);background:var(--accent,#c3ef87);color:#111;font:700 14px 'DM Sans',sans-serif;padding:0 16px;cursor:pointer}
@media(prefers-reduced-motion:reduce){.inh,.inh-thumb.breathe,.inh-thumb.gone{animation:none}}`;
  doc.head.appendChild(css);

  let root = null;
  function close() { if (!root) return; const n = root; root = null; W.AfterhoursHub?.popOverlay?.(n); n.remove(); }
  doc.addEventListener('keydown', e => { if (e.key === 'Escape' && root) { e.stopPropagation(); close(); } }, true);
  async function post(route, body) {
    const res = await fetch(RENDER + route, { method: 'POST', headers: { Authorization: 'Bearer ' + key(), 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    let data = {}; try { data = await res.json(); } catch {}
    return { status: res.status, data };
  }

  // Open the inhale sheet. With a link it reads the video straight away.
  function open(link) {
    close();
    root = doc.createElement('div'); root.className = 'inh'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-label', 'Inhale from YouTube');
    doc.body.appendChild(root); W.AfterhoursHub?.pushOverlay?.(root, () => {});
    const self = root;
    let meta = null, url = link || '';
    const paint = html => { if (root === self) self.innerHTML = `<div class="inh-card"><button class="inh-x" aria-label="Close">✕</button><h2>Inhale <span>a song</span></h2><p class="inh-sub">Paste a YouTube link. Its audio is saved to your private library.</p>${html}</div>`; };
    const msg = (t, err) => { const m = self.querySelector('.inh-msg'); if (m) { m.textContent = t; m.classList.toggle('err', !!err); } };
    const linkForm = (val, note, err) => {
      paint(`${key() ? '' : '<label for="inhKey">Importer key (saved on this device, same as Requests)</label><input id="inhKey" type="password" autocomplete="off" required>'}<label for="inhUrl">YouTube link</label><form class="inh-row" data-link><input id="inhUrl" type="url" inputmode="url" placeholder="https://youtu.be/…" value="${E(val || '')}" required><button>Read</button></form><div class="inh-msg${err ? ' err' : ''}" role="status">${E(note || '')}</div>`);
      self.querySelector(key() ? '#inhUrl' : '#inhKey')?.focus();
    };
    async function read(v) {
      const k = self.querySelector('#inhKey')?.value.trim(); if (k) lsSet(KEY_LS, k);
      const id = videoId(v); if (!id) return linkForm(v, 'That does not look like a YouTube video link.', true);
      if (!key()) return linkForm(v, 'Enter your importer key first.', true);
      url = v;
      paint(`<div class="inh-thumb breathe" style="background-image:url('https://i.ytimg.com/vi/${id}/hqdefault.jpg')"></div><div class="inh-msg" role="status">Reading the video…</div>`);
      const slow = setTimeout(() => msg('Waking the cloud importer… this can take about a minute.'), 6000), slower = setTimeout(() => msg('Still reading the video. On the free cloud plan this can take a couple of minutes.'), 75000);
      try {
        const r = await post('v1/youtube', { url: v, preview: true });
        clearTimeout(slow); clearTimeout(slower); if (root !== self) return;
        if (r.status === 401) { localStorage.removeItem(KEY_LS); return linkForm(v, 'The importer key was rejected. Enter it again.', true); }
        if (r.status !== 200) return linkForm(v, r.data.error || 'Could not read that video (' + r.status + ').', true);
        meta = r.data; confirmForm();
      } catch { clearTimeout(slow); clearTimeout(slower); if (root === self) linkForm(v, 'Could not reach the cloud importer. Check your connection and try again.', true); }
    }
    function confirmForm() {
      paint(`<div class="inh-thumb" style="background-image:url('${E(meta.thumbnail)}')"></div>
<form data-confirm><div class="inh-grid"><div class="full"><label for="inhTitle">Title</label><input id="inhTitle" type="text" maxlength="299" value="${E(meta.title)}" required></div>
<div><label for="inhArtist">Artist</label><input id="inhArtist" type="text" maxlength="299" value="${E(meta.artist)}" required></div><div><label for="inhAlbum">Album</label><input id="inhAlbum" type="text" maxlength="299" value="${E(meta.album)}" required></div></div>
<p class="inh-meta">“${E(meta.videoTitle)}” · ${E(meta.channel)} · ${fmtT(meta.duration)}</p>
<label class="inh-lic"><input id="inhLic" type="checkbox" required> I’m allowed to save this video’s audio and keep it privately in my library.</label>
<button class="inh-go" disabled>Inhale ✦</button></form><div class="inh-msg" role="status">Saved as AAC (~128 kbps) from YouTube. Check the names: they become the song’s tags.</div>`);
      const lic = self.querySelector('#inhLic'), go = self.querySelector('.inh-go');
      lic.onchange = () => { go.disabled = !lic.checked; };
    }
    async function inhale(f) {
      const title = f.querySelector('#inhTitle').value.trim(), artist = f.querySelector('#inhArtist').value.trim(), album = f.querySelector('#inhAlbum').value.trim();
      if (!title || !artist || !album || !f.querySelector('#inhLic').checked) return;
      const go = f.querySelector('.inh-go'); go.disabled = true; go.textContent = 'Inhaling…';
      if ('Notification' in W && Notification.permission === 'default') { try { Notification.requestPermission(); } catch {} }
      try {
        const now = Date.now(), r = await post('v1/youtube', { url, title, artist, album, licenseConfirmed: true, licenseBasis: BASIS, updatedAt: now });
        if (root !== self) return;
        if (r.status !== 200 && r.status !== 202) { go.disabled = false; go.textContent = 'Inhale ✦'; return msg(r.data.error || 'The importer refused (' + r.status + ').', true); }
        const id = 'yt:' + meta.videoId;
        const list = items().filter(x => x.id !== id);
        list.push({ id, videoId: meta.videoId, title: r.data.title || title, artist: r.data.artist || artist, album, duration: r.data.duration || meta.duration, updatedAt: now, licenseConfirmed: true, licenseBasis: BASIS });
        lsSet(ITEMS_LS, list.slice(-200));
        const sent = lsGet(SENT_LS, {}); sent[id] = { number: r.data.requestNumber, at: now }; lsSet(SENT_LS, sent);
        self.querySelector('.inh-thumb')?.classList.add('gone');
        msg(r.data.status === 'in_library' ? 'Already in your library.' : 'Inhaled. It’s downloading in the cloud now.');
        setTimeout(() => { if (root === self) { close(); W.AfterhoursTracker?.open?.(id); } }, 950);
      } catch { if (root === self) { go.disabled = false; go.textContent = 'Inhale ✦'; msg('Could not reach the cloud importer. Try again.', true); } }
    }
    self.addEventListener('click', e => { if (e.target.closest('.inh-x') || e.target === self) close(); });
    self.addEventListener('submit', e => {
      e.preventDefault();
      if (e.target.closest('[data-link]')) read(self.querySelector('#inhUrl').value.trim());
      else if (e.target.closest('[data-confirm]')) inhale(e.target);
    });
    if (link && key()) read(link); else linkForm(link);
  }

  // Resend after a failed attempt (the importer re-queues an existing YouTube request).
  async function resend(id) {
    const x = items().find(i => i.id === id); if (!x || !key()) return false;
    try {
      const r = await post('v1/youtube', { url: 'https://youtu.be/' + x.videoId, title: x.title, artist: x.artist, album: x.album, licenseConfirmed: true, licenseBasis: BASIS, updatedAt: x.updatedAt });
      const sent = lsGet(SENT_LS, {});
      sent[id] = r.status === 200 || r.status === 202 ? { number: r.data.requestNumber, at: Date.now() } : { error: r.data.error || 'Request refused', at: Date.now() };
      lsSet(SENT_LS, sent); return true;
    } catch { return false; }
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
  W.AfterhoursInhale = { open, items, resend, videoId };
})();
