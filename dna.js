'use strict';
// Taste DNA: a rotating double helix of your most-played tracks + stats computed only from recorded plays,
// exportable as a 1080×1920 poster (generated and downloaded locally).
(function (G) {
 /* ---------- pure stats ---------- */
 function computeStats(events, featuresByTitle) {
  const ev = (events || []).filter(e => e && Number.isFinite(e.startedAt));
  const plays = ev.length, secs = ev.reduce((s, e) => s + (Number(e.listenedSeconds) || 0), 0);
  const fin = ev.filter(e => !e.earlySkip && e.duration && e.listenedSeconds >= e.duration * .8).length, judged = ev.filter(e => e.duration > 0).length;
  const art = new Map(), hours = new Array(24).fill(0), keys = new Map(); let night = 0, eS = 0, vS = 0, fN = 0;
  for (const e of ev) {
   if (e.artist) art.set(e.artist, (art.get(e.artist) || 0) + 1);
   const h = Number.isFinite(e.localHour) ? e.localHour : new Date(e.startedAt).getHours(); hours[h]++; if (h >= 22 || h < 5) night++;
   const f = featuresByTitle?.(e); if (f && !f.estimated) { fN++; eS += f.energy; vS += f.valence ?? .5; if (f.camelot) keys.set(f.camelot, (keys.get(f.camelot) || 0) + 1); }
  }
  const peak = plays ? hours.indexOf(Math.max(...hours)) : null;
  return { plays, hours: Math.round(secs / 360) / 10, completion: judged >= 5 ? fin / judged : null, judged,
   topArtists: [...art].sort((a, b) => b[1] - a[1]).slice(0, 5), peakHour: peak, hourly: hours,
   nightOwl: plays >= 10 ? night / plays : null, topKey: fN >= 5 ? [...keys].sort((a, b) => b[1] - a[1])[0]?.[0] || null : null,
   energy: fN >= 5 ? eS / fN : null, valence: fN >= 5 ? vS / fN : null, measuredShare: plays ? fN / plays : 0 };
 }
 if (typeof module !== 'undefined' && module.exports) module.exports = { computeStats };
 if (typeof window === 'undefined') return;

 const W = window, $ = id => document.getElementById(id), TA = () => W.AfterhoursTasteAdapter, S = () => W.AfterhoursSonic;
 const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
 const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
 const lib = () => { try { return (typeof tracks !== 'undefined' ? tracks : []).filter(t => playable(t)); } catch { return []; } };
 let played = 0, root, cv, ctx, raf = 0, rot = 0, spin = .004, zoom = 1, rungs = [], st = null, isPreview = false, dpr = 1, drag = null, onKey, sel = null;
 const feat = t => { try { const f = S()?.features?.(t); if (!f) return null; return { ...f, estimated: !S().isReal(t) }; } catch { return null; } };
 function gather() {
  const j = TA()?.journal?.() || {}, keyOf = t => TA()?.key?.(t) || t.id, L = lib(), byKey = new Map(L.map(t => [keyOf(t), t]));
  const byTA = new Map(L.map(t => [(t.title || '') + '\u0001' + (t.artist || ''), t]));
  const counts = Object.entries(j.tracks || {}).map(([k, r]) => ({ t: byKey.get(k), n: r.count || 0, c: r.completions || 0 })).filter(x => x.t && x.n > 0).sort((a, b) => b.n - a.n);
  isPreview = !counts.length; played = Math.min(40, counts.length);
  const top = counts.slice(0, 40), have = new Set(top.map(x => x.t.id));
  if (top.length < 16) for (const t of L) { if (top.length >= Math.min(40, Math.max(16, top.length))) break; if (!have.has(t.id)) top.push({ t, n: 0, c: 0 }); }
  rungs = top.map((x, i) => { const f = feat(x.t); let h = 140; try { h = S().hue(x.t); } catch {} return { ...x, f, h, i, comp: x.n ? x.c / x.n : .5 }; });
  st = computeStats(j.events, e => { const t = byTA.get((e.title || '') + '\u0001' + (e.artist || '')); return t ? feat(t) : null; });
  // events is capped; the journal's running totals are not. Ratios stay based on the events themselves.
  st.plays = Math.max(st.plays, j.starts || 0); st.hours = Math.max(st.hours, Math.round((j.minutesSeconds || 0) / 360) / 10);
 }
 function size() { if (!cv) return; dpr = Math.min(2, devicePixelRatio || 1); const r = cv.getBoundingClientRect(); cv.width = r.width * dpr; cv.height = r.height * dpr; }
 function drawHelix(c, w, h, t, energy, scale = 1, pickMode = false) {
  const n = rungs.length, cx = w / 2, span = h * .86 * zoom, top = (h - span) / 2, R = Math.min(w * .32, 190 * scale * dpr) * zoom, TW = Math.PI * 2 * 2.2, amp = 1 + energy * .08;
  const at = u => { const a = u * TW + rot; return { y: top + span * u, x1: cx + Math.cos(a) * R * amp, x2: cx - Math.cos(a) * R * amp, z1: Math.sin(a), z2: -Math.sin(a) }; };
  const pts = rungs.map((r, i) => ({ ...at((i + .5) / Math.max(1, n)), r }));
  if (pickMode) return pts;
  for (const [k, col] of [[0, '#7af0ff'], [1, '#d68cff']]) for (let i = 0; i < 160; i++) {
   const p0 = at(i / 160), p1 = at((i + 1) / 160), z = k ? p0.z2 : p0.z1;
   c.beginPath(); c.moveTo(k ? p0.x2 : p0.x1, p0.y); c.lineTo(k ? p1.x2 : p1.x1, p1.y);
   c.strokeStyle = col + Math.round(40 + (z + 1) * 70).toString(16).padStart(2, '0'); c.lineWidth = (1.5 + (z + 1) * 1.5) * dpr * scale; c.stroke();
  }
  const order = pts.slice().sort((a, b) => a.z1 - b.z1);
  for (const p of order) {
   const r = p.r, depth = (p.z1 + 1) / 2, en = r.f && Number.isFinite(r.f.energy) ? r.f.energy : .5;
   const len = .35 + en * .65, mx = (p.x1 + p.x2) / 2, ax = mx + (p.x1 - mx) * len, bx = mx + (p.x2 - mx) * len;
   c.beginPath(); c.moveTo(ax, p.y); c.lineTo(bx, p.y); c.strokeStyle = `hsla(${r.h},85%,${45 + depth * 25}%,${.35 + depth * .65})`; c.lineWidth = (2 + depth * 3) * dpr * scale;
   if (!r.f || r.f.estimated) c.setLineDash([5 * dpr * scale, 4 * dpr * scale]); c.stroke(); c.setLineDash([]);
   const nodeR = (3 + r.comp * 6) * dpr * scale * (.6 + depth * .6) * (sel === r ? 1.6 : 1);
   for (const [x, z] of [[p.x1, p.z1], [p.x2, p.z2]]) { c.beginPath(); c.arc(x, p.y, nodeR * (.7 + (z + 1) * .2), 0, 7); c.fillStyle = `hsla(${r.h},90%,${60 + (z + 1) * 10}%,${(.5 + (z + 1) * .25) * (r.n || isPreview ? 1 : .35)})`; c.shadowColor = `hsl(${r.h},90%,60%)`; c.shadowBlur = 12 * dpr * scale; c.fill(); c.shadowBlur = 0; }
  }
  return pts;
 }
 function loop() {
  raf = requestAnimationFrame(loop); if (document.hidden || !ctx) return;
  let fr = {}; try { fr = S()?.frame?.() || {}; } catch {}
  if (!drag) rot += reduced() ? 0 : spin; spin += (.004 - spin) * .02;
  const w = cv.width, h = cv.height; ctx.clearRect(0, 0, w, h); drawHelix(ctx, w, h, 0, reduced() ? 0 : (fr.energy || 0));
 }
 const pct = v => v == null ? '—' : Math.round(v * 100) + '%';
 const hr = h => h == null ? '—' : `${String(h).padStart(2, '0')}:00`;
 function statsHTML() {
  const s = st, need = '<i>needs more plays</i>';
  return `<div class="tdna-big"><b>${s.plays.toLocaleString()}</b><span>plays recorded</span></div><div class="tdna-big"><b>${s.hours}</b><span>hours heard</span></div>
  <dl><dt>Finish rate</dt><dd>${s.completion == null ? need : pct(s.completion) + ` <small>of ${s.judged}</small>`}</dd><dt>Peak hour</dt><dd>${s.plays ? hr(s.peakHour) : need}</dd>
  <dt>Night-owl index</dt><dd>${s.nightOwl == null ? need : pct(s.nightOwl) + ' <small>22:00–05:00</small>'}</dd><dt>Home key</dt><dd>${s.topKey || need}</dd>
  <dt>Mean energy</dt><dd>${s.energy == null ? need : s.energy.toFixed(2)}</dd><dt>Measured coverage</dt><dd>${pct(s.measuredShare)} <small>of plays</small></dd></dl>
  <div class="tdna-hours">${s.hourly.map((v, i) => `<i style="--v:${s.plays ? v / Math.max(...s.hourly) : 0}" title="${hr(i)} · ${v} plays"></i>`).join('')}</div>
  <h4>Top artists</h4><ol>${s.topArtists.map(([a, n]) => `<li>${esc(a)} <small>${n}</small></li>`).join('') || '<li><i>no plays yet</i></li>'}</ol>`;
 }
 function card(r) {
  root.querySelector('.tdna-card')?.remove(); sel = r; if (!r) return;
  const d = document.createElement('div'); d.className = 'tdna-card';
  d.innerHTML = `<b>${esc(r.t.title)}</b><small>${esc(r.t.artist || '')}${r.n ? ` · ${r.n} plays · ${Math.round(r.comp * 100)}% finished` : ''}${r.f ? ` · ${r.f.camelot || ''} · ${r.f.bpm || '?'} BPM${r.f.estimated ? ' (estimated)' : ''}` : ''}</small><button type="button">▶ Play</button>`;
  d.querySelector('button').onclick = () => { try { playTrack(r.t); } catch {} };
  root.querySelector('.tdna-stage').appendChild(d);
 }
 function poster() {
  const W2 = 1080, H2 = 1920, c = document.createElement('canvas'); c.width = W2; c.height = H2; const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, W2, H2); g.addColorStop(0, '#13201a'); g.addColorStop(.5, '#0b0b0e'); g.addColorStop(1, '#1d1328'); x.fillStyle = g; x.fillRect(0, 0, W2, H2);
  const sd = dpr, sz = zoom; dpr = 1; zoom = 1; x.save(); x.translate(0, 120); drawHelix(x, W2, 1100, 0, .3, 2.2); x.restore(); dpr = sd; zoom = sz;
  x.fillStyle = '#c3ef87'; x.font = '700 30px Space Grotesk, sans-serif'; x.fillText('AFTERHOURS · TASTE DNA', 80, 110);
  x.fillStyle = '#ffffff99'; x.font = '500 28px DM Sans, sans-serif'; x.fillText(new Date().toLocaleDateString(undefined, { month: 'long', year: 'numeric' }) + (isPreview ? ' · library preview' : ''), 80, 156);
  const s = st, rows = [['plays', s.plays.toLocaleString()], ['hours', String(s.hours)], ['finish rate', pct(s.completion)], ['peak hour', s.plays ? hr(s.peakHour) : '—'], ['night owl', pct(s.nightOwl)], ['home key', s.topKey || '—']];
  rows.forEach(([k, v], i) => { const cx = 80 + (i % 3) * 320, cy = 1340 + Math.floor(i / 3) * 170; x.fillStyle = '#fff'; x.font = '700 76px Space Grotesk, sans-serif'; x.fillText(v, cx, cy); x.fillStyle = '#ffffff88'; x.font = '600 26px DM Sans, sans-serif'; x.fillText(k.toUpperCase(), cx, cy + 40); });
  x.fillStyle = '#ffffffcc'; x.font = '600 30px DM Sans, sans-serif'; s.topArtists.slice(0, 5).forEach(([a], i) => x.fillText(`${i + 1}. ${a}`.slice(0, 40), 80, 1640 + i * 44));
  x.fillStyle = '#ffffff55'; x.font = '500 22px DM Sans, sans-serif'; x.fillText('Generated on this device from recorded plays only.', 80, 1880);
  c.toBlob(b => { if (!b) return; const u = URL.createObjectURL(b), a = document.createElement('a'); a.href = u; a.download = `afterhours-taste-dna-${new Date().toISOString().slice(0, 7)}.png`; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); }, 'image/png');
 }
 const css = `
 .tdna{position:fixed;inset:0;z-index:80;background:radial-gradient(circle at 50% 40%,#18241c,#07070a 70%);color:#f3f1f4;display:grid;grid-template-columns:minmax(0,1fr) 340px;overflow:auto}
 .tdna-stage{position:relative;min-height:60vh;touch-action:none}.tdna-stage canvas{position:absolute;inset:0;width:100%;height:100%;cursor:grab}
 .tdna-title{position:absolute;left:16px;top:calc(16px + env(safe-area-inset-top));pointer-events:none}.tdna-title h2{margin:0;font:700 clamp(30px,5vw,54px)/.95 'Space Grotesk',sans-serif;letter-spacing:-.04em}
 .tdna-title p{margin:6px 0 0;color:#9999a7;font-size:13px}.tdna-title em{font-style:normal;padding:2px 8px;border-radius:99px;background:#ffb36b;color:#101013;font:700 10px 'Space Grotesk',sans-serif;letter-spacing:1px}
 .tdna-side{background:#17171ccc;backdrop-filter:blur(18px) saturate(1.6);border-left:1px solid #ffffff1c;padding:calc(16px + env(safe-area-inset-top)) 16px 24px;display:flex;flex-direction:column;gap:12px}
 .tdna-side .row{display:flex;gap:8px;align-items:center}.tdna-close{margin-left:auto;width:44px;height:44px;border-radius:50%;background:#ffffff10;border:1px solid #ffffff1c}
 .tdna-export{padding:10px 16px;border-radius:99px;background:linear-gradient(135deg,var(--accent),#7af0ff);color:#101013;font-weight:700}
 .tdna-big{display:inline-flex;flex-direction:column;margin-right:22px}.tdna-big b{font:700 40px/1 'Space Grotesk',sans-serif;letter-spacing:-.03em}.tdna-big span{color:#9999a7;font-size:12px}
 .tdna dl{display:grid;grid-template-columns:auto 1fr;gap:6px 14px;margin:6px 0}.tdna dt{color:#9999a7;font-size:13px}.tdna dd{margin:0;font-weight:700;text-align:right}.tdna dd i,.tdna ol i{color:#ffb36b;font-weight:500;font-size:12px}.tdna small{color:#9999a7;font-weight:500}
 .tdna-hours{display:flex;align-items:flex-end;gap:2px;height:44px}.tdna-hours i{flex:1;height:calc(4% + var(--v)*96%);border-radius:2px;background:linear-gradient(var(--accent),#7af0ff)}
 .tdna h4{margin:6px 0 0;font:700 12px 'Space Grotesk',sans-serif;letter-spacing:1.6px;text-transform:uppercase;color:#9999a7}.tdna ol{margin:0;padding-left:20px;line-height:1.7}
 .tdna-card{position:absolute;left:50%;bottom:calc(20px + env(safe-area-inset-bottom));transform:translateX(-50%);width:min(320px,calc(100% - 32px));padding:14px;border-radius:16px;background:#17171ce6;border:1px solid #ffffff22;backdrop-filter:blur(18px)}
 .tdna-card b{display:block;font:700 16px 'Space Grotesk',sans-serif}.tdna-card small{display:block;margin:4px 0 10px}.tdna-card button{padding:8px 14px;border-radius:99px;background:var(--accent);color:#101013;font-weight:700}
 @media (max-width:820px){.tdna{grid-template-columns:1fr}.tdna-side{border-left:0;border-top:1px solid #ffffff1c}}`;
 function open() {
  if (root) return;
  if (!$('tdna-css')) { const s = document.createElement('style'); s.id = 'tdna-css'; s.textContent = css; document.head.appendChild(s); }
  gather();
  root = document.createElement('div'); root.className = 'tdna'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-label', 'Taste DNA');
  root.innerHTML = `<div class="tdna-stage"><canvas aria-label="Rotating helix of your most played tracks. Drag to spin, tap a rung for details."></canvas><div class="tdna-title"><h2>Taste DNA</h2><p>${isPreview ? '<em>LIBRARY PREVIEW</em> no plays recorded yet' : `${played < rungs.length ? `${played} played track${played === 1 ? '' : 's'} + ${rungs.length - played} unplayed library tracks (dim nodes)` : `Your top ${played} tracks by real plays`} · rung length = measured energy · dashed = estimated`}</p></div></div>
  <aside class="tdna-side"><div class="row"><button type="button" class="tdna-export">⤓ Export poster</button><button type="button" class="tdna-close" aria-label="Close Taste DNA">✕</button></div>${statsHTML()}</aside>`;
  document.body.appendChild(root); cv = root.querySelector('canvas'); ctx = cv.getContext('2d'); size();
  cv.addEventListener('pointerdown', e => { drag = { x: e.clientX, moved: false }; cv.setPointerCapture(e.pointerId); });
  cv.addEventListener('pointermove', e => { if (!drag) return; const dx = e.clientX - drag.x; if (Math.abs(dx) > 3) drag.moved = true; rot += dx * .01; spin = dx * .002; drag.x = e.clientX; });
  cv.addEventListener('pointerup', e => { if (drag && !drag.moved) { const r = cv.getBoundingClientRect(), y = (e.clientY - r.top) * dpr, pts = drawHelix(null, cv.width, cv.height, 0, 0, 1, true); let best = null, bd = 22 * dpr; for (const p of pts) { if (p.r && Math.abs(p.y - y) < bd) { bd = Math.abs(p.y - y); best = p.r; } } card(best); } drag = null; });
  cv.addEventListener('wheel', e => { e.preventDefault(); zoom = Math.max(.6, Math.min(2.2, zoom * (e.deltaY > 0 ? .94 : 1.06))); }, { passive: false });
  root.querySelector('.tdna-close').onclick = close; root.querySelector('.tdna-export').onclick = poster;
  onKey = e => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
  addEventListener('keydown', onKey, true); addEventListener('resize', size); W.AfterhoursHub?.pushOverlay(root, () => {});
  raf = requestAnimationFrame(loop);
 }
 function close() { if (!root) return; cancelAnimationFrame(raf); removeEventListener('keydown', onKey, true); removeEventListener('resize', size); const n = root; root = null; ctx = null; sel = null; n.remove(); W.AfterhoursHub?.popOverlay(n); }
 W.AfterhoursDNA = { open, close, stats: () => { gather(); return st; }, poster };
 W.AfterhoursHub?.register({ id: 'dna', label: 'Taste DNA', icon: '⧖', hint: 'Your listening, as a living helix', order: 72, open });
})(typeof window === 'undefined' ? globalThis : window);
