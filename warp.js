'use strict';
// Time Warp: fly through a tunnel of every recorded play. z = time (newer nearer), angle = hour of day.
(() => {
 if (typeof window === 'undefined') return;
 const W = window, $ = id => document.getElementById(id);
 const DAY = 864e5, reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
 const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
 const fmtDay = ms => new Date(ms).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
 const fmtTime = ms => new Date(ms).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
 let dust = [], newest = 0, root, cv, ctx, raf = 0, stars = [], preview = false, cam = 0, vel = 0, maxZ = 1, dpr = 1, pick = null, onKey, perDay = new Map(), drag = null, pinch = null;

 const css = `
 .warp{position:fixed;inset:0;z-index:80;background:#030306;color:#fff;overflow:hidden;touch-action:none}
 .warp canvas{position:absolute;inset:0;width:100%;height:100%}
 .warp-hud{position:absolute;left:16px;top:calc(16px + env(safe-area-inset-top));right:76px;pointer-events:none}
 .warp-hud b{display:block;font:700 clamp(24px,5vw,46px)/1 'Space Grotesk',sans-serif;letter-spacing:-.03em}
 .warp-hud span{color:#ffffffaa;font-size:14px}.warp-hud em{display:inline-block;margin-top:8px;padding:3px 9px;border-radius:99px;background:#ffb36b;color:#101013;font:700 10px 'Space Grotesk',sans-serif;letter-spacing:1px;font-style:normal}
 .warp-close{position:absolute;top:calc(16px + env(safe-area-inset-top));right:16px;width:44px;height:44px;border-radius:50%;background:#17171ccc;border:1px solid #ffffff1c;backdrop-filter:blur(18px)}
 .warp-help{position:absolute;bottom:calc(18px + env(safe-area-inset-bottom));left:16px;right:16px;text-align:center;color:#ffffff77;font-size:12px;pointer-events:none}
 .warp-jump{position:absolute;right:16px;bottom:calc(46px + env(safe-area-inset-bottom));display:flex;flex-direction:column;gap:6px}
 .warp-jump button{padding:8px 12px;border-radius:99px;background:#17171ccc;border:1px solid #ffffff1c;backdrop-filter:blur(18px);font:600 12px 'Space Grotesk',sans-serif}
 .warp-card{position:absolute;min-width:200px;max-width:min(280px,calc(100vw - 32px));padding:14px;border-radius:16px;background:#17171ce6;border:1px solid #ffffff22;backdrop-filter:blur(18px);transform:translate(-50%,calc(-100% - 14px));animation:warpPop .25s cubic-bezier(.2,1.4,.4,1)}
 .warp-card b{display:block;font:700 16px 'Space Grotesk',sans-serif}.warp-card small{display:block;color:#9999a7;margin:3px 0 10px}
 .warp-card button{padding:8px 14px;border-radius:99px;background:var(--accent);color:#101013;font-weight:700}.warp-card button:disabled{opacity:.4}
 @keyframes warpPop{from{opacity:0;transform:translate(-50%,-80%) scale(.9)}}`;

 function load() {
  let evs = []; try { evs = (W.AfterhoursTasteAdapter?.journal?.()?.events || []).filter(e => e && Number.isFinite(e.startedAt)); } catch {}
  preview = evs.length < 3; perDay = new Map();
  if (preview) { const now = Date.now(); evs = Array.from({ length: 160 }, (_, i) => ({ title: 'Preview', artist: 'not your data', startedAt: now - i * 3.1e6 - Math.random() * 2e6, localHour: (21 + i * 0.37) % 24, listenedSeconds: 60 + Math.random() * 240, earlySkip: Math.random() < .15, fake: true })); }
  newest = evs.reduce((m, e) => Math.max(m, e.startedAt), 0);
  stars = evs.map(e => { const hr = Number.isFinite(e.localHour) ? e.localHour + new Date(e.startedAt).getMinutes() / 60 : new Date(e.startedAt).getHours();
   const z = (newest - e.startedAt) / DAY * 40; const dk = new Date(e.startedAt).toDateString(); perDay.set(dk, (perDay.get(dk) || 0) + 1);
   return { e, z, a: hr / 24 * Math.PI * 2 - Math.PI / 2, r: .9 + ((e.startedAt / 1e3) % 97) / 97 * .5, s: Math.min(1, (e.listenedSeconds || 30) / 240), tw: Math.random() * 6 }; });
  maxZ = stars.reduce((m, s) => Math.max(m, s.z), 40); cam = -6; vel = 0; pick = null;
 }
 function size() { if (!cv) return; dpr = Math.min(2, devicePixelRatio || 1); cv.width = innerWidth * dpr; cv.height = innerHeight * dpr; }
 function proj(r, a, z) { const dz = z - cam; if (dz < .3) return null; const f = Math.min(cv.width, cv.height) * .55 / dz; return { x: cv.width / 2 + Math.cos(a) * r * f * 4, y: cv.height / 2 + Math.sin(a) * r * f * 4, f, dz }; }
 function hud() {
  const zAt = Math.max(0, cam + 6), stamp = newest - zAt / 40 * DAY;
  const n = perDay.get(new Date(stamp).toDateString()) || 0;
  root.querySelector('.warp-hud b').textContent = fmtDay(stamp);
  root.querySelector('.warp-hud span').textContent = preview ? 'Animated preview' : `${n} play${n === 1 ? '' : 's'} that day · ${stars.length} recorded in all`;
 }
 function draw(now) {
  raf = requestAnimationFrame(draw); if (document.hidden || !ctx) return;
  let fr = {}; try { fr = W.AfterhoursSonic?.frame?.() || {}; } catch {}
  cam += vel; vel *= .9; cam = Math.max(-6, Math.min(maxZ, cam));
  const w = cv.width, h = cv.height; ctx.fillStyle = '#030306'; ctx.fillRect(0, 0, w, h);
  // hour spokes + day rings
  ctx.strokeStyle = '#ffffff08'; ctx.lineWidth = dpr;
  for (let k = 0; k < 24; k++) { const a = k / 24 * Math.PI * 2 - Math.PI / 2; ctx.beginPath(); ctx.moveTo(w / 2, h / 2); ctx.lineTo(w / 2 + Math.cos(a) * w, h / 2 + Math.sin(a) * w); ctx.stroke(); }
  const d0 = Math.ceil(cam / 40);
  for (let d = Math.max(0, d0); d < d0 + 12; d++) { const p = proj(1.5, 0, d * 40); if (!p) continue; const R = 1.5 * p.f * 4; ctx.strokeStyle = `rgba(195,239,135,${Math.min(.35, .9 / p.dz)})`; ctx.beginPath(); ctx.arc(w / 2, h / 2, R, 0, 7); ctx.stroke();
   if (R < w) { ctx.fillStyle = `rgba(195,239,135,${Math.min(.6, 2 / p.dz)})`; ctx.font = `600 ${11 * dpr}px Space Grotesk`; ctx.textAlign = 'center'; const ts = newest - d * DAY; ctx.fillText(new Date(ts).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }), w / 2, h / 2 - R - 6 * dpr); } }
  const labels = [['00', 0], ['06', 6], ['12', 12], ['18', 18]]; ctx.fillStyle = '#ffffff44'; ctx.font = `700 ${10 * dpr}px Space Grotesk`;
  for (const [t, hr] of labels) { const a = hr / 24 * Math.PI * 2 - Math.PI / 2; ctx.fillText(t, w / 2 + Math.cos(a) * Math.min(w, h) * .46, h / 2 + Math.sin(a) * Math.min(w, h) * .46); }
  const pulse = reduced() ? 0 : (fr.beatPulse || 0);
  // decorative dust (carries no data) streams past to show motion
  if (!dust.length) dust = Array.from({ length: 220 }, () => ({ a: Math.random() * 7, r: .3 + Math.random() * 2.2, z: Math.random() * 30 }));
  for (const d of dust) { d.z -= reduced() ? 0 : .04 + Math.abs(vel) * .6 + (fr.energy || 0) * .08; if (d.z < .4) d.z += 30;
   const f = Math.min(cv.width, cv.height) * .55 / d.z, x = w / 2 + Math.cos(d.a) * d.r * f * 4, y = h / 2 + Math.sin(d.a) * d.r * f * 4;
   ctx.fillStyle = `rgba(160,200,255,${Math.min(.5, 1.5 / d.z)})`; ctx.fillRect(x, y, 1.2 * dpr, 1.2 * dpr); }
  for (const s of stars) {
   const p = proj(s.r, s.a, s.z); if (!p || p.x < -20 || p.x > w + 20 || p.y < -20 || p.y > h + 20) continue;
   const al = Math.min(1, 7 / p.dz) * (s.e.earlySkip ? .35 : 1) * (reduced() ? 1 : .75 + .25 * Math.sin(now / 400 + s.tw));
   const rad = Math.min(14 * dpr, Math.max(.8, (1.5 + s.s * 3.5) * p.f * .08)) * dpr * (1 + pulse * .5);
   const hue = (s.a + Math.PI / 2) / (Math.PI * 2) * 360;
   ctx.fillStyle = `hsla(${(hue + 200) % 360},85%,${s.e.earlySkip ? 50 : 72}%,${al})`; ctx.beginPath(); ctx.arc(p.x, p.y, rad, 0, 7); ctx.fill();
   if (rad > 3 * dpr) { ctx.fillStyle = `hsla(${(hue + 200) % 360},90%,70%,${al * .18})`; ctx.beginPath(); ctx.arc(p.x, p.y, rad * 3, 0, 7); ctx.fill(); }
   s.px = p.x; s.py = p.y; s.pr = rad; s.vis = true;
  }
  if (pick?.vis) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5 * dpr; ctx.beginPath(); ctx.arc(pick.px, pick.py, pick.pr + 6 * dpr, 0, 7); ctx.stroke(); }
  hud();
 }
 function findTrack(e) { try { return (tracks || []).find(t => t.title === e.title && (t.artist || '') === (e.artist || '') && playable(t)) || null; } catch { return null; } }
 function showCard(s) {
  root.querySelector('.warp-card')?.remove(); pick = s; if (!s) return;
  const c = document.createElement('div'); c.className = 'warp-card'; const t = s.e.fake ? null : findTrack(s.e);
  c.style.left = Math.max(150, Math.min(innerWidth - 150, s.px / dpr)) + 'px'; c.style.top = Math.max(150, s.py / dpr) + 'px';
  c.innerHTML = `<b>${esc(s.e.title)}</b><small>${esc(s.e.artist || '')} · ${fmtDay(s.e.startedAt)} ${fmtTime(s.e.startedAt)}${s.e.listenedSeconds ? ` · ${Math.round(s.e.listenedSeconds / 60 * 10) / 10} min heard` : ''}${s.e.earlySkip ? ' · skipped early' : ''}</small><button type="button" ${t ? '' : 'disabled'}>${t ? '▶ Play again' : s.e.fake ? 'Preview star' : 'Not in library'}</button>`;
  c.querySelector('button').onclick = () => { try { playTrack(t); } catch {} };
  root.appendChild(c);
 }
 function hit(x, y) { let best = null, bd = 28 * dpr; for (const s of stars) { if (!s.vis) continue; const d = Math.hypot(s.px - x * dpr, s.py - y * dpr); if (d < bd) { bd = d; best = s; } } return best; }
 function open() {
  if (root) return;
  if (!$('warp-css')) { const s = document.createElement('style'); s.id = 'warp-css'; s.textContent = css; document.head.appendChild(s); }
  root = document.createElement('div'); root.className = 'warp'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-label', 'Time Warp');
  load();
  root.innerHTML = `<canvas></canvas><div class="warp-hud" aria-live="polite"><b></b><span></span>${preview ? `<br><em>PREVIEW · NOT YOUR DATA</em><br><span>Time Warp fills in as you listen — ${(W.AfterhoursTasteAdapter?.journal?.()?.events || []).length} plays recorded so far.</span>` : ''}</div>
  <button class="warp-close" type="button" aria-label="Close Time Warp">✕</button>
  <div class="warp-jump"><button type="button" data-j="now">Now</button><button type="button" data-j="week">−1 week</button><button type="button" data-j="month">−1 month</button></div>
  <div class="warp-help">Scroll, drag or pinch to travel through time · angle = hour of day · tap a star</div>`;
  document.body.appendChild(root); cv = root.querySelector('canvas'); ctx = cv.getContext('2d'); size();
  root.addEventListener('wheel', e => { e.preventDefault(); vel += e.deltaY * .004; }, { passive: false });
  cv.addEventListener('pointerdown', e => { drag = { y: e.clientY, x: e.clientX, moved: false }; cv.setPointerCapture(e.pointerId); });
  cv.addEventListener('pointermove', e => { if (!drag) return; const dy = e.clientY - drag.y; if (Math.abs(dy) > 3) drag.moved = true; vel -= dy * .01; drag.y = e.clientY; });
  cv.addEventListener('pointerup', e => { if (drag && !drag.moved) showCard(hit(e.clientX, e.clientY)); drag = null; });
  root.addEventListener('touchmove', e => { if (e.touches.length === 2) { const d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY); if (pinch) vel += (d - pinch) * .02; pinch = d; } }, { passive: true });
  root.addEventListener('touchend', () => pinch = null);
  root.querySelector('.warp-close').onclick = close;
  root.querySelector('.warp-jump').onclick = e => { const j = e.target.closest('button')?.dataset.j; if (j === 'now') cam = -6; if (j === 'week') cam = Math.min(maxZ, cam + 7 * 40); if (j === 'month') cam = Math.min(maxZ, cam + 30 * 40); vel = 0; showCard(null); };
  onKey = e => { if (e.key === 'Escape') { e.stopPropagation(); close(); } else if (e.key === 'ArrowUp') { vel += 1.5; e.stopPropagation(); e.preventDefault(); } else if (e.key === 'ArrowDown') { vel -= 1.5; e.stopPropagation(); e.preventDefault(); } };
  addEventListener('keydown', onKey, true); addEventListener('resize', size);
  W.AfterhoursHub?.pushOverlay(root, () => {});
  raf = requestAnimationFrame(draw);
 }
 function close() { if (!root) return; cancelAnimationFrame(raf); removeEventListener('keydown', onKey, true); removeEventListener('resize', size); const n = root; root = null; ctx = null; n.remove(); W.AfterhoursHub?.popOverlay(n); }
 W.AfterhoursWarp = { open, close };
 W.AfterhoursHub?.register({ id: 'warp', label: 'Time Warp', icon: '⟲', hint: 'Fly through your history', order: 66, open });
})();
