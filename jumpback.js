'use strict';
// jumpback.js: “Jump back in” on Home. The playlists, albums and artists you last played from, each at the song you left.
(function (G) {
 const MAX = 12, KEY = 'jump-back-v1', fits = v => /^(pl|album|artist):./.test(v) || v === 'favorites';
 // Pure: newest first, one entry per place. A place keeps its last song until another one starts there.
 function remember(list, v, id, at) { return fits(v || '') && id ? [{ v, id, at }, ...list.filter(x => x.v !== v)].slice(0, MAX) : list; }
 // Pure: a short list is filled up with the albums you last heard, newest first. songs: [{id,album,key}], events: newest first.
 function albums(list, events, songs, want = 6) {
  const by = new Map(songs.map(t => [t.key, t])), had = new Set(list.map(x => x.v)), out = [];
  for (const e of events || []) { if (list.length + out.length >= want) break; const t = by.get(e.trackKey), v = t?.album && 'album:' + t.album; if (v && !had.has(v)) { had.add(v); out.push({ v, id: t.id, at: e.startedAt || 0 }); } }
  return [...list, ...out];
 }
 if (typeof module !== 'undefined' && module.exports) module.exports = { remember, albums };
 if (typeof window === 'undefined') return;
 const home = document.getElementById('experienceHome'); if (!home) return;
 let list = []; try { list = JSON.parse(localStorage.getItem('afterhours:' + KEY)) || []; } catch {} if (!Array.isArray(list)) list = [];
 const box = document.createElement('section'); box.className = 'jb'; box.hidden = true; box.setAttribute('aria-label', 'Jump back in'); box.innerHTML = '<h2>Jump back in</h2><div class="jb-row"></div>'; home.prepend(box);
 const C = () => G.AfterhoursConnect, kind = v => v.startsWith('pl:') ? 'Playlist' : v.startsWith('album:') ? 'Album' : v.startsWith('artist:') ? 'Artist' : 'Your songs';
 const songsOf = v => v === 'favorites' ? tracks.filter(t => favorites.has(t.id)) : v.startsWith('pl:') ? (playlists.find(p => p.id === v.slice(3))?.ids || []).map(trackBy).filter(Boolean) : C()?.viewList(v) || [];
 const nameOf = v => v === 'favorites' ? 'Favorites' : v.startsWith('pl:') ? playlists.find(p => p.id === v.slice(3))?.name : v.slice(v.indexOf(':') + 1);
 let sig = '', heard = [], heardOf = '';
 const own = () => { const a = G.AfterhoursTasteAdapter, ev = a?.journal()?.events || [], of = ev.length + ':' + (ev[0]?.id || '') + ':' + tracks.length + ':' + requestedRows.length + ':' + list.length + (list[0]?.v || ''); if (of !== heardOf) { heardOf = of; heard = !a || list.length > 5 ? [] : albums(list, ev, a.library().filter(t => !t.demo).map(t => ({ id: t.id, album: t.album, key: a.key(t) }))).slice(list.length); } return heard; };
 function paint() {
  const on = view === 'home', now = C()?.context()?.v, items = !on ? [] : [...list, ...own()].map(x => ({ ...x, name: nameOf(x.v), t: trackBy(x.id) })).filter(x => x.name && x.t && playable(x.t) && !(x.v === now && current)).slice(0, 8);
  if (!on) return; const s = JSON.stringify(items.map(x => [x.v, x.id, x.name, x.t.title])); if (s === sig) return; sig = s; box.hidden = !items.length;
  box.querySelector('.jb-row').innerHTML = items.map(x => `<div class="jb-card"><button type="button" class="jb-open" data-jb="${esc(x.v)}" aria-label="Open ${esc(x.name)}">${art(x.t)}<b>${esc(x.name)}</b><small>${kind(x.v)} · ${esc(x.t.title)}</small></button><button type="button" class="jb-play" data-jb-play="${esc(x.v)}" aria-label="Continue ${esc(x.name)} with ${esc(x.t.title)}"><span aria-hidden="true">▶</span></button></div>`).join('');
 }
 box.addEventListener('click', e => {
  const open = e.target.closest('[data-jb]'), go = e.target.closest('[data-jb-play]'); if (open) return C().go(open.dataset.jb); if (!go) return;
  const v = go.dataset.jbPlay, x = [...list, ...own()].find(y => y.v === v), t = x && trackBy(x.id), all = songsOf(v).filter(playable); if (!t) return;
  C().setContext(v, (all.includes(t) ? all : [t, ...all]).map(y => y.id)); playTrack(t);
 });
 const songOn = () => { const v = C()?.context()?.v, next = remember(list, v, current?.id, Date.now()); if (next === list || list[0]?.v === v && list[0].id === current?.id) return; list = next; save(KEY, list); paint(); };
 document.getElementById('audio').addEventListener('playing', () => { try { if (current && C()?.context()?.ids.includes(current.id)) songOn(); } catch {} });
 G.AfterhoursJumpBack = Object.freeze({ paint });
})(typeof window === 'undefined' ? globalThis : window);
