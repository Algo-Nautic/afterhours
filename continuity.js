'use strict';
// Device continuity: opt-in, end-to-end encrypted "continue listening" across the owner's devices.
// Publishes only this device's queue / position / settings (no listening events, so no history inflation).
(() => {
 const P = 'afterhours:', ON_KEY = P + 'continuity-on', LABEL_KEY = P + 'continuity-label', PREFS_KEY = P + 'continuity-prefs', REV_KEY = P + 'continuity-rev';
 const OWN_ID_KEY = P + 'continuity-device', STATS_ID_KEY = P + 'stats-device-v1', BASE_KEY = P + 'continuity-qbase', ACTIVE_KEY = P + 'continuity-active', PREFAT_KEY = P + 'continuity-prefsat', APPLIED_KEY = P + 'continuity-applied';
 const enc = new TextEncoder(), dec = new TextDecoder(), UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
 const lg = k => { try { return localStorage.getItem(k); } catch { return null; } }, ls = (k, v) => { try { localStorage.setItem(k, v); } catch {} };
 const lj = (k, d) => { try { return JSON.parse(lg(k)) ?? d; } catch { return d; } };
 const $ = id => document.getElementById(id);
 const audio = () => $('audio');
 const b64 = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 0x6000) s += String.fromCharCode(...u8.subarray(i, i + 0x6000)); return btoa(s); };
 const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
 const hex = b => Array.from(new Uint8Array(b), x => x.toString(16).padStart(2, '0')).join('');
 const sha = s => crypto.subtle.digest('SHA-256', enc.encode(s));
 const hash = a => { let h = 5381; const s = a.join('|'); for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return a.length + ':' + (h >>> 0); };
 const fmt = s => { s = Math.max(0, Math.floor(s || 0)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };

 let on = lg(ON_KEY) === '1', syncPrefs = lg(PREFS_KEY) === '1';
 const id = (() => { const s = lg(STATS_ID_KEY); if (s && UUID.test(s)) return s; let o = lg(OWN_ID_KEY); if (!o || !UUID.test(o)) { o = crypto.randomUUID(); ls(OWN_ID_KEY, o); } return o; })();
 const defaultLabel = () => { const ua = navigator.userAgent || ''; if (/iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'iPad'; if (/iPhone|iPod/.test(ua)) return 'iPhone'; if (/Android/.test(ua)) return 'Android'; if (/Macintosh|Mac OS/.test(ua)) return 'Mac'; return 'This device'; };
 const label = () => (lg(LABEL_KEY) || '').trim().slice(0, 40) || defaultLabel();

 let cfgId = null, key = null, bearer = null, base = null, others = [], lastFetch = 0, pubTimer = null, pubBusy = false, pubAgain = false, lastPub = 0, dismissed = new Set(), cardState = null, lastTrack = null;
 let seenPrefs = null;

 // ---------- config (same derivation as stats.js) ----------
 async function ensureConfig() {
  const c = window.AfterhoursVault?.getStatsSync?.();
  if (!c || typeof c.secret !== 'string' || !/^[a-f0-9]{64}$/i.test(c.secret) || typeof c.endpoint !== 'string') return false;
  let u; try { u = new URL(c.endpoint); } catch { return false; }
  const local = ['localhost', '127.0.0.1'].includes(location.hostname) && ['localhost', '127.0.0.1'].includes(u.hostname) && u.protocol === 'http:';
  if (!local && (u.protocol !== 'https:' || !u.hostname.endsWith('.workers.dev'))) return false;
  if (u.username || u.password) return false;
  const ident = u.origin + ':' + c.secret;
  if (cfgId === ident) return true;
  const [a, e] = await Promise.all([sha('auth:' + c.secret), sha('enc:' + c.secret)]);
  bearer = hex(a); key = await crypto.subtle.importKey('raw', e, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
  base = u.origin; cfgId = ident; return true;
 }
 const aad = d => ({ additionalData: enc.encode('afterhours-state-v1:' + d) });
 async function encrypt(obj) { const iv = crypto.getRandomValues(new Uint8Array(12)); const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, ...aad(id) }, key, enc.encode(JSON.stringify(obj))); return { v: 1, iv: b64(iv), ciphertext: b64(new Uint8Array(data)) }; }
 async function decrypt(row) { const p = row.payload; if (p?.v !== 1 || typeof p.iv !== 'string' || typeof p.ciphertext !== 'string') throw Error('bad'); const data = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(p.iv), ...aad(row.id) }, key, unb64(p.ciphertext)); return JSON.parse(dec.decode(data)); }

 // ---------- local player state (read through public surfaces only) ----------
 const queueNow = () => (lj(P + 'queue', []) || []).filter(x => typeof x === 'string').slice(0, 200);
 const settingsNow = () => lj(P + 'settings', {}) || {};
 const curId = () => { const a = audio(); if (!a || !(a.currentSrc || a.getAttribute('src'))) return null; const r = lj(P + 'recent', []); return typeof r[0] === 'string' ? r[0] : null; };
 const prefsNow = () => ({ stage: window.AfterhoursStage?.stored?.() || lg(P + 'stage-mode') || null, sonicLive: lj(P + 'sonic-live', false) === true, sonicLib: lj(P + 'sonic-library', false) === true });
 function markActive() { ls(ACTIVE_KEY, String(Date.now())); }
 function prefsChangedAt(p) { const h = JSON.stringify(p); if (seenPrefs !== h) { if (seenPrefs !== null || !lg(PREFAT_KEY)) ls(PREFAT_KEY, String(Date.now())); seenPrefs = h; } return Number(lg(PREFAT_KEY)) || 0; }
 function snapshot() {
  const a = audio(), t = curId(), s = settingsNow(), playing = !!a && !a.paused && !a.ended;
  if (playing) markActive();
  const row = t ? document.querySelector('[data-id="' + CSS.escape(t) + '"]') : null;
  const title = (document.getElementById('nowTitle')?.textContent || '').trim().slice(0, 200), artist = (document.getElementById('nowArtist')?.textContent || '').trim().slice(0, 200);
  void row;
  const out = { v: 1, track: t ? { id: t.slice(0, 200), title, artist } : null, pos: a && Number.isFinite(a.currentTime) ? Math.round(a.currentTime * 10) / 10 : 0, dur: a && Number.isFinite(a.duration) ? Math.round(a.duration) : 0, playing, queue: queueNow(), shuffle: !!s.shuffle, repeat: !!s.repeat, label: label(), updatedAt: Date.now(), playedAt: playing ? Date.now() : Number(lg(ACTIVE_KEY)) || 0 };
  if (syncPrefs) { const p = prefsNow(); out.prefs = p; out.prefsAt = prefsChangedAt(p); }
  return out;
 }

 // ---------- publish ----------
 function nextRev() { const r = Math.max(Date.now(), (Number(lg(REV_KEY)) || 0) + 1); ls(REV_KEY, String(r)); return r; }
 async function publishNow(keepalive) {
  if (!on || !await ensureConfig().catch(() => false)) return;
  if (pubBusy) { pubAgain = true; return; }
  pubBusy = true;
  try {
   const st = snapshot();
   while (true) {
    const payload = await encrypt(st);
    if (payload.ciphertext.length <= 60000 || st.queue.length <= 10) { const r = await fetch(new URL('/v1/state', base), { method: 'PUT', keepalive: !!keepalive && payload.ciphertext.length < 30000, headers: { Authorization: 'Bearer ' + bearer, 'Content-Type': 'application/json' }, body: JSON.stringify({ id, revision: nextRev(), payload }) }); void r; break; }
    st.queue = st.queue.slice(0, Math.floor(st.queue.length / 2));
   }
   lastPub = Date.now();
  } catch {} finally { pubBusy = false; if (pubAgain) { pubAgain = false; schedulePublish(); } }
 }
 function schedulePublish(immediate) { if (!on) return; if (pubTimer) return; const wait = immediate ? 0 : Math.max(0, 2000 - (Date.now() - lastPub)); pubTimer = setTimeout(() => { pubTimer = null; publishNow(); }, wait); }

 // ---------- fetch other devices ----------
 async function fetchOthers() {
  if (!on || !await ensureConfig().catch(() => false)) return others;
  try {
   const r = await fetch(new URL('/v1/state', base), { headers: { Authorization: 'Bearer ' + bearer }, cache: 'no-store' }); if (!r.ok) return others;
   const data = await r.json(), out = [];
   for (const row of data.devices || []) {
    if (row.id === id || !UUID.test(row.id || '')) continue;
    try { const s = await decrypt(row); if (s?.v !== 1) continue; out.push(clean(row, s)); } catch {}
   }
   others = out.sort((a, b) => b.updatedAt - a.updatedAt); lastFetch = Date.now();
  } catch {}
  return others;
 }
 function clean(row, s) {
  const str = (x, n) => typeof x === 'string' ? x.slice(0, n) : '', num = x => Number.isFinite(x) ? x : 0;
  const t = s.track && typeof s.track.id === 'string' ? { id: s.track.id.slice(0, 200), title: str(s.track.title, 200), artist: str(s.track.artist, 200) } : null;
  const o = { id: row.id, revision: row.revision, label: str(s.label, 40) || 'Other device', track: t, position: num(s.pos), duration: num(s.dur), playing: s.playing === true, queue: Array.isArray(s.queue) ? s.queue.filter(x => typeof x === 'string').slice(0, 200).map(x => x.slice(0, 200)) : [], shuffle: s.shuffle === true, repeat: s.repeat === true, updatedAt: num(s.updatedAt) || row.updatedAt || 0, playedAt: num(s.playedAt) };
  if (s.prefs && typeof s.prefs === 'object') o.prefs = { stage: ['calm', 'vivid'].includes(s.prefs.stage) ? s.prefs.stage : null, sonicLive: s.prefs.sonicLive === true, sonicLib: s.prefs.sonicLib === true }, o.prefsAt = num(s.prefsAt);
  return o;
 }

 // ---------- driving the app through its own UI (no app.js edits) ----------
 const sleep = ms => new Promise(r => setTimeout(r, ms));
 function clickIn(host, html) { const h = $(host); if (!h) return false; const d = document.createElement('div'); d.innerHTML = html; const el = d.firstElementChild; h.appendChild(el); const target = el.querySelector('button') || el; target.click(); el.remove(); return true; }
 const esc = s => CSS.escape(s);
 async function playAt(trackId, pos) {
  const a = audio(); if (!a) return false;
  try { if (typeof trackBy === 'function' && !trackBy(trackId)) { toast('That song isn’t in this device’s library yet'); return false; } } catch {}
  const div = document.createElement('div'); div.setAttribute('data-id', trackId); div.style.display = 'none';
  const host = $('cards'); if (!host) return false;
  host.appendChild(div); div.click(); div.remove();
  const silent = () => { try { return !!window.AfterhoursBackground?.state?.().silent || (typeof loadingTrack !== 'undefined' && !!loadingTrack); } catch { return false; } };
  const mine = () => !silent() && curId() === trackId && (typeof current === 'undefined' || current?.id === trackId); // not while the iPhone silent clip plays or the song is still loading
  const seek = () => { if (!mine()) return false; if (pos > 0 && Number.isFinite(a.duration) && a.duration > 0) { try { AfterhoursPlayer.seek(Math.min(pos, Math.max(0, a.duration - 1)), { only: trackId }); } catch {} return true; } return false; };
  await new Promise(res => {
   let done = false; const fin = () => { if (done) return; done = true; a.removeEventListener('loadedmetadata', onMeta); a.removeEventListener('playing', onPlaying); res(); };
   const onMeta = () => { seek(); };
   const onPlaying = () => { if (!mine()) return; if (pos > 0 && a.currentTime < pos - 3) seek(); fin(); };
   a.addEventListener('loadedmetadata', onMeta); a.addEventListener('playing', onPlaying);
   if (a.readyState >= 1) seek(); setTimeout(fin, 30000);
  });
  return curId() === trackId;
 }
 async function setQueue(ids) {
  for (let i = 0; i < 400 && queueNow().length; i++) { const n = queueNow().length; if (!clickIn('queuePanel', '<div><button data-remove="0" type="button"></button></div>')) break; if (queueNow().length >= n) break; }
  for (const q of ids.slice(0, 200)) { const b4 = queueNow().length; clickIn('rows', '<div data-id="' + q.replace(/[&"<>]/g, '') + '"><button data-action="more" type="button"></button></div>'); const qa = $('queueAdd'); if (qa) qa.click(); if (queueNow().length === b4) { try { $('trackDialog')?.close(); } catch {} } }
  const d = $('trackDialog'); if (d?.open) d.close();
 }
 function applySettings(r) { for (const [k, v] of [['shuffle', r.shuffle], ['repeat', r.repeat]]) if (!!settingsNow()[k] !== v) $(k)?.click(); }
 function applyPrefs(p) {
  if (!p) return;
  try { if (p.stage && window.AfterhoursStage?.stored?.() !== p.stage) window.AfterhoursStage.setMode(p.stage); } catch {}
  try { if (lj(P + 'sonic-live', false) !== p.sonicLive) window.AfterhoursSonic?.setLive?.(p.sonicLive); } catch {}
  try { const c = $('sonicLib'); if (c && c.checked !== p.sonicLib) { c.checked = p.sonicLib; c.dispatchEvent(new Event('change', { bubbles: true })); } } catch {}
 }

 // ---------- resume + queue conflict ----------
 function queueVerdict(r) {
  const local = queueNow(), lh = hash(local), rh = hash(r.queue), b = lg(BASE_KEY);
  if (!r.queue.length || lh === rh) return 'same';
  if (!local.length) return 'remote';
  const lc = lh !== b, rc = rh !== b;
  return lc && rc ? 'conflict' : rc ? 'remote' : 'same';
 }
 async function resume(deviceId) {
  const r = others.find(d => d.id === deviceId); if (!r?.track) return { ok: false, error: 'unavailable' };
  const ok = await playAt(r.track.id, r.position);   // only ever reached from a user tap
  const v = queueVerdict(r);
  if (v === 'remote') { await setQueue(r.queue); applySettings(r); ls(BASE_KEY, hash(r.queue)); }
  else if (v === 'same') ls(BASE_KEY, hash(r.queue.length ? r.queue : queueNow()));
  dismissed.add(r.id + ':' + r.playedAt);
  schedulePublish(true);
  return { ok, queue: v === 'conflict' ? 'conflict' : v === 'remote' ? 'applied' : 'kept', device: r };
 }
 async function chooseQueue(r, useRemote) { if (useRemote) { await setQueue(r.queue); applySettings(r); ls(BASE_KEY, hash(r.queue)); } else ls(BASE_KEY, hash(queueNow())); schedulePublish(true); }

 // ---------- card ----------
 function css() {
  if ($('continuityStyle')) return; const s = document.createElement('style'); s.id = 'continuityStyle';
  s.textContent = '#continuityCard{position:fixed;left:50%;transform:translateX(-50%);bottom:calc(92px + env(safe-area-inset-bottom,0px));z-index:40;width:min(440px,calc(100vw - 24px));box-sizing:border-box;background:var(--card,#1d1d24);color:var(--text,#f3f1f4);border:1px solid var(--line,#282830);border-left:3px solid var(--accent,#c3ef87);border-radius:12px;padding:10px 12px;box-shadow:0 10px 30px rgba(0,0,0,.45);font:13px/1.35 inherit;animation:contIn .35s ease both}#continuityCard b{display:block;font-size:13px}#continuityCard span.cs{color:var(--muted,#9999a7);font-size:12px}#continuityCard .cr{display:flex;gap:8px;margin-top:8px;flex-wrap:wrap}#continuityCard button{border:1px solid var(--line,#282830);background:var(--panel,#17171c);color:inherit;border-radius:999px;padding:6px 12px;font:inherit;cursor:pointer}#continuityCard button.go{background:var(--accent,#c3ef87);color:#101013;border-color:transparent;font-weight:700}@keyframes contIn{from{opacity:0;transform:translate(-50%,10px)}}@media(max-width:720px){#continuityCard{bottom:auto;top:calc(10px + env(safe-area-inset-top,0px))}}@media(prefers-reduced-motion:reduce){#continuityCard{animation:none}}#continuitySettings{margin:10px 0;padding:10px 0;border-top:1px solid var(--line,#282830)}#continuitySettings label{display:block;margin:6px 0}#continuitySettings input[type=text]{width:100%;box-sizing:border-box;margin-top:4px}#continuitySettings .sub{color:var(--muted,#9999a7);font-size:12px;margin:4px 0}';
  document.head.appendChild(s);
 }
 function card() { let c = $('continuityCard'); if (!c) { css(); c = document.createElement('aside'); c.id = 'continuityCard'; c.setAttribute('role', 'status'); c.setAttribute('aria-live', 'polite'); document.body.appendChild(c); } return c; }
 function hideCard() { $('continuityCard')?.remove(); cardState = null; }
 function btn(text, cls, fn) { const b = document.createElement('button'); b.type = 'button'; b.textContent = text; if (cls) b.className = cls; b.onclick = fn; return b; }
 function showCard(r) {
  const c = card(); c.textContent = ''; cardState = r.id;
  const t = document.createElement('b'); t.textContent = 'Continue from ' + r.label + ': ' + (r.track.title || 'Unknown song') + ' at ' + fmt(r.position);
  const s = document.createElement('span'); s.className = 'cs'; s.textContent = (r.track.artist ? r.track.artist + ' · ' : '') + (r.playing ? 'playing there' : 'paused there');
  const row = document.createElement('div'); row.className = 'cr';
  row.append(btn('Resume', 'go', async e => { e.target.disabled = true; const res = await resume(r.id); if (res.queue === 'conflict') showConflict(r); else hideCard(); }), btn('Dismiss', '', () => { dismissed.add(r.id + ':' + r.playedAt); hideCard(); }));
  c.append(t, s, row);
 }
 function showConflict(r) {
  const c = card(); c.textContent = '';
  const t = document.createElement('b'); t.textContent = 'Your queues differ'; const s = document.createElement('span'); s.className = 'cs'; s.textContent = r.label + ' has ' + r.queue.length + ' queued, this device has ' + queueNow().length + '. Nothing is merged without your choice.';
  const row = document.createElement('div'); row.className = 'cr';
  row.append(btn('Use ' + r.label + '’s queue', 'go', async () => { await chooseQueue(r, true); hideCard(); }), btn('Keep this one', '', async () => { await chooseQueue(r, false); hideCard(); }));
  c.append(t, s, row);
 }
 function eligible() {
  if (!on || cardState) return null;
  const a = audio(); if (a && !a.paused) return null;
  const mine = Number(lg(ACTIVE_KEY)) || 0, now = Date.now(), cur = curId();
  return others.find(d => d.track && !dismissed.has(d.id + ':' + d.playedAt) && d.playedAt > mine && (d.playing ? now - d.updatedAt > 120000 : true) && !(cur === d.track.id && Math.abs((a?.currentTime || 0) - d.position) < 5)) || null;
 }
 async function check() {
  if (!on || document.hidden) return;
  await publishIfStale(); await fetchOthers();
  if (syncPrefs) { const p = prefsNow(), at = prefsChangedAt(p), r = others.filter(d => d.prefs && d.prefsAt > at).sort((x, y) => y.prefsAt - x.prefsAt)[0]; if (r && lg(APPLIED_KEY) !== r.id + ':' + r.prefsAt) { ls(APPLIED_KEY, r.id + ':' + r.prefsAt); applyPrefs(r.prefs); seenPrefs = JSON.stringify(prefsNow()); ls(PREFAT_KEY, String(r.prefsAt)); } }
  const e = eligible(); if (e) showCard(e);
 }
 async function publishIfStale() { if (Date.now() - lastPub > 5000) await publishNow(); }

 // ---------- settings UI ----------
 function injectSettings() {
  const dlg = $('settings'); if (!dlg || $('continuitySettings')) return; css();
  const box = document.createElement('div'); box.id = 'continuitySettings';
  box.innerHTML = '<h3>Device continuity</h3><label><input type="checkbox" id="contOn"> Continue listening across devices</label><div class="sub">Off by default. Shares this device’s queue, position and playback settings, encrypted on-device before upload. No listening history is written. Needs the synced private library.</div><label id="contLabelRow">This device’s name<input type="text" id="contLabel" maxlength="40" autocomplete="off"></label><label><input type="checkbox" id="contPrefs"> Use same settings everywhere</label><div class="sub">Stage mode and Sonic toggles follow your most recent change on any device.</div><div class="sub" id="contDevices"></div>';
  const h = [...dlg.querySelectorAll('h3')].find(x => /Remembered device/i.test(x.textContent)); dlg.insertBefore(box, h || dlg.lastElementChild);
  const o = $('contOn'), l = $('contLabel'), p = $('contPrefs'); o.checked = on; l.value = label(); p.checked = syncPrefs;
  o.onchange = () => setEnabled(o.checked); l.onchange = () => { ls(LABEL_KEY, l.value.trim().slice(0, 40)); schedulePublish(true); }; p.onchange = () => { syncPrefs = p.checked; ls(PREFS_KEY, syncPrefs ? '1' : '0'); seenPrefs = null; schedulePublish(true); };
  new MutationObserver(() => { if (dlg.open) paintDevices(); }).observe(dlg, { attributes: true, attributeFilter: ['open'] });
 }
 async function paintDevices() {
  const n = $('contDevices'); if (!n) return; if (!on) { n.textContent = ''; return; }
  const ok = await ensureConfig().catch(() => false); if (!ok) { n.textContent = 'Unlock the synced private library to connect devices.'; return; }
  await fetchOthers(); n.textContent = others.length ? 'Other devices: ' + others.map(d => d.label + (d.track ? ' (' + (d.track.title || 'song') + ' ' + fmt(d.position) + ')' : '')).join(', ') : 'No other devices have shared state yet.';
 }

 // ---------- public API ----------
 function setEnabled(b) {
  on = !!b; ls(ON_KEY, on ? '1' : '0'); const c = $('contOn'); if (c) c.checked = on;
  if (on) { schedulePublish(true); check(); } else { hideCard(); others = []; }
 }
 window.AfterhoursContinuity = { enabled: () => on, setEnabled, devices: () => others.map(d => ({ ...d, queue: d.queue.slice() })), resume };

 // ---------- wiring ----------
 function wire() {
  injectSettings();
  const a = audio(); if (!a) return;
  a.addEventListener('pause', () => { schedulePublish(true); });
  a.addEventListener('playing', () => { markActive(); const t = curId(); if (t !== lastTrack) { lastTrack = t; schedulePublish(true); } if (cardState) hideCard(); });
  a.addEventListener('loadstart', () => { const t = curId(); if (t && t !== lastTrack) { lastTrack = t; schedulePublish(); } });
  setInterval(() => { if (on && audio() && !audio().paused && !document.hidden) publishNow(); }, 30000);
  addEventListener('pagehide', () => { if (on) publishNow(true); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) { if (on) publishNow(true); } else check(); });
  addEventListener('focus', () => { if (Date.now() - lastFetch > 15000) check(); });
  let tries = 0; const poll = setInterval(async () => { tries++; if (!on || tries > 60) return clearInterval(poll); if (await ensureConfig().catch(() => false)) { clearInterval(poll); check(); } }, 3000);
 }
 if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire); else wire();
})();
