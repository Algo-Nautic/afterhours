'use strict';
// address.js: every screen has its own address (#/library, #/artist/Queen), so the browser's Back and Forward move between screens instead of
// leaving the app, and a reload opens the screen you were on. What follows # never leaves this browser: it is not sent to the server.
(function (G) {
 const NAMES = { home: '', all: 'library', requestAll: 'collection', available: 'available', lossless: 'flac', unavailable: 'not-available', favorites: 'favorites', recent: 'recent', studio: 'for-you', playlists: 'playlists', trending: 'trending', new: 'new-songs', podcasts: 'podcasts', drive: 'pep-talks' };
 const KINDS = { pl: 'playlist', artist: 'artist', album: 'album', show: 'podcast' };
 const flip = o => Object.fromEntries(Object.entries(o).map(([a, b]) => [b, a])), VIEWS = flip(NAMES), OF = flip(KINDS);
 // Pure. 'artist:AC/DC' <-> '#/artist/AC%2FDC'. Home is the plain address. An address that means nothing gives null.
 function toHash(v) { if (Object.hasOwn(NAMES, v)) return NAMES[v] && '#/' + NAMES[v]; const i = v.indexOf(':'), k = v.slice(0, i); return i > 0 && Object.hasOwn(KINDS, k) ? '#/' + KINDS[k] + '/' + encodeURIComponent(v.slice(i + 1)) : ''; }
 function toView(hash) {
  const h = String(hash || ''); if (!h || h === '#' || h === '#/') return 'home'; if (!h.startsWith('#/')) return null;
  const [name, ...rest] = h.slice(2).split('/'); if (!rest.length) return Object.hasOwn(VIEWS, name) ? VIEWS[name] : null;
  if (!Object.hasOwn(OF, name) || rest.length > 1 || !rest[0]) return null; try { return OF[name] + ':' + decodeURIComponent(rest[0]); } catch { return null; }
 }
 if (typeof module !== 'undefined' && module.exports) module.exports = { toHash, toView };
 if (typeof window === 'undefined') return;

 let on = false, moving = false, waiting = null, depth = 0;
 const C = () => G.AfterhoursConnect, url = v => location.pathname + location.search + toHash(v);
 const write = (how, state, v) => { try { history[how + 'State']({ ah: state }, '', url(v)); } catch {} }; // Safari refuses more than 100 in 30 seconds
 const mine = () => history.state?.ah || null, missing = v => v.startsWith('pl:') && !playlists.some(p => p.id === v.slice(3));
 // The screen changed (connect.js calls this). left: where you were on the old one; it is kept with that entry, for when you come back.
 function moved(v, left) {
  if (!on || moving) return; waiting = null; const was = mine();
  if (left && was?.v === left.v) write('replace', { ...was, p: left }, left.v);
  depth++; write('push', { v, n: depth, prev: left?.v || null }, v);
 }
 function arrive(p, back) { moving = true; try { C().arrive(p, back); } finally { moving = false; } if (view !== p.v && !waiting) write('replace', { ...mine(), v: view, n: depth }, view); }
 addEventListener('popstate', () => {
  if (!on) return; const s = mine(), v = s?.v || toView(location.hash); if (!v) return;
  if (s && s.n === depth) return; // the same screen: a step something else added, like Flow, which closes itself
  for (const d of document.querySelectorAll('dialog[open]')) if (d.id !== 'vaultDialog') d.close(); // a menu belongs to the screen you leave
  const n = s ? s.n : depth + 1, back = n < depth; depth = n; waiting = null; if (!s) write('replace', { v, n, prev: view }, v); // typed into the address bar
  arrive(s?.p || { v }, back);
 });
 // Your playlists can arrive after the page has opened: the address waits for them.
 function paint() { if (waiting && !missing(waiting)) { const v = waiting; waiting = null; arrive({ v }, false); } }
 function start() {
  if (on) return; on = true; try { history.scrollRestoration = 'manual'; } catch {}
  const s = mine(), v = s?.v || toView(location.hash) || 'home'; depth = s?.n || 0;
  if (v !== view && missing(v)) { waiting = v; return; }
  write('replace', { ...s, v, n: depth }, v); if (v !== view) arrive({ v }, false);
 }
 G.AfterhoursAddress = Object.freeze({ start, paint, moved, previous: () => on && mine()?.prev || null });
})(typeof window === 'undefined' ? globalThis : window);
