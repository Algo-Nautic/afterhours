'use strict';
// Memory 2.0: monthly/seasonal capsules, year-to-date comparison, first/last heard,
// session replay and private playlist export. Built on the public AfterhoursMemory
// and AfterhoursStats APIs. Real recorded events only: nothing is interpolated.
(function (root) {
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const SEASONS = ['Winter', 'Spring', 'Summer', 'Autumn'];
  const DAY = 86400000, WEEK_WINDOW = 3;
  const M = () => root.AfterhoursMemory, S = () => root.AfterhoursStats;
  const num = x => Number.isFinite(Number(x)) ? Math.max(0, Number(x)) : 0;
  const pad = n => String(n).padStart(2, '0');
  const keyOf = t => t?.vault?.requestNumber ? 'req-' + t.vault.requestNumber : t?.requestedNumber ? 'req-' + t.requestedNumber : t?.id;
  const clean = s => String(s ?? '').replace(/[\r\n\u2028\u2029]+/g, ' ').trim();
  const slug = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const mins = sec => sec >= 3600 ? (sec / 3600).toFixed(1) + ' h' : Math.round(sec / 60) + ' min';
  const dateStr = ms => ms ? new Date(ms).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : '—';

  // ---------- data ----------
  let archive = [], cursor = null, complete = false, loading = false, unreadable = 0, loadError = '', gen = null;

  function lib() {
    try {
      const rows = typeof requestedRows !== 'undefined' ? requestedRows : [];
      const all = typeof tracks !== 'undefined' ? tracks : [];
      return rows.length ? rows : all;
    } catch { return []; }
  }
  const isPlayable = t => { try { return typeof playable === 'function' ? playable(t) : !!t; } catch { return false; } };
  function events() {
    const agg = (() => { try { return S()?.getAggregate?.() || {}; } catch { return {}; } })();
    const mem = M();
    const all = [...(agg.events || []), ...archive];
    return mem ? mem.dedup(all) : all;
  }
  function resetIfChanged() {
    let g = null; try { g = S()?.archiveGeneration?.() ?? 0; } catch {}
    if (gen !== null && g !== gen) { archive = []; cursor = null; complete = false; unreadable = 0; loadError = ''; }
    gen = g;
  }
  async function load(pages = 60) {
    resetIfChanged();
    if (loading || complete || !S()?.readArchivePage) return status();
    loading = true; loadError = '';
    try {
      for (let i = 0; i < pages; i++) {
        const g0 = S().archiveGeneration?.();
        const p = await S().readArchivePage(cursor);
        if (g0 !== S().archiveGeneration?.()) { gen = null; resetIfChanged(); break; }
        archive = M().dedup([...archive, ...(p.events || [])]);
        unreadable += p.unreadable || 0;
        cursor = p.next;
        if (p.complete || !cursor) { complete = true; break; }
      }
    } catch (e) { loadError = e?.message || 'Could not read encrypted history.'; }
    loading = false;
    return status();
  }
  function status() {
    const ev = events();
    return { events: ev.length, earliest: ev[0]?.startedAt ?? null, latest: ev.at(-1)?.startedAt ?? null, complete, loading, unreadable, error: loadError };
  }

  // ---------- aggregation ----------
  function tally(evs) {
    const tr = new Map(), ar = new Map();
    let sec = 0;
    for (const e of evs) {
      const s = num(e.listenedSeconds); sec += s;
      const t = tr.get(e.trackKey) || { key: e.trackKey, title: clean(e.title) || 'Untitled', artist: clean(e.artist), seconds: 0, starts: 0, first: Infinity, last: 0 };
      t.seconds += s; t.starts++; t.first = Math.min(t.first, e.startedAt); t.last = Math.max(t.last, e.startedAt); tr.set(e.trackKey, t);
      const an = clean(e.artist);
      if (an) {
        const a = ar.get(an) || { name: an, seconds: 0, starts: 0, first: Infinity, last: 0 };
        a.seconds += s; a.starts++; a.first = Math.min(a.first, e.startedAt); a.last = Math.max(a.last, e.startedAt); ar.set(an, a);
      }
    }
    const byS = (a, b) => b.seconds - a.seconds || b.starts - a.starts;
    return { seconds: sec, tracks: [...tr.values()].sort(byS), artists: [...ar.values()].sort(byS), trackMap: tr, artistMap: ar };
  }
  function energyOf(evs) {
    const sonic = root.AfterhoursSonic;
    if (!sonic?.isReal || !sonic.features) return null;
    const byKey = new Map(lib().map(t => [keyOf(t), t]));
    let w = 0, sum = 0; const seen = new Set();
    for (const e of evs) {
      const t = byKey.get(e.trackKey); if (!t) continue;
      let real = false; try { real = sonic.isReal(t); } catch {}
      if (!real) continue;
      const f = sonic.features(t); if (!f || !Number.isFinite(f.energy)) continue;
      const s = Math.max(1, num(e.listenedSeconds)); w += s; sum += f.energy * s; seen.add(e.trackKey);
    }
    return w ? { energy: sum / w, songs: seen.size } : null;
  }
  function summarize(evs, overall) {
    const t = tally(evs), mem = M();
    let distinctive = null;
    if (t.seconds > 0) {
      let best = 0;
      for (const s of t.tracks) {
        const o = overall.trackMap.get(s.key); if (!o || s.seconds < 60 || !overall.seconds) continue;
        const score = (s.seconds / t.seconds) / (o.seconds / overall.seconds);
        if (score > best) { best = score; distinctive = { title: s.title, artist: s.artist, ratio: score, seconds: s.seconds }; }
      }
      if (!distinctive || distinctive.ratio < 1.5) distinctive = null;
    }
    return {
      count: evs.length, seconds: t.seconds, minutes: Math.round(t.seconds / 60),
      sessions: mem ? mem.sessionize(evs).length : 0,
      topSongs: t.tracks.slice(0, 5).map(s => ({ title: s.title, artist: s.artist, minutes: Math.round(s.seconds / 60), starts: s.starts })),
      topArtists: t.artists.slice(0, 5).map(a => ({ name: a.name, minutes: Math.round(a.seconds / 60) })),
      distinctive, energy: energyOf(evs)
    };
  }
  const seasonOf = (m, y) => m === 11 ? { name: 'Winter', year: y + 1 } : m <= 1 ? { name: 'Winter', year: y } : m <= 4 ? { name: 'Spring', year: y } : m <= 7 ? { name: 'Summer', year: y } : { name: 'Autumn', year: y };

  const seasonLabel = (n, y) => n === 'Winter' ? 'Winter ' + (y - 1) + '-' + String(y).slice(2) : n + ' ' + y;

  function capsules() {
    const ev = events(), out = { months: [], seasons: [], monthsWithData: 0, seasonsWithData: 0 };
    if (!ev.length) return out;
    const overall = tally(ev), mBuckets = new Map(), sBuckets = new Map();
    for (const e of ev) {
      const d = new Date(e.startedAt), mk = d.getFullYear() + '-' + pad(d.getMonth() + 1);
      (mBuckets.get(mk) || mBuckets.set(mk, []).get(mk)).push(e);
      const s = seasonOf(d.getMonth(), d.getFullYear()), sk = s.year + '-' + s.name.toLowerCase();
      (sBuckets.get(sk) || sBuckets.set(sk, []).get(sk)).push(e);
    }
    const first = new Date(ev[0].startedAt), last = new Date(ev.at(-1).startedAt);
    for (let y = last.getFullYear(), m = last.getMonth(); y > first.getFullYear() || (y === first.getFullYear() && m >= first.getMonth());) {
      const mk = y + '-' + pad(m + 1), evs = mBuckets.get(mk);
      const base = { id: 'month:' + mk, label: MONTHS[m] + ' ' + y, key: mk };
      out.months.push(evs ? { ...base, empty: false, ...summarize(evs, overall) } : { ...base, empty: true, message: 'No listening recorded' });
      if (evs) out.monthsWithData++;
      if (--m < 0) { m = 11; y--; }
    }
    const fs = seasonOf(first.getMonth(), first.getFullYear()), ls = seasonOf(last.getMonth(), last.getFullYear());
    const idx = s => s.year * 4 + SEASONS.indexOf(s.name);
    for (let i = idx(ls); i >= idx(fs); i--) {
      const y = Math.floor(i / 4), n = SEASONS[i % 4], sk = y + '-' + n.toLowerCase(), evs = sBuckets.get(sk);
      const base = { id: 'season:' + sk, label: seasonLabel(n, y), key: sk };
      out.seasons.push(evs ? { ...base, empty: false, ...summarize(evs, overall) } : { ...base, empty: true, message: 'No listening recorded' });
      if (evs) out.seasonsWithData++;
    }
    return out;
  }

  function ytd(now = Date.now()) {
    const ev = events(), d = new Date(now), y = d.getFullYear();
    const startThis = new Date(y, 0, 1).getTime(), startLast = new Date(y - 1, 0, 1).getTime();
    const sameLast = new Date(y - 1, d.getMonth(), d.getDate(), d.getHours(), d.getMinutes(), d.getSeconds()).getTime();
    const period = (a, b) => {
      const inP = ev.filter(e => e.startedAt >= a && e.startedAt <= b);
      const before = new Set(ev.filter(e => e.startedAt < a && e.artist).map(e => clean(e.artist)));
      const t = tally(inP), M2 = M();
      let newArtists = 0; for (const a2 of t.artistMap.keys()) if (!before.has(a2)) newArtists++;
      return { events: inP.length, minutes: Math.round(t.seconds / 60), sessions: M2 ? M2.sessionize(inP).length : 0, uniqueSongs: t.tracks.length, newArtists };
    };
    const thisYear = period(startThis, now), lastYear = period(startLast, sameLast);
    const hasLast = lastYear.events > 0;
    const delta = k => hasLast ? thisYear[k] - lastYear[k] : null;
    return {
      year: y, lastYear: y - 1, thisYear, last: hasLast ? lastYear : null, hasLastYear: hasLast,
      deltas: { minutes: delta('minutes'), sessions: delta('sessions'), uniqueSongs: delta('uniqueSongs'), newArtists: delta('newArtists') },
      message: hasLast ? '' : 'No listening recorded for the same period in ' + (y - 1) + '.'
    };
  }

  function firstLast(now = Date.now()) {
    const ev = events(), t = tally(ev);
    const songs = t.tracks.map(s => ({ title: s.title, artist: s.artist, first: s.first, last: s.last, starts: s.starts }));
    const artists = t.artists.map(a => ({ name: a.name, first: a.first, last: a.last, starts: a.starts }));
    const today = new Date(now), y = today.getFullYear(), years = [];
    const doy = d => Math.floor((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(d.getFullYear(), 0, 0)) / DAY);
    const tdoy = doy(today), byYear = new Map();
    for (const e of ev) {
      const d = new Date(e.startedAt); if (d.getFullYear() >= y) continue;
      if (Math.abs(doy(d) - tdoy) <= WEEK_WINDOW) (byYear.get(d.getFullYear()) || byYear.set(d.getFullYear(), []).get(d.getFullYear())).push(e);
    }
    for (const [yr, evs] of [...byYear].sort((a, b) => b[0] - a[0])) years.push({ year: yr, plays: evs.length, songs: tally(evs).tracks.slice(0, 3).map(s => ({ title: s.title, artist: s.artist })) });
    return { songs, artists, thisWeekYearsAgo: years, message: years.length ? '' : 'No recordings from this week in earlier years.' };
  }

  function sessions() {
    const mem = M(); if (!mem) return [];
    return mem.sessionize(events()).map(s => ({
      id: 'session:' + s.start + ':' + s.device, start: s.start, end: s.end, seconds: s.seconds,
      minutes: Math.round(s.seconds / 60), starts: s.events.length,
      songs: new Set(s.events.map(e => e.trackKey)).size,
      preview: s.events.slice(0, 3).map(e => clean(e.title) || 'Untitled')
    }));
  }

  // ---------- resolving a capsule/session id to ordered events ----------
  function eventsFor(kind, id) {
    const ev = events(), mem = M();
    if (kind === 'session') {
      const s = mem.sessionize(ev).find(x => 'session:' + x.start + ':' + x.device === id);
      return s ? { events: s.events, label: 'Session ' + dateStr(s.start), file: 'session-' + new Date(s.start).getFullYear() + '-' + pad(new Date(s.start).getMonth() + 1) + '-' + pad(new Date(s.start).getDate()) + '-' + pad(new Date(s.start).getHours()) + pad(new Date(s.start).getMinutes()), ordered: true } : null;
    }
    const m = /^(month|season):(.+)$/.exec(id || ''); if (!m) return null;
    let evs, label;
    if (m[1] === 'month') {
      const [y, mo] = m[2].split('-').map(Number);
      evs = ev.filter(e => { const d = new Date(e.startedAt); return d.getFullYear() === y && d.getMonth() === mo - 1; });
      label = MONTHS[mo - 1] + ' ' + y;
    } else {
      const [ys, nm] = m[2].split('-'), y = Number(ys), name = SEASONS.find(s => s.toLowerCase() === nm);
      evs = ev.filter(e => { const d = new Date(e.startedAt), s = seasonOf(d.getMonth(), d.getFullYear()); return s.year === y && s.name === name; });
      label = seasonLabel(name, y);
    }
    if (!evs.length) return null;
    return { events: evs, label, file: slug(label), ordered: false, byListening: true };
  }
  function distinctOrdered(r) {
    const seen = new Set(), out = [];
    let src = r.events;
    if (r.byListening) {
      const t = tally(r.events); const order = new Map(t.tracks.map((s, i) => [s.key, i]));
      src = r.events.slice().sort((a, b) => order.get(a.trackKey) - order.get(b.trackKey) || a.startedAt - b.startedAt);
    }
    for (const e of src) if (!seen.has(e.trackKey)) { seen.add(e.trackKey); out.push(e); }
    return out;
  }

  // ---------- replay ----------
  function replay(sessionId) {
    const r = eventsFor('session', sessionId);
    if (!r) return { ok: false, queued: [], unavailable: [], message: 'That session could not be found.' };
    const byKey = new Map(lib().map(t => [keyOf(t), t]));
    const queued = [], unavailable = [], ids = [];
    for (const e of distinctOrdered(r)) {
      const t = byKey.get(e.trackKey), item = { title: clean(e.title) || 'Untitled', artist: clean(e.artist) };
      if (t && isPlayable(t)) { queued.push(item); ids.push(t.id); } else unavailable.push(item);
    }
    let add = [];
    if (ids.length) {
      add = ids.filter(id => !queue.includes(id));
      try { AfterhoursQueue.add(add); persist(); renderQueue(); } catch (e) { return { ok: false, queued: [], unavailable, message: 'Could not add to the queue.' }; }
      try { toast?.(add.length ? 'Queued ' + add.length + ' song' + (add.length === 1 ? '' : 's') + ' from this session' : 'These songs are already in Up Next'); } catch {}
    }
    const message = ids.length
      ? (add.length ? 'Queued ' + add.length + ' in original order.' : 'Already in Up Next.') + ' Nothing is playing until you press play.' + (unavailable.length ? ' ' + unavailable.length + ' no longer available.' : '')
      : 'None of this session\'s songs are available to play.';
    return { ok: ids.length > 0, queued, unavailable, message };
  }

  // ---------- export ----------
  function buildExport(kind, id, format) {
    const r = eventsFor(kind, id); if (!r) return null;
    const list = distinctOrdered(r).map(e => ({ title: clean(e.title) || 'Untitled', artist: clean(e.artist) }));
    const fmt = String(format || 'm3u8').toLowerCase() === 'json' ? 'json' : 'm3u8';
    const filename = 'afterhours-memory-' + r.file + (fmt === 'json' ? '.json' : '.m3u8');
    let content, type;
    if (fmt === 'json') {
      content = JSON.stringify({ name: r.label, kind, exportedAt: new Date().toISOString(), note: 'Titles and artists only. No URLs or listening timestamps.', songs: list }, null, 2);
      type = 'application/json';
    } else {
      content = ['#EXTM3U', '#PLAYLIST:Afterhours Memory - ' + r.label, ...list.map(s => '#EXTINF:-1,' + (s.artist ? s.artist + ' - ' : '') + s.title)].join('\n') + '\n';
      type = 'audio/x-mpegurl';
    }
    return { filename, content, type, count: list.length, format: fmt };
  }
  // User-initiated only: called from a button or explicitly by the caller.
  function exportPlaylist(kind, id, format) {
    const x = buildExport(kind, id, format);
    if (!x) return { ok: false, message: 'Nothing recorded to export.' };
    try {
      const url = URL.createObjectURL(new Blob([x.content], { type: x.type + ';charset=utf-8' }));
      const a = document.createElement('a'); a.href = url; a.download = x.filename; a.hidden = true;
      document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000);
    } catch (e) { return { ok: false, message: 'Download failed.', ...x }; }
    return { ok: true, ...x };
  }

  // ---------- UI ----------
  const CSS = `
.m2-root{margin:8px 0 4px;padding-top:18px;border-top:1px solid #ffffff14;display:grid;gap:12px}
.m2-root h3{font-size:19px;margin:0;letter-spacing:-.03em}
.m2-sub{font-size:12px;color:#aab5b4;line-height:1.45;margin:0}
.m2-tabs{display:flex;gap:6px;overflow-x:auto;-webkit-overflow-scrolling:touch;scrollbar-width:none;padding-bottom:2px}
.m2-tabs::-webkit-scrollbar{display:none}
.m2-tabs button,.m2-btn{flex:none;border:1px solid #ffffff25;background:#22282b;color:#e7f1e8;padding:9px 13px;border-radius:999px;font-size:12px;cursor:pointer;min-height:36px}
.m2-tabs button[aria-selected=true]{background:#c3ef87;color:#19261a;border-color:#c3ef87;font-weight:700}
.m2-btn.m2-go{background:#c3ef87;color:#19261a;border-color:#c3ef87;font-weight:700}
.m2-btn:disabled{opacity:.55}
.m2-panel{display:grid;gap:10px;min-width:0}
.m2-card{background:#1e2428;border:1px solid #ffffff0d;border-radius:14px;padding:12px;display:grid;gap:7px;min-width:0}
.m2-card.m2-empty{opacity:.75}
.m2-card h4{margin:0;font-size:15px}
.m2-row{display:flex;justify-content:space-between;gap:10px;font-size:12px;color:#d6dfdd;min-width:0}
.m2-row span{overflow:hidden;text-overflow:ellipsis;min-width:0}
.m2-row strong{flex:none;color:#fff}
.m2-actions{display:flex;gap:6px;flex-wrap:wrap}
.m2-note{font-size:12px;color:#c3ef87;line-height:1.45;margin:0}
.m2-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px}
.m2-stat{background:#1e2428;border:1px solid #ffffff0d;border-radius:12px;padding:10px;display:grid;gap:3px}
.m2-stat span{font-size:11px;color:#aab5b4}.m2-stat strong{font-size:20px}.m2-stat small{font-size:11px;color:#c3ef87}
.m2-input{width:100%;box-sizing:border-box;background:#14171b;border:1px solid #ffffff25;color:#f2f4f2;border-radius:10px;padding:9px 11px;font-size:16px}
@media (max-width:520px){.m2-card{padding:10px}}`;

  let host = null, tab = 'capsules', filter = '', seasonView = false, notes = new Map();
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt !== undefined) e.textContent = txt; return e; };
  const btn = (txt, fn, cls) => { const b = el('button', 'm2-btn' + (cls ? ' ' + cls : ''), txt); b.type = 'button'; b.onclick = fn; return b; };
  const row = (a, b) => { const r = el('div', 'm2-row'); r.append(el('span', '', a), el('strong', '', b)); return r; };
  const signed = n => n === null ? '' : (n > 0 ? '+' : '') + n;

  function emptyState(msg) { return el('p', 'm2-sub', msg); }
  function exportButtons(kind, id, card) {
    const a = el('div', 'm2-actions'), note = el('p', 'm2-note'); note.hidden = true;
    for (const f of ['m3u8', 'json']) a.append(btn('Export .' + f, () => { const r = exportPlaylist(kind, id, f); note.hidden = false; note.textContent = r.ok ? 'Saved ' + r.filename + ' (' + r.count + ' songs, titles and artists only).' : r.message; }));
    card.append(a, note);
  }

  function capsuleCard(c, kind) {
    const card = el('div', 'm2-card' + (c.empty ? ' m2-empty' : ''));
    card.append(el('h4', '', c.label));
    if (c.empty) { card.append(el('p', 'm2-sub', c.message)); return card; }
    card.append(row(c.minutes + ' min listened', c.sessions + ' session' + (c.sessions === 1 ? '' : 's')));
    card.append(el('p', 'm2-sub', 'Top songs'));
    for (const s of c.topSongs) card.append(row(s.title + (s.artist ? ' · ' + s.artist : ''), s.minutes + ' min'));
    card.append(el('p', 'm2-sub', 'Top artists'));
    for (const a of c.topArtists) card.append(row(a.name, a.minutes + ' min'));
    card.append(c.distinctive
      ? el('p', 'm2-note', 'Distinctive: ' + c.distinctive.title + (c.distinctive.artist ? ' · ' + c.distinctive.artist : '') + ' (' + c.distinctive.ratio.toFixed(1) + 'x its usual share)')
      : el('p', 'm2-sub', 'No standout song in this period.'));
    if (c.energy) card.append(el('p', 'm2-sub', 'Energy ' + c.energy.energy.toFixed(2) + ' (0 to 1) from ' + c.energy.songs + ' measured song' + (c.energy.songs === 1 ? '' : 's')));
    exportButtons(kind, c.id, card);
    return card;
  }

  function paintCapsules(p) {
    const c = capsules();
    if (!c.months.length) { p.append(emptyState('No listening recorded yet.')); return; }
    const bar = el('div', 'm2-actions');
    const mb = btn('Months (' + c.monthsWithData + ' with data)', () => { seasonView = false; draw(); });
    const sb = btn('Seasons (' + c.seasonsWithData + ' with data)', () => { seasonView = true; draw(); });
    (seasonView ? sb : mb).classList.add('m2-go'); bar.append(mb, sb); p.append(bar);
    for (const x of (seasonView ? c.seasons : c.months)) p.append(capsuleCard(x, seasonView ? 'season' : 'month'));
  }

  function paintYtd(p) {
    const y = ytd();
    p.append(el('p', 'm2-sub', 'January 1 to today, ' + y.year + ', compared with the same stretch of ' + y.lastYear + '.'));
    const g = el('div', 'm2-grid');
    for (const [label, k] of [['Minutes', 'minutes'], ['Sessions', 'sessions'], ['Unique songs', 'uniqueSongs'], ['New artists', 'newArtists']]) {
      const s = el('div', 'm2-stat'); s.append(el('span', '', label), el('strong', '', String(y.thisYear[k])));
      s.append(el('small', '', y.hasLastYear ? signed(y.deltas[k]) + ' vs ' + y.last[k] + ' in ' + y.lastYear : 'No ' + y.lastYear + ' data'));
      g.append(s);
    }
    p.append(g);
    if (!y.hasLastYear) p.append(el('p', 'm2-note', y.message));
    p.append(el('p', 'm2-sub', 'New artists are ones first heard in the period, within recorded history only.'));
  }

  function paintFirstLast(p) {
    const f = firstLast();
    const wk = el('div', 'm2-card'); wk.append(el('h4', '', 'This week years ago'));
    if (!f.thisWeekYearsAgo.length) wk.append(el('p', 'm2-sub', f.message));
    for (const y of f.thisWeekYearsAgo) wk.append(row(y.year + ' · ' + y.songs.map(s => s.title).join(', '), y.plays + ' plays'));
    p.append(wk);
    const inp = el('input', 'm2-input'); inp.type = 'search'; inp.placeholder = 'Find a song or artist'; inp.value = filter; inp.setAttribute('aria-label', 'Find a song or artist');
    const list = el('div', 'm2-panel');
    const fill = () => {
      list.replaceChildren(); const q = filter.toLowerCase();
      const songs = f.songs.filter(s => !q || (s.title + ' ' + s.artist).toLowerCase().includes(q)).slice(0, 25);
      const artists = f.artists.filter(a => !q || a.name.toLowerCase().includes(q)).slice(0, 15);
      if (!songs.length && !artists.length) { list.append(emptyState(f.songs.length ? 'No match in your recorded history.' : 'No listening recorded yet.')); return; }
      if (artists.length) { list.append(el('p', 'm2-sub', 'Artists')); for (const a of artists) { const c = el('div', 'm2-card'); c.append(el('h4', '', a.name), row('First heard', dateStr(a.first)), row('Last heard', dateStr(a.last))); list.append(c); } }
      if (songs.length) { list.append(el('p', 'm2-sub', 'Songs')); for (const s of songs) { const c = el('div', 'm2-card'); c.append(el('h4', '', s.title + (s.artist ? ' · ' + s.artist : '')), row('First heard', dateStr(s.first)), row('Last heard', dateStr(s.last)), row('Plays', String(s.starts))); list.append(c); } }
    };
    inp.oninput = () => { filter = inp.value; fill(); };
    p.append(inp, list); fill();
  }

  function paintSessions(p) {
    const ss = sessions();
    if (!ss.length) { p.append(emptyState('No sessions recorded yet.')); return; }
    p.append(el('p', 'm2-sub', 'Replay adds the still-playable songs to your queue, in original order. Nothing plays until you press play.'));
    for (const s of ss.slice(0, 60)) {
      const c = el('div', 'm2-card'); c.append(el('h4', '', dateStr(s.start) + ' · ' + new Date(s.start).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })));
      c.append(row(s.songs + ' song' + (s.songs === 1 ? '' : 's') + ' · ' + s.starts + ' start' + (s.starts === 1 ? '' : 's'), mins(s.seconds)));
      c.append(el('p', 'm2-sub', s.preview.join(' · ')));
      const note = el('p', 'm2-note'); note.hidden = true;
      const a = el('div', 'm2-actions');
      a.append(btn('Replay', () => {
        const r = replay(s.id); note.hidden = false;
        note.textContent = r.message + (r.unavailable.length ? ' Unavailable: ' + r.unavailable.map(u => u.title).join(', ') + '.' : '');
      }, 'm2-go'));
      for (const f of ['m3u8', 'json']) a.append(btn('Export .' + f, () => { const r = exportPlaylist('session', s.id, f); note.hidden = false; note.textContent = r.ok ? 'Saved ' + r.filename + ' (titles and artists only).' : r.message; }));
      c.append(a, note); p.append(c);
    }
    if (ss.length > 60) p.append(el('p', 'm2-sub', 'Showing the 60 most recent of ' + ss.length + ' sessions.'));
  }

  function draw() {
    if (!host) return;
    const st = status();
    host.statusEl.textContent = st.events
      ? st.events + ' recorded events, ' + dateStr(st.earliest) + ' to ' + dateStr(st.latest) + '. ' + (st.loading ? 'Reading older encrypted history...' : st.complete ? 'Archive fully read.' : 'History may be partial.') + (st.error ? ' ' + st.error : '')
      : (st.loading ? 'Reading encrypted history...' : 'No listening events recorded yet. ' + (st.error || ''));
    host.loadBtn.hidden = st.complete; host.loadBtn.disabled = st.loading;
    for (const b of host.tabs.children) b.setAttribute('aria-selected', String(b.dataset.tab === tab));
    host.panel.replaceChildren();
    ({ capsules: paintCapsules, ytd: paintYtd, first: paintFirstLast, sessions: paintSessions })[tab](host.panel);
  }
  async function refresh() { draw(); await load(); draw(); }

  function build() {
    const r = el('section', 'm2-root'); r.setAttribute('aria-label', 'Memory 2.0');
    r.append(el('h3', '', 'Memory 2.0'), el('p', 'm2-sub', 'Capsules, comparisons and replays from your real listening. Missing periods stay empty.'));
    const tabs = el('div', 'm2-tabs'); tabs.setAttribute('role', 'tablist');
    for (const [k, l] of [['capsules', 'Capsules'], ['ytd', 'Year to date'], ['first', 'First & last'], ['sessions', 'Sessions']]) {
      const b = el('button', '', l); b.type = 'button'; b.dataset.tab = k; b.setAttribute('role', 'tab'); b.onclick = () => { tab = k; draw(); }; tabs.append(b);
    }
    const statusEl = el('p', 'm2-sub'); statusEl.setAttribute('role', 'status');
    const loadBtn = btn('Read older encrypted history', () => refresh()); loadBtn.hidden = true;
    const panel = el('div', 'm2-panel');
    r.append(tabs, statusEl, loadBtn, panel);
    host = { root: r, tabs, statusEl, loadBtn, panel };
    return r;
  }

  function inject() {
    const dlg = document.querySelector('dialog.memory-dialog'); if (!dlg) return;
    if (!document.getElementById('m2-style')) { const s = el('style', '', CSS); s.id = 'm2-style'; document.head.append(s); }
    let r = dlg.querySelector('.m2-root');
    if (!r) { r = host?.root || build(); (dlg.querySelector('.mem-shell') || dlg).append(r); }
    if (!dlg.__m2) {
      dlg.__m2 = true;
      new MutationObserver(() => { if (dlg.open && !dlg.querySelector('.m2-root')) inject(); else if (dlg.open) refresh(); }).observe(dlg, { attributes: true, attributeFilter: ['open'] });
    }
    if (dlg.open) refresh(); else draw();
  }
  function watch() {
    inject();
    new MutationObserver(() => { if (!document.querySelector('.m2-root')) inject(); }).observe(document.body, { childList: true });
  }

  root.AfterhoursMemory2 = { capsules, ytd, firstLast, sessions, replay, exportPlaylist, load, status, buildExport };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.AfterhoursMemory2;
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', watch); else watch();
  }
})(typeof window === 'undefined' ? globalThis : window);
