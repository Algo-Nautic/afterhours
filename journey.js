'use strict';
/* Journey: Up next as a flow.
   - Learns transitions from REAL consecutive plays (same session, gap < 30 min): A->B is "kept" when B
     completed and "broken" when B was skipped early. Only measured (non-estimated) features are used.
     Smoothed per feature cell (key move, tempo ratio, energy delta); confidence grows with the count.
   - plan() = AfterhoursOracle.buildFlow v2 (beam search). Pins and unmeasured tracks keep their positions.
   - Surface: energy sparkline, pin toggles, transition badges and a Shape control in #queuePanel.
   Re-planning only reorders: it never adds/removes tracks or touches playback, and it is undoable. */
(() => {
 const GAP = 30 * 60e3, HALF = 60 * 864e5, K = 4, PIN_KEY = 'afterhours:journey-pins', SHAPE_KEY = 'afterhours:journey-shape';
 const sonic = () => window.AfterhoursSonic;
 const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
 const lsGet = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
 const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
 const keyOf = f => f && f.keyConfident === true && /^\d+[AB]$/.test(f.camelot || '') ? f.camelot : null;
 const G = () => ({ get queue() { return typeof queue !== 'undefined' ? queue : []; }, get current() { return typeof current !== 'undefined' ? current : null; } });
 const asTrack = x => (x && typeof x === 'object') ? x : (typeof trackBy === 'function' ? trackBy(x) : null);
 const realF = t => { try { const s = sonic(); if (t && s?.isReal?.(t)) { const f = s.features(t); if (f && Number.isFinite(f.energy)) return f; } } catch {} return null; };

 /* ---------- transition features ---------- */
 const KEY_TXT = { same: 'staying in the same key', adj: 'moving to an adjacent key', rel: 'switching to the relative key', near: 'a nearby key change', far: 'a distant key jump' };
 const TEMPO_TXT = { lock: 'beat-matched tempos', close: 'close tempos', step: 'a moderate tempo change', jump: 'a big tempo jump' };
 const EN_TXT = { drop2: 'a big energy drop', drop1: 'a gentle energy drop', flat: 'steady energy', up1: 'a gentle energy lift', up2: 'a big energy jump' };
 function keyClass(a, b) {
  const na = parseInt(a), nb = parseInt(b), la = a.slice(-1), lb = b.slice(-1), d = Math.min((na - nb + 12) % 12, (nb - na + 12) % 12);
  if (d === 0 && la === lb) return 'same';
  if (d === 1 && la === lb) return 'adj';
  if (d === 0) return 'rel';
  if (d === 1 || (d === 2 && la === lb)) return 'near';
  return 'far';
 }
 function tempoDist(a, b) { const r = a / b; let best = 9; for (const m of [1, 2, .5]) best = Math.min(best, Math.abs(Math.log2(r * m))); return best; }
 const tempoBand = d => d < .03 ? 'lock' : d < .08 ? 'close' : d < .2 ? 'step' : 'jump';
 const energyBand = d => d < -.25 ? 'drop2' : d < -.08 ? 'drop1' : d <= .08 ? 'flat' : d <= .25 ? 'up1' : 'up2';
 function dimsOf(fa, fb) {
  const out = [], ka = keyOf(fa), kb = keyOf(fb);
  if (ka && kb) out.push(['key', keyClass(ka, kb)]);
  if (fa.bpm > 0 && fb.bpm > 0) out.push(['tempo', tempoBand(tempoDist(fa.bpm, fb.bpm))]);
  out.push(['energy', energyBand(fb.energy - fa.energy)]);
  return out;
 }

 /* ---------- learning from the journal ---------- */
 let M = { g: [0, 0, 0], cells: {} }, sig = '', lastCheck = 0, ver = 0; // g: kept, broken, pairs
 const journal = () => { try { const a = window.AfterhoursDiscoveryAdapter; return a?.aggregate?.() || a?.journal?.() || null; } catch { return null; } };
 const evEnd = e => Number(e.endedAt || e.updatedAt || e.startedAt) || 0;
 function learn() {
  const now = Date.now(); if (now - lastCheck < 1500) return; lastCheck = now;
  const j = journal(), s = sonic(); if (!j || !s?.all) return;
  const feats = new Map(); try { for (const [k, f] of s.all()) if (f && !f.estimated) feats.set(k, f); } catch { return; }
  const evs = (j.events || []).filter(e => e && e.trackKey && Number(e.startedAt) > 0);
  let done = 0, newest = 0; for (const e of evs) if (e.completed || e.earlySkip) { done++; if (e.startedAt > newest) newest = e.startedAt; }
  const sg = evs.length + '|' + done + '|' + newest + '|' + feats.size; if (sg === sig) return; sig = sg;
  evs.sort((a, b) => a.startedAt - b.startedAt);
  const m = { g: [0, 0, 0], cells: {} };
  for (let i = 1; i < evs.length; i++) {
   const a = evs[i - 1], b = evs[i];
   if (b.startedAt - evEnd(a) > GAP || b.startedAt < a.startedAt) continue;
   const y = b.completed ? 1 : b.earlySkip ? 0 : null; if (y === null) continue;
   const fa = feats.get(a.trackKey), fb = feats.get(b.trackKey); if (!fa || !fb) continue;
   const w = Math.pow(.5, Math.max(0, now - b.startedAt) / HALF);
   m.g[y ? 0 : 1] += w; m.g[2]++;
   for (const [d, v] of dimsOf(fa, fb)) { const c = ((m.cells[d] ||= {})[v] ||= [0, 0, 0, 0]); if (y) { c[0] += w; c[2]++; } else { c[1] += w; c[3]++; } }
  }
  M = m; ver++; cache.clear();
 }

 const cache = new Map();
 const NONE = Object.freeze({ value: 0, confidence: 0, reason: null });
 function transitionScore(a, b) {
  try {
   a = asTrack(a); b = asTrack(b); if (!a || !b) return NONE;
   const fa = realF(a), fb = realF(b); if (!fa || !fb) return NONE;
   learn(); if (M.g[2] < 4) return NONE;
   const ck = (a.id || '') + '>' + (b.id || ''), hit = cache.get(ck); if (hit) return hit;
   const g0 = (M.g[0] + 3) / (M.g[0] + M.g[1] + 4);
   let sw = 0, sd = 0, nd = 0, top = null;
   for (const [d, v] of dimsOf(fa, fb)) {
    nd++; const c = M.cells[d]?.[v]; if (!c) continue;
    const n = c[0] + c[1], rate = (c[0] + K * g0) / (n + K), w = n / (n + K), dev = rate - g0;
    sw += w; sd += w * dev;
    const raw = c[2] + c[3];
    if (raw >= 3 && (!top || Math.abs(w * dev) > Math.abs(top.s))) top = { s: w * dev, d, v, kept: c[2], raw };
   }
   if (!sw) return NONE;
   const value = clamp(sd / sw * 2.5, -1, 1), confidence = clamp(sw / nd * Math.min(1, M.g[2] / 20), 0, 1);
   let reason = null;
   if (top && confidence > .05) {
    const txt = { key: KEY_TXT, tempo: TEMPO_TXT, energy: EN_TXT }[top.d][top.v];
    reason = 'You kept ' + top.kept + ' of ' + top.raw + ' transitions with ' + txt;
   }
   const r = Object.freeze({ value: Math.round(value * 1000) / 1000, confidence: Math.round(confidence * 1000) / 1000, reason }); cache.set(ck, r); return r;
  } catch { return NONE; }
 }

 /* ---------- describing a transition (measured pairs only) ---------- */
 function describe(a, b) {
  const fa = realF(a), fb = realF(b); if (!fa || !fb) return null;
  const ka = keyOf(fa), kb = keyOf(fb), kc = ka && kb ? keyClass(ka, kb) : null;
  const td = fa.bpm > 0 && fb.bpm > 0 ? tempoDist(fa.bpm, fb.bpm) : 0, de = fb.energy - fa.energy;
  const comp = sonic()?.compat?.(a, b);
  let label, bad = false; const why = [];
  if (kc) why.push(ka + ' to ' + kb + ': ' + KEY_TXT[kc]);
  why.push(Math.round(fa.bpm) + ' to ' + Math.round(fb.bpm) + ' BPM (' + TEMPO_TXT[tempoBand(td)] + ')');
  why.push('energy ' + (de >= 0 ? '+' : '') + Math.round(de * 100) + ' pts (' + EN_TXT[energyBand(de)] + ')');
  if (td >= .2) { label = 'tempo jump'; bad = true; }
  else if (kc === 'far') { label = 'key clash'; bad = true; }
  else if (Math.abs(de) > .3) { label = de > 0 ? 'energy jump' : 'energy drop'; bad = true; }
  else label = comp >= .66 ? 'smooth' : 'okay';
  if (!bad && kc) label += ' · ' + ka + '→' + kb;
  const ls = transitionScore(a, b); if (ls.reason) why.push(ls.reason + (ls.value >= 0 ? ' (suits you)' : ' (tends to break your flow)'));
  return { label, bad, tip: why.join('\n'), compat: comp };
 }

 /* ---------- pins ---------- */
 let pinSet = new Set((lsGet(PIN_KEY) || []).map(String));
 const savePins = () => lsSet(PIN_KEY, [...pinSet]);
 const pins = () => [...pinSet];
 function pin(id) { id = String(id); if (!pinSet.has(id)) { pinSet.add(id); savePins(); repaintSoon(); } }
 function unpin(id) { id = String(id); if (pinSet.delete(id)) { savePins(); repaintSoon(); } }

 /* ---------- planning ---------- */
 const SHAPES = ['wave', 'rise', 'steady', 'cooldown'];
 // Plans `ids` (default: the live queue) without mutating anything. Pinned and unmeasured tracks keep their positions.
 function plan(seed, opts = {}) {
  const t0 = performance.now(), env = G();
  const ids = (opts.ids || env.queue || []).slice(), arc = SHAPES.includes(opts.arc) ? opts.arc : 'wave';
  const tr = ids.map(asTrack), pinned = new Set((opts.pins || pins()).map(String));
  if (typeof seed === 'undefined') seed = env.current;
  seed = asTrack(seed); if (seed && !realF(seed)) seed = null;
  const off = seed ? 1 : 0, fixed = {}; let free = 0;
  ids.forEach((id, i) => { if (!tr[i] || !realF(tr[i]) || pinned.has(String(id))) fixed[i + off] = tr[i]; else free++; });
  const base = { ids: ids.slice(), order: ids.slice(), changed: false, fixed: Object.keys(fixed).length, free, ms: 0, arc };
  if (free < 2 || tr.some(t => !t)) { base.ms = performance.now() - t0; return base; }
  const flow = window.AfterhoursOracle.buildFlow(seed, { pool: tr, length: tr.length + off, arc, pins: fixed, keepAll: true, transition: transitionScore });
  const out = flow.slice(off).map(t => t.id), ok = out.length === ids.length && [...out].sort().join('|') === [...ids.map(String)].sort().join('|');
  base.order = ok ? out : ids.slice(); base.changed = ok && base.order.some((x, i) => x !== ids[i]); base.ms = performance.now() - t0;
  return base;
 }

 /* ---------- UI ---------- */
 let shape = SHAPES.includes(lsGet(SHAPE_KEY)) ? lsGet(SHAPE_KEY) : 'wave', undo = null, undoTimer = 0, painting = false, mo = null;
 const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
 const css = `
 .jr-bar{display:flex;flex-direction:column;gap:7px;margin:0 0 8px;padding:8px 10px;border:1px solid var(--line,#282830);border-radius:12px;background:#15161b}
 .jr-top{display:flex;align-items:center;gap:8px;justify-content:space-between}
 .jr-top small{color:var(--muted,#9999a7);font-size:11px;letter-spacing:.04em;text-transform:uppercase}
 .jr-spark{display:block;width:100%;height:34px}
 .jr-spark .jr-line{fill:none;stroke:var(--accent,#c3ef87);stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round}
 .jr-spark .jr-dot{fill:var(--accent,#c3ef87)}.jr-spark .jr-gap{fill:none;stroke:#3a3b45;stroke-width:1;stroke-dasharray:2 3}
 .jr-shape{display:flex;gap:5px;flex-wrap:wrap}
 .jr-shape button{min-height:30px;padding:3px 10px;border-radius:99px;border:1px solid var(--line,#282830);background:transparent;color:var(--muted,#9999a7);font-size:12px;cursor:pointer}
 .jr-shape button[aria-pressed=true]{border-color:var(--accent,#c3ef87);color:var(--accent,#c3ef87);background:#c3ef8714}
 .jr-shape button:disabled{opacity:.4;cursor:default}
 .jr-note{color:var(--muted,#9999a7);font-size:11.5px}
 .cx-qrow .jr-pin{background:transparent;border:0;cursor:pointer;opacity:.38;filter:grayscale(1);font-size:15px;padding:0;min-width:34px}
 .cx-qrow .jr-pin[aria-pressed=true]{opacity:1;filter:none}.cx-qrow.jr-pinned{background:#c3ef870d;box-shadow:inset 2px 0 0 var(--accent,#c3ef87)}
 .jr-trans{display:flex;align-items:center;gap:6px;margin:0;padding:1px 0 1px 53px;font-size:10.5px;line-height:1.1;color:var(--muted,#9999a7);cursor:help;min-height:16px}
 .jr-trans::before{content:"";width:10px;border-top:1px dashed #3a3b45}
 .jr-trans.jr-bad{color:#e8b86a}
 .jr-toast{position:fixed;left:50%;transform:translateX(-50%);bottom:calc(86px + env(safe-area-inset-bottom,0px));z-index:200;display:flex;gap:12px;align-items:center;padding:9px 14px;border-radius:99px;background:#26272f;border:1px solid var(--line,#282830);color:var(--text,#f3f1f4);font-size:13px;box-shadow:0 8px 28px #0008;max-width:calc(100vw - 32px)}
 .jr-toast button{background:transparent;border:0;color:var(--accent,#c3ef87);font-weight:600;cursor:pointer;min-height:32px;padding:0 4px}
 @media (max-width:900px){.jr-toast{bottom:calc(150px + env(safe-area-inset-bottom,0px))}}.right.mobile-open~.jr-toast,body.now-screen-open .jr-toast{bottom:calc(24px + env(safe-area-inset-bottom,0px))}
 @media (prefers-reduced-motion:no-preference){.jr-spark .jr-line{transition:d .3s}}`;
 const st = document.createElement('style'); st.textContent = css; document.head.append(st);

 function spark(trs) {
  const W = 300, H = 34, P = 4, n = trs.length, svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('class', 'jr-spark'); svg.setAttribute('preserveAspectRatio', 'none'); svg.setAttribute('role', 'img');
  const xs = i => n > 1 ? P + (W - 2 * P) * i / (n - 1) : W / 2, ys = e => H - P - (H - 2 * P) * clamp(e, 0, 1);
  let seg = [], segs = [], meas = 0; const mk = (tag, a) => { const e = document.createElementNS(svg.namespaceURI, tag); for (const k in a) e.setAttribute(k, a[k]); svg.append(e); return e; };
  trs.forEach((t, i) => { const f = realF(t); if (f) { seg.push([xs(i), ys(f.energy)]); meas++; } else if (seg.length) { segs.push(seg); seg = []; } }); if (seg.length) segs.push(seg);
  mk('line', { x1: P, x2: W - P, y1: H / 2, y2: H / 2, class: 'jr-gap' });
  for (const s of segs) { if (s.length > 1) mk('polyline', { points: s.map(p => p.map(v => v.toFixed(1)).join(',')).join(' '), class: 'jr-line' }); for (const p of s) mk('circle', { cx: p[0].toFixed(1), cy: p[1].toFixed(1), r: 2.2, class: 'jr-dot' }); }
  svg.setAttribute('aria-label', 'Energy of the upcoming queue, ' + meas + ' of ' + n + ' tracks measured');
  return { svg, meas };
 }

 function showUndo(prev, label) {
  document.querySelector('.jr-toast')?.remove(); clearTimeout(undoTimer);
  const t = el('div', 'jr-toast'); t.setAttribute('role', 'status'); t.append(el('span', '', label));
  const b = el('button', '', 'Undo'); b.type = 'button';
  b.onclick = () => { const env = G(); if (env.queue.length === prev.length && [...env.queue].sort().join('|') === [...prev].sort().join('|')) { env.queue.splice(0, env.queue.length, ...prev); try { persist(); } catch {} renderQueue(); } t.remove(); undo = null; };
  t.append(b); document.body.append(t); undoTimer = setTimeout(() => t.remove(), 7000);
 }

 function replan(arc) {
  const env = G(); shape = arc; lsSet(SHAPE_KEY, arc);
  const prev = env.queue.slice(), p = plan(undefined, { arc });
  if (!p.changed) { try { toast(p.free < 2 ? 'Not enough measured, unpinned tracks to reorder' : 'Already in the best ' + arc + ' order'); } catch {} repaintSoon(); return; }
  env.queue.splice(0, env.queue.length, ...p.order); try { persist(); } catch {} renderQueue();
  undo = prev; showUndo(prev, 'Reordered ' + p.free + ' tracks · ' + arc);
 }

 function paint() {
  const panel = document.getElementById('queuePanel'); if (!panel || painting) return; painting = true; mo?.disconnect();
  try {
   panel.querySelector('.jr-bar')?.remove(); panel.querySelectorAll('.jr-trans,.jr-pin').forEach(e => e.remove());
   const env = G(), q = env.queue || [], rows = [...panel.querySelectorAll('.cx-qrow[data-qi]')];
   if (!q.length || !rows.length) return;
   const trs = q.map(asTrack), pinned = new Set(pins());
   rows.forEach(r => { r.classList.remove('jr-pinned'); const rm = r.querySelector('.cx-qx'); if (!rm) return; const i = +r.dataset.qi, id = String(q[i]), on = pinned.has(id); r.classList.toggle('jr-pinned', on);
    const b = el('button', 'jr-pin', '📌'); b.type = 'button'; b.dataset.jpin = id; b.setAttribute('aria-pressed', String(on)); b.title = on ? 'Pinned: keeps its place when re-planning' : 'Pin: keep this track in place'; b.setAttribute('aria-label', b.title); rm.before(b); });
   for (let i = 0; i < rows.length - 1; i++) {
    const d = describe(trs[+rows[i].dataset.qi], trs[+rows[i + 1].dataset.qi]); if (!d) continue;
    const e = el('div', 'jr-trans' + (d.bad ? ' jr-bad' : ''), d.label); e.title = d.tip; e.tabIndex = 0; e.setAttribute('aria-label', d.label + '. ' + d.tip.replace(/\n/g, '. ')); rows[i].after(e);
   }
   const bar = el('div', 'jr-bar'), top = el('div', 'jr-top'); top.append(el('small', '', 'Journey'));
   const { svg, meas } = spark(trs);
   if (meas >= 2) { bar.append(top, svg); } else bar.append(top);
   if (meas < 2) bar.append(el('div', 'jr-note', 'The energy curve and transitions appear once two or more queued tracks are analysed.'));
   const sh = el('div', 'jr-shape'); sh.setAttribute('role', 'group'); sh.setAttribute('aria-label', 'Shape of the queue');
   const free = q.filter((id, i) => realF(trs[i]) && !pinned.has(String(id))).length; top.append(el('small', '', (meas + ' of ' + trs.length + ' measured') + (pinned.size ? ' · ' + q.filter(id => pinned.has(String(id))).length + ' pinned' : '')));
   for (const s of SHAPES) { const b = el('button', '', s); b.type = 'button'; b.dataset.jshape = s; b.setAttribute('aria-pressed', String(s === shape)); b.disabled = free < 2; if (b.disabled) b.title = 'Needs two or more measured, unpinned tracks'; sh.append(b); }
   bar.append(sh);
   const tools = panel.querySelector('.experience-queue-tools'); const list = panel.querySelector('.cx-q'); if (tools) tools.after(bar); else if (list) list.before(bar); else panel.prepend(bar);
  } finally { painting = false; observe(); }
 }
 let raf = 0; const repaintSoon = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(paint); };
 function observe() { const panel = document.getElementById('queuePanel'); if (panel && mo) mo.observe(panel, { childList: true }); }

 function init() {
  const panel = document.getElementById('queuePanel'); if (!panel) return;
  mo = new MutationObserver(() => { if (!painting) repaintSoon(); });
  panel.addEventListener('click', e => {
   const p = e.target.closest('[data-jpin]'); if (p) { e.stopPropagation(); p.getAttribute('aria-pressed') === 'true' ? unpin(p.dataset.jpin) : pin(p.dataset.jpin); return; }
   const s = e.target.closest('[data-jshape]'); if (s && !s.disabled) { e.stopPropagation(); replan(s.dataset.jshape); }
  }, true); // capture: stops the row's play-on-click from also firing
  observe(); paint();
  try { sonic()?.on?.('features', () => { sig = ''; lastCheck = 0; repaintSoon(); }); } catch {}
 }
 window.AfterhoursJourney = { transitionScore, plan, pins, pin, unpin, describe, model: () => ({ pairs: M.g[2], kept: M.g[0], broken: M.g[1], cells: M.cells }), shape: () => shape, _paint: paint };
 if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true }); else init();
})();
