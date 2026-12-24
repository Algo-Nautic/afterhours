'use strict';
// FX Rack: real-time effects on Sonic's Web Audio graph (slowed + reverb, nightcore, 8D, lo-fi…).
// Speed works without Web Audio; everything else needs the live tap (AfterhoursSonic.graph()).
(() => {
 if (typeof window === 'undefined') return;
 const W = window, $ = id => document.getElementById(id), KEY = 'afterhours:fx';
 const aud = () => $('audio'), S = () => W.AfterhoursSonic;
 const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
 const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
 const KNOBS = [
  { k: 'speed', label: 'Speed', min: .5, max: 1.5, step: .01, fmt: v => v.toFixed(2) + '×' },
  { k: 'reverb', label: 'Reverb', min: 0, max: 1, step: .01, fmt: v => Math.round(v * 100) + '%' },
  { k: 'room', label: 'Room', min: .3, max: 6, step: .1, fmt: v => v.toFixed(1) + 's' },
  { k: 'tone', label: 'Tone', min: 200, max: 20000, step: 10, log: true, fmt: v => v >= 1000 ? (v / 1000).toFixed(1) + 'k' : Math.round(v) + '' },
  { k: 'bass', label: 'Bass', min: -6, max: 15, step: .5, fmt: v => (v > 0 ? '+' : '') + v.toFixed(1) + 'dB' },
  { k: 'orbit', label: '8D orbit', min: 0, max: .5, step: .01, fmt: v => v ? v.toFixed(2) + 'Hz' : 'off' },
  { k: 'crush', label: 'Drive', min: 0, max: 1, step: .01, fmt: v => Math.round(v * 100) + '%' },
  { k: 'tape', label: 'Tape', min: 0, max: 1, step: .01, fmt: v => Math.round(v * 100) + '%' }
 ];
 const BASE = { speed: 1, reverb: 0, room: 2, tone: 20000, bass: 0, orbit: 0, crush: 0, tape: 0, keepPitch: false, hp: 20 };
 const PRESETS = {
  'Off': {},
  'Slowed + Reverb': { speed: .82, reverb: .45, room: 3.5, tone: 9000, bass: 3 },
  'Nightcore': { speed: 1.25, tone: 18000, bass: 1 },
  '8D Orbit': { orbit: .12, reverb: .18, room: 1.6 },
  'Lo-fi Tape': { speed: .97, tone: 3600, crush: .35, tape: .55, reverb: .12, room: 1.2, bass: 2 },
  'Bass Boost': { bass: 10, crush: .08 },
  'Underwater': { tone: 520, reverb: .3, room: 2.5, bass: 4, orbit: .05 },
  'Concert Hall': { reverb: .5, room: 4.8, tone: 14000 },
  'Radio': { tone: 3200, hp: 450, crush: .5, tape: .2 }
 };
 const speedPreset = p => p === 'Off' || Math.abs((PRESETS[p].speed || 1) - 1) >= .1; // the only presets that do anything on iPhone
 let st = { ...BASE }, preset = 'Off', chain = null, root = null, raf = 0, orbitPhase = 0, wowPhase = 0, tick = 0, saved = null, onKey;
 try { saved = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch {}
 const persist = () => { try { localStorage.setItem(KEY, JSON.stringify({ preset, st })); } catch {} };

 function impulse(ctx, secs) {
  const rate = ctx.sampleRate, len = Math.max(1, Math.floor(rate * secs)), buf = ctx.createBuffer(2, len, rate);
  for (let c = 0; c < 2; c++) { const d = buf.getChannelData(c); for (let i = 0; i < len; i++) { const t = i / len; d[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, 2.6) * (i < rate * .004 ? i / (rate * .004) : 1); } }
  return buf;
 }
 function driveCurve(amt) { const n = 1024, c = new Float32Array(n), k = amt * 60; for (let i = 0; i < n; i++) { const x = i / (n - 1) * 2 - 1; c[i] = k ? (1 + k) * x / (1 + k * Math.abs(x)) : x; } return c; }
 function noiseBuf(ctx) { const len = ctx.sampleRate * 2, b = ctx.createBuffer(1, len, ctx.sampleRate), d = b.getChannelData(0); let last = 0; for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + .02 * w) / 1.02; d[i] = last * 3.5 + (Math.random() < .0004 ? (Math.random() - .5) * .8 : 0); } return b; }
 function build() {
  if (chain) return chain; const g = S()?.graph?.(); if (!g) return null;
  const ctx = g.ctx, n = {};
  n.input = ctx.createGain(); n.hp = ctx.createBiquadFilter(); n.hp.type = 'highpass';
  n.bass = ctx.createBiquadFilter(); n.bass.type = 'lowshelf'; n.bass.frequency.value = 120;
  n.tone = ctx.createBiquadFilter(); n.tone.type = 'lowpass'; n.tone.Q.value = .7;
  n.drive = ctx.createWaveShaper(); n.drive.oversample = '2x';
  n.pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
  n.dry = ctx.createGain(); n.wet = ctx.createGain(); n.conv = ctx.createConvolver(); n.convSecs = 0;
  n.out = ctx.createGain(); n.limiter = ctx.createDynamicsCompressor(); n.limiter.threshold.value = -3; n.limiter.ratio.value = 12;
  n.noise = ctx.createBufferSource(); n.noise.buffer = noiseBuf(ctx); n.noise.loop = true; n.noiseLp = ctx.createBiquadFilter(); n.noiseLp.type = 'lowpass'; n.noiseLp.frequency.value = 5000; n.noiseG = ctx.createGain(); n.noiseG.gain.value = 0;
  n.input.connect(n.hp); n.hp.connect(n.bass); n.bass.connect(n.tone); n.tone.connect(n.drive);
  const pre = n.pan || n.drive; if (n.pan) n.drive.connect(n.pan);
  pre.connect(n.dry); pre.connect(n.conv); n.conv.connect(n.wet); n.dry.connect(n.out); n.wet.connect(n.out);
  n.noise.connect(n.noiseLp); n.noiseLp.connect(n.noiseG); n.noiseG.connect(n.out); n.noise.start();
  n.out.connect(n.limiter); n.ctx = ctx; n.output = n.limiter;
  chain = n; return n;
 }
 const ramp = (p, v, ctx) => { try { p.setTargetAtTime(v, ctx.currentTime, .05); } catch { p.value = v; } };
 const needsGraph = s => s.reverb > 0 || s.tone < 19999 || s.bass || s.orbit || s.crush || s.tape || s.hp > 20;
 function applyState() {
  if (isIOS) st = { ...BASE, speed: st.speed, keepPitch: st.keepPitch }; // no Web Audio routing on iPhone
  const a = aud();
  if (a) { a.playbackRate = st.speed; a.preservesPitch = a.mozPreservesPitch = a.webkitPreservesPitch = !!st.keepPitch; }
  if (!needsGraph(st)) { if (chain) S()?.setInsert?.(null, null); paint(); return true; }
  const n = build(); if (!n) { paint(); return false; }
  const c = n.ctx; S().setInsert(n.input, n.output);
  ramp(n.hp.frequency, st.hp || 20, c); ramp(n.bass.gain, st.bass, c); ramp(n.tone.frequency, st.tone, c);
  n.drive.curve = driveCurve(st.crush);
  if (Math.abs(n.convSecs - st.room) > .05) { n.conv.buffer = impulse(c, st.room); n.convSecs = st.room; }
  ramp(n.wet.gain, st.reverb * 1.1, c); ramp(n.dry.gain, 1 - st.reverb * .45, c);
  ramp(n.noiseG.gain, st.tape * .035, c); ramp(n.out.gain, st.crush ? 1 - st.crush * .35 : 1, c);
  if (!st.orbit && n.pan) ramp(n.pan.pan, 0, c);
  paint(); return true;
 }
 function apply(name) {
  if (!PRESETS[name]) return false; preset = name; st = { ...BASE, ...PRESETS[name], keepPitch: st.keepPitch && !PRESETS[name].speed };
  const ok = applyState(); persist(); if (!ok && needsGraph(st)) explainGraph(); return ok;
 }
 function off() { apply('Off'); }
 function loop(now) {
  raf = requestAnimationFrame(loop);
  const dt = Math.min(.05, (now - (tick || now)) / 1000); tick = now;
  if (chain?.pan && st.orbit) { orbitPhase += dt * st.orbit * Math.PI * 2; chain.pan.pan.value = Math.sin(orbitPhase) * .95; }
  const a = aud(); if (a && st.tape) { wowPhase += dt * 2 * Math.PI * .55; a.playbackRate = st.speed * (1 + Math.sin(wowPhase) * .003 * st.tape); }
  if (root && !document.hidden) spectrum();
 }
 function spectrum() {
  const cv = root.querySelector('canvas'), c = cv.getContext('2d'), w = cv.width, h = cv.height; let f = null; try { f = S()?.frame?.(); } catch {}
  c.clearRect(0, 0, w, h); if (!f?.spectrum) return; const bars = 64;
  for (let i = 0; i < bars; i++) { const idx = Math.floor(Math.pow(i / bars, 2) * 400) + 1, v = f.spectrum[idx] / 255; const x = i * w / bars, bh = Math.max(1, v * h);
   c.fillStyle = `hsl(${90 + i * 3},85%,${50 + v * 25}%)`; c.fillRect(x + 1, h - bh, w / bars - 2, bh); }
 }
 const toNorm = (K, v) => K.log ? Math.log(v / K.min) / Math.log(K.max / K.min) : (v - K.min) / (K.max - K.min);
 const fromNorm = (K, n) => { n = clamp(n, 0, 1); let v = K.log ? K.min * Math.pow(K.max / K.min, n) : K.min + n * (K.max - K.min); return Math.round(v / K.step) * K.step; };
 function paint() {
  if (!root) return;
  root.querySelectorAll('.fx-pad').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.p === preset)));
  for (const K of KNOBS) { const el = root.querySelector(`[data-k="${K.k}"]`); if (!el) continue; const n = toNorm(K, st[K.k]);
   el.style.setProperty('--a', (-135 + n * 270) + 'deg'); el.style.setProperty('--n', n); el.setAttribute('aria-valuenow', st[K.k]); el.setAttribute('aria-valuetext', K.fmt(st[K.k])); el.querySelector('output').textContent = K.fmt(st[K.k]); }
  const kp = root.querySelector('#fxKeep'); if (kp) kp.checked = !!st.keepPitch;
  const live = !!S()?.graph && !!chain; root.querySelector('.fx-status').textContent = live ? 'Web Audio chain active · nothing leaves this device' : (isIOS ? 'Speed only on iPhone' : S()?.live?.() ? 'Ready' : 'Speed only until live audio is enabled');
 }
 function explainGraph() {
  const m = root?.querySelector('.fx-warn'); if (m) m.hidden = false;
 }
 function knob(K) { return `<div class="fx-knob" role="slider" tabindex="0" data-k="${K.k}" aria-label="${K.label}" aria-valuemin="${K.min}" aria-valuemax="${K.max}"><div class="fx-dial"><i></i></div><span>${K.label}</span><output></output></div>`; }
 function bindKnob(el) {
  const K = KNOBS.find(k => k.k === el.dataset.k); let start = null;
  const set = v => { st[K.k] = v; preset = 'Custom'; if (!applyState() && needsGraph(st)) explainGraph(); persist(); };
  el.addEventListener('pointerdown', e => { el.setPointerCapture(e.pointerId); start = { y: e.clientY, n: toNorm(K, st[K.k]) }; });
  el.addEventListener('pointermove', e => { if (!start) return; set(fromNorm(K, start.n + (start.y - e.clientY) / 160)); });
  el.addEventListener('pointerup', () => start = null);
  el.addEventListener('dblclick', () => set(BASE[K.k]));
  el.addEventListener('keydown', e => { const d = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[e.key]; if (!d) return; e.preventDefault(); e.stopPropagation(); set(fromNorm(K, toNorm(K, st[K.k]) + d * .04)); });
  el.addEventListener('wheel', e => { e.preventDefault(); set(fromNorm(K, toNorm(K, st[K.k]) - Math.sign(e.deltaY) * .03)); }, { passive: false });
 }
 const css = `
 .fx{position:fixed;left:50%;bottom:calc(110px + env(safe-area-inset-bottom));transform:translateX(-50%);z-index:80;width:min(760px,calc(100vw - 32px));max-height:calc(100vh - 140px);overflow:auto;padding:16px;border-radius:22px;color:#f3f1f4;
  background:linear-gradient(180deg,#1f1f26ee,#121216ee);backdrop-filter:blur(22px) saturate(1.6);-webkit-backdrop-filter:blur(22px) saturate(1.6);border:1px solid #ffffff22;box-shadow:0 30px 80px -20px #000,inset 0 1px #ffffff14;animation:fxUp .35s cubic-bezier(.2,1.2,.4,1)}
 @keyframes fxUp{from{opacity:0;transform:translate(-50%,40px)}}
 .fx-head{display:flex;align-items:center;gap:10px;margin-bottom:10px}.fx-head h2{margin:0;font:700 22px 'Space Grotesk',sans-serif;letter-spacing:-.02em}
 .fx-head .fx-led{width:9px;height:9px;border-radius:50%;background:#555}.fx.on .fx-led{background:var(--accent);box-shadow:0 0 10px var(--accent)}
 .fx-status{color:#9999a7;font-size:12px}.fx-close{margin-left:auto;width:40px;height:40px;border-radius:50%;background:#ffffff10;border:1px solid #ffffff1c}
 .fx canvas{width:100%;height:46px;display:block;border-radius:10px;background:#0a0a0d;margin-bottom:12px}
 .fx-pads{display:grid;grid-template-columns:repeat(auto-fill,minmax(110px,1fr));gap:8px;margin-bottom:14px}
 .fx-pad{padding:12px 8px;border-radius:12px;background:#ffffff0a;border:1px solid #ffffff14;font:600 12px 'Space Grotesk',sans-serif;transition:transform .15s,box-shadow .2s}
 .fx-pad:active{transform:scale(.95)}.fx-pad:disabled,.fx-knob[aria-disabled=true]{opacity:.35;cursor:default;pointer-events:none}.fx-pad[aria-pressed=true]{background:linear-gradient(135deg,var(--accent),#7af0ff);color:#101013;box-shadow:0 0 24px -4px var(--accent)}
 .fx-knobs{display:grid;grid-template-columns:repeat(auto-fill,minmax(78px,1fr));gap:10px}
 .fx-knob{display:grid;justify-items:center;gap:4px;touch-action:none;cursor:ns-resize;user-select:none}
 .fx-dial{width:56px;height:56px;border-radius:50%;position:relative;background:conic-gradient(from -135deg,var(--accent) calc(var(--n,0)*270deg),#ffffff14 0 270deg,transparent 0);padding:4px}
 .fx-dial:before{content:'';position:absolute;inset:5px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#3a3a44,#151519);box-shadow:inset 0 -2px 4px #0008}
 .fx-dial i{position:absolute;left:50%;top:9px;width:3px;height:14px;margin-left:-1.5px;border-radius:2px;background:#fff;transform-origin:50% 19px;transform:rotate(var(--a,-135deg))}
 .fx-knob span{font-size:11px;font-weight:700;color:#c9c9d3}.fx-knob output{font:600 11px 'Space Grotesk',sans-serif;color:var(--accent)}
 .fx-knob:focus-visible{outline:2px solid var(--accent);outline-offset:4px;border-radius:12px}
 .fx-row{display:flex;gap:12px;align-items:center;flex-wrap:wrap;margin-top:12px;font-size:13px}.fx-row button{padding:8px 12px;border-radius:99px;background:#ffffff10;border:1px solid #ffffff1c;font-weight:600}
 .fx-warn{margin-top:12px;padding:12px;border-radius:12px;background:#ffb36b1a;border:1px solid #ffb36b55;font-size:13px}.fx-warn button{margin-top:8px;padding:8px 12px;border-radius:99px;background:#ffb36b;color:#101013;font-weight:700}`;
 function open() {
  if (root) return close();
  if (!$('fx-css')) { const s = document.createElement('style'); s.id = 'fx-css'; s.textContent = css; document.head.appendChild(s); }
  root = document.createElement('div'); root.className = 'fx'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-label', 'FX Rack');
  root.innerHTML = `<div class="fx-head"><span class="fx-led"></span><h2>FX Rack</h2><span class="fx-status"></span><button class="fx-close" type="button" aria-label="Close FX Rack">✕</button></div>
  <canvas width="720" height="92"></canvas><div class="fx-pads" role="group" aria-label="Presets">${Object.keys(PRESETS).map(p => `<button type="button" class="fx-pad" data-p="${p}">${p}</button>`).join('')}</div>
  <div class="fx-knobs">${KNOBS.map(knob).join('')}</div>
  <div class="fx-row"><label><input type="checkbox" id="fxKeep"> Keep pitch when changing speed</label>${saved && saved.preset && saved.preset !== 'Off' && preset === 'Off' ? `<button type="button" data-resume>Resume ${saved.preset}</button>` : ''}<span style="color:#9999a7">Drag knobs up/down · double-click resets</span></div>
  ${isIOS ? '<div class="fx-status" style="margin-top:12px">Speed only on iPhone</div>' : '<div class="fx-warn" hidden>Effects other than speed need live audio routing through Web Audio.<br><button type="button" data-live>Enable live audio</button></div>'}`;
  document.body.appendChild(root);
  root.querySelector('.fx-close').onclick = close;
  root.querySelectorAll('.fx-pad').forEach(b => b.onclick = () => apply(b.dataset.p));
  root.querySelectorAll('.fx-knob').forEach(el => {
   if (isIOS && el.dataset.k !== 'speed') { el.setAttribute('aria-disabled', 'true'); el.tabIndex = -1; } else bindKnob(el);
  });
  if (isIOS) root.querySelectorAll('.fx-pad').forEach(b => b.disabled = !speedPreset(b.dataset.p));
  root.querySelector('#fxKeep').onchange = e => { st.keepPitch = e.target.checked; applyState(); persist(); };
  root.querySelector('[data-resume]')?.addEventListener('click', e => { st = { ...BASE, ...saved.st }; preset = saved.preset; applyState(); persist(); e.target.remove(); });
  root.querySelector('[data-live]')?.addEventListener('click', () => { try { S()?.setLive?.(true); } catch {} root.querySelector('.fx-warn').hidden = !!S()?.graph?.(); applyState(); });
  onKey = e => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
  addEventListener('keydown', onKey, true);
  W.AfterhoursHub?.pushOverlay(root, () => {});
  paint(); root.classList.toggle('on', preset !== 'Off'); if (!raf) raf = requestAnimationFrame(loop);
 }
 function close() { if (!root) return; removeEventListener('keydown', onKey, true); const n = root; root = null; n.remove(); W.AfterhoursHub?.popOverlay(n); if (!st.orbit && !st.tape) { cancelAnimationFrame(raf); raf = 0; } }
 const _paint = paint; paint = function () { _paint(); root?.classList.toggle('on', preset !== 'Off'); if ((st.orbit || st.tape) && !raf) raf = requestAnimationFrame(loop); };
 // Keep speed across track changes (the app may reset playbackRate on new sources).
 document.addEventListener('DOMContentLoaded', () => aud()?.addEventListener('loadedmetadata', () => { if (preset !== 'Off') { const a = aud(); a.playbackRate = st.speed; a.preservesPitch = !!st.keepPitch; } }));
 if (document.readyState !== 'loading') aud()?.addEventListener('loadedmetadata', () => { if (preset !== 'Off') { const a = aud(); a.playbackRate = st.speed; a.preservesPitch = !!st.keepPitch; } });
 W.AfterhoursFX = { open, close, apply, off, presets: Object.keys(PRESETS), state: () => ({ preset, ...st }) };
 W.AfterhoursHub?.register({ id: 'fx', label: 'FX Rack', icon: '◍', hint: 'Slowed, 8D, lo-fi…', order: 68, open });
})();
