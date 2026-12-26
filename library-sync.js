'use strict';
// library-sync.js — favourites and playlists, safe on every device (Claude-owned).
// They used to live only in this browser: clearing website data or losing the phone lost them. They now travel through the
// same end-to-end encrypted documents as removed songs (syncdoc.js); the server only ever stores ciphertext.
// One flat map of stamped entries, split over six documents (the Worker accepts 60,000 characters each):
//   'f:<song>'  {at, on: 1|0}             a favourite, or one that was taken back
//   'p:<id>'    {at, n: name, r: [songs]} a playlist; x: 1 when deleted (its songs are kept for 30 days)
// A song is written as its library id when every device knows that id, otherwise as its title, artist and album.
// Two devices that edit the same playlist while apart both keep their additions and removals (three-way merge).
(function (G) {
 const DAY = 864e5, SHARDS = 6, AUTO = 1; // AUTO: made by the app or already here on the first run, so anything stamped by a person wins
 const same = (a, b) => !!a && !!b && !!a.x === !!b.x && (a.on || 0) === (b.on || 0) && a.n === b.n && JSON.stringify(a.r || []) === JSON.stringify(b.r || []);
 const live = e => !!e && !e.x && (e.r !== undefined || e.on === 1);
 function refOf(id, track) {
  if (/^(vault|request|demo)-/.test(id)) return id;
  if (/^metadata-/.test(id) && track?.title) return 'm:' + JSON.stringify([track.title, track.artist || '', track.album || '']);
  return null; // a file that exists only on this device
 }
 // What this device has now, compared with what was known: changes get a new stamp, missing entries become deletions.
 function stamp(known, favourites, playlists, now, first = false) {
  const out = {}, seen = new Set(), k = known || {}; let changed = false;
  const put = (key, e, auto) => { seen.add(key); const old = k[key]; if (same(old, e)) { out[key] = old; return; } changed = true; out[key] = { ...e, at: first || (auto && !old) ? AUTO : Math.max(now, (old?.at || 0) + 1) }; };
  for (const ref of favourites) put('f:' + ref, { on: 1 });
  for (const p of playlists) put('p:' + p.id, { n: p.name, r: p.refs }, /^import-/.test(p.id));
  const alive = Object.keys(k).filter(x => live(k[x]));
  // Everything gone at once is lost storage, not a wish to delete it all.
  const lost = !seen.size && alive.length >= 5;
  for (const [key, old] of Object.entries(k)) if (!seen.has(key)) {
   if (!live(old) || lost) { out[key] = old; continue; }
   changed = true; out[key] = key[0] === 'f' ? { on: 0, at: Math.max(now, old.at + 1) } : { ...old, x: 1, at: Math.max(now, old.at + 1) };
  }
  return { entries: out, changed, lost };
 }
 function mergeList(base, mine, theirs) {
  const b = new Set(base || []), m = new Set(mine), t = new Set(theirs), out = theirs.filter(x => m.has(x) || !b.has(x));
  for (const x of mine) if (!t.has(x) && !b.has(x)) out.push(x);
  return out;
 }
 function merge(local, remote, base) {
  const out = {}; let pull = false, push = false; const L = local || {}, R = remote || {}, B = base || {};
  for (const key of new Set([...Object.keys(L), ...Object.keys(R)])) {
   const l = L[key], r = R[key], b = B[key];
   if (!r || typeof r !== 'object') { if (l) { out[key] = l; push = true; } continue; }
   if (!l) { out[key] = r; pull = true; continue; }
   if (same(l, r)) { out[key] = l.at >= r.at ? l : r; continue; }
   const both = l.at > (b?.at || 0) && r.at > (b?.at || 0) && (!key.startsWith('p:import-') || (l.at > AUTO) === (r.at > AUTO)); // an untouched automatic import gives way to an edited one
   if (key[0] === 'p' && both && live(l) && live(r)) {
    const newer = l.at > r.at ? l : r, e = { n: newer.n, r: mergeList(b?.r, l.r, r.r), at: Math.max(l.at, r.at) + 1 };
    out[key] = same(e, r) ? r : e; if (!same(e, l)) pull = true; if (!same(e, r)) push = true; continue;
   }
   if (l.at > r.at || (l.at === r.at && live(l))) { out[key] = l.at > r.at ? l : { ...l, at: l.at + 1 }; push = true; } else { out[key] = r; pull = true; }
  }
  return { value: out, pull, push };
 }
 function prune(entries, now) { for (const [k, e] of Object.entries(entries)) if (!live(e) && e.at > AUTO) { if (now - e.at > 400 * DAY) delete entries[k]; else if (e.r?.length && now - e.at > 30 * DAY) e.r = []; } return entries; }
 const shard = key => { let h = 0; for (const c of key) h = (h * 31 + c.charCodeAt(0)) | 0; return (h >>> 0) % SHARDS; };
 const part = (entries, i) => Object.fromEntries(Object.entries(entries).filter(([k]) => shard(k) === i));
 const core = { refOf, stamp, merge, mergeList, prune, shard, part, live, same, SHARDS };
 if (typeof module !== 'undefined' && module.exports) module.exports = core;
 if (typeof window === 'undefined') return;

 const KEY = 'library-sync-v1', read = () => { const v = get(KEY, null); return v && typeof v === 'object' && v.e ? v : null; };
 let known = read(), docs = [], tentative = [], timer = 0, applying = false, lostNow = false;
 const store = () => save(KEY, known);
 // Local state → stamped entries. Called before every merge, so an edit made a moment ago is never missed.
 function collect() {
  const by = new Map(imported.map(t => [t.id, t])), ref = id => refOf(id, by.get(id));
  const favs = [...new Set([...favorites].map(ref).filter(Boolean))], pls = playlists.filter(p => !p.autoSync).map(p => { // smart playlists are built from their rule on each device
    const old = known?.e['p:' + p.id], unknown = (p.ids || []).some(id => /^metadata-/.test(id) && !by.has(id)); // song details lost here: not an edit
    return unknown && live(old) ? { id: String(p.id), name: old.n, refs: old.r } : { id: String(p.id), name: String(p.name || 'Playlist'), refs: [...new Set((p.ids || []).map(ref).filter(Boolean))] };
   });
  const r = stamp(known?.e, favs, pls, Date.now(), !known); lostNow = r.lost;
  if (r.changed || !known) { known = { e: prune(r.entries, Date.now()), b: known?.b || {} }; store(); }
  return r;
 }
 function resolver() {
  const key = t => JSON.stringify([t.title, t.artist || '', t.album || '']), by = new Map(imported.map(t => [key(t), t.id])); let added = 0;
  const id = ref => { if (!ref.startsWith('m:')) return ref; const k = ref.slice(2); if (!by.has(k)) { const [title, artist, album] = JSON.parse(k), t = { id: 'metadata-' + crypto.randomUUID(), title, artist, album }; imported.push(t); by.set(k, t.id); added++; } return by.get(k); };
  return { id, added: () => added };
 }
 function apply(entries) {
  applying = true;
  try {
   const R = resolver(), own = new Set(imported.map(t => t.id)); let n = 0;
   const elsewhere = id => refOf(id, own.has(id) ? { title: 'x' } : null) === null; // files that exist only here stay where they are
   for (const [k, e] of Object.entries(entries)) try {
    if (k[0] === 'f') { const id = R.id(k.slice(2)); if (live(e) !== favorites.has(id)) { live(e) ? favorites.add(id) : favorites.delete(id); n++; } continue; }
    const pid = k.slice(2), i = playlists.findIndex(p => String(p.id) === pid), p = playlists[i];
    if (p?.autoSync) continue;
    if (!live(e)) { if (p && !p.ids.some(elsewhere)) { playlists.splice(i, 1); n++; } continue; }
    const ids = e.r.map(R.id); if (p) ids.push(...p.ids.filter(elsewhere));
    if (!p) { playlists.push({ id: pid, name: e.n, ids }); n++; } else if (p.name !== e.n || p.ids.join() !== ids.join()) { p.name = e.n; p.ids = ids; n++; }
   } catch { /* one damaged entry must not stop the rest */ }
   if (R.added()) save('imported-metadata', imported);
   if (n) { persist(); rebuild(); }
  } finally { applying = false; }
 }
 function start() {
  if (!G.AfterhoursSync) return;
  docs = Array.from({ length: SHARDS }, (_, i) => G.AfterhoursSync.doc('library-' + i, {
   every: 120000,
   local: () => { collect(); return part(known.e, i); },
   merge: (l, r) => {
    // The common ancestor moves only after the server has accepted a merge.
    const t = tentative[i]; if (t && docs[i]?.status().syncedAt >= t.at) { known.b = { ...known.b, ...t.b }; }
    const m = merge(l, r, part(known.b || {}, i)); tentative[i] = { at: Date.now(), b: m.value };
    if (m.pull || lostNow) { m.pull = true; known.e = { ...known.e, ...m.value }; } store(); return m;
   },
   apply
  }));
  addEventListener('afterhours:state', () => { if (applying) return; clearTimeout(timer); timer = setTimeout(() => { const before = JSON.stringify(known?.e || null); collect(); if (JSON.stringify(known.e) !== before) docs.forEach(d => d.changed()); }, 1200); });
  const s = document.getElementById('settings'); if (s) {
   const box = document.createElement('div'); box.id = 'librarySync'; box.innerHTML = '<hr><h3>Favourites and playlists</h3><p class="sub" role="status"></p>'; s.append(box);
   new MutationObserver(() => { if (s.open) box.querySelector('p').textContent = text(); }).observe(s, { attributes: true, attributeFilter: ['open'] });
  }
 }
 function text() {
  const st = docs.map(d => d.status()), at = Math.min(...st.map(x => x.syncedAt || 0)), bad = st.find(x => x.status === 'error');
  if (!docs.length || st.some(x => x.status === 'locked')) return 'Only on this device until your library is unlocked.';
  if (bad) return (/too large/.test(bad.error) ? 'Too many to sync: only this device has the latest. Save a backup file below “Your data”.' : 'Not saved yet: the sync service could not be reached. Trying again.') + (at ? ' Last saved ' + new Date(at).toLocaleString() + '.' : '');
  return at ? 'Saved, encrypted, for all your devices. Last checked ' + new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) + '.' : 'Saving…';
 }
 G.AfterhoursLibrarySync = { status: text, sync: () => Promise.all(docs.map(d => d.sync())), state: () => known, _core: core };
 if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})(typeof window === 'undefined' ? globalThis : window);
