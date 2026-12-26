'use strict';
// Reorder “Up next” with a finger, a mouse or the arrow keys, by the grip at the end of each row. The grip alone takes the
// touch, so scrolling, tapping and swiping the sheet away stay as they were.
(function (G) {
 // Pure: the place nearest to the held row, given each row's middle in list coordinates. A tie leaves it where it is.
 const slot = (mids, from, y) => mids.reduce((to, m, i) => Math.abs(m - y) < Math.abs(mids[to] - y) ? i : to, from);
 // Pure: how fast the list scrolls when the finger is near its edge, in pixels per frame.
 const crawl = (y, top, bottom, zone = 72) => y < top + zone ? -Math.ceil(Math.min(1, (top + zone - y) / zone) * 14) : y > bottom - zone ? Math.ceil(Math.min(1, (y - bottom + zone) / zone) * 14) : 0;
 if (typeof module !== 'undefined' && module.exports) module.exports = { slot, crawl };
 if (typeof window === 'undefined') return;
 const panel = document.getElementById('queuePanel'); if (!panel) return;
 let h = null;
 const buzz = () => { try { navigator.vibrate?.(8); } catch {} }, rowsOf = () => [...panel.querySelectorAll('.cx-qrow[data-qi]')];
 const scroller = el => { for (let n = el.parentElement; n; n = n.parentElement) if (n.scrollHeight > n.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(n).overflowY)) return n; return null; }; // nothing scrolls: never move the page behind
 function place() {
  const by = h.y - h.y0 + (h.box ? h.box.scrollTop - h.s0 : 0), to = slot(h.mids, h.at, h.mids[h.at] + by); h.row.style.transform = `translateY(${by}px)`;
  if (to === h.to) return; h.to = to; buzz();
  h.rows.forEach((r, i) => { if (r !== h.row) r.style.transform = i > h.at && i <= to ? `translateY(${h.mids[i - 1] - h.mids[i]}px)` : i < h.at && i >= to ? `translateY(${h.mids[i + 1] - h.mids[i]}px)` : ''; });
 }
 function frame() {
  if (!h) return; if (!h.row.isConnected) return end(false); // the queue changed under the finger
  const b = h.box?.getBoundingClientRect(), v = b && h.moved && crawl(h.y, Math.max(0, b.top), Math.min(innerHeight, b.bottom));
  if (v) { const was = h.box.scrollTop; h.box.scrollTop = Math.max(0, Math.min(h.max, was + v)); if (h.box.scrollTop !== was) place(); } h.raf = requestAnimationFrame(frame);
 }
 function end(keep) {
  const d = h; if (!d) return; h = null; cancelAnimationFrame(d.raf); panel.classList.remove('ro-on');
  for (const r of d.rows) { r.style.transform = ''; r.classList.remove('ro-held'); }
  if (keep && d.to !== d.at && d.row.isConnected && queue[d.from] === d.id) AfterhoursQueue.move(d.from, +d.rows[d.to].dataset.qi);
 }
 panel.addEventListener('pointerdown', e => {
  const g = e.target.closest('.cx-grip'), row = g?.closest('.cx-qrow[data-qi]'); if (!row || h || !e.isPrimary || e.button) return; e.preventDefault();
  const box = scroller(row), rows = rowsOf(), at = rows.indexOf(row), mids = rows.map(r => { const q = r.getBoundingClientRect(); return q.top + q.height / 2; });
  h = { id: queue[+row.dataset.qi], from: +row.dataset.qi, pid: e.pointerId, row, rows, at, to: at, mids, box, s0: box?.scrollTop, max: box && box.scrollHeight - box.clientHeight, moved: false, y0: e.clientY, y: e.clientY, raf: 0 };
  panel.classList.add('ro-on'); row.classList.add('ro-held'); buzz(); h.raf = requestAnimationFrame(frame);
 });
 addEventListener('pointermove', e => { if (h && e.pointerId === h.pid) { h.y = e.clientY; if (h.moved ||= Math.abs(h.y - h.y0) > 6) place(); } }, { passive: true });
 addEventListener('pointerup', e => { if (h && e.pointerId === h.pid) end(true); });
 addEventListener('pointercancel', e => { if (h && e.pointerId === h.pid) end(false); });
 addEventListener('keydown', e => { if (h && e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); end(false); } }, true);
 // Now Playing closes when it is pulled down; not while a song is being moved.
 for (const n of ['touchstart', 'touchmove']) panel.addEventListener(n, e => { if (e.target.closest?.('.cx-grip')) e.stopPropagation(); }, { passive: true });
 // The mouse can still drag a whole row, but the grip must not start that drag as well; a tap on the grip plays nothing.
 panel.addEventListener('dragstart', e => { if (h) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
 panel.addEventListener('click', e => { if (e.target.closest('.cx-grip')) e.stopImmediatePropagation(); }, true);
 panel.addEventListener('keydown', e => {
  const g = e.target.closest?.('.cx-grip'), row = g?.closest('.cx-qrow[data-qi]'), step = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0; if (!row || !step) return; e.preventDefault(); e.stopPropagation();
  const rows = rowsOf(), to = rows.indexOf(row) + step; if (!rows[to]) return; AfterhoursQueue.move(+row.dataset.qi, +rows[to].dataset.qi);
  setTimeout(() => rowsOf()[to]?.querySelector('.cx-grip')?.focus(), 0);
 });
})(typeof window === 'undefined' ? globalThis : window);
