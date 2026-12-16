'use strict';
// Afterhours Connect (Claude-owned): ties songs, playlists, artists, albums, the queue and Now Playing
// into one connected flow. Every song leads to its artist, album, playlists and queue; playback keeps
// following the list it was started from; every destructive action can be undone.
// Hooks in app.js: AfterhoursConnect.render/now/queue/viewList/title/source (all optional).
(() => {
 const $c = id => document.getElementById(id);
 const el = (tag, cls, html) => { const n = document.createElement(tag); if (cls) n.className = cls; if (html != null) n.innerHTML = html; return n };
 const SPLIT = /\s*(?:,|;|\bfeat\.?|\bft\.|\bfeaturing\b)\s*/i;
 const artistsOf = s => String(s ?? '').split(SPLIT).map(x => x.trim()).filter(Boolean);
 const LABELS = { home: 'Your collection', all: 'All tracks', requestAll: 'Your library', available: 'Available tracks', lossless: 'FLAC tracks', unavailable: 'Not available yet', favorites: 'Favorites', recent: 'Recently played', studio: 'For you' };
 let ctx = null, ready = false, dragId = null, dragQueue = null, toastTimer = null;

 // ---------- data ----------
 function pool() { const seen = new Set(), out = []; for (const t of [...tracks, ...requestedRows]) if (t && !seen.has(t.id)) { seen.add(t.id); out.push(t) } return out }
 const byPlayable = (a, b) => Number(playable(b)) - Number(playable(a));
 function viewList(v) {
  if (v.startsWith('artist:')) { const k = norm(v.slice(7)); return pool().filter(t => artistsOf(t.artist).some(a => norm(a) === k)).sort((a, b) => byPlayable(a, b) || String(a.album).localeCompare(String(b.album))) }
  if (v.startsWith('album:')) { const k = norm(v.slice(6)); return pool().filter(t => norm(t.album) === k).sort(byPlayable) }
  return null;
 }
 function title(v) { return v.startsWith('artist:') ? v.slice(7) : v.startsWith('album:') ? v.slice(6) : null }
 function label(v) { if (!v) return 'Your library'; if (v.startsWith('pl:')) return playlists.find(p => p.id === v.slice(3))?.name || 'Playlist'; return title(v) || LABELS[v] || 'Your library' }
 const kind = v => v.startsWith('pl:') ? 'pl' : v.startsWith('artist:') ? 'artist' : v.startsWith('album:') ? 'album' : v;
 const playlistOf = v => v?.startsWith('pl:') ? playlists.find(p => p.id === v.slice(3)) : null;
 const query = () => $c('search').value.trim();
 function minutes(list) { const s = list.reduce((n, t) => n + (Number.isFinite(+t.duration) ? +t.duration : 0), 0); if (!s) return ''; const m = Math.round(s / 60); return m >= 60 ? Math.floor(m / 60) + ' hr ' + (m % 60) + ' min' : Math.max(1, m) + ' min' }
 const songs = n => n + (n === 1 ? ' song' : ' songs');

 // ---------- navigation & playback context ----------
 function go(v) {
  if (v.startsWith('pl:') && !playlistOf(v)) v = 'home';
  view = v; $c('search').value = ''; if ($c('right')?.classList.contains('mobile-open')) { $c('closeRight')?.click(); $c('right')?.classList.remove('mobile-open') } if (document.body.classList.contains('drawer-screen-open')) $c('closeLibraryDrawer')?.click();
  render(); const m = document.querySelector('.main'); m?.scrollTo?.({ top: 0, behavior: 'smooth' }); window.scrollTo({ top: 0, behavior: 'smooth' });
 }
 function setContext(v, ids, q = '') { ctx = { v, ids: ids.slice(), q, label: q ? 'Search “' + q + '”' : label(v) }; paintFrom() }
 function source() {
  if (!ctx) return null;
  const pl = !ctx.q && playlistOf(ctx.v);
  const a = (pl ? pl.ids : ctx.ids).map(trackBy).filter(Boolean);
  return current && a.some(t => t.id === current.id) ? a : null;
 }
 function playList(list, v, { shuffle = false, startAt = null } = {}) {
  const ok = list.filter(playable); if (!ok.length) return notify('Nothing playable here yet');
  setContext(v, list.map(t => t.id));
  if (shuffle !== null) { settings.shuffle = !!shuffle; persist() }
  playTrack(startAt || (shuffle ? ok[Math.floor(Math.random() * ok.length)] : ok[0]));
 }

 // ---------- toast with action ----------
 function notify(msg, action, run) {
  let t = $c('cxToast'); if (!t) { t = el('div', 'cx-toast'); t.id = 'cxToast'; t.setAttribute('role', 'status'); document.body.append(t) }
  t.innerHTML = '<span></span>' + (action ? '<button type="button"></button>' : '');
  t.querySelector('span').textContent = msg;
  if (action) { const b = t.querySelector('button'); b.textContent = action; b.onclick = () => { t.classList.remove('show'); run() } }
  t.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), action ? 5500 : 3000);
 }
 function pulseQueue() { const q = $c('queueTab'); if (!q) return; q.classList.remove('cx-pulse'); void q.offsetWidth; q.classList.add('cx-pulse') }

 // ---------- shared actions ----------
 function playNext(t) { queue.unshift(t.id); persist(); renderQueue(); pulseQueue(); notify('“' + t.title + '” plays next', 'Undo', () => { const i = queue.indexOf(t.id); if (i >= 0) queue.splice(i, 1); persist(); renderQueue() }) }
 function addQueue(ids, what) { const add = ids.filter(id => playable(trackBy(id))); if (!add.length) return notify('Nothing playable to queue'); const before = queue.length; queue.push(...add); persist(); renderQueue(); pulseQueue(); notify(what + ' added to queue', 'Undo', () => { queue.splice(before, add.length); persist(); renderQueue() }) }
 function addToPlaylist(p, ids) { const fresh = ids.filter(id => !p.ids.includes(id)); if (!fresh.length) return notify('Already in ' + p.name, 'Open', () => go('pl:' + p.id)); p.ids.push(...fresh); persist(); render(); notify((fresh.length === 1 ? 'Added to ' : songs(fresh.length) + ' added to ') + p.name, 'Open', () => go('pl:' + p.id)) }
 function removeFromPlaylist(p, id) { const i = p.ids.indexOf(id); if (i < 0) return; p.ids.splice(i, 1); persist(); render(); notify('Removed from ' + p.name, 'Undo', () => { p.ids.splice(i, 0, id); persist(); render() }) }
 function newPlaylist(name, ids = []) { name = String(name || '').trim().slice(0, 60); if (!name) return null; const p = { id: crypto.randomUUID(), name, ids: [...new Set(ids)] }; playlists.push(p); persist(); render(); return p }
 function deletePlaylist(p) {
  const i = playlists.indexOf(p); if (i < 0) return; playlists.splice(i, 1); persist(); if (view === 'pl:' + p.id) go('home'); else render();
  notify('Deleted “' + p.name + '”', 'Undo', () => { playlists.splice(i, 0, p); persist(); go('pl:' + p.id) });
 }
 function openTrack(t) { if (!t) return; chosen = t; $c('trackDialogTitle').textContent = t.title; window.AfterhoursExperience?.track?.(t); const d = $c('trackDialog'); if (!d.open) d.showModal(); else paintSheet() }

 // ---------- links (artist / album) ----------
 function artistLinks(name) { return artistsOf(name).map(a => '<button type="button" class="cx-link" data-go="artist:' + esc(a) + '">' + esc(a) + '</button>').join('<span class="cx-sep">, </span>') || esc(name) }
 const albumLink = a => a ? '<button type="button" class="cx-link" data-go="album:' + esc(a) + '">' + esc(a) + '</button>' : '';
 document.addEventListener('click', e => {
  const g = e.target.closest('[data-go]'); if (!g) return; const inner = e.target.closest('[data-cx]'); if (inner && g.contains(inner) && inner !== g) return;
  e.preventDefault(); e.stopPropagation(); g.closest('dialog')?.close(); go(g.dataset.go);
 }, true);

 // ---------- render hook (library, header, sidebar, home) ----------
 function decorateRows() {
  const pl = playlistOf(view);
  for (const tr of $c('rows').querySelectorAll('tr[data-id]')) {
   const t = trackBy(tr.dataset.id); if (!t) continue;
   tr.draggable = true;
   const sub = tr.querySelector('.track .sub'); if (sub && !view.startsWith('artist:')) sub.innerHTML = artistLinks(t.artist);
   const al = tr.querySelector('.album-col'); if (al && t.album && !view.startsWith('album:')) al.innerHTML = albumLink(t.album);
   if (pl) { const last = tr.lastElementChild; if (last && !last.querySelector('.cx-remove')) last.insertAdjacentHTML('afterbegin', '<button type="button" class="cx-remove" data-cx="remove" title="Remove from playlist" aria-label="Remove ' + esc(t.title) + ' from playlist">−</button>') }
  }
 }
 function mosaic(list) { const seen = new Set(), pick = []; for (const t of list) { const k = norm(t.album) || t.id; if (!seen.has(k)) { seen.add(k); pick.push(t) } if (pick.length === 4) break } if (!pick.length) return '<div class="cx-mosaic cx-mosaic-empty">♫</div>'; return '<div class="cx-mosaic n' + pick.length + '">' + pick.map(art).join('') + '</div>' }
 function header() {
  const q = query(), k = kind(view), show = !q && ['pl', 'artist', 'album', 'favorites', 'recent'].includes(k);
  let box = $c('cxHeader'); const lib = $c('libraryListing');
  if (!box) { box = el('section', 'cx-header'); box.id = 'cxHeader'; lib.querySelector('.section-head')?.before(box) }
  lib.classList.toggle('cx-has-header', show); box.hidden = !show; if (!show) return;
  const list = window.list(), ok = list.filter(playable), pl = playlistOf(view);
  const kicker = { pl: 'Playlist', artist: 'Artist', album: 'Album', favorites: 'Collection', recent: 'History' }[k];
  const by = k === 'album' && list[0] ? '<span>' + artistLinks(list[0].artist) + '</span>' : '';
  const meta = [songs(list.length), minutes(list), ok.length < list.length ? ok.length + ' playable' : ''].filter(Boolean).join(' · ');
  box.innerHTML = mosaic(list) + '<div class="cx-head-copy"><span class="cx-kicker">' + kicker + '</span><h1 class="cx-title">' + esc(label(view)) + '</h1><div class="cx-meta">' + by + '<span>' + esc(meta) + '</span></div><div class="cx-actions">'
   + '<button type="button" class="green" data-h="play"' + (ok.length ? '' : ' disabled') + '>▶ Play</button><button type="button" data-h="shuffle"' + (ok.length > 1 ? '' : ' disabled') + '>⤨ Shuffle</button><button type="button" data-h="queue"' + (ok.length ? '' : ' disabled') + '>＋ Queue</button>'
   + (pl ? '<button type="button" data-h="rename">✎ Rename</button><button type="button" data-h="delete" class="cx-danger">Delete</button>' : '')
   + (k !== 'pl' && ok.length ? '<button type="button" data-h="save">♡ Save as playlist</button>' : '') + '</div></div>';
 }
 function pivots() {
  const q = query(); let box = $c('cxPivots'); const lib = $c('libraryListing');
  if (!box) { box = el('div', 'cx-pivots'); box.id = 'cxPivots'; lib.querySelector('.section-head')?.before(box) }
  if (!q) { box.hidden = true; return }
  const n = norm(q), arts = new Map(), albs = new Map();
  for (const t of pool()) { for (const a of artistsOf(t.artist)) if (norm(a).includes(n) && !arts.has(norm(a))) arts.set(norm(a), a); if (t.album && norm(t.album).includes(n) && !albs.has(norm(t.album))) albs.set(norm(t.album), t.album) }
  const pls = playlists.filter(p => norm(p.name).includes(n));
  const chips = [...[...arts.values()].slice(0, 4).map(a => '<button type="button" data-go="artist:' + esc(a) + '"><small>Artist</small>' + esc(a) + '</button>'), ...[...albs.values()].slice(0, 4).map(a => '<button type="button" data-go="album:' + esc(a) + '"><small>Album</small>' + esc(a) + '</button>'), ...pls.slice(0, 3).map(p => '<button type="button" data-go="pl:' + esc(p.id) + '"><small>Playlist</small>' + esc(p.name) + '</button>')];
  box.hidden = !chips.length; box.innerHTML = chips.join('');
 }
 function emptyState() {
  const e = $c('empty'); if (!e) return; const q = query(), pl = playlistOf(view);
  if (pl && !q) e.innerHTML = '<strong>This playlist is empty.</strong><span>Use ··· → Add to playlist on any song, or drag songs onto “' + esc(pl.name) + '” in the sidebar.</span><button type="button" class="green" data-go="' + (requestedRows.length ? 'requestAll' : 'all') + '">Browse your library</button>';
  else if (view === 'favorites' && !q) e.innerHTML = '<strong>No favorites yet.</strong><span>Tap ♡ on any song and it lands here.</span><button type="button" data-go="' + (requestedRows.length ? 'requestAll' : 'all') + '">Browse your library</button>';
  else if (q) e.innerHTML = '<strong>No songs match “' + esc(q) + '”.</strong><span>Try an artist or album name, or ask in your own words.</span><button type="button" data-cx="ask">✦ Ask about “' + esc(q) + '”</button>';
  else e.textContent = 'Nothing here yet. Add your music or try a different search.';
 }
 function sidebar() {
  const nav = $c('playlistNav'); if (!nav) return;
  for (const b of nav.querySelectorAll('[data-view^="pl:"]')) { const p = playlistOf(b.dataset.view); if (p && !b.querySelector('.cx-count')) b.insertAdjacentHTML('beforeend', '<small class="cx-count">' + p.ids.length + '</small>'); const playing = ctx && ctx.v === b.dataset.view && current && !audio.paused; b.classList.toggle('cx-playing', !!playing) }
 }
 function shelf() {
  const home = $c('home'); if (!home) return; let box = $c('cxShelf');
  if (!box) { box = el('section', 'cx-shelf'); box.id = 'cxShelf'; ($c('experienceHome') || home.querySelector('.hero'))?.after(box) }
  const tiles = playlists.map(p => { const list = p.ids.map(trackBy).filter(Boolean); return '<div class="cx-tile" role="button" tabindex="0" data-go="pl:' + esc(p.id) + '">' + mosaic(list) + '<strong>' + esc(p.name) + '</strong><small>' + songs(list.length) + '</small><button type="button" class="cx-tile-play" data-cx="play-pl" data-pl="' + esc(p.id) + '" aria-label="Play ' + esc(p.name) + '"' + (list.some(playable) ? '' : ' hidden') + '>▶</button></div>' });
  tiles.push('<button type="button" class="cx-tile cx-tile-new" data-cx="new-pl"><div class="cx-mosaic cx-mosaic-empty">＋</div><strong>' + (playlists.length ? 'New playlist' : 'Start a playlist') + '</strong><small>' + (playlists.length ? 'Collect songs for any mood' : 'Your first one takes a second') + '</small></button>');
  box.innerHTML = '<div class="experience-section-head"><div><h2>Your playlists</h2><p>' + (playlists.length ? 'Pick up where you left off.' : 'Gather the songs you return to.') + '</p></div>' + (playlists.length ? '<button type="button" data-cx="new-pl">＋ New</button>' : '') + '</div><div class="cx-shelf-row">' + tiles.join('') + '</div>';
 }
 function onRender() { if (!ready) return; try { decorateRows(); header(); pivots(); emptyState(); sidebar(); shelf() } catch (e) { console.warn('connect render', e) } }

 // ---------- header / page actions ----------
 document.addEventListener('click', e => {
  const h = e.target.closest('[data-h]'); if (h && $c('cxHeader')?.contains(h)) {
   const list = window.list(), pl = playlistOf(view), a = h.dataset.h;
   if (a === 'play') playList(list, view, { shuffle: null });
   else if (a === 'shuffle') playList(list, view, { shuffle: true });
   else if (a === 'queue') addQueue(list.map(t => t.id), songs(list.filter(playable).length));
   else if (a === 'delete' && pl) deletePlaylist(pl);
   else if (a === 'save') { const p = newPlaylist(label(view), list.filter(playable).map(t => t.id)); if (p) notify('Saved as “' + p.name + '”', 'Open', () => go('pl:' + p.id)) }
   else if (a === 'rename' && pl) rename(pl);
   return;
  }
  const c = e.target.closest('[data-cx]'); if (!c) return; const a = c.dataset.cx;
  if (a === 'new-pl') { e.stopPropagation(); askNewPlaylist() }
  else if (a === 'play-pl') { e.stopPropagation(); const p = playlists.find(p => p.id === c.dataset.pl); if (p) playList(p.ids.map(trackBy).filter(Boolean), 'pl:' + p.id, { shuffle: null }) }
  else if (a === 'ask') { const q = query(); $c('experienceAsk')?.click(); setTimeout(() => { const i = document.querySelector('dialog[open] input, .oracle input, [class*=oracle] input'); if (i && !i.value) { i.value = q; i.dispatchEvent(new Event('input', { bubbles: true })) } }, 60) }
 });
 document.addEventListener('keydown', e => { const t = e.target.closest?.('.cx-tile[data-go]'); if (t && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); go(t.dataset.go) } });
 function rename(p) {
  const h = $c('cxHeader')?.querySelector('.cx-title'); if (!h) return;
  const i = el('input', 'cx-title-input'); i.value = p.name; i.maxLength = 60; i.setAttribute('aria-label', 'Playlist name'); h.replaceWith(i); i.focus(); i.select();
  let done = false; const finish = keep => { if (done) return; done = true; const v = i.value.trim(); if (keep && v && v !== p.name) { const old = p.name; p.name = v; persist(); notify('Renamed to “' + v + '”', 'Undo', () => { p.name = old; persist(); render() }) } render() };
  i.onkeydown = e => { if (e.key === 'Enter') finish(true); if (e.key === 'Escape') { e.stopPropagation(); finish(false) } }; i.onblur = () => finish(true);
 }
 function askNewPlaylist(withIds = []) { const d = $c('playlistDialog'); d.dataset.cxIds = JSON.stringify(withIds); d.showModal(); setTimeout(() => $c('playlistName').focus(), 30) }

 // ---------- rows: context, remove, drag & drop ----------
 function wireRows() {
  const rows = $c('rows');
  rows.addEventListener('click', e => {
   const row = e.target.closest('[data-id]'); if (!row) return;
   const cx = e.target.closest('[data-cx="remove"]'); if (cx) { e.stopPropagation(); const p = playlistOf(view); if (p) removeFromPlaylist(p, row.dataset.id); return }
   const action = e.target.closest('button')?.dataset.action; if (['fav', 'more', 'cloud-import'].includes(action)) return;
   const t = trackBy(row.dataset.id); if (playable(t)) { const q = query(); setContext(view, window.list().map(t => t.id), q) }
  }, true);
  rows.addEventListener('dragstart', e => { const tr = e.target.closest?.('tr[data-id]'); if (!tr) return; dragId = tr.dataset.id; e.dataTransfer.effectAllowed = 'copyMove'; e.dataTransfer.setData('text/plain', trackBy(dragId)?.title || dragId); document.body.classList.add('cx-dragging') });
  rows.addEventListener('dragend', () => { dragId = null; document.body.classList.remove('cx-dragging'); document.querySelectorAll('.cx-drop').forEach(n => n.classList.remove('cx-drop')) });
  rows.addEventListener('dragover', e => { if (!dragId || !playlistOf(view)) return; const tr = e.target.closest('tr[data-id]'); if (!tr) return; e.preventDefault(); document.querySelectorAll('#rows .cx-drop').forEach(n => n.classList.remove('cx-drop')); tr.classList.add('cx-drop') });
  rows.addEventListener('drop', e => {
   const p = playlistOf(view), tr = e.target.closest('tr[data-id]'); if (!dragId || !p || !tr) return; e.preventDefault();
   const from = p.ids.indexOf(dragId), to = p.ids.indexOf(tr.dataset.id); if (from < 0 || to < 0 || from === to) return;
   p.ids.splice(to, 0, ...p.ids.splice(from, 1)); persist(); render();
  });
  const nav = $c('playlistNav');
  nav.addEventListener('dragover', e => { const b = e.target.closest('[data-view^="pl:"]'); if (!dragId || !b) return; e.preventDefault(); b.classList.add('cx-drop') });
  nav.addEventListener('dragleave', e => e.target.closest?.('[data-view^="pl:"]')?.classList.remove('cx-drop'));
  nav.addEventListener('drop', e => { const b = e.target.closest('[data-view^="pl:"]'), p = b && playlistOf(b.dataset.view); if (!dragId || !p) return; e.preventDefault(); b.classList.remove('cx-drop'); addToPlaylist(p, [dragId]) });
  $c('cards')?.addEventListener('click', e => { if (e.target.closest('[data-id]')) { const list = (requestedRows.length ? requestedRows : tracks).filter(playable); setContext('home', list.map(t => t.id)) } }, true);
  $c('playAll')?.addEventListener('click', () => { const v = requestedRows.length ? 'requestAll' : 'all'; setContext(v, (requestedRows.length ? requestedRows : tracks).map(t => t.id)) }, true);
  // New-playlist dialog: optional starting songs, Enter to create.
  const d = $c('playlistDialog'), name = $c('playlistName');
  d.addEventListener('close', () => { d.dataset.cxIds = '[]' });
  name.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); $c('createPlaylist').click() } });
  $c('createPlaylist').addEventListener('click', e => {
   const ids = JSON.parse(d.dataset.cxIds || '[]'); if (!name.value.trim()) { name.focus(); return }
   e.stopImmediatePropagation(); const p = newPlaylist(name.value, ids); name.value = ''; d.dataset.cxIds = '[]'; d.close();
   if (p) { go('pl:' + p.id); notify(ids.length ? 'Created “' + p.name + '” with ' + songs(ids.length) : 'Created “' + p.name + '”') }
  }, true);
  $c('newPlaylist').addEventListener('click', e => { e.stopImmediatePropagation(); askNewPlaylist() }, true);
 }

 // ---------- track sheet ----------
 function buildSheet() {
  const d = $c('trackDialog'); if (!d || d.querySelector('.cx-sheet-head')) return;
  d.classList.add('cx-sheet');
  const h2 = $c('trackDialogTitle'); h2.nextElementSibling?.tagName === 'P' && h2.nextElementSibling.classList.add('hide');
  const head = el('div', 'cx-sheet-head'); head.id = 'cxSheetHead';
  const acts = el('div', 'cx-sheet-actions'); acts.id = 'cxSheetActions';
  const h2wrap = el('div', 'cx-sheet-top'); h2.before(h2wrap); h2wrap.append(el('div', 'cx-sheet-art'), el('div', 'cx-sheet-copy')); h2wrap.lastChild.append(h2, head);
  h2wrap.after(acts);
  const tune = el('details', 'cx-sheet-tune'); tune.innerHTML = '<summary>Tune your mixes &amp; credits</summary>';
  const fb = $c('experienceTrackFeedback'), cr = $c('experienceTrackCredits'); $c('trackActions').after(tune); if (fb) tune.append(fb); if (cr) tune.append(cr);
  const qa = $c('queueAdd'); if (qa) qa.classList.add('hide');
  acts.addEventListener('click', e => {
   const b = e.target.closest('[data-s]'); if (!b || !chosen) return; const t = chosen, a = b.dataset.s;
   if (a === 'play') { d.close(); playTrack(t) }
   else if (a === 'next') { d.close(); playNext(t) }
   else if (a === 'queue') { d.close(); addQueue([t.id], '“' + t.title + '”') }
   else if (a === 'fav') { fav(t); paintSheet() }
   else if (a === 'remove') { const p = playlistOf(view); d.close(); if (p) removeFromPlaylist(p, t.id) }
  });
  $c('trackActions').addEventListener('click', e => {
   if (!chosen) return; const t = chosen;
   const p = e.target.closest('[data-pl]'); if (p) { const pl = playlists.find(x => x.id === p.dataset.pl); if (!pl) return; if (pl.ids.includes(t.id)) removeFromPlaylist(pl, t.id); else addToPlaylist(pl, [t.id]); paintSheet(); return }
   if (e.target.closest('[data-s="create"]')) { const i = $c('cxNewName'); const pl = newPlaylist(i?.value || '', [t.id]); if (!pl) { i?.focus(); return } d.close(); notify('Created “' + pl.name + '” with “' + t.title + '”', 'Open', () => go('pl:' + pl.id)) }
  });
  $c('trackActions').addEventListener('keydown', e => { if (e.target.id === 'cxNewName' && e.key === 'Enter') { e.preventDefault(); $c('trackActions').querySelector('[data-s="create"]')?.click() } });
  new MutationObserver(() => { if (d.open) paintSheet() }).observe(d, { attributes: true, attributeFilter: ['open'] });
 }
 function paintSheet() {
  const t = chosen; if (!t || !$c('cxSheetHead')) return; const ok = playable(t), pl = playlistOf(view);
  $c('trackDialog').querySelector('.cx-sheet-art').innerHTML = art(t);
  $c('cxSheetHead').innerHTML = '<span>' + artistLinks(t.artist) + '</span>' + (t.album ? '<span class="cx-sep"> · </span>' + albumLink(t.album) : '');
  const isFav = favorites.has(t.id);
  $c('cxSheetActions').innerHTML = '<button type="button" class="green" data-s="play"' + (ok ? '' : ' disabled') + '>▶ Play</button><button type="button" data-s="next"' + (ok ? '' : ' disabled') + '>⤒ Play next</button><button type="button" data-s="queue"' + (ok ? '' : ' disabled') + '>＋ Add to queue</button><button type="button" data-s="fav" aria-pressed="' + isFav + '">' + (isFav ? '♥ Favorited' : '♡ Favorite') + '</button>' + (pl && pl.ids.includes(t.id) ? '<button type="button" data-s="remove" class="cx-danger">− Remove from ' + esc(pl.name) + '</button>' : '');
  $c('trackActions').innerHTML = '<div class="cx-sheet-label">Add to playlist</div><div class="cx-pl-list">' + playlists.map(p => { const has = p.ids.includes(t.id); return '<button type="button" class="cx-pl' + (has ? ' on' : '') + '" data-pl="' + esc(p.id) + '" aria-pressed="' + has + '"><span class="cx-check">' + (has ? '✓' : '＋') + '</span><span>' + esc(p.name) + '</span><small>' + songs(p.ids.length) + '</small></button>' }).join('') + '</div><div class="cx-new"><input id="cxNewName" maxlength="60" placeholder="' + (playlists.length ? 'New playlist name' : 'Name your first playlist') + '" aria-label="New playlist name"><button type="button" data-s="create">Create &amp; add</button></div>';
 }

 // ---------- now playing ----------
 function paintFrom() {
  let f = $c('cxFrom'); if (!f) { f = el('div', 'cx-from'); f.id = 'cxFrom'; $c('nowArtist')?.after(f) }
  const live = ctx && current && source();
  f.innerHTML = (live ? '<button type="button" class="cx-from-src" data-go="' + esc(ctx.q ? (ctx.v || 'all') : ctx.v) + '"><small>Playing from</small><span>' + esc(ctx.label) + '</span> ›</button>' : '<span></span>') + (current ? '<button type="button" class="cx-from-add" data-cx="sheet-now" title="Add to playlist, queue and more">＋ Save</button>' : '');
 }
 function onNow() {
  if (!ready) return;
  try {
   const t = current, a = $c('nowArtist'), ti = $c('nowTitle');
   if (t && a && !a.querySelector('.cx-link')) a.innerHTML = artistLinks(t.artist) + (t.album ? '<span class="cx-sep"> · </span>' + albumLink(t.album) : '');
   if (ti) { ti.classList.toggle('cx-clickable', !!t?.album); ti.title = t?.album ? 'Open album' : '' }
   paintFrom();
   const fav = $c('miniFav'); if (fav && !$c('cxMiniAdd')) { const b = el('button', 'cx-mini-add', '＋'); b.id = 'cxMiniAdd'; b.type = 'button'; b.title = 'Add to playlist or queue'; b.setAttribute('aria-label', 'Add current song to a playlist or the queue'); b.dataset.cx = 'sheet-now'; fav.after(b) }
   sidebar();
  } catch (e) { console.warn('connect now', e) }
 }
 document.addEventListener('click', e => { if (e.target.closest('[data-cx="sheet-now"]')) { e.stopPropagation(); openTrack(current) } else if (e.target.closest('#nowTitle.cx-clickable') && current?.album) go('album:' + current.album) });

 // ---------- up next ----------
 function qRow(t, attrs, extra = '') { return '<div class="cx-qrow' + (playable(t) ? '' : ' off') + '" ' + attrs + '>' + art(t) + '<div class="cx-qtext"><b>' + esc(t.title) + '</b><small>' + esc(t.artist || '') + '</small></div>' + extra + '</div>' }
 function onQueue() {
  if (!ready) return; const panel = $c('queuePanel'); if (!panel) return;
  try {
   panel.querySelectorAll(':scope > .queue-row, :scope > .empty, :scope > .cx-q').forEach(n => n.remove());
   const box = el('div', 'cx-q'); let html = '';
   if (current) html += '<div class="cx-qh"><span>Now playing</span></div>' + qRow(current, 'data-qnow="1"', '<span class="cx-eq' + (audio.paused ? ' paused' : '') + '"><i></i><i></i><i></i></span>');
   const items = queue.map((id, i) => [trackBy(id), i]).filter(([t]) => t);
   html += '<div class="cx-qh"><span>Next in queue' + (items.length ? ' · ' + items.length : '') + '</span>' + (items.length ? '<span><button type="button" data-q="save">Save as playlist</button><button type="button" data-q="clear">Clear</button></span>' : '') + '</div>';
   html += items.length ? items.map(([t, i]) => qRow(t, 'data-qi="' + i + '" draggable="true"', '<button type="button" class="cx-qx" data-q="rm" aria-label="Remove ' + esc(t.title) + ' from queue">×</button>')).join('') : '<div class="cx-qempty">Use <b>⤒ Play next</b> or <b>＋ Add to queue</b> from any song’s ··· menu.</div>';
   const src = source() || (current ? window.list() : []);
   if (current && src.length) {
    const ok = src.filter(playable), i = ok.findIndex(t => t.id === current.id);
    const lbl = ctx && source() ? ctx.label : label(view);
    html += '<div class="cx-qh"><span>Then from ' + esc(lbl) + '</span></div>';
    if (settings.shuffle) html += '<div class="cx-qempty">Shuffle is on — picks at random from ' + esc(lbl) + '.</div>';
    else { const up = i < 0 ? ok.slice(0, 6) : ok.slice(i + 1, i + 7); html += up.length ? up.map(t => qRow(t, 'data-qplay="' + esc(t.id) + '"')).join('') : '<div class="cx-qempty">End of ' + esc(lbl) + '. Playback wraps to the top.</div>' }
   }
   box.innerHTML = html; panel.append(box);
   const tab = $c('queueTab'); if (tab) tab.textContent = 'Up next' + (queue.length ? ' · ' + queue.length : '');
  } catch (e) { console.warn('connect queue', e) }
 }
 function wireQueue() {
  const panel = $c('queuePanel');
  panel.addEventListener('click', e => {
   const b = e.target.closest('[data-q]'), row = e.target.closest('.cx-qrow');
   if (b) {
    e.stopPropagation(); const a = b.dataset.q;
    if (a === 'rm') { const i = +row.dataset.qi, id = queue[i]; queue.splice(i, 1); persist(); renderQueue(); notify('Removed from queue', 'Undo', () => { queue.splice(i, 0, id); persist(); renderQueue() }) }
    else if (a === 'clear') { const old = queue.slice(); queue.length = 0; persist(); renderQueue(); notify('Queue cleared', 'Undo', () => { queue.push(...old); persist(); renderQueue() }) }
    else if (a === 'save') { const ids = queue.slice(); askNewPlaylist(ids) }
    return;
   }
   if (!row) return;
   if (row.dataset.qi != null) { const i = +row.dataset.qi, t = trackBy(queue[i]); if (!playable(t)) return; queue.splice(0, i + 1); persist(); playTrack(t) }
   else if (row.dataset.qplay) { const t = trackBy(row.dataset.qplay); if (playable(t)) playTrack(t) }
   else if (row.dataset.qnow && current?.album) go('album:' + current.album);
  });
  panel.addEventListener('dragstart', e => { const r = e.target.closest?.('[data-qi]'); if (r) { dragQueue = +r.dataset.qi; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', 'queue') } });
  panel.addEventListener('dragover', e => { if (dragQueue == null) return; const r = e.target.closest('[data-qi]'); if (!r) return; e.preventDefault(); panel.querySelectorAll('.cx-drop').forEach(n => n.classList.remove('cx-drop')); r.classList.add('cx-drop') });
  panel.addEventListener('drop', e => { const r = e.target.closest('[data-qi]'); if (dragQueue == null || !r) return; e.preventDefault(); const to = +r.dataset.qi; queue.splice(to, 0, ...queue.splice(dragQueue, 1)); dragQueue = null; persist(); renderQueue() });
  panel.addEventListener('dragend', () => { dragQueue = null });
  audio.addEventListener('play', onQueue); audio.addEventListener('pause', onQueue);
 }

 // ---------- keyboard ----------
 document.addEventListener('keydown', e => {
  if (e.key !== ' ' || e.metaKey || e.ctrlKey || e.altKey) return;
  const t = e.target; if (t.closest?.('input,textarea,select,button,a,[contenteditable="true"],[role="button"],[role="slider"],dialog[open]')) return;
  if (document.querySelector('dialog[open]') || document.documentElement.classList.contains('hub-overlay-open')) return;
  e.preventDefault(); toggle();
 });

 function init() {
  if (ready) return; ready = true;
  try { buildSheet(); wireRows(); wireQueue() } catch (e) { console.warn('connect init', e) }
  render();
 }
 window.AfterhoursConnect = { render: onRender, now: onNow, queue: onQueue, viewList, title, source, go, openTrack, playNext, notify, context: () => ctx && { ...ctx } };
 if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else setTimeout(init, 0);
})();
