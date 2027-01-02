'use strict';
// The Void: fullscreen audio-reactive WebGL visualizer with kinetic lyrics.
(() => {
 const SCENES = ['Nebula', 'Warp Tunnel', 'Liquid Chrome', 'Kaleido', 'Sunfall', 'Silk', 'Event Horizon', 'Night Train', 'Tidepool', 'Vinyl Bloom'];
 const SCENE_KEY = 'afterhours:void-scene';
 const reduced = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
 const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
 const lsGet = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } };
 const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
 const aud = () => document.getElementById('audio');
 const cur = () => { try { return typeof current !== 'undefined' ? current : null; } catch { return null; } };
 const esc2 = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
 const fmt = s => { s = Math.max(0, Math.floor(s || 0)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
 const typing = e => { const t = e.target; return t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable); };

 // ---------------------------------------------------------------- shaders
 const VERT = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';
 const HEAD = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec2 uRes;uniform float uT,uBass,uMid,uTreble,uEnergy,uBeat,uHue,uProg,uPhase,uSeg,uFade,uFlash;
uniform sampler2D uSpec;
float spec(float x){return texture2D(uSpec,vec2(clamp(x,0.,1.),.5)).r;}
float h21(vec2 p){vec3 p3=fract(vec3(p.xyx)*.1031);p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1.,0.)),f.x),mix(h21(i+vec2(0.,1.)),h21(i+vec2(1.,1.)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;mat2 m=mat2(1.6,1.2,-1.2,1.6);for(int i=0;i<5;i++){s+=a*vn(p);p=m*p;a*=.5;}return s;}
vec3 pal(float t){return .5+.5*cos(6.28318*(t+vec3(0.,.33,.67)+uHue/360.));}
vec2 uvOf(vec2 fc){return (fc-.5*uRes)/min(uRes.x,uRes.y);}
`;
 const TAIL = `
void main(){
 vec3 col=scene(gl_FragCoord.xy);
 vec2 q=gl_FragCoord.xy/uRes-.5;
 col*=1.-.9*dot(q,q);
 col+=uFlash*uBeat*.06;
 col=1.-exp(-col*1.25);
 col=pow(col,vec3(.92));
 col+=(h21(gl_FragCoord.xy+uT*37.)-.5)*.025;
 gl_FragColor=vec4(max(col,0.)*uFade,1.);
}`;
 const SCENE_SRC = [
  // 0 Nebula
  `vec3 scene(vec2 fc){
 vec2 p=uvOf(fc);
 float t=uT*.05+uPhase*.02;
 vec2 q=p*1.5;
 vec2 w1=vec2(fbm(q+vec2(0.,t)),fbm(q+vec2(5.2,1.3)-t));
 float warp=1.2+uBass*2.4+uEnergy*.6;
 vec2 q2=q+warp*(w1-.5)*1.6;
 vec2 w2=vec2(fbm(q2*1.3+vec2(1.7,9.2)+t*1.5),fbm(q2*1.3+vec2(8.3,2.8)-t*1.2));
 float f=fbm(q2+2.2*(w2-.5)+t*.5);
 float dens=smoothstep(.2,.85,f);
 vec3 col=vec3(.006,.008,.022);
 col=mix(col,pal(f*.9+w2.x*.4)*.32*dens*dens+col*0.,dens*.8);
 col+=pal(.4+w1.y*.6)*pow(clamp(w2.x*w2.y*2.,0.,1.),3.)*(.45+uMid*.9);
 col+=pal(.65+f)*pow(dens,6.)*(.3+uEnergy*.7);
 vec2 g=p*14.;vec2 id=floor(g);float h=h21(id);
 vec2 fp=fract(g)-.5-(vec2(h21(id+3.1),h21(id+7.7))-.5)*.6;
 float st=smoothstep(.07+.08*uTreble,0.,length(fp))*step(.87,h)*(.5+.5*sin(uT*3.+h*40.));
 col+=st*vec3(.85,.92,1.)*(.5+uTreble*1.5)*(1.-dens*.7);
 float r=length(p);float ang=atan(p.y,p.x)/6.28318+.5;
 float sp=spec(abs(ang*2.-1.)*.9);
 col+=pal(ang+.3)*exp(-abs(r-(.28+sp*.2))*36.)*(.25+sp*1.3);
 col+=pal(uT*.01+.1)*uBeat*exp(-r*2.2)*.5;
 return col;
}`,
  // 1 Warp tunnel
  `vec3 scene(vec2 fc){
 vec2 p=uvOf(fc);
 p-=vec2(sin(uPhase*.21),cos(uPhase*.27))*.07;
 float r=length(p);float a=atan(p.y,p.x);
 float z=.5/(r+.012);
 float zz=z-uPhase*1.1;
 float aa=a/6.28318;
 float N=24.;
 float mir=abs(fract(aa+.5)*2.-1.);
 float sp=spec(mir*.9);
 float ax=(aa+zz*.01)*N, ay=zz*2.4;
 vec2 cell=floor(vec2(ax,ay));
 float ch=h21(cell);
 vec2 f=fract(vec2(ax,ay));
 float edge=smoothstep(0.,.1,f.x)*smoothstep(0.,.1,1.-f.x)*smoothstep(0.,.12,f.y)*smoothstep(0.,.12,1.-f.y);
 vec3 pc=pal(ch*.5+z*.03+uT*.02);
 float lit=step(.5,ch)*(.3+1.6*sp*(.5+.5*sin(zz*.8+ch*6.)))+.1;
 vec3 col=pc*lit*edge;
 col+=pal(.55+z*.02)*(1.-edge)*.28*(.4+sp+uBass);
 float rg=abs(fract(zz*.6)-.5);
 col+=pal(.15+z*.04)*smoothstep(.05,0.,rg)*(.7+uBeat*2.6+uBass*1.2);
 col*=smoothstep(0.,.32,r);
 col+=pal(.1)*exp(-r*6.5)*(.5+uBass*1.6+uBeat*1.2);
 col*=.35+1.1*exp(-z*.12);
 return col;
}`,
  // 2 Liquid chrome
  `float smin(float a,float b,float k){float h=clamp(.5+.5*(b-a)/k,0.,1.);return mix(b,a,h)-k*h*(1.-h);}
float mapS(vec3 p){
 float t=uPhase*.22;
 float amp=.7+uBass*.4;
 float d=length(p)-(.78+uBeat*.07+uBass*.08);
 for(int i=0;i<4;i++){
  float fi=float(i);
  vec3 c=amp*vec3(sin(t*(1.+fi*.37)+fi*2.1),cos(t*(1.2+fi*.29)+fi*1.3),sin(t*(.8+fi*.41)+fi*3.7));
  float r=.4+.18*spec(fi*.22+.08);
  d=smin(d,length(p-c)-r,.6);
 }
 d+=.045*uMid*sin(p.x*7.+uT*2.)*sin(p.y*7.-uT*1.6)*sin(p.z*7.+uT);
 return d;
}
vec3 envm(vec3 rd){
 float y=rd.y;
 vec3 sky=mix(vec3(.015,.015,.04),pal(.1)*.45,smoothstep(-.3,1.,y));
 sky+=pal(.55)*exp(-abs(y)*7.)*.8;
 sky+=vec3(1.)*smoothstep(.86,.97,dot(rd,normalize(vec3(.5,.8,.3))))*2.8;
 sky+=pal(.3)*smoothstep(.9,.99,dot(rd,normalize(vec3(-.7,.3,-.5))))*3.2;
 sky+=pal(rd.x*.5+.2)*smoothstep(.96,1.,sin(rd.z*4.+rd.x*2.+uT*.2))*.5;
 sky+=pal(.8)*smoothstep(.93,1.,dot(rd,normalize(vec3(.1,-.6,.7))))*1.6;
 return sky;
}
vec3 scene(vec2 fc){
 vec2 p=uvOf(fc);
 float a=uT*.1+uPhase*.03;
 vec3 ro=vec3(sin(a),.16+.12*sin(uT*.17),cos(a))*(uRes.x<uRes.y?5.2:4.0);
 vec3 ww=normalize(-ro),uu=normalize(cross(ww,vec3(0.,1.,0.))),vv=cross(uu,ww);
 vec3 rd=normalize(p.x*uu+p.y*vv+1.7*ww);
 float t=0.,md=10.;bool hit=false;
 for(int i=0;i<56;i++){
  float d=mapS(ro+rd*t);
  md=min(md,d);
  if(d<.002){hit=true;break;}
  t+=d*.85;
  if(t>9.)break;
 }
 vec3 col;
 if(hit){
  vec3 pos=ro+rd*t;vec2 e=vec2(.002,-.002);
  vec3 n=normalize(e.xyy*mapS(pos+e.xyy)+e.yyx*mapS(pos+e.yyx)+e.yxy*mapS(pos+e.yxy)+e.xxx*mapS(pos+e.xxx));
  float ndv=max(dot(n,-rd),0.);
  float fres=pow(1.-ndv,3.);
  vec3 film=.5+.5*cos(6.28318*(vec3(0.,.33,.67)+ndv*1.3+uHue/360.+.2*n.y));
  col=envm(reflect(rd,n))*mix(vec3(.85),film*1.5,.65)+film*fres*.9;
  col+=pow(max(dot(reflect(rd,n),normalize(vec3(.5,.8,.3))),0.),40.)*.8;
 }else{
  col=envm(rd)*.28;
  col+=pal(.4)*exp(-md*5.)*.35*(.5+uEnergy);
 }
 return col;
}`,
  // 3 Kaleido
  `vec3 scene(vec2 fc){
 vec2 p=uvOf(fc);
 float r=length(p);
 float a=atan(p.y,p.x)+uPhase*.12;
 float seg=6.28318/uSeg;
 a=mod(a,seg);a=abs(a-seg*.5);
 float zoom=1.7+sin(uPhase*.07)*.45-uBass*.35;
 vec2 z=vec2(cos(a),sin(a))*r*zoom;
 vec2 c=vec2(.86+.1*sin(uPhase*.05),.55+.08*cos(uPhase*.04)+uBass*.07);
 float trap=1e3,trap2=1e3,acc=0.;
 for(int i=0;i<8;i++){
  z=abs(z)/max(dot(z,z),.002)-c;
  trap=min(trap,abs(z.x*z.y)+.02*float(i));
  trap2=min(trap2,length(z));
  acc+=exp(-length(z)*1.5);
 }
 vec3 col=pal(trap2*.6+.15+uPhase*.01)*exp(-trap*5.)*1.6;
 col+=pal(acc*.12+.5)*acc*.045*(.6+uEnergy);
 col+=pal(.7+r)*smoothstep(.06,0.,abs(fract(r*3.-uPhase*.08)-.5))*.35*(.4+uTreble*1.5);
 float sp=spec(clamp(r*1.2,0.,1.));
 col*=.7+sp*.9;
 col+=pal(.2)*exp(-r*5.)*(.4+uBeat*1.5);
 return col;
}`,
  // 4 Sunfall — fold the sky across a broken waterline.
  `vec3 scene(vec2 fc){
 vec2 p=uvOf(fc);
 p.y+=.09;
 float depth=max(-p.y,0.);
 float ripple=vn(vec2(p.x*29.,depth*155.+uT*1.6))-.5;
 if(p.y<0.) p=vec2(p.x+ripple*(.06+depth*.58),depth*.72+ripple*.043);
 float d=length(p-vec2(0.,.16))-.146-.012*uBass;
 vec3 sky=mix(vec3(1.,.18,.075),vec3(.035,.012,.12),smoothstep(0.,.48,p.y));
 sky+=vec3(1.,.35,.09)*exp(-max(d,0.)*9.)*(.6+uMid);
 sky+=vec3(2.,1.4,.55)*(1.-smoothstep(-.002,.002,d));
 for(int i=0;i<3;i++){
  float k=float(i);
  float ridge=.012+(.05+abs(p.x)*.24)*vn(vec2(p.x*7.+k*11.+uT*.018,k))-.014*k;
  sky=mix(sky,vec3(.095,.027,.12)*(1.-k*.4),1.-smoothstep(ridge,ridge+.003,p.y));
 }
 if(depth>0.) sky*=vec3(.55,.45,.7)*(.85+ripple*.85+uTreble*.45)*exp(-depth*3.);
 return sky;
}`,
  // 5 Silk — independently moving folds, with spectral highlights.
  `vec3 scene(vec2 fc){
 vec2 p=uvOf(fc);
 vec3 col=vec3(.009,.006,.032);
 for(int i=0;i<7;i++){
  float k=float(i), t=uT*.32+k*.52;
  float x=p.x+.15*sin(t+p.y*2.);
  float y=p.y-.17*sin(x*4.+t)-.11*cos(x*2.-t)-.065*(k-3.);
  float w=.065+.07*spec(.085*k)+.025*uBass;
  vec3 dye=mix(vec3(.06,.32,1.),vec3(1.,.06,.4),k/6.);
  col+=(dye+.25*pal(k*.09))*(.23*exp(-abs(y)/w)+(.34+uMid)*exp(-abs(y)*145.));
 }
 return col;
}`,
  // 6 Event Horizon — lens the far side of the disc over the shadow.
  `vec3 scene(vec2 fc){
 vec2 p=uvOf(fc);
 p=mat2(.96,-.28,.28,.96)*p;
 float r=length(p), radius=.175+.009*uBass;
 float edge=r-radius;
 float y=p.y-.21*exp(-abs(p.x)*7.)*smoothstep(.0,.18,p.y);
 float disc=length(vec2(p.x,y*6.));
 float dust=vn(vec2(disc*52.-uPhase*.38,p.y*15.));
 float glow=exp(-abs(y)*24.)*(.28+dust*1.6)*exp(-disc*1.4);
 vec3 fire=mix(vec3(1.,.22,.045),vec3(1.,.7,.35),dust*dust);
 vec3 col=vec3(.012,.009,.034)+fire*glow*(1.+uMid);
 col+=fire*(2.*exp(-abs(edge)*170.)+.52*exp(-abs(edge)*16.));
 col*=smoothstep(-.007,.002,edge);
 col+=fire*exp(-abs(p.y+.055)*105.)*exp(-abs(p.x)*3.)*(.55+uTreble);
 return col;
}`,
  // 7 Night Train — three parallax layers of lit windows.
  `vec3 scene(vec2 fc){
 vec2 p=uvOf(fc);
 float t=uT*.03;
 vec3 col=mix(vec3(.85,.16,.38),vec3(.012,.014,.09),smoothstep(-.24,.37,p.y));
 float moon=length(p-vec2(.17,.19));
 col+=vec3(.55,.7,1.)*(1.4*(1.-smoothstep(.078,.081,moon))+.38*exp(-moon*8.));
 for(int i=0;i<3;i++){
  float k=float(i), x=(p.x+t*(1.+k*k))*(11.-k*3.);
  float h=h21(vec2(floor(x),k));
  float roof=.01+.18*h-.155*k;
  vec2 g=vec2(fract(x)*6.,(roof-p.y)*(66.-k*16.));
  vec2 w=abs(fract(g)-.5);
  float lit=step(.64,h21(floor(g)+h*47.))*step(.35,g.x)*step(g.x,5.65);
  float light=lit*(1.-smoothstep(.16,.26,max(w.x,w.y)));
  vec3 building=vec3(.075,.04,.14)*(1.-k*.46);
  building+=mix(vec3(1.,.45,.16),vec3(.14,.72,1.),h)*light*(.38+uMid);
  col=mix(col,building,step(p.y,roof));
  col+=vec3(1.,.03,.1)*step(.74,h)*exp(-length(vec2(fract(x)-.5,(p.y-roof)*8.))*14.)*(.55+uBass);
 }
 return col;
}`,
  // 8 Tidepool — intersecting caustics under turquoise water.
  `vec3 scene(vec2 fc){
 vec2 p=uvOf(fc)*5.;
 float t=uT*.37;
 vec2 q=p;
 for(int i=1;i<=4;i++){
  float k=float(i);
  q+=.72*sin(q.yx*k*.85+t*vec2(1.,-.71)+k)/k;
 }
 float v=sin(q.x*3.+t)+cos(q.y*3.-t);
 float c=exp(-abs(v)*6.);
 float sun=exp(-length(p-vec2(-1.,2.))*.52);
 return vec3(.006,.045,.11)+vec3(.02,.62,.68)*(.33+.16*v+sun+uBass*.2)
       +vec3(.42,1.,.84)*c*(.18+sun+uTreble*.46);
}`,
  // 9 Vinyl Bloom — spectrum-driven petals around a dark centre.
  `vec3 scene(vec2 fc){
 vec2 p=uvOf(fc);
 float r=length(p), a=atan(p.y,p.x+.00001);
 vec3 col=vec3(.025,.006,.028);
 for(int i=0;i<6;i++){
  float k=float(i), angle=a+sin(uT*.25+k*.45)*.34;
  float petal=.5+.5*cos(angle*8.+k*.6);
  float sp=spec(.42-.41*cos(angle*4.));
  float d=r-.085-k*.042-petal*(.055+.08*sp)-uBass*.022;
  vec3 tint=mix(vec3(1.,.14,.055),vec3(.54,.045,.9),k*.2);
  col+=tint*(.55+uMid)*(.86*exp(-abs(d)*165.)+.22*exp(-abs(d)*30.));
 }
 return col+vec3(1.,.57,.18)*exp(-abs(r-.067)*200.);
}`
 ];

 // ---------------------------------------------------------------- state
 let root, cv, gl, fbEl, quad, specTex, progs = [], uni = [];
 let opened = false, raf = 0, last = 0, lostCtx = false, noGL = false;
 const followKey = 'afterhours:void-auto';
 let autoScene = lsGet(followKey, lsGet(SCENE_KEY, null) === null);
 function songScene(f) {
  const bright = f.brightness > .52, minor = f.mode === 'minor' && f.keyConfident !== false;
  if (f.energy < .32) return bright ? 8 : 5;
  if (f.energy < .56) return minor ? 7 : bright ? 4 : 0;
  if (f.energy < .76) return bright ? 9 : 2;
  return f.bpm >= 132 ? 1 : minor ? 6 : 3;
 }
 let sceneIdx = Math.max(0, Math.min(SCENES.length - 1, parseInt(lsGet(SCENE_KEY, 0), 10) || 0));
 let scale = 1, slow = 0, tAcc = 0, phase = 0, hueCur = 200, fade = 0, segI = 2, lastBeat = 0, prevPulse = 0, wasPulse = 0;
 const SEGS = [6, 8, 10, 12, 5, 7];
 const spec64 = new Uint8Array(64), smooth = new Float32Array(64);
 const sig = { bass: 0, mid: 0, treble: 0, energy: 0, beatPulse: 0, bpm: 120 };
 let hudTimer = 0, lastTid = null, lyricKey = '', lyricIdxPrev = -2, curLy = null;
 let tapTimer = 0, lastTap = 0, ptr = null, el = {};

 // ---------------------------------------------------------------- css
 const css = `
.vd{position:fixed;inset:0;z-index:85;background:#000;color:#fff;overflow:hidden;touch-action:none;user-select:none;-webkit-user-select:none;font-family:'DM Sans',system-ui,sans-serif;opacity:0;transition:opacity .5s}
.vd.on{opacity:1}
.vd.idle{cursor:none}
.vd canvas,.vd-fb{position:absolute;inset:0;width:100%;height:100%;display:block}
.vd-fb[hidden]{display:none!important}
.vd-fb{background:linear-gradient(130deg,hsl(var(--vh,200) 80% 12%),hsl(calc(var(--vh,200) + 70) 80% 30%),hsl(calc(var(--vh,200) + 150) 80% 14%));background-size:300% 300%;animation:vdfb 14s ease-in-out infinite}
@keyframes vdfb{50%{background-position:100% 100%}}
.vd-hud{position:absolute;inset:0;pointer-events:none;transition:opacity .6s}
.vd.idle .vd-hud{opacity:0}
.vd.idle .vd-hud *{pointer-events:none!important}
.vd-top{position:absolute;left:0;right:0;top:0;padding:calc(18px + env(safe-area-inset-top)) calc(20px + env(safe-area-inset-right)) 60px calc(20px + env(safe-area-inset-left));background:linear-gradient(#000a,#0000);display:flex;align-items:flex-start;gap:12px}
.vd-meta{flex:1;min-width:0}
.vd-title{font:700 clamp(30px,6.4vw,84px)/.98 'Space Grotesk',sans-serif;letter-spacing:-.03em;margin:0;text-shadow:calc(var(--ca,1)*-1px) 0 #ff2d6acc,calc(var(--ca,1)*1px) 0 #19e6ffcc,0 4px 40px #0008;overflow-wrap:anywhere;animation:vdIn .8s cubic-bezier(.2,1.2,.3,1)}
.vd-artist{font:500 clamp(15px,2.2vw,26px) 'Space Grotesk',sans-serif;opacity:.82;margin:8px 0 0;text-shadow:0 2px 20px #000a}
.vd-chips{display:flex;gap:8px;margin-top:12px;flex-wrap:wrap}
.vd-chip{font:700 11px 'Space Grotesk',sans-serif;letter-spacing:.12em;text-transform:uppercase;padding:5px 10px;border-radius:99px;background:#ffffff1c;border:1px solid #ffffff2e;backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px)}
@keyframes vdIn{from{opacity:0;transform:translateY(16px);filter:blur(10px)}}
.vd-btn{pointer-events:auto;width:44px;height:44px;border-radius:50%;border:1px solid #ffffff30;background:#00000055;color:#fff;font-size:20px;display:grid;place-items:center;cursor:pointer;backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);flex:none;padding:0;transition:transform .2s,background .2s}
.vd-btn:hover{background:#ffffff26;transform:scale(1.08)}
.vd-btn:focus-visible{outline:2px solid var(--accent,#c3ef87);outline-offset:2px}
.vd-ly{position:absolute;left:0;right:0;top:50%;transform:translateY(-50%);display:grid;place-items:center;padding:0 7vw;pointer-events:none;text-align:center;will-change:transform}
.vd-ln{grid-area:1/1;font:700 clamp(28px,5.6vw,76px)/1.08 'Space Grotesk',sans-serif;letter-spacing:-.025em;text-shadow:calc(var(--ca,1)*-1px) 0 #ff2d6aaa,calc(var(--ca,1)*1px) 0 #19e6ffaa,0 6px 50px #000;max-width:18em}
.vd-ln.out{animation:vdOut .9s cubic-bezier(.4,0,.8,.6) forwards;pointer-events:none!important}
.vd-ln{pointer-events:auto;cursor:pointer}
.vd-nx{grid-area:2/1;margin-top:.9em;pointer-events:auto;cursor:pointer;font:600 clamp(16px,2.3vw,28px)/1.2 'Space Grotesk',sans-serif;opacity:.42;max-width:26em;text-shadow:0 4px 30px #000;transition:opacity .4s}
.vd-nx:hover{opacity:.8}.vd-nx:empty{display:none}
.vd-lys{position:absolute;z-index:3;top:0;right:0;bottom:calc(150px + env(safe-area-inset-bottom));width:min(380px,92vw);padding:calc(84px + env(safe-area-inset-top)) 18px 24px 22px;background:linear-gradient(90deg,#0000,#000c 18%);overflow-y:auto;touch-action:pan-y;pointer-events:auto;scrollbar-width:thin;-webkit-mask-image:linear-gradient(transparent,#000 14%,#000 86%,transparent)}
.vd-lys[hidden]{display:none}
.vd-lys button{display:block;width:100%;text-align:left;background:none;border:0;color:#fff;font:600 19px/1.3 'Space Grotesk',sans-serif;padding:7px 4px;opacity:.38;cursor:pointer;border-radius:8px;transition:opacity .3s}
.vd-lys button:hover{opacity:.85;background:#ffffff12}.vd-lys button.past{opacity:.24}.vd-lys button.now{opacity:1;color:var(--accent,#c3ef87)}
.vd-lys .vd-lyp{height:30vh}.vd-lys p{opacity:.6}
.vd.lys-open .vd-ly{right:min(380px,92vw)}
.vd-lyb.on,.vd-rom.on{background:#ffffffee;color:#000}
.vd-rom[hidden]{display:none}
.vd-rom{font-size:15px;font-weight:700}
@media (max-width:820px){.vd-lys{top:36vh;left:0;bottom:calc(170px + env(safe-area-inset-bottom));width:auto;padding:12px 22px;background:#0009;-webkit-mask-image:linear-gradient(transparent,#000 10%,#000 90%,transparent)}.vd-lys .vd-lyp{height:12vh}.vd.lys-open .vd-ly{display:none}}
@keyframes vdOut{to{opacity:0;transform:translateY(-130px) scale(.88);filter:blur(10px)}}
.vd-w{display:inline-block;opacity:0;white-space:pre;animation:vdW .75s cubic-bezier(.2,1.6,.3,1) forwards;animation-delay:var(--d)}
@keyframes vdW{0%{opacity:0;transform:translateY(.5em) scale(.45);filter:blur(14px)}60%{opacity:1;filter:blur(0)}to{opacity:1;transform:none;filter:blur(0)}}
.vd-bot{position:absolute;left:0;right:0;bottom:0;padding:70px calc(20px + env(safe-area-inset-right)) calc(18px + env(safe-area-inset-bottom)) calc(20px + env(safe-area-inset-left));background:linear-gradient(#0000,#000b);display:flex;flex-direction:column;align-items:center;gap:14px}
.vd-seekrow{display:flex;align-items:center;gap:12px;width:min(780px,100%);font:600 12px 'Space Grotesk',sans-serif;opacity:.9}
.vd-seek{pointer-events:auto;flex:1;height:26px;display:flex;align-items:center;cursor:pointer;touch-action:none}
.vd-seek i{display:block;position:relative;width:100%;height:4px;border-radius:9px;background:#ffffff30}
.vd-seek b{position:absolute;left:0;top:0;bottom:0;border-radius:9px;background:linear-gradient(90deg,hsl(var(--vh,200) 90% 60%),hsl(calc(var(--vh,200) + 60) 90% 70%));box-shadow:0 0 14px hsl(var(--vh,200) 90% 60%)}
.vd-seek b::after{content:'';position:absolute;right:-6px;top:50%;width:12px;height:12px;margin-top:-6px;border-radius:50%;background:#fff;box-shadow:0 0 12px #fff}
.vd-ctl{display:flex;align-items:center;gap:16px}
.vd-ctl .vd-btn.big{width:64px;height:64px;font-size:26px;background:#ffffffee;color:#000}
.vd-scene .vd-auto{pointer-events:auto;cursor:pointer;min-height:44px;padding:0 12px;border:1px solid #ffffff55;border-radius:30px;color:white;background:#0006;font:inherit}
.vd-scene .vd-auto[aria-pressed=true]{background:white;color:black}
.vd-scene{display:flex;align-items:center;gap:12px;font:700 11px 'Space Grotesk',sans-serif;letter-spacing:.16em;text-transform:uppercase;opacity:.9}
.vd-dots{display:flex;gap:4px}
@media(max-width:560px){
 .vd-scene{flex-direction:column;gap:4px;width:100%}
 .vd-dots{gap:0;width:100%;max-width:380px}
 .vd-dots .vd-dot{flex:1;min-width:0;height:36px}
}
.vd-dot{pointer-events:auto;width:30px;height:30px;border:0;background:none;display:grid;place-items:center;cursor:pointer;padding:0}
.vd-dot::before{content:'';width:8px;height:8px;border-radius:50%;background:#ffffff55;transition:all .3s}
.vd-dot.on::before{background:#fff;width:22px;border-radius:9px;box-shadow:0 0 12px #fff}
.vd-clip{position:absolute;max-width:none;opacity:0;pointer-events:none;transition:opacity .6s,clip-path .4s}.vd-clip.in{opacity:1}
.vd .vd-glow{inset:auto;left:50%;top:50%;width:14%;height:14%;object-fit:cover;transform:translate(-50%,-50%) scale(8);filter:blur(4px) saturate(1.25) brightness(.62)}
.vd.film .vd-ly{top:auto;bottom:calc(215px + env(safe-area-inset-bottom));transform:none!important}
.vd.film .vd-ln{font-size:clamp(22px,3.4vw,46px);text-shadow:0 2px 6px #000,0 0 30px #000}.vd.film .vd-nx{text-shadow:0 1px 5px #000;opacity:.7}
.vd.film-tall .vd-ly{top:calc(var(--film,60%) + 16px);bottom:auto}.vd.film .vd-sn{max-width:min(46vw,420px);line-height:1.35}
.vd.film .vd-title{font-size:clamp(24px,3.4vw,46px)}
.vd-scene .vd-yt{display:grid;place-items:center;padding:0 8px;border-color:#0000;background:none}.vd-scene .vd-yt[hidden]{display:none}
.vd.film-on .vd-auto:not(.vd-vid,.vd-yt),.vd.film-on .vd-dots{display:none}@media(max-width:560px){.vd.film-on .vd-dots{display:flex;visibility:hidden}}
@media(max-height:480px) and (min-aspect-ratio:1/1){.vd.film .vd-ly{bottom:calc(170px + env(safe-area-inset-bottom))}.vd.film .vd-nx{display:none}}
@media(prefers-reduced-motion:reduce){.vd-clip{transition:none}}
.vd-heart{position:absolute;font-size:28px;pointer-events:none;color:#ff4f87;text-shadow:0 0 20px #ff4f87;animation:vdH 1.1s cubic-bezier(.2,.7,.3,1) forwards;z-index:3}
@keyframes vdH{0%{opacity:1;transform:translate(-50%,-50%) scale(.3)}20%{transform:translate(-50%,-50%) scale(1.5)}100%{opacity:0;transform:translate(calc(-50% + var(--dx)),calc(-50% + var(--dy))) scale(var(--s)) rotate(var(--r))}}
.vd-sname{position:absolute;left:0;right:0;top:46%;text-align:center;font:700 clamp(18px,3vw,34px) 'Space Grotesk',sans-serif;letter-spacing:.4em;text-transform:uppercase;opacity:0;pointer-events:none;text-shadow:0 0 30px #000}
.vd-sname.show{animation:vdS 1.4s ease-out}
@keyframes vdS{0%{opacity:0;letter-spacing:.1em}25%{opacity:.9}100%{opacity:0;letter-spacing:.6em}}
.vd-open{position:absolute;right:10px;bottom:10px;width:34px;height:34px;border-radius:50%;border:1px solid #fff3;background:#000a;color:#fff;cursor:pointer;display:grid;place-items:center;font-size:16px;padding:0;backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);z-index:2;transition:transform .2s}
.vd-open:hover{transform:scale(1.12);background:#000d;color:var(--accent,#c3ef87)}
#nowArt{position:relative}
@media (max-width:820px){.vd-title{font-size:clamp(28px,9vw,52px)}.vd-ctl{gap:12px}.vd-ctl .vd-btn.big{width:60px;height:60px}.vd-top{padding-bottom:40px}}
@media (prefers-reduced-motion:reduce){.vd-w{animation-duration:.01s!important;animation-delay:0s!important}.vd-fb{animation:none}}
`;
 function injectCss() {
  if (document.getElementById('vd-style')) return;
  const s = document.createElement('style'); s.id = 'vd-style'; s.textContent = css; document.head.appendChild(s);
 }

 // ---------------------------------------------------------------- DOM
 function buildDom() {
  root = document.createElement('div');
  root.className = 'vd'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-label', 'The Void visualizer'); root.setAttribute('aria-modal', 'true');
  root.innerHTML = `
  <div class="vd-fb" hidden></div>
  <div class="vd-ly" aria-live="polite"></div>
  <aside class="vd-lys" aria-label="All lyrics" hidden></aside>
  <div class="vd-sname"></div>
  <div class="vd-hud">
   <div class="vd-top">
    <div class="vd-meta"><h1 class="vd-title"></h1><p class="vd-artist"></p><div class="vd-chips"></div></div>
    <button class="vd-btn vd-rom" type="button" aria-label="Lyrics in English letters" aria-pressed="false" hidden>Aa</button>
    <button class="vd-btn vd-lyb" type="button" aria-label="All lyrics" aria-pressed="false" title="All lyrics (Y)">❝</button>
    <button class="vd-btn vd-fav" type="button" aria-label="Favourite" title="Favourite (double-tap)">♡</button>
    <button class="vd-btn vd-fs" type="button" aria-label="Fullscreen" title="Fullscreen (F)">⛶</button>
    <button class="vd-btn vd-x" type="button" aria-label="Close The Void" title="Close (Esc)">✕</button>
   </div>
   <div class="vd-bot">
    <div class="vd-seekrow"><span class="vd-t0">0:00</span><div class="vd-seek" role="slider" aria-label="Seek" tabindex="0"><i><b></b></i></div><span class="vd-t1">0:00</span></div>
    <div class="vd-ctl">
     <button class="vd-btn vd-prev" type="button" aria-label="Previous">⏮</button>
     <button class="vd-btn big vd-pp" type="button" aria-label="Play or pause">▶</button>
     <button class="vd-btn vd-next" type="button" aria-label="Next">⏭</button>
    </div>
    <div class="vd-scene"><span style="display:inline-flex;align-items:center;gap:10px"><button type="button" class="vd-auto" aria-label="Follow song energy and tempo" title="Follow measured song energy and tempo">Auto</button><button type="button" class="vd-auto vd-vid" aria-pressed="false" title="The song's music video instead of a scene">Video</button><button type="button" class="vd-auto vd-yt" aria-label="Full video on YouTube" title="Full video on YouTube"></button><span class="vd-sn" aria-live="polite"></span></span><span class="vd-dots"></span></div>
   </div>
  </div>`;
  const q = s => root.querySelector(s);
  el = { fb: q('.vd-fb'), ly: q('.vd-ly'), sname: q('.vd-sname'), title: q('.vd-title'), artist: q('.vd-artist'), chips: q('.vd-chips'), fav: q('.vd-fav'), fs: q('.vd-fs'), x: q('.vd-x'), t0: q('.vd-t0'), t1: q('.vd-t1'), seek: q('.vd-seek'), bar: q('.vd-seek b'), prev: q('.vd-prev'), pp: q('.vd-pp'), next: q('.vd-next'), sn: q('.vd-sn'), dots: q('.vd-dots') };
  el.auto = q('.vd-auto');
  el.auto.onclick = e => {
   e.stopPropagation();
   autoScene = !autoScene;
   lsSet(followKey, autoScene);
   setScene(sceneIdx, true);
   lastTid = undefined;
   updateTrack();
   showHud();
  };
  el.yt = q('.vd-yt'); el.yt.innerHTML = window.AfterhoursFullVideo?.icon || ''; el.yt.onclick = e => { e.stopPropagation(); window.AfterhoursFullVideo?.open(); };
  el.vid = q('.vd-vid'); el.vid.hidden = !window.AfterhoursSongVideo;
  el.vid.onclick = e => { e.stopPropagation(); setFilm(!filmOn); showHud(); };
  SCENES.forEach((n, i) => { const b = document.createElement('button'); b.className = 'vd-dot'; b.type = 'button'; b.setAttribute('aria-label', n); b.title = n; b.onclick = e => { e.stopPropagation(); setScene(i); }; el.dots.appendChild(b); });
  el.x.onclick = close; el.fs.onclick = toggleFs;
  el.prev.onclick = () => { try { previous(); } catch {} };
  el.next.onclick = () => { try { next(); } catch {} };
  el.pp.onclick = togglePlay;
  el.fav.onclick = () => doFav(null);
  el.lys = q('.vd-lys'); el.lyb = q('.vd-lyb');
  el.lyb.onclick = () => toggleLys();
  el.rom = q('.vd-rom'); el.rom.onclick = () => { try { window.AfterhoursLyrics?.toggleRoman(); } catch {} };
  paintRom();
  el.ly.addEventListener('click', e => { const b = e.target.closest('[data-t]'); if (b) { e.stopPropagation(); toggleLys(); } });
  el.lys.addEventListener('click', e => { const b = e.target.closest('[data-t]'); if (b) { e.stopPropagation(); lysTouched = 0; seekLine(+b.dataset.t); } });
  for (const ev of ['wheel', 'touchmove', 'pointerdown']) el.lys.addEventListener(ev, () => { lysTouched = performance.now(); }, { passive: true });
  // Default layout is the current + next line; tap the lyrics (or ❝ / Y) to see them all.
  toggleLys(false);
  // seeking
  const seekTo = e => { const r = el.seek.getBoundingClientRect(), a = aud(); const d = a.duration || cur()?.duration || 0; if (d) AfterhoursPlayer.seek(clamp((e.clientX - r.left) / r.width) * d); };
  el.seek.addEventListener('pointerdown', e => { e.stopPropagation(); el.seek.setPointerCapture(e.pointerId); el.seek._d = true; seekTo(e); });
  el.seek.addEventListener('pointermove', e => { if (el.seek._d) seekTo(e); });
  el.seek.addEventListener('pointerup', () => { el.seek._d = false; });
  el.seek.addEventListener('pointercancel', () => { el.seek._d = false; });
  el.seek.addEventListener('keydown', e => { const a = aud(); if (e.key === 'ArrowRight') { AfterhoursPlayer.by(5); e.preventDefault(); e.stopPropagation(); } if (e.key === 'ArrowLeft') { AfterhoursPlayer.by(-5); e.preventDefault(); e.stopPropagation(); } });
  // gestures
  root.addEventListener('pointerdown', onDown);
  root.addEventListener('pointerup', onUp);
  root.addEventListener('pointercancel', () => { ptr = null; });
  root.addEventListener('pointermove', showHud);
  root.addEventListener('contextmenu', e => e.preventDefault());
  document.body.appendChild(root);
 }

 function showHud() {
  if (!root) return;
  root.classList.remove('idle');
  clearTimeout(hudTimer);
  hudTimer = setTimeout(() => root?.classList.add('idle'), 3000);
 }
 const onCtl = e => e.target.closest?.('.vd-btn,.vd-auto,.vd-seek,.vd-dot,.vd-lys,.vd-ln,.vd-nx');
 function onDown(e) { if (onCtl(e)) { showHud(); return; } ptr = { x: e.clientX, y: e.clientY, t: performance.now(), type: e.pointerType }; }
 function onUp(e) {
  if (!ptr) return; const p = ptr; ptr = null;
  const dx = e.clientX - p.x, dy = e.clientY - p.y, ax = Math.abs(dx), ay = Math.abs(dy);
  if (ax > 60 && ax > ay * 1.3) { showHud(); try { dx < 0 ? next() : previous(); } catch {} return; }
  if (ay > 60 && ay > ax * 1.3) { showHud(); setScene(sceneIdx + (dy < 0 ? 1 : -1)); return; }
  if (ax > 14 || ay > 14) return;
  const now = performance.now();
  if (now - lastTap < 320) { clearTimeout(tapTimer); lastTap = 0; doFav({ x: e.clientX, y: e.clientY }); showHud(); return; }
  lastTap = now;
  tapTimer = setTimeout(() => {
   if (p.type === 'mouse') showHud();
   else if (root.classList.contains('idle')) showHud();
   else { clearTimeout(hudTimer); root.classList.add('idle'); }
  }, 300);
 }

 function togglePlay() { AfterhoursPlayer.toggle(); }
 function toggleFs() {
  try {
   if (document.fullscreenElement) document.exitFullscreen?.();
   else (root.requestFullscreen || root.webkitRequestFullscreen)?.call(root);
  } catch {}
 }
 function doFav(pos) {
  const t = cur(); if (!t) return;
  let was = false; try { was = favorites.has(t.id); fav(t); } catch {}
  let now = was; try { now = favorites.has(t.id); } catch {}
  if (now || !was) burst(pos); paintFav();
 }
 function paintFav() { const t = cur(); let f = false; try { f = !!t && favorites.has(t.id); } catch {} if (el.fav) { el.fav.textContent = f ? '♥' : '♡'; el.fav.style.color = f ? '#ff4f87' : ''; } }
 function burst(pos) {
  const x = pos?.x ?? innerWidth / 2, y = pos?.y ?? innerHeight / 2;
  const n = reduced() ? 5 : 16;
  for (let i = 0; i < n; i++) {
    const h = document.createElement('span'); h.className = 'vd-heart'; h.textContent = '♥';
    const ang = Math.random() * Math.PI * 2, d = 70 + Math.random() * 150;
    h.style.cssText = `left:${x}px;top:${y}px;--dx:${Math.cos(ang) * d}px;--dy:${Math.sin(ang) * d - 90}px;--s:${.5 + Math.random()}; --r:${(Math.random() - .5) * 90}deg;font-size:${18 + Math.random() * 26}px`;
    root.appendChild(h); setTimeout(() => h.remove(), 1200);
  }
 }

 // ---------------------------------------------------------------- scenes
 function setScene(i, silent) {
  sceneIdx = ((i % SCENES.length) + SCENES.length) % SCENES.length;
  if (!silent) {
   if (filmOn) setFilm(false);
   autoScene = false;
   lsSet(followKey, false);
   lsSet(SCENE_KEY, sceneIdx);
  }
  if (!root) return;
  [...el.dots.children].forEach((d, k) => {
   d.classList.toggle('on', k === sceneIdx);
   d.setAttribute('aria-pressed', String(k === sceneIdx));
  });
  el.auto.setAttribute("aria-pressed", String(autoScene));
  paintFilm();
  fade = 0;
  if (!silent) { el.sname.textContent = SCENES[sceneIdx]; el.sname.classList.remove('show'); void el.sname.offsetWidth; el.sname.classList.add('show'); }
 }

 // ---------------------------------------------------------------- the music video, a choice of its own beside the scenes
 // Silent and repeated; the song's own sound goes on. A song without a video shows the scene, and the next one is looked up again.
 const FILM_KEY = 'afterhours:void-video';
 let filmOn = lsGet(FILM_KEY, false) === true, film = null, glow = null, filmOf = '', filmFor = null, filmAt = 0, filmTries = 0, filmSay = '';
 function paintFilm() {
  if (!root) return;
  root.classList.toggle('film-on', filmOn); root.classList.toggle('film', !!film?.classList.contains('in'));
  el.vid.setAttribute('aria-pressed', String(filmOn)); const say = filmOn ? filmSay : SCENES[sceneIdx]; if (el.sn.textContent !== say) el.sn.textContent = say;
 }
 function dropFilm() { const v = film; film = null; glow?.remove(); glow = null; root?.classList.remove('film-tall'); if (v) { v.pause(); v.remove(); v.removeAttribute('src'); v.load(); } }
 function setFilm(on) { filmOn = on; lsSet(FILM_KEY, on); dropFilm(); filmFor = null; filmAt = 0; filmSay = ''; if (on) filmStep(true); paintFilm(); }
 // Many films carry black bars in the picture itself. They are measured on a tiny copy while it plays, and cut away.
 const LOOK_W = 128, LOOK_H = 144; let look = null;
 function measure() {
  const v = film, S = window.AfterhoursSongVideo; if (!look || v.readyState < 2 || v.paused) return;
  if (look.n < 70 && ++look.skip % 5 === 0) try {
   look.n++; const c = look.c; c.drawImage(v, 0, 0, LOOK_W, LOOK_H); const d = c.getImageData(0, 0, LOOK_W, LOOK_H).data;
   const rows = new Float32Array(LOOK_H), cols = new Float32Array(LOOK_W);
   for (let y = 0, i = 0; y < LOOK_H; y++) for (let x = 0; x < LOOK_W; x++, i += 4) { const l = d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11; rows[y] += l / LOOK_W; cols[x] += l / LOOK_H; }
   look.ys.push(S.bars(rows)); look.xs.push(S.bars(cols));
  } catch { look = null; return; } // not allowed to read it: it stays as it is
  // one small step more than measured, because the edge of a bar is soft
  const edge = (seen, n) => { const b = S.steady(seen); return b ? b + 1 / n : 0; };
  look.x = edge(look.xs, LOOK_W); look.y = edge(look.ys, LOOK_H);
 }
 // The whole picture is always seen, as large as the screen allows. What is left of the screen glows with the same picture.
 function layFilm() {
  const v = film; if (!v?.videoWidth) return; const x = look?.x || 0, y = look?.y || 0, W = innerWidth, H = innerHeight, key = [v.videoWidth, v.videoHeight, W, H, x, y].join(); if (v._key === key) return; v._key = key;
  const f = window.AfterhoursSongVideo.fit(W, H, v.videoWidth, v.videoHeight, x, y), tall = H - f.seen.h > H * .4, mid = tall ? H * .43 : H / 2, px = n => n.toFixed(1) + 'px';
  Object.assign(v.style, { width: px(f.w), height: px(f.h), left: px((W - f.w) / 2), top: px(mid - f.h / 2), clipPath: x || y ? `inset(${(y * 100).toFixed(2)}% ${(x * 100).toFixed(2)}%)` : '' });
  root.classList.toggle('film-tall', tall); root.style.setProperty('--film', px(mid + f.seen.h / 2));
 }
 let glowAt = 0;
 function paintGlow(now) {
  const v = film; if (!glow || v.readyState < 2 || now - glowAt < 50) return; glowAt = now; const x = look?.x || 0, y = look?.y || 0, w = v.videoWidth, h = v.videoHeight;
  try { glow.getContext('2d').drawImage(v, w * x, h * y, w * (1 - 2 * x), h * (1 - 2 * y), 0, 0, glow.width, glow.height); } catch {}
 }
 function showFilm(t, url, unread) {
  const v = document.createElement('video'); film = v; if (!unread) v.crossOrigin = 'anonymous';
  const c = document.createElement('canvas'); c.width = LOOK_W; c.height = LOOK_H; look = unread ? null : { n: 0, skip: 0, ys: [], xs: [], c: c.getContext('2d', { willReadFrequently: true }) }; v.className = 'vd-clip'; v.muted = v.defaultMuted = v.loop = v.playsInline = true; v.setAttribute('playsinline', ''); v.setAttribute('aria-hidden', 'true'); v.tabIndex = -1; v.disablePictureInPicture = true; v.disableRemotePlayback = true; v.preload = 'auto';
  v.addEventListener('loadeddata', () => { if (film !== v) return; layFilm(); v.classList.add('in'); filmSay = filmOf ? 'Other video: ' + filmOf : 'Music video'; paintFilm(); });
  v.addEventListener('error', () => {
   if (film !== v) return; dropFilm(); if (!unread) return showFilm(t, url, true); // perhaps only reading it was refused
   if (!(window.AfterhoursNetwork?.offline() ?? navigator.onLine === false)) window.AfterhoursSongVideo.forget(t, filmTries > 0); // moved: looked up once more
   if (filmTries++) filmSay = 'Video not available'; else { filmFor = null; filmAt = performance.now() + 1500; }
   paintFilm();
  });
  v.src = url; glow = document.createElement('canvas'); glow.className = 'vd-glow'; glow.width = 64; glow.height = 36; el.fb.after(glow, v);
 }
 function filmStep(now) {
  if (!filmOn || !opened) return;
  const t = cur(), a = aud(), id = t?.id ?? null;
  if (filmStep.id !== id) { filmStep.id = id; dropFilm(); filmFor = null; filmTries = 0; filmSay = ''; filmAt = now ? 0 : performance.now() + 1500; paintFilm(); } // the song's sound loads first
  if (t && filmFor !== id && performance.now() >= filmAt) {
   filmFor = id; filmSay = 'Looking for the video'; paintFilm();
   const mine = () => opened && filmOn && filmFor === id && !film;
   window.AfterhoursSongVideo?.any(t).then(m => { if (!mine()) return; filmOf = m?.of || ''; if (m) showFilm(t, m.url); else { filmSay = 'No video for this song'; paintFilm(); } }, () => { if (mine()) { filmSay = 'Apple is not answering'; filmFor = null; filmAt = performance.now() + 20000; paintFilm(); } }); // no answer: asked again
  }
  if (film) { measure(); layFilm(); const run = !a.paused && !document.hidden; if (run && film.paused) film.play().catch(() => {}); else if (!run && !film.paused) film.pause(); }
 }
 // The video and its glow fill the screen, so the scene is not drawn under them.
 const filmCovers = () => !!document.querySelector('dialog.fv[open]') || !!film?.classList.contains('in');

 function compile(i) {
  if (progs[i] !== undefined) return progs[i];
  const mk = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { console.warn('[void] shader', i, gl.getShaderInfoLog(s)); gl.deleteShader(s); return null; } return s; };
  const vs = mk(gl.VERTEX_SHADER, VERT), fs = mk(gl.FRAGMENT_SHADER, HEAD + SCENE_SRC[i] + TAIL);
  if (!vs || !fs) { progs[i] = null; return null; }
  const p = gl.createProgram(); gl.attachShader(p, vs); gl.attachShader(p, fs); gl.bindAttribLocation(p, 0, 'a'); gl.linkProgram(p);
  gl.deleteShader(vs); gl.deleteShader(fs);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { console.warn('[void] link', gl.getProgramInfoLog(p)); gl.deleteProgram(p); progs[i] = null; return null; }
  const u = {}; ['uRes', 'uT', 'uBass', 'uMid', 'uTreble', 'uEnergy', 'uBeat', 'uHue', 'uProg', 'uPhase', 'uSeg', 'uFade', 'uFlash', 'uSpec'].forEach(n => { u[n] = gl.getUniformLocation(p, n); });
  uni[i] = u; progs[i] = p; return p;
 }

 function initGL() {
  cv = document.createElement('canvas');
  root.insertBefore(cv, root.firstChild);
  gl = null;
  try { gl = cv.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: false }) || cv.getContext('experimental-webgl'); } catch {}
  if (!gl) { noGL = true; cv.remove(); cv = null; el.fb.hidden = false; return; }
  noGL = false; el.fb.hidden = true;
  cv.addEventListener('webglcontextlost', e => { e.preventDefault(); lostCtx = true; progs = []; uni = []; });
  cv.addEventListener('webglcontextrestored', () => { lostCtx = false; setupGL(); });
  setupGL();
 }
 function setupGL() {
  progs = []; uni = [];
  quad = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  specTex = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, specTex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, 64, 1, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, spec64);
  resize(true);
 }
 function releaseGL() {
  try {
   if (gl) {
    progs.forEach(p => p && gl.deleteProgram(p));
    if (quad) gl.deleteBuffer(quad); if (specTex) gl.deleteTexture(specTex);
    gl.getExtension('WEBGL_lose_context')?.loseContext();
   }
  } catch {}
  progs = []; uni = []; gl = null; quad = specTex = null;
  cv?.remove(); cv = null;
 }
 function resize(force) {
  if (!cv) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 1.5) * scale;
  const w = Math.max(2, Math.round(innerWidth * dpr)), h = Math.max(2, Math.round(innerHeight * dpr));
  if (force || cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
 }

 // ---------------------------------------------------------------- signals
 let synthLast = 0;
 function synth() {
  const a = aud(), play = !a.paused, t = a.currentTime || performance.now() / 1000;
  const ph = (t * 2) % 1;
  const pulse = play ? Math.exp(-ph * 5) : 0;
  const beat = play && ph < synthLast; synthLast = ph;
  const spectrum = new Uint8Array(1024);
  if (play) for (let i = 0; i < 1024; i++) spectrum[i] = clamp(.55 * Math.exp(-i / 160) * (.6 + .4 * Math.sin(t * 3 + i * .05)) + .4 * pulse * Math.exp(-i / 40)) * 255;
  return { bass: play ? .35 + .5 * pulse : 0, mid: play ? .35 + .2 * Math.sin(t * 1.7) : 0, treble: play ? .25 + .15 * Math.sin(t * 5) : 0, energy: play ? .5 + .2 * pulse : 0, beatPulse: pulse, beat, bpm: 120, spectrum };
 }
 let hueTarget = 200;
 function signals(dt) {
  let f = null;
  try { f = window.AfterhoursSonic?.frame?.(); } catch {}
  if (!f) f = synth();
  sig.bass = f.bass || 0; sig.mid = f.mid || 0; sig.treble = f.treble || 0; sig.energy = f.energy || 0;
  sig.beatPulse = f.beatPulse || 0;
  const t = cur();
  let bpm = f.bpm; if (!bpm) { try { bpm = window.AfterhoursSonic?.features?.(t)?.bpm; } catch {} } sig.bpm = bpm || 120;
  // spectrum -> 64 log-ish bins
  const sp = f.spectrum, L = sp?.length || 0;
  for (let i = 0; i < 64; i++) {
   let v = 0;
   if (L) {
    const lo = Math.floor(Math.pow(i / 64, 2.2) * .6 * L), hi = Math.max(lo + 1, Math.floor(Math.pow((i + 1) / 64, 2.2) * .6 * L));
    let s = 0; for (let k = lo; k < hi; k++) s += sp[k]; v = s / (hi - lo) / 255;
    v = Math.min(1, v * (1 + i / 40));
   }
   smooth[i] += (v - smooth[i]) * (v > smooth[i] ? .6 : .15);
   spec64[i] = Math.round(clamp(smooth[i]) * 255);
  }
  // hue eased
  try { const h = window.AfterhoursSonic?.hue?.(t); if (typeof h === 'number') hueTarget = h; else hueTarget = hashHue(t); } catch { hueTarget = hashHue(t); }
  let d = ((hueTarget - hueCur + 540) % 360) - 180; hueCur = (hueCur + d * Math.min(1, dt * 2.2) + 360) % 360;
  // beat -> kaleido segments
  const pulse = sig.beatPulse, now = performance.now();
  if ((f.beat || (pulse > .9 && wasPulse <= .9)) && now - lastBeat > 380) { lastBeat = now; segI = (segI + 1 + (Math.random() * 3 | 0)) % SEGS.length; }
  wasPulse = pulse;
  const rm = reduced();
  phase += dt * (.5 + sig.bpm / 120 + sig.energy * 1.5) * (rm ? .3 : 1);
 }
 function hashHue(t) { let h = 0; const s = (t?.title || '') + (t?.artist || ''); for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 360; return h; }

 // ---------------------------------------------------------------- draw
 function draw(dt) {
  if (!gl || lostCtx) return;
  const p = compile(sceneIdx);
  if (!p) { setScene(sceneIdx + 1, true); return; }
  const u = uni[sceneIdx], rm = reduced();
  gl.useProgram(p);
  gl.viewport(0, 0, cv.width, cv.height);
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, specTex);
  gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 64, 1, gl.LUMINANCE, gl.UNSIGNED_BYTE, spec64);
  tAcc += dt * (rm ? .35 : 1);
  fade = Math.min(1, fade + dt * 2.2);
  const a = aud();
  gl.uniform2f(u.uRes, cv.width, cv.height);
  gl.uniform1f(u.uT, tAcc % 3600);
  gl.uniform1f(u.uBass, sig.bass); gl.uniform1f(u.uMid, sig.mid); gl.uniform1f(u.uTreble, sig.treble); gl.uniform1f(u.uEnergy, sig.energy);
  gl.uniform1f(u.uBeat, rm ? sig.beatPulse * .25 : sig.beatPulse);
  gl.uniform1f(u.uHue, hueCur);
  gl.uniform1f(u.uProg, a.duration ? a.currentTime / a.duration : 0);
  gl.uniform1f(u.uPhase, phase % 5000);
  gl.uniform1f(u.uSeg, SEGS[segI]);
  gl.uniform1f(u.uFade, fade * fade * (3 - 2 * fade));
  gl.uniform1f(u.uFlash, rm ? 0 : 1);
  gl.uniform1i(u.uSpec, 0);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
 }

 // adaptive resolution
 let slowFrames = 0, fastFrames = 0;
 function perf(ms) {
  if (ms > 100) return;
  if (ms > 22) { slowFrames++; fastFrames = 0; if (slowFrames >= 5 && scale > .5) { scale = Math.max(.5, scale * .8); slowFrames = 0; resize(true); } }
  else { slowFrames = 0; }
 }

 // ---------------------------------------------------------------- HUD update
 function updateTrack() {
  const t = cur(), id = t?.id ?? null;
  if (id === lastTid && el.title.textContent) return;
  lastTid = id;
  el.yt.hidden = !window.AfterhoursFullVideo?.able(t);
  el.title.textContent = t?.title || 'Nothing playing';
  el.artist.textContent = t ? [t.artist, t.album].filter(Boolean).join(' · ') : 'Press play to begin';
  el.title.style.animation = 'none'; void el.title.offsetWidth; el.title.style.animation = '';
  let f = null; try { f = window.AfterhoursSonic?.features?.(t); } catch {}
  const chips = [];
  let real = false; try { real = !!f && (window.AfterhoursSonic?.isReal ? !!window.AfterhoursSonic.isReal(t) : f.estimated === false); } catch {}
  if (autoScene && real && Number.isFinite(f?.energy)) {
   const next = songScene(f);
   if (sceneIdx !== next) setScene(next, true);
  }
  el.auto.title = autoScene && !(real && Number.isFinite(f?.energy))
   ? 'Waiting for audio analysis' : 'Follow measured song energy and tempo';
  if (real && f?.bpm) chips.push(Math.round(f.bpm) + ' BPM');
  if (real && f?.key && f.keyConfident !== false) chips.push(f.key + (f.mode === 'minor' ? 'm' : '') + (f.camelot ? ' · ' + f.camelot : ''));
  if (t?.quality) chips.push(t.quality);
  el.chips.innerHTML = chips.map(c => '<span class="vd-chip">' + esc2(c) + '</span>').join('');
  paintFav();
  lyricIdxPrev = -2; clearLyrics();
 }
 function paintRom() {
  if (!el.rom) return; let st = null; try { st = window.AfterhoursLyrics?.state?.(); } catch {}
  el.rom.hidden = !st?.script; if (!st?.script) return;
  el.rom.textContent = st.roman ? 'अ' : 'Aa'; if (/Punjabi/.test(st.script) && st.roman) el.rom.textContent = 'ੳ';
  el.rom.title = st.roman ? 'Show in ' + st.script + ' script' : 'Show in English letters';
  el.rom.classList.toggle('on', !!st.roman); el.rom.setAttribute('aria-pressed', String(!!st.roman));
 }
 window.addEventListener('afterhours:lyrics', () => { if (!opened) return; paintRom(); lyricKey = ''; lyricIdxPrev = -2; lysFor = null; });
 function clearLyrics() { el.ly.replaceChildren(); curLy = null; nxEl = null; }
 const JUNK = /^(no sung lyrics|import an lrc|sample synchronized|original instrumental)/i;
 let nxEl = null, lysFor = null, lysTouched = 0;
 function lysPref() { try { return localStorage.getItem('afterhours:void-lyrics') === '1'; } catch { return false; } }
 function seekLine(t) { if (!Number.isFinite(t)) return; AfterhoursPlayer.seek(t); lyricKey = ''; AfterhoursPlayer.resume(); showHud(); }
 function setNext(L, idx) {
  let n = null; for (let j = idx + 1; L && j < L.length && j <= idx + 3; j++) { const x = L[j].text?.trim(); if (x && x !== '♪') { n = L[j]; break; } }
  const ok = n && !JUNK.test(n.text.trim());
  if (!nxEl || !nxEl.isConnected) { nxEl = document.createElement('div'); nxEl.className = 'vd-nx'; el.ly.appendChild(nxEl); }
  nxEl.textContent = ok ? n.text.trim() : ''; if (ok) { nxEl.dataset.t = n.time; nxEl.title = 'Show all lyrics'; } else delete nxEl.dataset.t;
 }
 function toggleLys(force) {
  const on = force ?? el.lys.hidden; el.lys.hidden = !on; root.classList.toggle('lys-open', on);
  el.lyb.classList.toggle('on', on); el.lyb.setAttribute('aria-pressed', String(on));
  try { localStorage.setItem('afterhours:void-lyrics', on ? '1' : '0'); } catch {}
  if (on) { lysFor = null; lysTouched = 0; let L; try { L = typeof lyricLines !== 'undefined' ? lyricLines : null; } catch { L = null; } syncLys(L, lyricIndex(), true); }
 }
 function syncLys(L, idx, jump) {
  if (!el.lys || el.lys.hidden) return;
  const usable = L?.length && !(L.length < 6 && L.every(l => JUNK.test(l.text.trim())));
  if (lysFor !== L) {
   lysFor = L;
   el.lys.innerHTML = usable ? '<div class="vd-lyp"></div>' + L.map((l, i) => '<button type="button" data-i="' + i + '" data-t="' + l.time + '">' + esc2(l.text) + '</button>').join('') + '<div class="vd-lyp"></div>' : '<p>No synced lyrics for this track.</p>';
   jump = true;
  }
  if (!usable) return;
  el.lys.querySelectorAll('button').forEach((b, j) => { b.classList.toggle('now', j === idx); b.classList.toggle('past', j < idx); });
  if (!jump && performance.now() - lysTouched < 4000) return; // user is browsing; follow again shortly after
  const b = el.lys.querySelector('[data-i="' + Math.max(idx, 0) + '"]');
  if (b) el.lys.scrollTo({ top: b.offsetTop - el.lys.clientHeight * .4, behavior: jump || reduced() ? 'auto' : 'smooth' });
 }
 function lyricIndex() {
  let L; try { L = typeof lyricLines !== 'undefined' ? lyricLines : null; } catch { L = null; }
  if (!L?.length) return -1;
  const t = aud().currentTime; let k = -1;
  for (let i = 0; i < L.length; i++) { if (L[i].time <= t + .05) k = i; else break; }
  return k;
 }
 function updateLyrics() {
  let L; try { L = typeof lyricLines !== 'undefined' ? lyricLines : null; } catch { L = null; }
  const idx = lyricIndex(), key = (L?.length || 0) + ':' + idx + ':' + (lastTid ?? '');
  if (key === lyricKey) return; lyricKey = key;
  syncLys(L, idx);
  if (idx === lyricIdxPrev) return; lyricIdxPrev = idx;
  if (curLy) { const o = curLy; o.classList.add('out'); setTimeout(() => o.remove(), 950); curLy = null; }
  setNext(L, idx);
  if (idx < 0 || !L?.[idx]?.text?.trim() || /^(no sung lyrics|import an lrc|sample synchronized|original instrumental)/i.test(L[idx].text.trim())) return;
  const d = document.createElement('div'); d.className = 'vd-ln'; d.dataset.t = L[idx].time; d.title = 'Show all lyrics';
  const words = L[idx].text.trim().split(/\s+/);
  const rm = reduced();
  words.forEach((w, i) => { const s = document.createElement('span'); s.className = 'vd-w'; s.textContent = w + (i < words.length - 1 ? ' ' : ''); s.style.setProperty('--d', rm ? '0s' : Math.min(i * 70, 1200) + 'ms'); d.appendChild(s); });
  el.ly.appendChild(d); curLy = d;
 }
 let hudAcc = 0;
 function updateHud(dt) {
  const a = aud();
  updateTrack();
  updateLyrics();
  root.style.setProperty('--ca', (1 + sig.beatPulse * (reduced() ? 0 : 3.5)).toFixed(2));
  root.style.setProperty('--vh', Math.round(hueCur));
  el.ly.style.transform = 'translateY(-50%) scale(' + (1 + sig.beatPulse * (reduced() ? 0 : .045)).toFixed(4) + ')';
  hudAcc += dt; if (hudAcc < .1) return; hudAcc = 0;
  filmStep();
  const d = a.duration || cur()?.duration || 0;
  el.bar.style.width = (d ? clamp(a.currentTime / d) * 100 : 0) + '%';
  el.t0.textContent = fmt(a.currentTime); el.t1.textContent = fmt(d);
  el.seek.setAttribute('aria-valuenow', Math.round(d ? a.currentTime / d * 100 : 0));
  const pl = a.paused ? '▶' : '❚❚'; if (el.pp.textContent !== pl) el.pp.textContent = pl;
 }

 // ---------------------------------------------------------------- loop
 function loop(now) {
  raf = requestAnimationFrame(loop);
  const ms = now - (last || now); last = now;
  const dt = Math.min(ms / 1000, .1);
  perf(ms);
  resize();
  signals(dt);
  if (film) paintGlow(now);
  if (noGL) root.style.setProperty('--vh', Math.round(hueCur)); else if (!filmCovers()) draw(dt);
  updateHud(dt);
 }
 function start() { if (!raf && opened) { last = 0; raf = requestAnimationFrame(loop); } }
 function stop() { cancelAnimationFrame(raf); raf = 0; }
 function onVis() { if (document.hidden) { stop(); film?.pause(); } else start(); }

 // ---------------------------------------------------------------- open/close
 function onKey(e) {
  if (!opened || document.querySelector('dialog.fv[open]')) return;
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (typing(e) && e.target.closest?.('.vd') == null) return;
  const k = e.key; let h = true;
  showHud();
  if (k === 'Escape') close();
  else if (k === ' ' || k === 'Spacebar') togglePlay();
  else if (k === 'ArrowRight') { try { next(); } catch {} }
  else if (k === 'ArrowLeft') { try { previous(); } catch {} }
  else if (k === 'ArrowUp') setScene(sceneIdx + 1);
  else if (k === 'ArrowDown') setScene(sceneIdx - 1);
  else if (k === 'f' || k === 'F') toggleFs();
  else if (k === 'v' || k === 'V') close();
  else if (k === 'l' || k === 'L') doFav(null);
  else if (k === 'y' || k === 'Y') toggleLys();
  else h = false;
  if (h) { e.preventDefault(); e.stopPropagation(); }
 }
 function open() {
  if (opened) return;
  injectCss();
  opened = true; lostCtx = false; scale = 1; fade = 0; lyricKey = ''; lastTid = undefined;
  buildDom();
  initGL();
  setScene(sceneIdx, true);
  updateTrack();
  if (!filmOn) { el.sname.textContent = SCENES[sceneIdx]; el.sname.classList.add('show'); }
  try { window.AfterhoursHub?.pushOverlay(root, () => { if (opened) close(); }); } catch {}
  requestAnimationFrame(() => root.classList.add('on'));
  document.addEventListener('keydown', onKey, true);
  document.addEventListener('visibilitychange', onVis);
  window.addEventListener('resize', onResize);
  showHud(); start();
  root.setAttribute('tabindex', '-1'); try { root.focus({ preventScroll: true }); } catch {}
 }
 function onResize() { resize(true); }
 function close() {
  if (!opened) return;
  opened = false; stop();
  clearTimeout(hudTimer); clearTimeout(tapTimer);
  document.removeEventListener('keydown', onKey, true);
  document.removeEventListener('visibilitychange', onVis);
  window.removeEventListener('resize', onResize);
  try { if (document.fullscreenElement) document.exitFullscreen?.(); } catch {}
  dropFilm(); filmFor = null; filmStep.id = undefined;
  const r = root; root = null;
  releaseGL();
  try { window.AfterhoursHub?.popOverlay(r); } catch {}
  r.classList.remove('on'); setTimeout(() => r.remove(), 450);
  curLy = null;
 }

 // ---------------------------------------------------------------- entry points
 function addButton() {
  const art = document.getElementById('nowArt'); if (!art) return;
  const ensure = () => {
   if (art.querySelector('.vd-open')) return;
   const b = document.createElement('button'); b.className = 'vd-open'; b.type = 'button'; b.textContent = '◉'; b.title = 'Open The Void (V)'; b.setAttribute('aria-label', 'Open The Void');
   b.onclick = e => { e.stopPropagation(); open(); };
   art.appendChild(b);
  };
  ensure();
  new MutationObserver(ensure).observe(art, { childList: true });
 }
 function init() {
  injectCss(); addButton();
  try { window.AfterhoursSonic?.on?.('features', () => { if (opened) lastTid = undefined; }); } catch {}
  document.addEventListener('keydown', e => {
   if (opened || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
   if ((e.key === 'v' || e.key === 'V') && !typing(e) && !document.querySelector('dialog[open]') && !document.documentElement.classList.contains('hub-overlay-open')) { e.preventDefault(); open(); }
  });
 }
 window.AfterhoursVoid = { open, close };
 try { window.AfterhoursHub?.register({ id: 'void', label: 'The Void', icon: '◉', hint: 'Immersive visuals', order: 10, open }); } catch {}
 if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
