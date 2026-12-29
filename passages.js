'use strict';
// passages.js: the parts of a song. It owns:
//  - the shape of the song on the Now Playing scrubber: 400 loudness levels per song, worked out once from bytes that are
//    already in memory (the held copy of a vault song, an imported file, or sonic.js's own decode), never fetched or
//    streamed for this. Kept on this device for the last 300 songs. No bytes, no shape: the plain line stays;
//  - moments: marked times with an optional name, saved per track id on this device, shown as ticks. A tap on the line
//    next to a tick goes to it;
//  - the A–B loop. Seeking outside it or another song clears it, and it gives way to "sleep at end of track".
//    playback.js does no gapless or crossfade hand-over while it is on.
// It seeks through AfterhoursPlayer only and checks the place on timeupdate plus one timeout close to B: nothing runs while
// paused or without a loop. On a locked iPhone the song plays on from memory and the loop goes on, but the page is woken
// less often, so a lap may run up to about a second past B (B stays at least a second before the end for that).
// Phone only: the desktop screen is unchanged.
(function (G) {
 const BUCKETS = 400, SONGS = 300, APART = .5, LONGEST = 12 * 60, BIGGEST = 60 * 1024 * 1024;
 // Pure. Loudness (RMS over all channels) of equal slices of the song, 0..255 against the loudest slice.
 function levels(channels, count = BUCKETS) {
  const len = channels[0]?.length || 0; if (len < count) return null;
  const raw = new Float64Array(count); let max = 0;
  for (let i = 0; i < count; i++) {
   const from = Math.floor(i * len / count), end = Math.floor((i + 1) * len / count); let sum = 0;
   for (const d of channels) for (let n = from; n < end; n++) sum += d[n] * d[n];
   raw[i] = Math.sqrt(sum / ((end - from) * channels.length)); if (raw[i] > max) max = raw[i];
  }
  return max ? Uint8Array.from(raw, v => Math.round(v / max * 255)) : null;
 }
 const pack = l => btoa(String.fromCharCode(...l)), unpack = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
 // Pure. The newest song last; the oldest ones fall off.
 const keep = (list, id, data, max = SONGS) => [...list.filter(x => x[0] !== id), [id, data]].slice(-max);
 // Pure. The shape as a mask for the line: n bars, each as tall as its part of the song is loud.
 function mask(l, n = 96) {
  let out = '';
  for (let i = 0; i < n; i++) {
   const from = Math.floor(i * l.length / n), end = Math.max(from + 1, Math.floor((i + 1) * l.length / n)); let s = 0;
   for (let k = from; k < end; k++) s += l[k];
   const h = +(2 + 30 * (s / (end - from) / 255) ** 1.6).toFixed(1); out += `<rect x="${i * 3}" y="${+(16 - h / 2).toFixed(2)}" width="2" height="${h}"/>`;
  }
  return 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n * 3 - 1} 32" preserveAspectRatio="none">${out}</svg>`);
 }
 // Pure. Moments of one song, sorted by time, never two within half a second.
 const addMark = (list, t) => !Number.isFinite(t) || t < 0 || list.some(m => Math.abs(m.t - t) < APART) ? list : [...list, { t: +t.toFixed(2), n: '' }].sort((a, b) => a.t - b.t);
 const removeMark = (list, t) => list.filter(m => m.t !== t);
 const nameMark = (list, t, name) => list.map(m => m.t === t ? { t, n: String(name).trim().slice(0, 40) } : m);
 // Pure. The next press of the loop button: nothing → A → A and B → nothing. A press too close to A changes nothing.
 function setLoop(loop, t, duration) {
  if (loop && loop.b != null) return null;
  if (!Number.isFinite(t) || !Number.isFinite(duration)) return loop;
  if (!loop) return t <= duration - 1 - APART ? { a: Math.max(0, t), b: null } : loop;
  const a = Math.min(loop.a, t), b = Math.min(Math.max(loop.a, t), duration - 1);
  return b - a >= APART ? { ...loop, a, b } : loop;
 }
 const outside = (loop, t) => loop?.b != null && (t < loop.a - .25 || t > loop.b + .25);
 // Pure. At t in a lap: 'wrap', the seconds left until B when that is close, or null.
 const lap = (loop, t) => t >= loop.b - .05 ? 'wrap' : loop.b - t < .5 ? loop.b - t : null;
 if (typeof module !== 'undefined' && module.exports) module.exports = { levels, pack, unpack, keep, mask, addMark, removeMark, nameMark, setLoop, outside, lap };
 if (typeof window === 'undefined') return;

 const D = document, $ = id => D.getElementById(id), a = $('audio'), sheet = $('right'), seek = $('expandedSeek'), small = matchMedia('(max-width:720px)');
 if (!a || !sheet || !seek || G.AfterhoursPassages) return;
 const WAVES = 'afterhours:waves-v1', MARKS = 'afterhours:moments-v1';
 const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) || d; } catch { return d; } }, write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };
 const cur = () => (typeof current !== 'undefined' ? current : null), coming = () => (typeof loadingTrack !== 'undefined' ? loadingTrack : null), here = () => cur()?.id ?? coming()?.id ?? null;
 const silent = () => !!G.AfterhoursBackground?.state?.().silent, go = (to, id) => G.AfterhoursPlayer.seek(to, { only: id });
 const length = () => cur() && !silent() && Number.isFinite(a.duration) && a.duration > 0 ? a.duration : 0;

 // ---------- the shape of the song ----------
 let waves = read(WAVES, []), busy = false, looked = 0; const failed = new Set();
 const wave = id => waves.find(x => x[0] === id)?.[1] || null;
 function remember(id, l) { waves = keep(waves, id, pack(l)); if (!write(WAVES, waves)) { waves = waves.slice(-SONGS / 3); write(WAVES, waves); } paint(); }
 const channels = buffer => Array.from({ length: buffer.numberOfChannels }, (_, i) => buffer.getChannelData(i));
 // sonic.js has just decoded a whole song for its own analysis.
 function decoded(t, buffer) { if (!t?.id || wave(t.id) || buffer.duration > LONGEST) return; const l = levels(channels(buffer)); if (l) remember(t.id, l); }
 async function decode(bytes) {
  const Off = G.OfflineAudioContext || G.webkitOfflineAudioContext; let ctx; try { ctx = new Off(1, 1, 8000); } catch { ctx = new Off(1, 1, 22050); }
  return new Promise((ok, no) => { const p = ctx.decodeAudioData(bytes, ok, no); p?.then?.(ok, no); });
 }
 const idle = f => G.requestIdleCallback ? requestIdleCallback(f, { timeout: 4000 }) : setTimeout(f, 800);
 const free = () => !D.hidden && !coming() && !navigator.connection?.saveData && (a.paused || a.readyState >= 3);
 function measure() {
  const t = cur(); if (busy || !t || !small.matches || !free() || failed.has(t.id) || wave(t.id)) return;
  const blob = t.vault ? G.AfterhoursVault?.heldNow?.(t.vault) : t.blob; if (!blob) return;
  if (blob.size > BIGGEST || (t.duration || a.duration) > LONGEST) { failed.add(t.id); return; }
  busy = true;
  idle(async () => {
   try {
    if (cur()?.id !== t.id || !free()) return; // another song, or hidden: asked again later
    const buffer = await decode(await blob.arrayBuffer()), l = levels(channels(buffer)); if (l) remember(t.id, l); else failed.add(t.id);
   } catch { failed.add(t.id); } finally { busy = false; }
  });
 }

 // ---------- moments ----------
 let marks = read(MARKS, {});
 const of = id => (Array.isArray(marks[id]) ? marks[id] : []);
 function store(id, list) { list.length ? marks[id] = list.slice(0, 50) : delete marks[id]; if (!write(MARKS, marks)) G.toast?.('This device has no room left to save moments'); paint(); }

 // ---------- A–B loop ----------
 let loop = null, armed = true, timer = 0;
 const looping = () => !!loop && loop.b != null && loop.id === here();
 const stopTimer = () => { clearTimeout(timer); timer = 0; };
 function drop() { if (!loop) return; loop = null; stopTimer(); paint(); render(); }
 const sleeping = () => !!G.AfterhoursStudio?.sleepsHere?.();
 function turn() {
  if (!loop) return; if (loop.id !== here()) return drop();
  if (loop.b == null || a.paused || a.seeking || !length()) return;
  if (sleeping()) { G.toast?.('Loop off: this song ends for your sleep timer'); return drop(); }
  const t = a.currentTime; if (!armed) { if (t >= loop.b - .1) return; armed = true; } // one seek for each lap
  const next = lap(loop, t);
  if (next === 'wrap') { armed = false; stopTimer(); go(loop.a, loop.id); }
  else if (next !== null && !timer) timer = setTimeout(() => { timer = 0; turn(); }, Math.max(10, (next - .03) / (a.playbackRate || 1) * 1000));
 }
 function press() {
  const t = cur(); if (!t || !length()) return 'Wait for the song to load';
  if (!looping() && sleeping()) return 'Sleep at end of track is on: turn it off to loop';
  const before = loop?.id === t.id ? loop : null, next = setLoop(before, a.currentTime, a.duration);
  if (next === before && before) return 'B must be at least half a second from A';
  if (!next) { drop(); return 'Loop cleared'; }
  if (next === before) return 'Too close to the end of the song';
  loop = { ...next, id: t.id }; armed = true; paint();
  if (loop.b == null) return 'A is set. Now set B';
  turn(); return 'Looping';
 }
 a.addEventListener('timeupdate', turn);
 a.addEventListener('playing', turn);
 a.addEventListener('pause', stopTimer);
 a.addEventListener('ratechange', stopTimer);
 a.addEventListener('seeking', () => { stopTimer(); if (loop && !silent() && outside(loop, a.currentTime)) drop(); });
 const changed = id => { if (loop && loop.id !== id) drop(); };
 addEventListener('afterhours:loadstart', e => changed(e.detail.id));

 // ---------- on the line ----------
 const host = seek.parentNode, lay = D.createElement('div'); lay.className = 'ps-lay'; lay.setAttribute('aria-hidden', 'true'); lay.innerHTML = '<i class="ps-wave"></i><i class="ps-region"></i><span></span>';
 host.classList.add('ps-host'); seek.before(lay);
 const [shape, region, ticks] = lay.children;
 const at = () => lay.style.setProperty('--at', (+seek.value / 1000).toFixed(3));
 let shown = '';
 function paint() {
  const id = here(), dur = length(), data = cur() ? wave(id) : null, list = dur ? of(id) : [], on = dur && loop?.id === id ? loop : null;
  const key = JSON.stringify([id, !!data, dur && Math.round(dur), list.map(m => m.t), on]);
  at(); button.classList.toggle('on', looping());
  if (key === shown) return; shown = key;
  host.classList.toggle('ps-has', !!data);
  const url = data ? `url("${mask(unpack(data))}")` : ''; shape.style.webkitMaskImage = url; shape.style.maskImage = url;
  ticks.replaceChildren(...list.filter(m => m.t <= dur).map(m => { const i = D.createElement('b'); i.style.left = m.t / dur * 100 + '%'; return i; }));
  region.hidden = !on; if (on) { region.style.left = on.a / dur * 100 + '%'; region.style.width = on.b == null ? '2px' : (on.b - on.a) / dur * 100 + '%'; }
 }
 // A tap (not a drag) beside a tick goes to that moment.
 let down = null;
 seek.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY, id: here() }; });
 seek.addEventListener('pointerup', e => {
  const d = down; down = null; const dur = length(); if (!d || !dur || d.id !== here() || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 8) return;
  const r = seek.getBoundingClientRect(), x = t => r.left + 22 + (r.width - 44) * t / dur, m = of(d.id).map(m => [Math.abs(x(m.t) - e.clientX), m.t]).sort((p, q) => p[0] - q[0])[0];
  if (m && m[0] <= 12) setTimeout(() => go(m[1], d.id), 60); // after the line's own seek
 });

 // ---------- the panel ----------
 const icon = n => G.AfterhoursRoom?.icon(n) || '';
 const button = D.createElement('button'); button.type = 'button'; button.className = 'mobile-only'; button.dataset.passages = ''; button.setAttribute('aria-haspopup', 'dialog'); button.setAttribute('aria-label', 'Moments and A–B loop');
 button.innerHTML = '<span class="ah-ic" aria-hidden="true">⌖</span> <span class="ah-lb">Moments</span>';
 const row = sheet.querySelector('.expanded-actions'); (row?.querySelector('[data-karaoke]') ? row.querySelector('[data-karaoke]').after(button) : row?.append(button));
 const dialog = D.createElement('dialog'); dialog.className = 'modal ps-dialog'; dialog.id = 'passagesDialog'; dialog.setAttribute('aria-labelledby', 'psTitle');
 dialog.innerHTML = '<button type="button" class="close" aria-label="Close moments">✕</button><h2 id="psTitle">Moments</h2><button type="button" class="ps-mark">Mark this moment</button><ul></ul><p class="ps-none">Nothing marked in this song yet.</p><div class="ps-loop"><button type="button" class="ps-ab"></button><button type="button" class="ps-cancel">Cancel</button></div><p class="ps-say" role="status"></p>';
 D.body.append(dialog);
 const q = s => dialog.querySelector(s), listing = q('ul'), say = text => { q('.ps-say').textContent = text || ''; };
 let listed = null;
 function render() {
  if (!dialog.open) return; const id = here(), list = of(id), on = loop?.id === id ? loop : null; listed = id;
  q('.ps-mark').disabled = q('.ps-ab').disabled = !length();
  listing.replaceChildren(...list.map(m => {
   const li = D.createElement('li'), jump = D.createElement('button'), name = D.createElement('input'), bin = D.createElement('button'), time = fmt(m.t);
   jump.type = bin.type = 'button'; jump.className = 'ps-go'; jump.textContent = time; jump.setAttribute('aria-label', 'Go to ' + time + (m.n ? ', ' + m.n : ''));
   name.value = m.n; name.placeholder = 'Name it'; name.maxLength = 40; name.setAttribute('aria-label', 'Name of the moment at ' + time); name.enterKeyHint = 'done';
   bin.className = 'ps-x'; bin.innerHTML = icon('close'); bin.setAttribute('aria-label', 'Remove the moment at ' + time);
   jump.onclick = () => { if (here() !== id) return render(); dialog.close(); go(m.t, id); };
   name.onchange = () => { store(id, nameMark(of(id), m.t, name.value)); jump.setAttribute('aria-label', 'Go to ' + time + (name.value.trim() ? ', ' + name.value.trim() : '')); };
   name.onkeydown = e => { if (e.key === 'Enter') name.blur(); };
   bin.onclick = () => { store(id, removeMark(of(id), m.t)); render(); say('Moment removed'); q('.ps-mark').focus(); };
   li.append(jump, name, bin); return li;
  }));
  q('.ps-none').hidden = !!list.length;
  const ab = q('.ps-ab'); ab.textContent = !on ? 'Loop A–B: set A here' : on.b == null ? 'Set B here · A is ' + fmt(on.a) : 'Looping ' + fmt(on.a) + ' – ' + fmt(on.b) + ' · stop';
  ab.setAttribute('aria-pressed', String(!!on)); q('.ps-cancel').hidden = !(on && on.b == null);
 }
 button.onclick = () => { if (dialog.open) return; say(''); dialog.showModal(); render(); };
 q('.close').onclick = () => dialog.close();
 dialog.addEventListener('click', e => { if (e.target === dialog && e.clientY < dialog.getBoundingClientRect().top) dialog.close(); });
 dialog.addEventListener('keydown', e => e.stopPropagation()); // Escape closes this, not Now Playing under it
 q('.ps-mark').onclick = () => {
  const id = here(); if (id !== listed || !length()) return render();
  const before = of(id), after = addMark(before, a.currentTime); if (after === before) return say('Already marked'); if (before.length >= 50) return say('This song has 50 moments already');
  store(id, after); render(); say('Marked ' + fmt(a.currentTime));
 };
 q('.ps-ab').onclick = () => { if (here() !== listed) return render(); const text = press(); render(); say(text); };
 q('.ps-cancel').onclick = () => { drop(); say(''); };

 // ---------- when to look again ----------
 const refresh = () => { changed(here()); paint(); if (dialog.open && listed !== here()) { say(''); render(); } };
 for (const e of ['loadstart', 'loadedmetadata', 'durationchange', 'emptied']) a.addEventListener(e, refresh);
 a.addEventListener('loadedmetadata', render);
 for (const e of ['playing', 'timeupdate']) a.addEventListener(e, () => { if (D.hidden) return; if (sheet.classList.contains('mobile-open')) paint(); const now = performance.now(); if (now - looked > 1500) { looked = now; measure(); } });
 for (const n of ['input', 'scrub']) seek.addEventListener(n, at);
 new MutationObserver(() => { if (sheet.classList.contains('mobile-open')) { paint(); measure(); } }).observe(sheet, { attributes: true, attributeFilter: ['class'] });
 D.addEventListener('visibilitychange', () => { if (!D.hidden) { paint(); measure(); } });
 G.AfterhoursPassages = Object.freeze({ decoded, looping, state: () => ({ loop: loop && { ...loop }, marks: of(here()).map(m => ({ ...m })), wave: !!wave(here()) }) });
 paint();
})(typeof window === 'undefined' ? globalThis : window);
