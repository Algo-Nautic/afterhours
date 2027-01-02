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
 const LABELS = { home: 'Your collection', all: 'All tracks', requestAll: 'Your library', available: 'Available tracks', lossless: 'FLAC tracks', unavailable: 'Not available yet', favorites: 'Favorites', recent: 'Recently played', studio: 'For you', playlists: 'Playlists' };
 let ctx = null, ready = false, dragId = null, dragQueue = null, toastTimer = null;
 // Songs removed from the app: hidden on this device (files in the private vault are never touched). id -> {title, artist, at}
 const removed = new Map((get('removed-songs', []) || []).filter(r => r && r.id).map(r => [r.id, r]));
 const isRemoved = id => { const r = removed.get(id); return !!r && r.r !== 0 };
 const removedCount = () => [...removed.values()].filter(r => r.r !== 0).length;
 // Synced across devices (encrypted, newest change per song wins; restores are kept as r:0 so they sync too).
 let removedDoc = null;
 const saveRemoved = () => { save('removed-songs', [...removed.values()]); removedDoc?.changed() };
 let selecting = false, selView = null; const sel = new Set();
 let lastView = null, goingBack = false; const back = [];
 const plUsed = get('cx-pl-used', {}) || {};
 ctx = get('cx-context', null);

 // ---------- data ----------
 function pool() { const seen = new Set(), out = []; for (const t of [...tracks, ...requestedRows]) if (t && !seen.has(t.id)) { seen.add(t.id); out.push(t) } return out }
 const byPlayable = (a, b) => Number(playable(b)) - Number(playable(a));
 function viewList(v) {
  if (v.startsWith('artist:')) { const k = norm(v.slice(7)); return pool().filter(t => artistsOf(t.artist).some(a => norm(a) === k)).sort((a, b) => byPlayable(a, b) || String(a.album).localeCompare(String(b.album))) }
  if (v.startsWith('album:')) { const k = norm(v.slice(6)); return pool().filter(t => norm(t.album) === k).sort(byPlayable) }
  if (v === 'playlists' || window.AfterhoursOutside?.owns(v)) return query() ? pool() : []; // [] is truthy, so list() never falls back
  return null;
 }
 function title(v) { return window.AfterhoursOutside?.owns(v) ? window.AfterhoursOutside.title(v) : v === 'playlists' ? 'Playlists' : v.startsWith('artist:') ? v.slice(7) : v.startsWith('album:') ? v.slice(6) : null }
 function label(v) { if (!v) return 'Your library'; if (v.startsWith('pl:')) return playlists.find(p => p.id === v.slice(3))?.name || 'Playlist'; return title(v) || LABELS[v] || 'Your library' }
 const kind = v => v.startsWith('pl:') ? 'pl' : v.startsWith('artist:') ? 'artist' : v.startsWith('album:') ? 'album' : v;
 const playlistOf = v => v?.startsWith('pl:') ? playlists.find(p => p.id === v.slice(3)) : null;
 const editable = v => { const p = playlistOf(v); return p && !p.autoSync ? p : null }; // a smart playlist follows its rule: hand edits would vanish
 const query = () => $c('search').value.trim();
 function minutes(list) { const s = list.reduce((n, t) => n + (Number.isFinite(+t.duration) ? +t.duration : 0), 0); if (!s) return ''; const m = Math.round(s / 60); return m >= 60 ? Math.floor(m / 60) + ' hr ' + (m % 60) + ' min' : Math.max(1, m) + ' min' }
 const songs = n => n + (n === 1 ? ' song' : ' songs');

 // ---------- navigation & playback context ----------
 function go(v, keep) {
  if (v.startsWith('pl:') && !playlistOf(v)) v = 'home';
  view = v; $c('search').value = ''; if ($c('right')?.classList.contains('mobile-open')) { $c('closeRight')?.click(); $c('right')?.classList.remove('mobile-open') } if (document.body.classList.contains('drawer-screen-open')) $c('closeLibraryDrawer')?.click();
  render(); if (keep) return; const m = document.querySelector('.main'); m?.scrollTo?.({ top: 0, behavior: 'smooth' }); window.scrollTo({ top: 0, behavior: 'smooth' });
 }
 // Where you were, noted at each tap because a tap is what leaves a page: the row under your finger and how far down the screen it sat.
 let here = null;
 function note(e) {
  if (!ready) return; const q = query(), row = e.target.closest?.('#rows tr[data-id]');
  if (!row && here && here.v === view && here.q === q && e.target.closest?.('dialog,.cx-sheet')) return; // a menu opened from that row
  const rows = row ? [...row.parentElement.children].filter(r => r.dataset.id) : [], k = rows.indexOf(row), i = row ? AfterhoursRows.indexOf(row) : -1; // k: among the rows drawn; i: in the whole list
  // near: the rows that can stand in if this song leaves the list. A following one moves up into its place; a preceding one stays put. In Recently played the song only moves to the top, so there a following one stays put too.
  const near = row ? [...rows.slice(k + 1, k + 4).map(r => [r.dataset.id, r.getBoundingClientRect().top, true]), ...rows.slice(Math.max(0, k - 3), k).reverse().map(r => [r.dataset.id, r.getBoundingClientRect().top])] : [];
  here = { v: view, q, y: scrollY, i, id: row?.dataset.id, off: row?.getBoundingClientRect().top, near };
 }
 function putBack(p) {
  const ids = new Set(list().map(t => t.id));
  // It moved up or left the list: hold a neighbour instead. A height in pixels would not do, as rows not yet drawn are only guessed at.
  if (p.v === 'recent' || !ids.has(p.id)) { const n = p.near?.find(([id]) => ids.has(id)); p = n ? { ...p, id: n[0], off: n[2] && p.v !== 'recent' ? p.off : n[1] } : { ...p, id: null } }
  const at = () => {
   const r = p.id && document.querySelector('#rows tr[data-id="' + CSS.escape(p.id) + '"]'), m = document.querySelector('.main');
   if (!r) return window.scrollTo({ top: p.y || 0, behavior: 'instant' });
   const d = r.getBoundingClientRect().top - p.off, inner = m && m.scrollHeight > m.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(m).overflowY); (inner ? m : window).scrollBy({ top: d, behavior: 'instant' });
  };
  // Rows off screen are only guessed at until they are drawn, so hold the row in place until it stays put. Your own scrolling wins.
  const v = view, hands = ['touchstart', 'wheel', 'keydown'], there = () => !p.id || !!document.querySelector('#rows tr[data-id="' + CSS.escape(p.id) + '"]');
  let left = 20, over = false; const stop = () => { over = true; removeEventListener('afterhours:rows', more); for (const n of hands) removeEventListener(n, stop) };
  const hold = () => { if (over) return; if (view !== v || !left--) return stop(); at(); requestAnimationFrame(hold) };
  const more = () => { if (over || view !== v) return stop(); if (there()) { removeEventListener('afterhours:rows', more); hold() } }; // very far down: when that part is drawn
  for (const n of hands) addEventListener(n, stop, { passive: true }); if (there()) hold(); else { addEventListener('afterhours:rows', more); setTimeout(stop, 6000) }
 }
 let anchorAt = null; // where the playing song last sat in this context
 function setContext(v, ids, q = '') { anchorAt = null; if (v?.startsWith('pl:')) { plUsed[v.slice(3)] = Date.now(); save('cx-pl-used', plUsed) } const f = !q && v === view && !!window.AfterhoursFilters?.active().length; ctx = { v, ids: ids.slice(), q, f, label: q ? 'Search “' + q + '”' : label(v) }; save('cx-context', ctx); paintFrom() }
 function source() {
  if (!ctx) return null;
  const pl = !ctx.q && !ctx.f && playlistOf(ctx.v); // a filtered list plays as you saw it
  const a = (pl ? pl.ids : ctx.ids).map(trackBy).filter(Boolean);
  const id = typeof anchorId === 'function' ? anchorId() : current?.id; // the loading song counts too
  if (!id) return null;
  const i = a.findIndex(t => t.id === id);
  if (i >= 0) { anchorAt = { id, i }; return a }
  // The playing song left the list: hold its old place so the song that followed plays next.
  const gone = anchorAt?.id === id && [current, typeof loadingTrack === 'undefined' ? null : loadingTrack, trackBy(id)].find(t => t?.id === id);
  if (!gone) return null;
  a.splice(anchorAt.i, 0, gone); return a;
 }
 function playList(list, v, { shuffle = false, startAt = null } = {}) {
  const ok = list.filter(playable); if (!ok.length) return notify('Nothing playable here yet');
  setContext(v, list.map(t => t.id));
  if (shuffle !== null) { settings.shuffle = !!shuffle; persist() }
  const awake = ok.filter(t => !window.AfterhoursRest?.resting(t.id)), pool = awake.length ? awake : ok; playTrack(startAt || (shuffle ? pool[Math.floor(Math.random() * pool.length)] : ok[0]));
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
 function playNext(t) { try { queueAtPrev.delete(t.id) } catch {} window.AfterhoursInsight?.picked(t.id, null); AfterhoursQueue.first([t.id]); persist(); renderQueue(); pulseQueue(); notify('“' + t.title + '” plays next', 'Undo', () => { const i = queue.indexOf(t.id); if (i >= 0) AfterhoursQueue.removeAt(i); persist(); renderQueue() }) }
 const playingId = () => (typeof current !== 'undefined' && current) ? current.id : null;
 function unqueue(ids) { for (const id of ids) { const i = queue.lastIndexOf(id); if (i >= 0) AfterhoursQueue.removeAt(i) } }
 function requeue(pairs) { for (const [i, id] of pairs.slice().sort((a, b) => a[0] - b[0])) { if (id === playingId() || queue.includes(id)) continue; AfterhoursQueue.insert(Math.min(i, queue.length), id) } }
 function addQueue(ids, what) { const add = ids.filter(id => playable(trackBy(id))); if (!add.length) return notify('Nothing playable to queue'); try { add.forEach(id => queueAtPrev.delete(id)) } catch {} window.AfterhoursInsight?.picked(add, null); AfterhoursQueue.add(add); persist(); renderQueue(); pulseQueue(); notify(what + ' added to queue', 'Undo', () => { unqueue(add); persist(); renderQueue() }) }
 function addToPlaylist(p, ids) { const fresh = ids.filter(id => !p.ids.includes(id)); if (!fresh.length) return notify('Already in ' + p.name, 'Open', () => go('pl:' + p.id)); p.ids.push(...fresh); persist(); render(); notify((fresh.length === 1 ? 'Added to ' : songs(fresh.length) + ' added to ') + p.name, 'Open', () => go('pl:' + p.id)) }
 function removeFromPlaylist(p, id) { const i = p.ids.indexOf(id); if (i < 0) return; p.ids.splice(i, 1); persist(); render(); notify('Removed from ' + p.name, 'Undo', () => { p.ids.splice(i, 0, id); persist(); render() }) }
 function newPlaylist(name, ids = []) { name = String(name || '').trim().slice(0, 60); if (!name) return null; const p = { id: crypto.randomUUID(), name, ids: [...new Set(ids)] }; playlists.push(p); persist(); render(); return p }
 // Starred playlists are the ones the side menu shows (app.js draws it). Kept by id, so a deleted playlist that comes back with Undo is still starred.
 const stars = () => { const l = get('starred-playlists', []); return Array.isArray(l) ? l : [] };
 const starButton = p => { const on = stars().includes(p.id); return '<button type="button" class="cx-star" data-cx="star" data-pl="' + esc(p.id) + '" aria-pressed="' + on + '" aria-label="Star ' + esc(p.name) + '" title="' + (on ? 'Remove from the side menu' : 'Show in the side menu') + '">' + (on ? '★' : '☆') + '</button>' };
 function toggleStar(p) {
  const before = stars(), on = before.includes(p.id); save('starred-playlists', on ? before.filter(x => x !== p.id) : [...before, p.id]); render();
  [...$c('cxHeader').querySelectorAll('.cx-star')].find(b => b.dataset.pl === p.id)?.focus({ preventScroll: true }); // the redraw replaced the button
  notify(on ? '“' + p.name + '” removed from the side menu' : '“' + p.name + '” is in the side menu');
 }
 function deletePlaylist(p) {
  if (p.autoSync) { const rid = p.autoSync, A = window.AfterhoursLibraryAudit; A?.setLive(rid, 0); if (!playlists.includes(p)) { if (view === 'pl:' + p.id) go('home'); return notify('Deleted “' + p.name + '”. The rule is still in Smart rules.', 'Undo', () => { A.setLive(rid, true); go('pl:' + p.id) }) } }
  const i = playlists.indexOf(p); if (i < 0) return; playlists.splice(i, 1); persist(); if (view === 'pl:' + p.id) go('home'); else render();
  notify('Deleted “' + p.name + '”', 'Undo', () => { playlists.splice(i, 0, p); persist(); go('pl:' + p.id) });
 }
 function openTrack(t) { if (!t) return; chosen = t; $c('trackDialogTitle').textContent = t.title; window.AfterhoursExperience?.track?.(t); const d = $c('trackDialog'); if (!d.open) d.showModal(); else paintSheet() }

 // ---------- links (artist / album) ----------
 function artistLinks(name) { return artistsOf(name).map(a => '<button type="button" class="cx-link" data-go="artist:' + esc(a) + '">' + esc(a) + '</button>').join('<span class="cx-sep">, </span>') || esc(name) }
 const albumLink = a => a ? '<button type="button" class="cx-link" data-go="album:' + esc(a) + '">' + esc(a) + '</button>' : '';
 document.addEventListener('click', e => {
  if (selecting && e.target.closest('#rows')) return; // a tap in Select mode only selects
  const g = e.target.closest('[data-go]'); if (!g) return; const inner = e.target.closest('[data-cx]'); if (inner && g.contains(inner) && inner !== g) return;
  e.preventDefault(); e.stopPropagation(); g.closest('dialog')?.close(); go(g.dataset.go);
 }, true);

 // ---------- render hook (library, header, sidebar, home) ----------
 addEventListener('afterhours:rows', e => { try { decorateRows(e.detail?.from || 0); } catch {} }); // later chunks of a long list
 function decorateRows(from = 0) {
  const pl = editable(view);
  const all = $c('rows').children;
  $c('rows').closest('table').classList.toggle('cx-edit', !!pl); // rows.js keeps room for the remove button
  for (let i = from; i < all.length; i++) { const tr = all[i]; if (!tr.dataset.id) continue;
   const t = trackBy(tr.dataset.id); if (!t) continue;
   if (tr.draggable === selecting) tr.draggable = !selecting;
   if (tr.classList.contains('cx-sel') !== (selecting && sel.has(t.id))) tr.classList.toggle('cx-sel');
   const tk = tr.querySelector('.track'); if (selecting && tk && !tk.querySelector('.cx-tick')) tk.insertAdjacentHTML('afterbegin', '<span class="cx-tick" aria-hidden="true"></span>');
   if (tr.dataset.cxd !== view) { tr.dataset.cxd = view; // links once per row: rewriting 500 rows on every song change cost a full relayout
    const sub = tr.querySelector('.track .sub'); if (sub && !view.startsWith('artist:')) sub.innerHTML = artistLinks(t.artist);
    const al = tr.querySelector('.album-col'); if (al && t.album && !view.startsWith('album:')) al.innerHTML = albumLink(t.album); }
   if (pl) { const last = tr.lastElementChild; if (last && !last.querySelector('.cx-remove')) last.insertAdjacentHTML('afterbegin', '<button type="button" class="cx-remove" data-cx="remove" title="Remove from playlist" aria-label="Remove ' + esc(t.title) + ' from playlist">−</button>') }
  }
 }
 function mosaic(list) { const seen = new Set(), pick = []; for (const t of list) { const k = norm(t.album) || t.id; if (!seen.has(k)) { seen.add(k); pick.push(t) } if (pick.length === 4) break } if (!pick.length) return '<div class="cx-mosaic cx-mosaic-empty">♫</div>'; return '<div class="cx-mosaic n' + pick.length + '">' + pick.map(art).join('') + '</div>' }
 let headMore = ''; // the list whose ··· is open
 function header() {
  const q = query(), k = kind(view), show = !q && ['pl', 'artist', 'album', 'favorites', 'recent', 'playlists'].includes(k);
  let box = $c('cxHeader'); const lib = $c('libraryListing');
  if (!box) { box = el('section', 'cx-header'); box.id = 'cxHeader'; lib.querySelector('.section-head')?.before(box) }
  lib.classList.toggle('cx-has-header', show); lib.classList.toggle('cx-page', show && k === 'playlists'); box.hidden = !show; if (!show) { lib.classList.remove('qt-short'); return }
  box.classList.toggle('cx-header-page', k === 'playlists');
  if (k === 'playlists') { box.innerHTML = playlistsPage(); box.classList.toggle('qt-few', playlists.length < 7); return }
  if (headMore !== view) headMore = ''; box.classList.toggle('qt-open', !!headMore);
  const list = window.list(), ok = list.filter(playable), pl = playlistOf(view); lib.classList.toggle('qt-short', list.length < (window.AfterhoursQuiet?.short ?? 13) && !window.AfterhoursFilters?.active?.().length);
  const smart = pl?.autoSync, kept = pl && window.AfterhoursOfflineLists?.on(pl.id), kicker = { pl: smart ? 'Smart playlist · updates itself' : 'Playlist', artist: 'Artist', album: 'Album', favorites: 'Collection', recent: 'History' }[k];
  const by = k === 'album' && list[0] ? '<span>' + artistLinks(list[0].artist) + '</span>' : '';
  const meta = [songs(list.length), minutes(list), ok.length < list.length ? ok.length + ' playable' : ''].filter(Boolean).join(' · ');
  const backBtn = back.length ? '<button type="button" class="cx-back" data-cx="back" aria-label="Back">‹</button>' : '';
  box.innerHTML = backBtn + mosaic(list) + '<div class="cx-head-copy"><span class="cx-kicker">' + kicker + '</span><h1 class="cx-title">' + esc(label(view)) + '</h1><div class="cx-meta">' + by + '<span>' + esc(meta) + '</span></div><div class="cx-actions">'
   + '<button type="button" class="green" data-h="play"' + (ok.length ? '' : ' disabled') + '>▶ Play</button><button type="button" data-h="shuffle"' + (ok.length > 1 ? '' : ' disabled') + '>⤨ Shuffle</button>' + (pl ? '<span class="cx-pair">' + starButton(pl) : '') + '<button type="button" data-cx="head-more" aria-label="More for this list" aria-expanded="' + (headMore === view) + '">···</button>' + (pl ? '</span>' : '')
   + '</div><div class="cx-actions cx-actions-2"><button type="button" data-open-crate aria-haspopup="dialog">Crate</button><button type="button" data-h="queue"' + (ok.length ? '' : ' disabled') + '>＋ Queue</button>'
   + (smart ? '<button type="button" data-h="rule">✎ Edit rule</button>' : pl ? '<button type="button" data-h="add">＋ Add songs</button>' : '')
   + (pl && window.AfterhoursOfflineLists && list.some(t => t.vault) ? '<button type="button" data-h="offline" aria-pressed="' + !!kept + '">' + (kept ? '✓ Kept offline' : '⤓ Keep offline') + '</button>' : '')
   + (list.length ? '<button type="button" data-h="select">☑ Select</button>' : '')
   + (pl ? (smart ? '' : '<button type="button" data-h="rename">✎ Rename</button>') + '<button type="button" data-h="dup">⧉ Duplicate</button><button type="button" data-h="delete" class="cx-danger">Delete</button>' : '')
   + (k !== 'pl' && ok.length ? '<button type="button" data-h="save">♡ Save as playlist</button>' : '') + (window.AfterhoursPins?.button(view) || '') + '</div></div>';
 }
 function pivots() {
  const q = query(); let box = $c('cxPivots'); const lib = $c('libraryListing');
  if (!box) { box = el('div', 'cx-pivots'); box.id = 'cxPivots'; lib.querySelector('.section-head')?.before(box) }
  if (!q) { box.hidden = true; box.textContent = ''; return }
  const n = norm(q), arts = new Map(), albs = new Map();
  for (const t of pool()) { for (const a of artistsOf(t.artist)) if (norm(a).includes(n) && !arts.has(norm(a))) arts.set(norm(a), a); if (t.album && norm(t.album).includes(n) && !albs.has(norm(t.album))) albs.set(norm(t.album), t.album) }
  const pls = playlists.filter(p => norm(p.name).includes(n));
  const chips = [...[...arts.values()].slice(0, 4).map(a => '<button type="button" data-go="artist:' + esc(a) + '"><small>Artist</small>' + esc(a) + '</button>'), ...[...albs.values()].slice(0, 4).map(a => '<button type="button" data-go="album:' + esc(a) + '"><small>Album</small>' + esc(a) + '</button>'), ...pls.slice(0, 3).map(p => '<button type="button" data-go="pl:' + esc(p.id) + '"><small>Playlist</small>' + esc(p.name) + '</button>')];
  box.hidden = !chips.length; box.innerHTML = chips.join('');
 }
 function emptyState() {
  const e = $c('empty'); if (!e) return; const q = query(), pl = playlistOf(view);
  if (pl?.autoSync && !q) e.innerHTML = '<strong>Nothing fits this rule yet.</strong><span>Songs appear here by themselves when they do.</span><button type="button" data-h2="rule">✎ Edit rule</button>';
  else if (pl && !q) e.innerHTML = '<strong>This playlist is empty.</strong><span>Add songs here, or use ··· → Add to playlist on any song.</span><button type="button" class="green" data-h2="add">＋ Add songs</button>';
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
 function onRender() {
  if (!ready) return;
  try {
   if (view !== lastView) { const left = lastView && (here?.v === lastView ? here : { v: lastView, q: '' }); if (left && !goingBack) { back.push(left); if (back.length > 20) back.shift() } if (left) window.AfterhoursAddress?.moved(view, left); goingBack = false; lastView = view; here = null; if (selecting && selView !== view) stopSelect(true) }
   if (['home', 'studio'].includes(view)) back.length = 0;
   document.body.dataset.cxView = query() ? 'search' : kind(view);
   decorateRows(); header(); pivots(); emptyState(); sidebar(); shelf(); mobileNav(); selBar(); for (const m of ['Pins', 'OnThisDay', 'TopSongs', 'Rest', 'Outside', 'Trending', 'Podcasts', 'Riffle']) window['Afterhours' + m]?.paint();
   window.AfterhoursSleeve?.page(); window.AfterhoursQuiet?.mark(); window.AfterhoursAddress?.paint();
  } catch (e) { console.warn('connect render', e) }
 }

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
   else if (a === 'rule' && pl) window.AfterhoursTasteRules?.open(pl.autoSync);
   else if (a === 'offline' && pl) window.AfterhoursOfflineLists.toggle(pl).then(render, render);
   else if (a === 'add' && pl) openPicker(pl);
   else if (a === 'select') startSelect();
   else if (a === 'dup' && pl) { const p = newPlaylist(pl.name + ' copy', pl.ids); if (p) { go('pl:' + p.id); notify('Duplicated as “' + p.name + '”') } }
   return;
  }
  const c = e.target.closest('[data-cx]'); if (!c) return; const a = c.dataset.cx;
  if (a === 'new-pl') { e.stopPropagation(); askNewPlaylist() }
  else if (a === 'back') { e.stopPropagation(); goBack() }
  else if (a === 'head-more') { e.stopPropagation(); headMore = headMore ? '' : view; header(); $c('cxHeader').querySelector('[data-cx=head-more]')?.focus({ preventScroll: true }) }
  else if (a === 'pl-sort') { e.stopPropagation(); save('cx-pl-sort', c.dataset.sort); render() }
  else if (a === 'proxy') { e.stopPropagation(); proxy(c.dataset.target) }
  else if (a === 'star') { e.stopPropagation(); const p = playlists.find(p => p.id === c.dataset.pl); if (p) toggleStar(p) }
  else if (a === 'play-pl') { e.stopPropagation(); const p = playlists.find(p => p.id === c.dataset.pl); if (p) playList(p.ids.map(trackBy).filter(Boolean), 'pl:' + p.id, { shuffle: null }) }
  else if (a === 'ask') { const q = query(); $c('experienceAsk')?.click(); setTimeout(() => { const i = document.querySelector('dialog[open] input, .oracle input, [class*=oracle] input'); if (i && !i.value) { i.value = q; i.dispatchEvent(new Event('input', { bubbles: true })) } }, 60) }
 });
 document.addEventListener('keydown', e => { const t = e.target.closest?.('.cx-tile[data-go]'); if (t && e.target === t && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); go(t.dataset.go) } });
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
  let pressT = 0, pressed = false;
  rows.addEventListener('pointerdown', e => { pressed = false; if (e.pointerType === 'mouse' || selecting || matchMedia('(max-width:720px)').matches) return; /* phones: holding opens the song's options (ios.js), which has Select */ const row = e.target.closest('tr[data-id]'); if (!row) return; clearTimeout(pressT); pressT = setTimeout(() => { pressed = true; navigator.vibrate?.(12); startSelect(row.dataset.id) }, 480) });
  for (const ev of ['pointerup', 'pointercancel', 'pointermove', 'scroll']) rows.addEventListener(ev, e => { if (ev === 'pointermove' && Math.abs(e.movementX) + Math.abs(e.movementY) < 4) return; clearTimeout(pressT) }, { passive: true });
  rows.addEventListener('contextmenu', e => { if (e.target.closest('tr[data-id]') && matchMedia('(hover:none)').matches) e.preventDefault() });
  rows.addEventListener('click', e => {
   const row = e.target.closest('[data-id]'); if (!row) return;
   if (pressed) { pressed = false; e.stopPropagation(); e.preventDefault(); return }
   if (selecting) { e.stopPropagation(); e.preventDefault(); toggleSel(row.dataset.id); return }
   const cx = e.target.closest('[data-cx="remove"]'); if (cx) { e.stopPropagation(); const p = editable(view); if (p) removeFromPlaylist(p, row.dataset.id); return }
   const action = e.target.closest('button')?.dataset.action; if (['fav', 'more', 'cloud-import'].includes(action)) return;
   const t = trackBy(row.dataset.id); if (playable(t)) { const q = query(); setContext(view, window.list().map(t => t.id), q) }
  }, true);
  rows.addEventListener('dragstart', e => { const tr = e.target.closest?.('tr[data-id]'); if (!tr) return; dragId = tr.dataset.id; e.dataTransfer.effectAllowed = 'copyMove'; e.dataTransfer.setData('text/plain', trackBy(dragId)?.title || dragId); document.body.classList.add('cx-dragging') });
  rows.addEventListener('dragend', () => { dragId = null; document.body.classList.remove('cx-dragging'); document.querySelectorAll('.cx-drop').forEach(n => n.classList.remove('cx-drop')) });
  rows.addEventListener('dragover', e => { if (!dragId || !editable(view)) return; const tr = e.target.closest('tr[data-id]'); if (!tr) return; e.preventDefault(); document.querySelectorAll('#rows .cx-drop').forEach(n => n.classList.remove('cx-drop')); tr.classList.add('cx-drop') });
  rows.addEventListener('drop', e => {
   const p = editable(view), tr = e.target.closest('tr[data-id]'); if (!dragId || !p || !tr) return; e.preventDefault();
   const from = p.ids.indexOf(dragId), to = p.ids.indexOf(tr.dataset.id); dragId = null; document.body.classList.remove('cx-dragging'); // the redraw removes the dragged row, and then `dragend` never comes
   if (from < 0 || to < 0 || from === to) return;
   p.ids.splice(to, 0, ...p.ids.splice(from, 1)); persist(); render();
  });
  const nav = $c('playlistNav');
  nav.addEventListener('dragover', e => { const b = e.target.closest('[data-view^="pl:"]'); if (!dragId || !b) return; e.preventDefault(); b.classList.add('cx-drop') });
  nav.addEventListener('dragleave', e => e.target.closest?.('[data-view^="pl:"]')?.classList.remove('cx-drop'));
  nav.addEventListener('drop', e => { const b = e.target.closest('[data-view^="pl:"]'), p = b && editable(b.dataset.view); if (!dragId || !p) return; e.preventDefault(); b.classList.remove('cx-drop'); addToPlaylist(p, [dragId]) });
  $c('cards')?.addEventListener('click', e => { if (e.target.closest('[data-id]')) { const list = (requestedRows.length ? requestedRows : tracks).filter(playable); setContext('home', list.map(t => t.id)) } }, true);
  $c('playAll')?.addEventListener('click', () => { const v = requestedRows.length ? 'requestAll' : 'all'; setContext(v, (requestedRows.length ? requestedRows : tracks).map(t => t.id)) }, true);
  // New-playlist dialog: optional starting songs, Enter to create.
  const d = $c('playlistDialog'), name = $c('playlistName');
  d.addEventListener('close', () => { d.dataset.cxIds = '[]' });
  name.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); $c('createPlaylist').click() } });
  $c('createPlaylist').addEventListener('click', e => {
   const ids = JSON.parse(d.dataset.cxIds || '[]'); if (!name.value.trim()) { name.focus(); return }
   e.stopImmediatePropagation(); const p = newPlaylist(name.value, ids); name.value = ''; d.dataset.cxIds = '[]'; d.close();
   if (p) { go('pl:' + p.id); if (ids.length) notify('Created “' + p.name + '” with ' + songs(ids.length)); else setTimeout(() => openPicker(p), 120) }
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
   else if (a === 'versions') { d.close(); window.AfterhoursFind?.versions(t) }
   else if (a === 'rename') { d.close(); window.AfterhoursNames?.open(t) }
   else if (a === 'select') { d.close(); startSelect(t.id) }
   else if (a === 'remove') { const p = editable(view); d.close(); if (p) removeFromPlaylist(p, t.id) }
   else if (a === 'remove-app') { d.close(); removeSongs([t.id]) }
  });
  $c('trackActions').addEventListener('click', e => {
   if (!chosen) return; const t = chosen;
   const p = e.target.closest('[data-pl]'); if (p) { const pl = playlists.find(x => x.id === p.dataset.pl); if (!pl) return; if (pl.ids.includes(t.id)) removeFromPlaylist(pl, t.id); else addToPlaylist(pl, [t.id]); paintSheet(); return }
   if (e.target.closest('[data-s="create"]')) { const i = $c('cxNewName'); const pl = newPlaylist(i?.value || '', [t.id]); if (!pl) { i?.focus(); return } d.close(); notify('Created “' + pl.name + '” with “' + t.title + '”', 'Open', () => go('pl:' + pl.id)) }
  });
  $c('trackActions').addEventListener('keydown', e => { if (e.target.id === 'cxNewName' && e.key === 'Enter') { e.preventDefault(); $c('trackActions').querySelector('[data-s="create"]')?.click() } });
  d.addEventListener('click', e => { if (e.target.closest('[data-s="remove-app"]') && chosen) { d.close(); removeSongs([chosen.id]) } });
  new MutationObserver(() => { if (d.open) paintSheet() }).observe(d, { attributes: true, attributeFilter: ['open'] });
 }
 function paintSheet() {
  const t = chosen; if (!t || !$c('cxSheetHead')) return; const ok = playable(t), pl = editable(view);
  $c('trackDialog').querySelector('.cx-sheet-art').innerHTML = art(t);
  $c('cxSheetHead').innerHTML = '<span>' + artistLinks(t.artist) + '</span>' + (t.album ? '<span class="cx-sep"> · </span>' + albumLink(t.album) : '');
  const isFav = favorites.has(t.id);
  $c('cxSheetActions').innerHTML = '<button type="button" class="green" data-s="play"' + (ok ? '' : ' disabled') + '>▶ Play</button><button type="button" data-s="next"' + (ok ? '' : ' disabled') + '>⤒ Play next</button><button type="button" data-s="queue"' + (ok ? '' : ' disabled') + '>＋ Add to queue</button><button type="button" data-s="versions">⌕ Get another version</button>' + (t.demo || !window.AfterhoursNames ? '' : '<button type="button" data-s="rename">✎ Rename</button>') + (ok && window.AfterhoursRest?.button(t.id) || '') + '<button type="button" data-s="fav" aria-pressed="' + isFav + '">' + (isFav ? '♥︎ Favorited' : '♡ Favorite') + '</button>' + ($c('rows').querySelector('tr[data-id="' + CSS.escape(t.id) + '"]') ? '<button type="button" data-s="select">☑ Select songs</button>' : '') + (pl && pl.ids.includes(t.id) ? '<button type="button" data-s="remove" class="cx-danger">− Remove from ' + esc(pl.name) + '</button>' : '');
  $c('trackActions').innerHTML = '<div class="cx-sheet-label">Add to playlist</div><div class="cx-pl-list">' + playlists.filter(p => !p.autoSync).map(p => { const has = p.ids.includes(t.id); return '<button type="button" class="cx-pl' + (has ? ' on' : '') + '" data-pl="' + esc(p.id) + '" aria-pressed="' + has + '"><span class="cx-check">' + (has ? '✓' : '＋') + '</span><span>' + esc(p.name) + '</span><small>' + songs(p.ids.length) + '</small></button>' }).join('') + '</div><div class="cx-new"><input id="cxNewName" maxlength="60" placeholder="' + (playlists.length ? 'New playlist name' : 'Name your first playlist') + '" aria-label="New playlist name"><button type="button" data-s="create">Create &amp; add</button></div>';
  let rm = $c('cxSheetRemove'); if (!rm) { rm = el('div', 'cx-sheet-remove'); rm.id = 'cxSheetRemove'; $c('trackDialog').append(rm) }
  rm.innerHTML = '<button type="button" data-s="remove-app">Remove from Afterhours</button><small>Hides it on all your devices. Your private vault copy is kept and you can restore it in Settings.</small>';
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
   paintFrom(); buildNowHead();
   const hf = $c('cxHeadFrom'); if (hf) { const live = ctx && current && source(); hf.innerHTML = live ? '<small>Playing from</small><b>' + esc(ctx.label) + '</b>' : '<small>Now playing</small><b>' + esc(current ? label(view) : 'Afterhours') + '</b>'; hf.dataset.go = live ? (ctx.q ? (ctx.v || 'all') : ctx.v) : ''; if (!hf.dataset.go) delete hf.dataset.go }
   const nf = $c('cxNowFav'); if (nf) { const on = !!(t && favorites.has(t.id)); nf.textContent = on ? '♥︎' : '♡'; nf.classList.toggle('on', on); nf.setAttribute('aria-pressed', String(on)); nf.disabled = !t }
   const fav = $c('miniFav'); if (fav && !$c('cxMiniAdd')) { const b = el('button', 'cx-mini-add', '＋'); b.id = 'cxMiniAdd'; b.type = 'button'; b.title = 'Add to playlist or queue'; b.setAttribute('aria-label', 'Add current song to a playlist or the queue'); b.dataset.cx = 'sheet-now'; fav.after(b) }
   sidebar();
  } catch (e) { console.warn('connect now', e) }
 }
 // Phone Now Playing: title row with ♡ and ···, "Playing from" in the header, Up next / Lyrics shortcuts.
 function buildNowHead() {
  const right = $c('right'), ti = $c('nowTitle'), ar = $c('nowArtist'); if (!right || !ti || !ar || $c('cxNowHead')) return;
  const head = el('div', 'cx-nowhead'); head.id = 'cxNowHead'; ti.before(head);
  const copy = el('div', 'cx-nowcopy'); copy.append(ti, ar);
  const acts = el('div', 'cx-nowacts', '<button type="button" id="cxNowFav" data-cx="now-fav" aria-label="Favorite current song">♡</button><button type="button" data-cx="sheet-now" aria-label="More options for current song">···</button>');
  head.append(copy, acts);
  const rt = right.querySelector('.right-title'); if (rt && !$c('cxHeadFrom')) { const hf = el('button', 'cx-headfrom'); hf.type = 'button'; hf.id = 'cxHeadFrom'; rt.querySelector('h2')?.after(hf) }
  const ea = right.querySelector('.expanded-actions'); if (ea && !ea.querySelector('[data-cx="np-queue"]')) ea.insertAdjacentHTML('afterbegin', '<button type="button" data-cx="np-queue" aria-label="Show up next">≡ Up next</button><button type="button" data-cx="np-lyrics" aria-label="Show lyrics">❝ Lyrics</button>');
  const tabs = right.querySelector('.tabs'); if (tabs && !$c('cxAbout')) { const ab = el('div', 'cx-about', 'About this song'); ab.id = 'cxAbout'; right.append(ab) }
 }
 function showPanel(which) { switchTab(which); const tabs = $c('right')?.querySelector('.tabs'); tabs?.scrollIntoView({ behavior: 'smooth', block: 'start' }) }
 document.addEventListener('click', e => {
  const c = e.target.closest('[data-cx="now-fav"],[data-cx="np-queue"],[data-cx="np-lyrics"]'); if (!c) return; e.stopPropagation();
  if (c.dataset.cx === 'now-fav') fav(current); else showPanel(c.dataset.cx === 'np-queue' ? 'queue' : 'lyrics');
 }, true);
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
   html += items.length ? items.map(([t, i]) => qRow(t, 'data-qi="' + i + '" draggable="true"', '<button type="button" class="cx-qx" data-q="rm" aria-label="Remove ' + esc(t.title) + ' from queue">×</button><button type="button" class="cx-grip" aria-label="Move ' + esc(t.title) + ', use the up and down arrow keys"><span aria-hidden="true"></span></button>')).join('') : '<div class="cx-qempty">Use <b>⤒ Play next</b> or <b>＋ Add to queue</b> from any song’s ··· menu.</div>';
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
  addEventListener('click', note, true); // on window: before the links below change the page
  const panel = $c('queuePanel');
  panel.addEventListener('click', e => {
   const b = e.target.closest('[data-q]'), row = e.target.closest('.cx-qrow');
   if (b) {
    e.stopPropagation(); const a = b.dataset.q;
    if (a === 'rm') { const i = +row.dataset.qi, id = queue[i]; AfterhoursQueue.removeAt(i); persist(); renderQueue(); notify('Removed from queue', 'Undo', () => { requeue([[i, id]]); persist(); renderQueue() }) }
    else if (a === 'clear') { const old = queue.slice(); AfterhoursQueue.set([]); persist(); renderQueue(); notify('Queue cleared', 'Undo', () => { const back = old.filter(id => id !== playingId() && !queue.includes(id)); AfterhoursQueue.first(back); persist(); renderQueue() }) }
    else if (a === 'save') { const ids = queue.slice(); askNewPlaylist(ids) }
    return;
   }
   if (!row) return;
   if (row.dataset.qi != null) { const i = +row.dataset.qi, t = trackBy(queue[i]); if (!playable(t)) return; AfterhoursQueue.take(0, i + 1); playTrack(t) }
   else if (row.dataset.qplay) { const t = trackBy(row.dataset.qplay); if (playable(t)) playTrack(t) }
   else if (row.dataset.qnow && current?.album) go('album:' + current.album);
  });
  panel.addEventListener('dragstart', e => { const r = e.target.closest?.('[data-qi]'); if (r) { dragQueue = +r.dataset.qi; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', 'queue') } });
  panel.addEventListener('dragover', e => { if (dragQueue == null) return; const r = e.target.closest('[data-qi]'); if (!r) return; e.preventDefault(); panel.querySelectorAll('.cx-drop').forEach(n => n.classList.remove('cx-drop')); r.classList.add('cx-drop') });
  panel.addEventListener('drop', e => { const r = e.target.closest('[data-qi]'); if (dragQueue == null || !r) return; e.preventDefault(); const to = +r.dataset.qi; AfterhoursQueue.move(dragQueue, to); dragQueue = null; persist(); renderQueue() });
  panel.addEventListener('dragend', () => { dragQueue = null });
  audio.addEventListener('play', onQueue); audio.addEventListener('pause', onQueue);
 }

 // ---------- remove songs from the app (hide on this device, restore any time) ----------
 function prune() { if (!removedCount()) return; tracks = tracks.filter(t => !isRemoved(t.id)); requestedRows = requestedRows.filter(t => !isRemoved(t.id)) }
 function removeSongs(ids) {
  const list = ids.map(trackBy).filter(t => t && !isRemoved(t.id)); if (!list.length) return;
  for (const t of list) removed.set(t.id, { id: t.id, title: t.title, artist: t.artist, at: Date.now(), r: 1 }); saveRemoved();
  const gone = new Set(list.map(t => t.id)), oldQueue = queue.map((id, i) => [i, id]).filter(([, id]) => gone.has(id)); AfterhoursQueue.forget(gone);
  const wasPlaying = current && gone.has(current.id) && !audio.paused; persist(); prune(); stopSelect(true); render(); if (wasPlaying) next();
  notify(list.length === 1 ? 'Removed “' + list[0].title + '” from Afterhours' : songs(list.length) + ' removed from Afterhours', 'Undo', () => restoreSongs(list.map(t => t.id), oldQueue));
 }
 function restoreSongs(ids, oldQueue) { for (const id of ids) { const r = removed.get(id); if (r) removed.set(id, { ...r, r: 0, at: Date.now() }) } saveRemoved(); if (oldQueue) { requeue(oldQueue); persist() } rebuild(); paintRemoved(); }
 function paintRemoved() {
  const st = $c('settings'); if (!st) return; let row = $c('cxRemovedRow');
  if (!row) { row = el('div', 'cx-removed'); row.id = 'cxRemovedRow'; st.append(row) }
  const items = [...removed.values()].filter(r => r.r !== 0).sort((a, b) => b.at - a.at);
  row.innerHTML = '<hr><h3>Removed songs' + (items.length ? ' · ' + items.length : '') + '</h3><p class="sub">Removed songs are hidden on all your devices. Your files stay in your private vault.</p>' + (items.length ? '<div class="cx-removed-list">' + items.map(r => '<div><span><b>' + esc(r.title) + '</b><small>' + esc(r.artist || '') + '</small></span><button type="button" data-restore="' + esc(r.id) + '">Restore</button></div>').join('') + '</div><button type="button" data-restore="*">Restore all</button>' : '<p class="sub">Nothing removed. Use ··· → Remove from Afterhours on any song.</p>');
 }
 document.addEventListener('click', e => { const b = e.target.closest('[data-restore]'); if (!b) return; const ids = b.dataset.restore === '*' ? [...removed.values()].filter(r => r.r !== 0).map(r => r.id) : [b.dataset.restore]; restoreSongs(ids); notify(ids.length === 1 ? 'Song restored' : songs(ids.length) + ' restored') });

 // ---------- select several songs ----------
 function startSelect(id) { selecting = true; selView = view; sel.clear(); if (id) sel.add(id); document.body.classList.add('cx-selecting'); render() }
 function stopSelect(silent) { if (!selecting) return; selecting = false; sel.clear(); document.body.classList.remove('cx-selecting'); if (!silent) render(); else selBar() }
 function toggleSel(id) { sel.has(id) ? sel.delete(id) : sel.add(id); $c('rows').querySelector('tr[data-id="' + CSS.escape(id) + '"]')?.classList.toggle('cx-sel', sel.has(id)); selBar() }
 // Rows on screen: Home with no search shows only the first 12.
 const shown = () => { const l = window.list(); return view === 'home' && !query() ? l.slice(0, 12) : l };
 function selBar() {
  let b = $c('cxSelBar'); if (!selecting) { if (b) b.hidden = true; return }
  if (!b) { b = el('div', 'cx-selbar'); b.id = 'cxSelBar'; b.setAttribute('role', 'toolbar'); b.setAttribute('aria-label', 'Selected songs'); document.body.append(b) }
  const n = sel.size, pl = editable(view), all = shown();
  b.hidden = false;
  b.innerHTML = '<div class="cx-selbar-top"><button type="button" data-sel="done" aria-label="Done selecting">✕</button><b>' + (n ? n + ' selected' : 'Select songs') + '</b><button type="button" data-sel="all">' + (all.length && all.every(t => sel.has(t.id)) ? 'None' : 'All') + '</button></div><div class="cx-selbar-acts">'
   + '<button type="button" data-sel="pl"' + (n ? '' : ' disabled') + '><i>＋</i>Playlist</button><button type="button" data-sel="queue"' + (n ? '' : ' disabled') + '><i>≡</i>Queue</button>'
   + (pl ? '<button type="button" data-sel="up"' + (n ? '' : ' disabled') + '><i>↑</i>Up</button><button type="button" data-sel="down"' + (n ? '' : ' disabled') + '><i>↓</i>Down</button><button type="button" data-sel="unlist"' + (n ? '' : ' disabled') + '><i>−</i>Remove</button>' : '')
   + '<button type="button" data-sel="delete" class="cx-danger"' + (n ? '' : ' disabled') + '><i>⌫</i>From app</button></div>';
 }
 document.addEventListener('click', e => {
  const b = e.target.closest('[data-sel]'); if (!b) return; e.stopPropagation(); const a = b.dataset.sel, pl = editable(view);
  const seen = window.list().map(t => t.id).filter(id => sel.has(id)), ids = [...seen, ...[...sel].filter(id => !seen.includes(id))]; // hidden picks count too
  if (a === 'done') stopSelect();
  else if (a === 'all') { const all = shown(); if (all.length && all.every(t => sel.has(t.id))) sel.clear(); else all.forEach(t => sel.add(t.id)); render() }
  else if (a === 'pl') choosePlaylist(ids);
  else if (a === 'queue') { addQueue(ids, songs(ids.length)); stopSelect() }
  else if (a === 'unlist' && pl) { const old = pl.ids.slice(); pl.ids = pl.ids.filter(id => !ids.includes(id)); persist(); stopSelect(); notify(songs(old.length - pl.ids.length) + ' removed from ' + pl.name, 'Undo', () => { pl.ids = old; persist(); render() }) }
  else if ((a === 'up' || a === 'down') && pl && (window.AfterhoursFilters?.active().length || query())) notify('Show the whole playlist to change its order');
  else if ((a === 'up' || a === 'down') && pl) { // Move among the songs that exist here; unknown ids keep their slots.
   const slots = pl.ids.map((id, i) => trackBy(id) ? i : -1).filter(i => i >= 0), L = slots.map(i => pl.ids[i]), on = id => ids.includes(id); if (a === 'up') { for (let i = 1; i < L.length; i++) if (on(L[i]) && !on(L[i - 1])) [L[i - 1], L[i]] = [L[i], L[i - 1]] } else { for (let i = L.length - 2; i >= 0; i--) if (on(L[i]) && !on(L[i + 1])) [L[i + 1], L[i]] = [L[i], L[i + 1]] } slots.forEach((s, i) => { pl.ids[s] = L[i] }); persist(); render() }
  else if (a === 'delete') { if (ids.length <= 5 || confirm('Remove ' + songs(ids.length) + ' from Afterhours?')) removeSongs(ids) }
 });

 // ---------- choose a playlist for several songs ----------
 function dialog(id, cls) { let d = $c(id); if (!d) { d = el('dialog', 'modal cx-sheet ' + cls); d.id = id; document.body.append(d); d.addEventListener('click', e => { if (e.target === d) d.close() }) } return d }
 function choosePlaylist(ids) {
  const d = dialog('cxChooser', 'cx-chooser');
  const paint = () => { d.innerHTML = '<button class="close" type="button" data-ch="close" aria-label="Close">✕</button><h2>Add ' + songs(ids.length) + ' to…</h2><div class="cx-pl-list">' + playlists.filter(p => !p.autoSync).map(p => { const have = ids.filter(id => p.ids.includes(id)).length; return '<button type="button" class="cx-pl' + (have === ids.length ? ' on' : '') + '" data-ch="' + esc(p.id) + '"><span class="cx-check">' + (have === ids.length ? '✓' : '＋') + '</span><span>' + esc(p.name) + '</span><small>' + (have ? have + ' already in' : songs(p.ids.length)) + '</small></button>' }).join('') + '</div><div class="cx-new"><input id="cxChooserName" maxlength="60" placeholder="New playlist name" aria-label="New playlist name"><button type="button" data-ch="create">Create</button></div>' };
  paint();
  d.onclick = e => {
   if (e.target === d) return d.close(); const b = e.target.closest('[data-ch]'); if (!b) return; const a = b.dataset.ch;
   if (a === 'close') return d.close();
   if (a === 'create') { const p = newPlaylist($c('cxChooserName').value, ids); if (!p) return $c('cxChooserName').focus(); d.close(); stopSelect(); notify('Created “' + p.name + '” with ' + songs(ids.length), 'Open', () => go('pl:' + p.id)); return }
   const p = playlists.find(x => x.id === a); if (p) { d.close(); stopSelect(); addToPlaylist(p, ids) }
  };
  d.onkeydown = e => { if (e.target.id === 'cxChooserName' && e.key === 'Enter') { e.preventDefault(); d.querySelector('[data-ch="create"]').click() } };
  if (!d.open) d.showModal();
 }

 // ---------- add songs to a playlist (search + suggestions) ----------
 function openPicker(p) {
  if (!p) return; const d = dialog('cxPicker', 'cx-picker'); let q = '';
  d.innerHTML = '<button class="close" type="button" data-pk="close" aria-label="Close">✕</button><h2>Add to ' + esc(p.name) + '</h2><input id="cxPickQ" class="cx-pick-q" type="search" placeholder="Search your library" aria-label="Search songs to add" autocomplete="off"><div class="cx-pick-list" id="cxPickList"></div><button type="button" class="green cx-pick-done" data-pk="close">Done</button>';
  const paint = () => {
   const all = pool().filter(t => !isRemoved(t.id)); let html = '';
   const row = t => { const has = p.ids.includes(t.id); return '<button type="button" class="cx-pick' + (has ? ' on' : '') + '" data-pk="' + esc(t.id) + '">' + art(t) + '<span class="cx-qtext"><b>' + esc(t.title) + '</b><small>' + esc(t.artist || '') + (playable(t) ? '' : ' · not available yet') + '</small></span><span class="cx-check">' + (has ? '✓' : '＋') + '</span></button>' };
   if (q) { const n = norm(q); const hits = all.filter(t => [t.title, t.artist, t.album].some(v => norm(v).includes(n))).sort(byPlayable).slice(0, 80); html = hits.length ? hits.map(row).join('') : '<p class="cx-qempty">No songs match “' + esc(q) + '”.</p>' }
   else {
    const inArt = new Set(p.ids.map(trackBy).filter(Boolean).flatMap(t => artistsOf(t.artist).map(norm)));
    const sugg = all.filter(t => !p.ids.includes(t.id) && playable(t) && artistsOf(t.artist).some(a => inArt.has(norm(a)))).slice(0, 12);
    const rec = recent.map(trackBy).filter(t => t && !p.ids.includes(t.id) && !sugg.includes(t)).slice(0, 8);
    const rest = all.filter(t => !sugg.includes(t) && !rec.includes(t)).sort(byPlayable).slice(0, 60);
    if (sugg.length) html += '<div class="cx-qh"><span>Suggested for this playlist</span></div>' + sugg.map(row).join('');
    if (rec.length) html += '<div class="cx-qh"><span>Recently played</span></div>' + rec.map(row).join('');
    html += '<div class="cx-qh"><span>Your library</span></div>' + rest.map(row).join('');
   }
   $c('cxPickList').innerHTML = html;
  };
  d.onclick = e => {
   if (e.target === d) return d.close(); const b = e.target.closest('[data-pk]'); if (!b) return; const id = b.dataset.pk;
   if (id === 'close') return d.close();
   const i = p.ids.indexOf(id); if (i >= 0) p.ids.splice(i, 1); else p.ids.push(id); persist();
   b.classList.toggle('on', i < 0); b.querySelector('.cx-check').textContent = i < 0 ? '✓' : '＋';
  };
  d.onclose = () => { render(); };
  $c('cxPickQ').oninput = e => { q = e.target.value.trim(); paint() };
  paint(); d.showModal(); if (matchMedia('(hover:hover)').matches) $c('cxPickQ').focus();
 }
 document.addEventListener('click', e => { if (e.target.closest('[data-h2="rule"]')) { e.stopPropagation(); window.AfterhoursTasteRules?.open(playlistOf(view)?.autoSync) } else if (e.target.closest('[data-h2="add"]')) { e.stopPropagation(); openPicker(playlistOf(view)) } });

 // ---------- playlists page ----------
 function playlistsPage() {
  const sort = get('cx-pl-sort', 'recent');
  const list = playlists.slice(); if (sort === 'az') list.sort((a, b) => a.name.localeCompare(b.name)); else if (sort === 'size') list.sort((a, b) => b.ids.length - a.ids.length); else list.sort((a, b) => (plUsed[b.id] || 0) - (plUsed[a.id] || 0) || playlists.indexOf(b) - playlists.indexOf(a));
  const favN = tracks.filter(t => favorites.has(t.id)).length, recN = recent.filter(id => trackBy(id)).length;
  const tile = p => { const l = p.ids.map(trackBy).filter(Boolean); return '<div class="cx-tile" role="button" tabindex="0" data-go="pl:' + esc(p.id) + '">' + mosaic(l) + '<strong>' + esc(p.name) + '</strong><small>' + songs(l.length) + (minutes(l) ? ' · ' + minutes(l) : '') + '</small><button type="button" class="cx-tile-play" data-cx="play-pl" data-pl="' + esc(p.id) + '" aria-label="Play ' + esc(p.name) + '"' + (l.some(playable) ? '' : ' hidden') + '>▶</button>' + starButton(p) + '</div>' };
  return '<div class="cx-plpage"><div class="cx-plpage-head"><h1>Playlists</h1><div class="cx-actions"><button type="button" class="green" data-cx="new-pl">＋ New</button><button type="button" data-cx="proxy" data-target="import">⇧ Import</button></div></div>'
   + '<div class="cx-pinned"><button type="button" data-go="favorites"><i>♥︎</i><span><b>Favorites</b><small>' + songs(favN) + '</small></span></button><button type="button" data-go="recent"><i>◷</i><span><b>Recently played</b><small>' + songs(recN) + '</small></span></button></div>'
   + (playlists.length ? '<div class="cx-sort" role="group" aria-label="Sort playlists">' + [['recent', 'Recent'], ['az', 'A–Z'], ['size', 'Most songs']].map(([k, l]) => '<button type="button" data-cx="pl-sort" data-sort="' + k + '" aria-pressed="' + (sort === k) + '">' + l + '</button>').join('') + '</div>' : '')
   + '<div class="cx-shelf-row">' + list.map(tile).join('') + '<button type="button" class="cx-tile cx-tile-new" data-cx="new-pl"><div class="cx-mosaic cx-mosaic-empty">＋</div><strong>New playlist</strong><small>Name it, then add songs</small></button></div>'
   + '<div class="cx-morelinks"><button type="button" data-cx="proxy" data-target="requests">↓ Requests</button><button type="button" data-cx="proxy" data-target="add">＋ Add music</button><button type="button" data-cx="proxy" data-target="settings">⚙ Settings' + (removedCount() ? ' · ' + removedCount() + ' removed' : '') + '</button></div></div>';
 }
 function proxy(what) {
  const sb = document.querySelector('.sidebar');
  const target = what === 'import' ? sb?.querySelector('[title="Import playlist"]') : what === 'add' ? $c('importBtn') : what === 'settings' ? $c('settingsBtn') : [...(sb?.querySelectorAll('button') || [])].find(b => /requests/i.test(b.textContent));
  target?.click();
 }
 function goBack() {
  let p = back.pop(); while (p && (p.v === view || (p.v.startsWith('pl:') && !playlistOf(p.v)))) p = back.pop();
  if (p && window.AfterhoursAddress?.previous() === p.v) { back.push(p); return history.back() } // the same step as the browser's own Back
  goingBack = true; show(p);
 }
 // The browser's Back or Forward (address.js). Going back also takes the steps off our own trail.
 function arrive(p, isBack) {
  if (isBack) { while (back.length && back.at(-1).v !== p.v) back.pop(); back.pop(); goingBack = p.v !== view }
  show(p);
 }
 function show(p) {
  const keep = p?.y !== undefined; try { rowsReach = p?.i >= 0 ? p : null; go(p?.v || 'home', keep); if (p?.q) { $c('search').value = p.q; render() } } finally { rowsReach = null } if (keep) putBack(p);
 }
 function mobileNav() {
  const nav = $c('mobileNav'); if (!nav) return; const k = kind(view);
  if (window.AfterhoursOutside?.owns(view) && !query()) nav.querySelectorAll('[data-mobile-nav]').forEach(b => { const on = b.dataset.mobileNav === 'home'; b.classList.toggle('active', on); on ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current') });
  if (!query() && (k === 'playlists' || k === 'pl' || k === 'favorites' || k === 'recent')) nav.querySelectorAll('[data-mobile-nav]').forEach(b => { const on = b.dataset.mobileNav === 'playlists'; b.classList.toggle('active', on); on ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current') });
 }
 function wirePlus() {
  // Phone "Playlists" tab opens the Playlists page instead of the drawer.
  let drawerPass = false;
  $c('mobileNav')?.addEventListener('click', e => { const b = e.target.closest('[data-mobile-nav="playlists"]'); if (!b || drawerPass) return; e.stopImmediatePropagation(); e.preventDefault(); go('playlists') }, true);
  // Phone: ☰ in the top bar opens the library drawer (mobile.js toggles it from the Playlists tab click).
  const top = document.querySelector('.main > .top');
  if (top && !$c('cxMenu')) {
   top.insertAdjacentHTML('afterbegin', '<button id="cxMenu" class="cx-menu" type="button" aria-label="Open menu" aria-controls="mobileLibraryDrawer"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/></svg><span>Menu</span></button>');
   $c('cxMenu').addEventListener('click', () => { const b = $c('mobileNav')?.querySelector('[data-mobile-nav="playlists"]'); if (!b) return; drawerPass = true; try { b.click() } finally { drawerPass = false } });
  }
  // Desktop sidebar: "All playlists" entry.
  const nav = $c('playlistNav'); if (nav && !document.querySelector('.sidebar [data-view="playlists"]')) nav.insertAdjacentHTML('beforebegin', '<button class="nav" data-view="playlists" title="All playlists"><i>▦</i><span>Playlists</span></button>');
  const st = $c('settings'); if (st) new MutationObserver(() => { if (st.open) paintRemoved() }).observe(st, { attributes: true, attributeFilter: ['open'] });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && selecting && !document.querySelector('dialog[open]')) stopSelect() });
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
  try { buildSheet(); wireRows(); wireQueue(); wirePlus() } catch (e) { console.warn('connect init', e) }
  removedDoc = window.AfterhoursSync?.doc('removed-songs', {
   local: () => Object.fromEntries(removed),
   apply: v => { const before = removedCount(); removed.clear(); for (const [id, r] of Object.entries(v || {})) if (r && typeof r === 'object') removed.set(id, { ...r, id }); save('removed-songs', [...removed.values()]); rebuild(); if ($c('settings')?.open) paintRemoved(); const n = removedCount() - before; if (n > 0) notify(songs(n) + ' removed on another device') }
  }) || null;
  if (removedCount()) prune(); render(); window.AfterhoursAddress?.start();
 }
 window.AfterhoursConnect = { prune, removeSongs, restoreSongs, render: onRender, now: onNow, queue: onQueue, viewList, title, source, go, arrive, openTrack, playNext, addQueue, notify, setContext, context: () => ctx && { ...ctx } };
 if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else setTimeout(init, 0);
})();
