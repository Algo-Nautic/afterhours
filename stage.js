'use strict';
// Stage: the Now Playing panel as a living stage. Audio-reactive "ink in water" backdrop,
// kinetic lyric line, sleeve-drop transitions and a Vivid / Calm setting.
(() => {
 const KEY = 'afterhours:stage-mode';
 const $id = id => document.getElementById(id);
 const right = $id('right');
 if (!right) return;
 const small = matchMedia('(max-width:720px)');
 const rmQ = matchMedia('(prefers-reduced-motion:reduce)');
 const A = () => window.AfterhoursSonic;

 // ---------- mode ----------
 let stored = 'vivid';
 try { const v = localStorage.getItem(KEY); if (v === 'calm' || v === 'vivid') stored = v; } catch {}
 let lowBattery = false;
 const saveData = () => { try { return !!navigator.connection?.saveData; } catch { return false; } };
 const autoCalm = () => rmQ.matches || saveData() || lowBattery;
 const mode = () => (autoCalm() ? 'calm' : stored);
 const vivid = () => mode() === 'vivid';
 try {
  navigator.getBattery?.().then(b => {
   const upd = () => { lowBattery = !b.charging && b.level <= 0.2; applyMode(); };
   b.addEventListener('levelchange', upd); b.addEventListener('chargingchange', upd); upd();
  }).catch(() => {});
 } catch {}

 // ---------- styles ----------
 const style = document.createElement('style');
 style.textContent = `
.stage-bg{position:sticky;top:0;left:0;z-index:0;pointer-events:none;overflow:hidden;opacity:0;transition:opacity 1.2s ease}
.stage-on .stage-bg{opacity:1}
.stage-bg canvas{position:absolute;inset:0;width:100%;height:100%;display:block;pointer-events:none}
.stage-bg:after{content:"";position:absolute;inset:0;pointer-events:none;background:linear-gradient(180deg,rgba(14,18,15,.18) 0,rgba(14,18,15,0) 24%,rgba(14,18,15,.46) 52%,rgba(14,18,15,.82) 100%)}
#right>*:not(.stage-bg){position:relative;z-index:1}
.stage-ly{height:0;overflow:visible;margin:0 auto;pointer-events:none;z-index:2!important}
.stage-ly .stage-line{position:absolute;left:0;right:0;bottom:0;padding:34px 14px 12px;text-align:center;font:700 15px/1.22 'Space Grotesk',sans-serif;letter-spacing:-.2px;color:#f6f8ec;pointer-events:none;border-radius:0 0 inherit inherit;background:linear-gradient(0deg,rgba(10,13,10,.72),rgba(10,13,10,0));text-shadow:0 1px 10px rgba(0,0,0,.55)}
.stage-ly .stage-line{pointer-events:auto;cursor:pointer}
.stage-w{display:inline-block;white-space:pre;opacity:0;transform:translateY(.55em) scale(.92);filter:blur(4px);animation:stageWord .62s cubic-bezier(.34,1.56,.64,1) forwards;animation-delay:var(--d,0s)}
.stage-line.out{opacity:0;transition:opacity .5s ease,transform .5s ease;transform:translateY(-6px)}
@keyframes stageWord{to{opacity:1;transform:none;filter:none}}
.stage-drop{animation:stageDrop .6s cubic-bezier(.2,.85,.25,1.08) both}
@keyframes stageDrop{0%{opacity:.0;transform:translateY(16px) scale(.93);filter:drop-shadow(0 0 0 rgba(195,239,135,0))}55%{opacity:1;filter:drop-shadow(0 14px 22px rgba(195,239,135,.22))}100%{opacity:1;transform:none;filter:drop-shadow(0 0 0 rgba(195,239,135,0))}}
#stageModeRow{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:12px 0 4px}
#stageModeRow b{font-weight:600}#stageModeRow small{display:block;color:var(--muted,#9da9a0);font-size:11px;margin-top:2px;font-weight:400}
.stage-seg{display:inline-flex;border:1px solid #3b4a3b;border-radius:999px;padding:3px;background:#1d2a20;flex-shrink:0}
.stage-seg button{min-height:32px;min-width:64px;padding:0 13px;border:0;border-radius:999px;background:transparent;color:#c6d9bc;font:600 12px 'DM Sans',sans-serif;cursor:pointer}
.stage-seg button[aria-pressed=true]{background:#c3ef87;color:#192719}
@media(prefers-reduced-motion:reduce){.stage-w,.stage-drop{animation:none!important;opacity:1;transform:none;filter:none}.stage-bg{transition:none}}
`;
 document.head.appendChild(style);

 // ---------- DOM ----------
 const bg = document.createElement('div');
 bg.className = 'stage-bg'; bg.setAttribute('aria-hidden', 'true');
 const cv = document.createElement('canvas'); bg.appendChild(cv);
 const lyBox = document.createElement('div'); lyBox.className = 'stage-ly'; lyBox.setAttribute('aria-hidden', 'true');
 function mount() {
  if (right.firstChild !== bg) right.insertBefore(bg, right.firstChild);
  const art = $id('nowArt');
  if (art && art.nextSibling !== lyBox) art.after(lyBox);
  layout();
 }
 let lastBox = '';
 function layout() {
  const cs = getComputedStyle(right), H = right.clientHeight, W = right.clientWidth;
  const pt = parseFloat(cs.paddingTop) || 0, pl = parseFloat(cs.paddingLeft) || 0, pr = parseFloat(cs.paddingRight) || 0;
  const k = [H, W, pt, pl, pr].join();
  if (k !== lastBox) {
   lastBox = k;
   bg.style.cssText = `height:${H}px;margin:${-pt}px ${-pr}px ${pt - H}px ${-pl}px`;
   resize();
  }
  const art = $id('nowArt');
  if (art) {
   const ac = getComputedStyle(art), mb = parseFloat(ac.marginBottom) || 0;
   lyBox.style.width = art.offsetWidth + 'px';
   lyBox.style.setProperty('--mb', mb + 'px');
   lyBox.style.marginTop = (-mb) + 'px'; lyBox.style.marginBottom = mb + 'px';
   lyBox.style.top = '0px';
  }
 }

 // ---------- WebGL ----------
 const VS = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
 const FS = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec2 R;uniform float T,bass,pulse,en,vig;uniform vec3 c1,c2,c3;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*n(p);p=p*2.03+vec2(1.7,9.2);a*=.5;}return s;}
