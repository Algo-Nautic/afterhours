// Karaoke in real Chromium with made-up songs. Usage: node tests/e2e/karaoke.e2e.mjs [name filter]
// The model tests need a Mac (its voice) and take the graphics chip one at a time. The others hide it, and so test the basic filter.
// The iPhone tests use the iPhone code path in Chromium; they do not prove how Safari behaves.
import assert from 'node:assert';import path from 'node:path';
import {buildVault,remains,startRig,launch,open,sleep} from './rig.mjs';
const MAC=process.platform==='darwin',vault=buildVault({long:1,short:6,longSeconds:20,sung:3,voiced:MAC?3:0,voicedSeconds:100});
const IPHONE={userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1',viewport:{width:375,height:780}};
const play=(p,t)=>p.evaluate(t=>{const x=T.byTitle(t);return T.start(x.id,()=>playTrack(x))},t);
const reach=(p,s)=>p.waitForFunction(s=>AfterhoursKaraoke.state().state===s,s,{timeout:15000});
// Loudness in dB of the three tones in what reaches the speakers (live). The meter mixes both channels into one, so a tone on one side
// reads 6 dB less than the same tone in the middle: taken off the voice again.
const listen=p=>p.evaluate(()=>{const c=AudioNode.prototype.connect;window.__an=new Map();AudioNode.prototype.connect=function(d,...x){if(d instanceof AudioDestinationNode){let n=__an.get(this);if(!n){n=this.context.createAnalyser();n.fftSize=16384;n.smoothingTimeConstant=0;__an.set(this,n)}c.call(this,n);window.__last=n}return c.call(this,d,...x)}});
const live=async p=>{await sleep(900);return p.evaluate(()=>{const n=__last,f=new Float32Array(n.frequencyBinCount);n.getFloatFrequencyData(f);const at=h=>{const k=Math.round(h*n.fftSize/n.context.sampleRate);return Math.max(...f.slice(k-3,k+4))};return {voice:at(440)-6,left:at(620),right:at(930)}})};
// The same for the file the player is on (iPhone path), one second in from where it is.
const file=p=>p.evaluate(async()=>{const b=await new OfflineAudioContext(2,1,44100).decodeAudioData(await (await fetch(audio.currentSrc)).arrayBuffer()),o=44100*5,n=44100;const at=(c,h)=>{const d=b.getChannelData(c);let x=0,y=0;for(let i=0;i<n;i++){x+=d[o+i]*Math.cos(2*Math.PI*h*i/n);y+=d[o+i]*Math.sin(2*Math.PI*h*i/n)}return 20*Math.log10(2*Math.hypot(x,y)/n+1e-9)};return {voice:at(0,440),left:at(0,620),right:at(1,930),seconds:b.duration}});
const gone=(x,w)=>{assert(x.voice<x.left-25,w+': the voice is still there '+JSON.stringify(x));assert(Math.abs(x.left-x.right)<3,w+JSON.stringify(x))},there=(x,w)=>assert(x.voice>x.left-3,w+': the voice is missing '+JSON.stringify(x));
const shot=async(p,n)=>{if(process.env.SHOTS)await p.screenshot({path:path.join(process.env.SHOTS,n+'.png')})};
const words=p=>p.evaluate(()=>{for(const t of tracks)if(t.vault)t.lyrics=['Walking by the river','When the summer sun was high','Sing it back to me tonight','Sing it back to me'].map((w,i)=>'[00:0'+(i*2)+'.50]'+w).join('\n')});
// What the copy the player is on keeps of the voice and of the band, in dB (0: all of it), from what each really was.
const kept=async(p,a=2,z=56)=>{const s=await p.evaluate(async()=>{const u=new Uint8Array(await (await fetch(audio.currentSrc)).arrayBuffer());let s='';for(let i=0;i<u.length;i+=32766)s+=btoa(String.fromCharCode(...u.subarray(i,i+32766)));return s}),b=Buffer.from(s,'base64');return remains(vault,b,a,z)};
const clean=(x,w)=>{assert(x.voice<-18,w+': voice left '+JSON.stringify(x));assert(Math.abs(x.band)<1.5,w+': the music changed '+JSON.stringify(x))};
const whole=(p,t)=>p.waitForFunction(t=>current?.title===t&&AfterhoursKaraoke.state().copy&&AfterhoursKaraoke.state().whole&&!audio.paused,t,{timeout:90000});
const network=async(p,phone)=>{
 await words(p);await play(p,'Voiced 0');await p.evaluate(()=>{queue=[T.byTitle('Voiced 1').id];audio.currentTime=20});await sleep(500);const t0=Date.now();await p.evaluate(()=>AfterhoursKaraoke.toggle());
 await p.waitForFunction(()=>AfterhoursKaraoke.state().copy,null,{timeout:60000});const first=Date.now()-t0,at=await p.evaluate(()=>audio.currentTime);assert(Math.abs(at-20.5-first/1000)<2,'same place: '+at+' after '+first+' ms');
 await whole(p,'Voiced 0');const all=Date.now()-t0,x=await kept(p);clean(x,'whole song');assert(Math.abs(x.seconds-100)<.05);assert(await p.evaluate(()=>{audio.currentTime=3;return !audio.paused}));await shot(p,phone?'model-phone':'model-desktop');
 await p.fill('.kara-bar input','50');await sleep(1500);const h=await kept(p);assert(Math.abs(h.voice+6)<1.5,'half a singer '+JSON.stringify(h));await p.fill('.kara-bar input','0');await sleep(1500);clean(await kept(p),'no singer again');
 // the next song is ready ahead and never sounds with its singer in it
 await p.waitForFunction(()=>AfterhoursKaraoke.state().next,null,{timeout:90000});await p.evaluate(()=>{window.__plain=0;audio.addEventListener('playing',()=>{if(!AfterhoursKaraoke.state().copy)__plain++});next()});await whole(p,'Voiced 1');clean(await kept(p),'next song');assert.equal(await p.evaluate(()=>__plain),0,'the next song began with its singer');
 await p.click('#lyricsPage .kara-btn');await p.waitForFunction(()=>!AfterhoursKaraoke.state().copy&&!audio.paused&&audio.readyState>=3);const t1=Date.now();await p.click('#lyricsPage .kara-btn');await p.waitForFunction(()=>AfterhoursKaraoke.state().copy);assert(Date.now()-t1<2000,'on again at once');
 console.log('     first '+first+' ms, all 100 s '+all+' ms, kept '+JSON.stringify(x))};
const tests={
 ...(MAC?{async 'model: every voice goes, the band stays, the next song starts without'(p){await network(p)},
 async 'model: seeking, skipping about and pausing'(p){await play(p,'Voiced 0');await p.evaluate(()=>{AfterhoursKaraoke.set(true);audio.currentTime=45});await whole(p,'Voiced 0');assert(await p.evaluate(()=>audio.currentTime>44&&current.title==='Voiced 0'));
  await p.evaluate(async()=>{for(const n of ['Voiced 1','Voiced 2','Voiced 0','Voiced 2']){playTrack(T.byTitle(n));await new Promise(r=>setTimeout(r,400))}});await whole(p,'Voiced 2');clean(await kept(p),'after skipping');
  await p.evaluate(()=>{audio.pause();AfterhoursKaraoke.set(false)});await p.waitForFunction(()=>!AfterhoursKaraoke.state().copy);assert(await p.evaluate(()=>audio.paused),'paused stays paused')},
 async 'model: fails while hidden, goes on when the page is back'(p){await play(p,'Voiced 0');await p.evaluate(()=>{const W=Worker;window.Worker=function(u){if(window.__broken&&/karaoke-model/.test(u)){const w={postMessage(m){if(m.L)setTimeout(()=>w.onmessage({data:{error:'lost'}}),50)},terminate(){}};return w}return new W(u)};window.__broken=true;window.__hidden=true;Object.defineProperty(document,'hidden',{configurable:true,get:()=>__hidden});AfterhoursKaraoke.set(true)});
  await reach(p,'failed');assert(await p.evaluate(()=>!audio.paused),'the song plays on');await p.evaluate(()=>{__broken=__hidden=false;document.dispatchEvent(new Event('visibilitychange'))});await whole(p,'Voiced 0');clean(await kept(p),'back')}}:{}),
 async 'live: the voice goes, the band stays, and off brings it back'(p){
  await words(p);await listen(p);await play(p,'Sung 0');await p.evaluate(()=>AfterhoursSonic.graph(true));await p.evaluate(()=>AfterhoursSonic.setInsert(null,null));there(await live(p),'before');
  await p.evaluate(()=>AfterhoursKaraoke.toggle());await reach(p,'basic');gone(await live(p),'karaoke');assert(await p.evaluate(()=>!audio.paused&&document.getElementById('lyricsPage').classList.contains('open')));await shot(p,'desktop');
  await p.fill('.kara-bar input','50');const h=await live(p);assert(Math.abs(h.voice-h.left+4)<2,'half a singer '+JSON.stringify(h));await p.fill('.kara-bar input','0');
  await p.evaluate(()=>AfterhoursFX.apply('Bass Boost'));gone(await live(p),'with an effect');await p.evaluate(()=>AfterhoursFX.off());gone(await live(p),'effect off again');
  await play(p,'Sung 1');gone(await live(p),'next song');await p.click('#lyricsPage .kara-btn');there(await live(p),'off');assert(await p.evaluate(()=>!audio.paused&&!AfterhoursSonic.inserted()));},
 async 'live: a mono song plays normally and says so, the next song is cut again'(p){
  await play(p,'Long 00');await p.evaluate(()=>AfterhoursKaraoke.toggle());await reach(p,'mono');assert.match(await p.textContent('.kara-bar span'),/Mono/);await play(p,'Sung 0');await sleep(300);assert.equal(await p.evaluate(()=>AfterhoursKaraoke.state().state),'basic');},
 async 'live: works with live analysis off, without turning it on'(p){
  await p.evaluate(()=>AfterhoursSonic.setLive(false));await p.reload();await p.waitForFunction(()=>window.AfterhoursKaraoke&&tracks.some(t=>t.vault));await p.evaluate(()=>{const t=tracks.find(t=>t.title==='Sung 0');playTrack(t)});await p.waitForFunction(()=>audio.currentTime>.2);
  await p.evaluate(()=>AfterhoursKaraoke.set(true));await reach(p,'basic');assert.equal(await p.evaluate(()=>AfterhoursSonic.live()),false);},
 async 'live: quick on and off ends off'(p){await play(p,'Sung 0');await p.evaluate(()=>{for(let i=0;i<7;i++)AfterhoursKaraoke.set(i%2===0);AfterhoursKaraoke.set(false)});await sleep(600);assert.deepEqual(await p.evaluate(()=>[AfterhoursSonic.inserted(),AfterhoursKaraoke.state().state,audio.paused]),[false,'off',false]);},
 async 'iphone: a GPU-capable phone uses one stereo filter and releases it on cancel'(p){
  await play(p,'Sung 0');
  await p.evaluate(()=>{
   window.probes=window.active=window.peak=0;
   Object.defineProperty(navigator,'gpu',{value:{requestAdapter(){probes++;return {}}}});
   const Base=Worker;
   window.Worker=class extends Base {
    constructor(u,...args){super(u,...args);if(/karaoke-dsp/.test(u)){this.dsp=true;peak=Math.max(peak,++active)}}
    terminate(){if(this.dsp)active--;super.terminate()}
   };
   AfterhoursKaraoke.set(true);
  });
  await reach(p,'basic');gone(await file(p),'phone filter');
  assert.deepEqual(await p.evaluate(()=>[probes,peak,active,AfterhoursKaraoke.state().full]),[0,1,0,false]);
  await p.evaluate(()=>AfterhoursKaraoke.set(false));await p.waitForFunction(()=>!AfterhoursKaraoke.state().copy&&!audio.paused);
  await p.evaluate(()=>{AfterhoursKaraoke.set(true);AfterhoursKaraoke.set(false)});await sleep(500);
  assert.deepEqual(await p.evaluate(()=>[active,AfterhoursKaraoke.state().state,audio.paused]),[0,'off',false]);
 },
 async 'iphone: moves to a voice-free copy at the same place, for the next song too, and back'(p){
  await words(p);await play(p,'Sung 0');await p.evaluate(()=>{queue=[T.byTitle('Sung 1').id];audio.currentTime=4});await sleep(500);
  const jump=await p.evaluate(async()=>{const t0=performance.now(),c0=audio.currentTime;AfterhoursKaraoke.toggle();await T.until(()=>AfterhoursKaraoke.state().copy&&audio.readyState>=3&&!audio.paused&&!audio.seeking);return audio.currentTime-c0-(performance.now()-t0)/1000});assert(Math.abs(jump)<.8,'moved in time by '+jump);
  const x=await file(p);gone(x,'copy');assert(Math.abs(x.seconds-30)<.05);assert(await p.evaluate(()=>!AfterhoursSonic.graph()),'no Web Audio on iPhone');await shot(p,'phone');
  assert(await p.evaluate(()=>[...document.querySelectorAll('.lyr-head button:not([hidden])')].every(b=>b.getBoundingClientRect().right<=innerWidth)&&document.documentElement.scrollWidth<=innerWidth),'fits the phone');
  await sleep(1500);await p.evaluate(()=>next());await p.waitForFunction(()=>current?.title==='Sung 1'&&AfterhoursKaraoke.state().copy&&!audio.paused&&audio.currentTime>.2,null,{timeout:15000});gone(await file(p),'next song');
  await p.click('#lyricsPage .kara-btn');await p.waitForFunction(()=>!AfterhoursKaraoke.state().copy&&!audio.paused&&audio.readyState>=3);there(await file(p),'off');},
 async 'iphone: paused stays paused, mono is left alone, skipping never plays the wrong song'(p){
  await play(p,'Sung 0');await p.evaluate(()=>{audio.pause();AfterhoursKaraoke.set(true)});await reach(p,'basic');await sleep(300);assert(await p.evaluate(()=>audio.paused));
  await play(p,'Long 00');await reach(p,'mono');assert(await p.evaluate(()=>!audio.paused&&!AfterhoursKaraoke.state().copy));
  await p.evaluate(async()=>{for(const n of ['Sung 0','Sung 1','Sung 2']){playTrack(T.byTitle(n));await new Promise(r=>setTimeout(r,120))}});await p.waitForFunction(()=>current?.title==='Sung 2'&&AfterhoursKaraoke.state().copy&&audio.currentTime>.2,null,{timeout:15000});gone(await file(p),'after skipping');},
 async 'iphone: skipping with the phone locked never brings the old song back'(p,rig,b){
  await b.ctx.addInitScript(()=>{window.__h={};navigator.mediaSession.setActionHandler=(x,h)=>{__h[x]=h}});await p.close();p=await open(b.ctx,rig,{unlock:false});await p.waitForFunction(()=>window.T&&window.AfterhoursKaraoke&&tracks.some(t=>t.vault));
  await play(p,'Sung 0');await p.evaluate(()=>AfterhoursKaraoke.set(true));await reach(p,'basic');await sleep(500);
  const r=await p.evaluate(async()=>{const t=tracks.find(t=>t.vault&&t.id!==current.id&&!AfterhoursVault.heldNow(t.vault)),hold=!t;histBack=[t.id];audio.currentTime=1;await T.until(()=>!audio.seeking);
   Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});document.dispatchEvent(new Event('visibilitychange'));
   let back=0,clip=0;const old=current.id,seen=e=>{if(!AfterhoursSkip.loading()||current?.id!==old)return;if(AfterhoursBackground.state().silent)clip++;else if(clip&&!audio.paused)back++};for(const n of ['playing','timeupdate'])audio.addEventListener(n,seen);
   __h.previoustrack({});await T.until(()=>current?.id===t.id&&!audio.paused&&audio.currentTime>.3,15000);return {held:hold,clip,back,loop:audio.loop}});
  assert.equal(r.held,false,'the test needs a song that is not in memory');assert(r.clip>0,'the silent clip played '+JSON.stringify(r));assert.equal(r.back,0,'the old song came back '+JSON.stringify(r));assert.equal(r.loop,false)},
 async 'desktop: a visible button beside the player starts it'(p){
  await p.setViewportSize({width:1280,height:860});await play(p,'Sung 0');assert(await p.isVisible('.kara-side'));await p.click('.kara-side');await reach(p,'basic');assert.equal(await p.getAttribute('.kara-side','aria-pressed'),'true')},
 async 'iphone: the Now Playing button starts it'(p){
  await play(p,'Sung 0');await p.evaluate(()=>document.getElementById('mobileNow')?.click());await sleep(600);await p.click('#lkMore');await p.locator('.expanded-actions [data-karaoke]').scrollIntoViewIfNeeded();await shot(p,'phone-now');await p.click('.expanded-actions [data-karaoke]');await reach(p,'basic');assert(await p.evaluate(()=>document.getElementById('lyricsPage').classList.contains('open')));}
};
const all=Object.entries(tests).filter(([n])=>!process.argv[2]||n.includes(process.argv[2])),total=all.length,heavy=all.filter(([n])=>n.includes('model')),light=all.filter(([n])=>!n.includes('model'));let bad=0;
const lane=async todo=>{while(todo.length){const [name,fn]=todo.shift(),rig=await startRig({vault,net:{ttfb:100,mbps:80}}),b=await launch(rig,{context:name.startsWith('iphone')?IPHONE:undefined});
 try{const net=name.includes('model');if(!net)await b.ctx.addInitScript(()=>Object.defineProperty(Navigator.prototype,'gpu',{configurable:true,get:()=>undefined}));const p=await open(b.ctx,rig),most=net?200:50;await Promise.race([fn(p,rig,b),sleep(most*1000).then(()=>{throw Error('test took over '+most+' s')})]);assert.deepEqual(p.errors,[],'page errors');console.log('ok   '+name);}catch(e){bad++;console.log('FAIL '+name+'\n     '+String(e.stack||e).slice(0,900));}finally{await b.close();rig.stop();}}};
await Promise.all([lane(light),lane(light),lane(light)]);await lane(heavy);console.log(bad?bad+' failed':total+' karaoke checks passed');process.exit(bad?1:0);
