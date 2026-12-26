'use strict';
// topsongs.js: “Your top songs” on an artist page, by how often you really played them. Hidden until there is something to show.
(function (G) {
 // Pure. plays: the journal's {key: {count, last}}. Two copies of one recording count once.
 function top(list, plays, keyOf, n = 5) {
  const seen = new Set();
  return list.map(t => ({ t, k: keyOf(t) })).filter(x => (plays?.[x.k]?.count || 0) > 0 && !seen.has(x.k) && seen.add(x.k))
   .sort((a, b) => plays[b.k].count - plays[a.k].count || (plays[b.k].last || 0) - (plays[a.k].last || 0)).slice(0, n).map(x => ({ t: x.t, count: plays[x.k].count }));
 }
 if (typeof module !== 'undefined' && module.exports) module.exports = { top };
 if (typeof window === 'undefined') return;
 const lib = document.getElementById('libraryListing'); if (!lib) return;
 const style = document.createElement('style');
 style.textContent = '.top-songs{margin:0 0 var(--s5)}.top-songs[hidden]{display:none}.top-songs h2{font-size:20px;margin:0 0 var(--s2)}'
  + '.top-songs button{display:flex;align-items:center;gap:var(--s3);width:100%;min-height:56px;padding:var(--s1) 0;border:0;background:none;text-align:left;color:inherit}'
  + '.top-songs i{flex:none;width:16px;font-style:normal;color:var(--ink-2);font-size:var(--t-m)}.top-songs .art{flex:none;width:44px!important;height:44px!important}'
  + '.top-songs b{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:var(--t-m)}.top-songs small{flex:none;color:var(--ink-2);font-size:var(--t-s)}';
 document.head.append(style);
 const box = document.createElement('section'); box.className = 'top-songs'; box.hidden = true; box.setAttribute('aria-label', 'Your top songs');
 lib.querySelector('.section-head')?.before(box);
 const C = () => G.AfterhoursConnect;
 function paint() {
  const head = lib.querySelector('.section-head'); if (head && box.nextElementSibling !== head) head.before(box); // below the page’s title, which is made later
  const a = G.AfterhoursTasteAdapter, on = view.startsWith('artist:') && !document.getElementById('search').value.trim() && !document.body.classList.contains('cx-selecting');
  const rows = on && a ? top(C().viewList(view).filter(playable), a.journal()?.tracks, a.key) : [];
  box.hidden = !rows.length;
  box.innerHTML = rows.length ? '<h2>Your top songs</h2>' + rows.map(({ t, count }, i) => `<button type="button" data-top="${esc(t.id)}" aria-label="Play ${esc(t.title)}, played ${count} ${count === 1 ? 'time' : 'times'}"><i>${i + 1}</i>${art(t)}<b>${esc(t.title)}</b><small>${count} ${count === 1 ? 'play' : 'plays'}</small></button>`).join('') : '';
 }
 box.addEventListener('click', e => {
  const t = trackBy(e.target.closest('[data-top]')?.dataset.top); if (!t) return;
  C().setContext(view, C().viewList(view).map(x => x.id)); playTrack(t);
 });
 G.AfterhoursTopSongs = Object.freeze({ paint });
})(typeof window === 'undefined' ? globalThis : window);
