'use strict';
// names.js: your own title and artist for a song. The stored song is never changed: a new name lies over it, is kept by the song's
// number, reaches your other devices like favourites do (syncdoc.js), and can be taken back at any time.
(function (G) {
 const MAX = 200, clean = v => String(v ?? '').normalize('NFC').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, MAX);
 // The same song has the same key in the library, in playlists and on every device.
 const keyOf = t => t?.vault?.requestNumber ? 'req-' + t.vault.requestNumber : t?.requestedNumber ? 'req-' + t.requestedNumber : t?.id || '';
 const original = t => t?.named ? { ...t, title: t.named.title, artist: t.named.artist, named: null } : t;
 // The names a song answers to when the app asks “do I have this?”: yours and its own.
 const faces = t => t?.named ? [t, original(t)] : [t];
 // Copies, never the rows themselves: those are also used to match songs with playlists by their real name.
 function over(list, names, seen = new WeakMap()) {
  return list.map(t => {
   const e = t && !t.demo && names[keyOf(t)]; if (!e || !e.t && !e.a) return t; const base = original(t), sig = e.t + '\n' + e.a, old = seen.get(t); if (old?.sig === sig) return old.copy;
   const copy = { ...base, title: e.t || base.title, artist: e.a || base.artist, named: { title: base.title, artist: base.artist } }; seen.set(t, { sig, copy }); return copy;
  });
 }
 // What to keep for a typed name: only what differs from the song's own. Nothing left means its own name again.
 function entry(t, title, artist, at) { const o = original(t), n = clean(title), a = clean(artist); return { at, t: n && n !== o.title ? n : '', a: a && a !== o.artist ? a : '' }; }
 if (typeof module !== 'undefined' && module.exports) module.exports = { keyOf, original, faces, over, entry, clean };
 if (typeof window === 'undefined') return;
 const KEY = 'song-names-v1', D = document; let names = get(KEY, {}), doc = null, seen = new WeakMap(); if (!names || typeof names !== 'object' || Array.isArray(names)) names = {};
 function apply() { if (!Object.keys(names).length) return; tracks = over(tracks, names, seen); requestedRows = over(requestedRows, names, seen); }
 function show() { rebuild(); const t = current && trackBy(current.id); if (t && (t.title !== current.title || t.artist !== current.artist)) { current = t; render(); } }
 function put(t, e) { const k = keyOf(t); if (!k) return; names = { ...names, [k]: { ...e, at: Math.max(Date.now(), (names[k]?.at || 0) + 1) } }; save(KEY, names); doc?.changed(); show(); }
 function rename(t, title, artist) {
  const k = keyOf(t); if (!k || t.demo) return false; const old = names[k] || { t: '', a: '' }, e = entry(t, title, artist, 0); if (e.t === old.t && e.a === old.a) return false;
  put(t, e); const now = e.t || original(t).title; G.AfterhoursConnect?.notify?.(e.t || e.a ? 'Renamed to “' + now + '”' : 'Its own name is back: “' + now + '”', 'Undo', () => put(t, { t: old.t, a: old.a })); return true;
 }
 function open(t) {
  let d = D.getElementById('songName');
  if (!d) {
   d = D.createElement('dialog'); d.id = 'songName'; d.className = 'modal'; d.setAttribute('aria-labelledby', 'songNameTitle');
   d.innerHTML = '<form method="dialog"><h2 id="songNameTitle">Rename song</h2><label>Title<input id="songNameT" maxlength="' + MAX + '" autocomplete="off"></label><label>Artist<input id="songNameA" maxlength="' + MAX + '" autocomplete="off"></label><p class="sub" id="songNameWas"></p><div class="sn-row"><button type="submit" value="save" class="green">Save</button><button type="submit" value="own" id="songNameOwn">Use its own name</button><button type="submit" value="">Cancel</button></div></form>'; D.body.append(d);
  }
  const o = original(t), T = D.getElementById('songNameT'), A = D.getElementById('songNameA'); T.value = t.title; A.value = t.artist || ''; D.getElementById('songNameOwn').hidden = !t.named;
  D.getElementById('songNameWas').textContent = t.named ? 'Its own name: ' + o.title + ' · ' + o.artist : 'Changes the name in Afterhours on all your devices. The stored song stays as it is.';
  d.returnValue = ''; d.onclose = () => { if (d.returnValue === 'save') rename(t, T.value, A.value); else if (d.returnValue === 'own') rename(t, o.title, o.artist); }; d.showModal(); T.focus(); T.select();
 }
 G.AfterhoursNames = Object.freeze({ apply, open, rename, faces, original });
 const start = () => { doc = G.AfterhoursSync?.doc('song-names', { local: () => names, apply: v => { names = v; save(KEY, names); show(); } }) || null; };
 D.readyState === 'loading' ? D.addEventListener('DOMContentLoaded', start) : setTimeout(start, 0);
})(typeof window === 'undefined' ? globalThis : window);
