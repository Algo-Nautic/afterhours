'use strict';
// pins.js: playlists, albums and artists you pin to the top of Home. Tap a cover to open it, ▶ plays that list. “Arrange” (or
// holding a cover) moves and unpins. A deleted playlist is left out, and comes back with its Undo.
(function (G) {
 const MAX = 20, KEY = 'pins-v1', fits = v => typeof v === 'string' && /^(pl|album|artist):./.test(v);
 // Pure. A list of places, first pinned first.
 const clean = l => Array.isArray(l) ? [...new Set(l.filter(fits))].slice(0, MAX) : [];
 const toggle = (l, v) => l.includes(v) ? l.filter(x => x !== v) : fits(v) && l.length < MAX ? [...l, v] : l;
 // One step among the pins you can see: hidden ones keep their places.
 function move(list, v, dir, shown = list) {
  const i = shown.indexOf(v), other = shown[i + dir]; if (i < 0 || other === undefined) return list;
  return list.map(x => x === v ? other : x === other ? v : x);
 }
 if (typeof module !== 'undefined' && module.exports) module.exports = { MAX, clean, toggle, move };
 if (typeof window === 'undefined') return;
 const home = document.getElementById('experienceHome'); if (!home) return;
 let list = clean(get(KEY, [])), arranging = false, sig = '', shown = [];
 const C = () => G.AfterhoursConnect, kind = v => v.startsWith('pl:') ? 'Playlist' : v.startsWith('album:') ? 'Album' : 'Artist';
 const playlist = v => playlists.find(p => p.id === v.slice(3));
 // Albums and artists are looked up in the whole library, so that is done once until the library changes, not on every repaint.
 let memo = new Map(), memoOf = null, memoAt = '';
 const songsOf = v => {
  if (v.startsWith('pl:')) return (playlist(v)?.ids || []).map(trackBy).filter(Boolean);
  const at = tracks.length + ':' + requestedRows.length; if (memoOf !== tracks || memoAt !== at) { memo = new Map(); memoOf = tracks; memoAt = at; }
  if (!memo.has(v)) memo.set(v, C()?.viewList(v) || []); return memo.get(v);
 };
 const nameOf = v => v.startsWith('pl:') ? playlist(v)?.name || '' : v.slice(v.indexOf(':') + 1);
 const style = document.createElement('style');
 style.textContent = '.pins{margin:var(--s4) 0 0}.pins[hidden]{display:none}.pins-head{display:flex;align-items:center;justify-content:space-between;gap:var(--s2)}.pins-head h2{font-size:20px;margin:0}'
  + '.pins-head button{min-height:44px;min-width:44px;padding:0 var(--s2);border:0;background:none;color:var(--ink-2);font-size:13px;font-weight:600}'
  + '.pins-row{display:flex;gap:var(--s3);overflow-x:auto;scrollbar-width:none;padding:var(--s1) 0}.pins-row::-webkit-scrollbar{display:none}.pin-card{position:relative;flex:0 0 112px;-webkit-touch-callout:none;user-select:none;-webkit-user-select:none}'
  + '.pin-open{display:block;width:100%;padding:0;border:0;background:none;text-align:left;color:inherit}.pin-cover{display:block;width:112px;height:112px;border-radius:var(--r2);overflow:hidden}.pin-cover.round{border-radius:50%}'
  + '.pin-cover .art{width:112px!important;height:112px!important;border-radius:0!important;font-size:34px}.pin-cover .cx-mosaic{width:112px;height:112px;border-radius:0;box-shadow:none}.pin-cover .cx-mosaic>.art{width:100%!important;height:100%!important;font-size:18px}'
  + '.pin-open b,.pin-open small{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.pin-open b{margin-top:var(--s2);font-size:var(--t-m)}.pin-open small{font-size:var(--t-s);color:var(--ink-2)}'
  + '.pin-play,.pin-x{position:absolute;width:44px;height:44px;padding:0;border:0;border-radius:50%;box-shadow:0 4px 14px #0007}.pin-play{right:var(--s1);top:64px;background:var(--accent);color:#14180f;font-size:15px}.pin-x{right:var(--s1);top:var(--s1);background:var(--solid);color:var(--ink);font-size:18px}'
  + '.pin-moves{display:flex;gap:var(--s2);margin-top:var(--s2)}.pin-moves button{flex:1;min-height:44px;border-radius:var(--r1);border:1px solid var(--edge);background:var(--surface-2);color:var(--ink);font-size:18px}.pin-moves button:disabled{opacity:.3}@media(max-width:720px){.cx-actions-2 [data-pin]{min-height:44px}}';
 document.head.append(style);
 const box = document.createElement('section'); box.className = 'pins'; box.hidden = true; box.setAttribute('aria-label', 'Pinned');
 box.innerHTML = '<div class="pins-head"><h2>Pinned</h2><button type="button" data-pin-arrange aria-pressed="false">Arrange</button></div><div class="pins-row"></div>';
 const resume = home.querySelector('.jb'); resume ? resume.after(box) : home.prepend(box);
 function cover(v, songs) {
  if (v.startsWith('pl:')) { const seen = new Set(), pick = songs.filter(t => { const k = norm(t.album) || t.id; return !seen.has(k) && seen.add(k) }).slice(0, 4); return pick.length > 1 ? '<div class="cx-mosaic n' + pick.length + '">' + pick.map(art).join('') + '</div>' : pick.length ? art(pick[0]) : art({ title: nameOf(v) }) }
  return art(v.startsWith('artist:') ? { title: nameOf(v), art: songs[0]?.art } : songs[0]);
 }
 function paint() {
  if (view !== 'home') { arranging = false; return }
  const items = list.map(v => ({ v, name: nameOf(v), songs: songsOf(v) })).filter(x => x.name && (x.v.startsWith('pl:') || x.songs.length));
  shown = items.map(x => x.v); if (!items.length) arranging = false;
  const s = JSON.stringify([arranging, items.map(x => [x.v, x.name, x.songs.slice(0, 6).map(t => t.id), x.songs.some(playable)])]); if (s === sig) return; sig = s;
  box.hidden = !items.length; const b = box.querySelector('[data-pin-arrange]'); b.textContent = arranging ? 'Done' : 'Arrange'; b.setAttribute('aria-pressed', String(arranging));
  box.querySelector('.pins-row').innerHTML = items.map((x, i) => `<div class="pin-card" data-card="${esc(x.v)}"><button type="button" class="pin-open" data-pin-open="${esc(x.v)}" aria-label="Open ${kind(x.v).toLowerCase()} ${esc(x.name)}"><span class="pin-cover${x.v.startsWith('artist:') ? ' round' : ''}">${cover(x.v, x.songs)}</span><b>${esc(x.name)}</b><small>${kind(x.v)}</small></button>`
   + (arranging ? `<button type="button" class="pin-x" data-pin="${esc(x.v)}" aria-label="Unpin ${esc(x.name)}">✕</button><div class="pin-moves"><button type="button" data-pin-move="-1" data-pin-v="${esc(x.v)}" aria-label="Move ${esc(x.name)} left"${i ? '' : ' disabled'}>‹</button><button type="button" data-pin-move="1" data-pin-v="${esc(x.v)}" aria-label="Move ${esc(x.name)} right"${i < items.length - 1 ? '' : ' disabled'}>›</button></div>`
    : x.songs.some(playable) ? `<button type="button" class="pin-play" data-pin-play="${esc(x.v)}" aria-label="Play ${esc(x.name)}"><span aria-hidden="true">▶</span></button>` : '') + '</div>').join('');
 }
 const keep = next => { list = next; save(KEY, list) };
 function play(v) {
  const all = songsOf(v), ok = all.filter(playable); if (!ok.length) return C().notify('Nothing playable here yet');
  const awake = ok.filter(t => !G.AfterhoursRest?.resting(t.id)), pool = awake.length ? awake : ok; // shuffle leaves resting songs out; in order they play
  C().setContext(v, all.map(t => t.id)); playTrack(settings.shuffle ? pool[Math.floor(Math.random() * pool.length)] : ok[0]);
 }
 // The same button pins and unpins; connect.js puts it on playlist, album and artist pages.
 const button = v => fits(v) ? '<button type="button" data-pin="' + esc(v) + '" aria-pressed="' + list.includes(v) + '">' + (list.includes(v) ? '⚑ Unpin' : '⚑ Pin to Home') + '</button>' : '';
 document.addEventListener('click', e => {
  const t = e.target.closest?.('[data-pin]'); if (!t) return; e.stopPropagation(); const v = t.dataset.pin, on = list.includes(v), before = list;
  const next = toggle(list, v); if (next === list) return C().notify('Home holds ' + MAX + ' pins. Unpin one first.');
  keep(next); render(); C().notify(on ? 'Unpinned from Home' : 'Pinned to Home', 'Undo', () => { keep(before); render() });
 }, true);
 let held = false, timer = 0, from = null;
 const arrange = on => { arranging = on; paint() };
 box.addEventListener('pointerdown', e => { held = false; clearTimeout(timer); if (arranging || e.button || !e.target.closest('.pin-card')) return; from = [e.clientX, e.clientY]; timer = setTimeout(() => { held = true; navigator.vibrate?.(12); arrange(true) }, 500) });
 box.addEventListener('pointermove', e => { if (from && Math.hypot(e.clientX - from[0], e.clientY - from[1]) > 8) clearTimeout(timer) }, { passive: true });
 for (const n of ['pointerup', 'pointercancel']) box.addEventListener(n, () => clearTimeout(timer));
 box.addEventListener('contextmenu', e => { if (e.target.closest('.pin-card')) { e.preventDefault(); clearTimeout(timer); arrange(true) } });
 box.addEventListener('click', e => {
  if (held) { held = false; e.preventDefault(); e.stopPropagation(); return }
  if (e.target.closest('[data-pin-arrange]')) return arrange(!arranging);
  const m = e.target.closest('[data-pin-move]');
  if (m) { const v = m.dataset.pinV, dir = +m.dataset.pinMove; keep(move(list, v, dir, shown)); paint(); const card = [...box.querySelectorAll('.pin-card')].find(c => c.dataset.card === v); (card?.querySelector('[data-pin-move="' + dir + '"]:not(:disabled)') || card?.querySelector('[data-pin-move]:not(:disabled)'))?.focus({ preventScroll: true }); card?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); return }
  const p = e.target.closest('[data-pin-play]'); if (p) return play(p.dataset.pinPlay);
  const o = e.target.closest('[data-pin-open]'); if (o && !arranging) C().go(o.dataset.pinOpen);
 });
 G.AfterhoursPins = Object.freeze({ paint, button, list: () => list.slice() });
})(typeof window === 'undefined' ? globalThis : window);