void main(){
 vec2 uv=gl_FragCoord.xy/R;
 vec2 p=(uv-.5)*vec2(R.x/R.y,1.)*1.9;
 float t=T;
 float amp=1.5+bass*1.1;
 vec2 q=vec2(fbm(p*1.1+vec2(0.,t*.06)),fbm(p*1.1+vec2(5.2,1.3)-t*.05));
 vec2 r=vec2(fbm(p*1.3+amp*q+vec2(1.7,9.2)+t*.04),fbm(p*1.3+amp*q+vec2(8.3,2.8)-t*.035));
 float f=fbm(p*1.05+amp*r);
 vec3 ink=vec3(.055,.07,.06);
 vec3 col=ink;
 col=mix(col,c1*.62,smoothstep(.28,.78,f)*(.78+bass*.4));
 col=mix(col,c2*.7,smoothstep(.35,.95,length(q))*.5);
 float edge=exp(-pow((f-.56)*8.5,2.));
 col+=c3*edge*(.20+bass*.22+en*.08);
 vec2 d=uv-vec2(.5,.62);
 col+=c3*exp(-dot(d,d)*7.)*pulse*.38;
 col*=mix(1.,smoothstep(1.15,.2,length((uv-.5)*vec2(1.,1.3))),vig);
 col+=(h(gl_FragCoord.xy+T)-.5)/200.;
 gl_FragColor=vec4(col*.94,.94);
}`;
 let gl = null, prog = null, U = {}, buf = null, ctxLost = false;
 function sh(type, src) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; }
 function initGL() {
  try {
   gl = cv.getContext('webgl', { antialias: false, alpha: true, depth: false, stencil: false, powerPreference: 'low-power', premultipliedAlpha: true }) || null;
   if (!gl) return false;
   prog = gl.createProgram();
   gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
   gl.linkProgram(prog);
   if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error('link');
   gl.useProgram(prog);
   buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
   gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
   const loc = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
   U = {}; for (const k of ['R', 'T', 'bass', 'pulse', 'en', 'vig', 'c1', 'c2', 'c3']) U[k] = gl.getUniformLocation(prog, k);
   resize();
   return true;
  } catch (e) { gl = null; return false; }
 }
 cv.addEventListener('webglcontextlost', e => { e.preventDefault(); ctxLost = true; stop(); });
 cv.addEventListener('webglcontextrestored', () => { ctxLost = false; initGL(); kick(); });

 function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 1.25) * 0.5;
  const w = Math.max(2, Math.round(bg.clientWidth * dpr)), h = Math.max(2, Math.round(bg.clientHeight * dpr));
  if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
  if (gl) gl.viewport(0, 0, w, h);
 }

 function hsl(h, s, l) {
  h = ((h % 360) + 360) % 360 / 360;
  const f = n => { const k = (n + h * 12) % 12, a = s * Math.min(l, 1 - l); return l - a * Math.max(-1, Math.min(k - 3, Math.min(9 - k, 1))); };
  return [f(0), f(8), f(4)];
 }

 // ---------- state / loop ----------
 let hueCur = 200, hueTarget = 200, T = 0, speed = 0, last = 0, raf = 0, pausedAt = 0, bassS = 0, pulseS = 0, enS = 0.3;
 let frames = 0, cpuMs = 0;
 const audio = () => { try { return window.audio || (typeof audio !== 'undefined' ? audio : null); } catch { return null; } };
 function aud() { try { return document.querySelector('audio') || null; } catch { return null; } }
 function isPlaying() { const a = aud(); return !!a && !a.paused && !a.ended; }

 const covered = () => !!document.querySelector('.vd,.lucid,.lens,.warp,.vpad,.gx-root.on'); // a fullscreen visual hides the stage
 function shouldRun() {
  if (!vivid() || ctxLost || !gl || document.hidden || covered()) return false;
  if (!right.offsetWidth || !right.offsetHeight) return false;
  if (small.matches && !right.classList.contains('mobile-open')) return false;
  if (!isPlaying() && pausedAt && performance.now() - pausedAt > 8000) return false;
  return true;
 }
 function draw(dt, measure) {
  const playing = isPlaying();
  let fr = null;
  if (playing) { try { fr = A()?.frame?.(); } catch {} }
  const tb = fr ? fr.bass || 0 : 0, tp = fr ? fr.beatPulse || 0 : 0, te = fr ? fr.energy ?? .3 : .15;
  const k = Math.min(1, dt * 6);
  bassS += (tb - bassS) * Math.min(1, dt * 3.2); pulseS += (tp - pulseS) * k; enS += (te - enS) * Math.min(1, dt * 1.5);
  const targetSpeed = playing ? 0.45 + enS * 1.1 : 0;
  speed += (targetSpeed - speed) * Math.min(1, dt * (playing ? 1.5 : 0.9));
  T += dt * speed;
  const dh = ((hueTarget - hueCur + 540) % 360) - 180;
  hueCur = (hueCur + dh * Math.min(1, dt * 1.6) + 360) % 360;   // ~2 s crossfade
  const c1 = hsl(hueCur, .5, .52), c2 = hsl(hueCur + 38, .42, .5), c3 = hsl(hueCur - 24, .55, .74);
  const t0 = measure ? performance.now() : 0;
  gl.uniform2f(U.R, cv.width, cv.height);
  gl.uniform1f(U.T, T + hueCur * .01);
  gl.uniform1f(U.bass, Math.min(1, bassS));
  gl.uniform1f(U.pulse, Math.min(1, pulseS));
  gl.uniform1f(U.en, Math.min(1, enS));
  gl.uniform1f(U.vig, 0.85);
  gl.uniform3fv(U.c1, c1); gl.uniform3fv(U.c2, c2); gl.uniform3fv(U.c3, c3);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  if (measure) { gl.finish(); return performance.now() - t0; }
  return 0;
 }
 function tick(now) {
  raf = 0;
  if (!shouldRun()) return;
  const dt = Math.min(.1, (now - last) / 1000 || .016); last = now;
  if (!isPlaying()) { if (!pausedAt) pausedAt = performance.now(); } else pausedAt = 0;
  draw(dt, false);
  raf = requestAnimationFrame(tick);
 }
 function start() { if (!raf && shouldRun()) { last = performance.now(); raf = requestAnimationFrame(tick); } }
 function stop() { if (raf) cancelAnimationFrame(raf); raf = 0; }
 function kick() {
  if (!isPlaying()) { if (!pausedAt) pausedAt = performance.now(); } else pausedAt = 0;
  if (shouldRun()) start();
  else if (gl && vivid() && !ctxLost && !covered() && right.offsetWidth && (!small.matches || right.classList.contains('mobile-open'))) {
   // draw one still frame so a paused / freshly opened panel is never blank
   if (!document.hidden) { stop(); updateTarget(); resize(); draw(.016, false); }
  }
 }
 function updateTarget() { try { const t = typeof current !== 'undefined' ? current : null; const own = small.matches && parseFloat(document.documentElement.style.getPropertyValue('--tint-h')), h = Number.isFinite(own) && own !== false ? ((own % 360) + 360) % 360 : A()?.hue?.(t); if (typeof h === 'number') hueTarget = h; } catch {} }

 // ---------- lyrics ----------
 const PLACEHOLDER = /^(no sung lyrics|import an lrc|sample synchronized|original instrumental)/i;
 let lyKey = '', curLine = null;
 function lines() { try { return typeof lyricLines !== 'undefined' ? lyricLines : null; } catch { return null; } }
 function clearLy() { lyBox.replaceChildren(); curLine = null; }
 function updateLyrics(force) {
  if (!vivid()) { if (curLine) clearLy(); lyKey = ''; return; }
  const L = lines(), a = aud();
  let idx = -1;
  if (L?.length && a) { const t = a.currentTime; for (let i = 0; i < L.length; i++) { if (L[i].time <= t + .05) idx = i; else break; } }
  const key = (L?.length || 0) + ':' + idx + ':' + (L?.[0]?.text || '').length;
  if (!force && key === lyKey) return; lyKey = key;
  const txt = idx >= 0 ? (L[idx]?.text || '').trim() : '';
  if (curLine) { const o = curLine; o.classList.add('out'); setTimeout(() => o.remove(), 520); curLine = null; }
  if (!txt || PLACEHOLDER.test(txt)) return;
  if (L.length < 2 && PLACEHOLDER.test((L[0]?.text || '').trim())) return;
  const d = document.createElement('div'); d.className = 'stage-line';
  const words = txt.split(/\s+/), rm = rmQ.matches;
  words.forEach((w, i) => { const s = document.createElement('span'); s.className = 'stage-w'; s.textContent = w + (i < words.length - 1 ? ' ' : ''); s.style.setProperty('--d', rm ? '0s' : Math.min(i * 70, 1000) + 'ms'); d.appendChild(s); });
  const art = $id('nowArt'); if (art) d.style.borderRadius = '0 0 ' + (getComputedStyle(art.querySelector('.art') || art).borderRadius || '8px').split(' ')[0] + ' ' + (getComputedStyle(art.querySelector('.art') || art).borderRadius || '8px').split(' ')[0];
  lyBox.replaceChildren(d); curLine = d;
 }

 // ---------- track change ----------
 let lastId;
 function dropArt() {
  if (window.AfterhoursSleeve?.song()) return; // sleeve.js shows the change
  if (!vivid() || rmQ.matches) return;
  for (const id of ['nowArt', 'miniArt']) {
   const el = $id(id); if (!el) continue;
   el.classList.remove('stage-drop'); void el.offsetWidth; el.classList.add('stage-drop');
   setTimeout(() => el.classList.remove('stage-drop'), 700);
  }
 }
 function trackCheck() {
  let id = null; try { id = typeof current !== 'undefined' && current ? current.id : null; } catch {}
  if (id === lastId) return; const first = lastId === undefined; lastId = id;
  updateTarget(); lyKey = ''; clearLy();
  if (id && !first) dropArt();
  setTimeout(() => updateLyrics(true), 120);
  kick();
 }

 // ---------- settings row ----------
 const row = document.createElement('div'); row.id = 'stageModeRow';
 row.innerHTML = '<div><b>Living player</b><small id="stageModeNote">Animated backdrop and kinetic lyrics</small></div><div class="stage-seg" role="group" aria-label="Living player mode"><button type="button" data-m="vivid">Vivid</button><button type="button" data-m="calm">Calm</button></div>';
 function mountRow() {
  const lab = $id('autoNext')?.closest('label');
  if (lab && !row.isConnected) lab.after(row);
 }
 row.addEventListener('click', e => { const b = e.target.closest('button[data-m]'); if (b) setMode(b.dataset.m); });

 function applyMode() {
  const on = vivid();
  right.classList.toggle('stage-on', on);
  document.documentElement.classList.toggle('stage-vivid', on);
  row.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.m === stored)));
  const note = row.querySelector('#stageModeNote');
  if (note) note.textContent = autoCalm() ? 'Calm is on automatically (reduced motion, data saver or low battery)' : 'Animated backdrop and kinetic lyrics';
  if (!on) { stop(); clearLy(); }
  else { if (!gl && !ctxLost) initGL(); mount(); updateTarget(); updateLyrics(true); kick(); }
 }
 function setMode(m) {
  if (m !== 'vivid' && m !== 'calm') return;
  stored = m; try { localStorage.setItem(KEY, m); } catch {}
  applyMode();
 }

 // ---------- wiring ----------
 function init() {
  initGL(); mount(); mountRow();
  applyMode(); trackCheck();
  const a = aud();
  if (a) for (const ev of ['play', 'playing', 'pause', 'ended', 'seeked', 'loadeddata', 'emptied']) a.addEventListener(ev, () => { if (ev === 'seeked' || ev === 'loadeddata') updateLyrics(true); kick(); });
  if (a) a.addEventListener('timeupdate', () => updateLyrics(false));
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); else kick(); });
  small.addEventListener?.('change', () => { lastBox = ''; layout(); kick(); });
  rmQ.addEventListener?.('change', applyMode);
  try { navigator.connection?.addEventListener?.('change', applyMode); } catch {}
  let wasCovered = covered();
  const coverCheck = () => { const c = covered(); if (c === wasCovered) return; wasCovered = c; if (c) stop(); else kick(); };
  const coverObs = new MutationObserver(coverCheck);
  coverObs.observe(document.body, { childList: true });
  coverObs.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  new MutationObserver(() => { kick(); layout(); }).observe(right, { attributes: true, attributeFilter: ['class'] });
  new MutationObserver(() => { if (right.firstChild !== bg || (!lyBox.isConnected)) mount(); }).observe(right, { childList: true });
  const title = $id('nowTitle'); if (title) new MutationObserver(trackCheck).observe(title, { childList: true, characterData: true, subtree: true });
  if (window.ResizeObserver) new ResizeObserver(() => { layout(); kick(); }).observe(right);
  addEventListener('resize', () => { layout(); kick(); });
  const dlg = $id('settings'); if (dlg) new MutationObserver(mountRow).observe(dlg, { childList: true, subtree: true });
  setInterval(() => { if (vivid() && !document.hidden) { trackCheck(); updateLyrics(false); mount(); coverCheck(); start(); } }, 700);
  window.AfterhoursSonic?.on?.('features', () => { updateTarget(); });
 }

 window.AfterhoursStage = {
  mode, setMode, stored: () => stored,
  // average GPU-synchronised ms per frame over n draws (blocks with gl.finish; for diagnostics only)
  bench(n = 60) {
   if (!gl) return null; mount(); resize(); let s = 0;
   for (let i = 0; i < n; i++) s += draw(.016, true);
   return { avgMs: +(s / n).toFixed(3), canvas: [cv.width, cv.height], running: !!raf };
  },
  running: () => !!raf
 };
 if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
