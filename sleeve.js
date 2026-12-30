'use strict';
// sleeve.js: a cover is one object. Tap it and it travels to its page, and back again with ‹; play a song and its cover goes to the
// player; when the song changes the old cover is taken off the pile and the next one lies there. In Now Playing the cover can be
// flicked away: left for the next song, right for the one before. Every movement follows something you did, a new one replaces the
// one before it, nothing waits for it, and with Reduce Motion things simply change.
(function (G) {
 // Pure. Does letting go here change the song? dx in px, v in px/ms, w the width of the cover.
 const thrown = (dx, v, w) => Math.abs(dx) > w * .32 || Math.abs(v) > .5 && v * dx > 0 && Math.abs(dx) > 24;
 // Pure. The tabs at the bottom, left to right: which way a page comes in.
 const ORDER = ['home', 'library', 'playlists', 'studio'], tab = v => v === 'home' ? 0 : v === 'studio' ? 3 : v === 'playlists' || /^pl:|^favorites$|^recent$/.test(v) ? 2 : 1;
 const way = (a, b) => Math.sign(tab(b) - tab(a));
 if (typeof module !== 'undefined' && module.exports) module.exports = { thrown, tab, way, ORDER };
 if (typeof window === 'undefined') return;
 const D = document, $ = id => D.getElementById(id), still = matchMedia('(prefers-reduced-motion:reduce)'), small = matchMedia('(max-width:720px)'), EASE = 'cubic-bezier(.2,.85,.2,1)';
 const moves = () => !still.matches && !D.hidden && !!Element.prototype.animate;
 const seen = r => r.width > 8 && r.height > 8 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth;
 const copy = el => { const c = el.cloneNode(true); c.removeAttribute('id'); c.querySelectorAll('[id]').forEach(x => x.removeAttribute('id')); c.querySelectorAll('img').forEach(i => i.classList.add('in')); return c; };
 function lift(el) { const r = el?.getBoundingClientRect(); return r && seen(r) ? { node: copy(el), x: r.left, y: r.top, w: r.width, h: r.height, round: getComputedStyle(el).borderTopLeftRadius, id: el.dataset?.tid || el.querySelector('[data-tid]')?.dataset.tid, at: performance.now() } : null; }
 // The copy travels; the place it goes to is empty until it lands.
 let air = null;
 function fly(from, to, host, { ms = 420, rise = 0 } = {}) {
  air?.(); const r = to?.getBoundingClientRect(); if (!from || !r || r.width < 8 || !moves()) return false;
  const box = D.createElement('div'); box.className = 'sv-fly'; box.setAttribute('aria-hidden', 'true'); box.append(from.node); D.body.append(box); host.classList.add('sv-wait');
  const at = (x, y, w, h, round) => ({ left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px', borderRadius: round });
  const a = box.animate([at(from.x, from.y, from.w, from.h, from.round), at(r.left, r.top + rise, r.width, r.height, getComputedStyle(to).borderTopLeftRadius)], { duration: ms, easing: EASE, fill: 'forwards' });
  const land = () => { if (air !== land) return; air = null; host.classList.remove('sv-wait'); a.finish(); box.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220, fill: 'forwards' }).onfinish = () => box.remove(); };
  air = land; a.onfinish = land; setTimeout(land, ms + 250); return true;
 }

 // ---------- to a page and back ----------
 const header = () => { const h = $('cxHeader'); return h && !h.hidden && !h.classList.contains('cx-header-page') ? h : null; };
 const COVER = '.cx-mosaic,.pin-cover,.art', PLACE = '[data-go],[data-jb],[data-pin-open]';
 let hand = null; // the cover you last touched, in case it starts to play
 addEventListener('click', e => { // on the window: some pages open before the document hears of the tap
  const T = e.target; if (!moves() || !T.closest) return; const was = view;
  if (T.closest('[data-cx="back"]')) {
   const from = lift(header()?.querySelector('.cx-mosaic')); if (!from) return;
   return void requestAnimationFrame(() => requestAnimationFrame(() => { if (view === was) return; const v = CSS.escape(was), t = [...D.querySelectorAll(`[data-go="${v}"],[data-jb="${v}"],[data-pin-open="${v}"]`)].find(x => x.querySelector(COVER) && seen(x.getBoundingClientRect())); if (t) fly(from, t.querySelector(COVER), t, { ms: 360 }); }));
  }
  const place = T.closest(PLACE), cover = place?.querySelector(COVER) || place?.closest('#right') && $('nowArt')?.querySelector('.art') || place?.closest('#trackDialog')?.querySelector('.art');
  if (cover && !T.closest('.cx-tile-play,.pin-play')) { const from = lift(cover); if (from) requestAnimationFrame(() => { const h = view !== was && header(), m = h && h.querySelector('.cx-mosaic'); if (m) fly(from, m, h, { rise: scrollY }); }); }
  else { const el = T.closest('tr[data-id],[data-new],.jb-card,.pin-card,.cx-tile,.experience-pick,.recommendation-row,.mix-preview-row,.queue-row,.cx-qrow,.fl-door,.ts-row,[data-id]')?.querySelector('.art'); hand = el ? lift(el) : null; }
 }, true);
 // Another tab: the page comes in from its side.
 let last = null;
 function page() {
  turn();
  const v = view, from = last; last = v; if (from === null || from === v || !moves() || air) return; const d = way(from, v), el = v === 'home' ? $('home') : v === 'studio' ? $('studio') : $('libraryListing');
  if (el) el.animate([{ opacity: 0, translate: d * 22 + 'px 0' }, { opacity: 1, translate: '0 0' }], { duration: 220, easing: EASE });
 }

 // ---------- the song changes ----------
 const HOSTS = ['nowArt', 'miniArt'], kept = {}; let dir = 1, dirAt = 0, done = null;
 const top = host => [...host.children].find(x => x.classList.contains('art'));
 const keep = () => { for (const id of HOSTS) { const a = $(id) && top($(id)); if (a) kept[id] = copy(a); } };
 D.addEventListener('click', e => { if (e.target.closest?.('#prev,#expandedPrev')) { dir = -1; dirAt = performance.now(); } else if (e.target.closest?.('#next,#expandedNext')) { dir = 1; dirAt = performance.now(); } }, true);
 function off(host, node, d, x = 0) {
  const box = D.createElement('div'); box.className = 'sv-out'; box.setAttribute('aria-hidden', 'true'); box.append(node); host.append(box);
  const a = box.animate([{ transform: `translateX(${x}px) rotate(${x * .02}deg)` }, { transform: `translateX(${-d * 116}%) rotate(${-d * 9}deg)` }], { duration: 400, easing: 'cubic-bezier(.4,.1,.3,1)', fill: 'forwards' }); a.onfinish = () => box.remove(); setTimeout(() => box.remove(), 700);
 }
 // stage.js calls this when another song is on. True: the change is shown here.
 function song() {
  const id = current?.id, h = hand; hand = null; const old = { ...kept }; setTimeout(keep, 450);
  if (!moves()) return true; if (done && done === id) { done = null; return true; } done = null;
  const goal = HOSTS.map($).find(x => x && top(x) && seen(x.getBoundingClientRect()) && (small.matches || x.id === 'nowArt'));
  if (h && h.id === id && performance.now() - h.at < 4000 && goal && fly(h, top(goal), goal, { ms: 460 })) return true;
  const d = performance.now() - dirAt < 3000 ? dir : 1; dirAt = 0;
  for (const n of HOSTS) { const x = $(n); if (x && old[n] && seen(x.getBoundingClientRect())) off(x, old[n], d); }
  return true;
 }

 // ---------- flick the cover in Now Playing ----------
 const now = $('nowArt'); let hold = null, flicked = -1e4;
 now?.addEventListener('click', e => { if (performance.now() - flicked < 350) { e.stopPropagation(); e.preventDefault(); } }, true); // the end of a flick is not a tap
 const clear = () => now.querySelectorAll('.sv-under,.sv-out').forEach(x => x.remove());
 const other = d => { try { if (d > 0) return upcoming(1)[0]; } catch {} return null; };
 function lay(d) { // what lies under the cover: the song you would get
  now.querySelector('.sv-under')?.remove(); const t = other(d), u = D.createElement('div'); u.className = 'sv-under'; u.innerHTML = t ? art(t) : ''; now.append(u); hold.side = d; hold.t = t;
 }
 now?.addEventListener('pointerdown', e => { if (e.button || !e.isPrimary || !current || e.target.closest('button,a,input')) return; hold = { id: e.pointerId, x: e.clientX, y: e.clientY, last: [e.clientX, e.timeStamp], v: 0, dx: 0 }; });
 now?.addEventListener('pointermove', e => {
  if (!hold || e.pointerId !== hold.id) return; const dx = e.clientX - hold.x, dy = e.clientY - hold.y;
  if (!hold.box) {
   if (now.classList.contains('pk-scratching') || now.closest('#right')?.classList.contains('rm-moving')) return void (hold = null); if (Math.hypot(dx, dy) < 10) return; if (Math.abs(dx) < Math.abs(dy) * 1.2) return void (hold = null);
   const a = top(now); if (!a) return void (hold = null); clear(); now.classList.add('sv-held'); try { now.setPointerCapture(e.pointerId); } catch {} const box = D.createElement('div'); box.className = 'sv-out'; box.append(copy(a)); lay(dx < 0 ? 1 : -1); now.append(box); hold.box = box;
  }
  if ((dx < 0 ? 1 : -1) !== hold.side) { lay(dx < 0 ? 1 : -1); now.append(hold.box); }
  const dt = e.timeStamp - hold.last[1]; if (dt > 0) hold.v = .6 * hold.v + .4 * (e.clientX - hold.last[0]) / dt; hold.last = [e.clientX, e.timeStamp]; hold.dx = dx; hold.box.style.transform = `translateX(${dx}px) rotate(${dx * .02}deg)`;
 });
 const drop = e => {
  if (!hold || e.pointerId !== hold.id) return; const h = hold; hold = null; if (!h.box) return; now.classList.remove('sv-held'); flicked = performance.now();
  if (e.timeStamp - h.last[1] > 90) h.v = 0; const go = e.type === 'pointerup' && thrown(h.dx, h.v, now.offsetWidth), d = h.dx < 0 ? 1 : -1, ms = still.matches ? 1 : go ? 300 : 260;
  const a = h.box.animate([{ transform: h.box.style.transform }, { transform: go ? `translateX(${-d * 116}%) rotate(${-d * 9}deg)` : 'none' }], { duration: ms, easing: go ? 'cubic-bezier(.3,.2,.4,1)' : EASE, fill: 'forwards' });
  if (go) { const was = current?.id; dir = d; dirAt = performance.now(); if (d > 0) { if (h.t) done = h.t.id; next(); } else { dirAt = 0; if (audio.currentTime > 3) AfterhoursPlayer.seek(0); previous(); } setTimeout(() => { if (current?.id === was) done = null; }, 1200); }
  const end = () => { h.box.remove(); const u = now.querySelector('.sv-under'); if (!u) return; if (!go || !h.t || current?.id === h.t.id) u.remove(); else setTimeout(() => u.remove(), 900); }; a.onfinish = end; setTimeout(end, ms + 300);
 };
 now?.addEventListener('pointerup', drop); now?.addEventListener('pointercancel', drop); now?.addEventListener('dragstart', e => e.preventDefault());

 // ---------- small answers ----------
 D.addEventListener('click', e => { const b = e.target.closest?.('[data-action="fav"],#miniFav,#expandedFavorite,[data-pl-fav]'); if (b && moves()) requestAnimationFrame(() => { const x = b.isConnected ? b : null; x?.animate([{ scale: 1 }, { scale: 1.32 }, { scale: 1 }], { duration: 280, easing: 'cubic-bezier(.3,1.4,.5,1)' }); }); }, true);

 // The desktop panel: what is measured and tuned about a song opens under one button.
 const head = D.querySelector('.experience-now-head'), right = $('right');
 if (head && right) { const b = D.createElement('button'); b.type = 'button'; b.className = 'sv-about'; b.setAttribute('aria-expanded', 'false'); b.textContent = 'About'; b.setAttribute('aria-label', 'About this song'); b.onclick = () => b.setAttribute('aria-expanded', String(right.classList.toggle('sv-open'))); head.append(b); }
 // Settings are long: a row with the names of their parts, made each time from the headings that are there.
 const box = $('settings'); if (box) new MutationObserver(() => {
  if (!box.open) return; const parts = [...box.querySelectorAll('h3')].filter(h => h.offsetHeight && h.textContent.trim() && !h.closest('dialog dialog')); let row = box.querySelector('.sv-jump'); if (parts.length < 4) return row?.remove();
  if (!row) { row = D.createElement('div'); row.className = 'sv-jump'; row.setAttribute('role', 'group'); row.setAttribute('aria-label', 'Parts of settings'); (box.querySelector('h2') || box.firstElementChild).after(row); }
  row.replaceChildren(...parts.map(h => { const b = D.createElement('button'); b.type = 'button'; b.textContent = h.textContent.trim(); b.onclick = () => { h.tabIndex = -1; h.scrollIntoView({ block: 'start', behavior: still.matches ? 'instant' : 'smooth' }); h.focus({ preventScroll: true }); }; return b; }));
 }).observe(box, { attributes: true, attributeFilter: ['open'] });
 // The record in the sleeve of the list that is playing comes out and turns.
 const turn = () => { const h = header(); h?.classList.toggle('sv-on', !audio.paused && G.AfterhoursConnect?.context()?.v === view); };
 for (const n of ['playing', 'pause']) audio.addEventListener(n, turn);
 setTimeout(keep, 1500); G.AfterhoursSleeve = Object.freeze({ song, page, fly, lift });
})(typeof window === 'undefined' ? globalThis : window);
