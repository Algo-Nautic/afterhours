'use strict';
// Lyric Lens: kinetic, beat-pulsed synced lyrics (Fly / Typewriter / Gravity) from the app's LRC lines.
(() => {
 if (typeof window === 'undefined') return;
 const W = window, $ = id => document.getElementById(id);
 const cur = () => { try { return typeof current !== 'undefined' ? current : null; } catch { return null; } };
 const lines = () => { try { return Array.isArray(lyricLines) ? lyricLines.filter(l => l && Number.isFinite(l.time)) : []; } catch { return []; } };
 const aud = () => $('audio');
 const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
 const STYLES = ['Fly', 'Typewriter', 'Gravity'];
 const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
 let root, raf = 0, style = 0, shownIdx = -2, shownTrack = null, shownSig = '', shownDur = 0, onKey;
 try { style = +localStorage.getItem('afterhours:lens-style') || 0; } catch {}

 const css = `
 .lens{position:fixed;inset:0;z-index:80;color:#fff;overflow:hidden;background:#08080b;--h:140;display:flex;flex-direction:column}
 .lens-bg{position:absolute;inset:-20%;background:radial-gradient(circle at 30% 30%,hsl(var(--h) 80% 45%/.55),transparent 55%),radial-gradient(circle at 75% 70%,hsl(calc(var(--h) + 60) 80% 50%/.45),transparent 55%),radial-gradient(circle at 60% 20%,hsl(calc(var(--h) - 50) 80% 50%/.35),transparent 50%);filter:blur(60px) saturate(1.3);animation:lensDrift 18s ease-in-out infinite alternate}
 @keyframes lensDrift{to{transform:rotate(12deg) scale(1.15)}}
 .lens-top{position:relative;display:flex;align-items:center;gap:8px;padding:calc(16px + env(safe-area-inset-top)) 16px 0;flex-wrap:wrap}
 .lens-top button{padding:8px 13px;border-radius:99px;background:#17171ccc;border:1px solid #ffffff1c;backdrop-filter:blur(18px);font:600 12px 'Space Grotesk',sans-serif}
 .lens-top button[aria-pressed=true]{background:var(--accent);color:#101013}
 .lens-top .lens-close{margin-left:auto;width:44px;height:44px;padding:0;font-size:18px;border-radius:50%}
 .lens-stage{position:relative;flex:1;display:grid;place-items:center;padding:16px;perspective:900px;text-align:center;min-height:0}
 .lens-line{font:700 clamp(30px,7.2vw,92px)/1.02 'Space Grotesk',sans-serif;letter-spacing:-.035em;max-width:1100px;transform-style:preserve-3d;text-shadow:0 4px 40px #0008;transition:transform .12s}
 .lens-line .w{display:inline-block;margin:0 .14em;will-change:transform,opacity}
 .lens-next{position:absolute;bottom:12%;left:16px;right:16px;font:600 clamp(15px,2.6vw,26px) 'DM Sans',sans-serif;opacity:.38;text-align:center}
 .lens-tw .w{font-family:ui-monospace,Menlo,monospace;letter-spacing:-.02em}.lens-tw .c{opacity:0}.lens-tw .c.on{opacity:1}
 .lens-caret{display:inline-block;width:.06em;height:.9em;background:var(--accent);vertical-align:-.1em;animation:lensBlink 1s steps(1) infinite}@keyframes lensBlink{50%{opacity:0}}
 @keyframes lensFly{from{opacity:0;transform:translateZ(-700px) rotateX(55deg) translateY(40px);filter:blur(12px)}to{opacity:1;transform:none;filter:none}}
 @keyframes lensDrop{0%{opacity:0;transform:translateY(-60vh) rotate(-8deg)}60%{opacity:1;transform:translateY(6%) rotate(2deg)}80%{transform:translateY(-3%)}100%{transform:none}}
 @keyframes lensFall{to{opacity:0;transform:translateY(70vh) rotate(25deg)}}
 .lens-fall{position:absolute;inset:0;display:grid;place-items:center;pointer-events:none}.lens-fall .w{animation:lensFall 1.1s cubic-bezier(.5,0,.9,.6) forwards}
 .lens-empty{display:grid;gap:14px;justify-items:center}.lens-empty b{font:700 clamp(36px,8vw,90px)/.95 'Space Grotesk',sans-serif;letter-spacing:-.04em;animation:lensBreath 4s ease-in-out infinite}
 .lens-empty span{opacity:.7}.lens-empty small{opacity:.55;max-width:420px}@keyframes lensBreath{50%{transform:scale(1.04);letter-spacing:-.02em}}
 .lens-bar{position:relative;margin:0 16px calc(20px + env(safe-area-inset-bottom));height:34px;border-radius:99px;background:#17171ccc;border:1px solid #ffffff1c;backdrop-filter:blur(18px);overflow:hidden;cursor:pointer;touch-action:none}
 .lens-bar i{position:absolute;top:8px;bottom:8px;width:2px;border-radius:2px;background:#ffffff55}.lens-bar i.on{background:var(--accent);box-shadow:0 0 8px var(--accent)}
 .lens-bar em{position:absolute;left:0;top:0;bottom:0;background:linear-gradient(90deg,transparent,color-mix(in srgb,var(--accent) 35%,transparent));pointer-events:none}
 @media (prefers-reduced-motion:reduce){.lens-bg{animation:none}.lens-line .w,.lens-fall .w{animation:none!important}}`;

 function words(text) { return String(text || '').split(/\s+/).filter(Boolean); }
 function renderLine(L, i) {
  const st = root.querySelector('.lens-stage'), line = st.querySelector('.lens-line'), ls = lines();
  if (STYLES[style] === 'Gravity' && line && line.textContent.trim() && !reduced()) {
   const f = document.createElement('div'); f.className = 'lens-fall'; f.innerHTML = line.outerHTML; st.appendChild(f); setTimeout(() => f.remove(), 1200);
  }
  const w = words(L?.text);
  line.className = 'lens-line' + (STYLES[style] === 'Typewriter' ? ' lens-tw' : '');
  if (!w.length) line.innerHTML = '<span class="w" style="opacity:.4">♪</span>';
  else if (STYLES[style] === 'Typewriter') line.innerHTML = w.map(x => `<span class="w">${[...x].map(c => `<span class="c">${esc(c)}</span>`).join('')}</span>`).join(' ') + '<span class="lens-caret"></span>';
  else line.innerHTML = w.map((x, k) => `<span class="w" style="animation:${STYLES[style] === 'Fly' ? 'lensFly .7s' : 'lensDrop .9s'} cubic-bezier(.2,1,.3,1) ${k * (STYLES[style] === 'Fly' ? 70 : 55)}ms both">${esc(x)}</span>`).join('');
  root.querySelector('.lens-next').textContent = ls[i + 1]?.text || '';
  root.querySelectorAll('.lens-bar i').forEach((m, k) => m.classList.toggle('on', k === i));
 }
 function renderEmpty() {
  const t = cur(), st = root.querySelector('.lens-stage');
  st.querySelector('.lens-line').innerHTML = `<div class="lens-empty"><b>${esc(t?.title || 'Nothing playing')}</b><span>${esc(t?.artist || '')}</span><small>${t ? 'No synced lyrics for this track — add a matching .lrc file when importing.' : 'Play a track to see its lyrics move.'}</small></div>`;
  root.querySelector('.lens-next').textContent = '';
 }
 function paintBar() {
  const bar = root.querySelector('.lens-bar'), ls = lines(), d = aud()?.duration || (ls.length ? ls[ls.length - 1].time + 5 : 0);
  bar.querySelectorAll('i').forEach(n => n.remove());
  if (!d || !ls.length) return;
  ls.forEach((l, k) => { const m = document.createElement('i'); m.style.left = (l.time / d * 100) + '%'; m.classList.toggle('on', k === shownIdx); bar.appendChild(m); });
 }
 function frame() {
  raf = requestAnimationFrame(frame);
  if (!root || document.hidden) return;
  const t = cur(), ls = lines(), a = aud(), time = a?.currentTime || 0;
  let h = 140; try { if (t) h = W.AfterhoursSonic?.hue?.(t) ?? 140; } catch {}
  root.style.setProperty('--h', Math.round(h));
  const sig = (t?.id || '') + ':' + ls.length;
  const dur = Math.round(a?.duration || 0);
  if (sig !== shownSig) { shownSig = sig; shownIdx = -2; shownDur = dur; paintBar(); }
  else if (dur !== shownDur) { shownDur = dur; paintBar(); } // duration arrived: move the ticks without replaying the line
  let i = -1; for (let k = 0; k < ls.length; k++) { if (ls[k].time <= time + .05) i = k; else break; }
  if (!ls.length) { if (shownIdx !== -3 || shownTrack !== t) { shownIdx = -3; shownTrack = t; renderEmpty(); } }
  else if (i !== shownIdx) { shownIdx = i; shownTrack = t; renderLine(i >= 0 ? ls[i] : { text: '' }, i); }
  if (STYLES[style] === 'Typewriter' && ls.length && i >= 0) {
   const start = ls[i].time, end = ls[i + 1]?.time ?? start + 4, p = Math.min(1, (time - start) / Math.max(.4, (end - start) * .75));
   const cs = root.querySelectorAll('.lens-line .c'), n = Math.ceil(p * cs.length); cs.forEach((c, k) => c.classList.toggle('on', k < n));
  }
  let fr = {}; try { fr = W.AfterhoursSonic?.frame?.() || {}; } catch {}
  const line = root.querySelector('.lens-line');
  if (line && !reduced()) line.style.transform = `scale(${1 + (fr.beatPulse || 0) * .035}) translateZ(0)`;
  const em = root.querySelector('.lens-bar em'), d = a?.duration; if (em && d) em.style.width = (time / d * 100) + '%';
 }
 function seekFrom(e) {
  const bar = root.querySelector('.lens-bar'), r = bar.getBoundingClientRect(), a = aud(), ls = lines(), d = a?.duration; if (!a || !d) return;
  let t = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * d;
  const near = ls.reduce((b, l) => Math.abs(l.time - t) < Math.abs(b - t) ? l.time : b, Infinity);
  if (Math.abs(near - t) < d * .02) t = near;
  AfterhoursPlayer.seek(t); shownIdx = -2;
 }
 function setStyle(i) { style = i; try { localStorage.setItem('afterhours:lens-style', i); } catch {} root.querySelectorAll('[data-st]').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.st === i))); shownIdx = -2; }
 function open() {
  if (root) return;
  if (!$('lens-css')) { const s = document.createElement('style'); s.id = 'lens-css'; s.textContent = css; document.head.appendChild(s); }
  root = document.createElement('div'); root.className = 'lens'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-label', 'Lyric Lens');
  root.innerHTML = `<div class="lens-bg"></div><div class="lens-top" role="group" aria-label="Lyric style">${STYLES.map((s, i) => `<button type="button" data-st="${i}" aria-pressed="${i === style}">${s}</button>`).join('')}<button type="button" class="lens-close" aria-label="Close Lyric Lens">✕</button></div>
  <div class="lens-stage" aria-live="polite"><div class="lens-line"></div><div class="lens-next"></div></div><div class="lens-bar" role="slider" aria-label="Seek by lyric line" tabindex="0"><em></em></div>`;
  document.body.appendChild(root);
  root.querySelectorAll('[data-st]').forEach(b => b.onclick = () => setStyle(+b.dataset.st));
  root.querySelector('.lens-close').onclick = close;
  const bar = root.querySelector('.lens-bar'); let drag = false;
  bar.addEventListener('pointerdown', e => { drag = true; bar.setPointerCapture(e.pointerId); seekFrom(e); });
  bar.addEventListener('pointermove', e => drag && seekFrom(e)); bar.addEventListener('pointerup', () => drag = false);
  bar.addEventListener('keydown', e => { const a = aud(); if (!a) return; const ls = lines(), t = a.currentTime;
   if (e.key === 'ArrowRight') { const n = ls.find(l => l.time > t + .2); if (n) AfterhoursPlayer.seek(n.time); e.preventDefault(); e.stopPropagation(); }
   if (e.key === 'ArrowLeft') { const p = ls.filter(l => l.time < t - 1).pop(); AfterhoursPlayer.seek(p ? p.time : 0); e.preventDefault(); e.stopPropagation(); } });
  onKey = e => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
  addEventListener('keydown', onKey, true);
  W.AfterhoursHub?.pushOverlay(root, () => {});
  shownIdx = -2; shownSig = ''; raf = requestAnimationFrame(frame);
 }
 function close() { if (!root) return; cancelAnimationFrame(raf); removeEventListener('keydown', onKey, true); const n = root; root = null; n.remove(); W.AfterhoursHub?.popOverlay(n); }
 W.AfterhoursLens = { open, close, styles: STYLES };
 W.AfterhoursHub?.register({ id: 'lens', label: 'Lyric Lens', icon: '❝', hint: 'Kinetic lyrics', order: 62, open });
})();
