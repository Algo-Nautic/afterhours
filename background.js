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
      const l = (typeof list === 'function' ? list() : tracks).filter(playable), i = l.findIndex(t => t.id === c.id);
      return i >= 0 ? ok(l[(i + 1) % l.length]) : null;
    } catch { return null; }
  }
  function holdNext() {
    if (!document.hidden || a.paused || !cur()?.vault || !V()?.holdBlob) return;
    const d = a.duration; if (!Number.isFinite(d) || d - a.currentTime > 90) return;
    const n = nextGuess(); if (!n || nextHeld === n.id) return;
    nextHeld = n.id; V().holdBlob(n.vault).catch(() => { nextHeld = null; });
  }

  a.addEventListener('playing', () => { if (streamed()) holdCurrent(); if (document.hidden) toBlob(); });
  a.addEventListener('loadstart', () => {
    nextHeld = null;
    if (myURL && (a.currentSrc || a.src) !== myURL) { URL.revokeObjectURL(myURL); myURL = null; }
  });
  a.addEventListener('timeupdate', holdNext);
  document.addEventListener('visibilitychange', () => { if (document.hidden) { toBlob(); holdNext(); } });
  addEventListener('pagehide', toBlob);
  window.AfterhoursBackground = Object.freeze({ toBlob, state: () => ({ streamed: streamed(), held: !!myURL, nextHeld }) });
})();
