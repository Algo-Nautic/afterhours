'use strict';
// rows.js: a long song list keeps only the rows near the screen in the page. Empty rows above and below stand in for the rest,
// so the scrollbar, jumping and “back to where I was” work as if every row were there. Heights are measured, never assumed:
// phones, desktops and rows with an extra line all differ. app.js paintRows asks this file for lists over MIN rows.
// Rows come and go while you scroll: use `afterhours:rows` or a MutationObserver to add to them, and the list itself to count them.
(function (G) {
 const MIN = 200;
 // Pure: where each row starts. Rows not drawn yet count as `est` high; set() puts in the real height. All steps are log(n).
 function heights(n, est) {
  const odd = new Float64Array(n + 1), own = new Float64Array(n).fill(est); let bit = 1; while (bit * 2 <= n) bit *= 2; // odd: sums of what differs from est
  const top = i => { i = Math.max(0, Math.min(n, i)); let s = i * est; for (let k = i; k > 0; k -= k & -k) s += odd[k]; return s; };
  return {
   n, est, top, get total() { return top(n); }, of: i => own[i],
   set(i, h) { const d = h - own[i]; if (!(h > 0) || Math.abs(d) < .05) return 0; own[i] = h; for (let k = i + 1; k <= n; k += k & -k) odd[k] += d; return d; },
   at(y) { let i = 0, s = 0; for (let b = bit; b; b >>= 1) if (i + b <= n && s + b * est + odd[i + b] <= y) { i += b; s += b * est + odd[i]; } return Math.max(0, Math.min(n - 1, i)); } // the row at height y
  };
 }
 // Pure: how much to keep drawn above and below the screen, more in the direction of travel. A fast flick covers about a screen in 100 ms.
 function pad(view, dir) { const far = Math.max(1400, view * 1.75), near = Math.max(600, view * .75), mid = (far + near) / 2; return dir > 0 ? [near, far] : dir < 0 ? [far, near] : [mid, mid]; }
 // Pure: rows [from, to) to draw when the screen shows y … y + view of the list.
 function range(m, y, view, dir = 0) { if (!m.n) return [0, 0]; const [up, down] = pad(view, dir); return [m.at(y - up), m.at(y + view + down) + 1]; }
 // Pure: are the rows drawn now still enough? Half the margin may be used up first, so not every small scroll changes the page.
 function enough(m, from, to, y, view, dir = 0) { const [up, down] = pad(view, dir), want = [m.at(y - up / 2), m.at(y + view + down / 2) + 1]; return from <= want[0] && to >= want[1]; }
 // Pure: the rows in the page: the range, and rows being held (keyboard focus, a finger, a drag) with their neighbours.
 function picked(from, to, held, n) { const s = new Set(); for (let i = from; i < to; i++) s.add(i); for (const h of held) for (let i = Math.max(0, h - 1); i <= Math.min(n - 1, h + 1); i++) s.add(i); return [...s].sort((a, b) => a - b); }
 const middle = a => a.slice().sort((x, y) => x - y)[a.length >> 1];
 if (typeof module !== 'undefined' && module.exports) module.exports = { MIN, heights, pad, range, enough, picked, middle };
 if (typeof window === 'undefined') return;
 const D = document, box = D.getElementById('rows'), table = box?.closest('table'); if (!box) return;
 const css = D.createElement('style');
 css.textContent = `.rw #rows{overflow-anchor:none}.rw #rows .row{content-visibility:visible}
 #rows>.rw-gap{background:repeating-linear-gradient(to var(--rw-to,bottom),transparent 0 calc(var(--rw-h) - 1px),#8882 calc(var(--rw-h) - 1px) var(--rw-h))}
 #rows>.rw-gap>td{padding:0!important;border:0!important;height:0}
 @media (min-width:721px){.rw{table-layout:fixed}.rw td:nth-child(2),.rw td:nth-child(3){overflow-wrap:anywhere}.rw th:nth-child(1){width:var(--rw-n,67px)}.rw th:nth-child(4){width:77px}.rw th:nth-child(5){width:51px}.rw th:nth-child(6){width:46px}.rw th:nth-child(7){width:81px}.rw.cx-edit th:nth-child(7){width:113px}}@media (min-width:1121px){.rw th:nth-child(3){width:23%}}@media (min-width:1400px){.rw th:nth-child(3){width:29%}}
 @media (max-width:720px){#rows>.rw-gap{display:block}}`; // desktop columns are fixed: sized by the rows drawn, they would move while you scroll
 D.head.append(css);
 let L = null, m = null, from = 0, to = 0, drawn = new Map(), first = null, last = null, seen = null; // seen: the top row on screen and where it sat
 // drift: rows above turned out higher or lower than thought. The rows you look at stay put and the empty space takes the
 // difference; the page is put right when scrolling stops, because moving it earlier would stop an iPhone's glide.
 let drift = 0, lastY = 0, dir = 0, idle = 0, frame = 0, touch = null, drag = null, wide = innerWidth, hold = null; // hold: after a repaint, the row to keep where it was
 const known = new Map(), kind = () => innerWidth, guess = () => known.get(kind()) || (innerWidth <= 720 ? 68 : 57);
 const top = e => e.getBoundingClientRect().top, view = () => innerHeight;
 const gap = () => { const g = D.createElement('tr'); g.className = 'rw-gap'; g.setAttribute('aria-hidden', 'true'); g.innerHTML = /* six: the album column is not always there, and a seventh cell would add one */ '<td colspan="6"></td>'; return g; };
 function build(ids) { // rows for these numbers, as elements
  const t = D.createElement('tbody'); t.innerHTML = ids.map(i => L.row(L.list[i], i)).join('');
  [...t.children].forEach((tr, k) => { tr.setAttribute('aria-rowindex', ids[k] + 2); drawn.set(ids[k], tr); }); // 1 is the heading
 }
 function size() { // the empty rows, from the heights known now
  let end = 0; for (let e = box.firstElementChild; e; e = e.nextElementSibling) {
   if (!e.classList.contains('rw-gap')) { const i = e.ariaRowIndex - 2; if (drawn.get(i) === e) end = i + 1; continue; }
   let next = m.n; for (let x = e.nextElementSibling; x; x = x.nextElementSibling) { const i = x.ariaRowIndex - 2; if (drawn.get(i) === x) { next = i; break; } if (x === last) break; }
   const h = Math.max(0, m.top(next) - m.top(end) + (e === first ? drift : 0)).toFixed(2) + 'px'; if (e.style.height !== h) e.style.height = h;
   if (e === last) break;
  }
 }
 function measure() { // real heights: from the start of a row to the start of what follows it
  const at = []; for (const [i, tr] of drawn) at.push([i, top(tr.nextElementSibling) - top(tr)]);
  if (!at.length || !(at[0][1] > 0)) return false;
  if (!known.has(kind())) { const h = middle(at.map(a => a[1])), was = parseFloat(first.style.height) || 0; known.set(kind(), h); m = heights(m.n, h); for (const [i, x] of at) m.set(i, x); drift = from ? was - m.top(from) : 0; box.style.setProperty('--rw-h', h + 'px'); return 'first'; }
  for (const [i, h] of at) m.set(i, h); return true;
 }
 function held() { const out = []; for (const e of [D.activeElement, touch, drag]) { const tr = e && box.contains(e) && (e.closest ? e : e.parentElement).closest('tr[aria-rowindex]'); /* dragged text is not an element */ if (tr) out.push(tr.ariaRowIndex - 2); } return out.filter(i => drawn.has(i)); }
 function draw(a, b, y) {
  from = a; to = b; const ids = picked(a, b, held(), m.n), keep = new Set(ids), fresh = ids.filter(i => !drawn.has(i));
  for (const [i, tr] of drawn) if (!keep.has(i)) { tr.remove(); drawn.delete(i); }
  for (const g of box.querySelectorAll('.rw-gap')) if (g !== first && g !== last) g.remove();
  build(fresh);
  let at = first.nextSibling, prev = -1; const put = e => { if (e === at) at = at.nextSibling; else box.insertBefore(e, at); }; // rows already there are never moved: that would drop focus
  for (const i of ids) { if (prev >= 0 && i !== prev + 1) put(gap()); put(drawn.get(i)); prev = i; }
  size(); if (fresh.length) dispatchEvent(new CustomEvent('afterhours:rows', { detail: { from: 0 } })); // others add their parts first: those can make a row higher
  const k = Math.max(a, Math.min(b - 1, m.at(y))), was = m.top(k), ok = measure(); if (ok) { if (ok !== 'first') drift -= m.top(k) - was; size(); }
 }
 const scroller = () => { for (let e = table.parentElement; e && e !== D.body; e = e.parentElement) if (e.scrollHeight > e.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(e).overflowY)) return e; return window; };
 function settle() { if (!L || touch || Math.abs(drift) < .5) return; const d = drift, s = scroller(), y = s === window ? scrollY : s.scrollTop; drift = 0; size(); s.scrollTo({ top: y - d, behavior: 'instant' }); } // from the old place: near the end the browser has already moved the page itself
 function update() {
  if (!L) return; const r = box.getBoundingClientRect(); if (!r.width) return; // the list is hidden
  if (innerWidth !== wide) return resized();
  let y = -r.top - drift; if (Math.abs(y - lastY) > 1) dir = y > lastY ? 1 : -1; lastY = y;
  if (!enough(m, from, to, y, view(), dir)) { measure(); y = -r.top - drift; draw(...range(m, y, view(), dir), y); }
  if (drift && (m.top(from) + drift < 0 || !from && -r.top < drift)) { drift = 0; size(); } // at the very top there is no empty space to take it
  y = -box.getBoundingClientRect().top - drift; const i = m.at(y); seen = y > 0 ? { i, off: m.top(i) - y } : null;
 }
 function resized() { // every height changes with the width: measure again and keep the same row at the top
  wide = innerWidth; const s = seen; known.delete(kind()); m = heights(m.n, guess()); drift = 0;
  if (!measure()) return; drift = 0; const y = s ? m.top(s.i) - s.off : -top(box); draw(...range(m, y, view()), y); drift = 0; size();
  const tr = s && drawn.get(s.i); if (tr) scroller().scrollBy({ top: top(tr) - s.off, behavior: 'instant' }); lastY = -top(box);
 }
 const soon = () => { if (!frame) frame = requestAnimationFrame(() => { frame = 0; if (L && drawn.size) { const h = hold, tr = h && drawn.get(h.i); hold = null; measure(); if (tr && box.getClientRects().length) drift -= top(tr) - h.off; size(); } update(); }); };
 function off() { if (!L) return; L = null; drawn = new Map(); first = last = seen = null; table.classList.remove('rw'); table.removeAttribute('aria-rowcount'); table.tHead?.rows[0]?.removeAttribute('aria-rowindex'); }
 // Draws the list and returns true, or returns false for a short list, which app.js draws whole. key: which page this is; reach: the row Back goes to.
 function paint(list, row, tail, key, reach) {
  const n = list.length; if (n <= MIN) { off(); return false; }
  const again = L?.key === key && !reach, space = again ? parseFloat(first.style.height) || 0 : 0; if (!again || m.n !== n || !known.has(kind())) m = heights(n, guess());
  L = { list, row, key }; dir = 0;
  if (again) { const len = to - from; to = Math.min(n, to); from = Math.max(0, Math.min(from, to - len)); }
  else { const y = reach ? m.top(Math.max(0, Math.min(n - 1, reach.i))) - view() / 2 : 0; [from, to] = range(m, y, view()); seen = null; }
  hold = again ? seen : null; drift = again && from ? space - m.top(from) : 0;
  table.classList.add('rw'); table.setAttribute('aria-rowcount', n + 1); table.tHead?.rows[0]?.setAttribute('aria-rowindex', 1); box.style.setProperty('--rw-h', m.est + 'px'); table.style.setProperty('--rw-n', 67 + 9 * Math.max(0, String(n).length - 4) + 'px'); // room for the longest number
  drawn = new Map(); touch = drag = null; const ids = picked(from, to, [], n); build(ids); first = gap(); last = gap(); first.style.setProperty('--rw-to', 'top');
  box.replaceChildren(first, ...ids.map(i => drawn.get(i)), last); if (tail) box.insertAdjacentHTML('beforeend', tail); size(); soon(); return true;
 }
 addEventListener('scroll', e => { if (!L || e.target !== D && !e.target.contains?.(box)) return; hold = null; update(); clearTimeout(idle); idle = setTimeout(settle, 160); }, { passive: true, capture: true });
 addEventListener('resize', () => { if (L) soon(); });
 box.addEventListener('focusin', () => { if (L) soon(); });
 box.addEventListener('dragstart', e => { drag = e.target; }); box.addEventListener('dragend', () => { drag = null; });
 // The row under a finger stays in the page, or the browser would stop telling us about the touch.
 box.addEventListener('touchstart', e => { if (touch && e.touches.length > 1) return; const t = touch = e.target, done = new AbortController(), end = ev => { if ([...ev.touches].some(x => x.target === t)) return; done.abort(); if (touch === t) touch = null; clearTimeout(idle); idle = setTimeout(settle, 160); }; for (const n of ['touchend', 'touchcancel']) t.addEventListener(n, end, { passive: true, signal: done.signal }); }, { passive: true });
 G.AfterhoursRows = Object.freeze({
  paint, on: () => !!L, swap(list, row) { if (L) Object.assign(L, { list, row }); }, // same songs, newer details
  indexOf: tr => L ? drawn.get(tr.ariaRowIndex - 2) === tr ? tr.ariaRowIndex - 2 : -1 : [...box.children].indexOf(tr),
  near: () => { const all = [...box.querySelectorAll('tr[data-id]')]; return L && seen ? all.filter(tr => tr.ariaRowIndex - 2 >= seen.i) : all; } // drawn rows from the top of the screen down
 });
})(typeof window === 'undefined' ? globalThis : window);
