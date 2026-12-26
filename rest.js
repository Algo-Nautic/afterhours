'use strict';
// rest.js: “Rest for a month”. A resting song is left out of everything the app picks by itself (Flow, DJ, shuffle, mixes) until its
// date passes. It still plays when you choose it, and in a list played in order. Everything that picks asks AfterhoursRest.resting(id).
(function (G) {
 const KEY = 'rest-v1';
 // Pure. The map is {song id: the time it comes back}.
 const resting = (map, id, now) => Number(map?.[id]) > now;
 const prune = (map, now) => Object.fromEntries(Object.entries(map && typeof map === 'object' && !Array.isArray(map) ? map : {}).filter(([, until]) => Number(until) > now));
 // The same day next month; the last day of it when there is no such day (31 January → 28 February).
 function monthAfter(now) { const d = new Date(now), day = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + 1); d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate())); return d.getTime(); }
 if (typeof module !== 'undefined' && module.exports) module.exports = { resting, prune, monthAfter };
 if (typeof window === 'undefined') return;
 let map = prune(get(KEY, {}), Date.now());
 const C = () => G.AfterhoursConnect, is = id => resting(map, id, Date.now());
 const when = id => new Date(map[id]).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
 const style = document.createElement('style');
 style.textContent = '.rest-link{display:block;min-height:44px;margin:var(--s4) 0 0;padding:0;border:0;background:none;color:var(--ink-2);font-size:13px;font-weight:600}.rest-link[hidden]{display:none}'
  + '.rest-list{max-height:60vh;overflow-y:auto;margin-top:var(--s3)}.rest-row{display:flex;align-items:center;gap:var(--s3);padding:var(--s2) 0}.rest-row .art{flex:none;width:44px!important;height:44px!important}'
  + '.rest-row span{flex:1;min-width:0}.rest-row b,.rest-row small{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.rest-row b{font-size:var(--t-m)}.rest-row small{font-size:var(--t-s);color:var(--ink-2)}'
  + '.rest-row button{flex:none;min-height:44px;padding:0 var(--s3);border-radius:99px;border:1px solid var(--edge);background:var(--surface-2);color:var(--ink);font-size:13px;font-weight:600}';
 document.head.append(style);
 const link = document.createElement('button'); link.type = 'button'; link.className = 'rest-link'; link.hidden = true; document.getElementById('home')?.append(link);
 let dialog = null;
 const songs = () => Object.keys(map).filter(is).sort((a, b) => map[a] - map[b]).map(trackBy).filter(Boolean);
 function paint() {
  const n = songs().length; link.hidden = !n; link.textContent = '☾ Resting · ' + n + (n === 1 ? ' song ›' : ' songs ›');
  if (dialog?.open) dialog.querySelector('.rest-list').innerHTML = songs().map(t => `<div class="rest-row">${art(t)}<span><b>${esc(t.title)}</b><small>${esc(t.artist || '')} · back ${esc(when(t.id))}</small></span><button type="button" data-rest="${esc(t.id)}" aria-label="Wake up ${esc(t.title)}">Wake up</button></div>`).join('') || '<p class="sub">Nothing is resting.</p>';
 }
 // Flow and the DJ look again, so a pick of theirs that is now resting is replaced.
 function changed() { save(KEY, map); persist(); render(); G.AfterhoursFlow?.refresh?.(); }
 function set(id, until) { if (until) map[id] = until; else delete map[id]; changed(); }
 function toggle(id) {
  const t = trackBy(id), before = map[id], on = !is(id); if (!t) return;
  if (on && autoPicks().has(id)) AfterhoursQueue.unfeed([id]); // only what the app queued by itself; your own picks stay
  set(id, on ? monthAfter(Date.now()) : 0);
  C().notify(on ? '“' + t.title + '” rests until ' + when(id) : '“' + t.title + '” is awake', 'Undo', () => set(id, on ? 0 : before));
 }
 function open() {
  if (!dialog) { dialog = document.createElement('dialog'); dialog.className = 'modal cx-sheet'; dialog.id = 'restDialog'; dialog.setAttribute('aria-labelledby', 'restTitle'); dialog.innerHTML = '<button class="close" type="button" aria-label="Close">✕</button><h2 id="restTitle">Resting</h2><p class="sub">Left out of shuffle, Flow, the DJ and mixes until the date. You can still play them yourself.</p><div class="rest-list"></div>'; document.body.append(dialog); dialog.addEventListener('click', e => { if (e.target === dialog || e.target.closest('.close')) dialog.close() }); }
  dialog.showModal(); paint();
 }
 link.onclick = open;
 // The button in a song’s menu (connect.js draws it) and in the list above.
 const button = id => '<button type="button" data-rest="' + esc(id) + '">' + (is(id) ? '☀ Wake up · rests until ' + esc(when(id)) : '☾ Rest for a month') + '</button>';
 document.addEventListener('click', e => { const b = e.target.closest?.('[data-rest]'); if (!b) return; e.stopPropagation(); b.closest('#trackDialog')?.close(); toggle(b.dataset.rest); }, true);
 G.AfterhoursRest = Object.freeze({ resting: is, stamp: () => Object.keys(map).filter(is).join(), button, open, paint });
})(typeof window === 'undefined' ? globalThis : window);
