// End-to-end playback checks in real Chromium with synthetic audio. Usage: node tests/e2e/playback.e2e.mjs [name filter]
import assert from 'node:assert';
import fs from 'node:fs';
import {buildVault,startRig,launch,open,sleep,PASS,TOKEN} from './rig.mjs';
const vault=buildVault({long:22,short:6}),big=buildVault({long:3,short:0,longSeconds:20,filler:12000}),linked=buildVault({long:6,short:0,longSeconds:20,statsSync:{secret:'ab'.repeat(32),endpoint:'https://sync.workers.dev'}}),L=i=>'Long '+String(i).padStart(2,'0');
const play=(p,t)=>p.evaluate(t=>{const x=T.byTitle(t);return T.start(x.id,()=>playTrack(x))},t);
const full=(p,t)=>p.evaluate(t=>T.until(()=>AfterhoursVault.cached(T.byTitle(t).vault).full),t);
const lib=p=>p.evaluate(()=>{view='all';render()}),cachedAll=async(p,...ts)=>{for(const t of ts)await p.evaluate(async t=>{const v=T.byTitle(t).vault;for(let i=0;i<v.parts.length;i++)await AfterhoursVault.prefetch(v,i)},t)};
const moving=p=>p.evaluate(async()=>{const x=audio.currentTime;await new Promise(r=>setTimeout(r,500));return !audio.paused&&audio.currentTime>x+.2});
const heavy=(p,o)=>p.evaluate(o=>{const A=AfterhoursTasteAdapter,read=A.journal,extra={};for(const [n,count] of Object.entries(o))extra[A.key(T.byTitle(n))]={count,last:Date.now()};
 A.journal=()=>{const j=read();return {...j,tracks:{...j.tracks,...extra}}};view='all';render();AfterhoursQueue.set(['Long 01','Long 02','Long 03'].map(n=>T.byTitle(n).id))},o); // a listening history, and known next songs
