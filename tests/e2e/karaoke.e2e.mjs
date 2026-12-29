// Karaoke in real Chromium with made-up songs. Usage: node tests/e2e/karaoke.e2e.mjs [name filter]
// The iPhone tests use the iPhone code path in Chromium; they do not prove how Safari behaves.
import assert from 'node:assert';import path from 'node:path';
import {buildVault,startRig,launch,open,sleep} from './rig.mjs';
const vault=buildVault({long:1,short:6,longSeconds:20,sung:3});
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
const tests={
 async 'live: the voice goes, the band stays, and off brings it back'(p){
  await words(p);await listen(p);await play(p,'Sung 0');await p.evaluate(()=>AfterhoursSonic.graph(true));await p.evaluate(()=>AfterhoursSonic.setInsert(null,null));there(await live(p),'before');
  await p.evaluate(()=>AfterhoursKaraoke.toggle());await reach(p,'on');gone(await live(p),'karaoke');assert(await p.evaluate(()=>!audio.paused&&document.getElementById('lyricsPage').classList.contains('open')));await shot(p,'desktop');
  await p.fill('.kara-bar input','50');const h=await live(p);assert(Math.abs(h.voice-h.left+4)<2,'half a singer '+JSON.stringify(h));await p.fill('.kara-bar input','0');
  await p.evaluate(()=>AfterhoursFX.apply('Bass Boost'));gone(await live(p),'with an effect');await p.evaluate(()=>AfterhoursFX.off());gone(await live(p),'effect off again');
  await play(p,'Sung 1');gone(await live(p),'next song');await p.click('#lyricsPage .kara-btn');there(await live(p),'off');assert(await p.evaluate(()=>!audio.paused&&!AfterhoursSonic.inserted()));},
 async 'live: a mono song plays normally and says so, the next song is cut again'(p){
  await play(p,'Long 00');await p.evaluate(()=>AfterhoursKaraoke.toggle());await reach(p,'mono');assert.match(await p.textContent('.kara-bar span'),/Mono/);await play(p,'Sung 0');await sleep(300);assert.equal(await p.evaluate(()=>AfterhoursKaraoke.state().state),'on');},
 async 'live: works with live analysis off, without turning it on'(p){
  await p.evaluate(()=>AfterhoursSonic.setLive(false));await p.reload();await p.waitForFunction(()=>window.AfterhoursKaraoke&&tracks.some(t=>t.vault));await p.evaluate(()=>{const t=tracks.find(t=>t.title==='Sung 0');playTrack(t)});await p.waitForFunction(()=>audio.currentTime>.2);
  await p.evaluate(()=>AfterhoursKaraoke.set(true));await reach(p,'on');assert.equal(await p.evaluate(()=>AfterhoursSonic.live()),false);},
 async 'live: quick on and off ends off'(p){await play(p,'Sung 0');await p.evaluate(()=>{for(let i=0;i<7;i++)AfterhoursKaraoke.set(i%2===0);AfterhoursKaraoke.set(false)});await sleep(600);assert.deepEqual(await p.evaluate(()=>[AfterhoursSonic.inserted(),AfterhoursKaraoke.state().state,audio.paused]),[false,'off',false]);},
 async 'iphone: moves to a voice-free copy at the same place, for the next song too, and back'(p){
  await words(p);await play(p,'Sung 0');await p.evaluate(()=>{queue=[T.byTitle('Sung 1').id];audio.currentTime=4});await sleep(500);
  const jump=await p.evaluate(async()=>{const t0=performance.now(),c0=audio.currentTime;AfterhoursKaraoke.toggle();await T.until(()=>AfterhoursKaraoke.state().copy&&audio.readyState>=3&&!audio.paused&&!audio.seeking);return audio.currentTime-c0-(performance.now()-t0)/1000});assert(Math.abs(jump)<.8,'moved in time by '+jump);
  const x=await file(p);gone(x,'copy');assert(Math.abs(x.seconds-30)<.05);assert(await p.evaluate(()=>!AfterhoursSonic.graph()),'no Web Audio on iPhone');await shot(p,'phone');
  assert(await p.evaluate(()=>[...document.querySelectorAll('.lyr-head button:not([hidden])')].every(b=>b.getBoundingClientRect().right<=innerWidth)&&document.documentElement.scrollWidth<=innerWidth),'fits the phone');
  await sleep(1500);await p.evaluate(()=>next());await p.waitForFunction(()=>current?.title==='Sung 1'&&AfterhoursKaraoke.state().copy&&!audio.paused&&audio.currentTime>.2,null,{timeout:15000});gone(await file(p),'next song');
  await p.click('#lyricsPage .kara-btn');await p.waitForFunction(()=>!AfterhoursKaraoke.state().copy&&!audio.paused&&audio.readyState>=3);there(await file(p),'off');},
 async 'iphone: paused stays paused, mono is left alone, skipping never plays the wrong song'(p){
  await play(p,'Sung 0');await p.evaluate(()=>{audio.pause();AfterhoursKaraoke.set(true)});await reach(p,'on');await sleep(300);assert(await p.evaluate(()=>audio.paused));
  await play(p,'Long 00');await reach(p,'mono');assert(await p.evaluate(()=>!audio.paused&&!AfterhoursKaraoke.state().copy));
  await p.evaluate(async()=>{for(const n of ['Sung 0','Sung 1','Sung 2']){playTrack(T.byTitle(n));await new Promise(r=>setTimeout(r,120))}});await p.waitForFunction(()=>current?.title==='Sung 2'&&AfterhoursKaraoke.state().copy&&audio.currentTime>.2,null,{timeout:15000});gone(await file(p),'after skipping');},
 async 'iphone: skipping with the phone locked never brings the old song back'(p,rig,b){
  await b.ctx.addInitScript(()=>{window.__h={};navigator.mediaSession.setActionHandler=(x,h)=>{__h[x]=h}});await p.close();p=await open(b.ctx,rig,{unlock:false});await p.waitForFunction(()=>window.T&&window.AfterhoursKaraoke&&tracks.some(t=>t.vault));
  await play(p,'Sung 0');await p.evaluate(()=>AfterhoursKaraoke.set(true));await reach(p,'on');await sleep(500);
  const r=await p.evaluate(async()=>{const t=tracks.find(t=>t.vault&&t.id!==current.id&&!AfterhoursVault.heldNow(t.vault)),hold=!t;histBack=[t.id];audio.currentTime=1;await T.until(()=>!audio.seeking);
   Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});document.dispatchEvent(new Event('visibilitychange'));
   let back=0,clip=0;const old=current.id,seen=e=>{if(!AfterhoursSkip.loading()||current?.id!==old)return;if(AfterhoursBackground.state().silent)clip++;else if(clip&&!audio.paused)back++};for(const n of ['playing','timeupdate'])audio.addEventListener(n,seen);
   __h.previoustrack({});await T.until(()=>current?.id===t.id&&!audio.paused&&audio.currentTime>.3,15000);return {held:hold,clip,back,loop:audio.loop}});
  assert.equal(r.held,false,'the test needs a song that is not in memory');assert(r.clip>0,'the silent clip played '+JSON.stringify(r));assert.equal(r.back,0,'the old song came back '+JSON.stringify(r));assert.equal(r.loop,false)},
 async 'desktop: a visible button beside the player starts it'(p){
  await p.setViewportSize({width:1280,height:860});await play(p,'Sung 0');assert(await p.isVisible('.kara-side'));await p.click('.kara-side');await reach(p,'on');assert.equal(await p.getAttribute('.kara-side','aria-pressed'),'true')},
 async 'iphone: the Now Playing button starts it'(p){
  await play(p,'Sung 0');await p.evaluate(()=>document.getElementById('mobileNow')?.click());await sleep(600);await p.click('#lkMore');await p.locator('.expanded-actions [data-karaoke]').scrollIntoViewIfNeeded();await shot(p,'phone-now');await p.click('.expanded-actions [data-karaoke]');await reach(p,'on');assert(await p.evaluate(()=>document.getElementById('lyricsPage').classList.contains('open')));}
};
const todo=Object.entries(tests).filter(([n])=>!process.argv[2]||n.includes(process.argv[2])),total=todo.length;let bad=0;
const lane=async()=>{while(todo.length){const [name,fn]=todo.shift(),rig=await startRig({vault,net:{ttfb:100,mbps:80}}),b=await launch(rig,{context:name.startsWith('iphone')?IPHONE:undefined});
 try{const p=await open(b.ctx,rig);await Promise.race([fn(p,rig,b),sleep(50000).then(()=>{throw Error('test took over 50 s')})]);assert.deepEqual(p.errors,[],'page errors');console.log('ok   '+name);}catch(e){bad++;console.log('FAIL '+name+'\n     '+String(e.stack||e).slice(0,900));}finally{await b.close();rig.stop();}}};
await Promise.all([lane(),lane(),lane()]);console.log(bad?bad+' failed':total+' karaoke checks passed');process.exit(bad?1:0);
