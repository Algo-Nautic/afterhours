'use strict';
// Afterhours Insight (Claude-owned): richer listening statistics.
// • Every listen event (studio.js) gains: where it was played from, how it started (tap / queue / autoplay /
//   skip), device class, installed-app vs browser, shuffle/repeat, volume, weekday, seeks, furthest point,
//   where it ended, screen-off listening, and whether it was favourited or added to a playlist while playing.
//   Events travel inside the existing encrypted stats sync and event archive.
// • An encrypted, synced activity document per device: daily counts of favourites, playlist edits, queue adds,
//   searches, removals, app opens and time in the app, plus recent searches.
// • A "Listening insights" section in For you summarises all of it (measured only — nothing inferred is shown
//   as fact; sections appear once there is data).
(function (G) {
 // ---------- pure helpers (tests/insight.test.cjs) ----------
 const KINDS = { pl: 'Playlists', artist: 'Artist pages', album: 'Albums', search: 'Search', home: 'Home', favorites: 'Favorites', recent: 'Recently played', library: 'Library', other: 'Other' };
 function kindOf(v) { v = String(v || ''); if (v.startsWith('pl:')) return 'pl'; if (v.startsWith('artist:')) return 'artist'; if (v.startsWith('album:')) return 'album'; if (['home', 'favorites', 'recent'].includes(v)) return v; if (['all', 'requestAll', 'available', 'lossless', 'unavailable'].includes(v)) return 'library'; return 'other' }
 const median = a => { const s = a.filter(Number.isFinite).sort((x, y) => x - y); if (!s.length) return null; const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2 };
 function summarize(events, now = Date.now(), days = 30) {
  const since = now - days * 864e5, ev = events.filter(e => e && (e.startedAt || 0) >= since);
  const mins = e => (Number(e.listenedSeconds) || 0) / 60, sum = (a, f) => a.reduce((n, e) => n + f(e), 0);
  const by = (key) => { const m = {}; for (const e of ev) { const k = key(e); if (k == null) continue; m[k] = (m[k] || 0) + mins(e) } return m };
  const rich = ev.filter(e => e.ctx || e.via || e.dev);
  const skips = ev.filter(e => e.earlySkip);
  const wk = Array(7).fill(0); for (const e of ev) wk[new Date(e.startedAt).getDay()] += mins(e);
  const plMin = {}; for (const e of rich) if (e.ctx?.k === 'pl' && e.ctx.n) plMin[e.ctx.n] = (plMin[e.ctx.n] || 0) + mins(e);
  const comp = {}; for (const e of rich) { const k = e.ctx?.k || 'other'; comp[k] = comp[k] || [0, 0]; comp[k][1]++; if (e.completed) comp[k][0]++ }
  return {
   events: ev.length, rich: rich.length, minutes: sum(ev, mins),
   from: by(e => e.ctx?.k), via: (() => { const m = {}; for (const e of rich) if (e.via) m[e.via] = (m[e.via] || 0) + 1; return m })(),
   device: by(e => e.dev), pwaMin: sum(rich.filter(e => e.pwa), mins), bgMin: sum(rich, e => (Number(e.bgSec) || 0) / 60), richMin: sum(rich, mins),
   skipAt: median(skips.map(e => Number.isFinite(e.endPos) ? e.endPos : e.listenedSeconds)), skipRate: ev.length ? skips.length / ev.length : 0,
   seeks: rich.length ? sum(rich, e => Number(e.seeks) || 0) / rich.length : null,
   weekday: wk, topPlaylist: Object.entries(plMin).sort((a, b) => b[1] - a[1])[0] || null,
   completion: Object.fromEntries(Object.entries(comp).filter(([, v]) => v[1] >= 3).map(([k, v]) => [k, v[0] / v[1]])),
   favd: rich.filter(e => e.favd > 0).length, pld: rich.filter(e => e.pl).length, shuffleShare: rich.length ? rich.filter(e => e.shuf).length / rich.length : 0
  };
 }
 // Who chose the song? Engines tag what they put in the queue (picked). A song you tapped is always yours.
 const PICKERS = { you: 'You tapped it', list: 'Your queue and lists', shuffle: 'Shuffle', flow: 'Flow', dj: 'DJ', mix: 'Mixes and radio', ask: 'Ask and Oracle', vibe: 'Vibe Pad' }, ENOUGH = 20;
 const picker = (via, tag, shuffle) => via === 'tap' ? 'you' : tag || (shuffle && (via === 'next' || via === 'auto') ? 'shuffle' : 'list');
 // Finish rate per picker, with the number of plays, best first. Few plays say little, so those are kept apart.
 function picks(events, now = Date.now(), days = 90) {
  const m = {}; for (const e of events) if (e?.by && PICKERS[e.by] && (e.startedAt || 0) >= now - days * 864e5) { const x = m[e.by] = m[e.by] || { by: e.by, plays: 0, finished: 0, skipped: 0 }; x.plays++; if (e.completed) x.finished++; if (e.earlySkip) x.skipped++ }
  const all = Object.values(m).map(x => ({ ...x, rate: x.finished / x.plays })); return { ranked: all.filter(x => x.plays >= ENOUGH).sort((a, b) => b.rate - a.rate), few: all.filter(x => x.plays < ENOUGH).sort((a, b) => b.plays - a.plays) };
 }
 if (typeof module !== 'undefined' && module.exports) module.exports = { summarize, kindOf, median, KINDS, picks, picker, PICKERS, ENOUGH };
 if (typeof window === 'undefined') return;

 // ---------- device side ----------
 const $i = id => document.getElementById(id), audio = $i('audio');
 const lsj = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d } catch { return d } };
 const ua = navigator.userAgent, coarse = matchMedia('(hover:none) and (pointer:coarse)').matches;
 const dev = () => coarse ? (Math.min(screen.width, screen.height) >= 700 ? 'tablet' : 'phone') : 'desktop';
 const os = () => /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) ? 'ios' : /Android/.test(ua) ? 'android' : /Mac/.test(ua) ? 'mac' : /Win/.test(ua) ? 'windows' : 'other';
 const pwa = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
 let intent = null, open = null; // open: per-event live counters
 const mark = v => { intent = { v, at: Date.now() } };
 const tags = new Map(); // song id → { by, at }: queued by an engine and not played yet
 function picked(ids, by) { for (const id of [].concat(ids)) if (id) by ? tags.set(id, { by, at: Date.now() }) : tags.delete(id); while (tags.size > 500) tags.delete(tags.keys().next().value) }
 function tagOf(id) { const t = tags.get(id); tags.delete(id); return t && Date.now() - t.at < 12 * 36e5 ? t.by : null }
 let lastHead = null; const head = () => { try { return queue[0] || null } catch { return null } };
 document.addEventListener('click', e => {
  lastHead = head();
  const t = e.target;
  if (t.closest('#next,#expandedNext')) mark('next'); else if (t.closest('#prev,#expandedPrev')) mark('prev');
  else if (t.closest('#rows,#cards,#cxHeader,#cxShelf,.cx-tile,#queuePanel,#experienceSuggestions,[data-s="play"],#playAll,#experienceDaily,#playMix')) mark('tap');
  else if (t.closest('#djChip,[class*=dj-]')) mark('dj'); else if (t.closest('[class*=oracle],[id*=oracle]')) mark('ask');
  if (open && t.closest('#lyricTab,#lyricsChip,[data-cx="np-lyrics"],.lyr-chip')) open.lyr = 1;
 }, true);
 audio?.addEventListener('ended', () => { lastHead = head(); mark('auto') });
 setInterval(() => { if (!intent || Date.now() - intent.at > 4000) lastHead = head() }, 1500);

 function openEvent(e, t) {
  try {
   const ctx = G.AfterhoursConnect?.context?.(), ids = ctx?.ids || [];
   const inCtx = ctx && t && (ids.includes(t.id) || (ctx.v?.startsWith('pl:') && (playlists.find(p => 'pl:' + p.id === ctx.v)?.ids || []).includes(t.id)));
   const k = inCtx ? (ctx.q ? 'search' : kindOf(ctx.v)) : 'other';
   e.ctx = { k }; if (inCtx && (k === 'pl' || k === 'artist' || k === 'album')) e.ctx.n = String(ctx.label || '').slice(0, 60);
   const recentIntent = intent && Date.now() - intent.at < 5000 ? intent.v : null;
   e.via = t && lastHead === t.id && recentIntent !== 'tap' ? 'queue' : recentIntent || 'other';
   let shuf = false; try { shuf = !!settings.shuffle } catch {} e.by = picker(e.via, tagOf(t?.id), shuf);
   e.dev = dev(); e.os = os(); if (pwa()) e.pwa = 1;
   const c = navigator.connection; if (c?.effectiveType) e.net = c.effectiveType;
   try { if (settings.shuffle) e.shuf = 1; if (settings.repeat) e.rep = 1 } catch {}
   e.vol = Math.round((audio?.muted ? 0 : audio?.volume ?? 1) * 100); e.dow = new Date().getDay(); if (document.hidden) e.hid = 1;
   open = { e, id: t?.id, seeks: 0, fwd: 0, back: 0, max: 0, bg: 0, last: audio?.currentTime || 0, tick: performance.now(), fav: favorites.has(t?.id), pls: new Set(playlists.filter(p => p.ids.includes(t?.id)).map(p => p.id)), np: 0, lyr: 0 };
   intent = null;
  } catch (err) { console.warn('insight open', err) }
 }
 function closeEvent(e) {
  if (!open || open.e !== e) return;
  try {
   const o = open; open = null;
   e.seeks = o.seeks; if (o.fwd) e.seekFwd = Math.round(o.fwd); if (o.back) e.seekBack = Math.round(o.back);
   e.maxPos = Math.round(Math.max(o.max, audio?.currentTime || 0)); e.endPos = Math.round(audio?.currentTime || 0);
   if (o.bg) e.bgSec = Math.round(o.bg); if (o.np) e.np = 1; if (o.lyr) e.lyr = 1;
   const favNow = favorites.has(o.id); if (favNow !== o.fav) e.favd = favNow ? 1 : -1;
   if (playlists.some(p => p.ids.includes(o.id) && !o.pls.has(p.id))) e.pl = 1;
  } catch (err) { console.warn('insight close', err) }
 }
 if (audio) {
  audio.addEventListener('timeupdate', () => {
   if (!open) return; const now = performance.now(), dt = (now - open.tick) / 1000; open.tick = now;
   if (!audio.paused && dt > 0 && dt < 3 && document.hidden) open.bg += dt;
   open.max = Math.max(open.max, audio.currentTime); open.last = audio.currentTime;
  });
  audio.addEventListener('seeking', () => { if (!open) return; const d = audio.currentTime - open.last; if (Math.abs(d) < 1.5) return; open.seeks++; d > 0 ? open.fwd += d : open.back -= d; open.last = audio.currentTime });
 }
 const right = $i('right'); if (right) new MutationObserver(() => { if (open && right.classList.contains('mobile-open')) open.np = 1 }).observe(right, { attributes: true, attributeFilter: ['class'] });

 // ---------- activity document (per device, synced) ----------
 const DEV_ID = (() => { try { return localStorage.getItem('afterhours:stats-device-v1') || 'device' } catch { return 'device' } })();
 const ACT_KEY = 'afterhours:activity-v1';
 let act = lsj(ACT_KEY, {}) || {}; if (!act[DEV_ID]) act[DEV_ID] = { at: 0, dev: dev(), os: os(), days: {}, q: [] };
 const me = () => act[DEV_ID];
 const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') };
 let actDoc = null, saveT = 0;
 function bump(k, n = 1) {
  const m = me(), d = today(); m.days[d] = m.days[d] || {}; m.days[d][k] = (m.days[d][k] || 0) + n; m.at = Date.now(); m.dev = dev(); m.os = os();
  const keys = Object.keys(m.days).sort(); while (keys.length > 180) delete m.days[keys.shift()];
  clearTimeout(saveT); saveT = setTimeout(() => { try { localStorage.setItem(ACT_KEY, JSON.stringify(act)) } catch {} actDoc?.changed() }, 1500);
 }
 bump('open');
 // Edits are measured by comparing state, so every surface (sheet, picker, drag, other modules) is counted.
 const mine = () => { const auto = typeof autoPicks === 'function' ? autoPicks() : new Set(); return queue.filter(id => !auto.has(id)).length };
 const snap = () => { try { return { fav: favorites.size, pl: playlists.length, ids: playlists.reduce((n, p) => n + p.ids.length, 0), q: mine(), rm: (lsj('afterhours:removed-songs', []) || []).filter(r => r && r.r !== 0).length } } catch { return null } };
 let prev = null;
 setInterval(() => {
  const s = snap(); if (!s) return; if (!prev) { prev = s; return }
  if (s.fav > prev.fav) bump('fav', s.fav - prev.fav); if (s.fav < prev.fav) bump('unfav', prev.fav - s.fav);
  if (s.pl > prev.pl) bump('plNew', s.pl - prev.pl); if (s.pl < prev.pl) bump('plDel', prev.pl - s.pl);
  if (s.pl === prev.pl) { if (s.ids > prev.ids) bump('plAdd', s.ids - prev.ids); if (s.ids < prev.ids) bump('plRemove', prev.ids - s.ids) }
  if (s.q > prev.q + 0) { const d = s.q - prev.q; if (d > 0) bump('queued', d) }
  if (s.rm > prev.rm) bump('removed', s.rm - prev.rm); if (s.rm < prev.rm) bump('restored', prev.rm - s.rm);
  prev = s;
 }, 2000);
 let fgAt = document.hidden ? 0 : Date.now();
 const flushFg = () => { if (fgAt) { const s = Math.round((Date.now() - fgAt) / 1000); if (s > 0 && s < 6 * 3600) bump('fgSec', s) } fgAt = document.hidden ? 0 : Date.now() };
 document.addEventListener('visibilitychange', flushFg); setInterval(() => { if (!document.hidden) flushFg() }, 60000);
 let searchT = 0, lastQ = '';
 $i('search')?.addEventListener('input', e => { clearTimeout(searchT); const q = e.target.value.trim(); searchT = setTimeout(() => { if (q.length < 2 || q === lastQ) return; lastQ = q; bump('search'); const m = me(); m.q = [[Date.now(), q.slice(0, 60)], ...(m.q || []).filter(x => x[1] !== q)].slice(0, 40) }, 1500) });
 $i('trackDialog') && new MutationObserver(() => { if ($i('trackDialog').open) bump('sheet') }).observe($i('trackDialog'), { attributes: true, attributeFilter: ['open'] });
 setTimeout(() => { actDoc = G.AfterhoursSync?.doc('activity', { every: 180000, local: () => act, apply: v => { const mine = act[DEV_ID]; act = { ...v }; if (mine && (!act[DEV_ID] || mine.at >= (act[DEV_ID].at || 0))) act[DEV_ID] = mine; try { localStorage.setItem(ACT_KEY, JSON.stringify(act)) } catch {} } }) || null }, 0);

 // ---------- Listening insights (For you) ----------
 function allEvents() {
  const seen = new Map();
  const add = e => { if (e?.id && (!seen.has(e.id) || (seen.get(e.id).updatedAt || 0) < (e.updatedAt || 0))) seen.set(e.id, e) };
  (lsj('afterhours:listening-journal-v1', {})?.events || []).forEach(add);
  try { (G.AfterhoursStats?.getAggregate?.()?.events || []).forEach(add) } catch {}
  return [...seen.values()];
 }
 function activity(days = 30) {
  const since = new Date(Date.now() - days * 864e5).toISOString().slice(0, 10), tot = {}, perDev = {}; let q = [];
  for (const [id, d] of Object.entries(act)) { if (!d?.days) continue; for (const [day, c] of Object.entries(d.days)) if (day >= since) for (const [k, n] of Object.entries(c)) { tot[k] = (tot[k] || 0) + n; if (k === 'fgSec') perDev[d.dev || 'desktop'] = (perDev[d.dev || 'desktop'] || 0) + n } q = q.concat(d.q || []) }
  q.sort((a, b) => b[0] - a[0]); const uq = []; for (const [, s] of q) if (!uq.includes(s)) uq.push(s);
  return { tot, perDev, searches: uq.slice(0, 12) };
 }
 const esc2 = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
 const pct = (a, b) => b ? Math.round(a / b * 100) + '%' : '—';
 const mm = m => m >= 60 ? Math.floor(m / 60) + 'h ' + Math.round(m % 60) + 'm' : Math.round(m) + 'm';
 function bars(obj, labels, total) { const rows = Object.entries(obj).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]); if (!rows.length) return ''; const max = rows[0][1]; return '<div class="in-bars">' + rows.map(([k, v]) => '<div><span>' + esc2(labels?.[k] || k) + '</span><i style="--w:' + Math.max(4, v / max * 100) + '%"></i><b>' + (total ? pct(v, total) : Math.round(v)) + '</b></div>').join('') + '</div>' }
 function sound(events) {
  const S = G.AfterhoursSonic; if (!S?.features) return null; let n = 0, en = 0, bpm = 0, val = 0, dance = 0;
  for (const e of events) { let t = null; try { t = tracks.find(x => x.id === e.trackKey || (x.title === e.title && x.artist === e.artist)) } catch {} const f = t && S.features(t); if (!f || f.estimated) continue; const w = (Number(e.listenedSeconds) || 0) / 60; if (!w) continue; n += w; en += f.energy * w; bpm += f.bpm * w; val += f.valence * w; dance += f.danceability * w }
  return n ? { energy: en / n, bpm: bpm / n, valence: val / n, dance: dance / n, minutes: n } : null;
 }
 function render() {
  const studio = $i('studio'); if (!studio || studio.classList.contains('hide')) return;
  let box = $i('insights'); if (!box) { box = document.createElement('section'); box.id = 'insights'; box.className = 'in-wrap'; (studio.querySelector('.studio-privacy') || studio.lastChild).before(box) }
  const ev = allEvents(), s = summarize(ev), a = activity(), snd = sound(ev.filter(e => (e.startedAt || 0) > Date.now() - 30 * 864e5));
  const lib = G.AfterhoursSonic?.progress?.();
  const wd = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], wmax = Math.max(1, ...s.weekday);
  const card = (t, body, cls = '') => body ? '<div class="in-card ' + cls + '"><h3>' + t + '</h3>' + body + '</div>' : '';
  const T = a.tot;
  box.innerHTML = '<div class="studio-title"><h2>Listening insights</h2><span>Last 30 days · all devices</span></div>'
   + (s.rich < 5 ? '<p class="in-note">Detailed stats started ' + (s.rich ? 'recently' : 'today') + ' — ' + s.rich + ' detailed plays so far. These fill in as you listen.</p>' : '')
   + '<div class="in-grid">'
   + card('Where you play from', bars(s.from, KINDS, s.richMin) + (s.topPlaylist ? '<p class="in-foot">Top playlist: <b>' + esc2(s.topPlaylist[0]) + '</b> · ' + mm(s.topPlaylist[1]) + '</p>' : ''))
   + card('How songs start', bars(s.via, { tap: 'You picked it', queue: 'From your queue', auto: 'Autoplay', next: 'Skipped to', prev: 'Went back to', dj: 'DJ', ask: 'Ask / Oracle', other: 'Other' }, Object.values(s.via).reduce((x, y) => x + y, 0)))
   + card('Your week', '<div class="in-week">' + s.weekday.map((m, i) => '<div><i style="--h:' + Math.max(3, m / wmax * 100) + '%"></i><span>' + wd[i] + '</span></div>').join('') + '</div><p class="in-foot">' + mm(s.minutes) + ' across ' + s.events + ' plays</p>', 'in-wide')
   + card('Listening habits', s.rich ? '<div class="in-stats"><div><b>' + pct(s.device.phone || 0, s.richMin) + '</b><span>on your phone</span></div><div><b>' + pct(s.bgMin, s.richMin) + '</b><span>with the screen off</span></div><div><b>' + pct(s.skipRate * s.events, s.events) + '</b><span>skipped early</span></div><div><b>' + (s.skipAt != null ? Math.round(s.skipAt) + 's' : '—') + '</b><span>typical skip point</span></div><div><b>' + (s.seeks != null ? s.seeks.toFixed(1) : '—') + '</b><span>seeks per song</span></div><div><b>' + pct(s.shuffleShare * 100, 100) + '</b><span>on shuffle</span></div></div>' : '')
   + card('Finish rate by source', Object.keys(s.completion).length ? bars(Object.fromEntries(Object.entries(s.completion).map(([k, v]) => [k, v * 100])), KINDS, 100) : '')
   + card('Who picks best?', (p => p.ranked.length || p.few.length ? bars(Object.fromEntries(p.ranked.map(x => [PICKERS[x.by] + ' (' + x.plays + ')', x.rate * 100])), null, 100) + '<p class="in-foot">Songs played to the end, last 90 days, with the number of plays.' + (p.few.length ? ' Too few plays to judge: ' + p.few.map(x => esc2(PICKERS[x.by]) + ' ' + x.plays).join(', ') + '.' : '') + '</p>' : '')(picks(ev)))
   + card('The sound of your month', snd ? '<div class="in-stats"><div><b>' + Math.round(snd.bpm) + '</b><span>average BPM</span></div><div><b>' + Math.round(snd.energy * 100) + '</b><span>energy / 100</span></div><div><b>' + Math.round(snd.dance * 100) + '</b><span>danceability</span></div><div><b>' + Math.round(snd.valence * 100) + '</b><span>brightness of mood</span></div></div><p class="in-foot">From ' + mm(snd.minutes) + ' of measured songs' + (lib?.total ? ' · library analysed ' + lib.analysed + '/' + lib.total : '') + '</p>' : (lib?.total ? '<p class="in-foot">Measuring your library: ' + lib.analysed + ' of ' + lib.total + ' songs analysed' + (lib.enabled ? '' : ' (turn on library analysis in Sound settings)') + '.</p>' : ''))
   + card('What you did', Object.keys(T).length ? '<div class="in-stats"><div><b>' + (T.open || 0) + '</b><span>app opens</span></div><div><b>' + mm((T.fgSec || 0) / 60) + '</b><span>time in the app</span></div><div><b>' + (T.fav || 0) + '</b><span>favourites added</span></div><div><b>' + ((T.plAdd || 0) + (T.plNew || 0)) + '</b><span>playlist additions</span></div><div><b>' + (T.queued || 0) + '</b><span>songs queued</span></div><div><b>' + (T.search || 0) + '</b><span>searches</span></div>' + (T.removed ? '<div><b>' + T.removed + '</b><span>songs removed</span></div>' : '') + '</div>' : '')
   + card('Recent searches', a.searches.length ? '<div class="in-chips">' + a.searches.map(q => '<button type="button" data-in-q="' + esc2(q) + '">' + esc2(q) + '</button>').join('') + '</div>' : '')
   + '</div>';
 }
 document.addEventListener('click', e => { const b = e.target.closest('[data-in-q]'); if (!b) return; const s = $i('search'); s.value = b.dataset.inQ; try { view = requestedRows.length ? 'requestAll' : 'all' } catch {} s.dispatchEvent(new Event('input', { bubbles: true })); G.scrollTo({ top: 0 }) });
 let rT = 0; const later = () => { clearTimeout(rT); rT = setTimeout(render, 300) };
 const st = $i('studio'); if (st) new MutationObserver(later).observe(st, { attributes: true, attributeFilter: ['class'] });
 setInterval(() => { if (!document.hidden) later() }, 30000);
 G.AfterhoursInsight = { picked, current: () => open?.e.by || null, picks: () => picks(allEvents()), open: openEvent, close: closeEvent, render, summarize: () => summarize(allEvents()), activity };
})(typeof window === 'undefined' ? globalThis : window);
