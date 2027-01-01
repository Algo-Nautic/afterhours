'use strict';
// outside.js: the player for sound from outside your library: podcasts, 30-second previews and free songs. It has its own audio
// element, so nothing here can touch your song's place, your queue or your listening history. Only one of the two plays at a time.
// Loaded before the files that set lock-screen buttons, so those buttons work the podcast while one is on and your songs again after.
(function (G) {
 const RATES = [1, 1.25, 1.5, 1.75, 2, .8];
 // Pure. Web addresses come from strangers' catalogues: only https ones are used, and old http ones are asked for over https.
 const safe = u => { try { const x = new URL(String(u).replace(/^http:/i, 'https:')); return x.protocol === 'https:' && !x.username && !x.password ? x.href : ''; } catch { return ''; } };
 const clock = s => { s = Math.max(0, Math.floor(Number(s) || 0)); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = String(s % 60).padStart(2, '0'); return h ? h + ':' + String(m).padStart(2, '0') + ':' + x : m + ':' + x; };
 const nextRate = r => RATES[(RATES.indexOf(r) + 1) % RATES.length];
 // The one to play after (or before) this one, or null at the end of the list.
 const beside = (list, id, dir) => { const i = list.findIndex(x => x.id === id); return i < 0 ? null : list[i + dir] || null; };
 // A place worth going back to: not the first seconds, not the end credits.
 const resumeAt = (at, dur) => at > 10 && (!dur || at < dur - 20) ? at : 0;
 if (typeof module !== 'undefined' && module.exports) module.exports = { safe, clock, nextRate, beside, resumeAt };
 if (typeof window === 'undefined') return;
 const $ = id => document.getElementById(id), songs = $('audio'), P = G.AfterhoursPlayer; if (!songs || !P) return;
 const make = () => { const a = document.createElement('audio'); a.preload = 'auto'; return a; };
 let out = make(); out.id = 'outAudio'; document.body.append(out);
 // Songs that are likely to be tapped next are buffered in elements of their own, so the tap has nothing left to wait for.
 // At most four, none while saving data, and all let go when the list they came from does.
 const warm = new Map(), WARM = 4, drop = a => { a.removeAttribute('src'); a.load(); };
 function ready(u) {
  const url = safe(u); if (!url || warm.has(url) || item?.url === u || navigator.connection?.saveData || (globalThis.AfterhoursNetwork?.offline() ?? navigator.onLine === false)) return;
  const a = make(); a.src = url; warm.set(url, a); a.load(); while (warm.size > WARM) { const [k, old] = warm.entries().next().value; warm.delete(k); drop(old); }
 }
 const unready = () => { for (const a of warm.values()) drop(a); warm.clear(); };
 // The buffered element takes the place of the one that was playing.
 function adopt(url) {
  const a = warm.get(url); if (!a) return false; warm.delete(url); if (a.error) return false;
  const old = out; old.pause(); out = a; out.id = 'outAudio'; old.replaceWith(out); old.removeAttribute('id'); drop(old); wire(out); return true;
 }
 // An item: {id, kind: 'episode' | 'preview' | 'song', title, by, art, url, note, from?, tick?(at, duration, ended), actions?() -> [{label, href | run, main?}]}
 let item = null, list = [], on = false, wasPlaying = null, told = 0, rate = RATES.includes(get('podcast-rate', 1)) ? get('podcast-rate', 1) : 1, blob = null;
 const long = () => item?.kind === 'episode';

 // ---------- lock screen ----------
 const ms = navigator.mediaSession, app = new Map(); let set = null, before = null, card = null;
 if (ms?.setActionHandler) { set = ms.setActionHandler.bind(ms); ms.setActionHandler = (a, h) => { app.set(a, h); if (!on) set(a, h); }; }
 const tell = (a, h) => { try { set?.(a, h); } catch {} };
 const place = () => { try { if (on && Number.isFinite(out.duration) && out.duration > 0) ms?.setPositionState?.({ duration: out.duration, playbackRate: out.playbackRate || 1, position: Math.min(out.duration, out.currentTime) }); } catch {} };
 function take() {
  if (!on) { on = true; before = ms?.metadata || null; }
  const jump = long(), own = { play: resume, pause, stop: () => close(), seekto: d => { if (Number.isFinite(d.seekTime)) seek(d.seekTime); }, seekbackward: jump ? d => by(-(d.seekOffset || 15)) : null, seekforward: jump ? d => by(d.seekOffset || 30) : null, nexttrack: !jump && beside(list, item.id, 1) ? () => step(1) : null, previoustrack: !jump && beside(list, item.id, -1) ? () => step(-1) : null };
  for (const a of Object.keys(own)) tell(a, own[a]);
  if (ms && typeof MediaMetadata !== 'undefined') try { card = ms.metadata = new MediaMetadata({ title: item.title, artist: item.by || '', album: item.note || 'Afterhours', artwork: item.art ? [{ src: item.art }] : [] }); card = ms.metadata; } catch {}
 }
 function give() {
  if (!on) return; on = false;
  for (const a of ['play', 'pause', 'stop', 'seekto', 'seekbackward', 'seekforward', 'nexttrack', 'previoustrack']) tell(a, app.get(a) || null);
  try { if (ms && ms.metadata === card) ms.metadata = before; } catch {} before = card = null; try { renderNow(); } catch {}
 }

 // ---------- playing ----------
 const report = ended => { told = Date.now(); if (item && out.readyState > 0) item.tick?.(out.currentTime, Number.isFinite(out.duration) ? out.duration : 0, !!ended); };
 function start() { const it = item; return out.play().catch(e => { if (it === item && e?.name !== 'AbortError' && !out.error) toast(e?.name === 'NotAllowedError' ? 'Press play once more' : 'This can’t be played here'); }); }
 // `among`: the list this came from, so previews go on to the next one. Everything here runs inside the tap: iPhone needs that.
 function play(it, among = []) {
  if (item && item.id === it.id && out.src && !out.error) return out.paused ? resume() : pause();
  const url = it.file ? URL.createObjectURL(it.file) : safe(it.url); if (!url) return toast('This has no sound to play');
  if (item) report(); if (!on) wasPlaying = !songs.paused && current ? current.id : null;
  item = it; list = among; P.pause();
  if (blob) URL.revokeObjectURL(blob); blob = it.file ? url : null;
  if (!adopt(url)) out.src = url; out.volume = songs.volume; out.defaultPlaybackRate = out.playbackRate = long() ? rate : 1; take(); paint(); return start();
 }
 const pause = () => out.pause();
 function resume() { if (!item) return; P.pause(); take(); return start(); }
 function seek(to) { if (item && out.readyState > 0 && Number.isFinite(to)) { out.currentTime = Math.max(0, Number.isFinite(out.duration) ? Math.min(out.duration, to) : to); place(); paint(); } }
 const by = s => seek(out.currentTime + s);
 function step(dir) { const n = item && beside(list, item.id, dir); if (n) play(n, list); }
 // {back}: let your song go on if a preview interrupted it.
 function close({ back = true } = {}) {
  if (!item) return; report(); const go = back && !long() && wasPlaying && current?.id === wasPlaying; wasPlaying = null;
  out.pause(); item = null; list = []; out.removeAttribute('src'); out.load(); if (blob) URL.revokeObjectURL(blob); blob = null;
  if (sheet.open) sheet.close(); give(); paint(); if (go) P.resume();
 }
 songs.addEventListener('play', () => { if (item && !songs.paused) close({ back: false }); }); // you started a song: it takes over, the podcast keeps its place
 // Only the element that is on has a say: one that was replaced may still send its last events.
 function wire(el) {
  const hear = (e, f) => el.addEventListener(e, () => { if (el === out) f(); });
  hear('loadedmetadata', () => { const at = resumeAt(item?.from || 0, out.duration); if (at) out.currentTime = at; place(); paint(); });
  hear('timeupdate', () => { if (Date.now() - told > 5000) { report(); place(); } if (!document.hidden) time(); });
  for (const e of ['play', 'playing', 'pause', 'waiting', 'seeked', 'durationchange']) hear(e, () => { if (!item) return; if (e === 'pause' || e === 'seeked') report(); try { if (ms) ms.playbackState = out.paused ? 'paused' : 'playing'; } catch {} place(); paint(); });
  hear('ended', () => { const id = item?.id; report(true); if (long()) dispatchEvent(new CustomEvent('afterhours:outside-ended', { detail: { id } })); if (beside(list, item?.id, 1) && !long()) step(1); else if (!long()) close(); });
  hear('error', () => { if (!item || !out.getAttribute('src')) return; toast((globalThis.AfterhoursNetwork?.offline() ?? navigator.onLine === false) ? 'You’re offline. Saved episodes still play' : 'The sound for “' + item.title + '” isn’t available right now'); paint(); });
 }
 wire(out);
 addEventListener('pagehide', () => report());

 // ---------- the bar, in the place of the song player while something here is on ----------
 const style = document.createElement('style');
 style.textContent = 'html.out-on .player{visibility:hidden}.out-bar{position:fixed;z-index:19;display:flex;align-items:center;gap:var(--s2);padding:0 var(--s3);background:var(--solid);border:1px solid var(--edge);border-radius:var(--r2);overflow:hidden;color:var(--ink)}.out-bar[hidden]{display:none}'
  + '.out-line{position:absolute;left:0;top:0;height:3px;width:100%;background:var(--accent);transform-origin:left;transform:scaleX(0)}.out-info{flex:1;min-width:0;min-height:48px;display:flex;align-items:center;gap:var(--s3);padding:0;border:0;background:none;color:inherit;text-align:left}'
  + '.out-info span{min-width:0}.out-info b,.out-info small{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.out-info b{font-size:var(--t-m)}.out-info small{font-size:var(--t-s);color:var(--ink-2)}'
  + '.out-art{flex:none;display:grid;place-items:center;width:48px;height:48px;border-radius:var(--r1);background:var(--surface-2);object-fit:cover;overflow:hidden}.out-bar button:not(.out-info),.out-ctl button{flex:none;min-width:44px;height:44px;padding:0;border:0;border-radius:99px;background:none;color:inherit;font-size:14px;font-weight:700}'
  + '.out-bar .out-play,.out-ctl .out-play{background:var(--accent)!important;color:#14180f!important;font-size:16px}@media(max-width:720px){.out-bar .out-wide{display:none}}'
  + '#outNow{text-align:center}#outNow .out-cover{width:min(240px,60vw);height:min(240px,60vw);margin:var(--s2) auto var(--s4);border-radius:var(--r3);font-size:60px;display:grid}#outNow h2{font-size:20px;margin:0 0 var(--s1);overflow-wrap:anywhere}#outNow p{margin:0;color:var(--ink-2);font-size:var(--t-m)}#outNow input[type=range]{width:100%;height:44px;margin:var(--s2) 0 0;accent-color:var(--accent)}'
  + '.out-times{display:flex;justify-content:space-between;font-size:var(--t-s);color:var(--ink-2);font-variant-numeric:tabular-nums}.out-ctl{display:flex;justify-content:center;align-items:center;gap:var(--s4);margin:var(--s3) 0}.out-ctl .out-play{width:60px;height:60px;font-size:20px}.out-acts{display:flex;flex-wrap:wrap;justify-content:center;gap:var(--s2)}'
  + '.out-act{display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:0 var(--s4);border-radius:99px;border:1px solid var(--edge);background:var(--surface-2);color:var(--ink);font-size:var(--t-m);font-weight:600;text-decoration:none}.out-act.main{background:var(--accent);color:#14180f;border-color:transparent}';
 document.head.append(style);
 const bar = document.createElement('section'); bar.className = 'out-bar'; bar.hidden = true; bar.setAttribute('aria-label', 'Playing from outside your library');
 bar.innerHTML = '<i class="out-line"></i><button type="button" class="out-info" data-out="open"></button><button type="button" class="out-wide" data-out="back"></button><button type="button" class="out-play" data-out="toggle"></button><button type="button" data-out="on"></button><button type="button" data-out="close" aria-label="Close">✕</button>'; document.body.append(bar);
 const sheet = document.createElement('dialog'); sheet.className = 'modal'; sheet.id = 'outNow'; sheet.setAttribute('aria-label', 'Now playing'); document.body.append(sheet);
 const cover = (it, cls = 'out-art') => { const u = safe(it.art); return u ? `<img class="${cls}" src="${esc(u)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : `<span class="${cls}" aria-hidden="true">${it.kind === 'episode' || it.kind === 'show' ? '🎙' : '♪'}</span>`; };
 const actsHTML = l => l.map((a, i) => a.href ? `<a class="out-act${a.main ? ' main' : ''}" href="${esc(safe(a.href))}" target="_blank" rel="noopener noreferrer">${esc(a.label)}</a>` : `<button type="button" class="out-act${a.main ? ' main' : ''}" data-act="${i}">${esc(a.label)}</button>`).join('');
 const player = document.querySelector('.player');
 function fit() { if (!item || !player) return; const r = player.getBoundingClientRect(); if (r.width) Object.assign(bar.style, { left: r.left + 'px', width: r.width + 'px', height: r.height + 'px', bottom: innerHeight - r.bottom + 'px' }); }
 if (player) new ResizeObserver(fit).observe(player); addEventListener('resize', fit);
 function time() {
  if (!item) return; const d = Number.isFinite(out.duration) ? out.duration : 0, at = out.currentTime; bar.firstChild.style.transform = 'scaleX(' + (d ? at / d : 0) + ')';
  if (!sheet.open) return; const r = sheet.querySelector('input'), t = sheet.querySelectorAll('.out-times span'); if (!r) return; if (!r.matches(':active')) { r.max = d || 1; r.value = at; } r.setAttribute('aria-valuetext', clock(at) + ' of ' + clock(d)); t[0].textContent = clock(at); t[1].textContent = d ? '−' + clock((d - at) / (out.playbackRate || 1)) : '';
 }
 let drawn = '';
 function paint() {
  document.documentElement.classList.toggle('out-on', !!item); bar.hidden = !item; dispatchEvent(new CustomEvent('afterhours:outside', { detail: { id: item?.id || null, playing: !!item && !out.paused } })); if (!item) { drawn = ''; return; }
  const jump = long(), waiting = !out.paused && out.readyState < 3, playing = !out.paused, q = k => bar.querySelector('[data-out=' + k + ']');
  if (drawn !== item.id) { drawn = item.id; q('open').innerHTML = cover(item) + `<span><b>${esc(item.title)}</b><small></small></span>`; q('open').setAttribute('aria-label', 'Show ' + item.title); fit(); }
  q('open').querySelector('small').textContent = out.error ? 'Not available right now' : waiting ? 'Loading…' : [item.by, item.note].filter(Boolean).join(' · ');
  const b = q('back'), n = q('on'), t = q('toggle'); b.hidden = !jump; b.textContent = '−15'; b.setAttribute('aria-label', 'Back 15 seconds'); n.hidden = !jump && !beside(list, item.id, 1); n.textContent = jump ? '+30' : '⏭︎'; n.setAttribute('aria-label', jump ? 'Forward 30 seconds' : 'Next');
  t.textContent = playing ? 'Ⅱ' : '▶'; t.setAttribute('aria-label', playing ? 'Pause' : 'Play'); if (sheet.open) drawSheet(); time();
 }
 function drawSheet() {
  const jump = long(), acts = item.actions?.() || [], sig = JSON.stringify([item.id, out.paused, rate, acts.map(a => a.label), !!beside(list, item.id, 1), !!beside(list, item.id, -1)]); if (sheet.dataset.sig === sig) return; const had = sheet.contains(document.activeElement) && document.activeElement.dataset.out; sheet.dataset.sig = sig;
  sheet.innerHTML = `<button type="button" class="close" data-out="hide" aria-label="Close">✕</button>${cover(item, 'out-art out-cover')}<h2>${esc(item.title)}</h2><p>${esc(item.by || '')}</p><p>${esc(item.note || '')}</p><input type="range" min="0" max="1" step="1" value="0" aria-label="Position"><div class="out-times"><span></span><span></span></div>`
   + `<div class="out-ctl">${jump ? '<button type="button" data-out="back" aria-label="Back 15 seconds">−15</button>' : `<button type="button" data-out="prev" aria-label="Previous"${beside(list, item.id, -1) ? '' : ' disabled'}>⏮︎</button>`}<button type="button" class="out-play" data-out="toggle" aria-label="${out.paused ? 'Play' : 'Pause'}">${out.paused ? '▶' : 'Ⅱ'}</button>${jump ? '<button type="button" data-out="on" aria-label="Forward 30 seconds">+30</button>' : `<button type="button" data-out="on" aria-label="Next"${beside(list, item.id, 1) ? '' : ' disabled'}>⏭︎</button>`}</div>`
   + `<div class="out-acts">${jump ? `<button type="button" class="out-act" data-out="rate" aria-label="Speed, now ${rate} times">Speed ${rate}×</button>` : ''}${actsHTML(acts)}</div>`;
  if (had) sheet.querySelector('[data-out=' + had + ']')?.focus();
 }
 function press(e) {
  if (e.target === sheet) return sheet.close(); const a = e.target.closest('[data-act]'); if (a) { item?.actions?.()[+a.dataset.act]?.run?.(); return paint(); }
  const k = e.target.closest('[data-out]')?.dataset.out; if (!k) return;
  if (k === 'open') { sheet.dataset.sig = ''; drawSheet(); sheet.showModal(); time(); } else if (k === 'hide') sheet.close(); else if (k === 'toggle') out.paused ? resume() : pause(); else if (k === 'close') close();
  else if (k === 'back') by(-15); else if (k === 'prev') step(-1); else if (k === 'on') long() ? by(30) : step(1); else if (k === 'rate') { rate = nextRate(rate); save('podcast-rate', rate); out.defaultPlaybackRate = out.playbackRate = rate; paint(); }
 }
 bar.addEventListener('click', press); sheet.addEventListener('click', press); sheet.addEventListener('input', e => { if (e.target.type === 'range') seek(+e.target.value); });

 // ---------- pages: Trending and Podcasts stand where the song list stands ----------
 const page = document.createElement('section'); page.id = 'outPage'; page.hidden = true; $('libraryListing')?.before(page); const pages = {};
 const kindOf = v => v.split(':')[0];
 function draw() { const p = !$('search').value.trim() && pages[kindOf(view)]; page.hidden = !p; document.documentElement.classList.toggle('out-page', !!p); if (p) { if (page.dataset.view !== view) { page.dataset.view = view; page.innerHTML = ''; } p.draw(page, view); } }
 page.addEventListener('click', e => pages[kindOf(view)]?.click?.(e, page)); page.addEventListener('input', e => pages[kindOf(view)]?.input?.(e, page)); page.addEventListener('submit', e => { e.preventDefault(); pages[kindOf(view)]?.submit?.(e, page); });
 const nav = document.querySelector('.sidebar [data-view="studio"]');
 nav?.insertAdjacentHTML('afterend', '<button class="nav" data-view="trending" title="Trending"><i>↗</i><span>Trending</span></button><button class="nav" data-view="podcasts" title="Podcasts"><i>◉</i><span>Podcasts</span></button>');
 // Which shop and charts: your region. India also by its time zone, because phones there are often set to US English.
 const country = (() => { try { if (/Calcutta|Kolkata/.test(Intl.DateTimeFormat().resolvedOptions().timeZone || '')) return 'in'; const r = new Intl.Locale(navigator.language).region; return /^[A-Z]{2}$/.test(r || '') ? r.toLowerCase() : 'us'; } catch { return 'us'; } })();
 const placeName = (() => { try { return new Intl.DisplayNames(['en'], { type: 'region' }).of(country.toUpperCase()); } catch { return country.toUpperCase(); } })();
 async function json(url) { const c = new AbortController(), t = setTimeout(() => c.abort(), 15000); try { const r = await fetch(url, { signal: c.signal, credentials: 'omit', referrerPolicy: 'no-referrer' }); if (!r.ok) throw Error('answered ' + r.status); return await r.json(); } finally { clearTimeout(t); } }
 G.AfterhoursOutside = Object.freeze({ claim: () => { if (item) { take(); place(); } }, play, ready, unready, pause, resume, close, seek, cover, json, country, placeName, paint: draw, repaint: paint, page: (k, p) => { pages[k] = p; }, owns: v => kindOf(v) in pages, title: v => kindOf(v) in pages ? pages[kindOf(v)].title(v) : null, on: id => !!item && (id === undefined || item.id === id), playing: id => !!item && item.id === id && !out.paused, state: () => ({ id: item?.id || null, at: out.currentTime, duration: out.duration, playing: !!item && !out.paused, rate: out.playbackRate }) });
})(typeof window === 'undefined' ? globalThis : window);
