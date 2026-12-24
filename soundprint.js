'use strict';
/* Soundprint: learns which *sound* you finish vs skip, per context, privately.
   Inputs: real journal events x MEASURED sonic features only (AfterhoursSonic.isReal).
   Stats: recency-weighted (half-life 45d) Beta-smoothed finish rates, shrunk toward
   the global rate, so a few observations give only a weak opinion.
   Persists aggregates only (afterhours:soundprint-v1). Never guesses: unanalysed
   tracks or thin evidence return {value:0, confidence:0, reason:null}. */
(() => {
 const LS_KEY = 'afterhours:soundprint-v1', HALF_LIFE = 45 * 864e5, GAP = 30 * 60e3;
 const K0 = 4, K1 = 4, MIN_CELL = 4;
 const sonic = () => window.AfterhoursSonic;
 const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
 const band = h => Math.max(0, Math.min(3, Math.floor(h / 6)));
 const BAND_NAME = ['late night', 'morning', 'afternoon', 'evening'];
 const BAND_WHEN = ['late at night', 'in the morning', 'in the afternoon', 'in the evening'];
 const TEMPO_EDGES = [90, 110, 130, 150], TEMPO_TXT = ['under 90', '90–110', '110–130', '130–150', '150+'];
 const tempoBand = b => { let i = 0; while (i < 4 && b >= TEMPO_EDGES[i]) i++; return i; };
 const energyBand = e => e < .4 ? 0 : e < .65 ? 1 : 2;
 const ENERGY_TXT = ['low-energy', 'mid-energy', 'high-energy'];
 const momTempo = b => b < 100 ? 0 : b < 125 ? 1 : 2;
 const keyOf = f => f && f.keyConfident === true && /^\d+[AB]$/.test(f.camelot || '') ? f.camelot : null;
 function transClass(a, b) {
  const na = parseInt(a), nb = parseInt(b), la = a.slice(-1), lb = b.slice(-1);
  const d = Math.min((na - nb + 12) % 12, (nb - na + 12) % 12);
  if (d === 0 && la === lb) return 'same';
  if (d === 1 && la === lb) return 'adj';
  if (d === 0) return 'rel';
  if ((d === 1) || (d === 2 && la === lb)) return 'near';
  return 'far';
 }
 const TRANS_TXT = { same: 'staying in the same key', adj: 'moving to an adjacent key', rel: 'switching to the relative key', near: 'a nearby key change', far: 'a distant key jump' };

 /* ---------- model state ---------- */
 // agg[dim][val][ctx] = [pos, neg, rawPos, rawNeg]; pos/neg are recency-weighted (relative to ref)
 let M = load() || fresh(), sig = '', lastCheck = 0, version = 0;
 function fresh() { return { v: 1, ref: Date.now(), since: Infinity, upTo: 0, g: [0, 0, 0, 0], agg: {} }; }
 function load() {
  try { const m = JSON.parse(localStorage.getItem(LS_KEY)); if (m && m.v === 1 && m.agg) { if (m.since == null) m.since = Infinity; return m; } } catch {}
  return null;
 }
 let saveT = 0;
 function persist() {
  clearTimeout(saveT);
  saveT = setTimeout(() => {
   try {
    const r = x => Math.round(x * 1000) / 1000, out = { v: 1, ref: M.ref, since: isFinite(M.since) ? M.since : null, upTo: M.upTo, g: M.g.map(r), agg: {} };
    for (const d in M.agg) { out.agg[d] = {}; for (const v in M.agg[d]) { out.agg[d][v] = {}; for (const c in M.agg[d][v]) { const a = M.agg[d][v][c]; out.agg[d][v][c] = [r(a[0]), r(a[1]), a[2], a[3]]; } } }
    localStorage.setItem(LS_KEY, JSON.stringify(out));
   } catch {}
  }, 400);
 }
 function decayTo(now) {
  const f = Math.pow(.5, (now - M.ref) / HALF_LIFE);
  if (f < .999999) { for (const d in M.agg) for (const v in M.agg[d]) for (const c in M.agg[d][v]) { const a = M.agg[d][v][c]; a[0] *= f; a[1] *= f; } M.g[0] *= f; M.g[1] *= f; }
  M.ref = now;
 }
 function bump(dim, val, ctxs, y, w) {
  const cells = ((M.agg[dim] ||= {})[val] ||= {});
  for (const c of ctxs) { const a = (cells[c] ||= [0, 0, 0, 0]); if (y) { a[0] += w; a[2]++; } else { a[1] += w; a[3]++; } }
 }
 const store = () => { const m = new Map(); try { for (const [k, f] of sonic()?.all?.() || []) if (f && !f.estimated) m.set(k, f); } catch {} return m; };
 const journal = () => { try { const a = window.AfterhoursDiscoveryAdapter; return a?.aggregate?.() || a?.journal?.() || null; } catch { return null; } };
 const evEnd = e => Number(e.endedAt || e.updatedAt || e.startedAt) || 0;

 // Sessions split at gaps > 30 min. Returns events asc with .sess index.
 function sorted(ev) { return ev.filter(e => e && e.trackKey && Number(e.startedAt) > 0).slice().sort((a, b) => a.startedAt - b.startedAt); }
 // Momentum of up to 3 preceding analysed tracks in the same session.
 function momentumAt(evs, i, feats) {
  const out = []; let t = evs[i].startedAt;
  for (let j = i - 1; j >= 0 && out.length < 3; j--) {
   if (t - evEnd(evs[j]) > GAP) break; t = evs[j].startedAt;
   const f = feats.get(evs[j].trackKey); if (f) out.push(f);
  }
  if (!out.length) return null;
  return { n: out.length, energy: out.reduce((s, f) => s + f.energy, 0) / out.length, bpm: out.reduce((s, f) => s + f.bpm, 0) / out.length };
 }
 function prevOf(evs, i, feats) {
  if (i < 1 || evs[i].startedAt - evEnd(evs[i - 1]) > GAP) return null;
  return feats.get(evs[i - 1].trackKey) || null;
 }
 function dimsFor(f, prevF) {
  const tb = tempoBand(f.bpm), eb = energyBand(f.energy), out = [['tempo', 't' + tb], ['energy', 'e' + eb], ['te', 't' + tb + 'e' + eb]];
  if (keyOf(f)) out.push(['mode', f.mode === 'minor' ? 'minor' : 'major']);
  const ka = keyOf(prevF), kb = keyOf(f); if (ka && kb) out.push(['trans', transClass(ka, kb)]);
  return out;
 }

 function addObs(f, prevF, mom, hour, y, w) {
  const ctxs = ['*', 'h' + band(hour)]; if (mom) ctxs.push('e' + energyBand(mom.energy), 'm' + momTempo(mom.bpm));
  for (const [d, v] of dimsFor(f, prevF)) bump(d, v, ctxs, y, w);
  if (y) { M.g[0] += w; M.g[2]++; } else { M.g[1] += w; M.g[3]++; }
 }
 function ingest(rebuild, now) {
  const j = journal(), feats = store(); if (!j) return;
  const evs = sorted(j.events || []); if (!evs.length) return;
  if (rebuild) M = fresh();
  decayTo(now);
  let maxT = M.upTo;
  for (let i = 0; i < evs.length; i++) {
   const e = evs[i]; if (!rebuild && e.startedAt <= M.upTo) continue;
   const y = e.completed ? 1 : e.earlySkip ? 0 : null; if (y === null) continue;
   const f = feats.get(e.trackKey); if (!f) continue;
   const hour = Number.isInteger(e.localHour) ? e.localHour : new Date(e.startedAt).getHours();
   addObs(f, prevOf(evs, i, feats), momentumAt(evs, i, feats), hour, y, Math.pow(.5, Math.max(0, now - e.startedAt) / HALF_LIFE));
   if (e.startedAt > maxT) maxT = e.startedAt;
  }
  // upTo advances over every finished event so unanalysed ones are not re-read forever
  for (const e of evs) if ((e.completed || e.earlySkip) && e.startedAt > maxT) maxT = e.startedAt;
  M.upTo = maxT; M.since = Math.min(M.since, evs[0].startedAt);
 }
 function refresh(force) {
  const now = Date.now(); if (!force && now - lastCheck < 1500) return; lastCheck = now;
  const j = journal(), feats = store(); if (!j) return;
  const evs = j.events || []; let done = 0, newest = 0;
  for (const e of evs) if (e && (e.completed || e.earlySkip)) { done++; if (e.startedAt > newest) newest = e.startedAt; }
  const s = done + '|' + newest + '|' + feats.size; if (s === sig && !force) return;
  const featsGrew = Number(sig.split('|')[2] || 0) < feats.size;
  sig = s;
  let first = true; for (const e of evs) { if (e?.startedAt) { first = false; break; } } if (first) return;
  const earliest = Math.min(...evs.filter(e => e?.startedAt).map(e => e.startedAt));
  // Full rebuild is lossless when the journal window still covers everything the model has seen.
  const lossless = earliest <= M.since + 1;
  ingest(featsGrew && lossless || !Object.keys(M.agg).length, now);
  version++; cache.clear(); persist();
 }

 /* ---------- context ---------- */
 function context(at) {
  refresh();
  const now = at || Date.now(), d = new Date(now), hour = d.getHours(), feats = store(), j = journal(), evs = sorted(j?.events || []);
  let mom = null, prev = null;
  if (evs.length) {
   const last = evs[evs.length - 1];
   if (now - evEnd(last) <= GAP) {
    // momentum of the last up to 3 analysed tracks (incl. the one playing)
    const probe = { startedAt: now }; const arr = evs.concat([probe]);
    mom = momentumAt(arr, arr.length - 1, feats);
    const pf = feats.get(last.trackKey); if (pf) prev = { camelot: keyOf(pf), key: last.trackKey };
   }
  }
  return { hour, band: band(hour), bandName: BAND_NAME[band(hour)], momentum: mom ? { n: mom.n, energy: Math.round(mom.energy * 100) / 100, bpm: Math.round(mom.bpm) } : null, prev };
 }

 /* ---------- scoring ---------- */
 const cache = new Map();
 const cellN = a => (a ? a[0] + a[1] : 0);
 function p0() { return (M.g[0] + 3) / (M.g[0] + M.g[1] + 4); }
 function shrunk(cells, ctxKeys, base0) {
  const b = cells['*'], nb = cellN(b), rb = ((b ? b[0] : 0) + K0 * base0) / (nb + K0);
  const used = []; for (const c of ctxKeys) { const a = cells[c]; if (a && cellN(a) > 0) used.push([c, (a[0] + K1 * rb) / (cellN(a) + K1), a]); }
  const shift = used.length ? used.reduce((s, u) => s + (u[1] - rb), 0) / used.length : 0;
  return { nb, rb, rate: clamp(rb + shift, 0, 1), used, base: b };
 }
 function ctxKeys(ctx) { const k = ['h' + ctx.band]; if (ctx.momentum) k.push('e' + energyBand(ctx.momentum.energy), 'm' + momTempo(ctx.momentum.bpm)); return k; }
 const NONE = Object.freeze({ value: 0, confidence: 0, reason: null });

 function score(t, ctx) {
  try {
   const s = sonic(); if (!t || !s?.isReal?.(t)) return NONE;
   refresh(); if (M.g[2] + M.g[3] < 6) return NONE;
   ctx = ctx || context();
   const ck = (t.id || '') + '|' + ctx.band + '|' + (ctx.momentum ? energyBand(ctx.momentum.energy) + '' + momTempo(ctx.momentum.bpm) : '-') + '|' + (ctx.prev?.camelot || '-');
   const hit = cache.get(ck); if (hit) return hit;
   const f = s.features(t); if (!f || !isFinite(f.bpm) || !isFinite(f.energy)) return NONE;
   let prevF = null; if (ctx.prev?.camelot) prevF = { camelot: ctx.prev.camelot, keyConfident: true };
   const base0 = p0(), keys = ctxKeys(ctx), parts = [];
   for (const [d, v] of dimsFor(f, prevF)) {
    if (d === 'te') continue; const cells = M.agg[d]?.[v]; if (!cells) continue;
    const r = shrunk(cells, keys, base0), w = r.nb / (r.nb + 6), dev = (r.rate - base0) / .5;
    if (r.nb >= 1) parts.push({ d, v, r, w, dev });
   }
   let out = NONE;
   const sw = parts.reduce((a, p) => a + p.w, 0), nmax = Math.max(0, ...parts.map(p => p.r.nb));
   if (parts.length && nmax >= MIN_CELL) {
    const value = clamp(parts.reduce((a, p) => a + p.w * p.dev, 0) / (sw + .3), -1, 1);
    const confidence = clamp(sw / 2, 0, 1) * clamp(1 - Math.exp(-(M.g[0] + M.g[1]) / 12), 0, 1);
    out = { value: Math.round(value * 100) / 100, confidence: Math.round(confidence * 100) / 100, reason: confidence >= .25 ? reasonFor(f, ctx, parts, base0, prevF) : null };
   }
   cache.set(ck, out); return out;
  } catch { return NONE; }
 }

 // Pick the cell (context or overall) with the strongest evidence-backed deviation, with raw counts.
 function bestCell(cells, keys, base0) {
  let best = null; const cand = [['*', null]].concat(keys.map(k => [k, k]));
  for (const [c, kk] of cand) {
   const a = cells[c]; if (!a) continue; const raw = a[2] + a[3]; if (raw < MIN_CELL) continue;
   const rate = (a[0] + K0 * base0) / (a[0] + a[1] + K0), dev = rate - base0;
   if (!best || Math.abs(dev) > Math.abs(best.dev) + .02) best = { c, rate, dev, rp: a[2], rn: a[3], raw };
  }
  return best;
 }
 const whenOf = c => c && c[0] === 'h' ? ' ' + BAND_WHEN[+c[1]] : c && c[0] === 'e' ? (c[1] === '2' ? ' when you are on a high-energy run' : c[1] === '0' ? ' when you are on a low-energy run' : ' when you are on a mid-energy run') : c && c[0] === 'm' ? (c[1] === '2' ? ' after faster tracks' : c[1] === '0' ? ' after slower tracks' : ' after mid-tempo tracks') : '';
 function reasonFor(f, ctx, parts, base0, prevF) {
  const keys = ctxKeys(ctx); let top = null, topMag = 0;
  const cands = parts.map(p => ({ p, cell: bestCell(M.agg[p.d][p.v], keys, base0) })).filter(x => x.cell);
  for (const x of cands) { const mag = Math.abs(x.cell.dev) * (x.cell.raw / (x.cell.raw + 6)); if (mag > topMag) { topMag = mag; top = x; } }
  if (!top || Math.abs(top.cell.dev) < .08) return null;
  const { p, cell } = top, good = cell.dev > 0, n = cell.raw, hit = good ? cell.rp : cell.rn, when = whenOf(cell.c);
  const verb = good ? 'usually finish' : 'often skip';
  if (p.d === 'trans') {
   const a = ctx.prev?.camelot, b = keyOf(f); if (!a || !b) return null;
   return good ? `Smooth move from ${a} to ${b} (${TRANS_TXT[p.v]}) — you finished ${cell.rp} of ${n} moves like this${when}`
    : `Key jump from ${a} to ${b} (${TRANS_TXT[p.v]}) — you skipped ${cell.rn} of ${n} moves like this${when}`;
  }
  if (p.d === 'mode') return `You ${verb} ${p.v}-key songs${when} (${hit} of ${n})`;
  // tempo / energy: prefer the joint cell when it agrees and has enough data
  const tb = tempoBand(f.bpm), eb = energyBand(f.energy), jc = M.agg.te?.['t' + tb + 'e' + eb];
  const jb = jc && bestCell(jc, keys, base0);
  if (jb && jb.raw >= MIN_CELL && Math.sign(jb.dev) === Math.sign(cell.dev) && Math.abs(jb.dev) >= .08)
   return `You ${verb} ${TEMPO_TXT[tb]} BPM, ${ENERGY_TXT[eb]} songs${whenOf(jb.c)} (${good ? jb.rp : jb.rn} of ${jb.raw})`;
  return p.d === 'tempo' ? `You ${verb} ${TEMPO_TXT[tb]} BPM songs${when} (${hit} of ${n})` : `You ${verb} ${ENERGY_TXT[eb]} songs${when} (${hit} of ${n})`;
 }

 function model() {
  refresh();
  const pos = M.g[2], neg = M.g[3], n = pos + neg, out = { observations: n, finished: pos, skipped: neg, finishRate: n ? Math.round(pos / n * 100) / 100 : null, confidence: Math.round(clamp(1 - Math.exp(-n / 40), 0, 1) * 100) / 100, halfLifeDays: 45, bands: {} };
  const j = M.agg.te || {};
  for (let b = 0; b < 4; b++) {
   let best = null;
   for (const v in j) { const a = j[v]['h' + b]; if (!a || a[2] + a[3] < MIN_CELL) continue; const rate = (a[0] + K0 * p0()) / (a[0] + a[1] + K0); if (!best || rate > best.rate) best = { tempo: TEMPO_TXT[+v[1]] + ' BPM', energy: ENERGY_TXT[+v[3]], finished: a[2], of: a[2] + a[3], rate: Math.round(rate * 100) / 100 }; }
   if (best) out.bands[BAND_NAME[b]] = best;
  }
  const tr = M.agg.trans || {}, rows = []; for (const v in tr) { const a = tr[v]['*']; if (a) rows.push({ move: TRANS_TXT[v], finished: a[2], of: a[2] + a[3] }); }
  out.transitions = rows; return out;
 }
 const explain = t => score(t).reason;

 // Mean score of an artist's analysed tracks in the current context (for Radar seed weighting).
 const artistCache = { v: -1, key: '', map: null };
 function artistBoost(name) {
  try {
   refresh(); const ctx = context(), key = version + '|' + ctx.band + (ctx.momentum ? 'm' : '');
   if (artistCache.key !== key) {
    const map = new Map(), norm = s => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    for (const t of (typeof tracks !== 'undefined' ? tracks : [])) { if (!sonic()?.isReal?.(t)) continue; const r = score(t, ctx); if (!r.confidence) continue; const a = norm(t.artist), m = map.get(a) || { s: 0, c: 0, n: 0 }; m.s += r.value * r.confidence; m.c += r.confidence; m.n++; map.set(a, m); }
    artistCache.key = key; artistCache.map = map; artistCache.norm = norm;
   }
   const m = artistCache.map.get(artistCache.norm(name)); return m && m.c ? clamp(m.s / m.c, -1, 1) * Math.min(1, m.c / 1.5) : 0;
  } catch { return 0; }
 }
 window.AfterhoursSoundprint = { score, context, model, explain, artistBoost, _debug: { state: () => M, rebuild: () => { refresh(true); ingest(true, Date.now()); version++; cache.clear(); } } };

 /* ---------- row glyphs ---------- */
 const css = `
 .sp-glyph{display:inline-block;vertical-align:-2px;margin-left:8px;width:28px;height:12px;cursor:help;touch-action:manipulation;-webkit-tap-highlight-color:transparent}
 .sp-glyph svg{display:block;width:28px;height:12px;overflow:visible}
 .sp-tip{position:fixed;z-index:2147483000;max-width:min(260px,calc(100vw - 24px));padding:9px 11px;border-radius:10px;background:#15171f;border:1px solid #ffffff1c;box-shadow:0 8px 28px #0009;color:var(--text,#eee);font:500 12px/1.4 'DM Sans',sans-serif;pointer-events:none;opacity:0;transform:translateY(3px);transition:opacity .12s,transform .12s}
 .sp-tip.on{opacity:1;transform:none}
 .sp-tip b{font:600 12px 'Space Grotesk','DM Sans',sans-serif;color:var(--accent,#c3ef87);letter-spacing:.03em}
 .sp-tip .sp-r{display:block;margin-top:5px;color:var(--muted,#aab);font-size:11.5px}
 .sp-glyph.sp-off{display:none}
 @media(prefers-reduced-motion:reduce){.sp-tip{transition:none}}
 #sonicDna .sd-chip{cursor:pointer}
 #sonicDna .sp-more{display:block;margin:7px 0 2px;padding:2px 0;background:none;border:0;color:var(--muted,#9a9aa5);font:500 11.5px 'DM Sans',sans-serif;letter-spacing:.02em;cursor:pointer;text-align:left}
 #sonicDna .sp-more:hover,#sonicDna .sp-more:focus-visible{color:var(--accent,#c3ef87)}`;
 const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

 const trackFor = id => { try { return trackBy(id); } catch { return null; } };
 function glyphSvg(f) {
  const x = clamp((f.bpm - 60) / 120, 0, 1) * 22 + 1, h = Math.max(2, Math.round(clamp(f.energy, 0, 1) * 12));
  let ticks = ''; for (let i = 0; i < 5; i++) ticks += `<rect x="${1 + i * 5.5}" y="10.5" width="1" height="1.5" rx=".5" fill="currentColor" opacity=".22"/>`;
  return `<svg viewBox="0 0 28 12" aria-hidden="true"><rect x="0" y="11" width="28" height="1" rx=".5" fill="currentColor" opacity=".16"/>${ticks}<rect x="${x.toFixed(1)}" y="${12 - h}" width="4" height="${h}" rx="1.4" fill="var(--accent,#c3ef87)"/></svg>`;
 }
 function enhance(row) {
  if (row.dataset.sp) return; const t = trackFor(row.dataset.id); row.dataset.sp = '1';
  const s = sonic(); if (!t || !s?.isReal?.(t)) return;
  const f = s.features(t), host = row.querySelector('.track .sub'); if (!f || !host || !isFinite(f.bpm)) return;
  const g = document.createElement('span'); g.className = 'sp-glyph'; g.dataset.spId = row.dataset.id; g.innerHTML = glyphSvg(f);
  g.setAttribute('role', 'img'); g.setAttribute('aria-label', `Sound: ${Math.round(f.bpm)} BPM, energy ${Math.round(f.energy * 100)}%`);
  host.appendChild(g);
 }
 let pend = false, tip = null, tipFor = null, lpT = 0;
 function fit() {
  if (innerWidth >= 420) return; const all = [...document.querySelectorAll('#rows .sp-glyph')];
  all.forEach(g => g.classList.remove('sp-off')); // write, then read, then write: one layout instead of one per row
  const over = all.filter(g => { const h = g.parentElement; return h.clientWidth && h.scrollWidth > h.clientWidth + 1; });
  over.forEach(g => g.classList.add('sp-off'));
 }
 function sweep() { pend = false; document.querySelectorAll('#rows tr.row[data-id]:not([data-sp])').forEach(enhance); fit(); }
 function schedule() { if (!pend) { pend = true; (window.requestAnimationFrame || setTimeout)(sweep); } }
 function tipHtml(t) {
  const f = sonic().features(t), bits = [`<b>${Math.round(f.bpm)}</b> BPM`]; if (keyOf(f)) bits.push(`<b>${f.camelot}</b> ${f.key} ${f.mode === 'minor' ? 'min' : 'maj'}`); bits.push(`energy <b>${Math.round(f.energy * 100)}%</b>`);
  const r = score(t).reason; return bits.join(' · ') + (r ? `<span class="sp-r">${r.replace(/</g, '&lt;')}</span>` : '');
 }
 function showTip(g) {
  const t = trackFor(g.dataset.spId); if (!t || !sonic()?.isReal?.(t)) return;
  if (!tip) { tip = document.createElement('div'); tip.className = 'sp-tip'; tip.setAttribute('role', 'tooltip'); document.body.appendChild(tip); }
  tip.innerHTML = tipHtml(t); tipFor = g;
  const r = g.getBoundingClientRect(), w = Math.min(260, innerWidth - 24); tip.style.maxWidth = w + 'px';
  tip.classList.add('on'); const th = tip.offsetHeight, tw = tip.offsetWidth;
  let x = clamp(r.left + r.width / 2 - tw / 2, 12, innerWidth - tw - 12), y = r.top - th - 8; if (y < 8) y = r.bottom + 8;
  tip.style.left = x + 'px'; tip.style.top = y + 'px';
 }
 function hideTip() { clearTimeout(lpT); if (tip) tip.classList.remove('on'); tipFor = null; }
 function wireRows() {
  const rows = document.getElementById('rows'); if (!rows) return false;
  new MutationObserver(schedule).observe(rows, { childList: true });
  rows.addEventListener('pointerover', e => { const g = e.target.closest?.('.sp-glyph'); if (g && e.pointerType === 'mouse') showTip(g); });
  rows.addEventListener('pointerout', e => { if (e.target.closest?.('.sp-glyph') && e.pointerType === 'mouse') hideTip(); });
  rows.addEventListener('pointerdown', e => { const g = e.target.closest?.('.sp-glyph'); if (g && e.pointerType !== 'mouse') { clearTimeout(lpT); lpT = setTimeout(() => showTip(g), 350); } });
  rows.addEventListener('pointerup', () => clearTimeout(lpT)); rows.addEventListener('pointercancel', hideTip);
  // tapping the glyph shows the tooltip instead of playing the row
  rows.addEventListener('click', e => { const g = e.target.closest?.('.sp-glyph'); if (!g) return; e.stopImmediatePropagation(); e.preventDefault(); tipFor === g ? hideTip() : showTip(g); }, true);
  document.addEventListener('pointerdown', e => { if (!e.target.closest?.('.sp-glyph')) hideTip(); }, true);
  addEventListener('resize', fit); addEventListener('scroll', hideTip, { passive: true, capture: true });
  schedule(); return true;
 }
 // new analysis results -> add glyphs to rows that were rendered before they were measured
 function reglyph() { document.querySelectorAll('#rows tr.row[data-sp="1"]').forEach(r => { if (!r.querySelector('.sp-glyph')) delete r.dataset.sp; }); schedule(); }

 /* ---------- Sonic DNA entry points ---------- */
 function wireDna(dna) {
  if (dna.dataset.sp) return; dna.dataset.sp = '1';
  dna.addEventListener('click', e => { const c = e.target.closest('.sd-chip'); if (c && window.AfterhoursSound?.open) { e.preventDefault(); window.AfterhoursSound.open(); } });
  for (const c of dna.querySelectorAll('.sd-chip')) { c.setAttribute('role', 'button'); c.tabIndex = 0; c.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); window.AfterhoursSound?.open?.(); } }); }
  const b = document.createElement('button'); b.type = 'button'; b.className = 'sp-more'; b.textContent = 'Find more like this →';
  b.onclick = () => { const c = typeof current !== 'undefined' ? current : null; if (c?.artist && window.AfterhoursRadar?.open) window.AfterhoursRadar.open({ artist: c.artist }); };
  dna.appendChild(b);
 }
 function hookDna() {
  const d = document.getElementById('sonicDna'); if (d) { wireDna(d); return true; } return false;
 }

 function init() {
  wireRows();
  if (!hookDna()) { const mo = new MutationObserver(() => { if (hookDna()) mo.disconnect(); }); mo.observe(document.body, { childList: true, subtree: true }); setTimeout(() => mo.disconnect(), 60000); }
  try { sonic()?.on?.('features', () => { lastCheck = 0; reglyph(); }); } catch {}
  const audio = document.querySelector('audio'); if (audio) for (const ev of ['playing', 'ended']) audio.addEventListener(ev, () => { lastCheck = 0; });
  setTimeout(() => refresh(true), 1500);
 }
 if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
