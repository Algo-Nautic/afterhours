'use strict';
// Keep whole playlists offline, also while they change: new songs are saved, songs that left are let go.
// Songs you kept offline one by one are never touched. Downloads and storage belong to prefetch.js.
(function (G) {
 // kept: playlist ids; auto: songs saved by this file; have: every offline song. Returns what to change.
 function plan({ kept, auto, playlists, have }) {
  const by = new Map(playlists.map(p => [p.id, p])), live = kept.filter(id => by.has(id)), want = new Set(live.flatMap(id => by.get(id).ids || [])), on = new Set(have);
  const add = [...want].filter(id => !on.has(id)), drop = auto.filter(id => !want.has(id) && on.has(id));
  return { kept: live, add, drop, auto: [...new Set([...auto.filter(id => want.has(id) && on.has(id)), ...add])] };
 }
 if (typeof module !== 'undefined' && module.exports) module.exports = { plan };
 if (typeof window === 'undefined') return;
 const KEY = 'afterhours:offline-lists-v1', F = () => G.AfterhoursPrefetch, song = id => { try { return trackBy(id); } catch { return null; } };
 const read = () => { try { const v = JSON.parse(localStorage.getItem(KEY)); return { kept: Array.isArray(v?.kept) ? v.kept : [], auto: Array.isArray(v?.auto) ? v.auto : [] }; } catch { return { kept: [], auto: [] }; } };
 const save = v => { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch {} };
 const ready = () => { try { return !!F() && tracks.some(t => t.vault); } catch { return false; } };
 let timer = 0, line = Promise.resolve(); const later = () => { clearTimeout(timer); timer = setTimeout(sync, 2500); };
 // One at a time, each starting from what is stored then: a choice made during an update is never lost.
 const sync = () => line = line.then(update, update);
 async function update() {
  const s = read(); if (!ready() || !s.kept.length && !s.auto.length) return true;
  const lists = playlists.map(p => ({ id: p.id, ids: (p.ids || []).filter(id => song(id)?.vault) })), p = plan({ ...s, playlists: lists, have: F().offline() });
  if (p.drop.length) F().removeOffline(p.drop);
  const ok = !p.add.length || await F().saveOffline(p.add, true); if (!ok) p.auto = p.auto.filter(id => !p.add.includes(id));
  save({ kept: read().kept.filter(id => p.kept.includes(id) || !s.kept.includes(id)), auto: p.auto }); return ok;
 }
 const on = id => read().kept.includes(id);
 const size = p => (p.ids || []).map(song).reduce((n, t) => n + (t?.vault?.bytes || 0), 0);
 async function toggle(p) {
  const s = read();
  if (on(p.id)) { save({ ...s, kept: s.kept.filter(x => x !== p.id) }); await sync(); return false; }
  const bytes = size(p), mb = Math.max(1, Math.round(bytes / 1048576)); if (!bytes) { toast('Nothing to keep offline here yet'); return false; }
  if (mb > 500 && !confirm('Keep “' + p.name + '” offline? About ' + (mb / 1024).toFixed(1) + ' GB on this device.')) return false;
  save({ ...s, kept: [...s.kept, p.id] });
  if (await sync()) { toast('“' + p.name + '” is kept offline, about ' + mb + ' MB'); return true; }
  const n = read(); save({ ...n, kept: n.kept.filter(x => x !== p.id) }); await sync(); return false; // no room: prefetch.js said so
 }
 for (const e of ['afterhours:state', 'afterhours:offline']) addEventListener(e, later);
 G.AfterhoursOfflineLists = { on, toggle, sync, clear: () => save({ kept: [], auto: [] }) };
})(typeof window === 'undefined' ? globalThis : window);
