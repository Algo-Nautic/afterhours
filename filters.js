'use strict';
// filters.js: narrows any song list to what is on this device, what you love, or what you have not heard. The list you see is the
// list that plays. Also marks songs that play without a connection. Filters last until you leave the page they were set on.
(function (G) {
 const KINDS = { saved: 'On this device', loved: 'Loved', fresh: 'Not heard yet' };
 // Pure. on: chosen kinds; is: {saved, loved, heard} functions of a track. Several filters must all be true.
 function narrow(list, on, is) { return on.size ? list.filter(t => (!on.has('saved') || is.saved(t)) && (!on.has('loved') || is.loved(t)) && (!on.has('fresh') || !is.heard(t))) : list; }
 if (typeof module !== 'undefined' && module.exports) module.exports = { narrow };
 if (typeof window === 'undefined') return;
 const on = new Set(); let where = null;
 const saved = t => !t.vault || !!G.AfterhoursVault?.cached(t.vault).full, plays = () => { const a = G.AfterhoursTasteAdapter, j = a?.journal?.().tracks || {}; return t => (j[a?.key(t)]?.count || 0) > 0; };
 const fits = v => v === 'all' || v === 'requestAll' || v === 'available' || v === 'favorites' || /^(pl|artist|album):/.test(v);
 const is = () => ({ saved, loved: t => favorites.has(t.id), heard: plays() });
 const bar = document.createElement('div'); bar.className = 'fi-bar'; bar.setAttribute('role', 'group'); bar.setAttribute('aria-label', 'Show only');
 bar.innerHTML = Object.entries(KINDS).map(([k, l]) => `<button type="button" data-fi="${k}" aria-pressed="false">${l}</button>`).join('');
 document.querySelector('#libraryListing .table')?.before(bar);
 bar.onclick = e => { const k = e.target.closest('[data-fi]')?.dataset.fi; if (!k) return; on.has(k) ? on.delete(k) : on.add(k); render(); };
 function apply(list, v, q) {
  if (v !== where) { where = v; on.clear(); }
  const show = fits(v) && !q; bar.hidden = !show || !list.length; for (const b of bar.children) b.setAttribute('aria-pressed', String(on.has(b.dataset.fi)));
  return show ? narrow(list, on, is()) : list;
 }
 // Only rows on screen are asked, so the size of the library does not matter.
 const seen = new IntersectionObserver(es => { for (const e of es) if (e.isIntersecting) { seen.unobserve(e.target); mark(e.target); } }, { rootMargin: '300px' });
 function mark(r) { let t = null; try { t = trackBy(r.dataset.id); } catch {} const here = !!t?.vault && saved(t), sub = r.querySelector('.track .sub'); r.classList.toggle('fi-here', here); if (here && sub && !sub.querySelector('.fi-dot')) sub.insertAdjacentHTML('afterbegin', '<span class="fi-dot" role="img" aria-label="On this device, " title="Plays without a connection">↓</span>'); }
 const rows = document.getElementById('rows'); if (rows) { const look = () => rows.querySelectorAll('tr[data-id]:not([data-fi-seen])').forEach(r => { r.dataset.fiSeen = '1'; seen.observe(r); }); new MutationObserver(look).observe(rows, { childList: true }); look(); }
 G.AfterhoursFilters = Object.freeze({ apply, clear() { on.clear(); }, active: () => [...on] });
})(typeof window === 'undefined' ? globalThis : window);
