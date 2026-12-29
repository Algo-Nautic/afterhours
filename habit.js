'use strict';
// habit.js — "Keep the songs I play most": which songs stay on this device without being asked for one by one.
// Off until you turn it on. prefetch.js downloads them (after everything playback needs), vault.js stores them encrypted.
// Songs you chose with "Keep offline" are separate: they always win and never count against the size chosen here.
(function (G) {
 const DAY = 864e5, GB = 1073741824, OUT_DAYS = 30, MIN = 1, STAY = .6, BONUS = 1.25;
 // How much one song is part of your habit. Recent listening counts most; skipping counts against.
 function score(song, record, events, now) {
  const fade = (at, half) => 2 ** (-Math.max(0, now - (at || 0)) / DAY / half);
  let s = 0; for (const e of events || []) s += fade(e.startedAt || e.endedAt, 21) * (e.completed ? 1 : e.earlySkip ? -.8 : .5);
  if (record) {
   const skips = record.skips || 0, plays = Math.max(0, (record.count || 0) - skips);
   s += .7 * Math.log2(1 + plays) * fade(record.last, 60); if (record.count && skips > record.count / 2) s *= .3;
  }
  return s + (song.favorite ? 1.5 : 0) + (song.added ? 1 : 0);
 }
 // songs: [{id,key,bytes,favorite,added}]; kept: ids chosen last time; pinned: "Keep offline" ids; removed: id -> until.
 // A song already kept needs less to stay than a new one needs to get in, so the set does not flap.
 function pick({ songs = [], journal = {}, now = Date.now(), budget = 0, kept = [], pinned = [], removed = {} }) {
  const events = new Map(); for (const e of journal.events || []) { if (!events.has(e.trackKey)) events.set(e.trackKey, []); events.get(e.trackKey).push(e); }
  const had = new Set(kept), own = new Set(pinned), seen = new Set(), ranked = [];
  for (const t of songs) {
   if (seen.has(t.id) || own.has(t.id) || removed[t.id] > now || !(t.bytes > 0)) continue; seen.add(t.id);
   const s = score(t, journal.tracks?.[t.key], events.get(t.key), now), stays = had.has(t.id);
   if (s >= (stays ? STAY : MIN)) ranked.push({ id: t.id, bytes: t.bytes, rank: stays ? s * BONUS + .25 : s });
  }
  ranked.sort((x, y) => y.rank - x.rank || (x.id < y.id ? -1 : 1));
  const ids = []; let bytes = 0; for (const t of ranked) if (bytes + t.bytes <= budget) { ids.push(t.id); bytes += t.bytes; }
  return { ids, bytes };
 }
 if (typeof module !== 'undefined' && module.exports) module.exports = { pick, score, GB, DAY, OUT_DAYS };
 if (typeof window === 'undefined' || G.AfterhoursHabit) return;

 const D = document, KEY = 'afterhours:habit-v1', SIZES = [0, 1, 3, 8], F = () => G.AfterhoursPrefetch, V = () => G.AfterhoursVault, T = () => G.AfterhoursTasteAdapter;
 const song = id => { try { return trackBy(id); } catch { return null; } }, say = m => { try { toast(m); } catch {} };
 const ready = () => { try { return !!F() && !!V() && !!T() && tracks.some(t => t.vault); } catch { return false; } };
 const load = () => { let v = null; try { v = JSON.parse(localStorage.getItem(KEY)); } catch {} return { size: SIZES.includes(v?.size) ? v.size : 0, paused: !!v?.paused, ids: Array.isArray(v?.ids) ? v.ids : [], removed: v?.removed && typeof v.removed === 'object' ? v.removed : {}, files: Array.isArray(v?.files) ? v.files : [] }; };
 const st = load(), save = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch {} };
 const files = t => (t?.vault?.parts || []).map(p => p.file), own = () => new Set(F().offline()), mine = () => { const o = own(); return st.ids.filter(id => !o.has(id)).map(song).filter(t => t?.vault); };
 const changed = () => { dispatchEvent(new Event('afterhours:habit')); paint(); };

 // ---------- the set ----------
 // Remembers which files it holds, so one that no longer belongs to a song (removed, or replaced by a better copy) is let go too.
 const pin = () => {
  const now = new Set(mine().flatMap(files)), theirs = new Set(F().offline().map(song).flatMap(files)), lost = st.files.filter(f => !now.has(f) && !theirs.has(f));
  if (lost.length) { V().pinFiles(lost, false); V().drop(lost); } V().pinFiles([...now], true);
  const next = [...now]; if (next.join() !== st.files.join()) { st.files = next; save(); }
 };
 const unpin = ids => { const o = own(); for (const id of ids) if (!o.has(id)) V().pinFiles(files(song(id)), false); };
 let at = 0;
 function refresh() {
  if (!st.size || !ready()) return; at = Date.now();
  for (const [id, until] of Object.entries(st.removed)) if (until <= at) delete st.removed[id];
  const taste = T(), journal = taste.journal() || {}, fresh = new Set(); try { for (const t of G.AfterhoursOracle?.newArrivals?.() || []) fresh.add(t.id); } catch {}
  const songs = [], had = new Set(st.ids), heard = journal.tracks || {};
  for (const t of tracks) { // only songs with a reason to be there: cheap also for a very large library
   if (!t.vault) continue; if (!had.has(t.id) && G.AfterhoursRest?.resting(t.id)) continue; const key = taste.key(t), favorite = taste.favorite(t), added = fresh.has(t.id);
   if (favorite || added || had.has(t.id) || Object.hasOwn(heard, key)) songs.push({ id: t.id, key, favorite, added, bytes: t.vault.bytes });
  }
  const next = pick({ songs, journal, now: at, budget: st.size * GB, kept: st.ids, pinned: F().offline(), removed: st.removed }).ids, keep = new Set(next);
  unpin(st.ids.filter(id => !keep.has(id))); st.ids = next; pin(); save(); F().replan(0); changed();
 }
 let timer = 0;
 const soon = (ms = 1500) => { clearTimeout(timer); timer = setTimeout(() => { 'requestIdleCallback' in G ? requestIdleCallback(refresh, { timeout: 4000 }) : refresh(); }, ms); };

 // ---------- what may be downloaded now ----------
 let space = null, asked = 0, full = false, stuck = 0;
 async function measure() {
  if (Date.now() - asked < 15000) return; asked = Date.now();
  try { const e = await navigator.storage.estimate(); space = e?.quota ? { free: e.quota - (e.usage || 0), reserve: Math.max(e.quota * .1, GB) } : { free: Infinity, reserve: 0 }; } catch { space = { free: Infinity, reserve: 0 }; }
  F()?.replan(0); changed();
 }
 function why() {
  if (!st.size) return 'Off';
  if (st.paused) return 'Paused by you.';
  if ((globalThis.AfterhoursNetwork?.offline() ?? navigator.onLine === false)) return 'Waiting for a connection.';
  if (navigator.connection?.saveData) return 'Paused: Low Data Mode is on.';
  if (F().metered()) return 'Paused on a metered or slow connection.';
  if (F().mode() === 'off' || F().mode() === 'saver') return 'Paused while data use is set to save data.';
  if (stuck > Date.now()) return 'Paused: this device would not store more.';
  if (full) return 'Paused: storage on this device is nearly full.';
  return '';
 }
 // The next few parts to fetch, most wanted song first. prefetch.js asks; nothing is returned while anything says no.
 function want() {
  if (!st.size || !st.ids.length || !ready()) return [];
  if (!space || Date.now() - asked > 60000) measure();
  full = false; if (!space || why()) return [];
  const out = [];
  for (const t of mine()) {
   for (let i = 0; i < t.vault.parts.length; i++) {
    if (V().isCached(t.vault, i)) continue;
    if (space.free - t.vault.parts[i].bytes < space.reserve) { full = true; return out; }
    out.push({ t, i }); if (out.length >= 3) return out;
   }
  }
  return out;
 }
 // After a download: if it is not there, the device refused it. Stop, so it is not fetched again and again.
 function got(t, i) { if (!V().isCached(t.vault, i)) stuck = Date.now() + 600000; else if (space) space.free -= t.vault.parts[i].bytes; measure(); changed(); }

 function status() {
  const out = { size: st.size, paused: st.paused, songs: 0, bytes: 0, waiting: 0, waitingBytes: 0, chosen: st.ids.length, why: why() };
  if (!ready()) return out;
  for (const t of mine()) { const c = V().cached(t.vault); out.bytes += c.bytes; if (c.full) out.songs++; else { out.waiting++; out.waitingBytes += Math.max(0, t.vault.bytes - c.bytes); } }
  return out;
 }
 function set(size) {
  if (!SIZES.includes(+size)) return; st.size = +size; stuck = 0; asked = 0; save();
  if (st.size) refresh(); else F()?.replan(0);
  changed();
 }
 function pause(on) { st.paused = !!on; stuck = 0; save(); F()?.replan(0); changed(); }
 // Stop, and give the space back. Songs kept with "Keep offline", and the song playing or next, are left alone.
 async function free() {
  const own = new Set(F().offline().map(song).flatMap(files)), list = [...new Set([...st.files, ...mine().flatMap(files)])].filter(f => !own.has(f)); st.size = 0; st.ids = []; st.files = []; save();
  V().pinFiles(list, false);
  F().replan(0); const n = await V().drop(list); changed(); return n;
 }
 async function remove(id) {
  if (!st.ids.includes(id)) return; st.ids = st.ids.filter(x => x !== id); st.removed[id] = Date.now() + OUT_DAYS * DAY; save();
  if (!own().has(id)) { unpin([id]); F().replan(0); await V().drop(files(song(id))); } changed();
 }
 const has = id => st.ids.includes(id) && !own().has(id);

 // ---------- settings and the song sheet ----------
 const mb = b => (b >= GB ? (b / GB).toFixed(1) + ' GB' : Math.round(b / 1048576) + ' MB');
 const CSS = `
.hb-sizes{display:grid;grid-template-columns:repeat(4,1fr);gap:var(--s1,4px);padding:var(--s1,4px);border:1px solid var(--edge,#ffffff17);border-radius:var(--r2,14px);background:var(--surface-1,#ffffff0a)}
#dgSettings .hb-sizes button{min-height:44px;padding:0;border:0;border-radius:var(--r1,10px);background:none;color:inherit;font-weight:600}
#dgSettings .hb-sizes button[aria-checked=true]{background:var(--accent);color:#14180f}
.hb p{margin:var(--s2,8px) 0;font-size:12px;color:var(--ink-2,#b3bdb2)}.hb p.hb-state{font-size:14px;color:inherit}
#dgSettings .hb-switch{display:flex;flex-direction:row;margin:0;align-items:center;justify-content:space-between;gap:var(--s3,12px);min-height:44px;font-size:14px}
#dgSettings .hb-switch input{flex:none;width:22px;height:22px;min-height:0;margin:0;padding:0;accent-color:var(--accent)}
#dgSettings .hb-free{min-height:44px;width:100%;margin-top:var(--s2,8px);border:1px solid var(--edge,#ffffff17);border-radius:var(--r1,10px);background:var(--surface-2,#ffffff14);color:inherit;font-weight:600}
.hb [hidden]{display:none!important}`;
 function section() {
  const box = D.getElementById('dgSettings'), before = D.getElementById('dgStore')?.parentElement; if (!box || !before || D.getElementById('hbBox')) return;
  const css = D.createElement('style'); css.textContent = CSS; D.head.append(css);
  const w = D.createElement('div'); w.id = 'hbBox'; w.className = 'hb';
  w.innerHTML = '<h3 id="hbTitle">Keep the songs I play most</h3><div class="hb-sizes" role="radiogroup" aria-labelledby="hbTitle">' + SIZES.map(n => '<button type="button" role="radio" data-hb="' + n + '" aria-label="' + (n ? 'Keep up to ' + n + ' gigabytes' : 'Off') + '">' + (n ? n + ' GB' : 'Off') + '</button>').join('') + '</div>'
   + '<p class="hb-state" id="hbState" aria-live="polite"></p><p id="hbWhy"></p>'
   + '<label class="hb-switch" id="hbPauseRow">Pause downloads<input type="checkbox" id="hbPause"></label>'
   + '<p id="hbWifi">Only on Wi-Fi? This phone cannot tell websites whether it is on Wi-Fi or mobile data, or in Low Data Mode. Pause downloads before you leave Wi-Fi.</p>'
   + '<button type="button" class="hb-free" id="hbFree"></button>';
  box.insertBefore(w, before);
  w.addEventListener('click', async e => {
   const b = e.target.closest('[data-hb]'); if (b) return set(b.dataset.hb);
   if (e.target.id !== 'hbFree') return; const s = status();
   if (!confirm('Stop keeping songs and free ' + mb(s.bytes) + '? Songs you chose with Keep offline stay.')) return;
   const n = await free(); say('Freed ' + mb(n));
  });
  D.getElementById('hbPause').onchange = e => pause(e.target.checked);
  paint();
 }
 function paint() {
  const w = D.getElementById('hbBox'); if (!w || !D.getElementById('settings')?.open) return; const s = status(), n = x => x + (x === 1 ? ' song' : ' songs'), put = (id, text) => { const e = D.getElementById(id); if (e.textContent !== text) e.textContent = text; e.hidden = !text; };
  for (const b of w.querySelectorAll('[data-hb]')) b.setAttribute('aria-checked', String(+b.dataset.hb === s.size));
  put('hbState', !s.size ? (s.bytes ? 'Off. ' + mb(s.bytes) + ' of kept songs is still on this device.' : 'Off. Nothing is downloaded by itself.')
   : !s.chosen ? 'Nothing to keep yet. Play or favourite some songs.'
   : n(s.songs) + ' on this device, ' + mb(s.bytes) + '.' + (s.waiting ? ' ' + n(s.waiting) + ' still to come, ' + mb(s.waitingBytes) + '.' : ''));
  put('hbWhy', !s.size ? '' : s.why || (s.waiting ? 'Downloading when the player does not need the connection.' : s.chosen ? 'All there.' : ''));
  D.getElementById('hbPauseRow').hidden = !s.size; D.getElementById('hbPause').checked = s.paused; D.getElementById('hbWifi').hidden = !s.size || !!navigator.connection;
  const f = D.getElementById('hbFree'); f.hidden = !s.bytes && !s.size; f.disabled = !s.bytes; const text = s.bytes ? 'Stop and free ' + mb(s.bytes) : 'Nothing to free yet'; if (f.textContent !== text) f.textContent = text;
 }
 function sheet() {
  const box = D.getElementById('cxSheetActions'); let t = null; try { t = chosen; } catch {} if (!box || !t?.vault) return; let b = box.querySelector('[data-habit]');
  if (!b) { if (!has(t.id)) return; b = D.createElement('button'); b.type = 'button'; b.dataset.habit = '1'; box.append(b); b.onclick = async e => { e.stopPropagation(); let x = null; try { x = chosen; } catch {} if (!x) return; b.hidden = true; await remove(x.id); say('Removed. It will not be kept again for ' + OUT_DAYS + ' days.'); }; }
  b.hidden = !has(t.id); const l = '✓ Kept because you play it. Remove'; if (b.textContent !== l) b.textContent = l;
 }

 function start() {
  if (!F() || !V()?.drop) return;
  section(); const s = D.getElementById('settings'); if (s) new MutationObserver(paint).observe(s, { attributes: true, attributeFilter: ['open'] });
  const d = D.getElementById('trackDialog'); if (d) new MutationObserver(sheet).observe(d, { childList: true, subtree: true });
  let tries = 0; const boot = setInterval(() => { if (ready()) { clearInterval(boot); pin(); if (st.size) soon(4000); } else if (++tries > 600) clearInterval(boot); }, 1000);
  setInterval(() => { if (st.size && Date.now() - at >= 300000) soon(0); paint(); }, 5000);
  D.getElementById('audio')?.addEventListener('ended', () => { if (st.size) soon(); });
  // "Keep offline" changed: let go of nothing it holds, and take back the pins it released.
  let chose = null; addEventListener('afterhours:offline', () => { if (!ready()) return; const now = F().offline().join(); if (now === chose) return paint(); chose = now; pin(); if (st.size) soon(); });
  for (const e of ['online', 'offline']) addEventListener(e, () => { F().replan(400); paint(); });
  navigator.connection?.addEventListener?.('change', () => { F().replan(400); paint(); });
 }
 G.AfterhoursHabit = Object.freeze({ set, pause, free, remove, has, want, got, refresh, status, bytes: () => (ready() ? mine().reduce((n, t) => n + V().cached(t.vault).bytes, 0) : 0) });
 D.readyState === 'loading' ? D.addEventListener('DOMContentLoaded', start) : setTimeout(start, 0);
})(typeof window === 'undefined' ? globalThis : window);