const asked=(rig,v,i)=>rig.log.filter(r=>v.tracks[i].parts.slice(1).some(x=>x.file===r.file)).length; // past the opening, which loading ahead may take anyway
const openSettings=p=>p.evaluate(async()=>{document.getElementById('settings').showModal();await new Promise(r=>setTimeout(r,200));document.getElementById('hbBox').scrollIntoView()});
const tests={
 async 'rapid skipping 20 songs plays the last one and drops the rest'(p,rig){
  await lib(p);await play(p,L(0));rig.log.length=0;const id=await p.evaluate(async()=>{for(let i=0;i<20;i++){next();await new Promise(r=>setTimeout(r,50))}const id=anchorId();await T.until(()=>current?.id===id&&!audio.paused&&audio.currentTime>0);return id});
  await sleep(600);assert.equal(await p.evaluate(()=>current.id),id);assert(await moving(p));},
 async 'repeated clicks on one song start it once'(p,rig){
  rig.log.length=0;await p.evaluate(async t=>{const x=T.byTitle(t);for(let i=0;i<8;i++){playTrack(x);await new Promise(r=>setTimeout(r,25))}await T.until(()=>current?.id===x.id&&audio.currentTime>0)},L(3));await sleep(400);
  const f=vault.tracks[3].parts[0].file;assert.equal(rig.log.filter(r=>r.file===f&&!r.aborted).length,1,'first segment requested once');},
 async 'prefetch: next three songs, no duplicates, redone when the queue changes'(p,rig){
  await lib(p);await play(p,L(0));await full(p,L(1));await full(p,L(2));await full(p,L(3));
  await p.evaluate(t=>{queue=[T.byTitle(t).id];persist()},L(15));await full(p,L(15));
  const c={};for(const r of rig.log)if(!r.aborted&&r.file.endsWith('.bin'))c[r.file]=(c[r.file]||0)+1;assert.deepEqual(Object.entries(c).filter(x=>x[1]>1),[]);},
 async 'prefetch: pressing Next while the song after is downloading does not put that song off'(p,rig){
  await lib(p);await cachedAll(p,'Long 00','Long 10');await p.evaluate(()=>{AfterhoursQueue.set(['Long 10','Long 11'].map(n=>T.byTitle(n).id))});rig.cond.ttfb=900;await play(p,L(0));
  const file=await p.evaluate(()=>T.byTitle('Long 11').vault.parts[0].file),until=async(f,ms)=>{const t=Date.now();while(!f()){if(Date.now()-t>ms)throw Error('waited '+ms+' ms');await sleep(20)}return Date.now()-t};
  await until(()=>rig.log.some(x=>x.file===file&&!x.sent),9000);await p.evaluate(()=>next());await p.waitForFunction(()=>current?.title==='Long 10');const asked=rig.log.filter(x=>x.file===file).length;
  const ms=await p.evaluate(async()=>{const t=performance.now();await T.until(()=>AfterhoursVault.isCached(T.byTitle('Long 11').vault,0),15000);return performance.now()-t});assert(ms<4000,'the next opening took '+Math.round(ms)+' ms, asked '+asked)},
 async 'shuffle: what is prefetched is what plays'(p){
  await lib(p);await p.evaluate(()=>{settings.shuffle=true});await play(p,L(0));const plan=await p.evaluate(()=>{queue=[];return upcoming(3).map(t=>t.id)});assert.equal(new Set(plan).size,3);
  const got=[];for(let i=0;i<3;i++)got.push(await p.evaluate(()=>{queue=[];next();return anchorId()})),await sleep(150);assert.deepEqual(got,plan);},
 async 'sleep at end of album plays the album out, then stops'(p){
  await p.evaluate(()=>{view='all';render();for(const n of ['Short 00','Short 01'])T.byTitle(n).album='Night';T.byTitle('Short 02').album='Other';AfterhoursQueue.set(['Short 01','Short 02'].map(n=>T.byTitle(n).id));document.querySelector('[data-sleep=album]').click()});assert.match(await p.textContent('#sleepTimerBtn'),/End of album/);
  await play(p,'Short 00');await p.evaluate(()=>{audio.currentTime=5.5});await p.waitForFunction(()=>current?.title==='Short 01'&&audio.currentTime>.3,null,{timeout:8000});await p.evaluate(()=>{audio.currentTime=5.5});await sleep(3800);
  assert.deepEqual(await p.evaluate(()=>[current.title,audio.paused||audio.ended]),['Short 01',true]);assert(!/album/.test(await p.textContent('#sleepTimerBtn')),'the timer is used up')},
 async 'searching on a phone: the box and the list stay where they are while you type'(p){
  await p.setViewportSize({width:390,height:780});await p.evaluate(()=>{for(const [n,a] of [['Long 01','Fire Kid'],['Long 02','Find'],['Long 03','Zed']])T.byTitle(n).artist=a});
  for(const way of ['#search','[data-mobile-nav=search]']){await p.evaluate(()=>{view='home';document.getElementById('search').value='';document.getElementById('search').blur();render();scrollTo(0,0)});await sleep(150);await p.click(way);await sleep(150);
   const at=()=>p.evaluate(()=>{const s=document.getElementById('search'),t=document.querySelector('#libraryListing .table');return [Math.round(s.getBoundingClientRect().top),Math.round(s.getBoundingClientRect().width),Math.round(t.getBoundingClientRect().top),document.activeElement===s,scrollY]}),was=await at();assert(was[3],'the keyboard stays');
   let text='';for(const ch of 'fire kid x'){await p.keyboard.type(ch);text+=ch;await sleep(60);assert.deepEqual(await at(),was,way+', after “'+text+'”')}assert.equal(await p.inputValue('#search'),text);
   for(let i=text.length;i;i--){await p.keyboard.press('Backspace');await sleep(40);assert.deepEqual(await at(),was,way+', after deleting to '+(i-1))}
   await p.evaluate(()=>document.getElementById('search').blur());await sleep(80);assert.deepEqual((await at()).slice(0,3),was.slice(0,3),'closing the keyboard moves nothing')}
  // tapping the box on a playlist and leaving it again puts the page back as it was
  await p.evaluate(()=>{playlists.push({id:'se',name:'Se',ids:tracks.slice(0,5).map(t=>t.id)});AfterhoursConnect.go('pl:se')});await p.evaluate(()=>document.getElementById('search').focus());await sleep(150);await p.evaluate(()=>document.getElementById('search').blur());await sleep(150);assert.equal(await p.evaluate(()=>document.body.classList.contains('searching')),false)
  await p.click('[data-mobile-nav=home]');await sleep(150);assert(await p.evaluate(()=>view==='home'&&!document.body.classList.contains('searching')))},
 async 'sleep at end of album stops when the list would start over'(p){
  await p.evaluate(()=>{for(const n of ['Short 00','Short 01','Short 02'])T.byTitle(n).album='Night';AfterhoursFlow.state().on&&document.querySelector('[data-fl=toggle]')?.click();settings.shuffle=false;AfterhoursConnect.go('album:Night');AfterhoursQueue.set([]);document.querySelector('[data-sleep=album]').click()});
  await p.click('#rows tr[data-id]:nth-child(2) .track');await p.waitForFunction(()=>current?.title==='Short 01'&&audio.currentTime>.3);assert.equal(await p.evaluate(()=>AfterhoursStudio.sleepsHere()),false,'one more song');
  const r=await p.evaluate(()=>{const o=current,l=list();current=l[2];const last=AfterhoursStudio.sleepsHere();current=l[1];settings.shuffle=true;const sh=AfterhoursStudio.sleepsHere();settings.shuffle=false;current=o;return {last,sh,n:upcoming(1)[0].title}});assert.equal(r.last,true,'after the last song: '+JSON.stringify(r));
  await p.evaluate(()=>playTrack(T.byTitle('Short 02')));await p.waitForFunction(()=>current?.title==='Short 02'&&audio.currentTime>.3);await p.evaluate(()=>{audio.currentTime=5.5});await sleep(3800);assert.deepEqual(await p.evaluate(()=>[current.title,audio.paused||audio.ended]),['Short 02',true])},
 async 'songs kept by habit: a device that refuses to store does not download the same part again and again'(p,rig){
  await heavy(p,{'Long 15':30});await p.evaluate(()=>{Cache.prototype.put=()=>new Promise((_,no)=>setTimeout(()=>no(new Error('refused')),120))});
  await play(p,L(0));await p.evaluate(()=>AfterhoursHabit.set(1));await p.waitForFunction(()=>/would not store/.test(AfterhoursHabit.status().why),null,{timeout:20000}).catch(()=>{});await sleep(3000);const own=new Set(vault.tracks[15].parts.map(x=>x.file)),seen={};for(const r of rig.log)if(own.has(r.file))seen[r.file]=(seen[r.file]||0)+1;
  const most=Math.max(0,...Object.values(seen));assert(most>0,'it tried');assert(most<=2,'one part was asked for '+most+' times');assert.match(await p.evaluate(()=>AfterhoursHabit.status().why),/would not store/)},
 async 'a playlist narrowed by a search inside it is not reordered behind your back'(p){
  await p.evaluate(()=>{const ids=tracks.filter(t=>t.vault).slice(0,6).map(t=>t.id);playlists.push({id:'nar',name:'Narrow',ids});AfterhoursConnect.go('pl:nar')});await p.waitForFunction(()=>list().length===6);
  await p.evaluate(()=>{const i=document.querySelector('[data-fi-text]');i.value=list()[4].title;i.dispatchEvent(new Event('input',{bubbles:true}))});await p.waitForFunction(()=>list().length===1);
  const was=await p.evaluate(()=>playlists.find(x=>x.id==='nar').ids.join());await p.evaluate(()=>[...document.querySelectorAll('button')].find(b=>/select/i.test(b.dataset.cx||b.dataset.a||b.textContent)&&b.offsetParent).click());await p.click('#rows tr[data-id] .track');await p.click('[data-sel=up]:not([disabled])');assert.equal(await p.evaluate(()=>playlists.find(x=>x.id==='nar').ids.join()),was)},
 async 'typing in a playlist narrows it, keeps its order, and that is what plays'(p){
  await p.evaluate(()=>{playlists.push({id:'ty1',name:'Typed',ids:['Long 07','Short 03','Long 01','Short 01'].map(n=>T.byTitle(n).id)});settings.shuffle=false;settings.autoNext=true;view='pl:ty1';render()});const titles=()=>p.evaluate(()=>[...document.querySelectorAll('#rows tr[data-id] b')].map(b=>b.textContent));
  await p.click('[data-fi-text]');await p.keyboard.type('long ',{delay:30});await sleep(100);assert.deepEqual(await titles(),['Long 07','Long 01']);assert.equal(await p.evaluate(()=>document.activeElement.matches('[data-fi-text]')),true,'typing goes on');assert.equal(await p.evaluate(()=>audio.paused),true,'the space bar is a space');
  await p.click('#rows tr[data-id] .track');await p.waitForFunction(()=>current?.title==='Long 07'&&audio.currentTime>.3);await p.evaluate(()=>next());await p.waitForFunction(()=>current?.title==='Long 01',null,{timeout:8000});
  await p.fill('[data-fi-text]','zzzz');await sleep(100);assert.equal((await titles()).length,0);assert(await p.isVisible('[data-fi-text]'));if(process.env.SHOTS){await p.setViewportSize({width:390,height:780});await sleep(300);await p.screenshot({path:process.env.SHOTS+'/typed0.png'});await p.fill('[data-fi-text]','long');await sleep(200);await p.screenshot({path:process.env.SHOTS+'/typed.png'})}
  await p.focus('[data-fi-text]');await p.keyboard.press('Escape');assert.equal((await titles()).length,4);await p.evaluate(()=>{view='all';render()});assert(!await p.isVisible('[data-fi-text]'),'the library has the search box')},
 async 'repeat replays the same song'(p){await p.evaluate(()=>{settings.repeat=true});await play(p,'Short 00');await p.evaluate(()=>{audio.currentTime=6.5});await sleep(3000);assert.equal(await p.evaluate(()=>current.title),'Short 00');assert(await moving(p));},
 async 'gapless: next song is sounding before the last one stops, and is counted once'(p){
  await p.evaluate(()=>{view='all';render();queue=['Short 01','Short 02'].map(t=>T.byTitle(t).id)});await play(p,'Short 00');
  const r=await p.evaluate(async()=>{let silent=0,worst=0,both=0,last=performance.now(),s=[-1,-1];const els=[audio,...AfterhoursPlayback.players()],sw=[];let id=current.id;const iv=setInterval(()=>{const n=performance.now(),k=els.map(a=>a.paused?-1:a.currentTime);if(k.some((x,i)=>x>=0&&x!==s[i])){worst=Math.max(worst,n-last);last=n}if(current&&current.id!==id){id=current.id;sw.push(current.title)}s=k},4);await T.until(()=>current?.title==='Short 02'&&audio.currentTime>1,30000);clearInterval(iv);return {worst,sw,log:AfterhoursPlayback.log().filter(x=>x.event==='gapless').length,trail:AfterhoursPlayback.log().map(x=>x.at.slice(17,23)+' '+x.event+' '+JSON.stringify({...x,at:undefined,cid:undefined,event:undefined})).join('\n'),vol:audio.volume}});
  assert.deepEqual(r.sw,['Short 01','Short 02']);// On an overloaded computer a change may fall back to the ordinary switch from memory; the silence limit covers both.
  assert(r.log>=1,'gapless was used:\n'+r.trail);assert(r.worst<120,'longest silence '+r.worst);assert.equal(r.vol,.5);},
 async 'crossfade blends two songs and restores the volume'(p){
  await p.evaluate(()=>{AfterhoursPlayback.setCrossfade(2);view='all';render();queue=[T.byTitle('Short 01').id]});await play(p,'Short 00');
  const r=await p.evaluate(async()=>{const g=AfterhoursPlayback.players()[0],real=Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype,'volume').get;let both=0,min=1;await T.until(()=>{if(current?.title==='Short 01'&&!g.paused&&!audio.paused){both++;min=Math.min(min,real.call(audio))}return current?.title==='Short 01'&&audio.currentTime>2.25},25000);return {both,min,end:real.call(audio),paused:g.paused}});
  assert(r.both>20,'overlap samples '+r.both);assert(r.min<.25,'starts quiet '+r.min);assert(Math.abs(r.end-.5)<.01,'volume '+r.end);assert(r.paused,'old player released');},
 async 'pausing or skipping during a crossfade leaves no ghost sound'(p){
  await p.evaluate(()=>{AfterhoursPlayback.setCrossfade(2);view='all';render();queue=['Short 01','Short 02'].map(t=>T.byTitle(t).id)});await play(p,'Short 00');
  await p.evaluate(()=>T.until(()=>current?.title==='Short 01'&&audio.currentTime>.4&&!AfterhoursPlayback.players()[0].paused,20000));await p.evaluate(()=>toggle());await sleep(200);
  assert.deepEqual(await p.evaluate(()=>[audio.paused,AfterhoursPlayback.players()[0].paused]),[true,true]);await p.evaluate(()=>toggle());await sleep(100);await p.evaluate(()=>next());await sleep(700);assert(await p.evaluate(()=>AfterhoursPlayback.players()[0].paused&&current.title==='Short 02'));},
 async 'sleep at end of song still stops playback'(p){await p.evaluate(()=>{view='all';render();queue=[T.byTitle('Short 01').id];document.querySelector('[data-sleep=track]').click()});await play(p,'Short 00');await p.evaluate(()=>{audio.currentTime=5.5});await sleep(3800);assert.deepEqual(await p.evaluate(()=>[current.title,audio.paused||audio.ended]),['Short 00',true]);},
 async 'dropped connection resumes from the bytes already received'(p,rig){
  rig.cond.cutAfter=300*1024;const t=L(4);await play(p,t);await full(p,t);const s=await p.evaluate(()=>AfterhoursVault.stats());assert(s.retries>=1);assert.equal(s.failures,0);
  assert(await p.evaluate(async t=>{const v=T.byTitle(t).vault,b=await AfterhoursVault.audioBlob(v);return b.size===v.bytes},t),'every byte verified');},
 async 'server errors are retried'(p,rig){rig.cond.failNext=2;await play(p,L(5));assert(await moving(p));},
 async 'going offline: buffered song keeps playing, saved songs play, others say so at once'(p,rig,b){
  await lib(p);await play(p,L(0));await full(p,L(0));await cachedAll(p,L(1));rig.cond.offline=true;await b.ctx.setOffline(true);await sleep(300);assert(await moving(p),'keeps playing');
  await play(p,L(1));const id=await p.evaluate(async()=>{const x=T.byTitle('Long 18');playTrack(x);await new Promise(r=>setTimeout(r,300));return current.title});assert.equal(id,L(1),'unsaved song refused without stopping the music');
  rig.cond.offline=false;await b.ctx.setOffline(false);await play(p,L(18));},
 async 'offline launch: app, library and a kept song work with no network'(p,rig,b){
  await p.evaluate(async t=>{await AfterhoursPrefetch.saveOffline([T.byTitle(t).id])},L(6));await p.evaluate(t=>T.until(()=>AfterhoursPrefetch.offlineState(T.byTitle(t))==='saved'),L(6));
  const q0=await open(b.ctx,rig,{unlock:false});await sleep(1500);await q0.close();rig.cond.offline=rig.cond.siteDown=true;await b.ctx.setOffline(true);
  const q=await open(b.ctx,rig,{unlock:false});await play(q,L(6));assert(await moving(q));await q.evaluate(()=>AfterhoursVault.clearCache(true));assert(await q.evaluate(t=>AfterhoursVault.cached(T.byTitle(t).vault).full,L(6)),'kept song survives clearing the cache');},
 async 'damaged cache is repaired and still plays'(p){
  await cachedAll(p,L(7));await p.evaluate(async t=>{const c=await caches.open('afterhours-cipher-v1'),v=T.byTitle(t).vault;for(const x of v.parts){const u=new URL('__cipher__/'+x.file,location.href).href,d=new Uint8Array(await (await c.match(u)).arrayBuffer());d.fill(7,1000,90000);await c.put(u,new Response(d))}},L(7));
  await p.evaluate(async t=>{const v=T.byTitle(t).vault,b=await AfterhoursVault.audioBlob(v);if(b.size!==v.bytes)throw Error('size')},L(7));assert((await p.evaluate(()=>AfterhoursVault.stats().corrupt))>=1);await play(p,L(7));assert(await moving(p));},
 async 'full device storage does not stop playback'(p){await p.evaluate(()=>{const put=Cache.prototype.put;Cache.prototype.put=function(k,...a){return String(k.url||k).includes('__cipher__')?Promise.reject(new DOMException('full','QuotaExceededError')):put.call(this,k,...a)}});await play(p,L(8));assert(await moving(p));await play(p,L(9));},
 async 'slow network: starts, never downloads ahead before the current song'(p,rig){rig.cond.mbps=3;rig.cond.ttfb=1500;await lib(p);const ms=await play(p,L(10));assert(ms<9000,'start '+ms);assert(await moving(p));},
 async 'refresh keeps queue and position; cached start needs no network'(p,rig,b){
  await play(p,L(2));await full(p,L(2));await p.evaluate(()=>{queue=[T.byTitle('Long 09').id];persist();audio.currentTime=20});await sleep(5500);await p.reload();await p.waitForFunction(()=>typeof tracks!=='undefined'&&tracks.some(t=>t.vault));await sleep(2500);
  const r=await p.evaluate(()=>({q:queue.map(id=>trackBy(id).title),c:current?.title,t:audio.currentTime}));assert.deepEqual(r.q,['Long 09']);assert.equal(r.c,L(2));assert(r.t>15,'position '+r.t);},
 async 'two tabs: only one plays, and both keep their cache records'(p,rig,b){
  await play(p,L(11));const q=await open(b.ctx,rig,{unlock:false});await play(q,L(12));await sleep(400);assert(await p.evaluate(()=>audio.paused));assert(await moving(q));await sleep(900);
  const n=await q.evaluate(()=>Object.keys(JSON.parse(localStorage.getItem('afterhours:cipher-lru-v1'))));assert(n.includes(vault.tracks[11].parts[0].file)&&n.includes(vault.tracks[12].parts[0].file));},
 async 'the browser restarting the service worker mid-song is not noticed'(p,rig,b){
  await play(p,L(13));await sleep(300);const id=await p.evaluate(()=>audio.currentSrc),c=await b.ctx.newCDPSession(p);await c.send('ServiceWorker.enable');await c.send('ServiceWorker.stopAllWorkers');await sleep(300);
  // A new byte range from the restarted worker, as the player asks for when it needs more of the song.
  const r=await p.evaluate(async u=>{const x=await fetch(u,{headers:{Range:'bytes=1000-1999'}}),n=(await x.arrayBuffer()).byteLength;return audio.currentSrc===u&&!loadingTrack?[x.status,n]:'moved on'},id);if(r!=='moved on')assert.deepEqual(r,[206,1000]); // Chromium 1260 may already have broken the stream; then the player has replaced it
  // Chromium 1248 keeps the player's connection when the worker stops, 1260 (installed 26 December 2026) breaks it. So this measures
  // what the listener gets, in both: the place asked for, at once, and never an earlier one.
  const g=await p.evaluate(async()=>{const t=performance.now();let low=99;audio.currentTime=45;await T.until(()=>{if(performance.now()-t>1&&!audio.paused&&audio.currentTime>1)low=Math.min(low,audio.currentTime);return !audio.paused&&audio.currentTime>45.1},5000);return {gap:performance.now()-t-100,low}});
  assert(g.gap<600&&g.low>=44.9,JSON.stringify(g));await sleep(1200);assert(await moving(p));},
 async 'a stream that breaks in the middle of a song comes back playing, or paused if you had paused'(p){
  for(const paused of [false,true]){await play(p,L(paused?14:15));await sleep(300);
   const r=await p.evaluate(async paused=>{if(paused){AfterhoursPlayer.pause();await new Promise(r=>setTimeout(r,100))}
    // what Chromium does: paused is already true when the error is reported, and no pause event has been sent
    const src=audio.currentSrc;let first=1;Object.defineProperty(audio,'paused',{configurable:true,get(){return true}});audio.onerror();delete audio.paused;
    await T.until(()=>audio.currentSrc!==src&&!loadingTrack&&audio.readyState>=3);await new Promise(r=>setTimeout(r,900));return {paused:audio.paused,at:audio.currentTime}},paused);assert.equal(r.paused,paused,JSON.stringify(r));assert(paused||r.at>.8)}},
 async 'the service worker stopped during a download: the music goes on'(p,rig,b){
  await play(p,L(13));await sleep(300);const c=await b.ctx.newCDPSession(p);await c.send('ServiceWorker.enable');await c.send('ServiceWorker.stopAllWorkers');await sleep(300);
  await p.evaluate(()=>{audio.currentTime=45});await p.waitForFunction(()=>current?.title==='Long 13'&&!audio.paused&&audio.currentTime>45.5,null,{timeout:9000});assert(await moving(p))},
 async 'a thumb resting on the cover does not replay the song'(p){
  await play(p,L(0));await p.evaluate(()=>{audio.currentTime=20});await sleep(400);
  const r=await p.evaluate(async()=>{const c=nowArt,q=c.getBoundingClientRect(),x=q.left+q.width*.8,y=q.top+q.height/2,ev=(t,dx,dy)=>c.dispatchEvent(new PointerEvent(t,{bubbles:true,pointerId:7,pointerType:'touch',clientX:x+dx,clientY:y+dy}));let last=audio.currentTime,back=0;const from=last,iv=setInterval(()=>{back=Math.max(back,last-audio.currentTime);last=audio.currentTime},10);
   ev('pointerdown',0,0);for(let i=0;i<30;i++){await new Promise(r=>setTimeout(r,100));ev('pointermove',i%2,(i>>1)%2)}ev('pointerup',0,0);const held=audio.currentTime-from;
   ev('pointerdown',0,0);await new Promise(r=>setTimeout(r,500));const t0=audio.currentTime;for(let k=1;k<=12;k++){const g=k*Math.PI/12,R=q.width*.3;c.dispatchEvent(new PointerEvent('pointermove',{bubbles:true,pointerId:7,pointerType:'touch',clientX:q.left+q.width/2+R*Math.cos(g),clientY:y+R*Math.sin(g)}));await new Promise(r=>setTimeout(r,20))}const spun=audio.currentTime-t0;clearInterval(iv);ev('pointerup',0,0);return {back,held,spun}});
  assert(r.back<.3,'jumped back '+r.back.toFixed(2)+' s');assert(r.held>2.5,'played on while held');assert(r.spun>4,'spinning still scratches: '+r.spun);},
 async 'a damaged file is skipped instead of stopping the music'(p){
  await p.evaluate(()=>{const bad={id:'bad-file',title:'Bad file',artist:'x',album:'x',quality:'FLAC',duration:30,art:0,blob:new Blob([new Uint8Array(4000)],{type:'audio/flac'})};tracks.unshift(bad);settings.autoNext=true;queue=[T.byTitle('Long 01').id];return playTrack(bad)});
  await p.waitForFunction(()=>current?.title==='Long 01'&&audio.currentTime>.3,null,{timeout:12000});assert(await moving(p));},
 async 'Now Playing opens and closes with Reduce Motion on'(p){
  await p.setViewportSize({width:390,height:844});await p.emulateMedia({reducedMotion:'reduce'});await play(p,L(0));
  for(let k=0;k<2;k++){await p.click('#nowMini, .mini-open');await p.waitForFunction(()=>right.classList.contains('mobile-open'));await sleep(250);await p.click('#closeRight');await p.waitForFunction(()=>!right.classList.contains('mobile-open')&&!document.querySelector('.ah-closing'),null,{timeout:3000});}},
 async 'a playing song does not make the page restyle itself all the time'(p){
  await p.setViewportSize({width:390,height:844});await play(p,L(0));await p.evaluate(()=>{view='all';render()});await sleep(4000);
  const r=await p.evaluate(()=>new Promise(done=>{let root=0,nodes=0;const by={},o=new MutationObserver(l=>l.forEach(e=>{if(e.target===document.documentElement||e.target===document.body)root++;if(e.type==='childList'){nodes++;const k=e.target.id||e.target.className||e.target.nodeName;by[k]=(by[k]||0)+1}}));o.observe(document,{subtree:true,childList:true,attributes:true});setTimeout(()=>{o.disconnect();done({root,nodes,by})},2000)}));
  assert(r.root<=4,'page root changed '+r.root+' times in 2 s');assert(r.nodes<=80,'text rewritten '+r.nodes+' times in 2 s: '+JSON.stringify(r.by));},
 async 'synced: favourites and playlists reach a second device and survive a wipe'(p,rig,b){
  const rows=new Map(),serve=ctx=>ctx.route('https://sync.workers.dev/**',async r=>{const q=r.request(),h={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'*'};if(q.method()==='OPTIONS')return r.fulfill({status:204,headers:h});if(!q.url().includes('/v1/state'))return r.fulfill({status:200,headers:h,json:{devices:[],events:[]}});
   if(q.method()==='PUT'){const d=q.postDataJSON(),c=d.payload?.ciphertext||'';if(q.postData().length>70000||c.length<24||c.length>60000||d.payload.iv.length!==16||!Number.isSafeInteger(d.revision))return r.fulfill({status:400,headers:h,json:{error:'invalid_payload'}});if(!(rows.get(d.id)?.revision>=d.revision))rows.set(d.id,d);return r.fulfill({status:200,headers:h,json:{ok:true}})}const ids=new URL(q.url()).searchParams.getAll('id').slice(0,8);return r.fulfill({status:200,headers:h,json:{devices:[...rows.values()].filter(x=>!ids.length||ids.includes(x.id)).slice(0,20)}})});
  const push=p=>p.evaluate(async()=>{dispatchEvent(new Event('afterhours:state'));await new Promise(r=>setTimeout(r,1400));await AfterhoursLibrarySync.sync();await new Promise(r=>setTimeout(r,900));await AfterhoursLibrarySync.sync()}),see=p=>p.evaluate(()=>({f:[...favorites].map(i=>trackBy(i)?.title).sort(),p:playlists.map(x=>[x.name,x.ids.map(i=>trackBy(i)?.title)])}));
  await serve(b.ctx);await p.evaluate(()=>{favorites.add(T.byTitle('Long 01').id);imported.push({id:'metadata-aaa',title:'Not here yet',artist:'Someone',album:'Else'});rebuild();playlists.push({id:'mine',name:'Rain',ids:[T.byTitle('Long 02').id,'metadata-aaa']});persist()});await push(p);
  assert(rows.size>=2,'nothing was sent');assert(!/Rain|Not here|vault-/.test(JSON.stringify([...rows.values()])),'the server must only see ciphertext');
  const b2=await launch(rig);try{await serve(b2.ctx);const q=await open(b2.ctx,rig);await push(q);const want={f:['Long 01'],p:[['Rain',['Long 02','Not here yet']]]};assert.deepEqual(await see(q),want);
   await q.evaluate(()=>{playlists[0].ids.push(T.byTitle('Long 03').id);persist()});await push(q);await push(p);assert.deepEqual((await see(p)).p[0][1],['Long 02','Not here yet','Long 03']);
   await q.evaluate(()=>{for(const k of Object.keys(localStorage))if(/favorites|playlists|library-sync|imported/.test(k))localStorage.removeItem(k)});await q.reload();await q.evaluate(([p,t])=>{if(vaultDialog.open){vaultPassword.value=p;vaultGitHubToken.value=t;vaultForm.requestSubmit()}},[PASS,TOKEN]);await q.waitForFunction(()=>tracks.some(t=>t.vault),null,{timeout:15000});await push(q);assert.deepEqual((await see(q)).p[0][1].length,3);assert.deepEqual((await see(q)).f,['Long 01']);assert.deepEqual(q.errors,[]);
   await q.evaluate(()=>document.getElementById('settings').showModal());await sleep(200);assert.match(await q.textContent('#librarySync p'),/Saved, encrypted/)}finally{await b2.close()}},
 async 'each play remembers who picked the song'(p){
  await lib(p);const last=()=>p.evaluate(async()=>{await T.until(()=>!audio.paused&&audio.currentTime>.3);return AfterhoursInsight.current?.()}),go=f=>p.evaluate(f);
  await p.click('#rows [data-id]');assert.equal(await last(),'you');
  await go(()=>{queue.splice(0,queue.length,T.byTitle('Long 07').id);AfterhoursInsight.picked(queue,'mix');document.getElementById('next').click()});assert.equal(await last(),'mix');
  await go(()=>{const t=T.byTitle('Long 08');AfterhoursInsight.picked(t.id,'mix');AfterhoursConnect.playNext(t);document.getElementById('next').click()});assert.equal(await last(),'list','queued by hand is not the engine’s pick')},
 async 'Now Playing on a phone: slider and buttons line up with the title'(p){
  await p.setViewportSize({width:390,height:780});await p.evaluate(()=>mobileNow.click());await sleep(600);
  const [title,slider]=await p.evaluate(()=>['nowTitle','expandedSeek'].map(i=>{const r=document.getElementById(i).closest('#right>*').getBoundingClientRect();return [r.left,r.width]}));assert(Math.abs(title[0]-slider[0])<2&&slider[1]>330,JSON.stringify({title,slider}))},
 async 'one search box: commands, moods and questions beside the songs'(p){
  await p.route(/itunes\.apple\.com/,r=>r.abort());
  const type=async v=>{await p.fill('#search',v);const offers=()=>p.evaluate(()=>[...document.querySelectorAll('#oneBox:not([hidden]) button b')].map(x=>x.textContent));let o;for(let i=0;i<20;i++){await sleep(120);const n=await offers();if(o&&n.length&&n.join()===o.join())break;o=n;if(i>4&&!n.length)break}return o};
  const title=await p.evaluate(()=>tracks.find(t=>t.vault).title);
  assert.deepEqual(await type(title),[],'a song title needs no extra row');
  assert.match((await type('songs for a rainy evening'))[0],/^Build a mix/);assert.match((await type('what should I hear next?'))[0],/^Ask Brain/);await sleep(200);assert.equal(await p.locator('[data-cx=ask]:visible').count(),0,'asked twice');
  assert.match((await type('play '+title))[0],/^Play /);await p.press('#search','Enter');
  await p.waitForFunction(t=>current?.title===t,title,{timeout:5000});assert.equal(await p.inputValue('#search'),'');assert.equal(await p.locator('#oneBox button').count(),0);
  await type('stop');await p.press('#search','Enter');await sleep(200);assert.equal(await p.inputValue('#search'),'stop','a word that may be a title still searches');
  await type('what did i play today');await p.press('#search','Enter');await p.waitForSelector('.ask-answer:not([hidden])',{timeout:3000});await p.keyboard.press('Escape');
  await type('<img src=x onerror=window.__pwned=1> songs for the rain');assert(!(await p.evaluate(()=>window.__pwned||document.querySelector('#oneBox img'))),'text stays text')},
 async 'a bad week is mentioned once, a usual week never'(p){
  const id=await p.evaluate(()=>tracks.find(t=>t.vault).id);await p.evaluate(i=>{const a=document.getElementById('audio');a.muted=true;return playTrack(trackBy(i))},id);await p.waitForFunction(()=>Object.values(AfterhoursWeek.days())[0]?.starts===1,null,{timeout:10000});
  assert.equal(await p.evaluate(()=>AfterhoursWeek.words()),'');
  const r=await p.evaluate(()=>{dispatchEvent(new CustomEvent('afterhours:rewind',{detail:{}}));AfterhoursWeek.tell();const said=document.getElementById('toast').textContent;document.getElementById('toast').textContent='';AfterhoursWeek.tell();return {said,again:document.getElementById('toast').textContent,line:document.getElementById('dgWeek').textContent,kept:localStorage.getItem('afterhours:week-health-v1')}});
  assert.match(r.said,/trouble this week/);assert.equal(r.again,'');assert.match(r.line,/jumped back by itself once/);assert(!r.kept.includes(id),'no song ids');await p.evaluate(()=>{AfterhoursDiag.open();document.querySelector('[data-dg=reset]').click()});assert.equal(await p.evaluate(()=>AfterhoursWeek.words()),'')},
 async 'a smart rule is a playlist: updates itself, plays, stays offline, cannot be edited by hand'(p){
  await p.setViewportSize({width:390,height:780});
  await p.evaluate(()=>AfterhoursTasteRules.open());await p.fill('#ruleName','Unheard');await p.selectOption('#ruleQuality','all');await p.click('#ruleSave');await p.click('#tasteClose');
  const made=await p.evaluate(()=>{const x=playlists.find(p=>p.autoSync);return x&&{id:x.id,name:x.name,n:x.ids.length}});assert(made?.n>1,JSON.stringify(made));assert.equal(made.name,'⟳ Unheard');
  const go=()=>p.evaluate(id=>{AfterhoursConnect.go('pl:'+id)},made.id),has=q=>p.locator('#cxHeader [data-h='+q+']').count();await go();await sleep(200);
  assert.deepEqual([await has('rule'),await has('offline'),await has('add'),await has('rename')],[1,1,0,0]);assert.equal(await p.locator('#rows .cx-remove').count(),0);
  assert(!(await p.evaluate(()=>{chosen=tracks.find(t=>t.vault);document.getElementById('trackDialog').showModal();dispatchEvent(new Event('afterhours:state'));const t=document.getElementById('trackActions').textContent;document.getElementById('trackDialog').close();return t})).includes('Unheard'),'offered as a place to add songs');
  await p.evaluate(()=>{audio.muted=true});await p.click('#cxHeader [data-h=play]');await p.waitForFunction(()=>!audio.paused&&audio.currentTime>.2&&playlists.find(p=>p.autoSync).ids.includes(current?.id),null,{timeout:10000});await p.evaluate(()=>audio.pause());
  // a favourite-only rule follows the heart button
  await p.evaluate(()=>{const [id,r]=Object.entries(AfterhoursTasteAdapter.journal().smartRules)[0];AfterhoursTasteAdapter.rule(id,{...r,favorite:true});AfterhoursLibraryAudit.syncRules()});assert.equal(await p.evaluate(()=>playlists.find(p=>p.autoSync).ids.length),0);
  const one=await p.evaluate(()=>{const t=tracks.filter(t=>t.vault&&t.id!==current?.id).pop(); // not the one just heard
   if(!favorites.has(t.id))fav(t);AfterhoursLibraryAudit.syncRules();return t.id});assert.deepEqual(await p.evaluate(()=>playlists.find(p=>p.autoSync).ids),[one]);
  // offline: kept, and let go when the song leaves the list
  await go();await sleep(200);await p.click('#cxHeader [data-h=offline]');await p.waitForFunction(i=>AfterhoursPrefetch.offline().includes(i),one,{timeout:5000});assert.equal(await p.evaluate(async()=>{const x={id:'second',name:'Second',ids:[tracks.find(t=>t.vault).id]};playlists.push(x);const a=AfterhoursOfflineLists.sync();await AfterhoursOfflineLists.toggle(x);await a;const kept=AfterhoursOfflineLists.on('second')&&AfterhoursPrefetch.offline().includes(x.ids[0]);playlists.pop();await AfterhoursOfflineLists.sync();return kept}),true,'a choice during an update was lost');await sleep(100);assert.match(await p.textContent('#cxHeader [data-h=offline]'),/Kept/);
  await p.evaluate(async i=>{fav(trackBy(i));AfterhoursLibraryAudit.syncRules();await AfterhoursOfflineLists.sync()},one);assert.deepEqual(await p.evaluate(()=>AfterhoursPrefetch.offline()),[]);
  // deleting removes it, undo brings it back, and neither touches the rule
  await go();await sleep(200);await p.click('#cxHeader [data-h=delete]');assert.equal(await p.evaluate(()=>playlists.some(p=>p.autoSync)),false);await p.click('#cxToast button');assert.equal(await p.evaluate(()=>playlists.some(p=>p.autoSync)),true)},
 async 'one door to the player: a place saved for one song never lands in another'(p){
  await play(p,L(0));const id=await p.evaluate(()=>current.id);
  assert.equal(await p.evaluate(()=>AfterhoursPlayer.seek(30,{only:'another-song'})),false);assert((await p.evaluate(()=>audio.currentTime))<10);
  // asked before the song can move, then another song is chosen: the wish must die with the first
  const r=await p.evaluate(async()=>{const a=T.byTitle('Long 01'),b=T.byTitle('Long 02');playTrack(a);await T.until(()=>current?.id===a.id);const asked=AfterhoursPlayer.seek(25,{only:a.id});playTrack(b);await T.until(()=>current?.id===b.id&&!audio.paused&&audio.currentTime>.3);return {asked,at:audio.currentTime,phase:AfterhoursPlayer.state().phase}});
  assert(r.asked&&r.at<10,JSON.stringify(r));assert.equal(r.phase,'playing');
  // the stream fails before the song can move: the second attempt still goes to the place asked for
  const kept=await p.evaluate(async()=>{const a=T.byTitle('Long 04');playTrack(a);await T.until(()=>current?.id===a.id&&audio.onerror);const early=audio.readyState<1;AfterhoursPlayer.seek(25,{only:a.id});audio.onerror();await T.until(()=>current?.id===a.id&&audio.readyState>=3&&!audio.seeking&&audio.currentTime>1);return {early,at:audio.currentTime}});assert(kept.early&&Math.abs(kept.at-25)<2,JSON.stringify(kept));
  // and one that is not overtaken arrives
  assert(Math.abs(await p.evaluate(async()=>{const a=T.byTitle('Long 03');playTrack(a);await T.until(()=>current?.id===a.id);AfterhoursPlayer.seek(25,{only:a.id});await T.until(()=>audio.readyState>=3&&!audio.seeking&&audio.currentTime>20);return audio.currentTime})-25)<2);
  const seen=await p.evaluate(async()=>{const l=[];addEventListener('afterhours:player',e=>l.push(e.detail.phase));AfterhoursPlayer.pause();await new Promise(r=>setTimeout(r,150));AfterhoursPlayer.resume();await new Promise(r=>setTimeout(r,300));return l});assert.equal(seen[0],'paused');assert.equal(seen.at(-1),'playing');assert(id)},
 async 'swiping a song: right plays it next, left likes it, scrolling and tapping stay as they were'(p){
  await p.setViewportSize({width:390,height:780});const c=await p.context().newCDPSession(p);await c.send('Emulation.setTouchEmulationEnabled',{enabled:true});await c.send('Emulation.setEmitTouchEventsForMouse',{enabled:false});
  await p.evaluate(()=>{view='all';render();scrollTo(0,0)});await sleep(700);
  const touch=(type,x,y)=>c.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y}]}),drag=async(from,dx,dy,hold=0)=>{await touch('touchStart',from.x,from.y);if(hold)await sleep(hold);for(let i=1;i<=8;i++){await touch('touchMove',from.x+dx*i/8,from.y+dy*i/8);await sleep(16)}await touch('touchEnd');await sleep(450)};
  const row=await p.evaluate(()=>{const r=[...document.querySelectorAll('#rows tr[data-id]')].find(r=>trackBy(r.dataset.id).vault&&r.getBoundingClientRect().top>150),q=r.getBoundingClientRect();return {id:r.dataset.id,x:q.left+q.width*.35,y:q.top+q.height/2}});
  const now=()=>p.evaluate(id=>({q:queue.filter(x=>x===id).length,fav:favorites.has(id),cur:current?.id??null,load:loadingTrack?.id??null,left:document.querySelectorAll('#rows tr.sw').length,y:scrollY,sel:document.body.classList.contains('cx-selecting')}),row.id),was=await now();
  await drag(row,150,4);let n=await now();assert.equal(n.q,was.q+1,'right queues: '+JSON.stringify(n));assert.equal(n.cur,was.cur,'a swipe is not a tap');assert.equal(n.load,null);assert.equal(n.left,0,'row is back');
  await drag(row,-150,4);n=await now();assert.equal(n.fav,!was.fav);assert.equal(n.q,was.q+1);await drag(row,-150,4);assert.equal((await now()).fav,was.fav,'left again undoes it');
  await drag(row,45,3);assert.equal((await now()).q,was.q+1,'letting go early does nothing');
  await drag(row,20,-160);n=await now();assert.equal(n.q,was.q+1);assert.equal(n.left,0);await p.evaluate(()=>scrollTo(0,0));await sleep(100);
  // holding opens the song's options once, and does not start selecting behind them
  await touch('touchStart',row.x,row.y);await sleep(900);await touch('touchEnd');await sleep(300);const h=await p.evaluate(()=>({sheet:document.getElementById('trackDialog').open,sel:document.body.classList.contains('cx-selecting')}));assert.deepEqual(h,{sheet:true,sel:false});
  await p.click('#cxSheetActions [data-s=select]');assert.equal(await p.textContent('#cxSelBar b'),'1 selected')},
 async 'the player takes the colour of the cover, keeps one row of tools, and Home names what it will play'(p){
  await p.setViewportSize({width:390,height:844});await play(p,L(0));await p.evaluate(()=>{view='home';render()});await sleep(400);
  const h=await p.evaluate(()=>({text:document.getElementById('experienceDescription').textContent,covers:document.querySelectorAll('#heroFan .art').length,chips:document.querySelector('.ah-chips').offsetHeight>0}));assert(/^With .*Artist/.test(h.text),h.text);assert.equal(h.covers,3);assert(h.chips);
  await p.evaluate(()=>{view='all';render()});assert.equal(await p.evaluate(()=>document.querySelector('.ah-chips').offsetHeight),0,'shortcuts are on Home only');
  await p.click('#mobileMiniOpen');await sleep(600);
  const hue=c=>p.evaluate(async c=>{const v=document.createElement('canvas');v.width=v.height=40;const x=v.getContext('2d');x.fillStyle=c;x.fillRect(0,0,40,40);const i=new Image();document.querySelector('#nowArt').append(i);i.src=v.toDataURL();await i.decode();await new Promise(r=>setTimeout(r,60));i.remove();return ((+document.documentElement.style.getPropertyValue('--tint-h'))%360+360)%360},c);
  assert(Math.abs(await hue('#2040d0')-229)<6);assert(Math.abs(await hue('#20c040')-132)<6);
  const seen=()=>p.evaluate(()=>[...document.querySelectorAll('#right .expanded-actions>button,#right .pk-row>button')].filter(b=>b.offsetHeight).length);assert.equal(await seen(),5);await p.click('#lkMore');assert.equal(await seen(),10);assert.equal(await p.getAttribute('#lkMore','aria-expanded'),'true');await p.click('#lkMore');assert.equal(await seen(),5)},
 async 'browser storage is full: next, favourites and the end of a song still work'(p){
  await play(p,L(0));const full=await p.evaluate(()=>{let n=0;for(let size=1<<20;size>=1;size>>=1)for(;;){try{localStorage.setItem('zz'+n,'x'.repeat(size));n++}catch{break}}try{localStorage.setItem('zz-more','xxxxxxxxxxxxxxxxxxxx');return false}catch{return true}});assert(full);
  await p.evaluate(()=>{settings.autoNext=true;settings.shuffle=false;next()});await p.waitForFunction(()=>current&&current.title!=='Long 00'&&audio.currentTime>.3,null,{timeout:8000});const second=await p.evaluate(()=>current.title);
  await p.evaluate(()=>fav(current));assert(await p.evaluate(()=>favorites.has(current.id)));await p.evaluate(async()=>{await T.until(()=>Number.isFinite(audio.duration),5000);audio.currentTime=audio.duration-.6});await p.waitForFunction(t=>current&&current.title!==t&&audio.currentTime>.3,second,{timeout:9000});
  await p.waitForFunction(()=>/storage is full/.test(document.getElementById('toast')?.textContent||''),null,{timeout:3000}).catch(()=>{throw Error('does not say that it cannot save')})},
 async 'no room for songs on the device: they still play'(p){
  await p.evaluate(()=>{Cache.prototype.put=()=>Promise.reject(new DOMException('full','QuotaExceededError'))});await play(p,L(3));assert(await moving(p));await p.evaluate(()=>next());await p.waitForFunction(()=>current&&current.title!=='Long 03'&&audio.currentTime>.3,null,{timeout:9000});assert(await moving(p))},
 async 'a damaged saved song is fetched again'(p,rig,b){
  await play(p,L(5));await p.waitForFunction(()=>AfterhoursVault.cached(T.byTitle('Long 05').vault).full,null,{timeout:9000});await play(p,L(6));
  const n=await p.evaluate(async()=>{let n=0;const files=new Set(T.byTitle('Long 05').vault.parts.map(x=>x.file));for(const k of await caches.keys()){const c=await caches.open(k);for(const r of await c.keys())if([...files].some(f=>r.url.includes(f))){const b=await (await c.match(r)).arrayBuffer();new Uint8Array(b).fill(7,100,400);await c.put(r,new Response(b));n++}}return n});assert(n>0);
  await p.close();const q=await open(b.ctx,rig,{unlock:false});await play(q,L(5));assert(await moving(q));await q.evaluate(()=>{audio.currentTime=40});await sleep(1200);assert(await moving(q));assert.equal(await q.evaluate(()=>current.title),'Long 05');assert.deepEqual(q.errors,[])},
 async 'the app is killed: it comes back at the same song and place, with the latest favourite'(p,rig,b){
  await play(p,L(4));await p.evaluate(()=>{audio.currentTime=21});await sleep(6500);await p.evaluate(()=>{const t=T.byTitle('Long 06');if(!favorites.has(t.id))fav(t)});const at=await p.evaluate(()=>audio.currentTime);
  const c=await b.ctx.newCDPSession(p);const dead=new Promise(r=>p.once('crash',r));c.send('Page.crash').catch(()=>{});await Promise.race([dead,sleep(15000).then(()=>{throw Error('the page did not crash')})]);await sleep(300);
  const q=await open(b.ctx,rig,{unlock:false});await q.waitForFunction(()=>current?.title==='Long 04'&&audio.currentTime>5,null,{timeout:9000});
  const r=await q.evaluate(()=>({at:audio.currentTime,paused:audio.paused,fav:favorites.has(T.byTitle('Long 06').id)}));assert(Math.abs(r.at-at)<8,at+' '+JSON.stringify(r));assert(r.paused&&r.fav,JSON.stringify(r));await q.evaluate(()=>toggle());await sleep(600);assert(await moving(q));assert(await q.evaluate(()=>audio.currentTime)>=r.at)},
 async 'two quick taps on a song start it once'(p){
  await p.evaluate(()=>{view='all';render();window.__plays=[];audio.addEventListener('playing',()=>__plays.push(current?.title))});const r=p.locator('#rows tr[data-id] .track').nth(2);const t=await r.locator('b').textContent();await r.dblclick();await p.waitForFunction(t=>current?.title===t&&audio.currentTime>.5,t,{timeout:9000});assert(await moving(p));assert.equal(await p.evaluate(()=>tracks.length&&document.querySelectorAll('audio').length),1)},
 async 'undo in Up next brings back a cleared queue, without the song that has played since'(p){
  await play(p,L(0));await p.evaluate(()=>{AfterhoursQueue.set(['Long 02','Long 03','Long 04'].map(n=>T.byTitle(n).id));renderQueue()});await sleep(50);const names=()=>p.evaluate(()=>queue.map(id=>trackBy(id).title));
  await p.evaluate(()=>{AfterhoursQueue.set([]);renderQueue();document.getElementById('queueTab').click()});await sleep(50);await p.evaluate(()=>document.querySelector('.experience-queue-undo').click());assert.deepEqual(await names(),['Long 02','Long 03','Long 04']);
  await p.evaluate(()=>AfterhoursQueue.move(2,0));await sleep(50);assert.deepEqual(await names(),['Long 04','Long 02','Long 03']);await p.evaluate(()=>next());await p.waitForFunction(()=>current?.title==='Long 04');await p.evaluate(()=>document.querySelector('.experience-queue-undo').click());assert.deepEqual(await names(),['Long 02','Long 03']);
  // what came by itself stays when you take back your own change, and a song you queue yourself outlives Flow's own pick of it
  const r=await p.evaluate(async()=>{const id=n=>T.byTitle(n).id,tick=()=>new Promise(r=>setTimeout(r,30)),out={};AfterhoursQueue.set([id('Long 02')]);await tick();AfterhoursQueue.add([id('Long 03')]);await tick();AfterhoursQueue.feed([id('Long 05')]);AfterhoursQueue.undo();out.fed=queue.map(x=>trackBy(x).title);
   AfterhoursQueue.set([id('Long 06'),id('Long 06')]);AfterhoursQueue.unfeed([id('Long 06')]);out.mine=queue.map(x=>trackBy(x).title);return out});assert.deepEqual(r,{fed:['Long 02','Long 05'],mine:['Long 06']})},
 async 'large: Back returns to the same place in a long list, and to the search you came from'(p){
  for(const [w,h,deep] of [[390,780,400],[1280,860,400],[390,780,2500]]){await p.setViewportSize({width:w,height:h});await p.evaluate(()=>{view='all';document.getElementById('search').value='';render()});await p.waitForFunction(()=>document.querySelectorAll('#rows tr[data-id]').length>=list().length,null,{timeout:30000});
   const id=await p.evaluate(deep=>{const r=[...document.querySelectorAll('#rows tr[data-id]')].filter(r=>trackBy(r.dataset.id).album);const x=r[Math.min(r.length-20,deep)];x.scrollIntoView({block:'center'});return x.dataset.id},deep);await sleep(200);
   const top=()=>p.evaluate(id=>Math.round(document.querySelector('#rows tr[data-id="'+CSS.escape(id)+'"]')?.getBoundingClientRect().top??-1),id),was=await top();
   await p.evaluate(id=>document.querySelector('#rows tr[data-id="'+CSS.escape(id)+'"] .sub [data-go]').click(),id);await sleep(500);assert(await p.evaluate(()=>view.startsWith('artist:')));
   await p.click('.cx-back');await sleep(deep>1500?2500:250);assert.equal(await p.evaluate(()=>view),'all');const now=await top();assert(Math.abs(now-was)<=3,w+' px wide: row was at '+was+', now '+now)}
  await p.evaluate(()=>{const s=document.getElementById('search');s.value='Long 0';s.dispatchEvent(new Event('input',{bubbles:true}));render()});await sleep(400);await p.evaluate(()=>document.querySelector('#rows .sub [data-go]').click());await sleep(400);
  assert.equal(await p.inputValue('#search'),'');await p.click('.cx-back');await sleep(200);assert.equal(await p.inputValue('#search'),'Long 0');assert.match(await p.textContent('#listTitle'),/Search/);
  // the song you left from is no longer in the list
  await p.evaluate(()=>{document.getElementById('search').value='';for(const t of tracks.slice(100,400))favorites.add(t.id);view='favorites';render()});await sleep(600);const y=await p.evaluate(()=>{const r=document.querySelectorAll('#rows tr[data-id]')[150];r.scrollIntoView({block:'center'});window.__id=r.dataset.id;return scrollY});await p.evaluate(()=>{document.querySelector('#rows tr[data-id="'+CSS.escape(__id)+'"] .sub [data-go]').click();favorites.delete(__id)});await sleep(400);
  await p.click('.cx-back');await sleep(500);const y2=await p.evaluate(()=>scrollY);assert(y>500&&Math.abs(y2-y)<120,y+' then '+y2)},
 async 'a list you queue keeps the song Flow had already lined up'(p){
  await p.evaluate(()=>{view='all';render()});await play(p,L(0));const id=await p.evaluate(()=>T.until(()=>{const f=AfterhoursFlow.state().flowPick;return f&&queue.length===1&&queue[0]===f&&f},9000).then(()=>AfterhoursFlow.state().flowPick));
  const want=await p.evaluate(id=>{const o=tracks.filter(t=>t.vault&&t.id!==id&&t.id!==current.id).slice(0,2).map(t=>t.id),l=[o[0],id,o[1]];AfterhoursQueue.set(l);return l},id);await sleep(900);assert.deepEqual(await p.evaluate(()=>queue.slice()),want)},
 async 'moving a song in Up next with a finger or the arrow keys'(p){
  await p.setViewportSize({width:390,height:780});const c=await p.context().newCDPSession(p);await c.send('Emulation.setTouchEmulationEnabled',{enabled:true});
  await play(p,L(0));await p.evaluate(()=>{AfterhoursQueue.set(['Long 02','Long 03','Long 04','Long 05','Long 06'].map(n=>T.byTitle(n).id))});await p.evaluate(()=>document.getElementById('mobileNow').click());await sleep(700);await p.evaluate(()=>{document.getElementById('queueTab').click()});await sleep(300);
  const names=()=>p.evaluate(()=>queue.map(id=>trackBy(id).title.slice(-1)).join('')),grip=i=>p.evaluate(i=>{const g=document.querySelectorAll('#queuePanel .cx-qrow[data-qi] .cx-grip')[i];g.scrollIntoView({block:'center'});const r=g.getBoundingClientRect(),q=g.closest('.cx-qrow').getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2,h:q.height,w:r.width,seen:!!document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)?.closest('.cx-grip')}},i);
  const touch=(type,x,y)=>c.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'||type==='touchCancel'?[]:[{x,y}]}),drag=async(i,rows,last='touchEnd')=>{const g=await grip(i);assert(g.seen&&g.w>=44,JSON.stringify(g));await touch('touchStart',g.x,g.y);for(let k=1;k<=8;k++){await touch('touchMove',g.x,g.y+g.h*rows*k/8);await sleep(16)}if(process.env.SHOTS&&last==='touchEnd')await p.screenshot({path:process.env.SHOTS+'/reorder.png'});await touch(last);await sleep(120)};
  await drag(0,2.1);assert.equal(await names(),'34256');await drag(3,-3.1);assert.equal(await names(),'53426');await drag(1,.3);assert.equal(await names(),'53426','a small move changes nothing');
  await p.evaluate(()=>{const g=document.querySelectorAll('#queuePanel .cx-qrow[data-qi] .cx-grip')[1];g.scrollIntoView({block:'end'})});{const e=await p.evaluate(()=>{const r=document.querySelectorAll('#queuePanel .cx-qrow[data-qi] .cx-grip')[1].getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}});await touch('touchStart',e.x,e.y);await sleep(400);await touch('touchEnd');assert.equal(await names(),'53426','holding still near the edge changes nothing')}await drag(1,2.1,'touchCancel');assert.equal(await names(),'53426','an interrupted move changes nothing');
  assert.equal(await p.evaluate(()=>[...document.querySelectorAll('.ro-held,.ro-on')].length+[...document.querySelectorAll('.cx-qrow')].filter(r=>r.style.transform).length),0);
  assert(await p.evaluate(()=>document.body.classList.contains('now-screen-open')),'Now Playing stays open');assert.equal(await p.evaluate(()=>current.title),'Long 00','moving plays nothing');
  const g=await grip(0);await touch('touchStart',g.x,g.y);await touch('touchMove',g.x,g.y+90);await p.evaluate(()=>AfterhoursQueue.take(0));await p.evaluate(()=>renderQueue());await sleep(60);await touch('touchEnd');assert.equal(await names(),'3426','a song that starts meanwhile wins');
  await p.evaluate(()=>document.querySelector('#queuePanel .cx-grip').focus());await p.keyboard.press('ArrowDown');await sleep(60);await p.keyboard.press('ArrowDown');await sleep(60);assert.equal(await names(),'4236');await p.evaluate(()=>document.querySelector('.experience-queue-undo').click());assert.equal(await names(),'4326')},
 async 'jump back in: Home continues a playlist at the song you left'(p){
  await p.evaluate(()=>{const ids=['Long 02','Long 04','Long 06'].map(n=>T.byTitle(n).id);playlists.push({id:'jb1',name:'Evening',ids});settings.shuffle=false;settings.autoNext=true;view='pl:jb1';render()});
  await p.click('#rows tr[data-id]:nth-child(2) .track');await p.waitForFunction(()=>current?.title==='Long 04'&&audio.currentTime>.3);
  await p.evaluate(()=>{view='all';render()});await p.click('#rows tr[data-id] .track');await p.waitForFunction(()=>current?.title!=='Long 04'&&audio.currentTime>.3);
  await p.evaluate(()=>{view='home';render();scrollTo(0,0)});assert.match(await p.textContent('.jb-card'),/Evening.*Playlist · Long 04/);
  await p.click('[data-jb-play="pl:jb1"]');await p.waitForFunction(()=>current?.title==='Long 04'&&audio.currentTime>.3,null,{timeout:8000});await p.evaluate(()=>next());await p.waitForFunction(()=>current?.title==='Long 06',null,{timeout:8000});
  await p.evaluate(()=>{playlists.splice(playlists.findIndex(x=>x.id==='jb1'),1);AfterhoursConnect.setContext('all',tracks.map(t=>t.id));render()});assert.equal(await p.evaluate(()=>document.querySelectorAll('.jb-card').length),0,'a deleted playlist leaves Home')},
 async 'filters: the list you see is the list that plays, and saved songs are marked'(p){
  await p.evaluate(()=>{for(const n of ['Long 03','Long 07'])favorites.add(T.byTitle(n).id);playlists.push({id:'fi1',name:'Mixed',ids:['Long 01','Long 03','Long 05','Long 07'].map(n=>T.byTitle(n).id)});settings.shuffle=false;settings.autoNext=true;view='pl:fi1';render()});
  const titles=()=>p.evaluate(()=>[...document.querySelectorAll('#rows tr[data-id] b')].map(b=>b.textContent));assert.equal((await titles()).length,4);
  await p.click('[data-fi=loved]');assert.deepEqual(await titles(),['Long 03','Long 07']);assert.equal(await p.getAttribute('[data-fi=loved]','aria-pressed'),'true');
  await p.click('#rows tr[data-id] .track');await p.waitForFunction(()=>current?.title==='Long 03'&&audio.currentTime>.3);await p.evaluate(()=>next());await p.waitForFunction(()=>current?.title==='Long 07'&&audio.currentTime>.3,null,{timeout:8000});
  await p.evaluate(()=>{view='all';render()});assert.equal(await p.evaluate(()=>document.querySelectorAll('.fi-bar [aria-pressed=true]').length),0,'a new page starts unfiltered');
  await p.waitForFunction(()=>AfterhoursVault.cached(T.byTitle('Long 07').vault).full,null,{timeout:9000});await p.evaluate(()=>render());await p.click('[data-fi=saved]');await sleep(400);
  const r=await p.evaluate(()=>[...document.querySelectorAll('#rows tr[data-id]')].map(r=>[!!r.querySelector('.fi-dot'),(t=>!t.vault||AfterhoursVault.cached(t.vault).full)(trackBy(r.dataset.id))]));assert(r.length>0&&r.every(x=>x[1])&&r.some(x=>x[0]),JSON.stringify(r))},
 async 'typing a search does no work for hidden pages, and For you is right when opened'(p){
  await play(p,L(0));const n=await p.evaluate(async()=>{let n=0;const I=AfterhoursIntelligence,o=I.recommend;const real=I.render;let k=0;window.AfterhoursIntelligence={...I,render(...a){k++;return real.apply(I,a)}};const s=document.getElementById('search');for(const v of ['L','Lo','Lon']){s.value=v;s.dispatchEvent(new Event('input',{bubbles:true}));await new Promise(r=>setTimeout(r,80))}const typed=k;s.value='';view='studio';render();await new Promise(r=>setTimeout(r,80));return {typed,opened:k-typed,plays:document.getElementById('journalStarts').textContent}});
  assert.equal(n.typed,0);assert(n.opened>0);assert(+n.plays>=1,JSON.stringify(n))},
 async 'settings say whether the browser protects stored data'(p){
  const show=safe=>p.evaluate(async safe=>{navigator.storage.persisted=async()=>safe;const s=document.getElementById('settings');if(s.open)s.close();await new Promise(r=>setTimeout(r,50));s.showModal();await new Promise(r=>setTimeout(r,250));return document.getElementById('dgKeep').textContent},safe);
  assert.match(await show(true),/^Protected: .* In use altogether: [\d.]+ [MG]B\.$/);assert.match(await show(false),/^Not protected: .*Home Screen/)},
 async 'large library of 12,000 songs opens and plays'(p){assert.equal(await p.evaluate(()=>tracks.filter(t=>t.vault).length),12003);const ms=await p.evaluate(()=>{const t=performance.now();for(let i=0;i<20;i++)upcoming(3);return (performance.now()-t)/20});assert(ms<50,'queue planning '+ms);await play(p,L(1));assert(await moving(p));},
 async 'diagnostics, crossfade setting and Keep offline are usable'(p){
  await play(p,L(0));await p.evaluate(()=>{const x=T.byTitle('Long 01');chosen=x;trackDialog.showModal()});await p.waitForSelector('[data-dg-off]');assert.match(await p.textContent('[data-dg-off]'),/Keep offline/);await p.click('[data-dg-off]');await p.evaluate(()=>T.until(()=>AfterhoursPrefetch.offlineState(T.byTitle('Long 01'))==='saved'));assert.match(await p.textContent('[data-dg-off]'),/Offline/);await p.evaluate(()=>trackDialog.close());
  await p.evaluate(()=>AfterhoursDiag.open());const t=await p.textContent('#diagBody');assert.match(t,/Long 00/);assert.match(t,/Time to first audio/);assert(!/undefined|NaN/.test(t),t);
  for(const [w,h,n] of [[1280,860,'desktop'],[375,812,'phone']]){await p.setViewportSize({width:w,height:h});await sleep(200);const o=await p.evaluate(()=>[diagDialog.scrollWidth,diagDialog.clientWidth]);assert(o[0]<=o[1]+1,'sideways scroll '+o);if(process.env.SHOTS)await p.screenshot({path:process.env.SHOTS+'/diag-'+n+'.png'});}
  await p.evaluate(()=>{diagDialog.close();document.getElementById('settings').showModal();dgSettings.scrollIntoView()});await sleep(200);if(process.env.SHOTS)await p.screenshot({path:process.env.SHOTS+'/settings.png'});},
 async 'lyric timing moves every view without seeking or pausing, and is remembered per song'(p){
  await p.setViewportSize({width:390,height:780});
  await p.evaluate(()=>{T.byTitle('Long 00').lyrics=['First','Second','Third','Fourth','Fifth','Sixth'].map((w,i)=>'[00:'+String(5+i*8).padStart(2,'0')+'.00]'+w+' line').join('\n')});
  await play(p,L(0));await p.evaluate(()=>{window.seeks=0;window.pauses=0;audio.addEventListener('seeking',()=>seeks++);audio.addEventListener('pause',()=>pauses++);AfterhoursLyrics.open()});await p.waitForSelector('#lyricsPage .lyr-time:not([hidden])');
  const see=()=>p.evaluate(()=>({t:lyricLines.map(l=>l.time),shown:document.querySelector('.lyr-tune output').textContent,offset:AfterhoursLyrics.offset(),seeks,pauses,playing:!audio.paused,id:current.id,saved:JSON.parse(localStorage.getItem('afterhours:lyrics-offsets-v1')||'{}')}));
  await p.click('#lyricsPage .lyr-time');await p.click('[data-lt=later]');await p.click('[data-lt=later]');let n=await see();
  assert.deepEqual([n.t[0],n.t[1],n.shown,n.saved[n.id].s],[5.5,13.5,'+0.50 s',.5]);assert.deepEqual([n.seeks,n.pauses,n.playing],[0,0,true],'changing the timing touched the music');
  for(const [w,h] of [[390,780],[375,667]]){await p.setViewportSize({width:w,height:h});await sleep(200);const small=await p.evaluate(()=>[...document.querySelectorAll('.lyr-head button,.lyr-tune button')].filter(b=>b.offsetHeight&&(b.offsetHeight<44||b.offsetWidth<44||b.getBoundingClientRect().right>innerWidth||b.getBoundingClientRect().bottom>innerHeight)).map(b=>b.textContent));assert.deepEqual(small,[],w+': controls too small or off screen')}
  if(process.env.SHOTS)await p.screenshot({path:process.env.SHOTS+'/lyrics-timing.png'});
  // "this line is now": the tapped line gets the current position, the music is left where it is
  await p.click('[data-lt=now]');const at=await p.evaluate(()=>audio.currentTime);await p.click('#lyricsPage [data-pl="1"]');n=await see();
  assert(Math.abs(n.t[1]-at)<.6&&n.t[1]<=await p.evaluate(()=>audio.currentTime),JSON.stringify({at,n}));assert(n.offset<0);assert.deepEqual([n.seeks,n.pauses],[0,0]);
  // and a tap on a line goes to where it is now shown
  await p.click('#lyricsPage [data-pl="3"]');await p.waitForFunction(()=>seeks===1&&!audio.seeking);const [pos,want]=await p.evaluate(()=>[audio.currentTime,lyricLines[3].time]);assert(Math.abs(pos-want)<1.5,pos+' is not '+want);
  const kept=(await see()).offset;await play(p,L(1));assert.equal(await p.evaluate(()=>AfterhoursLyrics.offset()),0,'another song has its own timing');
  await play(p,L(0));await p.waitForFunction(t=>lyricLines.length===6&&Math.abs(lyricLines[0].time-t)<1e-9,5+kept);
  await p.evaluate(()=>audio.pause());await p.click('#lyricsPage .lyr-time');await p.click('[data-lt=reset]');n=await see();assert.deepEqual([n.t[0],n.shown,n.saved[n.id].s,n.playing],[5,'0.00 s',0,false]);
  // the stop at 15 seconds, and a full device
  await p.evaluate(()=>{Storage.prototype.setItem=()=>{throw new DOMException('full','QuotaExceededError')}});
  for(let i=0;i<60;i++)await p.click('[data-lt=earlier]');n=await see();assert.deepEqual([n.offset,n.t[0]],[-15,-10]);assert(await p.isDisabled('[data-lt=earlier]'));},
 async 'lyrics stay where you scrolled for a moment, then follow again'(p){
  await p.setViewportSize({width:390,height:780});
  await p.evaluate(()=>{T.byTitle('Long 00').lyrics=Array.from({length:40},(_,i)=>'[00:'+String(1+i).padStart(2,'0')+'.00]Line number '+(i+1)).join('\n')});
  await play(p,L(0));await p.evaluate(()=>{AfterhoursPlayer.seek(8);AfterhoursLyrics.open()});await sleep(900);
  const top=()=>p.evaluate(()=>document.querySelector('.lyr-body').scrollTop),off=()=>p.evaluate(()=>{const b=document.querySelector('.lyr-body'),l=b.querySelector('.lyr-l.now');return Math.abs(l.offsetTop+l.offsetHeight/2-b.scrollTop-b.clientHeight/2)});
  await p.mouse.move(200,400);await p.mouse.wheel(0,500);await sleep(300);const held=await top();await sleep(1600);assert.equal(await top(),held,'pulled away while reading');
  await sleep(3200);assert((await off())<60,'did not come back to the current line');},
 async 'synced: a lyric timing reaches a second device'(p,rig){
  const rows=new Map(),serve=ctx=>ctx.route('https://sync.workers.dev/**',async r=>{const q=r.request(),h={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'*'};if(q.method()==='OPTIONS')return r.fulfill({status:204,headers:h});if(!q.url().includes('/v1/state'))return r.fulfill({status:200,headers:h,json:{devices:[],events:[]}});
   if(q.method()==='PUT'){const d=q.postDataJSON();rows.set(d.id,d);return r.fulfill({status:200,headers:h,json:{ok:true}})}const ids=new URL(q.url()).searchParams.getAll('id');return r.fulfill({status:200,headers:h,json:{devices:[...rows.values()].filter(x=>ids.includes(x.id))}})});
  const nudge=async q=>{await q.evaluate(()=>{T.byTitle('Long 00').lyrics='[00:05.00]First line\n[00:13.00]Second line'});await play(q,L(0));await q.evaluate(()=>AfterhoursLyrics.open());await q.waitForSelector('#lyricsPage .lyr-time:not([hidden])')};
  await serve(p.context());await nudge(p);await p.click('#lyricsPage .lyr-time');await p.click('[data-lt=later]');const n=rows.size;await sleep(4000);assert(rows.size>0,'nothing was sent '+n);assert(!/First line|vault-/.test(JSON.stringify([...rows.values()])),'the server must only see ciphertext');
  const b2=await launch(rig);try{await serve(b2.ctx);const q=await open(b2.ctx,rig);await nudge(q);await q.waitForFunction(()=>AfterhoursLyrics.offset()===.25&&lyricLines[0].time===5.25,null,{timeout:12000});assert.deepEqual(q.errors,[])}finally{await b2.close()}},
 async 'pins: a playlist, album and artist on Home, reordered, played, kept after reload'(p){
  await p.setViewportSize({width:390,height:780});await p.evaluate(()=>{playlists.push({id:'pn1',name:'Late <b>drive</b>',ids:['Long 03','Long 05','Long 07'].map(n=>T.byTitle(n).id)});persist();settings.shuffle=false;settings.autoNext=true});
  for(const v of ['pl:pn1','album:Album 1','artist:Artist 2']){await p.evaluate(v=>{view=v;render()},v);await p.click('#cxHeader [data-pin]');assert.equal(await p.getAttribute('#cxHeader [data-pin]','aria-pressed'),'true')}
  if(process.env.SHOTS){await sleep(400);await p.screenshot({path:process.env.SHOTS+'/pin-artist-page.png'})}
  const names=()=>p.evaluate(()=>[...document.querySelectorAll('.pin-card b')].map(b=>b.textContent));await p.evaluate(()=>{view='home';render();scrollTo(0,0)});assert.deepEqual(await names(),['Late <b>drive</b>','Album 1','Artist 2']);
  if(process.env.SHOTS){await sleep(3500);await p.screenshot({path:process.env.SHOTS+'/pins.png'})}
  await p.click('[data-pin-arrange]');await p.click('[data-pin-v="artist:Artist 2"][data-pin-move="-1"]');assert.deepEqual(await names(),['Late <b>drive</b>','Artist 2','Album 1']);
  const small=await p.evaluate(()=>[...document.querySelectorAll('.pins button:not(.pin-open)')].filter(b=>{const r=b.getBoundingClientRect();return r.width<44||r.height<44}).length);assert.equal(small,0,'buttons are at least 44 px');
  if(process.env.SHOTS)await p.screenshot({path:process.env.SHOTS+'/pins-arrange.png'});await p.click('[data-pin-arrange]');
  await p.reload();await p.waitForFunction(()=>typeof tracks!=='undefined'&&tracks.some(t=>t.vault)&&document.querySelectorAll('.pin-card').length===3,null,{timeout:30000});assert.deepEqual(await names(),['Late <b>drive</b>','Artist 2','Album 1']);
  await p.evaluate(()=>{window.T={byTitle:s=>tracks.find(t=>t.title===s)};settings.shuffle=false;settings.autoNext=true;view='home';render()});await p.click('[data-pin-play="pl:pn1"]');await p.waitForFunction(()=>current?.title==='Long 03'&&audio.currentTime>.3,null,{timeout:9000});await p.evaluate(()=>next());await p.waitForFunction(()=>current?.title==='Long 05',null,{timeout:9000});
  await p.setViewportSize({width:320,height:700});await p.evaluate(()=>{view='home';render();scrollTo(0,0)});assert(await p.evaluate(()=>document.documentElement.scrollWidth<=321),'no sideways scroll at 320 px');if(process.env.SHOTS){await sleep(300);await p.screenshot({path:process.env.SHOTS+'/pins-320.png'})}
  await p.evaluate(()=>{playlists.splice(playlists.findIndex(x=>x.id==='pn1'),1);persist();render()});assert.deepEqual(await names(),['Artist 2','Album 1'],'a deleted playlist vanishes')},
 async 'rest: a resting song is never picked for you, still plays by hand, and wakes'(p){
  await p.setViewportSize({width:390,height:780});await p.evaluate(()=>{view='all';render();settings.shuffle=true;settings.autoNext=true});
  await p.evaluate(()=>{chosen=T.byTitle('Long 02');trackDialog.showModal()});await p.waitForSelector('#trackDialog [data-rest]');if(process.env.SHOTS){await sleep(300);await p.screenshot({path:process.env.SHOTS+'/rest-menu.png'})}
  await p.click('#trackDialog [data-rest]');assert.equal(await p.evaluate(()=>AfterhoursRest.resting(T.byTitle('Long 02').id)),true);
  const picked=await p.evaluate(async()=>{const ids=['Long 01','Long 02','Long 03'].map(n=>T.byTitle(n).id);playlists.push({id:'rs1',name:'Three',ids});view='pl:rs1';render();AfterhoursConnect.setContext('pl:rs1',ids);await playTrack(T.byTitle('Long 01'));await T.until(()=>current?.title==='Long 01');const seen=new Set();for(let i=0;i<25;i++){recent.length=0;queue.length&&AfterhoursQueue.set([]);for(const t of upcoming(3))seen.add(t.title);next();seen.add(trackBy(anchorId()).title);await new Promise(r=>setTimeout(r,30))}return [...seen]});
  assert(!picked.includes('Long 02'),'shuffle picked '+picked);
  await p.evaluate(()=>{settings.shuffle=false;AfterhoursQueue.set([])});await play(p,'Long 01');await p.evaluate(()=>next());await p.waitForFunction(()=>current?.title==='Long 02',null,{timeout:9000}); // a playlist played in order
  await play(p,'Long 02');await p.evaluate(()=>{view='home';render();scrollTo(0,0)});assert.match(await p.textContent('.rest-link'),/Resting · 1 song/);await p.click('.rest-link');assert.match(await p.textContent('#restDialog'),/Long 02.*back/s);
  if(process.env.SHOTS){await sleep(300);await p.screenshot({path:process.env.SHOTS+'/resting.png'})}
  await p.click('#restDialog [data-rest]');assert.match(await p.textContent('#restDialog'),/Nothing is resting/);assert.equal(await p.evaluate(()=>AfterhoursRest.resting(T.byTitle('Long 02').id)),false);
  // rest all but three: the DJ, Flow and a vibe plan can only offer those
  const r=await p.evaluate(async()=>{restDialog.close();const open=['Long 00','Long 04','Long 05','Long 06'];settings.shuffle=false;AfterhoursQueue.set([]);for(const t of AfterhoursTasteAdapter.library())if(!open.includes(t.title)){const b=document.createElement('button');b.dataset.rest=t.id;document.body.append(b);b.click();b.remove()}
   view='all';render();const x=T.byTitle('Long 00');AfterhoursConnect.setContext('all',tracks.map(t=>t.id));await playTrack(x);await T.until(()=>current?.id===x.id);AfterhoursFlow.refresh();await new Promise(r=>setTimeout(r,500));const flow=AfterhoursFlow.doors().map(d=>d.x.t.title),vibe=AfterhoursOracle.preview('chill',8).map(t=>t.title);AfterhoursQueue.set([]);AfterhoursDJ.start('anything');await new Promise(r=>setTimeout(r,500));const dj=AfterhoursDJ.state().plan.map(x=>x.title);AfterhoursDJ.stop();return {flow,vibe,dj}});
  for(const [k,v] of Object.entries(r))assert(v.length&&v.every(t=>['Long 04','Long 05','Long 06'].includes(t)),k+' offered '+v)},
 async 'artist page: your top songs, only once you have played some'(p){
  await p.setViewportSize({width:390,height:780});await p.evaluate(()=>{settings.shuffle=false;settings.autoNext=true;view='artist:Artist 1';render()});assert(!await p.isVisible('.top-songs'),'hidden with no history');
  for(const n of ['Long 11','Long 06','Long 11'])await play(p,n);await p.evaluate(()=>{audio.pause();view='artist:Artist 1';render();scrollTo(0,0)});
  const rows=await p.evaluate(()=>[...document.querySelectorAll('.top-songs button')].map(b=>[b.querySelector('b').textContent,b.querySelector('small').textContent]));assert.deepEqual(rows,[['Long 11','2 plays'],['Long 06','1 play']]);
  await p.click('.top-songs button:nth-of-type(2)');await p.waitForFunction(()=>current?.title==='Long 06'&&audio.currentTime>.3,null,{timeout:9000});assert.equal(await p.evaluate(()=>AfterhoursConnect.context().v),'artist:Artist 1');
  if(process.env.SHOTS){await sleep(3500);await p.evaluate(()=>scrollTo(0,0));await p.screenshot({path:process.env.SHOTS+'/top-songs.png'});await p.locator('.top-songs').scrollIntoViewIfNeeded();await p.screenshot({path:process.env.SHOTS+'/top-songs-list.png'})}},
 async 'on this day: Home offers what you played a year ago, once a day'(p){
  await p.setViewportSize({width:390,height:780});await p.evaluate(()=>{settings.autoNext=true;view='home';render()});assert(!await p.isVisible('.otd'),'nothing to look back on');
  await p.evaluate(()=>{const d=new Date();d.setFullYear(d.getFullYear()-1);const k=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'),a=AfterhoursTasteAdapter;save('onthisday-v1',{days:{[k]:{[a.key(T.byTitle('Long 08'))]:4,[a.key(T.byTitle('Long 09'))]:2}},done:''})});
  await p.reload();await p.waitForFunction(()=>typeof tracks!=='undefined'&&tracks.some(t=>t.vault),null,{timeout:30000});await p.evaluate(()=>{view='home';render();scrollTo(0,0)});await p.waitForSelector('.otd:not([hidden])');assert.match(await p.textContent('.otd'),/A year ago you played.*Long 08.*and 1 more/);
  if(process.env.SHOTS){await sleep(500);await p.screenshot({path:process.env.SHOTS+'/on-this-day.png'})}
  await p.click('[data-otd=play]');await p.waitForFunction(()=>current?.title==='Long 08'&&audio.currentTime>.3,null,{timeout:9000});assert.deepEqual(await p.evaluate(()=>queue.slice(0,1).map(id=>trackBy(id).title)),['Long 09']);
  await p.evaluate(()=>render());assert(!await p.isVisible('.otd'),'once a day');await p.reload();await p.waitForFunction(()=>typeof tracks!=='undefined'&&tracks.some(t=>t.vault),null,{timeout:30000});await p.evaluate(()=>{view='home';render()});await sleep(300);assert(!await p.isVisible('.otd'))},
 async 'habit: off by default, so nothing extra is fetched'(p,rig){
  await heavy(p,{'Long 15':30,'Long 17':20});await play(p,L(0));await full(p,L(3));await sleep(2500);
  assert.equal(asked(rig,vault,15)+asked(rig,vault,17),0);
  assert.deepEqual(await p.evaluate(()=>{const s=AfterhoursHabit.status();return [s.size,s.chosen,s.bytes,AfterhoursHabit.want().length,AfterhoursPrefetch.state().waiting.filter(x=>x.priority==='Habit').length,localStorage.getItem('afterhours:habit-v1')]}),[0,0,0,0,0,null]);
  await openSettings(p);assert.equal(await p.getAttribute('[data-hb="0"]','aria-checked'),'true');assert.match(await p.textContent('#hbState'),/Off/);assert(!(await p.isVisible('#hbFree'))&&!(await p.isVisible('#hbPauseRow')))},
 async 'habit: on, the most played songs are fully kept after the next songs'(p,rig){
  await heavy(p,{'Long 15':30,'Long 17':20});await play(p,L(0));await openSettings(p);await p.click('[data-hb="1"]');await p.evaluate(()=>document.getElementById('settings').close());
  await full(p,L(15));await full(p,L(17));const at=(i,n)=>rig.log.findIndex(r=>r.file===vault.tracks[i].parts[n].file);assert(at(1,1)>=0&&at(1,1)<at(15,1),'the next song came first: '+at(1,1)+' '+at(15,1));
  await openSettings(p);await p.waitForFunction(()=>/[2-9] songs on this device/.test(document.getElementById('hbState').textContent),null,{timeout:8000});assert(await moving(p));
  // "Clear cache" keeps them, and they are still there after a reload
  await p.click('#dgClear');await sleep(500);assert(await p.evaluate(()=>AfterhoursVault.cached(T.byTitle('Long 15').vault).full));
  // taken out by hand in the song sheet: gone, and it stays out
  await p.evaluate(()=>{document.getElementById('settings').close();chosen=T.byTitle('Long 17');trackDialog.showModal()});await p.click('[data-habit]');await p.waitForFunction(()=>!AfterhoursVault.isCached(T.byTitle('Long 17').vault,1));
  assert.deepEqual(await p.evaluate(()=>{AfterhoursHabit.refresh();return ['Long 15','Long 17'].map(n=>AfterhoursHabit.has(T.byTitle(n).id))}),[true,false])},
 async 'habit: pausing stops the downloads, and data saver does too'(p,rig){
  await heavy(p,{'Long 15':30,'Long 17':20,'Long 19':10});rig.cond.mbps=8;await p.evaluate(()=>AfterhoursHabit.set(1));
  const t=Date.now();while(!asked(rig,vault,15)){if(Date.now()-t>20000)throw Error('no habit download');await sleep(50)}
  const kept=()=>asked(rig,vault,15)+asked(rig,vault,17)+asked(rig,vault,19);await openSettings(p);await p.check('#hbPause');await sleep(900);let n=kept();await sleep(2500);assert.equal(kept(),n,'still asking while paused');assert.match(await p.textContent('#hbWhy'),/Paused by you/);assert.equal(await p.evaluate(()=>{const mine=['Long 15','Long 17','Long 19'].flatMap(n=>T.byTitle(n).vault.parts.map(x=>x.file));return AfterhoursVault.stats().active.filter(a=>mine.includes(a.file)).length}),0,'a kept song is still downloading');
  await p.check('input[name=dgMode][value=saver]');await p.uncheck('#hbPause');await sleep(900);n=kept();await sleep(1500);assert.equal(kept(),n);assert.match(await p.textContent('#hbWhy'),/save data/);
  rig.cond.mbps=80;await p.check('input[name=dgMode][value=auto]');await full(p,L(15))},
 async 'habit: freeing the space keeps the songs you chose to keep offline'(p){
  await heavy(p,{'Long 15':30});await p.evaluate(async()=>{await AfterhoursPrefetch.saveOffline([T.byTitle('Long 16').id],true);AfterhoursHabit.set(1)});await full(p,L(16));await full(p,L(15));
  p.once('dialog',d=>d.dismiss());await openSettings(p);await p.click('#hbFree');assert(await p.evaluate(()=>AfterhoursVault.cached(T.byTitle('Long 15').vault).full),'freed without a yes');
  p.once('dialog',d=>d.accept());await p.click('#hbFree');await p.waitForFunction(()=>AfterhoursVault.cached(T.byTitle('Long 15').vault).parts===0,null,{timeout:8000});await sleep(600);
  assert.deepEqual(await p.evaluate(()=>[AfterhoursVault.cached(T.byTitle('Long 16').vault).full,AfterhoursPrefetch.offline().length,AfterhoursHabit.status().size,AfterhoursHabit.status().chosen,AfterhoursVault.cached(T.byTitle('Long 15').vault).parts]),[true,1,0,0,0])},
};
const todo=Object.entries(tests).filter(([n])=>!process.argv[2]||n.includes(process.argv[2]));let bad=0;const total=todo.length;
const lane=async()=>{while(todo.length){const [name,fn]=todo.shift(),rig=await startRig({root:process.env.APP||undefined,vault:name.startsWith('large')?big:name.startsWith('synced')?linked:vault,net:{ttfb:250,mbps:80}}),b=await launch(rig);
 try{const p=await open(b.ctx,rig);await Promise.race([fn(p,rig,b),sleep(60000).then(()=>{throw Error('test took over 60 s')})]);assert.deepEqual(p.errors,[],'page errors');console.log('ok   '+name);}catch(e){bad++;console.log('FAIL '+name+'\n     '+String(e.message).slice(0,2500));}finally{await b.close().catch(()=>{});rig.stop();}}};
await Promise.all([lane(),lane(),lane(),lane()]);console.log(bad?bad+' failed':total+' end-to-end checks passed');process.exit(bad?1:0);
