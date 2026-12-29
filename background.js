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
  const loadingNow = () => (typeof loadingTrack !== 'undefined' ? loadingTrack : null); // being fetched; `current` is null meanwhile
  const req = () => (typeof playRequest !== 'undefined' ? playRequest : 0);
  const streamed = () => /__vault_audio__\//.test(a.currentSrc || a.src || '');
  let myURL = null, holdTimer = 0, swapping = false, nextHeld = null;

  let holdFor = null;
  function holdCurrent() {
    const t = cur(); if (!t?.vault || !V()?.holdBlob) return;
    if (holdFor === t.id && !document.hidden) return; // already scheduled for this song: a seek (new 'playing') must not push it back
    clearTimeout(holdTimer); holdFor = t.id;
    // Let the stream use the network first, then decrypt the whole track (mostly from the encrypted on-device cache).
    holdTimer = setTimeout(() => { if (cur()?.id === t.id) V().holdBlob(t.vault).then(() => holdAhead(t), () => { if (holdFor === t.id) { holdFor = null; if (streamed()) holdCurrent(); /* keep trying while it plays */ } }); }, document.hidden ? 0 : 4000);
  }
  // Once the current song is whole in memory, hold the next one too, so a lock-screen skip switches at once
  // instead of waiting for the next song to download and decrypt (vault.js keeps exactly current + next).
  function holdAhead(t) {
    if (cur()?.id !== t.id || pending) return;
    const n = nextGuess(); if (!n || nextHeld === n.id) return;
    nextHeld = n.id; V().holdBlob(n.vault).catch(() => { if (nextHeld === n.id) nextHeld = null; });
  }

  // Switch the player from the service-worker stream to the in-memory copy of the same song, at `at` (or where it is).
  // A seek made while the in-memory copy is loading (a second lyric tap, scrubbing on) would be dropped by the
  // browser, or overwritten by the swap's own seek. Remember the latest one and apply it when the copy is ready.
  let swapSeek = null, waiting = null;
  const wanted = at => { try { window.AfterhoursPlaylog?.asked(at); } catch {} }; // the rewind alarm must know which moves were asked for
  try {
    const d = Object.getOwnPropertyDescriptor(a, 'currentTime') || Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'currentTime');
    if (d?.set && d.get) Object.defineProperty(a, 'currentTime', {
      configurable: true, get() { return swapSeek && Number.isFinite(swapSeek.at) ? swapSeek.at : d.get.call(a); },
      set(v) {
        const at = +v; if (swapSeek && Number.isFinite(at)) swapSeek.at = at;
        // Never let a seek reach a FLAC stream: Apple's parser searches the stream for the place, and when the player moves to
        // the copy in memory that search goes on for ever, using a whole processor core per seek.
        if (at >= .05 && a.readyState >= 1 && streamed() && cur()?.vault && V()?.holdBlob) { wanted(at); if (!waiting) goToMemory(cur(), at, false, true); return; }
        try { d.set.call(a, v); } catch {}
      }
    });
    a.fastSeek = v => { a.currentTime = v; }; // the lock-screen slider
  } catch {}
  function swap(blob, at, playing) {
    const wasPlaying = playing || !a.paused && !a.ended || !!swapSeek?.playing && a.readyState < 1, rate = a.playbackRate, url = URL.createObjectURL(blob);
    if (!Number.isFinite(at)) at = a.currentTime;
    const id = cur()?.id, r = req(), sk = (swapSeek = { at, playing: wasPlaying });
    const onMeta = () => {
      if ((a.currentSrc || a.src) !== url) return;
      a.removeEventListener('loadedmetadata', onMeta);
      if (swapSeek === sk) swapSeek = null;
      try { a.currentTime = sk.at; } catch {}
      a.playbackRate = rate;
      if (wasPlaying) a.play().catch(() => {});
      if (r === req() && cur()?.id === id) V().closeStream?.();
    };
    a.addEventListener('loadedmetadata', onMeta);
    setTimeout(() => { a.removeEventListener('loadedmetadata', onMeta); if (swapSeek === sk) swapSeek = null; }, 30000);
    if (myURL) URL.revokeObjectURL(myURL);
    myURL = url; a.src = url; a.load();
  }
  async function toBlob() {
    const t = cur(), r = req(); if (!t?.vault || !V()?.holdBlob) return;
    if (waiting || swapping === t.id || !document.hidden || !streamed()) return;
    swapping = t.id;
    try {
      const blob = await V().holdBlob(t.vault);
      if (!blob || waiting || !document.hidden || r !== req() || cur()?.id !== t.id || !streamed()) return; // back in front already: leave the stream alone
      swap(blob);
    } catch {} finally { if (swapping === t.id) swapping = null; }
  }
  // A seek on a streamed song (tapping a lyric line, the scrubber, a saved place) must not be answered by the stream: iOS
  // guesses the position in a FLAC stream, plays a different part of the song than the clock shows, and the later move to
  // memory then jumps. The copy in memory has an exact index (flac-index.js), so every seek goes there. If it isn't ready,
  // fetch the rest of the song first: the clock waits at the place you asked for, silently, with the loading ring.
  const SEEK_WAIT = 25000, CUT_WAIT = 60000;
  function endWait(w) { if (waiting !== w) return; waiting = null; clearTimeout(w.timer); clearTimeout(w.ring); a.muted = w.muted; document.documentElement.classList.remove('ah-buffering'); }
  // A song cut short goes on by itself, unless you paused while it waited on the silent clip (lock screen, a call).
  const goesOn = w => w.ended && !(w.silent && a.paused);
  function exactSeek() {
    const t = cur(); if (waiting || (swapping && swapping === t?.id) || !streamed() || !t?.vault || !V()?.holdBlob) return;
    if (a.currentTime >= .05) goToMemory(t, a.currentTime, false); // the very start is always exact
  }
  function goToMemory(t, at, cut, held) { // held: the stream itself was not moved
    const ready = V().heldNow?.(t.vault);
    if (ready) { swap(ready, at, cut); return; }
    const r = req(), sk = (swapSeek = { at }), w = (waiting = { id: t.id, muted: a.muted, ended: cut }), until = Date.now() + (cut ? CUT_WAIT : SEEK_WAIT);
    a.muted = true; w.ring = setTimeout(() => { if (waiting === w && (!a.paused || w.ended)) document.documentElement.classList.add('ah-buffering'); }, 350);
    const giveUp = () => { if (waiting !== w) return; endWait(w); if (swapSeek === sk) swapSeek = null; if (w.silent && onSilence()) { gap = { id: t.id, at: sk.at }; restore(); return; }
      if (held && r === req()) try { wanted(a.currentTime); toast('Could not jump there: the song has not been downloaded yet.'); } catch {}
      if (cut && r === req()) { try { dispatchEvent(new Event('afterhours:loadfail')); toast('The rest of “' + t.title + '” could not be downloaded.'); if (settings.autoNext) next(); } catch {} } };
    w.timer = setTimeout(giveUp, until - Date.now()); clearTimeout(holdTimer); holdFor = t.id;
    const fetchAll = () => V().holdBlob(t.vault).then(b => {
      if (waiting !== w) return; endWait(w);
      if (b && r === req() && cur()?.id === t.id && (streamed() || w.silent && onSilence())) swap(b, sk.at, goesOn(w)); else if (swapSeek === sk) swapSeek = null;
      holdAhead(t);
    }, () => { if (cut && waiting === w && Date.now() < until - 3000) setTimeout(() => { if (waiting === w) fetchAll(); }, 2000); else { holdFor = null; giveUp(); } });
    fetchAll();
  }

  // While a seek waits, the stream may be past the real end of the file (its position is a guess) and report that the song
  // ended, which would skip to the next one. Caught before any other listener hears it; the song goes on from memory.
  // The same when a later piece of the song cannot be downloaded (a tunnel, a server hiccup): iOS takes the cut stream for a
  // whole song and reports a normal ending, 17 s into a 2-minute one. Keep the place, fetch the rest, and go on from memory.
  const cutShort = () => { const t = cur(); return streamed() && !!t?.vault && !!V()?.holdBlob && t.duration > 0 && t.duration - a.currentTime > 3; };
  for (const e of ['pause', 'ended']) addEventListener(e, ev => {
    if (ev.target !== a || !a.ended) return;
    if (!waiting) { if (!cutShort()) return; ev.stopImmediatePropagation(); goToMemory(cur(), a.currentTime, true); if (waiting && document.hidden) waitHidden(); return; }
    ev.stopImmediatePropagation(); waiting.ended = true;
  }, true);
  // Or iOS reports nothing at all and waits on the broken stream for ever, even when the song has long been in memory.
  // Give the stream 1.5 s, then use the copy as soon as there is one; after 20 s treat the song as cut off.
  let stuckTimer = 0; a.addEventListener('loadstart', () => { clearTimeout(stuckTimer); stuckTimer = 0; }); // another song: watch it afresh
  a.addEventListener('waiting', () => {
    if (stuckTimer || !streamed() || !cur()?.vault || !V()?.holdBlob) return;
    const t = cur(), at = a.currentTime, since = Date.now();
    const look = () => {
      stuckTimer = 0;
      if (cur()?.id !== t.id || !streamed() || waiting || swapping || a.paused || a.ended || a.readyState >= 3 || a.currentTime > at + .3) return;
      const ready = V().heldNow?.(t.vault);
      if (ready) { swap(ready, a.currentTime, true); return; }
      if (at > .05 && Date.now() - since >= 20000) { goToMemory(t, a.currentTime, true); if (waiting && document.hidden) waitHidden(); return; }
      stuckTimer = setTimeout(look, 500);
    };
    stuckTimer = setTimeout(look, 1500);
  });
  // Locked or left while a seek waits: a muted player lets iOS suspend the page, so wait on the silent clip instead.
  function waitHidden() { const w = waiting; if (!w || w.silent || a.paused && !w.ended) return; w.silent = true; a.muted = w.muted; hush(true); }

  function nextGuess() {
    try {
      const c = cur(); if (!c) return null;
      const ok = t => (t && t.vault && t.id !== c.id ? t : null);
      const f = userQ() ? [] : hist('histFwd'); if (f.length) return ok(f[0]);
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
  // app.js play history (nearest first): Next after Previous returns to the same songs, Previous goes back to what played.
  const userQ = () => { try { return typeof userQueued === 'function' ? userQueued() : false; } catch { return false; } };
  function hist(name) {
    try { const st = name === 'histFwd' ? histFwd : histBack; return st.slice().reverse().map(trackBy).filter(t => t && playable(t)); } catch { return []; }
  }
  function prevGuess() {
    try {
      const c = cur(); if (!c || a.currentTime > 3) return null; // previous() just restarts the song
      const h = hist('histBack').find(t => t.id !== c.id); if (h) return h.vault ? h : null;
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
    const c = cur() || loadingNow(); if (!c) return [];
    const out = [], seen = new Set([c.id]); let add = (t, q = 0) => { if (t && !seen.has(t.id) && playable(t)) { seen.add(t.id); out.push({ t, q }); } };
    const l = source(), i = l.findIndex(t => t.id === c.id), n = l.length;
    if (action === 'previoustrack' || !userQ()) hist(action === 'nexttrack' ? 'histFwd' : 'histBack').forEach(t => add(t)); // your queue beats forward history, like app.js next()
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
  // While the target loads, the player plays a short looping silent clip instead of the old song.
  // iOS suspends a backgrounded page whose audio is paused *or muted* (a muted element does not count as playing),
  // so muting the old song left the page asleep and the next song never started (lock-screen Next, a song ending).
  // A silent clip is real, unmuted playback, so iOS keeps the page running until the next song is decrypted.
  // Switching the source happens synchronously inside the remote-command / 'ended' handler, which iOS allows.
  let hushed = false, silentURL = null, gap = null;
  function silence() {
    if (silentURL) return silentURL;
    const rate = 8000, n = rate / 2, b = new ArrayBuffer(44 + n * 2), v = new DataView(b), w = (o, str) => { for (let i = 0; i < str.length; i++) v.setUint8(o + i, str.charCodeAt(i)); };
    w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 2, true);
    return (silentURL = URL.createObjectURL(new Blob([b], { type: 'audio/wav' })));
  }
  const onSilence = () => !!silentURL && (a.currentSrc || a.src) === silentURL;
  function hush(on) {
    if (!!on === hushed) { if (on && a.paused) a.play().catch(() => {}); return; }
    hushed = !!on;
    try {
      if (on) {
        const c = cur(); gap = c && !onSilence() ? { id: c.id, at: a.currentTime } : null;
        a.loop = true; a.src = silence(); a.play().catch(() => {});
      } else a.loop = false;
    } catch {}
  }
  // playTrack() calls this instead of emptying the player before a vault song is ready. With an empty, paused or muted
  // player iOS drops the widget to "Not Playing" and suspends the page, which stopped lock-screen skips and auto-advance.
  function keepAlive() {
    try { hush(true); return true; } catch { return false; }
  }
  function restore() {
    const g = gap; hush(false); gap = null;
    const c = cur(), ms = navigator.mediaSession;
    if (g && c && c.id === g.id && onSilence()) { // the old song was replaced by silence: bring it back where it was
      // If the song is no longer in memory, playTrack() bridges with the silent clip again: wait for the song's own
      // metadata, not the clip's, or the position is lost and it restarts at 0:00.
      const r0 = req();
      const seek = () => {
        if (onSilence()) return;
        a.removeEventListener('loadedmetadata', seek);
        if (cur()?.id === g.id && req() > r0) try { a.currentTime = g.at; } catch {}
      };
      a.addEventListener('loadedmetadata', seek);
      setTimeout(() => a.removeEventListener('loadedmetadata', seek), 30000);
      playTrack(c); return;
    }
    if (!c || !ms || typeof MediaMetadata === 'undefined') return;
    try { ms.metadata = new MediaMetadata({ title: c.title || 'Afterhours', artist: c.artist || '', album: c.album || 'Afterhours', artwork: pending?.art || [] }); } catch {}
  }
  function commit(p) {
    pending = null;
    const pausedNow = hushed && a.paused;
    const { t, q } = p.list[p.at];
    try { if (q && Array.isArray(queue)) { window.AfterhoursQueue.take(0, q); if (typeof persist === 'function') persist(); } } catch {}
    try { if (p.action === 'nexttrack') shuffleNext = null; } catch {}
    if (typeof navigate === 'function') navigate(t, p.action === 'nexttrack' ? 'next' : 'prev'); else playTrack(t);
    if (pausedNow) { try { loadPaused = true; } catch {} a.pause(); } // the silent clip stops looping once the new song is in the player (loadstart)
  }
  function gapless(action, handler) {
    return async details => {
      if (!pending && window.AfterhoursDevices?.remote?.(action)) return;
      if (pending && pending.action !== action) { // e.g. previous while next loads: stay
        const back = pending.from; if (!back) restore(); pending = null;
        if (back) playTrack(back); return;
      }
      if (!pending) {
        if (!document.hidden || a.paused || !(cur() || loadingNow()) || typeof playTrack !== 'function') return handler(details);
        if (action === 'previoustrack' && cur() && a.currentTime > 3) return handler(details); // previous() restarts the song
        const list = candidates(action); if (!list.length) return handler(details);
        // Pressed again while playTrack() is still fetching the last target: drop that load, this press goes past it.
        const from = cur() ? null : loadingNow(); if (from) playRequest++;
        pending = { action, list, at: 0, from, req: req(), art: navigator.mediaSession?.metadata?.artwork ? [...navigator.mediaSession.metadata.artwork] : [] };
      } else if (pending.at + 1 < pending.list.length) pending.at++;
      const p = pending, at = p.at, t = p.list[at].t;
      showLoading(t);
      V()?.focus?.(t.vault, cur()?.vault); // songs skipped past stop downloading
      if (t.vault && V()?.heldNow?.(t.vault)) { commit(p); return; } // already in memory: switch inside this press
      try {
        if (t.vault && V()?.holdBlob) {
          const hp = V().holdBlob(t.vault).then(() => 1, () => 1), wait = ms => new Promise(r => setTimeout(() => r(0), ms));
          if (pending === p) hush(true); // synchronously, still inside the remote command
          await Promise.race([hp, wait(25000)]);
        }
      } catch {}
      if (pending === p && req() !== p.req) { pending = null; return; }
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
    if (pending || onSilence()) return;
    if (!document.hidden || a.paused || !cur()?.vault || !V()?.holdBlob) return;
    const d = a.duration; if (!Number.isFinite(d) || d - a.currentTime > 90) return;
    const n = nextGuess(); if (!n || nextHeld === n.id) return;
    nextHeld = n.id; V().holdBlob(n.vault).catch(() => { nextHeld = null; });
  }

  a.addEventListener('playing', () => { if (streamed()) holdCurrent(); else { const t = cur(); if (t?.vault) setTimeout(() => holdAhead(t), 3000); } if (document.hidden) toBlob(); });
  a.addEventListener('loadstart', () => {
    if (waiting && !(waiting.silent && onSilence())) endWait(waiting);
    if (swapSeek && !waiting && (a.currentSrc || a.src) !== myURL) swapSeek = null;
    if (pending && cur() && pending.req !== req()) pending = null; // the song changed some other way (it ended, or a tap in the app)
    if (!pending && cur() && !onSilence()) hush(false);
    nextHeld = null;
    if (myURL && (a.currentSrc || a.src) !== myURL) { URL.revokeObjectURL(myURL); myURL = null; }
  });
  a.addEventListener('timeupdate', holdNext);
  a.addEventListener('seeking', exactSeek);
  document.addEventListener('visibilitychange', () => { if (document.hidden) { waitHidden(); toBlob(); holdNext(); } });
  addEventListener('pagehide', toBlob);
  // Play another copy of the current song from here on (karaoke.js). Returns its address.
  // A seek still waiting for the song is answered by this copy: it ends the silence and starts at the place you asked for.
  const use = blob => { const at = a.currentTime, w = waiting; if (w) endWait(w); swap(blob, at, !!w && goesOn(w)); return myURL; };
  window.AfterhoursBackground = Object.freeze({ toBlob, keepAlive, use, release: () => hush(false), state: () => ({ streamed: streamed(), held: !!myURL, nextHeld, silent: onSilence(), waiting: !!waiting }) });
})();
