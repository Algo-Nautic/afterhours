'use strict';
// Last played, everywhere: the app opens on the song you last played on ANY of your devices,
// cued (paused) at the spot you left it, instead of the first demo track.
// • app.js restores only this device's `afterhours:last`, and does it before the vault library is
//   unlocked, so a vault song is not found and the demo "Golden Hour" is cued instead. This module
//   waits for the library, then cues the real last song.
// • Cross-device: one row in the stats Worker's /v1/state table, AES-256-GCM encrypted on the device
//   with a key derived from the vault's stats secret (same scheme as keychain.js). Newest play wins.
// • Never autoplays and never replaces a song you started in this session.
(function (G) {
 /* ---------- pure helpers (tests/resume.test.cjs) ---------- */
 const valid = s => !!(s && typeof s.id === 'string' && s.id && Number.isFinite(Number(s.at)) && Number(s.at) > 0);
 // Newest stamp wins; equal timestamps keep local.
 function newest(local, remote) {
  const l = valid(local) ? local : null, r = valid(remote) ? remote : null;
  if (!l) return r; if (!r) return l; return Number(r.at) > Number(l.at) ? r : l;
 }
 const norm = s => String(s ?? '').normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
 // Same id first; otherwise the same title + artist (ids can differ between library copies).
 function locate(stamp, list, playable) {
  if (!stamp) return null;
  const ok = t => t && !t.demo && playable(t);
  const byId = list.find(t => t.id === stamp.id); if (ok(byId)) return byId;
  if (!stamp.title) return null;
  return list.find(t => ok(t) && norm(t.title) === norm(stamp.title) && norm(t.artist) === norm(stamp.artist)) || null;
 }
 // Seek only into the middle of a song: near either end, start from the top.
 const seekTo = (pos, dur) => (pos > 5 && (!(dur > 0) || dur - pos > 10)) ? pos : 0;
 function uuidFrom(bytes) { const h = Array.from(bytes.slice(0, 16), b => b.toString(16).padStart(2, '0')).join(''); return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`; }
 if (typeof module !== 'undefined' && module.exports) module.exports = { newest, locate, seekTo, uuidFrom };
 if (typeof window === 'undefined') return;

 /* ---------- device side ---------- */
 const W = window, D = document, LS = 'afterhours:resume-v1', enc = new TextEncoder(), dec = new TextDecoder();
 const audio = () => D.getElementById('audio');
 const cur = () => { try { return typeof current !== 'undefined' ? current : null; } catch { return null; } };
 const all = () => { try { return [...(typeof tracks !== 'undefined' ? tracks : []), ...(typeof requestedRows !== 'undefined' ? requestedRows : [])]; } catch { return []; } };
 const isPlayable = t => { try { return typeof playable === 'function' ? playable(t) : !!(t?.src || t?.blob || t?.vault) && !t?.missing; } catch { return false; } };
 const readLocal = () => { try { return JSON.parse(localStorage.getItem(LS) || 'null'); } catch { return null; } };
 const writeLocal = s => { try { localStorage.setItem(LS, JSON.stringify(s)); } catch {} };
 const sha = s => crypto.subtle.digest('SHA-256', enc.encode(s)), hex = b => Array.from(new Uint8Array(b), x => x.toString(16).padStart(2, '0')).join('');
 const b64 = a => { let s = ''; for (let i = 0; i < a.length; i += 0x6000) s += String.fromCharCode(...a.subarray(i, i + 0x6000)); return btoa(s); }, unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));

 let cfgId = null, key = null, bearer = null, base = null, rowId = null;
 let remote = null, lastPull = 0, pushedAt = 0, pushedStamp = Number(readLocal()?.at) || 0, pushedId = null, pushTimer = null, touched = false, restoring = false, restoredAt = 0, restoredId = null;

 async function ensureConfig() {
  const c = W.AfterhoursVault?.getStatsSync?.();
  if (!c || typeof c.secret !== 'string' || !/^[a-f0-9]{64}$/i.test(c.secret) || typeof c.endpoint !== 'string') return false;
  let u; try { u = new URL(c.endpoint); } catch { return false; }
  if (u.protocol !== 'https:' || !u.hostname.endsWith('.workers.dev') || u.username || u.password) return false;
  const ident = u.origin + ':' + c.secret; if (cfgId === ident) return true;
  const [a, e, r] = await Promise.all([sha('auth:' + c.secret), sha('resume-key-v1:' + c.secret), sha('resume-row-v1:' + c.secret)]);
  bearer = hex(a); key = await crypto.subtle.importKey('raw', e, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
  rowId = uuidFrom(new Uint8Array(r)); base = u.origin; cfgId = ident; lastPull = 0; return true;
 }
 const aad = () => ({ additionalData: enc.encode('afterhours-resume-v1:' + rowId) });
 async function pull() {
  if (!await ensureConfig().catch(() => false)) return remote;
  try {
   const r = await fetch(new URL('/v1/state', base), { headers: { Authorization: 'Bearer ' + bearer }, cache: 'no-store' }); if (!r.ok) return remote;
   const row = ((await r.json()).devices || []).find(d => d.id === rowId); lastPull = Date.now(); if (!row) return remote;
   const p = row.payload, data = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(p.iv), ...aad() }, key, unb64(p.ciphertext));
   const o = JSON.parse(dec.decode(data)); if (o?.v === 1 && valid(o.last)) remote = o.last;
  } catch {}
  return remote;
 }
 async function push(keepalive) {
  const s = readLocal(); if (!valid(s) || !await ensureConfig().catch(() => false)) return;
  if (Number(s.at) <= pushedStamp) return;                 // nothing new from this device
  if (remote && Number(remote.at) > Number(s.at)) return; // another device played since
  try {
   const iv = crypto.getRandomValues(new Uint8Array(12)), data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, ...aad() }, key, enc.encode(JSON.stringify({ v: 1, last: s })));
   const body = JSON.stringify({ id: rowId, revision: Date.now(), payload: { v: 1, iv: b64(iv), ciphertext: b64(new Uint8Array(data)) } });
   const r = await fetch(new URL('/v1/state', base), { method: 'PUT', keepalive: !!keepalive, headers: { Authorization: 'Bearer ' + bearer, 'Content-Type': 'application/json' }, body });
   if (r.ok) { pushedAt = Date.now(); pushedStamp = Number(s.at); pushedId = s.id; remote = s; }
  } catch {}
 }
 function schedulePush(now) { clearTimeout(pushTimer); pushTimer = setTimeout(() => push(), now ? 0 : 1500); }

 // Record a play on this device (only real playback, never a cue or a demo).
 function stamp(force) {
  const t = cur(), a = audio(); if (!t || t.demo || !a) return;
  try { if (window.AfterhoursBackground?.state?.().silent) return; } catch {} // the iPhone silent clip between songs
  const s = { id: String(t.id).slice(0, 200), title: String(t.title || '').slice(0, 200), artist: String(t.artist || '').slice(0, 200), pos: Number.isFinite(a.currentTime) ? Math.round(a.currentTime) : 0, dur: Number.isFinite(a.duration) ? Math.round(a.duration) : 0, at: Date.now() };
  writeLocal(s);
  if (force || s.id !== pushedId || Date.now() - pushedAt > 30000) schedulePush(force || s.id !== pushedId);
 }

 // Cue the newest last-played song, paused, if nothing was started in this session.
 async function restore(fromRemoteCheck) {
  const a = audio(); if (!a || restoring || touched || !a.paused) return false;
  try { if (typeof loadingTrack !== 'undefined' && loadingTrack) return false; } catch {} // you just tapped a song: leave it
  const want = newest(readLocal(), remote); if (!want) return false;
  const c = cur();
  if (c && !c.demo && c.id === want.id) return true;                      // already on it
  if (c && !c.demo && !fromRemoteCheck && restoredId === null && c.id !== want.id && a.currentTime > 1) return false;
  const t = locate(want, all(), isPlayable); if (!t) return false;
  if (typeof playTrack !== 'function') return false;
  restoring = true;
  try {
   const pos = seekTo(Number(want.pos) || 0, Number(want.dur) || t.duration || 0);
   if (pos) a.addEventListener('loadedmetadata', function once() { a.removeEventListener('loadedmetadata', once); if (!touched || a.paused) AfterhoursPlayer.seek(seekTo(pos, a.duration), { only: t.id }); });
   await playTrack(t, false);
   if (pos && a.readyState >= 1 && a.paused && a.currentTime < 1) AfterhoursPlayer.seek(seekTo(pos, a.duration), { only: t.id });
   restoredId = t.id; restoredAt = Date.now();
   return true;
  } catch { return false; } finally { restoring = false; }
 }

 function wire() {
  const a = audio(); if (!a) return setTimeout(wire, 200);
  a.addEventListener('play', () => { touched = true; });
  a.addEventListener('playing', () => stamp(true));
  a.addEventListener('pause', () => { if (!a.ended) stamp(true); });
  a.addEventListener('ended', () => stamp(true));
  let tick = 0; a.addEventListener('timeupdate', () => { if (a.paused) return; const n = Date.now(); if (n - tick > 10000) { tick = n; stamp(false); } });
  W.addEventListener('pagehide', () => { if (!a.paused) stamp(false); push(true); });
  D.addEventListener('visibilitychange', async () => {
   if (D.hidden) { if (!a.paused) { const s = readLocal(); if (s && s.id === cur()?.id) { s.pos = Math.round(a.currentTime || 0); s.at = Date.now(); writeLocal(s); } } push(true); return; }
   // Back in front: if another device played since and this one is paused, follow it.
   await pull();
   const l = readLocal();
   if (a.paused && remote && (!valid(l) || Number(remote.at) > Number(l.at)) && remote.id !== cur()?.id) { touched = false; restore(true); }
  });
  // Startup: the library unlocks after app.js cues its fallback, so keep trying for a while.
  const started = Date.now();
  const boot = async () => {
   if (touched) return;
   if (Date.now() - lastPull > 8000) await pull();
   const done = await restore(false);
   const c = cur(), want = newest(readLocal(), remote);
   if (done && c && want && c.id === restoredId && Date.now() - started > 20000) return;
   if (Date.now() - started < 90000) setTimeout(boot, done ? 4000 : 1000);
  };
  setTimeout(boot, 600);
 }
 W.AfterhoursResume = { restore: () => { touched = false; return restore(true); }, last: () => newest(readLocal(), remote), sync: () => pull() };
 if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', wire); else wire();
})(typeof window === 'undefined' ? globalThis : window);
