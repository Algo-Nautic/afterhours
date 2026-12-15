'use strict';
// Your Sound: a living taste profile built ONLY from real data
// (analysed Sonic features, the listening journal, and public MusicBrainz tags/writers already on tracks).
// Nothing here is estimated or invented; sections without data are greyed with the reason.
(() => {
 const TTL = 60000;
 const reduced = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
 const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
 const S = () => window.AfterhoursSonic;
 const g = f => { try { return f(); } catch { return undefined; } };
 const sKey = t => S()?.sonicKey ? S().sonicKey(t) : (t?.vault?.requestNumber ? 'req-' + t.vault.requestNumber : t?.requestedNumber ? 'req-' + t.requestedNumber : t?.id);
 const nf = n => Number(n).toLocaleString();
 const hourLabel = h => (h % 12 || 12) + (h < 12 ? ' AM' : ' PM');
 const cap = s => s ? s[0].toUpperCase() + s.slice(1) : s;

 // ---------------------------------------------------------------- data
 function library() {
  const rows = g(() => requestedRows) || [], all = g(() => tracks) || [], ok = t => { try { return playable(t); } catch { return true; } };
  const src = rows.filter(ok).length ? rows.filter(ok) : all.filter(ok);
  const seen = new Set(), out = [];
  for (const t of src) { const k = sKey(t); if (!k || seen.has(k)) continue; seen.add(k); out.push(t); }
  return out;
 }
 function journalData() {
  const a = window.AfterhoursDiscoveryAdapter;
  return g(() => a?.aggregate()) || g(() => a?.journal()) || { tracks: {}, events: [] };
 }
 function wq(items, q) { // weighted quantile of [[value, weight]]
  const a = items.filter(x => x[1] > 0).sort((x, y) => x[0] - y[0]);
  const tot = a.reduce((n, x) => n + x[1], 0); if (!tot) return null;
  let acc = 0; for (const [v, w] of a) { acc += w; if (acc >= q * tot - 1e-9) return v; }
  return a[a.length - 1][0];
 }
 const median = a => { if (!a.length) return null; const s = a.slice().sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
 const mean = a => a.length ? a.reduce((n, x) => n + x, 0) / a.length : null;
 const topN = (map, n) => [...map.entries()].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0]))).slice(0, n);

 function compute() {
  const lib = library(), J = journalData(), jt = J.tracks || {}, events = Array.isArray(J.events) ? J.events : [];
  const store = new Map(g(() => S().all()) || []);
  const realF = k => { const f = store.get(k); return f && !f.estimated ? f : null; };
  const byKey = new Map(lib.map(t => [sKey(t), t]));
  const playsOf = k => Number(jt[k]?.count) || 0;
  const totalPlays = Object.values(jt).reduce((n, r) => n + (Number(r.count) || 0), 0);
  const analysedTracks = lib.filter(t => realF(sKey(t)));
  const anyPlayed = analysedTracks.some(t => playsOf(sKey(t)) > 0);
  const basis = anyPlayed ? 'plays' : 'library';
  const wOf = k => anyPlayed ? playsOf(k) : 1;
  const P = { coverage: { analysed: analysedTracks.length, total: lib.length }, bpm: null, keys: {}, modeMinorShare: null, energyByHour: Array(24).fill(null), tags: [], writers: [], artists: [], updatedAt: Date.now() };
  P.plays = totalPlays; P.basis = basis; P.energyAvg = null; P.bpmHist = null; P.minutesByHour = Array(24).fill(0); P.energyCountByHour = Array(24).fill(0);
  P.energyEvents = 0; P.writerTracks = {}; P.tagTracks = {}; P.drift = null; P.listenedMinutes = 0; P.tracksByCamelot = {}; P.weightedTracks = 0;

  // tempo / key / mode / energy (analysed tracks, play-weighted)
  const bp = [], keys = {}, eng = [];
  let wsum = 0, minor = 0;
  for (const t of analysedTracks) {
   const k = sKey(t), f = realF(k), w = wOf(k); if (w <= 0) continue;
   wsum += w; P.weightedTracks++;
   if (f.bpm > 0) bp.push([f.bpm, w]);
   if (f.camelot && f.keyConfident !== false) keys[f.camelot] = (keys[f.camelot] || 0) + w;
   if (f.mode && f.keyConfident !== false) minor += f.mode === 'minor' ? w : 0;
   if (typeof f.energy === 'number') eng.push([f.energy, w]);
  }
  if (bp.length) {
   P.bpm = { median: Math.round(wq(bp, .5)), p25: Math.round(wq(bp, .25)), p75: Math.round(wq(bp, .75)) };
   const lo = Math.floor(Math.min(...bp.map(x => x[0])) / 5) * 5, hi = Math.ceil((Math.max(...bp.map(x => x[0])) + 1) / 5) * 5, bins = [];
   for (let b = lo; b < hi; b += 5) bins.push({ from: b, w: 0, n: 0 });
   for (const [v, w] of bp) { const b = bins[Math.min(bins.length - 1, Math.floor((v - lo) / 5))]; b.w += w; b.n++; }
   P.bpmHist = bins;
  }
  if (wsum) {
   for (const c in keys) P.keys[c] = keys[c] / wsum;
   P.modeMinorShare = minor / wsum;
   const ew = eng.reduce((n, x) => n + x[1], 0); if (ew) P.energyAvg = eng.reduce((n, x) => n + x[0] * x[1], 0) / ew;
  }
  for (const t of analysedTracks) { const f = realF(sKey(t)); if (f.camelot && f.keyConfident !== false) (P.tracksByCamelot[f.camelot] = P.tracksByCamelot[f.camelot] || []).push(t); }
  for (const c in P.tracksByCamelot) P.tracksByCamelot[c].sort((a, b) => playsOf(sKey(b)) - playsOf(sKey(a)));

  // tags / writers (real MusicBrainz metadata; weighted by plays, or equally if nothing is played yet)
  const tg = new Map(), wr = new Map(), tgN = new Map(), wrN = new Map(), ar = new Map();
  const metaAnyPlayed = lib.some(t => playsOf(sKey(t)) > 0);
  for (const t of lib) {
   const k = sKey(t), w = metaAnyPlayed ? playsOf(k) : 1; if (w <= 0) continue;
   const seenT = new Set(), seenW = new Set();
   for (const tag of t.vault?.features?.tags || []) { const n = String(tag).trim().toLowerCase(); if (!n || seenT.has(n)) continue; seenT.add(n); tg.set(n, (tg.get(n) || 0) + w); tgN.set(n, (tgN.get(n) || 0) + 1); }
   for (const x of t.vault?.features?.writers || []) { const n = String(x?.name || '').trim(); if (!n || seenW.has(n)) continue; seenW.add(n); wr.set(n, (wr.get(n) || 0) + w); wrN.set(n, (wrN.get(n) || 0) + 1); }
  }
  for (const r of Object.values(jt)) if (r.artist) ar.set(r.artist, (ar.get(r.artist) || 0) + (Number(r.count) || 0));
  P.tags = topN(tg, 40); P.writers = topN(wr, 30); P.artists = topN(ar, 30);
  for (const [n] of P.tags) P.tagTracks[n] = tgN.get(n); for (const [n] of P.writers) P.writerTracks[n] = wrN.get(n);
  P.metaBasis = metaAnyPlayed ? 'plays' : 'library';
  P.tagCoverage = lib.filter(t => (t.vault?.features?.tags || []).length).length;
  P.writerCoverage = lib.filter(t => (t.vault?.features?.writers || []).length).length;

  // energy clock (events joined with real features)
  const hsum = Array(24).fill(0);
  for (const e of events) {
   const h = Number.isFinite(e.localHour) ? e.localHour : (e.startedAt ? new Date(e.startedAt).getHours() : null);
   if (h == null || h < 0 || h > 23) continue;
   const secs = Number(e.listenedSeconds) || 0; P.minutesByHour[h] += secs / 60; P.listenedMinutes += secs / 60;
   const f = realF(e.trackKey); if (f && typeof f.energy === 'number') { hsum[h] += f.energy; P.energyCountByHour[h]++; P.energyEvents++; }
  }
  for (let h = 0; h < 24; h++) if (P.energyCountByHour[h]) P.energyByHour[h] = hsum[h] / P.energyCountByHour[h];

  // drift: last 7 days vs previous 30 days
  const now = Date.now(), D = 864e5, rec = [], prev = [];
  for (const e of events) {
   const f = realF(e.trackKey), at = Number(e.startedAt); if (!f || !at) continue;
   const age = now - at; if (age < 0) continue;
   const item = { f, t: byKey.get(e.trackKey) };
   if (age <= 7 * D) rec.push(item); else if (age <= 37 * D) prev.push(item);
  }
  const need = 6;
  P.driftCounts = { recent: rec.length, previous: prev.length, need };
  if (rec.length >= need && prev.length >= need) {
   const tagsOf = list => { const m = new Map(); for (const i of list) for (const tag of new Set((i.t?.vault?.features?.tags || []).map(x => String(x).trim().toLowerCase()))) if (tag) m.set(tag, (m.get(tag) || 0) + 1); return m; };
   const tr = tagsOf(rec), tp = tagsOf(prev), topR = topN(tr, 3).map(x => x[0]), topP = topN(tp, 3).map(x => x[0]);
   P.drift = {
    bpm: [median(prev.map(i => i.f.bpm)), median(rec.map(i => i.f.bpm))],
    energy: [mean(prev.map(i => i.f.energy)), mean(rec.map(i => i.f.energy))],
    topRecent: topR, topPrevious: topP, rising: topR.filter(x => !topP.includes(x)), fading: topP.filter(x => !topR.includes(x))
   };
  }
  return P;
 }

 let cache = null, cacheAt = 0;
 function profile() { if (!cache || Date.now() - cacheAt > TTL) { cache = compute(); cacheAt = Date.now(); } return cache; }
 const invalidate = () => { cache = null; };

 // ---------------------------------------------------------------- narrative
 function peakHour(P) {
  if (P.energyEvents < 20) return null;
  let best = null; for (let h = 0; h < 24; h++) if (P.energyCountByHour[h] >= 3 && P.energyByHour[h] != null && (best == null || P.energyByHour[h] > P.energyByHour[best])) best = h;
  return best;
 }
 function busiestHour(P) { if (P.listenedMinutes < 30) return null; let b = 0; for (let h = 1; h < 24; h++) if (P.minutesByHour[h] > P.minutesByHour[b]) b = h; return b; }
 // returns array of segments {t, n?:true}
 function signature(P) {
  const seg = [], add = (t, n) => seg.push({ t, n }), minor = P.modeMinorShare;
  if (!P.bpm) return null;
  add('You live around '); add(P.bpm.median + ' BPM', 1);
  if (P.bpm.p75 - P.bpm.p25 >= 1) { add(' (usually '); add(P.bpm.p25 + '–' + P.bpm.p75, 1); add(')'); }
  if (minor != null) {
   const m = Math.round(minor * 100);
   if (m >= 58) { add(', lean minor ('); add(m + '%', 1); add(')'); }
   else if (m <= 42) { add(', lean major ('); add((100 - m) + '%', 1); add(')'); }
   else { add(', sit evenly between major and minor ('); add(m + '% minor', 1); add(')'); }
  }
  const ph = peakHour(P), bh = busiestHour(P);
  if (ph != null) { add(', and your energy peaks near '); add(hourLabel(ph), 1); }
  else if (bh != null) { add(', and you listen most around '); add(hourLabel(bh), 1); }
  add('.');
  const tg = P.tags.slice(0, 3).map(x => x[0]);
  if (tg.length) { add(' '); add(cap(tg.length > 1 ? tg.slice(0, -1).join(', ') + ' and ' + tg[tg.length - 1] : tg[0])); add(tg.length > 1 ? ' dominate.' : ' dominates.'); }
  return seg;
 }
 function vibeText(P) {
  if (!P.bpm) return null;
  const e = P.energyAvg, m = P.modeMinorShare, minor = m != null && m > .55;
  let w = '';
  if (e != null) {
   if (e < .35) w = minor ? 'melancholy low energy' : 'chill low energy';
   else if (e > .65) w = minor ? 'dark high energy' : 'upbeat high energy';
   else w = minor ? 'moody' : 'feel good';
  }
  return (P.bpm.median + ' bpm ' + w).trim();
 }

 // ---------------------------------------------------------------- UI
 const CSS = `
.sd-root{position:fixed;inset:0;z-index:86;display:none;color:var(--text,#f3f3f6);font-family:'DM Sans',system-ui,sans-serif;
 background:radial-gradient(60% 45% at 15% 0%,color-mix(in srgb,var(--accent,#c3ef87) 22%,transparent),transparent 70%),radial-gradient(50% 40% at 95% 40%,#3a1d6a55,transparent 70%),radial-gradient(50% 40% at 10% 90%,#0d4a6a55,transparent 70%),#0b0b0f;
 opacity:0;transition:opacity .35s}
.sd-root.on{display:block}.sd-root.vis{opacity:1}
.sd-scroll{position:absolute;inset:0;overflow-y:auto;overflow-x:hidden;-webkit-overflow-scrolling:touch;padding:calc(76px + env(safe-area-inset-top)) max(18px,env(safe-area-inset-right)) calc(60px + env(safe-area-inset-bottom)) max(18px,env(safe-area-inset-left))}
.sd-wrap{max-width:860px;margin:0 auto}
.sd-top{position:fixed;left:0;right:0;top:0;z-index:2;display:flex;align-items:center;justify-content:space-between;padding:calc(14px + env(safe-area-inset-top)) max(18px,env(safe-area-inset-right)) 12px max(18px,env(safe-area-inset-left));background:linear-gradient(#0b0b0fee,#0b0b0f00);pointer-events:none}
.sd-top *{pointer-events:auto}
.sd-brand{font:700 11px 'Space Grotesk',sans-serif;letter-spacing:2px;text-transform:uppercase;color:var(--muted,#9a9aa6)}
.sd-x{width:40px;height:40px;border-radius:50%;border:1px solid #ffffff22;background:#17171ccc;color:inherit;font-size:18px;cursor:pointer;display:grid;place-items:center;backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px)}
.sd-x:hover{background:#ffffff1a}
.sd-hero{padding:18px 0 34px}
.sd-sig{font:600 clamp(26px,5.6vw,46px)/1.16 'Space Grotesk',sans-serif;letter-spacing:-.02em;margin:10px 0 18px;text-wrap:balance}
.sd-sig b{color:var(--accent,#c3ef87);font-weight:700}
.sd-sig.sd-none{color:var(--muted,#9a9aa6)}
.sd-cov{font-size:12.5px;color:var(--muted,#9a9aa6);line-height:1.5}
.sd-cov b{color:var(--text,#f3f3f6);font-weight:600}
.sd-sec{margin:0 0 22px;padding:22px 20px 20px;border-radius:24px;background:#ffffff0a;border:1px solid #ffffff14;backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px)}
.sd-sec h2{font:700 12px 'Space Grotesk',sans-serif;letter-spacing:1.8px;text-transform:uppercase;color:var(--accent,#c3ef87);margin:0 0 4px}
.sd-sec h3{font:600 22px/1.2 'Space Grotesk',sans-serif;margin:0 0 6px;letter-spacing:-.01em}
.sd-sec .sd-cov{margin:0 0 16px}
.sd-sec.sd-off{opacity:.55}.sd-sec.sd-off h2{color:var(--muted,#9a9aa6)}
.sd-why{padding:14px 16px;border-radius:14px;border:1px dashed #ffffff26;color:var(--muted,#9a9aa6);font-size:14px}
.sd-rv{opacity:0;transform:translateY(22px);transition:opacity .7s cubic-bezier(.2,.7,.2,1),transform .7s cubic-bezier(.2,.7,.2,1)}
.sd-rv.in{opacity:1;transform:none}
.sd-svg{width:100%;height:auto;display:block;overflow:visible}
.sd-svg text{font-family:'DM Sans',system-ui,sans-serif;fill:var(--muted,#9a9aa6)}
.sd-bar{fill:color-mix(in srgb,var(--accent,#c3ef87) 70%,#1c1c24);transform-box:fill-box;transform-origin:50% 100%;transition:transform .8s cubic-bezier(.2,.7,.2,1)}
.sd-rv:not(.in) .sd-bar{transform:scaleY(0)}
.sd-band{fill:#ffffff12;stroke:#ffffff30;stroke-dasharray:3 4}
.sd-med{stroke:#fff;stroke-width:1.5}
.sd-seg{cursor:pointer;stroke:#0b0b0f;stroke-width:1.4;transition:filter .15s,opacity .6s}
.sd-seg:hover,.sd-seg.sel{filter:brightness(1.3);stroke:#fff}
.sd-seg.nil{cursor:default}.sd-seg.nil:hover{filter:none;stroke:#0b0b0f}
.sd-rv:not(.in) .sd-seg{opacity:0}
.sd-wheel text{fill:#fff;font:600 10px 'Space Grotesk',sans-serif;pointer-events:none;text-anchor:middle;dominant-baseline:central}
.sd-wheel .mid{fill:var(--muted,#9a9aa6);font-weight:500;font-size:11px}
.sd-wheel .mid.big{fill:var(--text,#f3f3f6);font-size:22px;font-weight:700}
.sd-list{margin-top:14px;display:flex;flex-direction:column;gap:6px}
.sd-row{display:flex;align-items:center;gap:12px;padding:9px 12px;border-radius:14px;background:#ffffff0c}
.sd-row div{min-width:0;flex:1}.sd-row strong{display:block;font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.sd-row small{color:var(--muted,#9a9aa6);font-size:12px}
.sd-btn{border:0;border-radius:99px;padding:8px 14px;font:600 13px 'DM Sans',system-ui,sans-serif;background:var(--accent,#c3ef87);color:#101013;cursor:pointer;flex:none}
.sd-btn:hover{filter:brightness(1.1)}.sd-btn[disabled]{opacity:.4;cursor:default;filter:none}
.sd-btn.ghost{background:#ffffff14;color:var(--text,#f3f3f6)}
.sd-read{min-height:20px;margin-top:8px;font-size:13px;color:var(--text,#f3f3f6);text-align:center}
.sd-clk-b{stroke-linecap:round;transition:stroke-dashoffset .9s ease}
.sd-hr{cursor:pointer}.sd-hr:hover line{stroke-width:11}
.sd-leg{display:flex;gap:16px;justify-content:center;font-size:12px;color:var(--muted,#9a9aa6);margin-top:6px;flex-wrap:wrap}
.sd-leg i{display:inline-block;width:10px;height:10px;border-radius:50%;margin-right:6px;vertical-align:-1px}
.sd-cloud{display:flex;flex-wrap:wrap;gap:6px 12px;align-items:baseline;justify-content:center;line-height:1.1}
.sd-tag{border:0;background:none;color:var(--text,#f3f3f6);font-family:'Space Grotesk',sans-serif;font-weight:600;cursor:pointer;padding:4px 2px;transition:color .15s,transform .15s}
.sd-tag:hover{color:var(--accent,#c3ef87);transform:scale(1.06)}
.sd-wr{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:8px}
.sd-wr button{display:flex;align-items:center;gap:10px;text-align:left;width:100%;padding:11px 14px;border-radius:14px;border:1px solid #ffffff14;background:#ffffff0c;color:inherit;font:inherit;cursor:pointer}
.sd-wr button:hover{background:#ffffff18}
.sd-wr strong{flex:1;font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.sd-wr em{font-style:normal;font:600 12px 'Space Grotesk',sans-serif;color:var(--accent,#c3ef87)}
.sd-drift{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px}
.sd-dc{padding:14px 16px;border-radius:16px;background:#ffffff0c}
.sd-dc small{display:block;color:var(--muted,#9a9aa6);font-size:12px;margin-bottom:6px}
.sd-dc b{font:700 26px 'Space Grotesk',sans-serif}.sd-dc span{color:var(--accent,#c3ef87);font-size:13px;margin-left:6px}
.sd-dc p{margin:6px 0 0;font-size:13px;color:var(--muted,#9a9aa6)}
.sd-act{text-align:center;padding:10px 0 20px}
.sd-act .sd-btn{padding:15px 26px;font-size:16px}
.sd-act p{color:var(--muted,#9a9aa6);font-size:12.5px;margin:10px 0 0}
@media (max-width:820px){.sd-sec{padding:18px 15px 16px;border-radius:20px}.sd-scroll{padding-bottom:calc(120px + env(safe-area-inset-bottom))}}
@media (prefers-reduced-motion:reduce){.sd-root,.sd-rv,.sd-bar,.sd-seg{transition:none!important}.sd-rv{opacity:1;transform:none}.sd-rv:not(.in) .sd-bar{transform:none}.sd-rv:not(.in) .sd-seg{opacity:1}}
`;
 let root, scroll, body, isOpen = false, io = null, selCam = null, refreshT = 0, offFeat = null;

 function cov(P, extra) {
  return `<p class="sd-cov">Based on <b>${nf(P.coverage.analysed)}</b> analysed of <b>${nf(P.coverage.total)}</b> tracks &middot; <b>${nf(P.plays)}</b> plays${extra ? ' &middot; ' + extra : ''}</p>`;
 }
 const sec = (title, head, inner, off) => `<section class="sd-sec sd-rv${off ? ' sd-off' : ''}"><h2>${esc(title)}</h2>${head ? `<h3>${esc(head)}</h3>` : ''}${inner}</section>`;
 const why = t => `<div class="sd-why">${esc(t)}</div>`;
 const basisNote = P => P.basis === 'plays' ? 'weighted by your plays' : 'weighted equally (no plays yet)';

 function secTempo(P) {
  if (!P.bpm) return sec('Tempo spectrum', 'Your tempo range', why('Analyse and play more tracks to map your tempo spectrum.'), true);
  const bins = P.bpmHist, max = Math.max(...bins.map(b => b.w)), W = 600, H = 170, L = 8, R = 8, bw = (W - L - R) / bins.length, lo = bins[0].from, span = bins.length * 5;
  const x = v => L + (v - lo) / span * (W - L - R);
  let s = `<rect class="sd-band" x="${x(P.bpm.p25).toFixed(1)}" y="6" width="${Math.max(3, x(P.bpm.p75) - x(P.bpm.p25)).toFixed(1)}" height="${H - 6}" rx="6"/>`;
  bins.forEach((b, i) => { const h = b.w ? Math.max(3, b.w / max * (H - 24)) : 0; s += `<rect class="sd-bar" x="${(L + i * bw + 1.5).toFixed(1)}" y="${(H - h).toFixed(1)}" width="${(bw - 3).toFixed(1)}" height="${h.toFixed(1)}" rx="3" style="transition-delay:${i * 25}ms"><title>${b.from}–${b.from + 4} BPM · ${b.n} analysed tracks</title></rect>`; });
  s += `<line class="sd-med" x1="${x(P.bpm.median).toFixed(1)}" x2="${x(P.bpm.median).toFixed(1)}" y1="2" y2="${H}"/>`;
  const step = span > 100 ? 20 : 10; for (let v = Math.ceil(lo / step) * step; v <= lo + span; v += step) s += `<text x="${x(v).toFixed(1)}" y="${H + 16}" font-size="11" text-anchor="middle">${v}</text>`;
  return sec('Tempo spectrum', `Median ${P.bpm.median} BPM`, cov(P, basisNote(P)) + `<svg class="sd-svg" viewBox="0 0 ${W} ${H + 22}" role="img" aria-label="Histogram of analysed tempos. Median ${P.bpm.median} BPM, middle half between ${P.bpm.p25} and ${P.bpm.p75}.">${s}</svg><div class="sd-leg"><span>Shaded band: middle half of your listening, ${P.bpm.p25}–${P.bpm.p75} BPM</span><span>White line: median</span></div>`);
 }

 const rad = d => d * Math.PI / 180;
 function arcPath(cx, cy, r0, r1, a0, a1) {
  const p = (r, a) => [cx + r * Math.cos(rad(a)), cy + r * Math.sin(rad(a))].map(v => v.toFixed(2));
  const [x0, y0] = p(r1, a0), [x1, y1] = p(r1, a1), [x2, y2] = p(r0, a1), [x3, y3] = p(r0, a0);
  return `M${x0} ${y0}A${r1} ${r1} 0 0 1 ${x1} ${y1}L${x2} ${y2}A${r0} ${r0} 0 0 0 ${x3} ${y3}Z`;
 }
 function secKeys(P) {
  const vals = Object.values(P.keys);
  if (!vals.length) return sec('Camelot key wheel', 'Your harmonic home', why('Play more analysed tracks to map your key wheel.'), true);
  const max = Math.max(...vals), C = 170;
  let s = '';
  for (let n = 1; n <= 12; n++) for (const L of ['B', 'A']) {
   const id = n + L, share = P.keys[id] || 0, has = (P.tracksByCamelot[id] || []).length > 0;
   const a = -90 + (n - 1) * 30, r0 = L === 'B' ? 112 : 68, r1 = L === 'B' ? 158 : 108, pct = share ? 14 + share / max * 76 : 0;
   const fill = share ? `color-mix(in srgb,var(--accent,#c3ef87) ${pct.toFixed(0)}%,#1c1c24)` : '#1b1b23';
   const mid = a, rm = (r0 + r1) / 2, tx = C + rm * Math.cos(rad(mid)), ty = C + rm * Math.sin(rad(mid));
   s += `<path class="sd-seg${has ? '' : ' nil'}${selCam === id ? ' sel' : ''}" data-cam="${id}" d="${arcPath(C, C, r0, r1, a - 14, a + 14)}" style="fill:${fill};transition-delay:${(n * 30 + (L === 'A' ? 180 : 0))}ms" role="button" aria-label="${id}: ${Math.round(share * 100)}% of listening, ${(P.tracksByCamelot[id] || []).length} tracks"><title>${id} · ${(share * 100).toFixed(1)}% · ${(P.tracksByCamelot[id] || []).length} tracks</title></path><text x="${tx.toFixed(1)}" y="${ty.toFixed(1)}" style="fill:${share / max > .55 ? '#101013' : '#fff'}">${id}</text>`;
  }
  const top = Object.entries(P.keys).sort((a, b) => b[1] - a[1])[0];
  s += `<text class="mid" x="${C}" y="${C - 16}">Top key</text><text class="mid big" x="${C}" y="${C + 8}">${esc(top[0])}</text><text class="mid" x="${C}" y="${C + 28}">${Math.round(top[1] * 100)}%</text>`;
  return sec('Camelot key wheel', 'The keys you play in', cov(P, basisNote(P)) + `<svg class="sd-svg sd-wheel" viewBox="0 0 340 340" style="max-width:440px;margin:0 auto" role="group" aria-label="Camelot key wheel heat map">${s}</svg><div class="sd-leg"><span>Outer ring: major (B)</span><span>Inner ring: minor (A)</span><span>Brighter = more of your listening</span></div><div class="sd-list" id="sdKeyList">${keyList(P)}</div>`);
 }
 function keyList(P) {
  if (!selCam) return '<div class="sd-read" style="color:var(--muted,#9a9aa6)">Tap a segment to see the tracks in that key.</div>';
  const list = (P.tracksByCamelot[selCam] || []).slice(0, 8), j = journalData().tracks || {};
  if (!list.length) return `<div class="sd-read" style="color:var(--muted,#9a9aa6)">No analysed tracks in ${esc(selCam)}.</div>`;
  return `<div class="sd-read" style="margin:0 0 4px">${esc(selCam)} · ${(P.tracksByCamelot[selCam] || []).length} tracks</div>` + list.map((t, i) => `<div class="sd-row"><div><strong>${esc(t.title)}</strong><small>${esc(t.artist)} · ${j[sKey(t)]?.count || 0} plays</small></div><button class="sd-btn" data-play="${i}" aria-label="Play ${esc(t.title)}">Play</button></div>`).join('');
 }

 function secClock(P) {
  if (P.energyEvents < 5 && P.listenedMinutes < 10) return sec('Energy clock', 'Your day, in energy', why('Play more tracks across the day to see your 24-hour energy clock. Needs listening events matched to analysed tracks.'), true);
  const C = 190, maxM = Math.max(1, ...P.minutesByHour);
  let s = '';
  for (const r of [48, 110, 122, 162]) s += `<circle cx="${C}" cy="${C}" r="${r}" fill="none" stroke="#ffffff${r === 110 || r === 122 ? '10' : '18'}" stroke-dasharray="${r > 100 ? '2 5' : ''}"/>`;
  const pt = (r, h) => { const a = rad(-90 + h * 15 + 7.5); return [C + r * Math.cos(a), C + r * Math.sin(a)]; };
  for (let h = 0; h < 24; h++) {
   const e = P.energyByHour[h], m = P.minutesByHour[h]; let bars = '';
   if (e != null) { const [x0, y0] = pt(48, h), [x1, y1] = pt(48 + e * 60, h); bars += `<line class="sd-clk-b" x1="${x0.toFixed(1)}" y1="${y0.toFixed(1)}" x2="${x1.toFixed(1)}" y2="${y1.toFixed(1)}" stroke="var(--accent,#c3ef87)" stroke-width="9"/>`; }
   if (m > 0) { const [x0, y0] = pt(124, h), [x1, y1] = pt(124 + Math.max(2, m / maxM * 38), h); bars += `<line class="sd-clk-b" x1="${x0.toFixed(1)}" y1="${y0.toFixed(1)}" x2="${x1.toFixed(1)}" y2="${y1.toFixed(1)}" stroke="#7af0ff" stroke-width="9" opacity=".85"/>`; }
   const [hx0, hy0] = pt(48, h), [hx1, hy1] = pt(166, h);
   s += `<g class="sd-hr" data-hr="${h}"><line x1="${hx0.toFixed(1)}" y1="${hy0.toFixed(1)}" x2="${hx1.toFixed(1)}" y2="${hy1.toFixed(1)}" stroke="transparent" stroke-width="13"/>${bars}</g>`;
  }
  for (const h of [0, 6, 12, 18]) { const [x, y] = pt(178, h - .5); s += `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" font-size="11" text-anchor="middle" dominant-baseline="central">${hourLabel(h)}</text>`; }
  const ph = peakHour(P), def = ph != null ? `Energy peaks near ${hourLabel(ph)} (avg ${Math.round(P.energyByHour[ph] * 100)}%, ${P.energyCountByHour[ph]} plays)` : 'Tap an hour for details';
  return sec('Energy clock', 'Your day, in energy', cov(P, `${nf(P.energyEvents)} timed plays matched to analysed tracks`) + `<svg class="sd-svg" viewBox="0 0 380 380" style="max-width:460px;margin:0 auto" role="img" aria-label="24-hour clock of average energy and listening minutes">${s}</svg><div class="sd-read" id="sdHr" data-def="${esc(def)}">${esc(def)}</div><div class="sd-leg"><span><i style="background:var(--accent,#c3ef87)"></i>Average energy (inner)</span><span><i style="background:#7af0ff"></i>Minutes listened (outer)</span></div>`);
 }

 function secTags(P) {
  if (!P.tags.length) return sec('Tag galaxy', 'Genres you orbit', why('No MusicBrainz tags on your tracks yet. Tags appear as the library is enriched.'), true);
  const max = P.tags[0][1], min = P.tags[P.tags.length - 1][1], items = P.tags.slice().sort((a, b) => a[0].localeCompare(b[0]));
  const cloud = items.map(([t, w]) => { const k = max === min ? .5 : (w - min) / (max - min); return `<button class="sd-tag" data-tag="${esc(t)}" style="font-size:${(14 + k * 26).toFixed(1)}px;opacity:${(.55 + k * .45).toFixed(2)}" title="${esc(t)} · ${P.tagTracks[t]} tracks">${esc(t)}</button>`; }).join('');
  return sec('Tag galaxy', 'Genres you orbit', `<p class="sd-cov">Based on MusicBrainz tags for <b>${nf(P.tagCoverage)}</b> of <b>${nf(P.coverage.total)}</b> tracks &middot; ${P.metaBasis === 'plays' ? 'weighted by your plays' : 'weighted equally (no plays yet)'}</p><div class="sd-cloud">${cloud}</div>`);
 }
 function secWriters(P) {
  if (!P.writers.length) return sec('Writers', 'Names you keep coming back to', why('No writer credits in MusicBrainz for your tracks yet.'), true);
  const unit = P.metaBasis === 'plays' ? 'plays' : 'tracks';
  return sec('Writers', 'Names you keep coming back to', `<p class="sd-cov">Based on writer credits for <b>${nf(P.writerCoverage)}</b> of <b>${nf(P.coverage.total)}</b> tracks &middot; counts are ${unit}</p><div class="sd-wr">${P.writers.slice(0, 12).map(([n, w], i) => `<button data-writer="${i}"><strong>${esc(n)}</strong><em>${nf(w)}</em></button>`).join('')}</div>`);
 }
 function secDrift(P) {
  const d = P.drift, c = P.driftCounts;
  if (!d) return sec('Drift', 'How your taste moved', why(`Needs at least ${c.need} analysed plays in both the last 7 days (you have ${c.recent}) and the 30 days before that (you have ${c.previous}).`), true);
  const delta = (a, b, f, u) => { if (a == null || b == null) return ''; const x = b - a; return Math.abs(x) < 0.5 / (f || 1) ? 'steady' : (x > 0 ? '+' : '−') + Math.abs(x * (f || 1)).toFixed(f ? 0 : 0) + u; };
  const bd = d.bpm[1] - d.bpm[0], ed = (d.energy[1] - d.energy[0]) * 100;
  const tags = (d.rising.length || d.fading.length) ? `<div class="sd-dc" style="grid-column:1/-1"><small>Top tags</small>${d.rising.length ? `<p style="margin:0;color:var(--text,#f3f3f6)">Rising: ${d.rising.map(esc).join(', ')}</p>` : ''}${d.fading.length ? `<p style="margin:4px 0 0">Fading: ${d.fading.map(esc).join(', ')}</p>` : ''}</div>` : (d.topRecent.length ? `<div class="sd-dc" style="grid-column:1/-1"><small>Top tags</small><p style="margin:0">Unchanged: ${d.topRecent.map(esc).join(', ')}</p></div>` : '');
  return sec('Drift', 'How your taste moved', `<p class="sd-cov">Last 7 days (<b>${c.recent}</b> analysed plays) vs the 30 days before (<b>${c.previous}</b>)</p><div class="sd-drift"><div class="sd-dc"><small>Median tempo</small><b>${Math.round(d.bpm[1])}</b> BPM<span>${Math.abs(bd) < 1 ? 'steady' : (bd > 0 ? '+' : '−') + Math.round(Math.abs(bd))}</span><p>was ${Math.round(d.bpm[0])} BPM</p></div><div class="sd-dc"><small>Average energy</small><b>${Math.round(d.energy[1] * 100)}%</b><span>${Math.abs(ed) < 1 ? 'steady' : (ed > 0 ? '+' : '−') + Math.round(Math.abs(ed))} pts</span><p>was ${Math.round(d.energy[0] * 100)}%</p></div>${tags}</div>`);
 }
 function secAction(P) {
  const v = vibeText(P), can = !!(v && window.AfterhoursOracle?.vibe);
  return `<section class="sd-act sd-rv"><button class="sd-btn" id="sdMake"${can ? '' : ' disabled'}>Make a mix that sounds like me</button><p>${v ? (can ? `Asks Oracle for “${esc(v)}”` : 'Oracle is not available.') : 'Analyse and play more tracks to build your signature first.'}</p></section>`;
 }

 function render() {
  const P = profile(), sig = signature(P);
  const hero = `<header class="sd-hero sd-rv"><div class="sd-brand">Your sound</div>${sig ? `<h1 class="sd-sig" style="margin:10px 0 18px">${sig.map(x => x.n ? `<b>${esc(x.t)}</b>` : esc(x.t)).join('')}</h1>` : `<h1 class="sd-sig sd-none">Your sound is still forming.</h1>`}${cov(P)}${sig ? '' : '<p class="sd-cov">Play more tracks, and let Afterhours analyse them, to decode your taste. Nothing here is guessed.</p>'}</header>`;
  body.innerHTML = hero + secTempo(P) + secKeys(P) + secClock(P) + secTags(P) + secWriters(P) + secDrift(P) + secAction(P);
  observe();
 }
 function observe() {
  io?.disconnect();
  const els = [...body.querySelectorAll('.sd-rv')];
  if (reduced() || !('IntersectionObserver' in window)) return els.forEach(e => e.classList.add('in'));
  io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { root: scroll, threshold: .12 });
  els.forEach(e => io.observe(e));
 }
 function refresh() { // re-render in place, keep scroll, skip entrance animation
  const y = scroll.scrollTop; render(); body.querySelectorAll('.sd-rv').forEach(e => e.classList.add('in')); scroll.scrollTop = y;
 }

 function build() {
  if (root) return;
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  root = document.createElement('div'); root.className = 'sd-root'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-label', 'Your Sound');
  root.innerHTML = `<div class="sd-top"><span class="sd-brand">◐ Your Sound</span><button class="sd-x" aria-label="Close Your Sound">✕</button></div><div class="sd-scroll"><div class="sd-wrap"></div></div>`;
  document.body.appendChild(root);
  scroll = root.querySelector('.sd-scroll'); body = root.querySelector('.sd-wrap');
  root.querySelector('.sd-x').onclick = () => close();
  body.addEventListener('click', e => {
   const P = profile(), t = e.target;
   const seg = t.closest('[data-cam]');
   if (seg) { const id = seg.dataset.cam; if (!(P.tracksByCamelot[id] || []).length) return; selCam = selCam === id ? null : id; body.querySelectorAll('.sd-seg').forEach(x => x.classList.toggle('sel', x.dataset.cam === selCam)); const l = body.querySelector('#sdKeyList'); if (l) l.innerHTML = keyList(P); return; }
   const pl = t.closest('[data-play]');
   if (pl) { const tr = (P.tracksByCamelot[selCam] || [])[Number(pl.dataset.play)]; if (tr) try { playTrack(tr); } catch (err) { console.warn('[sound] play failed', err); } return; }
   const tag = t.closest('[data-tag]'); if (tag) { if (window.AfterhoursOracle?.open) { close(); window.AfterhoursOracle.open(tag.dataset.tag); } return; }
   const wr = t.closest('[data-writer]');
   if (wr) { const name = P.writers[Number(wr.dataset.writer)]?.[0]; if (!name) return; if (window.AfterhoursRadar?.open) { close(); window.AfterhoursRadar.open({ writer: name }); } else try { toast('Discovery Radar is not available yet'); } catch {} return; }
   if (t.closest('#sdMake')) { const v = vibeText(P); if (v && window.AfterhoursOracle?.vibe) { close(); window.AfterhoursOracle.vibe(v); } return; }
  });
  const hover = e => {
   const h = e.target.closest?.('[data-hr]'); const out = body.querySelector('#sdHr'); if (!out) return;
   if (!h) { out.textContent = out.dataset.def; return; }
   const i = Number(h.dataset.hr), P = profile(), en = P.energyByHour[i];
   out.textContent = `${hourLabel(i)} · ${en != null ? 'avg energy ' + Math.round(en * 100) + '% (' + P.energyCountByHour[i] + ' plays)' : 'no analysed plays'} · ${Math.round(P.minutesByHour[i])} min listened`;
  };
  body.addEventListener('mouseover', hover); body.addEventListener('click', hover);
 }

 function open() {
  build();
  if (isOpen) return;
  isOpen = true; selCam = null; root.classList.add('on');
  try { window.AfterhoursHub?.pushOverlay(root, () => { if (isOpen) close(true); }); } catch {}
  render(); scroll.scrollTop = 0;
  requestAnimationFrame(() => root.classList.add('vis'));
  try { offFeat = S()?.on?.('features', () => { invalidate(); if (isOpen) { clearTimeout(refreshT); refreshT = setTimeout(() => isOpen && refresh(), 600); } }); } catch {}
  root.querySelector('.sd-x').focus({ preventScroll: true });
 }
 function close(fromHub) {
  if (!isOpen) return;
  isOpen = false; clearTimeout(refreshT); io?.disconnect(); root.classList.remove('vis'); root.classList.remove('on');
  if (typeof offFeat === 'function') { try { offFeat(); } catch {} } offFeat = null;
  if (!fromHub) try { window.AfterhoursHub?.popOverlay(root); } catch {}
 }
 document.addEventListener('keydown', e => { if (e.key === 'Escape' && isOpen) { e.stopPropagation(); e.preventDefault(); close(); } }, true);

 // keep the cached profile fresh even while closed
 try { S()?.on?.('features', invalidate); } catch {}

 window.AfterhoursSound = { open, close: () => close(), profile };
 try { window.AfterhoursHub?.register({ id: 'sound', label: 'Your Sound', icon: '◐', hint: 'Your taste, decoded', order: 15, open: () => open() }); } catch (e) { console.warn('[sound] hub register failed', e); }
})();
