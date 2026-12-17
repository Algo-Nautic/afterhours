'use strict';
// Background playback on iPhone/iPad (Claude-owned).
// Vault tracks stream through the service worker (vault-stream-sw.js), which pulls decrypted pieces from this page.
// iOS suspends the service worker when the home-screen app goes to the background or the screen locks, so a streamed
// song stalls a few seconds later. Here, on iOS only:
//  - the audio session is marked as media playback (keeps sound with the screen locked and the silent switch on);
//  - the whole current track is decrypted into memory shortly after it starts (AfterhoursVault.holdBlob);
//  - when the app is hidden, the player switches from the stream to that in-memory copy at the same position;
//  - while hidden, the next track is held in memory before the current one ends, and vault.js skips the stream path,
//    so the next song starts without the service worker.
(() => {
  const IOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch {}
  if (!IOS) return;
  const a = document.getElementById('audio'), V = () => window.AfterhoursVault;
  if (!a) return;
  const cur = () => (typeof current !== 'undefined' ? current : null);
  const req = () => (typeof playRequest !== 'undefined' ? playRequest : 0);
  const streamed = () => /__vault_audio__\//.test(a.currentSrc || a.src || '');
  let myURL = null, holdTimer = 0, swapping = false, nextHeld = null;

  function holdCurrent() {
    clearTimeout(holdTimer);
    const t = cur(); if (!t?.vault || !V()?.holdBlob) return;
    // Let the stream use the network first, then decrypt the whole track (mostly from the encrypted on-device cache).
    holdTimer = setTimeout(() => { if (cur()?.id === t.id) V().holdBlob(t.vault).catch(() => {}); }, document.hidden ? 0 : 4000);
  }

  async function toBlob() {
    if (swapping || !document.hidden || !streamed()) return;
    const t = cur(), r = req(); if (!t?.vault || !V()?.holdBlob) return;
    swapping = true;
    try {
      const blob = await V().holdBlob(t.vault);
      if (!blob || r !== req() || cur()?.id !== t.id || !streamed()) return;
      const at = a.currentTime, wasPlaying = !a.paused && !a.ended, rate = a.playbackRate;
      const url = URL.createObjectURL(blob);
      const onMeta = () => {
        a.removeEventListener('loadedmetadata', onMeta);
        try { a.currentTime = at; } catch {}
        a.playbackRate = rate;
        if (wasPlaying) a.play().catch(() => {});
        V().closeStream?.();
      };
      a.addEventListener('loadedmetadata', onMeta);
      if (myURL) URL.revokeObjectURL(myURL);
      myURL = url; a.src = url; a.load();
    } catch {} finally { swapping = false; }
  }

  function nextGuess() {
    try {
      const c = cur(); if (!c) return null;
      const ok = t => (t && t.vault && t.id !== c.id ? t : null);
      if (Array.isArray(queue) && queue.length) return ok(trackBy(queue[0]));
      if (settings?.shuffle) return ok(typeof shufflePeek === 'function' ? shufflePeek() : null);
      const l = source(), i = l.findIndex(t => t.id === c.id);
      return i >= 0 ? ok(l[(i + 1) % l.length]) : null;
    } catch { return null; }
  }
  function source() {
    const l = (typeof playSource === 'function' ? playSource() : typeof list === 'function' ? list() : tracks).filter(playable);
    return l.length ? l : tracks.filter(playable);
  }
  function prevGuess() {
    try {
      const c = cur(); if (!c || a.currentTime > 3) return null; // previous() just restarts the song
      const l = source(), i = l.findIndex(t => t.id === c.id);
      const t = l[(i - 1 + l.length) % l.length];
      return t && t.vault && t.id !== c.id ? t : null;
    } catch { return null; }
  }

  // Lock screen / Control Center next & previous. playTrack() stops the current song, then decrypts the next one.
  // With the app hidden, iOS suspends a page that has gone silent, so the next song never started and the music
  // just stopped. While hidden, keep the current song playing until the target track is whole in memory, then switch.
  // The lock screen shows the song it is moving to (with "loading…") right away, and pressing again while it loads
  // moves one further, so a song can be skipped before it ever plays.
  let pending = null;
  function candidates(action) {
    const c = cur(); if (!c) return [];
    const out = [], seen = new Set([c.id]); let add = (t, q = 0) => { if (t && !seen.has(t.id) && playable(t)) { seen.add(t.id); out.push({ t, q }); } };
    const l = source(), i = l.findIndex(t => t.id === c.id), n = l.length;
    if (action === 'nexttrack') {
      const Q = Array.isArray(queue) ? queue.length : 0; // past the queue, every queued song was skipped too
      if (Q) queue.forEach((id, k) => add(trackBy(id), k + 1));
      const add0 = add; add = (t) => add0(t, Q);
      if (settings?.shuffle && n > 1) {
        add(typeof shufflePeek === 'function' ? shufflePeek() : null);
        const rest = l.slice(); for (let k = rest.length - 1; k > 0; k--) { const j = Math.floor(Math.random() * (k + 1)); [rest[k], rest[j]] = [rest[j], rest[k]]; }
        rest.forEach(t => add(t));
      } else for (let k = 1; k < n; k++) add(l[(Math.max(i, 0) + k) % n]);
    } else for (let k = 1; k < n; k++) add(l[((i < 0 ? 0 : i) - k + n * 2) % n]);
    return out;
  }
  function showLoading(t) {
    const ms = navigator.mediaSession; if (!ms || typeof MediaMetadata === 'undefined') return;
    try {
      const art = ms.metadata?.artwork?.length ? [...ms.metadata.artwork] : [{ src: new URL('icon-512.png', location.href).href, sizes: '512x512', type: 'image/png' }];
      ms.metadata = new MediaMetadata({ title: t.title || 'Afterhours', artist: (t.artist ? t.artist + ' · ' : '') + 'loading…', album: t.album || 'Afterhours', artwork: art });
    } catch {}
  }
  function restore() {
    const c = cur(), ms = navigator.mediaSession; if (!c || !ms || typeof MediaMetadata === 'undefined') return;
    try { ms.metadata = new MediaMetadata({ title: c.title || 'Afterhours', artist: c.artist || '', album: c.album || 'Afterhours', artwork: pending?.art || [] }); } catch {}
  }
  function commit(p) {
    pending = null;
    const { t, q } = p.list[p.at];
    try { if (q && Array.isArray(queue)) { queue.splice(0, q); if (typeof persist === 'function') persist(); } } catch {}
    try { if (p.action === 'nexttrack') shuffleNext = null; } catch {}
    playTrack(t);
  }
  function gapless(action, handler) {
    return async details => {
      if (pending && pending.action !== action) { restore(); pending = null; return; } // e.g. previous while next loads: stay
      if (!pending) {
        if (!document.hidden || a.paused || !cur() || typeof playTrack !== 'function') return handler(details);
        if (action === 'previoustrack' && a.currentTime > 3) return handler(details); // previous() restarts the song
        const list = candidates(action); if (!list.length) return handler(details);
        pending = { action, list, at: 0, art: navigator.mediaSession?.metadata?.artwork ? [...navigator.mediaSession.metadata.artwork] : [] };
      } else if (pending.at + 1 < pending.list.length) pending.at++;
      const p = pending, at = p.at, t = p.list[at].t;
      showLoading(t);
      try { if (t.vault && V()?.holdBlob) await Promise.race([V().holdBlob(t.vault), new Promise(r => setTimeout(r, 25000))]); } catch {}
      if (pending === p && p.at === at) commit(p);
    };
  }
  window.AfterhoursSkip = Object.freeze({ loading: () => !!pending });
  const ms = navigator.mediaSession;
  if (ms?.setActionHandler) {
    const set = ms.setActionHandler.bind(ms);
    ms.setActionHandler = (action, handler) => set(action, typeof handler === 'function' && (action === 'nexttrack' || action === 'previoustrack') ? gapless(action, handler) : handler);
    for (const [action, name] of [['nexttrack', 'next'], ['previoustrack', 'previous']]) {
      const f = typeof window[name] === 'function' ? window[name] : null;
      if (f) try { ms.setActionHandler(action, () => f()); } catch {}
    }
  }
  function holdNext() {
    if (!document.hidden || a.paused || !cur()?.vault || !V()?.holdBlob) return;
    const d = a.duration; if (!Number.isFinite(d) || d - a.currentTime > 90) return;
    const n = nextGuess(); if (!n || nextHeld === n.id) return;
    nextHeld = n.id; V().holdBlob(n.vault).catch(() => { nextHeld = null; });
  }

  a.addEventListener('playing', () => { if (streamed()) holdCurrent(); if (document.hidden) toBlob(); });
  a.addEventListener('loadstart', () => {
    if (pending && cur()) pending = null; // the song changed some other way (it ended, or a tap in the app)
    nextHeld = null;
    if (myURL && (a.currentSrc || a.src) !== myURL) { URL.revokeObjectURL(myURL); myURL = null; }
  });
  a.addEventListener('timeupdate', holdNext);
  document.addEventListener('visibilitychange', () => { if (document.hidden) { toBlob(); holdNext(); } });
  addEventListener('pagehide', toBlob);
  window.AfterhoursBackground = Object.freeze({ toBlob, state: () => ({ streamed: streamed(), held: !!myURL, nextHeld }) });
})();
