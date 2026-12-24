'use strict';
// Lucid: fullscreen shader dreamscapes driven by Sonic's live (or feature-synthesised) frame.
(() => {
 if (typeof window === 'undefined') return;
 const W = window, $ = id => document.getElementById(id);
 const cur = () => { try { return typeof current !== 'undefined' ? current : null; } catch { return null; } };
 const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
 const SCENES = ['Aurora', 'Synth grid', 'Crystal', 'Ink'];
 let root, cv, gl, prog, uni = {}, raf = 0, scene = 0, hideT = 0, t0 = 0, sm = { b: 0, m: 0, tr: 0, e: 0, p: 0 }, onKey, onVis;
 try { scene = +localStorage.getItem('afterhours:lucid-scene') || 0; } catch {}

 const css = `
 .lucid{position:fixed;inset:0;z-index:80;background:#050507;color:#fff;overflow:hidden;cursor:none}
 .lucid.ui{cursor:default}.lucid canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
 .lucid-ui{position:absolute;inset:0;pointer-events:none;opacity:0;transition:opacity .5s}
 .lucid.ui .lucid-ui{opacity:1}.lucid.ui .lucid-ui>*{pointer-events:auto}
 .lucid-close{position:absolute;top:calc(16px + env(safe-area-inset-top));right:16px;width:44px;height:44px;border-radius:50%;background:#17171ccc;border:1px solid #ffffff1c;backdrop-filter:blur(18px);font-size:18px}
 .lucid-scenes{position:absolute;top:calc(16px + env(safe-area-inset-top));left:16px;display:flex;gap:6px;flex-wrap:wrap;max-width:calc(100% - 90px)}
 .lucid-scenes button{padding:8px 13px;border-radius:99px;background:#17171ccc;border:1px solid #ffffff1c;backdrop-filter:blur(18px);font:600 12px 'Space Grotesk',sans-serif;letter-spacing:.5px}
 .lucid-scenes button[aria-pressed=true]{background:var(--accent);color:#101013}
 .lucid-meta{position:absolute;left:16px;right:16px;bottom:calc(24px + env(safe-area-inset-bottom));display:flex;align-items:flex-end;gap:16px;flex-wrap:wrap}
 .lucid-title{flex:1;min-width:0;mix-blend-mode:difference}
 .lucid-title b{display:block;font:700 clamp(34px,8vw,96px)/.92 'Space Grotesk',sans-serif;letter-spacing:-.04em;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
 .lucid-title span{font:500 clamp(14px,2.4vw,22px) 'DM Sans',sans-serif;opacity:.85}
 .lucid-tx{display:flex;gap:8px}.lucid-tx button{width:52px;height:52px;border-radius:50%;background:#17171ccc;border:1px solid #ffffff1c;backdrop-filter:blur(18px);font-size:18px}
 .lucid-tx button.pp{background:var(--accent);color:#101013}
 .lucid-msg{position:absolute;inset:0;display:grid;place-items:center;text-align:center;padding:24px;color:#bbb}`;

 const VS = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
 const FS = `precision mediump float;
 uniform vec2 R;uniform float T,B,M,TR,E,P,H;uniform int S;
 vec3 hsv(float h,float s,float v){vec3 k=clamp(abs(mod(h*6.+vec3(0,4,2),6.)-3.)-1.,0.,1.);return v*mix(vec3(1),k,s);}
 float h21(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
 float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
 float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<5;i++){v+=a*n2(p);p=p*2.03+vec2(1.7,9.2);a*=.5;}return v;}
 vec3 aurora(vec2 uv){vec3 c=mix(vec3(.01,.01,.04),hsv(H+.55,.6,.08),uv.y+.5);
  for(int i=0;i<4;i++){float fi=float(i);float x=uv.x*(1.2+fi*.3)+T*(.05+fi*.02);
   float y=uv.y-.05-fi*.08-.18*fbm(vec2(x*1.5,fi+T*.1))-B*.08;float band=exp(-pow(y*(9.-fi),2.))*smoothstep(-.6,.2,uv.y);
   float rays=.6+.4*n2(vec2(x*30.,T*.6+fi));c+=hsv(H+fi*.08,.75,1.)*band*rays*(.35+M*.6+P*.3);}
  float st=step(.996,h21(floor(gl_FragCoord.xy*.5)))*smoothstep(0.,.4,uv.y);c+=st*(.4+TR);return c;}
 vec3 grid(vec2 uv){vec3 c=mix(hsv(H+.8,.7,.05),hsv(H+.9,.8,.35),smoothstep(-.1,.45,uv.y));
  float sr=length(uv-vec2(0.,.2));c+=hsv(H+.05,.8,1.)*smoothstep(.26,.24,sr)*step(.0,sin((uv.y-.2)*60.+T*2.)+.6-(.2-uv.y)*4.);
  c+=hsv(H+.05,.8,1.)*.25*exp(-sr*4.)*(1.+P);
  if(uv.y<.02){float z=.35/(.02-uv.y+.001);vec2 g=vec2(uv.x*z,z+T*(1.5+E*4.));
   float m=n2(vec2(floor(g.x*.25),floor(g.y*.25)))*(B*3.+.3);vec2 f=abs(fract(g)-.5);float l=smoothstep(.06+m*.02,0.,min(f.x,f.y));
   vec3 gc=hsv(H+.5+m*.2,.8,1.)*l*(1.2+P*1.5)/(1.+z*.05);c=mix(hsv(H+.75,.6,.03),gc,1.)+hsv(H+.8,.7,.25)*exp(-z*.08);}
  return c;}
 vec3 crystal(vec2 uv){vec2 p=uv*(3.+M*2.);vec2 i=floor(p),f=fract(p);float d1=8.,d2=8.;vec2 id;
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 o=vec2(float(x),float(y));vec2 r=o+.5+.4*sin(T*.4+6.2831*vec2(h21(i+o),h21(i+o+7.)))-f;float d=dot(r,r);
   if(d<d1){d2=d1;d1=d;id=i+o;}else if(d<d2)d2=d;}
  float edge=smoothstep(.0,.06,sqrt(d2)-sqrt(d1));float hv=h21(id);vec3 c=hsv(H+hv*.25,.7,.25+.6*hv*(.5+B))*edge;
  c+=hsv(H+.5,.4,1.)*(1.-edge)*(.6+TR*2.+P);c+=pow(max(0.,1.-sqrt(d1)*2.),6.)*hsv(H+hv*.3,.5,1.)*(.3+P*.7);return c;}
 vec3 ink(vec2 uv){vec2 q=uv*1.3;float t=T*.05;vec2 w=vec2(fbm(q*2.+t),fbm(q*2.-t+4.));float f=fbm(q*3.+w*(2.+B*2.));
  float ridge=1.-abs(f*2.-1.);vec3 paper=vec3(.93,.9,.84)*(.92+.08*n2(gl_FragCoord.xy*.7));
  vec3 inkc=mix(hsv(H,.8,.25),hsv(H+.6,.7,.5),w.x);float a=smoothstep(.45,.55,f+M*.1+P*.05);vec3 c=mix(paper,inkc,a);
  c=mix(c,hsv(H+.1,.9,.9),pow(ridge,12.)*.6*(.4+TR*2.));return c*.92;}
 void main(){vec2 uv=(gl_FragCoord.xy-.5*R)/min(R.x,R.y);vec3 c;
  if(S==0)c=aurora(uv);else if(S==1)c=grid(uv);else if(S==2)c=crystal(uv);else c=ink(uv);
  c*=1.-.25*dot(uv,uv);c+=(h21(gl_FragCoord.xy+T)-.5)*.03;gl_FragColor=vec4(pow(max(c,0.),vec3(.95)),1.);}`;

 function initGL() {
  gl = cv.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'high-performance' });
  if (!gl) return false;
  const fs = FS;
  const sh = (ty, src) => { const s = gl.createShader(ty); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s)); return s; };
  prog = gl.createProgram(); gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(prog));
  gl.useProgram(prog);
  const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  for (const k of ['R', 'T', 'B', 'M', 'TR', 'E', 'P', 'H', 'S']) uni[k] = gl.getUniformLocation(prog, k);
  return true;
 }
 function size() {
  if (!cv) return; const sc = Math.min(2, devicePixelRatio || 1) * (innerWidth < 700 ? .5 : .6);
  cv.width = Math.max(2, Math.round(innerWidth * sc)); cv.height = Math.max(2, Math.round(innerHeight * sc));
  gl?.viewport(0, 0, cv.width, cv.height);
 }
 function paintMeta() {
  if (!root) return; const t = cur();
  root.querySelector('.lucid-title b').textContent = t?.title || 'Afterhours';
  root.querySelector('.lucid-title span').textContent = t ? (t.artist || '') : 'Play something to wake the dream';
  const a = $('audio'); root.querySelector('.pp').textContent = a && !a.paused ? '❚❚' : '▶';
  root.querySelectorAll('.lucid-scenes button').forEach((b, i) => b.setAttribute('aria-pressed', String(i === scene)));
 }
 function loop(now) {
  raf = requestAnimationFrame(loop);
  if (document.hidden) return;
  let f = {}; try { f = W.AfterhoursSonic?.frame?.() || {}; } catch {}
  const k = .18; sm.b += ((f.bass || 0) - sm.b) * k; sm.m += ((f.mid || 0) - sm.m) * k; sm.tr += ((f.treble || 0) - sm.tr) * k; sm.e += ((f.energy || 0) - sm.e) * k; sm.p = Math.max(f.beatPulse || 0, sm.p * .9);
  let h = 140; try { const t = cur(); h = t ? W.AfterhoursSonic?.hue?.(t) ?? 140 : 140; } catch {}
  const T = reduced() ? 20 + (now - t0) / 20000 : (now - t0) / 1000;
  gl.uniform2f(uni.R, cv.width, cv.height); gl.uniform1f(uni.T, T); gl.uniform1f(uni.B, reduced() ? 0 : sm.b); gl.uniform1f(uni.M, sm.m); gl.uniform1f(uni.TR, reduced() ? 0 : sm.tr);
  gl.uniform1f(uni.E, sm.e); gl.uniform1f(uni.P, reduced() ? 0 : sm.p); gl.uniform1f(uni.H, (h % 360) / 360); gl.uniform1i(uni.S, scene);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
 }
 function poke() { root?.classList.add('ui'); clearTimeout(hideT); hideT = setTimeout(() => root?.classList.remove('ui'), 3000); }
 function setScene(i) { scene = (i + SCENES.length) % SCENES.length; try { localStorage.setItem('afterhours:lucid-scene', scene); } catch {} paintMeta(); poke(); }
 function open() {
  if (root) return;
  if (!$('lucid-css')) { const s = document.createElement('style'); s.id = 'lucid-css'; s.textContent = css; document.head.appendChild(s); }
  root = document.createElement('div'); root.className = 'lucid ui'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-label', 'Lucid visualizer');
  root.innerHTML = `<canvas></canvas><div class="lucid-ui"><div class="lucid-scenes" role="group" aria-label="Scenes">${SCENES.map((s, i) => `<button type="button" data-s="${i}">${s}</button>`).join('')}</div>
  <button class="lucid-close" type="button" aria-label="Close Lucid">✕</button>
  <div class="lucid-meta"><div class="lucid-title"><b></b><span></span></div><div class="lucid-tx"><button type="button" aria-label="Previous" data-a="prev">⏮</button><button type="button" class="pp" aria-label="Play or pause" data-a="pp">▶</button><button type="button" aria-label="Next" data-a="next">⏭</button></div></div></div>`;
  document.body.appendChild(root); cv = root.querySelector('canvas');
  cv.addEventListener('webglcontextlost', e => { e.preventDefault(); if (e.target === cv) { cancelAnimationFrame(raf); raf = 0; } });
  cv.addEventListener('webglcontextrestored', e => {
   if (!root || e.target !== cv) return;
   cancelAnimationFrame(raf); try { if (initGL()) { size(); raf = requestAnimationFrame(loop); } } catch (err) { console.warn('lucid', err); }
  });
  try { if (!initGL()) throw Error('WebGL unavailable'); } catch (e) {
   console.warn('lucid', e); const m = document.createElement('div'); m.className = 'lucid-msg'; m.textContent = 'Lucid needs WebGL, which this browser has disabled.'; root.appendChild(m);
  }
  W.AfterhoursHub?.pushOverlay(root, () => {});
  root.addEventListener('pointermove', poke); root.addEventListener('pointerdown', e => { if (e.target === cv) { if (root.classList.contains('ui')) setScene(scene + 1); else poke(); } });
  root.querySelector('.lucid-close').onclick = close;
  root.querySelectorAll('.lucid-scenes button').forEach(b => b.onclick = () => setScene(+b.dataset.s));
  root.querySelector('.lucid-tx').onclick = e => { const a = e.target.closest('button')?.dataset.a; try { if (a === 'prev') previous(); if (a === 'next') next(); if (a === 'pp') toggle(); } catch {} setTimeout(paintMeta, 80); };
  onKey = e => { if (e.key === 'Escape') { e.stopPropagation(); close(); } else if (e.key === 'ArrowRight') { setScene(scene + 1); e.stopPropagation(); } else if (e.key === 'ArrowLeft') { setScene(scene - 1); e.stopPropagation(); } };
  addEventListener('keydown', onKey, true); addEventListener('resize', size);
  const a = $('audio'); a?.addEventListener('play', paintMeta); a?.addEventListener('pause', paintMeta); a?.addEventListener('loadedmetadata', paintMeta);
  size(); paintMeta(); poke(); t0 = performance.now(); if (gl) raf = requestAnimationFrame(loop);
 }
 function close() {
  if (!root) return; cancelAnimationFrame(raf); clearTimeout(hideT);
  removeEventListener('keydown', onKey, true); removeEventListener('resize', size);
  const a = $('audio'); a?.removeEventListener('play', paintMeta); a?.removeEventListener('pause', paintMeta); a?.removeEventListener('loadedmetadata', paintMeta);
  try { gl?.getExtension('WEBGL_lose_context')?.loseContext(); } catch {}
  const n = root; root = null; gl = null; n.remove(); W.AfterhoursHub?.popOverlay(n);
 }
 W.AfterhoursLucid = { open, close, scenes: SCENES };
 W.AfterhoursHub?.register({ id: 'lucid', label: 'Lucid', icon: '❂', hint: 'Shader dreamscapes', order: 60, open });
})();
