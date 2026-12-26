'use strict';
// Swipe a song in a list: right plays it next, left likes it. The row follows the finger and says what will happen;
// letting go early does nothing. The browser keeps up-and-down scrolling to itself (touch-action), so lists stay smooth.
(function (G) {
 const START = 12, NEED = 84, EDGE = 26;
 // Pure: 'wait', 'scroll' (leave it alone) or 'swipe'.
 const intent = (dx, dy) => Math.hypot(dx, dy) < START ? 'wait' : Math.abs(dx) > Math.abs(dy) * 1.6 ? 'swipe' : 'scroll';
 // Moves freely up to the point that counts, then resists.
 const pull = dx => { const a = Math.abs(dx); return Math.sign(dx) * (a <= NEED ? a : NEED + (a - NEED) * .28); };
 const verdict = (dx, fast) => Math.abs(dx) >= NEED || Math.abs(dx) >= NEED * .6 && fast > .55 ? dx > 0 ? 'next' : 'like' : null;
 if (typeof module !== 'undefined' && module.exports) module.exports = { intent, pull, verdict, NEED };
 if (typeof window === 'undefined') return;
 const rows = document.getElementById('rows'); if (!rows) return;
 const css = document.createElement('style');
 css.textContent = `@media (max-width:860px) and (hover:none),(max-width:860px) and (pointer:coarse){#rows tr[data-id]{touch-action:pan-y;position:relative}}
 #rows tr.sw>td{transform:translateX(var(--sw,0px))}#rows tr.sw.sw-back>td{transition:transform .28s cubic-bezier(.22,.9,.24,1)}
 #rows tr.sw::before{content:attr(data-sw);position:absolute;inset:4px 0;display:flex;align-items:center;padding:0 18px;border-radius:14px;font:600 14px/1 'DM Sans',sans-serif;color:var(--accent);background:#c3ef871f;opacity:var(--sw-o,0);pointer-events:none}
 #rows tr.sw.sw-left::before{justify-content:flex-end}#rows tr.sw.sw-on::before{background:var(--accent);color:#14180f}
 @media (prefers-reduced-motion:reduce){#rows tr.sw.sw-back>td{transition:none}}`;
 document.head.append(css);
 let row = null, id = 0, x = 0, y = 0, t0 = 0, dx = 0, on = false, swallow = 0;
 const tick = () => { try { navigator.vibrate?.(8); } catch {} };
 const liked = r => { try { return favorites.has(r.dataset.id); } catch { return false; } };
 function reset(r, back) { if (!r) return; r.classList.toggle('sw-back', back); r.style.setProperty('--sw', '0px'); r.style.setProperty('--sw-o', '0'); setTimeout(() => { if (r === row) return; r.classList.remove('sw', 'sw-back', 'sw-left', 'sw-on'); r.style.removeProperty('--sw'); r.style.removeProperty('--sw-o'); delete r.dataset.sw; }, back ? 300 : 0); }
 rows.addEventListener('pointerdown', e => {
  const r = e.target.closest('tr[data-id]'); if (row || !r || e.pointerType === 'mouse' || !e.isPrimary || document.body.classList.contains('cx-selecting') || e.clientX < EDGE || e.clientX > innerWidth - EDGE) return; // the edges belong to Safari's back and forward
  row = r; id = e.pointerId; x = e.clientX; y = e.clientY; t0 = e.timeStamp; dx = 0; on = false;
 }, { passive: true });
 rows.addEventListener('pointermove', e => {
  if (!row || e.pointerId !== id) return; dx = e.clientX - x;
  if (!on) { const i = intent(dx, e.clientY - y); if (i === 'wait') return; if (i === 'scroll') { row = null; return; } on = true; row.classList.remove('sw-back'); row.classList.add('sw'); try { row.setPointerCapture(id); } catch {} }
  const past = Math.abs(dx) >= NEED; if (past !== row.classList.contains('sw-on')) { row.classList.toggle('sw-on', past); if (past) tick(); }
  row.classList.toggle('sw-left', dx < 0); row.dataset.sw = dx > 0 ? '⏭  Play next' : liked(row) ? '♡  Unlike' : '♥  Like';
  row.style.setProperty('--sw', pull(dx).toFixed(1) + 'px'); row.style.setProperty('--sw-o', Math.min(1, Math.abs(dx) / 48).toFixed(2));
 }, { passive: true });
 function finish(e) {
  if (!row || e.pointerId !== id) return; const r = row, act = on && e.type === 'pointerup' ? verdict(dx, Math.abs(dx) / Math.max(1, e.timeStamp - t0)) : null; row = null;
  if (on) { swallow = performance.now(); reset(r, true); } on = false; if (!act) return;
  let t = null; try { t = trackBy(r.dataset.id); } catch {} if (!t) return;
  if (act === 'like') { fav(t); toast(favorites.has(t.id) ? 'Liked “' + t.title + '”' : 'Removed from favorites'); } else if (playable(t)) G.AfterhoursConnect.playNext(t); else toast('Not available yet');
 }
 for (const n of ['pointerup', 'pointercancel']) rows.addEventListener(n, finish, { passive: true });
 // The tap that ends a swipe must not also play the song.
 addEventListener('click', e => { if (performance.now() - swallow < 350 && rows.contains(e.target)) { swallow = 0; e.preventDefault(); e.stopPropagation(); } }, true);
})(typeof window === 'undefined' ? globalThis : window);
