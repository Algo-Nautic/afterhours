'use strict';
// player.js: the only door to the player. Screens, gestures, lyrics, the lock screen and saved places ask here; only the
// engine (app.js, background.js, playback.js) touches the audio element. tests/player.test.cjs fails if another file does.
// Every request runs at once, inside the tap that made it: iPhone only allows sound to start from a tap.
(function (G) {
 // What the player is doing, from what can be seen of it. Pure.
 function phase(s) {
  if (s.loading) return s.wantPause ? 'paused' : 'loading';
  if (!s.id) return 'idle';
  if (s.ended) return 'ended';
  if (s.paused) return 'paused';
  if (s.seeking) return 'seeking';
  return s.ready >= 3 ? 'playing' : 'buffering';
 }
 // Where a seek may go, or null when it must be dropped: no number, no song, or asked for a song that is no longer on.
 function target(to, s, only) {
  if (typeof to !== 'number' || !Number.isFinite(to) || !s.id || (only != null && only !== s.id)) return null;
  return Math.max(0, Number.isFinite(s.duration) && s.duration > 0 ? Math.min(s.duration, to) : to);
 }
 if (typeof module !== 'undefined' && module.exports) module.exports = { phase, target };
 if (typeof window === 'undefined') return;
 const a = document.getElementById('audio'); if (!a || G.AfterhoursPlayer) return;
 const see = () => ({ id: current?.id ?? null, loading: !current && loadingTrack ? loadingTrack.id : null, wantPause: loadPaused, paused: a.paused, ended: a.ended, seeking: a.seeking, ready: a.readyState, duration: a.duration });
 // {only}: the song this is for. Anything that waited (a saved place, a downloaded copy, another device) must say so.
 // `start` names one choice of a song: it stays the same when the app loads that song again after an error.
 let wish = null, start = 0; addEventListener('afterhours:loadstart', e => { start = e.detail.start; });
 function seek(to, { only } = {}) {
  const at = target(to, see(), only); if (at === null) return false;
  if (a.readyState < 1) { wish = { id: current.id, at, start }; return true; }   // too early: done as soon as the song can move
  wish = null; a.currentTime = at; return true;
 }
 a.addEventListener('loadedmetadata', () => { const w = wish; wish = null; if (w && w.start === start) seek(w.at, { only: w.id }); });
 const P = {
  state: () => { const s = see(); return { phase: phase(s), id: s.id ?? s.loading, at: a.currentTime, duration: s.duration, session: playRequest }; },
  seek, by: (seconds, o) => seek(a.currentTime + seconds, o),
  // Also right while a song is still loading: it then stays silent, or starts, when it is ready.
  pause() { const early = !current && loadingTrack; if (early) loadPaused = true; a.pause(); if (early) renderNow(); },
  resume() { if (current) { if (a.paused) return a.play().catch(e => { if (e?.name !== 'AbortError') toast('Audio cannot be played'); }); } else if (!loadingTrack || loadPaused) toggle(); },
  toggle: () => toggle(), next: () => next(), previous: () => previous(), play: t => playTrack(typeof t === 'string' ? trackBy(t) : t)
 };
 let was = '';
 const tell = () => { const s = P.state(), k = s.phase + s.id; if (k === was) return; was = k; dispatchEvent(new CustomEvent('afterhours:player', { detail: s })); };
 for (const e of ['loadstart', 'loadedmetadata', 'playing', 'pause', 'waiting', 'seeking', 'seeked', 'ended', 'emptied', 'error']) a.addEventListener(e, tell);
 G.AfterhoursPlayer = Object.freeze(P);
})(typeof window === 'undefined' ? globalThis : window);
