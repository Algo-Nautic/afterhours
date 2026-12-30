'use strict';
// deck.js: Now Playing on a phone is a rail of sleeves. The song before and the ones that come next stand beside the cover; pull the
// rail and they follow the finger, let go and the one you were heading for is played. Next, Previous and a song that ends move the
// same rail. Under the controls the coming songs lie side by side: tap one to go there.
// Nothing here touches the audio element: it asks next(), previous() and playTrack() like every other button. No frame is drawn while
// you only listen. With Reduce Motion the rail follows the finger and then simply changes.
(function (G) {
 // Pure. Which way a pull ends: 1 the next song, -1 the one before, 0 back. p: how much of a step was pulled, v: steps per second.
 const rest = (p, v) => Math.abs(p) > .34 || Math.abs(v) > 1.5 && v * p > 0 && Math.abs(p) > .07 ? Math.sign(p) : 0;
 // Pure. How a sleeve stands at distance o from the middle: moved by x steps, how large, how far turned, how dark.
 const pose = o => { const a = Math.min(1, Math.abs(o)), far = Math.max(0, Math.abs(o) - 1), s = Math.sign(o); return { x: s * (a + far * .9), scale: 1 - .14 * a, turn: s * 3.2 * a, dark: .5 * a }; };
 // Pure. Nothing lies on that side: it gives a little, never more than a quarter of a step.
 const stretch = p => Math.sign(p) * .25 * (1 - 1 / (Math.abs(p) * 2.2 + 1));
 // Pure. One step of a spring that lands with a breath of overshoot. dt in seconds.
 function spring(s, to, dt, k = 250, c = 26) { const n = Math.max(1, Math.ceil(dt / .008)), h = dt / n; let { p, v } = s; for (let i = 0; i < n; i++) { v += (-k * (p - to) - c * v) * h; p += v * h; } return { p, v }; }
 if (typeof module !== 'undefined' && module.exports) module.exports = { rest, pose, stretch, spring };
 if (typeof window === 'undefined') return;

 const D = document, $ = id => D.getElementById(id), sheet = $('right'), now = $('nowArt'), small = matchMedia('(max-width:720px) and (orientation:portrait)'), still = matchMedia('(prefers-reduced-motion:reduce)');
 if (!sheet || !now) return;
 const moves = () => !still.matches && !D.hidden, open = () => sheet.classList.contains('mobile-open'), on = () => small.matches && open();
 const tick = () => G.AfterhoursIOS?.haptic?.(), loading = () => { try { return loadingTrack || null; } catch { return null; } };
 const ahead = n => { try { return upcoming(n); } catch { return []; } }, before = () => { try { return histTrack(histBack) || null; } catch { return null; } };

 // ---------- the rail ----------
 const deck = D.createElement('div'); deck.className = 'dk'; deck.setAttribute('aria-hidden', 'true'); now.before(deck);
 let p = 0, v = 0, to = 0, frame = 0, then = 0, step = 300, hold = null, shown = current?.id, dir = 1, dirAt = -1e4, picked = -1e4, waiting = 0, swallow = -1e4;
 const slots = new Map(); // place on the rail (-1, 1, 2) → sleeve
 const make = t => { const x = D.createElement('div'); x.className = 'dk-s'; x.dataset.dk = t.id; x.innerHTML = art(t); return x; };
 function put(at, t, node) { const old = slots.get(at); if (old && t && old.dataset.dk === t.id && !node) return; old?.remove(); slots.delete(at); if (!t) return; const x = node || make(t); deck.append(x); slots.set(at, x); }
 function lay(skip) { if (!on()) return; const next = ahead(2); if (skip !== -1) put(-1, before()); if (skip !== 1) put(1, next[0]); put(2, next[1]); draw(); }
 const set = (x, o) => { const q = pose(o); x.style.translate = (q.x * step).toFixed(1) + 'px'; x.style.scale = q.scale.toFixed(4); x.style.rotate = q.turn.toFixed(2) + 'deg'; x.style.setProperty('--dark', q.dark.toFixed(3)); x.style.visibility = Math.abs(o) > 2.2 ? 'hidden' : ''; };
 function draw() {
  for (const [at, x] of slots) set(x, at - p);
  if (p) set(now, -p); else for (const k of ['translate', 'scale', 'rotate', '--dark']) now.style.removeProperty(k);
  const top = deck.querySelector('.dk-top'); if (top) set(top, -p);
 }
 function measure() { step = (now.offsetWidth || 300) * .93 + 12; }
 function loop(t) {
  frame = 0; const dt = Math.min(.034, (t - then) / 1000 || .016); then = t; ({ p, v } = spring({ p, v }, to, dt));
  if (Math.abs(p - to) < .0015 && Math.abs(v) < .02) { p = to; v = 0; draw(); return; } draw(); frame = requestAnimationFrame(loop);
 }
 function run(target) { to = target; if (!moves() || !on()) { cancelAnimationFrame(frame); frame = 0; p = to; v = 0; return draw(); } if (!frame) { then = performance.now(); frame = requestAnimationFrame(loop); } }
 // A song was asked for and is on its way: its sleeve comes to the middle at once. If it never starts, the rail goes back.
 function expect(d, t) {
  if (t && t.id !== slots.get(d)?.dataset.dk) put(d, t); run(d); clearInterval(waiting); let n = 0;
  waiting = setInterval(() => { if (to && !loading() && ++n > 2) { clearInterval(waiting); run(0); } if (!to) clearInterval(waiting); }, 400);
 }
 // Another song is on. The sleeve that came to the middle stays on top until the player has drawn the same cover under it.
 function changed(gone) {
  const id = current?.id; if (id === shown) return; const was = shown; shown = id; clearInterval(waiting); hold = null; now.classList.remove('dk-held');
  if (!on() || !was) { p = v = to = 0; draw(); return strip(); }
  const chosen = performance.now() - picked < 4000, d = to ? Math.sign(to) : performance.now() - dirAt < 4000 ? dir : 1; picked = dirAt = -1e4;
  if (chosen || !moves()) { cancelAnimationFrame(frame); frame = 0; p = v = to = 0; lay(); return strip(); }
  const cover = slots.get(d); deck.querySelector('.dk-top')?.remove();
  if (cover?.dataset.dk === id) { slots.delete(d); cover.className = 'dk-s dk-top'; setTimeout(() => cover.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, fill: 'forwards' }).finished.then(() => cover.remove(), () => cover.remove()), 520); }
  const old = D.createElement('div'); old.className = 'dk-s'; old.dataset.dk = was; if (gone) { gone.querySelectorAll?.('img').forEach(i => i.classList.add('in')); old.append(gone); }
  p = Math.max(-1.1, Math.min(1.1, p - d)); put(-d, gone ? { id: was } : null, gone ? old : null); lay(-d); run(0); words(d); strip(d);
 }
 new MutationObserver(l => { let gone = null; for (const m of l) for (const n of m.removedNodes) if (!gone && n.nodeType === 1 && n.classList.contains('art')) gone = n; changed(gone); }).observe(now, { childList: true });
 // The name comes from the same side as its sleeve.
 function words(d) { for (const [i, el] of [$('nowTitle'), $('nowArtist')].entries()) el?.animate([{ opacity: 0, translate: d * 34 + 'px 0' }, { opacity: 1, translate: '0 0' }], { duration: 380, delay: i * 45, easing: 'cubic-bezier(.2,.9,.25,1)', fill: 'backwards' }); }
 addEventListener('afterhours:loadstart', e => { const id = e.detail?.id; if (!on() || !id || id === current?.id || to || performance.now() - picked < 1500) return; let t = null; try { t = trackBy(id); } catch {} if (t) expect(performance.now() - dirAt < 1500 ? dir : 1, t); });

 // ---------- the finger ----------
 const go = d => { dir = d; dirAt = performance.now(); if (d > 0) next(); else { if (audio.currentTime > 3) AfterhoursPlayer.seek(0); previous(); } };
 function down(e) { if (!on() || e.button || !e.isPrimary || !current || hold || e.target.closest('button,a,input') || sheet.classList.contains('rm-moving')) return; hold = { id: e.pointerId, x: e.clientX, y: e.clientY, last: [e.clientX, e.timeStamp], v: 0, p0: p, el: e.currentTarget }; }
 function move(e) {
  if (!hold || e.pointerId !== hold.id) return; const dx = e.clientX - hold.x, dy = e.clientY - hold.y;
  if (!hold.on) {
   if (now.classList.contains('pk-scratching') || sheet.classList.contains('rm-moving')) return void (hold = null); if (Math.hypot(dx, dy) < 9) return; if (Math.abs(dx) < Math.abs(dy) * 1.2) return void (hold = null);
   measure(); lay(); hold.on = true; hold.x = e.clientX; hold.p0 = p; cancelAnimationFrame(frame); frame = 0; clearInterval(waiting); to = 0; now.classList.add('dk-held'); try { hold.el.setPointerCapture(e.pointerId); } catch {}
  }
  const dt = e.timeStamp - hold.last[1]; if (dt > 0) hold.v = .6 * hold.v + .4 * (hold.last[0] - e.clientX) / dt * 1000 / step; hold.last = [e.clientX, e.timeStamp];
  let q = hold.p0 + (hold.x - e.clientX) / step; if (q > 0 && !slots.has(1)) q = stretch(q); else if (q < 0 && !slots.has(-1)) q = stretch(q); p = Math.max(-1.04, Math.min(1.04, q));
  const ready = Math.abs(p) > .34; if (ready !== !!hold.ready) { hold.ready = ready; if (ready) tick(); } draw();
 }
 function up(e) {
  if (!hold || e.pointerId !== hold.id) return; const h = hold; hold = null; if (!h.on) return; now.classList.remove('dk-held'); swallow = performance.now();
  v = e.timeStamp - h.last[1] > 90 ? 0 : Math.max(-9, Math.min(9, h.v)); const d = e.type === 'pointerup' ? rest(p, v) : 0, t = d && slots.get(d);
  if (!d || !t) return run(0); const was = current?.id; expect(d); go(d); if (current?.id === was && !loading()) run(0); // “previous” may only have started the song again
 }
 for (const el of [now, deck]) { el.addEventListener('pointerdown', down); el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('dragstart', e => e.preventDefault()); }
 addEventListener('click', e => { if (performance.now() - swallow < 350 && (now.contains(e.target) || deck.contains(e.target))) { swallow = -1e4; e.stopPropagation(); e.preventDefault(); } }, true); // the end of a pull is not a tap
 deck.addEventListener('click', e => { const x = e.target.closest('.dk-s'), at = [...slots].find(s => s[1] === x)?.[0]; if (at) { tick(); go(at < 0 ? -1 : 1); } });

 // ---------- the buttons answer in the direction they go ----------
 const NUDGE = { expandedNext: [{ translate: '0 0' }, { translate: '9px 0' }, { translate: '0 0' }], expandedPrev: [{ translate: '0 0' }, { translate: '-9px 0' }, { translate: '0 0' }], expandedShuffle: [{ rotate: '0deg' }, { rotate: '-16deg' }, { rotate: '12deg' }, { rotate: '0deg' }], expandedRepeat: [{ rotate: '0deg' }, { rotate: '360deg' }], expandedPlay: [{ scale: .55 }, { scale: 1.12 }, { scale: 1 }] };
 NUDGE.next = NUDGE.expandedNext; NUDGE.prev = NUDGE.expandedPrev; NUDGE.play = NUDGE.expandedPlay; NUDGE.shuffle = NUDGE.expandedShuffle; NUDGE.repeat = NUDGE.expandedRepeat;
 addEventListener('click', e => {
  const b = e.target.closest?.('button'), id = b?.id; if (!id) return; if (/^(expandedPrev|prev)$/.test(id)) { dir = -1; dirAt = performance.now(); } else if (/^(expandedNext|next)$/.test(id)) { dir = 1; dirAt = performance.now(); }
  if (NUDGE[id] && moves()) try { b.animate(NUDGE[id], { duration: id.endsWith('epeat') ? 520 : 340, easing: 'cubic-bezier(.3,1.35,.5,1)', pseudoElement: '::before' }); } catch {}
 }, true);
 // a song picked by its cover flies to the player by itself (sleeve.js): the rail stays where it is
 sheet.addEventListener('click', e => { if (e.target.closest?.('.dk-next [data-id],.cx-qrow,.fl-door,#queuePanel [data-id]')) picked = performance.now(); }, true);

 // ---------- what comes next, side by side ----------
 const row = D.createElement('div'); row.className = 'dk-next'; row.setAttribute('role', 'group'); row.setAttribute('aria-label', 'Coming next'); row.hidden = true; sheet.querySelector('.mobile-expanded-controls')?.append(row); let sig = '';
 function strip(d = 0) {
  if (!on()) return; const list = ahead(12), s = list.map(t => t.id + t.title).join(); if (s === sig) return; sig = s; row.hidden = !list.length;
  row.innerHTML = list.map(t => `<button type="button" data-id="${esc(t.id)}" aria-label="Play ${esc(t.title)} by ${esc(t.artist || 'unknown artist')}">${art(t)}<b>${esc(t.title)}</b></button>`).join('');
  if (d > 0 && row.scrollLeft < 40 && moves()) row.animate([{ translate: '104px 0' }, { translate: '0 0' }], { duration: 460, easing: 'cubic-bezier(.2,.95,.25,1)' }); else if (d) row.scrollLeft = 0;
 }
 row.addEventListener('click', e => { const b = e.target.closest('[data-id]'), t = b && trackBy(b.dataset.id); if (!t) return; const i = queue.indexOf(t.id); if (i >= 0) { AfterhoursQueue.take(0, i + 1); persist(); renderQueue(); } tick(); playTrack(t); });

 const fresh = () => { if (!on()) return; measure(); shown = current?.id; if (!hold && !frame && !to) lay(); strip(); };
 let was = false; new MutationObserver(() => { const o = open(); if (o === was) return; was = o; if (o) fresh(); else { cancelAnimationFrame(frame); frame = 0; clearInterval(waiting); hold = null; p = v = to = 0; draw(); deck.replaceChildren(); slots.clear(); } }).observe(sheet, { attributes: true, attributeFilter: ['class'] });
 addEventListener('afterhours:queue', () => setTimeout(fresh)); $('expandedShuffle')?.addEventListener('click', () => setTimeout(fresh)); addEventListener('resize', fresh); small.addEventListener('change', () => { if (!on()) { p = v = to = 0; draw(); } fresh(); });
 G.AfterhoursDeck = Object.freeze({ on, state: () => ({ p, to, moving: !!frame, left: slots.get(-1)?.dataset.dk || null, right: slots.get(1)?.dataset.dk || null }) });
})(typeof window === 'undefined' ? globalThis : window);
