'use strict';
// Vibe Pad: draw a line across energy × valence and the queue follows it.
// plan() is pure (also exported for Node tests); the UI only uses measured or clearly-labelled estimated features.
(function (G) {
 /* ---------- pure planner ---------- */
 function resample(pts, n) {
  if (!pts || !pts.length || n < 1) return [];
  if (pts.length === 1) return Array.from({ length: n }, () => ({ x: pts[0].x, y: pts[0].y }));
  const seg = [0]; for (let i = 1; i < pts.length; i++) seg.push(seg[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
  const L = seg[seg.length - 1]; if (!L) return Array.from({ length: n }, () => ({ x: pts[0].x, y: pts[0].y }));
  const out = []; let j = 1;
  for (let k = 0; k < n; k++) {
   const d = n === 1 ? 0 : L * k / (n - 1);
   while (j < pts.length - 1 && seg[j] < d) j++;
   const a = pts[j - 1], b = pts[j], t = seg[j] - seg[j - 1] ? (d - seg[j - 1]) / (seg[j] - seg[j - 1]) : 0;
   out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
  }
  return out;
 }
 function camelotStep(a, b) {
  const pa = /^(\d{1,2})([AB])$/.exec(a || ''), pb = /^(\d{1,2})([AB])$/.exec(b || ''); if (!pa || !pb) return null;
  const d = Math.min((+pa[1] - +pb[1] + 12) % 12, (+pb[1] - +pa[1] + 12) % 12);
  return pa[2] === pb[2] ? d : d === 0 ? 1 : d + 1;
 }
 // cands: [{id, artist, e, v, camelot?}], points in [0,1]^2 (x = energy, y = valence)
 function plan(points, n, cands, opts = {}) {
  const pts = resample(points, Math.min(n, cands.length)), used = new Set(), out = [];
  let prev = opts.prev || null;
  for (const p of pts) {
   let best = null, bs = Infinity;
   for (const c of cands) {
    if (used.has(c.id)) continue;
    let s = Math.hypot(c.e - p.x, c.v - p.y);
    if (prev && c.artist && prev.artist === c.artist) s += .12;
    const st = prev ? camelotStep(prev.camelot, c.camelot) : null;
    if (st != null) s += st <= 1 ? -.03 : st >= 4 ? .03 : 0;
    if (c.estimated) s += .02;
    if (s < bs) { bs = s; best = c; }
   }
   if (!best) break;
   used.add(best.id);
   const st = prev ? camelotStep(prev.camelot, best.camelot) : null;
   out.push({ id: best.id, target: p, dist: Math.hypot(best.e - p.x, best.v - p.y), harmonic: st, sameArtist: !!(prev && prev.artist === best.artist) });
   prev = best;
  }
  return out;
 }
 if (typeof module !== 'undefined' && module.exports) module.exports = { plan, resample, camelotStep };
 if (typeof window === 'undefined') return;

 /* ---------- UI ---------- */
 const W = window, $ = id => document.getElementById(id);
 const S = () => W.AfterhoursSonic;
 const lib = () => { try { const l = W.AfterhoursTasteAdapter?.library?.(); if (l?.length) return l; } catch {} try { return (tracks || []).filter(t => playable(t)); } catch { return []; } };
 const cur = () => { try { return typeof current !== 'undefined' ? current : null; } catch { return null; } };
 const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
 const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
 let root, cv, ctx, raf = 0, cands = [], path = [], drawing = false, result = [], revealAt = 0, N = 15, undoQ = null, sparks = [], onKey, dpr = 1;

 const css = `
 .vpad{position:fixed;inset:0;z-index:80;background:radial-gradient(circle at 80% 0%,#1d2a1a,#0b0b0e 60%);color:#f3f1f4;display:grid;grid-template-columns:minmax(0,1fr) 340px;gap:16px;padding:calc(16px + env(safe-area-inset-top)) 16px calc(16px + env(safe-area-inset-bottom));overflow:auto}
 .vpad h2{margin:0;font:700 28px 'Space Grotesk',sans-serif;letter-spacing:-.03em}.vpad p{margin:4px 0 0;color:#9999a7;font-size:13px}
 .vpad-main{display:flex;flex-direction:column;gap:12px;min-width:0}
 .vpad-head{display:flex;gap:12px;align-items:flex-start}.vpad-close{margin-left:auto;width:44px;height:44px;border-radius:50%;background:#17171ccc;border:1px solid #ffffff1c;flex-shrink:0}
 .vpad-wrap{position:relative;width:100%;max-width:min(72vh,100%);aspect-ratio:1;border-radius:22px;overflow:hidden;border:1px solid #ffffff1c;background:#0e0e12;touch-action:none;align-self:center}
 .vpad-wrap canvas{width:100%;height:100%;display:block;cursor:crosshair}
 .vpad-ax{position:absolute;font:700 10px 'Space Grotesk',sans-serif;letter-spacing:1.6px;text-transform:uppercase;color:#ffffff66;pointer-events:none}
 .vpad-chips{display:flex;gap:6px;flex-wrap:wrap}.vpad-chips button,.vpad-act button{padding:8px 13px;border-radius:99px;background:#17171ccc;border:1px solid #ffffff1c;font:600 12px 'Space Grotesk',sans-serif}
 .vpad-chips button[aria-pressed=true]{background:var(--accent);color:#101013}
 .vpad-side{background:#17171ccc;backdrop-filter:blur(18px) saturate(1.6);border:1px solid #ffffff1c;border-radius:18px;padding:16px;display:flex;flex-direction:column;gap:10px;min-height:0;max-height:calc(100vh - 32px);position:sticky;top:0}
 .vpad-list{overflow:auto;display:flex;flex-direction:column;gap:6px;flex:1;min-height:80px}
 .vpad-row{display:grid;grid-template-columns:22px minmax(0,1fr);gap:8px;align-items:center;padding:7px 8px;border-radius:10px;background:#ffffff08;animation:vpadIn .4s both}
 .vpad-row b{font:700 12px 'Space Grotesk',sans-serif;color:var(--accent)}.vpad-row span{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:600;font-size:14px}.vpad-row small{color:#9999a7;font-size:11px}
 @keyframes vpadIn{from{opacity:0;transform:translateX(12px)}}
 .vpad-act{display:flex;gap:6px;flex-wrap:wrap}.vpad-act .go{background:var(--accent);color:#101013}
 .vpad-act button:disabled{opacity:.4;cursor:default}
 .vpad-cov{font-size:12px;color:#9999a7}
 @media (max-width:820px){.vpad{grid-template-columns:1fr}.vpad-side{position:static;max-height:none}.vpad-list{max-height:40vh}}`;

 function collect() {
  const s = S(); cands = [];
  for (const t of lib()) { let f = null; try { f = s?.features?.(t); } catch {} if (!f || !Number.isFinite(f.energy) || !Number.isFinite(f.valence)) continue;
   let real = false; try { real = !!s.isReal(t); } catch {} let h = 140; try { h = s.hue(t); } catch {}
   cands.push({ id: t.id, t, artist: t.artist, e: f.energy, v: f.valence, camelot: f.camelot, bpm: f.bpm, estimated: !real, h }); }
 }
 const toPx = (x, y) => [x * cv.width, (1 - y) * cv.height];
 const fromEv = e => { const r = cv.getBoundingClientRect(); return { x: Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)), y: Math.max(0, Math.min(1, 1 - (e.clientY - r.top) / r.height)) }; };
 function size() { if (!cv) return; dpr = Math.min(2, devicePixelRatio || 1); const r = cv.getBoundingClientRect(); cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr); }
 function draw(now) {
  raf = requestAnimationFrame(draw); if (document.hidden || !ctx) return;
  const w = cv.width, h = cv.height; ctx.clearRect(0, 0, w, h);
  let fr = {}; try { fr = S()?.frame?.() || {}; } catch {}
  // grid + quadrant glow
  const g = ctx.createRadialGradient(w * .85, h * .15, 0, w * .85, h * .15, w * .9); g.addColorStop(0, '#c3ef8718'); g.addColorStop(1, 'transparent'); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#ffffff0d'; ctx.lineWidth = 1; for (let i = 1; i < 10; i++) { ctx.beginPath(); ctx.moveTo(i * w / 10, 0); ctx.lineTo(i * w / 10, h); ctx.moveTo(0, i * h / 10); ctx.lineTo(w, i * h / 10); ctx.stroke(); }
  const chosen = new Map(); const vis = reduced() ? result.length : Math.min(result.length, Math.floor((now - revealAt) / 90));
  result.slice(0, vis).forEach((r, i) => chosen.set(r.id, i));
  for (const c of cands) {
   const [x, y] = toPx(c.e, c.v), on = chosen.has(c.id), rr = (on ? 7 : 3.2) * dpr * (on ? 1 + (fr.beatPulse || 0) * .4 : 1);
   ctx.beginPath(); ctx.arc(x, y, rr, 0, 7);
   if (c.estimated) { ctx.strokeStyle = `hsla(${c.h},80%,65%,${on ? 1 : .45})`; ctx.lineWidth = 1.4 * dpr; ctx.stroke(); }
   else { ctx.fillStyle = `hsla(${c.h},85%,62%,${on ? 1 : .6})`; ctx.shadowColor = `hsl(${c.h},90%,60%)`; ctx.shadowBlur = on ? 18 * dpr : 6 * dpr; ctx.fill(); ctx.shadowBlur = 0; }
  }
  if (vis > 1) { ctx.beginPath(); result.slice(0, vis).forEach((r, i) => { const c = cands.find(k => k.id === r.id); const [x, y] = toPx(c.e, c.v); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
   ctx.strokeStyle = '#ffffffaa'; ctx.lineWidth = 1.6 * dpr; ctx.setLineDash([4 * dpr, 5 * dpr]); ctx.stroke(); ctx.setLineDash([]); }
  result.slice(0, vis).forEach((r, i) => { const c = cands.find(k => k.id === r.id); const [x, y] = toPx(c.e, c.v); ctx.fillStyle = '#101013'; ctx.font = `700 ${9 * dpr}px Space Grotesk`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(String(i + 1), x, y + .5); });
  if (path.length > 1) {
   ctx.lineCap = ctx.lineJoin = 'round';
   for (const [lw, col] of [[14, '#c3ef8722'], [6, '#7af0ff66'], [2.4, '#ffffff']]) { ctx.beginPath(); path.forEach((p, i) => { const [x, y] = toPx(p.x, p.y); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); ctx.strokeStyle = col; ctx.lineWidth = lw * dpr; ctx.stroke(); }
  }
  sparks = sparks.filter(s => (s.l -= .025) > 0);
  for (const s of sparks) { s.x += s.vx; s.y += s.vy; s.vy += .00012; ctx.fillStyle = `hsla(${s.h},90%,70%,${s.l})`; ctx.fillRect(s.x * w, (1 - s.y) * h, 2 * dpr, 2 * dpr); }
 }
 function spark(p) { if (reduced()) return; for (let i = 0; i < 4; i++) sparks.push({ x: p.x, y: p.y, vx: (Math.random() - .5) * .006, vy: Math.random() * .006, l: 1, h: 80 + Math.random() * 200 }); }
 function compute() {
  if (path.length < 2) { result = []; paintList(); return; }
  const c = cur(), cf = c ? cands.find(k => k.id === c.id) : null;
  const pool = cands.filter(k => !c || k.id !== c.id);
  result = plan(path, N, pool, { prev: cf }); revealAt = performance.now(); paintList();
 }
 function paintList() {
  const list = root.querySelector('.vpad-list'), byId = new Map(cands.map(c => [c.id, c]));
  list.innerHTML = result.length ? result.map((r, i) => { const c = byId.get(r.id); const why = [`energy ${c.e.toFixed(2)} → ${r.target.x.toFixed(2)}`, `brightness ${c.v.toFixed(2)} → ${r.target.y.toFixed(2)}`];
   if (r.harmonic != null) why.push(r.harmonic <= 1 ? 'harmonic step' : 'key change'); if (c.estimated) why.push('estimated'); if (Number.isFinite(c.bpm)) why.push(c.bpm + ' BPM');
   return `<div class="vpad-row" style="animation-delay:${i * 40}ms"><b>${i + 1}</b><div><span>${esc(c.t.title)}</span><small>${esc(c.t.artist || '')} · ${esc(why.join(' · '))}</small></div></div>`; }).join('')
   : '<p>Draw a line on the pad — from calm to intense, dark to bright — or pick a shape above.</p>';
  root.querySelectorAll('.vpad-act [data-need]').forEach(b => b.disabled = !result.length);
  root.querySelector('[data-a=undo]').disabled = !undoQ;
 }
 function applyQueue(mode) {
  if (!result.length) return; try {
   undoQ = queue.slice(); const ids = result.map(r => r.id);
   W.AfterhoursInsight?.picked(ids, 'vibe'); if (mode === 'replace') AfterhoursQueue.set(ids); else AfterhoursQueue.add(ids.filter(id => !queue.includes(id)));
   renderQueue(); const a = $('audio');
   if (mode === 'replace' && (!cur() || a?.paused)) { const first = queue[0]; AfterhoursQueue.take(0); renderQueue(); playTrack(trackBy(first)); }
   toast(mode === 'replace' ? `Vibe journey loaded · ${ids.length} tracks` : `Added ${ids.length} tracks to Up Next`);
  } catch (e) { console.warn('vibepad', e); } paintList();
 }
 function undo() { if (!undoQ) return; try { AfterhoursQueue.set(undoQ); renderQueue(); toast('Up Next restored'); } catch {} undoQ = null; paintList(); }
 const PRESETS = {
  Sunrise: () => Array.from({ length: 30 }, (_, i) => ({ x: .1 + .8 * i / 29, y: .15 + .7 * Math.pow(i / 29, .8) })),
  'Peak & cool': () => Array.from({ length: 40 }, (_, i) => { const t = i / 39; return { x: .15 + .75 * Math.sin(Math.PI * t), y: .3 + .4 * t }; }),
  Rollercoaster: () => Array.from({ length: 60 }, (_, i) => { const t = i / 59; return { x: .5 + .38 * Math.sin(t * Math.PI * 4), y: .12 + .76 * t }; }),
  'Night drive': () => Array.from({ length: 30 }, (_, i) => { const t = i / 29; return { x: .45 + .2 * Math.sin(t * 6), y: .3 - .15 * t }; })
 };
 function open() {
  if (root) return;
  if (!$('vpad-css')) { const s = document.createElement('style'); s.id = 'vpad-css'; s.textContent = css; document.head.appendChild(s); }
  collect();
  root = document.createElement('div'); root.className = 'vpad'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-label', 'Vibe Pad');
  const total = lib().length, real = cands.filter(c => !c.estimated).length;
  root.innerHTML = `<div class="vpad-main"><div class="vpad-head"><div><h2>Vibe Pad</h2><p>Draw the shape of your next hour. The queue follows your line.</p></div><button class="vpad-close" type="button" aria-label="Close Vibe Pad">✕</button></div>
  <div class="vpad-chips" role="group" aria-label="Shapes">${Object.keys(PRESETS).map(k => `<button type="button" data-p="${esc(k)}">${esc(k)}</button>`).join('')}</div>
  <div class="vpad-wrap"><canvas aria-label="Energy versus brightness pad. Drag to draw a path."></canvas><span class="vpad-ax" style="left:12px;bottom:10px">calm</span><span class="vpad-ax" style="right:12px;bottom:10px">intense →</span><span class="vpad-ax" style="left:12px;top:10px">↑ bright</span><span class="vpad-ax" style="left:12px;bottom:28px">dark</span></div></div>
  <aside class="vpad-side"><div class="vpad-chips" role="group" aria-label="Length">${[8, 15, 25].map(n => `<button type="button" data-n="${n}" aria-pressed="${n === N}">${n} tracks</button>`).join('')}</div>
  <div class="vpad-list" aria-live="polite"></div>
  <div class="vpad-act"><button class="go" type="button" data-a="play" data-need>▶ Play this journey</button><button type="button" data-a="append" data-need>Append</button><button type="button" data-a="undo">Undo</button><button type="button" data-a="clear">Clear</button></div>
  <div class="vpad-cov">${cands.length ? `${real} of ${total} tracks measured · ${cands.length - real} estimated shown as rings` : 'No analysed tracks yet — enable library analysis in Your Sound to fill the pad.'} · y-axis uses measured brightness-weighted valence, not mood.</div></aside>`;
  document.body.appendChild(root);
  cv = root.querySelector('canvas'); ctx = cv.getContext('2d'); size();
  cv.addEventListener('pointerdown', e => { drawing = true; cv.setPointerCapture(e.pointerId); path = [fromEv(e)]; result = []; paintList(); });
  cv.addEventListener('pointermove', e => { if (!drawing) return; const p = fromEv(e), l = path[path.length - 1]; if (Math.hypot(p.x - l.x, p.y - l.y) > .006) { path.push(p); spark(p); } });
  const end = () => { if (!drawing) return; drawing = false; compute(); };
  cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
  root.querySelector('.vpad-close').onclick = close;
  root.querySelectorAll('[data-p]').forEach(b => b.onclick = () => { path = PRESETS[b.dataset.p](); compute(); });
  root.querySelectorAll('[data-n]').forEach(b => b.onclick = () => { N = +b.dataset.n; root.querySelectorAll('[data-n]').forEach(x => x.setAttribute('aria-pressed', String(x === b))); compute(); });
  root.querySelector('.vpad-act').onclick = e => { const a = e.target.closest('button')?.dataset.a; if (a === 'play') applyQueue('replace'); if (a === 'append') applyQueue('append'); if (a === 'undo') undo(); if (a === 'clear') { path = []; result = []; paintList(); } };
  onKey = e => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
  addEventListener('keydown', onKey, true); addEventListener('resize', size);
  W.AfterhoursHub?.pushOverlay(root, () => {});
  paintList(); raf = requestAnimationFrame(draw);
 }
 function close() { if (!root) return; cancelAnimationFrame(raf); removeEventListener('keydown', onKey, true); removeEventListener('resize', size); const n = root; root = null; ctx = null; n.remove(); W.AfterhoursHub?.popOverlay(n); }
 W.AfterhoursVibePad = { open, close, plan, resample };
 W.AfterhoursHub?.register({ id: 'vibepad', label: 'Vibe Pad', icon: '〰', hint: 'Draw your queue', order: 64, open });
})(typeof window === 'undefined' ? globalThis : window);
