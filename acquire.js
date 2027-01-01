'use strict';
(() => {
  if (window.AfterhoursAcquire) return;
  const SEEN_KEY = 'afterhours:acquire-seen-v1';
  const JUNK = /\b(karaoke|tribute|made popular by|cover|8[\s-]?bit|lullaby|sped[\s-]?up|slowed|nightcore|instrumental version|originally performed)\b/i;
  const doc = document;
  const q = s => doc.querySelector(s);
  const E = s => (typeof esc === 'function' ? esc(s) : String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
  const N = s => (typeof norm === 'function' ? norm(s) : String(s ?? '').normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]/gu, ''));
  const keyOf = t => N(t.title) + '|' + N(t.artist);
  const fmtT = s => (typeof fmt === 'function' ? fmt(s) : Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0'));
  const rows = () => { let a = [], b = []; try { a = tracks || []; } catch {} try { b = requestedRows || []; } catch {} return [a, b]; };
  const isPlayable = t => { try { return playable(t); } catch { return !!(t?.src || t?.blob || t?.vault) && !t.missing; } };

  const style = doc.createElement('style');
  style.textContent = `
.acq-panel{margin:18px 0 8px;border:1px solid var(--line,#282830);border-radius:18px;background:linear-gradient(160deg,#ffffff0b,#ffffff03);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);padding:16px;font-family:'DM Sans',system-ui,sans-serif}
.acq-panel>summary{list-style:none;cursor:pointer;font-weight:600}.acq-panel>summary::-webkit-details-marker{display:none}
.acq-head{display:flex;align-items:baseline;gap:10px;flex-wrap:wrap}.acq-head h3{margin:0;font:600 17px 'Space Grotesk','DM Sans',sans-serif}.acq-head span{color:var(--muted,#9999a7);font-size:12px}
.acq-panel:not([open])>.acq-body{display:none}
.acq-body{margin-top:12px;display:grid;gap:8px}
.acq-item{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:10px;align-items:center;padding:11px 12px;border:1px solid var(--line,#282830);border-radius:14px;background:#00000026}
.acq-item strong{display:block;font-size:14px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.acq-item small{display:block;margin-top:3px;color:var(--muted,#9999a7);font-size:12px;line-height:1.35}
.acq-item em{font-style:normal;color:var(--accent,#c3ef87)}
.acq-btn{border:1px solid var(--accent,#c3ef87);background:color-mix(in srgb,var(--accent,#c3ef87) 16%,transparent);color:var(--accent,#c3ef87);border-radius:999px;padding:8px 15px;font-weight:600;cursor:pointer;white-space:nowrap;min-height:38px}
.acq-btn:disabled{opacity:.5;cursor:not-allowed;border-color:var(--line,#282830);color:var(--muted,#9999a7);background:none;font-weight:500;font-size:12px;white-space:normal;max-width:130px}
.acq-btn.ghost{background:none}
.acq-msg{color:var(--muted,#9999a7);font-size:13px;padding:6px 2px}
.acq-skel{height:58px;border-radius:14px;background:linear-gradient(90deg,#ffffff08,#ffffff18,#ffffff08);background-size:200% 100%;animation:acqsh 1.4s linear infinite}
@keyframes acqsh{to{background-position:-200% 0}}
.acq-note{color:var(--muted,#9999a7);font-size:11px;margin-top:2px}
html.acq-covered .acq-tray,html.hub-overlay-open .acq-tray{display:none!important}.acq-tray{position:fixed;z-index:58;right:16px;bottom:96px;max-width:min(360px,calc(100vw - 32px));font-family:'DM Sans',system-ui,sans-serif}
.acq-pill{display:flex;align-items:center;gap:8px;border:1px solid color-mix(in srgb,var(--accent,#c3ef87) 55%,transparent);background:#16161cdd;backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px);color:var(--text,#f3f1f4);border-radius:999px;padding:8px 14px;font-size:13px;cursor:pointer;box-shadow:0 8px 24px #0006;margin-left:auto}
.acq-dot{width:8px;height:8px;border-radius:50%;background:var(--accent,#c3ef87);animation:acqp 1.6s ease-in-out infinite}
@keyframes acqp{50%{opacity:.3}}
.acq-list{margin:0 0 8px;padding:10px;border:1px solid var(--line,#282830);border-radius:16px;background:#16161cf0;backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px);display:grid;gap:8px;box-shadow:0 10px 30px #0007}
.acq-list div{font-size:13px}.acq-list small{display:block;color:var(--muted,#9999a7);font-size:12px;margin-top:2px}
.acq-snack{display:flex;gap:10px;align-items:center;justify-content:space-between;margin:0 0 8px;padding:10px 12px;border-radius:14px;border:1px solid var(--accent,#c3ef87);background:#16161cf5;font-size:13px;box-shadow:0 10px 30px #0007}
@media(max-width:820px){.acq-tray{left:14px;right:14px;max-width:none;bottom:calc(var(--mobile-nav-h,60px) + var(--mobile-player-h,76px) + env(safe-area-inset-bottom,0px) + 14px)}.acq-panel{padding:13px;border-radius:16px}.acq-item{grid-template-columns:1fr}.acq-item .acq-btn{justify-self:start}.acq-btn:disabled{max-width:none}}
@media(prefers-reduced-motion:reduce){.acq-skel,.acq-dot{animation:none}}`;
  doc.head.appendChild(style);

  // ---------- query understanding ----------
  function parse(raw) {
    const s = raw.trim().replace(/\s+/g, ' ');
    let m = s.split(/\s+[-–—]\s+/);
    if (m.length === 2 && m[0] && m[1]) return { kind: 'pair', opts: [{ title: m[0], artist: m[1] }, { title: m[1], artist: m[0] }] };
    m = s.split(/\s+by\s+/i);
    if (m.length === 2 && m[0] && m[1]) return { kind: 'pair', opts: [{ title: m[0], artist: m[1] }, { title: m[1], artist: m[0] }] };
    return { kind: 'bare', title: s };
  }

  // ---------- metadata calls, serialised ----------
  let chain = Promise.resolve(), lastCall = 0;
  function meta(route, params) {
    const run = async () => {
      const wait = lastCall + 1250 - Date.now();
      if (wait > 0) await new Promise(r => setTimeout(r, wait));
      lastCall = Date.now();
      try { return await window.AfterhoursStats.metadata(route, params); } finally { lastCall = Date.now(); }
    };
    const p = chain.then(run, run);
    chain = p.catch(() => {});
    return p;
  }

  // ---------- ranking ----------
  const strip = s => String(s || '').replace(/\(.*?\)|\[.*?\]/g, ' ').replace(/\b(feat|ft|featuring)\.?\s.*$/i, ' ').replace(/\s[-–]\s.*(remaster|version|mix|edit|live|mono|stereo).*$/i, ' ');
  const nt = s => N(strip(s));
  const toks = s => new Set(String(strip(s)).toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean));
  function sim(a, b) {
    const x = nt(a), y = nt(b);
    if (!x || !y) return 0;
    if (x === y) return 1;
    if (x.includes(y) || y.includes(x)) return 0.6 + 0.3 * Math.min(x.length, y.length) / Math.max(x.length, y.length);
    const A = toks(a), B = toks(b);
    let i = 0; A.forEach(t => { if (B.has(t)) i++; });
    const u = A.size + B.size - i;
    return u ? 0.7 * i / u : 0;
  }
  const firstRelease = r => {
    const rel = (r.releases || []).filter(x => x?.date).sort((a, b) => String(a.date).localeCompare(String(b.date)))[0];
    return rel || (r.releases || [])[0] || null;
  };
  const yearOf = r => { const d = firstRelease(r)?.date || r.date; const y = parseInt(String(d || '').slice(0, 4), 10); return y > 1900 ? y : null; };
  function rank(list, query, want) {
    const wantJunk = JUNK.test(query);
    const seen = new Map(), pop = new Map();
    // Popularity proxy from real MusicBrainz data: how many releases carry the recording,
    // summed across duplicate recordings of the same song by the same artist. The original
    // hit sits on many albums/compilations; obscure same-title songs on one or two.
    const rc = x => Number.isFinite(x.releaseCount) ? x.releaseCount : (x.releases?.length || 0);
    list.forEach(r => {
      if (!r?.title || !r.artist) return;
      if (!wantJunk && JUNK.test(r.title + ' ' + r.artist + ' ' + (r.tags || []).join(' '))) return;
      const k = keyOf(r), old = seen.get(k);
      pop.set(k, (pop.get(k) || 0) + rc(r));
      const score = x => (x.duration ? 2 : 0) + (x.releases?.length ? 1 : 0) - (yearOf(x) || 3000) / 10000;
      if (!old || score(r) > score(old)) seen.set(k, r);
    });
    const arr = [...seen.values()];
    const years = arr.map(yearOf).filter(Boolean), minY = Math.min(...years, 3000), maxY = Math.max(...years, 0);
    const qn = N(query);
    const maxPop = Math.max(1, ...arr.map(r => pop.get(keyOf(r)) || 0));
    return arr.map(r => {
      let s = 0;
      const p = pop.get(keyOf(r)) || 0;
      s += 3.5 * Math.log2(1 + p) / Math.log2(1 + maxPop);
      if (want.title) s += sim(r.title, want.title) * 5;
      if (want.artist) s += sim(r.artist, want.artist) * 3;
      else if (want.title && N(r.artist) && qn.includes(N(r.artist))) s += 1.5;
      if (want.artistOnly) s += sim(r.artist, want.artistOnly) * 4;
      if (r.duration) s += 1;
      if (r.releases?.length) s += 1;
      const y = yearOf(r);
      if (y && maxY > minY) s += 1.5 * (1 - (y - minY) / (maxY - minY)); else if (y) s += 0.75;
      return { r, s, titleSim: want.title ? sim(r.title, want.title) : 0 };
    }).sort((a, b) => b.s - a.s);
  }

  async function lookup(query) {
    const p = parse(query);
    if (!window.AfterhoursStats?.metadata) throw new Error('Metadata service is unavailable.');
    if (p.kind === 'pair') {
      let best = [];
      for (let i = 0; i < p.opts.length; i++) {
        const o = p.opts[i];
        const d = await meta('match', o);
        const ranked = rank(d.recordings || [], query, o);
        if (ranked.length && ranked[0].titleSim >= 0.6) return ranked.slice(0, 6).map(x => x.r);
        if (!best.length) best = ranked;
      }
      return best.slice(0, 6).map(x => x.r);
    }
    const d = await meta('discover', { title: p.title });
    let ranked = rank(d.recordings || [], query, { title: p.title });
    if (!ranked.length || ranked[0].titleSim < 0.6) {
      const d2 = await meta('discover', { artist: p.title });
      const byArtist = rank(d2.recordings || [], query, { artistOnly: p.title }).filter(x => sim(x.r.artist, p.title) >= 0.6);
      ranked = byArtist.length ? byArtist.concat(ranked) : ranked;
    }
    return ranked.slice(0, 6).map(x => x.r);
  }

  // ---------- state helpers ----------
  const reqs = () => { try { return window.AfterhoursDiscovery?.requests?.() || []; } catch { return []; } };
  const authorised = () => reqs().filter(x => x && x.licenseConfirmed !== false);
  function libraryTrack(t) {
    const k = keyOf(t), [a, b] = rows();
    return a.concat(b).find(x => isPlayable(x) && (window.AfterhoursNames?.faces(x) || [x]).some(f => keyOf(f) === k)) || null;
  }
  // A request for another version of a song you own is only there once that version is (tracker.js knows its number).
  const landed = x => x.another ? window.AfterhoursTracker?.inLibrary?.(x) || null : libraryTrack(x), markOf = x => x.another ? x.id : keyOf(x);
  const isRequested = r => authorised().some(x => (r.id && x.recordingId === r.id) || keyOf(x) === keyOf(r));

  // ---------- search panel ----------
  const cache = new Map();
  let panel = null, token = 0, timer = null;
  function removePanel() { token++; panel?.remove(); panel = null; }
  function hostEl() { return q('#empty') || q('#rows')?.closest('table'); }
  function mount(open) {
    if (panel && panel.isConnected) return panel;
    const host = q('#libraryListing');
    if (!host) return null;
    panel = doc.createElement('details');
    panel.className = 'acq-panel';
    panel.open = open;
    panel.setAttribute('aria-live', 'polite');
    const after = q('#empty');
    (after && after.parentNode === host ? after : host.lastElementChild)?.after(panel);
    if (!panel.isConnected) host.appendChild(panel);
    return panel;
  }
  function matchState(query) {
    const nq = N(query), p = parse(query);
    const [a, b] = rows();
    const all = a.concat(b).filter(t => isPlayable(t) && (N(t.title).includes(nq) || N(t.artist).includes(nq)));
    if (!all.length) return 'none';
    const want = p.kind === 'pair' ? p.opts : [{ title: p.title }];
    const strong = all.some(t => want.some(o => (N(t.title) === N(o.title) || (!o.artist && N(t.title).startsWith(nq))) && (!o.artist || N(t.artist).includes(N(o.artist)))) || N(t.artist) === nq);
    return strong ? 'strong' : 'weak';
  }
  function header(inner, sub) { return `<summary class="acq-head"><h3>${inner}</h3><span>${sub || ''}</span></summary>`; }

  function itemHTML(r, i) {
    const rel = firstRelease(r), y = yearOf(r);
    const inLib = libraryTrack(r), reqd = !inLib && isRequested(r);
    const bits = [r.duration ? fmtT(r.duration) : 'duration unknown'];
    if (rel?.title) bits.push('first on ' + E(rel.title) + (y ? ' (' + y + ')' : ''));
    else if (y) bits.push(String(y));
    if (r.tags?.length) bits.push(E(r.tags.slice(0, 3).join(', ')));
    let act;
    if (inLib) act = `<span><em>In your library</em> <button class="acq-btn ghost" data-acq-play="${i}">Play</button></span>`;
    else if (reqd) act = `<small><em>Requested · waiting for pipeline</em></small>`;
    else if (!r.duration || !r.releases?.length) act = `<button class="acq-btn" disabled title="Needs a duration and a release to verify the exact recording">${!r.duration ? 'No duration, can’t verify' : 'No release, can’t verify'}</button>`;
    else act = `<button class="acq-btn" data-acq-get="${i}" aria-label="Get ${E(r.title)} by ${E(r.artist)}">Get</button>`;
    return `<div class="acq-item"><div><strong>${E(r.title)}</strong><small>${E(r.artist)}</small><small>${bits.join(' · ')}</small></div>${act}</div>`;
  }

  function showResults(el, list, query) {
    el.__list = list;
    el.querySelector('.acq-body').innerHTML = list.length
      ? list.map(itemHTML).join('') + '<div class="acq-note">Public MusicBrainz data. Getting a song asks for your explicit authorization first; nothing is downloaded automatically.</div>'
      : `<div class="acq-msg">No exact recordings found for “${E(query)}”. Try “title - artist”.</div>`;
  }
  function showError(el, e, query) {
    const m = String(e?.message || e);
    const locked = /unlock/i.test(m), busy = /busy|429|rate/i.test(m);
    el.querySelector('.acq-body').innerHTML = `<div class="acq-msg">${locked ? 'Unlock your library to request songs.' : busy ? 'The music directory is busy. Try again in a moment.' : 'Couldn’t reach the music directory. Check your connection and try again.'}</div>${locked ? '' : '<div><button class="acq-btn ghost" data-acq-retry>Retry</button></div>'}`;
    el.querySelector('[data-acq-retry]')?.addEventListener('click', () => { cache.delete(query); search(query, true); });
  }

  async function search(query, force) {
    query = String(query || '').trim();
    if (query.length < 3 || window.AfterhoursPersonalSearch?.parseIntent(query)) return removePanel();
    const state = matchState(query);
    if (state === 'strong') return removePanel();
    const my = ++token;
    const el = mount(state === 'none');
    if (!el) return;
    el.open = state === 'none' || el.open;
    el.innerHTML = header(state === 'none' ? 'Not in your library yet — get it' : 'Looking for something else?', state === 'none' ? 'via Soulseek, with your authorization' : 'Search public music data') + '<div class="acq-body"></div>';
    const body = el.querySelector('.acq-body');
    el.__q = query;
    if (cache.has(query) && !force) { showResults(el, cache.get(query), query); return; }
    body.innerHTML = '<div class="acq-skel"></div><div class="acq-skel"></div><div class="acq-skel"></div>';
    try {
      const list = await lookup(query);
      cache.set(query, list);
      if (my !== token || !el.isConnected || q('#search')?.value.trim() !== query) return;
      showResults(el, list, query);
    } catch (e) {
      if (my === token && el.isConnected && q('#search')?.value.trim() === query) showError(el, e, query);
    }
  }

  // Opens the existing authorization dialog for one ranked recording (dated releases first).
  function getRecording(r) {
    const rels = (r.releases || []).slice().sort((a, b) => (a.date ? 0 : 1) - (b.date ? 0 : 1) || String(a.date || '').localeCompare(String(b.date || '')));
    window.AfterhoursDiscovery?.request?.(Object.assign({}, r, { releases: rels }));
  }
  const statusOf = r => libraryTrack(r) ? 'library' : isRequested(r) ? 'requested' : (!r.duration || !r.releases?.length) ? 'unverifiable' : 'ok';
  doc.addEventListener('click', e => {
    const g = e.target.closest?.('[data-acq-get]'), pl = e.target.closest?.('[data-acq-play]');
    const el = e.target.closest?.('.acq-panel');
    if (!el || !el.__list) return;
    if (g) {
      const r = el.__list[+g.dataset.acqGet];
      if (!r) return;
      if (window.AfterhoursDiscovery?.request) getRecording(r);
      else {
        q('[data-view="studio"]')?.click();
        const dq = q('#discoverQuery'); if (dq) { dq.value = r.artist; dq.focus(); }
        try { toast('Request it from Beyond your library below.'); } catch {}
      }
    } else if (pl) {
      const t = libraryTrack(el.__list[+pl.dataset.acqPlay]);
      if (t) try { playTrack(t); } catch {}
    }
  });

  function onInput() {
    clearTimeout(timer);
    // findall.js shows the full catalogue (and falls back to search() itself when it can't).
    if (window.AfterhoursFind) return removePanel();
    const v = q('#search')?.value.trim() || '';
    if (v.length < 3 || window.AfterhoursPersonalSearch?.isPrivateDraft(v)) return removePanel();
    timer = setTimeout(() => { if (q('#search')?.value.trim() === v) search(v); }, 650);
  }
  q('#search')?.addEventListener('input', onInput);

  // ---------- Incoming tray ----------
  let tray = null, listOpen = false, lastRefresh = 0, pipe = null, busy = false;
  const readSeen = () => { try { const v = localStorage.getItem(SEEN_KEY); return v === null ? null : new Set(JSON.parse(v)); } catch { return new Set(); } };
  const writeSeen = s => { try { localStorage.setItem(SEEN_KEY, JSON.stringify([...s])); } catch {} };

  function stageOf(x) {
    if (!pipe) return ['Requested', 'Waiting for your library pipeline'];
    if (pipe.online && pipe.pending > 0) return ['Searching Soulseek', 'Pipeline is online'];
    return ['Requested', 'Waiting for your library pipeline'];
  }
  function snack(t, request = t) {
    const announce = () => { if (window.AfterhoursTracker?.arrived) { try { window.AfterhoursTracker.arrived(t, request); } catch {} } else { try { toast('Now in your library: ' + t.title); } catch {} } };
    if (!tray) return announce(); // the tray isn't drawn yet: still say it arrived
    const d = doc.createElement('div');
    d.className = 'acq-snack';
    d.innerHTML = `<span>Now in your library: <b>${E(t.title)}</b></span><button class="acq-btn ghost">Play</button>`;
    d.querySelector('button').onclick = () => { try { playTrack(isPlayable(t) ? t : libraryTrack(t) || t); } catch {} d.remove(); };
    tray.prepend(d);
    setTimeout(() => d.remove(), 12000);
    if (window.AfterhoursTracker?.arrived) { try { window.AfterhoursTracker.arrived(t, request); } catch {} } else { try { toast('Now in your library: ' + t.title); } catch {} }
  }
  function drawTray(pending) {
    if (!tray) {
      tray = doc.createElement('div');
      tray.className = 'acq-tray';
      tray.setAttribute('aria-live', 'polite');
      doc.body.appendChild(tray);
      tray.addEventListener('click', e => { if (e.target.closest('.acq-pill')) { if (window.AfterhoursTracker?.open) return window.AfterhoursTracker.open(); listOpen = !listOpen; poll(true); } });
    }
    // No floating pill: in-flight requests live on the Requests page in the sidebar.
    // The tray only hosts the brief "Now in your library" arrival snack.
    tray.querySelectorAll('.acq-list,.acq-pill').forEach(n => n.remove());
  }

  async function poll(light) {
    if (busy) return;
    busy = true;
    try {
      const items = authorised();
      let pending = items.filter(x => !landed(x));
      if (!light && pending.length && window.AfterhoursVault?.refresh && Date.now() - lastRefresh > 120000) {
        lastRefresh = Date.now();
        try { if (window.AfterhoursRefreshLibrary) await window.AfterhoursRefreshLibrary(); else { await AfterhoursVault.refresh(); render(); } pending = items.filter(x => !landed(x)); } catch {}
      }
      if (!light) { try { pipe = (await window.AfterhoursStats?.pipeline?.()) || null; } catch { pipe = null; } }
      // arrivals
      let seen = readSeen();
      const first = seen === null;
      if (first) seen = new Set();
      const arrived = items.filter(x => landed(x) && !seen.has(markOf(x)));
      if (arrived.length) {
        arrived.forEach(x => seen.add(markOf(x)));
        writeSeen(seen);
        if (!first) arrived.slice(0, 3).forEach(x => snack(landed(x) || x, x));
      } else if (first) writeSeen(seen);
      drawTray(pending);
      if (panel?.__list) showResults(panel, panel.__list, panel.__q);
    } finally { busy = false; }
  }

  // The tray steps aside for dialogs and Now Playing. A class, not body:has(...): that rule restyled the whole page on every small change.
  const cover = () => { const on = !!doc.querySelector('dialog[open],#right.mobile-open'), c = doc.documentElement.classList; if (c.contains('acq-covered') !== on) c.toggle('acq-covered', on); };
  new MutationObserver(cover).observe(doc.body, { subtree: true, attributes: true, attributeFilter: ['open'] });
  if (q('#right')) new MutationObserver(cover).observe(q('#right'), { attributes: true, attributeFilter: ['class'] });
  cover();

  // While hidden, keep checking (desktop browsers allow it) so arrival notifications can fire.
  const loop = setInterval(() => { if (!doc.hidden) { poll(false); const v = q('#search')?.value.trim() || ''; if (v.length < 3 && panel) removePanel(); } else if (authorised().some(x => !landed(x))) poll(false); }, 45000);
  doc.addEventListener('visibilitychange', () => { if (!doc.hidden) poll(false); });
  q('#discoveryDialog')?.addEventListener('close', () => setTimeout(() => poll(false), 400));
  setTimeout(() => poll(false), 2500);

  window.AfterhoursAcquire = { find: lookup, get: getRecording, statusOf, firstRelease, yearOf, libraryTrack, poll: () => poll(true), search: (v, { updateInput = true } = {}) => { const s = q('#search'); if (s && s.value.trim() !== String(v).trim()) {
    if (!updateInput || (doc.activeElement === s && s.value)) return;
    s.value = v;
  }
  return search(v); }, clear: removePanel, tray: () => ({ pending: authorised().filter(x => !landed(x)).map(x => ({ title: x.title, artist: x.artist, stage: stageOf(x)[0] })), pipeline: pipe ? { online: !!pipe.online, pending: pipe.pending } : null }), _loop: loop };
})();
