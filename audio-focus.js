'use strict';
// audio-focus.js: one owner of the sound. Your music owns it until something else with sound of its own takes it (a video in Flow or in
// Pep talks); then the music waits at its place, with its queue, and the lock screen, headset and watch buttons go to the new owner.
//  - give() lets the music go on only if it was playing when it was interrupted. A song you paused yourself stays paused.
//  - starting a song (or a podcast) anywhere takes the sound back at once: the other owner is told to be quiet.
//  - take() and give() run at once, inside the tap that asked for them: a phone only lets a tap start sound.
(function (G) {
 // Pure. What happens next. s: {owner, back: what was playing and may go on ('music' | 'outside' | null)}
 function step(s, e) {
  if (e.type === 'take') return { owner: e.owner, back: s.owner ? s.back : e.music ? 'music' : e.outside ? 'outside' : null, quiet: s.owner && s.owner !== e.owner ? s.owner : null, pause: !!(e.music || e.outside) };
  if (e.type === 'give') return s.owner !== e.owner ? { ...s, quiet: null } : { owner: null, back: null, quiet: null, resume: e.resume === false ? null : s.back };
  if (e.type === 'other') return s.owner ? { owner: null, back: null, quiet: s.owner } : { ...s, quiet: null }; // a song or podcast was started
  if (e.type === 'forget') return { ...s, back: null, quiet: null };
  return s;
 }
 if (typeof module !== 'undefined' && module.exports) module.exports = { step };
 if (typeof window === 'undefined' || G.AfterhoursFocus) return;
 const song = document.getElementById('audio'), P = G.AfterhoursPlayer, O = () => G.AfterhoursOutside; if (!song || !P) return;
 const ACTIONS = ['play', 'pause', 'stop', 'seekto', 'seekbackward', 'seekforward', 'nexttrack', 'previoustrack'];
 let s = { owner: null, back: null }, hands = null, before = null, card = null;
 const ms = navigator.mediaSession, app = new Map(); let set = null;
 // What the app wants on the lock screen is remembered while somebody else has the sound, and comes back after.
 if (ms?.setActionHandler) { set = ms.setActionHandler.bind(ms); ms.setActionHandler = (a, h) => { app.set(a, h); if (!s.owner) set(a, h); }; }
 const tell = (a, h) => { try { set?.(a, h); } catch {} };
 function dress(h) {
  for (const a of ACTIONS) tell(a, h.on?.[a] || null);
  if (ms && h.title && typeof MediaMetadata !== 'undefined') try { ms.metadata = new MediaMetadata({ title: h.title, artist: h.by || '', album: 'Afterhours Flow', artwork: h.art ? [{ src: h.art }] : [] }); card = ms.metadata; } catch {}
 }
 function undress() {
  for (const a of ACTIONS) tell(a, app.get(a) || null);
  try { if (ms && ms.metadata === card) ms.metadata = before; if (ms) ms.playbackState = 'none'; } catch {} before = card = null;
 }
 const say = () => dispatchEvent(new CustomEvent('afterhours:focus', { detail: { owner: s.owner } }));
 // h: {title, by, art, on: {play, pause, nexttrack, ...}, quiet(): be silent now, somebody else has the sound}
 function take(owner, h = {}) {
  const was = s.owner, out = O()?.state?.(), st = P.state().phase, quiet = hands?.quiet;
  if (!was) before = ms?.metadata || null;
  const n = step(s, { type: 'take', owner, music: !song.paused || st === 'loading', outside: !!out?.playing }); s = { owner: n.owner, back: n.back }; hands = h;
  if (n.quiet) quiet?.(); if (n.pause) { P.pause(); if (out?.playing) O().pause(); } dress(h); if (was !== owner) say();
 }
 function give(owner, { resume = true } = {}) {
  if (s.owner !== owner) return false; const n = step(s, { type: 'give', owner, resume }); s = { owner: null, back: null }; hands = null; undress();
  if (n.resume === 'music') P.resume(); else if (n.resume === 'outside') O()?.resume(); else if (O()?.on()) O().claim?.(); say(); return n.resume || false;
 }
 function other() { if (!s.owner) return; const q = hands?.quiet; s = { owner: null, back: null }; hands = null; undress(); q?.(); say(); }
 song.addEventListener('play', () => { if (!song.paused) other(); }); // paused again already: a late event of a song that lost the sound
 addEventListener('afterhours:outside', e => { if (e.detail.playing) other(); });
 const state = (playing, at, duration, rate = 1) => { if (!s.owner || !ms) return; try { ms.playbackState = playing ? 'playing' : 'paused'; if (duration > 0) ms.setPositionState?.({ duration, position: Math.min(duration, Math.max(0, at)), playbackRate: rate }); } catch {} };
 G.AfterhoursFocus = Object.freeze({ take, give, state, owner: () => s.owner, waiting: () => s.back, forget: () => { s = { ...s, back: null }; }, musicOn: () => !song.paused || !!O()?.state?.().playing, volume: () => song.volume });
})(typeof window === 'undefined' ? globalThis : window);
