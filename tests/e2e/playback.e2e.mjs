// End-to-end playback checks in real Chromium with synthetic audio. Usage: node tests/e2e/playback.e2e.mjs [name filter]
import assert from 'node:assert';
import {longestClockGap} from './clock-gap.mjs';
import fs from 'node:fs';
import {buildVault,startRig,launch,open,sleep,PASS,TOKEN} from './rig.mjs';
const vault=buildVault({long:22,short:6}),big=buildVault({long:3,short:0,longSeconds:20,filler:12000}),linked=buildVault({long:6,short:0,longSeconds:20,statsSync:{secret:'ab'.repeat(32),endpoint:'https://sync.workers.dev'}}),L=i=>'Long '+String(i).padStart(2,'0');
const shaped=buildVault({long:0,short:0,longSeconds:30,shaped:2});
const nowPlaying=async(p,t='Shaped 0')=>{await p.setViewportSize({width:390,height:844});await sleep(300);await play(p,t);await p.evaluate(()=>document.getElementById('mobileNow').click());await p.waitForFunction(()=>AfterhoursRoom.state().open&&!AfterhoursRoom.state().moving)},held=p=>p.evaluate(async()=>{await AfterhoursVault.holdBlob(current.vault);await T.until(()=>AfterhoursPassages.state().wave)});
const play=(p,t)=>p.evaluate(t=>{const x=T.byTitle(t);return T.start(x.id,()=>playTrack(x))},t);
const full=(p,t)=>p.evaluate(t=>T.until(()=>AfterhoursVault.cached(T.byTitle(t).vault).full),t);
const lib=p=>p.evaluate(()=>{view='all';render()}),cachedAll=async(p,...ts)=>{for(const t of ts)await p.evaluate(async t=>{const v=T.byTitle(t).vault;for(let i=0;i<v.parts.length;i++)await AfterhoursVault.prefetch(v,i)},t)};
const moving=p=>p.evaluate(async()=>{const x=audio.currentTime;await new Promise(r=>setTimeout(r,500));return !audio.paused&&audio.currentTime>x+.2});
const heavy=(p,o)=>p.evaluate(o=>{const A=AfterhoursTasteAdapter,read=A.journal,extra={};for(const [n,count] of Object.entries(o))extra[A.key(T.byTitle(n))]={count,last:Date.now()};
 A.journal=()=>{const j=read();return {...j,tracks:{...j.tracks,...extra}}};view='all';render();AfterhoursQueue.set(['Long 01','Long 02','Long 03'].map(n=>T.byTitle(n).id))},o); // a listening history, and known next songs
const asked=(rig,v,i)=>rig.log.filter(r=>v.tracks[i].parts.slice(1).some(x=>x.file===r.file)).length; // past the opening, which loading ahead may take anyway
const openSettings=p=>p.evaluate(async()=>{document.getElementById('settings').showModal();await new Promise(r=>setTimeout(r,200));document.querySelector('.qt-part[data-name=Playback]').open=true;document.getElementById('hbBox').scrollIntoView()});
// Scrolls a long list by hand: to where row i must be, going by the height of the whole list.
const toRow=async(p,i)=>{await p.evaluate(i=>{const b=document.getElementById('rows').getBoundingClientRect();scrollTo({top:b.top+scrollY+b.height*(i+.5)/list().length-innerHeight/2,behavior:'instant'})},i);await sleep(250)};
// What is wrong with the rows on screen now, or ''. Every row must be the song its number says, in order, without holes.
const rowsWrong=p=>p.evaluate(()=>window.__wrong=()=>{const l=__list,b=document.getElementById('rows').getBoundingClientRect(),r=[...document.querySelectorAll('#rows tr[data-id]')].filter(r=>{const q=r.getBoundingClientRect();return q.bottom>0&&q.top<innerHeight}),i=r.map(r=>r.ariaRowIndex-2);if(b.top>=innerHeight||b.bottom<=0)return '';if(!r.length)return 'blank at '+scrollY;
 if(i.some((x,k)=>k&&x!==i[k-1]+1))return 'hole '+i;const bad=r.findIndex((r,k)=>l[i[k]].id!==r.dataset.id);if(bad>=0)return 'wrong song in row '+i[bad];const top=r[0].getBoundingClientRect().top,end=r.at(-1).getBoundingClientRect().bottom;return top>Math.max(0,b.top)+1?'blank above '+top:end<Math.min(innerHeight,b.bottom)-1?'blank below '+end:''});
const tests={
 async 'search: find an instrumental of a song already in the library'(p){
  await p.route(u=>u.hostname==='itunes.apple.com',r=>r.fulfill({contentType:'application/json',body:JSON.stringify({results:[{wrapperType:'track',kind:'song',trackName:'Long 01',artistName:'Fixture Artist',collectionName:'Fixture Album',artistId:101,collectionId:201,trackTimeMillis:60000},{wrapperType:'track',kind:'song',trackName:'Long 01',artistName:'Fixture Artist',collectionName:'Instrumental Versions',artistId:101,collectionId:202,trackTimeMillis:60000}]})}));
  await p.evaluate(()=>{const t=T.byTitle('Long 01');t.artist='Fixture Artist';view='all';render();AfterhoursConnect.openTrack(t)});
  const playbackBefore=await p.evaluate(()=>({request:playRequest,id:current?.id||null,paused:audio.paused}));
  await p.click('#trackDialog .qt-rest');await p.click('#cxSheetActions [data-s=versions]');await p.click('#faVersions [data-version=Instrumental]');
  assert.equal(await p.inputValue('#search'),'Long 01 Fixture Artist Instrumental');
  await p.waitForSelector('.fa-song .fa-act');
  assert.equal(await p.locator('.fa-song').count(),1,'only the requested version is displayed');
  assert.equal(await p.locator('.fa-song .fa-act.lib').count(),0,'an instrumental album is not the original recording');
  assert.match(await p.locator('.fa-song .fa-act').innerText(),/Get/,'it can be downloaded');
  await p.click('.fa-note [data-fa-import]');await p.waitForSelector('#importDialog[open]');
  assert.deepEqual(await p.evaluate(()=>({request:playRequest,id:current?.id||null,paused:audio.paused})),playbackBefore,'discovery leaves the existing player untouched');
 },
 async 'search: another version of a song you own is sent to the importer'(p){
  const song=(trackName,collectionName,collectionId,secs)=>({wrapperType:'track',kind:'song',trackName,artistName:'Artist 1',collectionName,artistId:101,collectionId,trackTimeMillis:secs*1000}),sent=[];
  await p.route(u=>u.hostname==='itunes.apple.com',r=>r.fulfill({contentType:'application/json',body:JSON.stringify({results:[song('Long 01','Album 1',201,60),song('Long 01 (Acoustic)','Sessions',202,61),song('Something else','Album 1',201,99)]})}));
  await p.route(u=>u.hostname==='afterhours-https-import.onrender.com',r=>{const q=r.request(),h={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*'};if(q.method()==='OPTIONS')return r.fulfill({status:204,headers:h});const at=new URL(q.url()).pathname;if(at==='/v1/request'){sent.push(q.postDataJSON());return r.fulfill({status:202,headers:h,json:{status:'queued',requestNumber:77}})}if(at==='/v1/grab')return r.fulfill({status:404,headers:h,json:{error:'Not found'}}); // an importer from before it: the exact recording is matched and requested
   return r.fulfill({headers:h,json:{busy:false,queue:[77],recentAttempts:[]}})});
  await p.evaluate(()=>{localStorage['afterhours:importer-key-v1']='"synthetic"';const rec=(n,title,duration,album)=>({id:`00000000-0000-4000-8000-00000000000${n}`,title,artist:'Artist 1',duration,releases:[{id:`00000000-0000-4000-8000-00000000001${n}`,title:album}]});
   AfterhoursStats.metadata=async()=>({recordings:[rec(1,'Long 01',60,'Album 1'),rec(2,'Long 01',61,'Acoustic Sessions'),rec(3,'Long 01 (acoustic)',61,'Sessions')]})});
  await p.fill('#search','long 01');
  await p.click('.fa-song [data-fa-versions]');await p.waitForSelector('#faVersions [data-fv]');
  assert.deepEqual(await p.locator('#faVersions .fa-song strong').allInnerTexts(),['Long 01','Long 01 (Acoustic)'],'versions of this song only');
  assert.deepEqual(await p.locator('#faVersions .fa-act').allInnerTexts(),['▶','＋ Get'],'yours plays, the other can be fetched');
  if(process.env.SHOTS)await p.screenshot({path:process.env.SHOTS+'/versions.png'});
  await p.click('#faVersions [data-fv="1"]');await p.check('#faConsentBox');await p.click('#faConsent [data-yes]');
  await p.waitForFunction(()=>/Queued/.test(document.querySelector('#faVersions [data-fv="1"]').textContent));
  assert.deepEqual(sent.map(x=>[x.title,x.album,x.duration,x.licenseConfirmed]),[['Long 01 (acoustic)','Sessions',61,true]],'the exact version is asked for, once');
  assert.equal(await p.evaluate(()=>!!AfterhoursTracker.inLibrary(AfterhoursDiscovery.requests()[0])),false,'the copy you had does not count as its arrival');
  const before=await p.evaluate(()=>[playRequest,current?.id||null,audio.paused]);
  // It lands: the number the importer gave is what counts.
  await p.evaluate(()=>{const t={...tracks.find(t=>t.title==='Long 01'),id:'landed',title:'Long 01 (acoustic)',album:'Sessions',duration:61};t.vault={...t.vault,requestNumber:77};tracks=[...tracks,t]});
  await p.waitForFunction(()=>document.querySelector('#faVersions [data-fv="1"]').textContent==='▶');
  assert.deepEqual(await p.evaluate(()=>[playRequest,current?.id||null,audio.paused]),before,'it waits for you to play it');
 },
 async 'search: an artist comes first, with all their songs and albums, also when Soulseek has nothing for the name'(p){
  const song=(trackName,artistName,c)=>({wrapperType:'track',kind:'song',trackName,artistName,collectionName:'Record '+c,artistId:1,collectionId:c,trackTimeMillis:180000+c*1e4}),urls=[];let broken=false;
  const mix=[song('One','Nova Kane & Other',1),song('Two','Nova Kane',2),song('Three (feat. Nova Kane)','Guest',3),song('Nova','Someone',4)];
  await p.route(u=>u.hostname==='itunes.apple.com',r=>{const u=new URL(r.request().url());urls.push(u);if(broken)return r.abort();const t=u.searchParams;return r.fulfill({contentType:'application/json',body:JSON.stringify({results:t.get('id')?[song('Two','Nova Kane',2)]:t.get('attribute')?[...mix,song('Four','Nova Kane',5),song('Not theirs','Nova Kanes',6)]:mix})})});
  await p.route(u=>u.hostname==='afterhours-https-import.onrender.com',r=>{const h={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*'};if(r.request().method()==='OPTIONS')return r.fulfill({status:204,headers:h});return r.fulfill({headers:h,json:new URL(r.request().url()).pathname==='/v1/search'?{state:'done',items:[]}:{busy:false,queue:[],recentAttempts:[]}})});
  await p.evaluate(()=>{localStorage['afterhours:importer-key-v1']='"synthetic"'});
  await p.fill('#search','nova kan');await p.waitForSelector('.fa-who');assert.match(await p.locator('.fa-who').innerText(),/Nova Kane/);
  assert(await p.evaluate(()=>document.querySelector('.fa-who').getBoundingClientRect().top<document.querySelector('.fa-panel .fa-song').getBoundingClientRect().top),'the artist stands above the songs');
  assert(await p.locator('.fa-by').isHidden());await p.click('.fa-ask');await p.waitForSelector('.fa-by:visible');assert.equal(await p.locator('.fa-by').innerText(),'See songs by Nova Kane');
  if(process.env.SHOTS)await p.screenshot({path:process.env.SHOTS+'/artist.png',fullPage:true});
  await p.click('.fa-by');const names=()=>p.locator('.fa-panel .fa-song strong').allInnerTexts(),seen=n=>p.waitForFunction(n=>document.querySelectorAll('.fa-panel .fa-song').length===n&&document.querySelector('[data-fa-back]'),n);
  await seen(4);assert.deepEqual((await names()).sort(),['Four','One','Three (feat. Nova Kane)','Two'],'theirs only');assert.equal(await p.locator('.fa-panel .fa-album').count(),4);
  if(process.env.SHOTS)await p.screenshot({path:process.env.SHOTS+'/artist-page.png',fullPage:true});
  await p.locator('.fa-album',{hasText:'Record 2'}).click();await seen(1);await p.click('[data-fa-back]');await seen(4);await p.click('[data-fa-back]');await p.waitForSelector('.fa-who');
  await p.fill('#search','ai artists');await p.waitForSelector('[data-fa-ai]');assert.equal(await p.locator('[data-fa-ai]').count(),6);assert.match(await p.locator('.fa-panel').innerText(),/reported as made with AI/);await p.waitForFunction(()=>!document.querySelector('.fa-panel .fa-song'));assert.doesNotMatch(await p.locator('.fa-panel').innerText(),/Nothing in the catalogue/);
  if(process.env.SHOTS)await p.screenshot({path:process.env.SHOTS+'/ai.png',fullPage:true});
  broken=true;await p.click('[data-fa-ai="0"]');await p.waitForFunction(()=>/Couldn’t load that artist/.test(document.getElementById('toast').textContent));
  assert.equal(await p.locator('.fa-panel .fa-skel').count(),0);assert(urls.some(u=>u.searchParams.get('attribute')==='artistTerm'&&u.searchParams.get('term')==='Xania Monet'),'their own songs are asked for');
 },
 async 'search: a remembered line finds the song, yours first, then any other'(p){
  const asks=[];let status=200;
  await p.route(u=>u.hostname==='itunes.apple.com',r=>r.fulfill({contentType:'application/json',body:JSON.stringify({results:[{wrapperType:'track',kind:'song',trackName:'Catalogue song',artistName:'Else',collectionName:'C',artistId:1,collectionId:1,trackTimeMillis:60000}]})}));
  await p.route(u=>u.hostname==='afterhours-https-import.onrender.com',r=>{const h={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*'};if(r.request().method()==='OPTIONS')return r.fulfill({status:204,headers:h});if(new URL(r.request().url()).pathname!=='/v1/lyrics')return r.fulfill({headers:h,json:{busy:false,queue:[],recentAttempts:[]}});
   asks.push(r.request().postDataJSON().text);return r.fulfill({status,headers:h,json:status===200?{items:[{title:'Long 02',artist:'Artist 2',album:'x',duration:200,art:'',line:'blue paper boats'},{title:'Harbour <i>',artist:'Ann',album:'Sea',duration:200,art:'',line:'blue paper boats / are sailing home'}]}:{error:'x'}})});
  await p.evaluate(async()=>{localStorage['afterhours:importer-key-v1']='"synthetic"';const id=T.byTitle('Long 01').id,d=await new Promise(r=>{const q=indexedDB.open('afterhours-lyrics',1);q.onupgradeneeded=()=>q.result.createObjectStore('lyrics',{keyPath:'id'});q.onsuccess=()=>r(q.result)});
   await new Promise(r=>{const t=d.transaction('lyrics','readwrite');t.objectStore('lyrics').put({id,source:'lrclib',synced:'[00:01.00]Blue paper boats\n[00:04.00]are sailing home',at:Date.now()});t.oncomplete=r});d.close();view='all';render()});
  const rows=()=>p.locator('.fa-lyr .fa-song'),n=k=>p.waitForFunction(k=>document.querySelectorAll('.fa-lyr .fa-song').length===k,k);
  await p.fill('#search','paper boats');await n(1);assert.match(await rows().first().innerText(),/Long 01[\s\S]*In your library[\s\S]*Blue paper boats/);await sleep(900);assert.deepEqual(asks,[],'two words are looked up on this device only');
  await p.fill('#search','blue paper boats');await p.waitForSelector('[data-lyr-ask]');await sleep(900);assert.deepEqual(asks,[],'three words wait for a tap');
  await p.fill('#search','blue paper boats are sailing');await n(3);assert.deepEqual(asks,['blue paper boats are sailing'],'asked once, when typing stops');
  assert.deepEqual(await p.locator('.fa-lyr .fa-act').allInnerTexts(),['▶','▶','＋ Get']);assert.match(await rows().nth(2).innerText(),/Harbour <i>/);
  await p.waitForSelector('.fa-panel .fa-song');assert(await p.evaluate(()=>document.querySelector('.fa-lyr').getBoundingClientRect().bottom<=document.querySelector('.fa-panel').getBoundingClientRect().top),'above the catalogue');
  if(process.env.SHOTS){await p.screenshot({path:process.env.SHOTS+'/lyrics.png'});await p.setViewportSize({width:390,height:844});await sleep(400);await p.screenshot({path:process.env.SHOTS+'/lyrics-phone.png'});await p.setViewportSize({width:1280,height:800})}
  await p.click('[data-fl="0"]');await p.waitForFunction(()=>current?.title==='Long 01');
  await p.evaluate(()=>{document.querySelector('.fa-lyr')});await p.click('[data-fl="2"]');await p.waitForSelector('#faConsent[open]');await p.click('#faConsent [data-no]');
  await p.fill('#search','play my songs from 2019');await sleep(900);assert.equal(await p.locator('.fa-lyr').count(),0);assert.equal(asks.length,1,'a question about your own history is never sent');
  status=503;await p.fill('#search','some other words entirely here');await p.waitForFunction(()=>/Try again/.test(document.querySelector('.fa-lyr')?.textContent));
  status=404;await p.click('[data-lyr-ask]');await p.waitForFunction(()=>document.querySelector('.fa-lyr').textContent==='');
  await p.fill('#search','');await p.waitForFunction(()=>!document.querySelector('.fa-lyr'));
 },
 async 'search: the first Soulseek songs show while it goes on looking, and opening the app wakes the importer'(p){
  let done=false,warm=0;const it=(title,o={})=>({title,artist:'B',album:'',duration:60,format:'FLAC',peers:3,path:'x',...o});
  await p.route(u=>u.hostname==='itunes.apple.com',r=>r.abort());
  await p.route(u=>u.hostname==='afterhours-https-import.onrender.com',r=>{const h={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*'};if(r.request().method()==='OPTIONS')return r.fulfill({status:204,headers:h});const at=new URL(r.request().url()).pathname;if(at==='/v1/warm')warm++;
   return r.fulfill({headers:h,json:at==='/v1/search'?{state:done?'done':'searching',items:done?[it('One'),it('Two')]:[it('One')]}:{busy:false,queue:[],recentAttempts:[]}})});
  await p.evaluate(()=>{localStorage['afterhours:importer-key-v1']='"synthetic"';document.dispatchEvent(new Event('visibilitychange'))});
  for(let k=0;k<40&&!warm;k++)await sleep(200);assert.equal(warm,1,'without touching the search box');
  await p.fill('#search','one two');await p.click('.fa-ask');await p.waitForSelector('[data-fs="0"]');await p.waitForFunction(()=>document.querySelector('.fa-slsk .fa-msg').textContent==='Looking for more…');
  done=true;await p.waitForSelector('[data-fs="1"]');await p.waitForFunction(()=>document.querySelector('.fa-slsk .fa-msg').hidden);assert.equal(warm,1,'not again within two minutes');
 },
 async 'search: a song fetched from the Soulseek list shows up as soon as it is stored, with no other request open'(p){
  await p.route(u=>u.hostname==='itunes.apple.com',r=>r.abort());
  await p.route(u=>u.hostname==='afterhours-https-import.onrender.com',r=>{const h={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*'};if(r.request().method()==='OPTIONS')return r.fulfill({status:204,headers:h});const at=new URL(r.request().url()).pathname;
   if(at==='/v1/search')return r.fulfill({headers:h,json:{state:'done',items:[{title:'Fresh',artist:'Band',album:'',duration:60,format:'FLAC',peers:3,path:'x'}]}});if(at==='/v1/grab')return r.fulfill({status:202,headers:h,json:{status:'queued',requestNumber:'gfresh',position:1}});
   return r.fulfill({headers:h,json:{busy:false,queue:[],job:{requestNumber:'gfresh',phase:'published'},recentAttempts:[{requestNumber:'gfresh',phase:'published',publishedNumber:901,updatedAt:new Date().toISOString()}]}})});
  await p.evaluate(()=>{localStorage['afterhours:importer-key-v1']='"synthetic"';localStorage['afterhours:onetap-consent-v1']='1';window.looked=0;
   window.AfterhoursRefreshLibrary=async()=>{looked++;const t=T.byTitle('Long 01');if(!tracks.some(x=>x.id==='fresh'))tracks=[...tracks,{...t,id:'fresh',title:'Fresh',artist:'Band',vault:{...t.vault,requestNumber:901}}]}});
  assert.equal(await p.evaluate(()=>AfterhoursDiscovery.requests().length),0);
  await p.fill('#search','fresh');await p.click('.fa-ask');await p.click('[data-fs="0"]');
  await p.waitForFunction(()=>document.querySelector('[data-fs="0"]').textContent==='▶',null,{timeout:15000});assert(await p.evaluate(()=>looked>0));
 },
 async 'search: a song you get is heard before it is stored: keep it, or say it is the wrong one'(p){
  const wav=Buffer.alloc(44+8000*20);wav.write('RIFF',0);wav.writeUInt32LE(wav.length-8,4);wav.write('WAVEfmt ',8);wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(8000,24);wav.writeUInt32LE(8000,28);wav.writeUInt16LE(1,32);wav.writeUInt16LE(8,34);wav.write('data',36);wav.writeUInt32LE(wav.length-44,40);wav.fill(128,44);
  const grabs=[],answers=[],heard=[];let n=0,held=null,done=false;const key=()=>'/v1/hear/'+String(n).repeat(64);
  await p.route(u=>u.hostname==='itunes.apple.com',r=>r.fulfill({headers:{'Access-Control-Allow-Origin':'*'},json:{results:[{wrapperType:'track',kind:'song',trackName:'Cat Song',artistName:'Band',collectionName:'Disc',collectionId:1,artistId:2,trackTimeMillis:20000}]}}));
  await p.route(u=>u.hostname==='afterhours-https-import.onrender.com',r=>{const q=r.request(),h={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*'};if(q.method()==='OPTIONS')return r.fulfill({status:204,headers:h});const at=new URL(q.url()).pathname;
   if(at.startsWith('/v1/hear/')){heard.push(at);const m=/bytes=(\d+)-(\d*)/.exec(q.headers().range||''),a=m?+m[1]:0,z=m&&m[2]?+m[2]:wav.length-1;return r.fulfill({status:m?206:200,headers:{...h,'Content-Type':'audio/wav','Accept-Ranges':'bytes',...(m?{'Content-Range':`bytes ${a}-${z}/${wav.length}`}:{})},body:wav.subarray(a,z+1)})}
   if(at==='/v1/search')return r.fulfill({headers:h,json:{state:'done',items:[{title:'Listed',artist:'Band',album:'',duration:20,format:'FLAC',peers:3,path:'x'}]}});
   if(at==='/v1/grab'){grabs.push(q.postDataJSON());n++;held={requestNumber:'gone1',state:'ready',hear:key(),title:'File Name',artist:'Tagged',duration:20,quality:'FLAC'};return r.fulfill({status:202,headers:h,json:{status:'queued',requestNumber:'gone1',position:1}})}
   if(at==='/v1/keep'){const b=q.postDataJSON();answers.push(b);held=null;if(b.keep)done=true;return r.fulfill({status:b.keep?202:200,headers:h,json:{status:b.keep?'keeping':'turned_down'}})}
   return r.fulfill({headers:h,json:{busy:false,queue:[],held:held?[held]:[],job:{requestNumber:'gone1',phase:'x'},recentAttempts:done?[{requestNumber:'gone1',phase:'published',publishedNumber:902,updatedAt:new Date().toISOString()}]:[]}})});
  await p.evaluate(()=>{localStorage['afterhours:importer-key-v1']='"synthetic"';localStorage['afterhours:onetap-consent-v1']='1';window.stored=false;
   window.AfterhoursRefreshLibrary=async()=>{if(!stored)return;const t=T.byTitle('Long 01');if(!tracks.some(x=>x.id==='kept'))tracks=[...tracks,{...t,id:'kept',title:'Cat Song',artist:'Band',vault:{...t.vault,requestNumber:902}}]}});
  const on=x=>p.waitForFunction(x=>AfterhoursOutside.state().playing===x,x,{timeout:15000}),row=()=>p.locator('[data-fa-row="0"]');
  await p.fill('#search','cat song');await p.waitForSelector('[data-fa="0"]');await p.click('[data-fa="0"]');
  await on(true);assert.deepEqual(grabs.map(x=>[x.title,x.artist,x.hold,x.catalogue]),[['Cat Song','Band',true,true]],'nothing is on, so it starts by itself');assert(heard.every(x=>x===key()));
  assert.match(await row().innerText(),/Is this the right song\?.*0:20 · FLAC · File Name · Tagged/s);
  if(process.env.SHOTS){await p.screenshot({path:process.env.SHOTS+'/check.png'});await p.setViewportSize({width:390,height:844});await sleep(400);await row().scrollIntoViewIfNeeded();await p.screenshot({path:process.env.SHOTS+'/check-phone.png'});await p.setViewportSize({width:1280,height:800})}
  await p.click('[data-check="hear"]');await on(false);await p.waitForFunction(()=>/Listen/.test(document.querySelector('[data-check="hear"]').textContent));assert.equal(grabs.length,1,'listening asks for nothing new');
  // Wrong: it stops, is deleted there, and another copy is one tap away.
  await p.click('[data-check="hear"]');await on(true);await p.click('[data-check="drop"]');await p.waitForFunction(()=>/Not the right song/.test(document.querySelector('[data-fa-row="0"]').textContent));await on(false);
  assert.deepEqual(answers,[{requestNumber:'gone1',keep:false}]);assert.equal((await p.locator('[data-fa="0"]').innerText()).trim(),'Try another');
  await p.click('[data-fa="0"]');await on(true);assert.equal(grabs.length,2);for(let i=0;i<50&&heard.at(-1)!==key();i++)await sleep(100);assert.equal(heard.at(-1),key()); // “playing” is said before the sound is asked for
  // Right: also from the player's own window. It goes on playing and does not start again when it lands.
  await p.click('.out-info');await p.click('#outNow [data-act="0"]');await p.waitForFunction(()=>/Encrypting/.test(document.querySelector('[data-fa-row="0"]').textContent));assert.deepEqual(answers.at(-1),{requestNumber:'gone1',keep:true});assert.equal(await p.locator('#outNow [data-act]').count(),0);
  await p.evaluate(()=>{document.querySelector('#outNow').close();stored=true});await p.waitForFunction(()=>/In your library/.test(document.querySelector('[data-fa-row="0"]').textContent),null,{timeout:20000});
  assert.deepEqual(await p.evaluate(()=>[AfterhoursOutside.state().playing,audio.paused]),[true,true]);
  // A song of yours that is on is never interrupted.
  done=false;await p.evaluate(()=>{AfterhoursOutside.close({back:false});const t=T.byTitle('Long 01');return T.start(t.id,()=>playTrack(t))});await p.click('.fa-ask');await p.click('[data-fs="0"]');await p.waitForSelector('.fa-slsk [data-check="keep"]');
  assert.deepEqual(await p.evaluate(()=>[AfterhoursOutside.state().playing,audio.paused]),[false,false]);assert.equal(grabs.at(-1).hold,true);
 },
 async 'queue: ＋ on a song puts it at the end of the queue in one tap, starts nothing, and can be undone'(p){
  await play(p,'Long 05');await p.evaluate(()=>{AfterhoursQueue.set([T.byTitle('Long 01').id]);tracks=[...tracks,{id:'gone',title:'Gone',artist:'X',album:'',quality:'',duration:60}];view='all';render()});
  const q=()=>p.evaluate(()=>queue.map(id=>trackBy(id).title)),plus=t=>p.locator(`#rows [aria-label="Add ${t} to queue"]`);
  assert.equal(await p.locator('#rows tr[data-id=gone]').count(),1);assert.equal(await plus('Gone').count(),0,'a song that cannot play has none');
  for(const [w,h] of [[1280,800],[390,844],[320,640]]){await p.setViewportSize({width:w,height:h});await sleep(400);await p.evaluate(()=>AfterhoursQueue.set([T.byTitle('Long 01').id]));await plus('Long 03').scrollIntoViewIfNeeded();
   await p.mouse.move(2,2);await sleep(200);const g=await plus('Long 03').evaluate(b=>{const r=b.getBoundingClientRect(),m=b.nextElementSibling.getBoundingClientRect(),f=b.closest('tr').querySelector('[data-action=fav]').getBoundingClientRect(),t=b.closest('tr').cells[1].getBoundingClientRect();return {seen:getComputedStyle(b).opacity,w:r.width,h:r.height,apart:r.left>=f.right-1&&m.left>=r.right-1,right:m.right,title:t.width,over:document.documentElement.scrollWidth-innerWidth}});
   assert(g.seen==='1'&&g.apart&&g.right<=w&&g.over<=0&&g.title>140&&(w>720||g.h>=44&&g.w>=40),w+' '+JSON.stringify(g));if(process.env.SHOTS)await p.screenshot({path:process.env.SHOTS+'/plus-'+w+'.png'});
   await plus('Long 03').click();assert.deepEqual(await q(),['Long 01','Long 03']);assert.equal(await p.evaluate(()=>current.title),'Long 05','nothing else starts');
   await p.click('#cxToast button');assert.deepEqual(await q(),['Long 01'])}
 },
 async 'search: “Play when ready” puts a song next once it is kept and stored, and never cuts off the one that is on'(p){
  let held=null,done=false;const answers=[];
  await p.route(u=>u.hostname==='itunes.apple.com',r=>r.fulfill({headers:{'Access-Control-Allow-Origin':'*'},json:{results:[{wrapperType:'track',kind:'song',trackName:'Cat Song',artistName:'Band',collectionName:'Disc',collectionId:1,artistId:2,trackTimeMillis:20000}]}}));
  await p.route(u=>u.hostname==='afterhours-https-import.onrender.com',r=>{const q=r.request(),h={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*'};if(q.method()==='OPTIONS')return r.fulfill({status:204,headers:h});const at=new URL(q.url()).pathname;
   if(at==='/v1/grab')return r.fulfill({status:202,headers:h,json:{status:'queued',requestNumber:'gnext',position:1}});
   if(at==='/v1/keep'){answers.push(q.postDataJSON().keep);held=null;done=true;return r.fulfill({status:202,headers:h,json:{status:'keeping'}})}
   return r.fulfill({headers:h,json:{busy:false,queue:held||done?[]:['gnext'],held:held?[held]:[],recentAttempts:done?[{requestNumber:'gnext',phase:'published',publishedNumber:903,updatedAt:new Date().toISOString()}]:[]}})});
  await p.evaluate(()=>{localStorage['afterhours:importer-key-v1']='"synthetic"';localStorage['afterhours:onetap-consent-v1']='1';window.stored=false;
   window.AfterhoursRefreshLibrary=async()=>{if(!stored)return;const t=T.byTitle('Long 01');if(!tracks.some(x=>x.id==='kept'))tracks=[...tracks,{...t,id:'kept',title:'Cat Song',artist:'Band',vault:{...t.vault,requestNumber:903}}]}});
  await play(p,'Long 05');await p.evaluate(()=>AfterhoursQueue.set([T.byTitle('Long 02').id]));
  await p.setViewportSize({width:390,height:844});await p.fill('#search','cat song');await p.click('[data-fa="0"]');const b=p.locator('[data-fa-row="0"] [data-next]');await b.waitFor();
  const on=()=>b.getAttribute('aria-pressed');assert.equal(await on(),'false');await b.click();assert.equal(await on(),'true');await b.click();assert.equal(await on(),'false','a second tap takes it back');await b.click();
  await b.scrollIntoViewIfNeeded();if(process.env.SHOTS)await p.screenshot({path:process.env.SHOTS+'/ready-390.png'});
  held={requestNumber:'gnext',state:'ready',hear:'/v1/hear/'+'1'.repeat(64),title:'Cat Song',artist:'Band',duration:20,quality:'FLAC'};await p.click('[data-check="keep"]',{timeout:20000});assert.deepEqual(answers,[true]);
  assert.deepEqual(await p.evaluate(()=>queue.map(id=>trackBy(id)?.title)),['Long 02'],'not before it is stored');
  await p.evaluate(()=>{stored=true});await p.waitForFunction(()=>queue[0]==='kept',null,{timeout:20000});
  assert.deepEqual(await p.evaluate(()=>[queue.map(id=>trackBy(id).title),current.title,audio.paused]),[['Cat Song','Long 02'],'Long 05',false]);
 },
 async 'search: Soulseek can be asked for the typed words, also for a song you own'(p){
  const found=[{title:'Long 01',artist:'Artist 1',album:'Album 1',duration:60,flac:true,peers:12,path:'Artist 1/Album 1/01 - Long 01.flac'},{title:'Long 01 (Live)',artist:'<b>rips</b>',album:'Bootlegs',duration:64,flac:false,format:'OGG 192',peers:1,path:'rips/Bootlegs/Artist 1 - Long 01 (Live).ogg'},{title:'Long 01',artist:'Open Band',album:'Netlabel',duration:90,flac:true,format:'FLAC',peers:1,origin:'Internet Archive',path:'a/b/c.flac'},...[1,2].map(i=>({title:'Heard '+i,artist:'Open',album:'',duration:20,format:'MP3 320',peers:1,origin:'Audius',path:'h',stream:'https://api.audius.co/v1/tracks/h'+i+'/stream'})),...Array.from({length:38},(_,i)=>({title:'More '+i,artist:'Z',album:'',duration:100+i,format:'MP3 192',peers:1,path:'z'}))],asks=[],sent=[],grabs=[];let old=false;
  await p.route(u=>u.hostname==='itunes.apple.com',r=>r.abort());
  await p.route(u=>u.hostname==='afterhours-https-import.onrender.com',r=>{const q=r.request(),h={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*'};if(q.method()==='OPTIONS')return r.fulfill({status:204,headers:h});const at=new URL(q.url()).pathname;
   if(at==='/v1/search'){if(old)return r.fulfill({status:404,headers:h,json:{error:'Not found'}});asks.push(q.postDataJSON().text);return r.fulfill({headers:h,json:asks.length<2?{state:'searching',items:[]}:{state:'done',items:found}})}
   if(at==='/v1/grab'){if(old)return r.fulfill({status:404,headers:h,json:{error:'Not found'}});grabs.push(q.postDataJSON());return r.fulfill({status:202,headers:h,json:{status:'queued',requestNumber:'gabc',position:1}})}
   if(at==='/v1/request'){sent.push(q.postDataJSON());return r.fulfill({status:202,headers:h,json:{status:'queued',requestNumber:78}})}return r.fulfill({headers:h,json:{busy:false,queue:[78,'gabc'],recentAttempts:[]}})});
  await p.evaluate(()=>{localStorage['afterhours:importer-key-v1']='"synthetic"';const rec=(n,title,artist,duration,album)=>({id:`00000000-0000-4000-8000-00000000000${n}`,title,artist,duration,releases:[{id:`00000000-0000-4000-8000-00000000001${n}`,title:album}]});
   AfterhoursStats.metadata=async()=>({recordings:[rec(1,'Long 01','Artist 1',60,'Album 1'),rec(2,'Long 01 (live)','Someone Else',64,'Elsewhere'),rec(3,'Long 01 (live)','Artist 1',64,'On Stage')]})});
  await p.fill('#search','lo');assert.equal(await p.locator('.fa-ask').isDisabled(),true,'two letters are too few');
  await p.fill('#search','long 01');await p.waitForSelector('.fa-ask:enabled');
  assert(await p.locator('#rows tr[data-id]').count()>0,'the song is in the library');assert.match(await p.locator('.fa-ask').innerText(),/Search Soulseek for “long 01”/);
  assert(await p.evaluate(()=>document.querySelector('.fa-ask').getBoundingClientRect().top<document.querySelector('#rows').getBoundingClientRect().top),'it stands above your own songs');
  assert.deepEqual(asks,[],'nothing is searched before the tap');
  await p.click('.fa-ask');await p.waitForSelector('[data-fs="1"]');
  assert.deepEqual(asks,['long 01','long 01']);assert.deepEqual(await p.locator('.fa-slsk .fa-act').allInnerTexts().then(x=>[x.length,x[0],x[1]]),[30,'▶','＋ Get']);
  await p.click('.fa-slsk .fa-more');assert.equal(await p.locator('[data-fs]').count(),43);assert(await p.locator('.fa-slsk .fa-more').isHidden());
  assert.match(await p.locator('.fa-slsk .fa-song').nth(2).innerText(),/Open Band · Netlabel · 1:30 · FLAC · Internet Archive/);
  assert.match(await p.locator('.fa-slsk .fa-song').nth(1).innerText(),/<b>rips<\/b> · Bootlegs · 1:04 · OGG 192 · 1 person has it/);
  if(process.env.SHOTS){await p.screenshot({path:process.env.SHOTS+'/soulseek.png'});await p.setViewportSize({width:390,height:844});await sleep(400);await p.screenshot({path:process.env.SHOTS+'/soulseek-phone.png'})}
  await p.click('[data-fs="1"]');await p.check('#faConsentBox');await p.click('#faConsent [data-yes]');
  await p.waitForFunction(()=>/Queued/.test(document.querySelector('[data-fs="1"]').textContent));
  assert.deepEqual(grabs.map(x=>[x.title,x.artist,x.duration,x.text,x.licenseConfirmed]),[['Long 01 (Live)','<b>rips</b>',64,'long 01',true]],'fetched as it was listed, without a MusicBrainz recording');assert.deepEqual(sent,[]);
  // A song from an open source is heard in full at once, straight from there, while the importer stores it.
  const wav=Buffer.alloc(44+8000*20);wav.write('RIFF',0);wav.writeUInt32LE(wav.length-8,4);wav.write('WAVEfmt ',8);wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(8000,24);wav.writeUInt32LE(8000,28);wav.writeUInt16LE(1,32);wav.writeUInt16LE(8,34);wav.write('data',36);wav.writeUInt32LE(wav.length-44,40);wav.fill(128,44);
  const heard=[];await p.route('https://api.audius.co/v1/tracks/**',r=>{const m=/bytes=(\d+)-(\d*)/.exec(r.request().headers().range||''),a=m?+m[1]:0,z=m&&m[2]?+m[2]:wav.length-1;heard.push(z-a);return r.fulfill({status:m?206:200,headers:{'Access-Control-Allow-Origin':'*','Content-Type':'audio/wav','Accept-Ranges':'bytes',...(m?{'Content-Range':`bytes ${a}-${z}/${wav.length}`}:{})},body:wav.subarray(a,z+1)})});
  const on=()=>p.evaluate(()=>AfterhoursOutside.state().playing),state=x=>p.waitForFunction(x=>AfterhoursOutside.state().playing===x,x);
  assert.equal(await p.locator('[data-hear]').count(),2,'only songs with an address of their own can be heard before they are yours');
  await p.evaluate(()=>{const t=T.byTitle('Long 01');return T.start(t.id,()=>playTrack(t))});await p.click('[data-fs="3"]');await p.waitForFunction(()=>/Queued/.test(document.querySelector('[data-fs="3"]').textContent));
  assert.deepEqual([await on(),await p.evaluate(()=>audio.paused)],[false,false],'getting a song does not interrupt yours');
  await p.click('[data-hear="3"]');await state(true);assert.equal(await p.evaluate(()=>audio.paused),true);await p.waitForFunction(()=>document.querySelector('[data-hear="3"]').textContent==='Ⅱ');await p.click('[data-hear="3"]');await state(false);await p.waitForFunction(()=>document.querySelector('[data-hear="3"]').textContent==='▶');
  await p.evaluate(()=>AfterhoursOutside.close({back:false}));await p.click('[data-fs="4"]');await state(true);await p.waitForFunction(()=>/Queued/.test(document.querySelector('[data-fs="4"]').textContent));
  assert.deepEqual(grabs.slice(1).map(x=>[x.title,x.origin]),[['Heard 1','Audius'],['Heard 2','Audius']],'and it is stored as well');grabs.length=1;await p.evaluate(()=>AfterhoursOutside.close({back:false}));
  old=true;await p.click('[data-fs="2"]');await p.waitForFunction(()=>/Not found|Retry/.test(document.querySelector('[data-fs="2"]').textContent));assert.equal(grabs.length,1);
  await p.fill('#search','long 02');assert.equal(await p.locator('[data-fs]').count(),0,'other words, new search');
  await p.click('.fa-ask');await p.waitForFunction(()=>/older version/.test(document.querySelector('.fa-slsk .fa-msg').textContent));
  await p.fill('#search','');await p.waitForSelector('.fa-slsk',{state:'hidden'});
 },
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
  assert.equal(await p.locator('#mobileNav [data-mobile-nav]').count(),4);assert.equal(await p.locator('[data-mobile-nav=search]').count(),0);
  for(const way of ['#search']){await p.evaluate(()=>{view='home';document.getElementById('search').value='';document.getElementById('search').blur();render();scrollTo(0,0)});await sleep(150);await p.click(way);await sleep(150);
   const at=()=>p.evaluate(()=>{const s=document.getElementById('search'),t=document.querySelector('#libraryListing .table');return [Math.round(s.getBoundingClientRect().top),Math.round(s.getBoundingClientRect().width),Math.round(t.getBoundingClientRect().top),document.activeElement===s,scrollY]}),was=await at();assert(was[3],'the keyboard stays');
   // Earlier callers may finish while the user is still typing. Only a real edit can shorten the draft.
   await p.keyboard.type('abc');
   await p.evaluate(()=>{AfterhoursFind.search('ab');AfterhoursAcquire.search('a')});
   assert.equal(await p.inputValue('#search'),'abc');
   await p.keyboard.press('Backspace');assert.equal(await p.inputValue('#search'),'ab');
   await p.fill('#search','');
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
  await p.evaluate(()=>{AfterhoursQuiet.short=0}); // filters on a list as short as this one too
  await p.evaluate(()=>{const ids=tracks.filter(t=>t.vault).slice(0,6).map(t=>t.id);playlists.push({id:'nar',name:'Narrow',ids});AfterhoursConnect.go('pl:nar')});await p.waitForFunction(()=>list().length===6);
  await p.evaluate(()=>{const i=document.querySelector('[data-fi-text]');i.value=list()[4].title;i.dispatchEvent(new Event('input',{bubbles:true}))});await p.waitForFunction(()=>list().length===1);
  const was=await p.evaluate(()=>playlists.find(x=>x.id==='nar').ids.join());await p.click('#cxHeader [data-cx=head-more]');await p.evaluate(()=>[...document.querySelectorAll('button')].find(b=>/select/i.test(b.dataset.cx||b.dataset.a||b.textContent)&&b.offsetParent).click());await p.click('#rows tr[data-id] .track');await p.click('[data-sel=up]:not([disabled])');assert.equal(await p.evaluate(()=>playlists.find(x=>x.id==='nar').ids.join()),was)},
 async 'typing in a playlist narrows it, keeps its order, and that is what plays'(p){
  await p.evaluate(()=>{AfterhoursQuiet.short=0}); // filters on a list as short as this one too
  await p.evaluate(()=>{playlists.push({id:'ty1',name:'Typed',ids:['Long 07','Short 03','Long 01','Short 01'].map(n=>T.byTitle(n).id)});settings.shuffle=false;settings.autoNext=true;view='pl:ty1';render()});const titles=()=>p.evaluate(()=>[...document.querySelectorAll('#rows tr[data-id] b')].map(b=>b.textContent));
  await p.click('[data-fi-text]');await p.keyboard.type('long ',{delay:30});await sleep(100);assert.deepEqual(await titles(),['Long 07','Long 01']);assert.equal(await p.evaluate(()=>document.activeElement.matches('[data-fi-text]')),true,'typing goes on');assert.equal(await p.evaluate(()=>audio.paused),true,'the space bar is a space');
  await p.click('#rows tr[data-id] .track');await p.waitForFunction(()=>current?.title==='Long 07'&&audio.currentTime>.3);await p.evaluate(()=>next());await p.waitForFunction(()=>current?.title==='Long 01',null,{timeout:8000});
  await p.fill('[data-fi-text]','zzzz');await sleep(100);assert.equal((await titles()).length,0);assert(await p.isVisible('[data-fi-text]'));if(process.env.SHOTS){await p.setViewportSize({width:390,height:780});await sleep(300);await p.screenshot({path:process.env.SHOTS+'/typed0.png'});await p.fill('[data-fi-text]','long');await sleep(200);await p.screenshot({path:process.env.SHOTS+'/typed.png'})}
  await p.focus('[data-fi-text]');await p.keyboard.press('Escape');assert.equal((await titles()).length,4);await p.evaluate(()=>{view='all';render()});assert(!await p.isVisible('[data-fi-text]'),'the library has the search box')},
 async 'repeat replays the same song'(p){await p.evaluate(()=>{settings.repeat=true});await play(p,'Short 00');await p.evaluate(()=>{audio.currentTime=6.5});await sleep(3000);assert.equal(await p.evaluate(()=>current.title),'Short 00');assert(await moving(p));},
 async 'gapless: next song is sounding before the last one stops, and is counted once'(p){
  // The desktop gapless path requires the current and next recordings in memory. Stage them before starting so this tests the transition, not download throughput on a shared CI runner.
  await cachedAll(p,'Short 00','Short 01','Short 02');await p.evaluate(async()=>{view='all';render();queue=['Short 01','Short 02'].map(t=>T.byTitle(t).id);for(const n of ['Short 00','Short 01'])await AfterhoursVault.holdBlob(T.byTitle(n).vault);});await play(p,'Short 00');
  const r=await p.evaluate(async()=>{
   const els=[audio,...AfterhoursPlayback.players()],nativeVolume=Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype,'volume').get,sw=[],samples=[];
   let id=current.id;const sample=()=>{samples.push({at:performance.now(),track:current?.title,players:els.map(a=>{
    const src=a.getAttribute('src')?a.src:'',loaded=src&&a.currentSrc===src;
    return {src,time:loaded?a.currentTime:0,audible:!!loaded&&!a.paused&&!a.muted&&nativeVolume.call(a)>0};
   })});if(current&&current.id!==id){id=current.id;sw.push(current.title)}};
   // Sample synchronously before a source switch, as well as on media events, so a delayed timer cannot lose a recording's final clock position.
   const events=['playing','waiting','pause','ended','emptied','seeked'];for(const a of els)for(const name of events)a.addEventListener(name,sample);
   addEventListener('afterhours:loadstart',sample);sample();const iv=setInterval(sample,4);
   try{await T.until(()=>current?.title==='Short 02'&&audio.currentTime>1,30000);sample()}
   finally{clearInterval(iv);removeEventListener('afterhours:loadstart',sample);for(const a of els)for(const name of events)a.removeEventListener(name,sample)}
   const log=AfterhoursPlayback.log();return {samples,sw,gapless:log.filter(x=>x.event==='gapless').length,plays:log.filter(x=>x.event==='play').map(x=>x.id),expected:['Short 00','Short 01','Short 02'].map(n=>T.byTitle(n).id),trail:log.map(x=>x.at.slice(17,23)+' '+x.event+' '+JSON.stringify({...x,at:undefined,cid:undefined,event:undefined})).join('\n'),vol:audio.volume};
  });
  const gap=longestClockGap(r.samples);assert.deepEqual(r.sw,['Short 01','Short 02']);assert.deepEqual(r.plays,r.expected,'one start per recording');
  assert(r.gapless>=1,'gapless was used: '+r.trail.replaceAll('\n',' | '));assert(gap.ms<120,'longest media-clock gap '+JSON.stringify(gap)+'; transitions: '+r.trail.replaceAll('\n',' | '));assert.equal(r.vol,.5);},
 async 'gapless on a slow device: a song started far too early waits for its turn, and a pause or a seek ends the wait'(p0,rig,b){
  // This device is said to need 1.4 s to start a song; it needs far less, so the next song is ready long before the old one is over.
  await p0.evaluate(()=>{localStorage['afterhours:start-lead-v1']='1.4'});await p0.close();const p=await open(b.ctx,rig,{unlock:false});
  await cachedAll(p,'Short 00','Short 01','Short 02','Short 03');
  const run=()=>p.evaluate(async()=>{const tail=AfterhoursPlayback.players()[0],seen={held:0,ran:0,tailEnd:0,rate:null};const from=current.id;audio.currentTime=audio.duration-5;
   await T.until(()=>current&&current.id!==from&&!audio.paused&&audio.readyState>2,9000);const t0=performance.now();
   while(!tail.paused&&!tail.ended&&tail.src&&performance.now()-t0<4000){const left=tail.duration-tail.currentTime;if(audio.playbackRate===0){seen.held++;seen.ran=Math.max(seen.ran,audio.currentTime)}if(Number.isFinite(left))seen.tailEnd=left;await new Promise(r=>setTimeout(r,8))}
   await T.until(()=>audio.currentTime>.3,3000);seen.rate=audio.playbackRate;return seen});
  await p.evaluate(async()=>{view='all';render();queue=['Short 01','Short 02','Short 03'].map(t=>T.byTitle(t).id);for(const n of ['Short 00','Short 01','Short 02','Short 03'])await AfterhoursVault.holdBlob(T.byTitle(n).vault)});await play(p,'Short 00');
  const r=await run();assert(r.held>5,'the next song waits: '+JSON.stringify(r));assert(r.ran<.05,'at its first moment: '+JSON.stringify(r));assert(r.tailEnd<.15,'the old song is heard to its end: '+JSON.stringify(r));assert.equal(r.rate,1);
  const wait=()=>p.evaluate(async()=>{const from=current.id;await new Promise(r=>setTimeout(r,300));audio.currentTime=audio.duration-5;const t0=performance.now();while(performance.now()-t0<9000){if(current&&current.id!==from&&audio.playbackRate===0&&audio.readyState>2)return true;await new Promise(r=>setTimeout(r,5))}return false});
  // by now it has learnt that this device is quick; a wait, however short, can still be interrupted
  if(await wait()){await p.evaluate(()=>AfterhoursPlayer.pause());await sleep(200);assert.equal(await p.evaluate(()=>audio.playbackRate),1,'a pause ends the wait');await p.evaluate(()=>AfterhoursPlayer.resume());assert(await moving(p),'and the song goes on')}
  if(await wait()){await p.evaluate(()=>AfterhoursPlayer.seek(3));await sleep(300);assert.equal(await p.evaluate(()=>audio.playbackRate),1,'a seek ends the wait');assert(await moving(p));}},
 async 'crossfade blends two songs and restores the volume'(p){
  await p.evaluate(()=>{AfterhoursPlayback.setCrossfade(2);view='all';render();queue=[T.byTitle('Short 01').id]});await play(p,'Short 00');
  const r=await p.evaluate(async()=>{const g=AfterhoursPlayback.players()[0],real=Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype,'volume').get;let both=0,min=1;await T.until(()=>{if(current?.title==='Short 01'&&!g.paused&&!audio.paused){both++;min=Math.min(min,real.call(audio))}return current?.title==='Short 01'&&audio.currentTime>2.25},25000);return {both,min,end:real.call(audio),paused:g.paused}});
  assert(r.both>20,'overlap samples '+r.both);assert(r.min<.25,'starts quiet '+r.min);assert(Math.abs(r.end-.5)<.01,'volume '+r.end);assert(r.paused,'old player released');},
 async 'pausing or skipping during a crossfade leaves no ghost sound'(p){
  await p.evaluate(()=>{AfterhoursPlayback.setCrossfade(2);view='all';render();queue=['Short 01','Short 02'].map(t=>T.byTitle(t).id)});await play(p,'Short 00');
  await p.evaluate(()=>T.until(()=>current?.title==='Short 01'&&audio.currentTime>.4&&!AfterhoursPlayback.players()[0].paused,20000));
  // The source change may deliver a queued pause after the new main player is already running.
  await p.evaluate(()=>audio.dispatchEvent(new Event('pause')));await sleep(120);
  assert(await p.evaluate(()=>!audio.paused&&!AfterhoursPlayback.players()[0].paused),'a stale pause must not stop the live tail');
  await p.evaluate(()=>toggle());await sleep(200);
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
 async 'Safari says offline when it is not: songs that are not saved still play; a real loss still says so'(p0,rig,b){
  await b.ctx.addInitScript(()=>Object.defineProperty(Navigator.prototype,'onLine',{configurable:true,get:()=>false}));const p=await open(b.ctx,rig,{unlock:false});await lib(p);const refused=t=>p.evaluate(t=>AfterhoursPlayback.blocked(T.byTitle(t)),t);
  await sleep(1500);assert.equal(await p.evaluate(()=>navigator.onLine),false);assert.equal(await refused(L(9)),false,'a song that can be reached is not refused');assert(!await p.evaluate(()=>document.documentElement.classList.contains('ah-offline')));
  await play(p,L(9));assert(await moving(p),'plays'); // and with the connection really gone, the next look notices
  rig.cond.offline=rig.cond.siteDown=true;assert.equal(await p.evaluate(()=>AfterhoursNetwork.check()),false);assert.equal(await refused(L(18)),true);
  rig.cond.offline=rig.cond.siteDown=false;assert.equal(await p.evaluate(()=>AfterhoursNetwork.check()),true);await play(p,L(18));},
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
  await play(p,L(2));await full(p,L(2));await p.evaluate(()=>{AfterhoursQueue.set([T.byTitle('Long 09').id]);audio.currentTime=20});await sleep(5500);await p.reload();await p.waitForFunction(()=>typeof tracks!=='undefined'&&tracks.some(t=>t.vault));await sleep(2500);
  const r=await p.evaluate(()=>({q:queue.map(id=>trackBy(id).title),c:current?.title,t:audio.currentTime}));assert.deepEqual(r.q,['Long 09']);assert.equal(r.c,L(2));assert(r.t>15,'position '+r.t);},
 async 'two tabs: only one plays, and both keep their cache records'(p,rig,b){
  await play(p,L(11));const q=await open(b.ctx,rig,{unlock:false});await play(q,L(12));await sleep(400);assert(await p.evaluate(()=>audio.paused));assert(await moving(q));await sleep(900);
  const n=await q.evaluate(()=>Object.keys(JSON.parse(localStorage.getItem('afterhours:cipher-lru-v1'))));assert(n.includes(vault.tracks[11].parts[0].file)&&n.includes(vault.tracks[12].parts[0].file));},
 async 'the browser restarting the service worker mid-song is not noticed'(p,rig,b){
  // Cache the encrypted segments only. This isolates recovery from worker lifetime; the cold-download scenario is tested separately.
  await cachedAll(p,L(13));await play(p,L(13));await sleep(300);const id=await p.evaluate(()=>audio.currentSrc);assert(id.includes('__vault_audio__/'),'the recovery test must use a real worker-backed stream');const c=await b.ctx.newCDPSession(p);await c.send('ServiceWorker.enable');await c.send('ServiceWorker.stopAllWorkers');await sleep(300);
  // A new byte range from the restarted worker, as the player asks for when it needs more of the song.
  const r=await p.evaluate(async u=>{let error;for(let i=0;i<4;i++){if(audio.currentSrc!==u||loadingTrack)return 'moved on';try{const x=await fetch(u,{headers:{Range:'bytes=1000-1999'}}),n=(await x.arrayBuffer()).byteLength;return audio.currentSrc===u&&!loadingTrack?[x.status,n]:'moved on'}catch(e){error=e;await new Promise(r=>setTimeout(r,120));}}if(audio.currentSrc!==u||loadingTrack)return 'moved on';throw error},id);if(r!=='moved on')assert.deepEqual(r,[206,1000]);else await p.waitForFunction(()=>current?.title==='Long 13'&&!loadingTrack&&audio.readyState>=2,null,{timeout:5000}); // A stopped worker may invalidate the old URL before the replacement has finished loading.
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
  await p.click('#rows [data-id] .track b');assert.equal(await last(),'you');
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
  const made=await p.evaluate(()=>{const x=playlists.find(p=>p.autoSync);return x&&{id:x.id,name:x.name,n:x.ids.length,first:x.ids.map(trackBy).find(playable)?.id}});assert(made?.n>1,JSON.stringify(made));assert.equal(made.name,'⟳ Unheard');
  const go=()=>p.evaluate(id=>{AfterhoursConnect.go('pl:'+id)},made.id),has=q=>p.locator('#cxHeader [data-h='+q+']').count();await go();await sleep(200);
  assert.deepEqual([await has('rule'),await has('offline'),await has('add'),await has('rename')],[1,1,0,0]);assert.equal(await p.locator('#rows .cx-remove').count(),0);
  assert(!(await p.evaluate(()=>{chosen=tracks.find(t=>t.vault);document.getElementById('trackDialog').showModal();dispatchEvent(new Event('afterhours:state'));const t=document.getElementById('trackActions').textContent;document.getElementById('trackDialog').close();return t})).includes('Unheard'),'offered as a place to add songs');
  // An unheard rule can remove the playing song as soon as its start is recorded.
  // Verify the actual requested recording, not a membership that is supposed to change.
  assert(made.first,'the smart list has a playable first song');
  await p.evaluate(()=>{audio.muted=true});await p.click('#cxHeader [data-h=play]');await p.waitForFunction(id=>current?.id===id&&!audio.paused&&audio.currentTime>.2,made.first,{timeout:10000});
  await p.evaluate(()=>{audio.pause();AfterhoursLibraryAudit.syncRules()});
  assert(!(await p.evaluate(()=>playlists.find(p=>p.autoSync).ids)).includes(made.first),'the newly heard song leaves the unheard list');
  // a favourite-only rule follows the heart button
  await p.evaluate(()=>{const [id,r]=Object.entries(AfterhoursTasteAdapter.journal().smartRules)[0];AfterhoursTasteAdapter.rule(id,{...r,favorite:true});AfterhoursLibraryAudit.syncRules()});assert.equal(await p.evaluate(()=>playlists.find(p=>p.autoSync).ids.length),0);
  const one=await p.evaluate(()=>{const t=tracks.filter(t=>t.vault&&t.id!==current?.id).pop(); // not the one just heard
   if(!favorites.has(t.id))fav(t);AfterhoursLibraryAudit.syncRules();return t.id});assert.deepEqual(await p.evaluate(()=>playlists.find(p=>p.autoSync).ids),[one]);
  // offline: kept, and let go when the song leaves the list
  await go();await sleep(200);await p.click('#cxHeader [data-cx=head-more]');await p.click('#cxHeader [data-h=offline]');await p.waitForFunction(i=>AfterhoursPrefetch.offline().includes(i),one,{timeout:5000});assert.equal(await p.evaluate(async()=>{const x={id:'second',name:'Second',ids:[tracks.find(t=>t.vault).id]};playlists.push(x);const a=AfterhoursOfflineLists.sync();await AfterhoursOfflineLists.toggle(x);await a;const kept=AfterhoursOfflineLists.on('second')&&AfterhoursPrefetch.offline().includes(x.ids[0]);playlists.pop();await AfterhoursOfflineLists.sync();return kept}),true,'a choice during an update was lost');await sleep(100);assert.match(await p.textContent('#cxHeader [data-h=offline]'),/Kept/);
  await p.evaluate(async i=>{fav(trackBy(i));AfterhoursLibraryAudit.syncRules();await AfterhoursOfflineLists.sync()},one);assert.deepEqual(await p.evaluate(()=>AfterhoursPrefetch.offline()),[]);
  // deleting removes it, undo brings it back, and neither touches the rule
  await go();await sleep(200);if(!await p.isVisible('#cxHeader [data-h=delete]'))await p.click('#cxHeader [data-cx=head-more]');await p.click('#cxHeader [data-h=delete]');assert.equal(await p.evaluate(()=>playlists.some(p=>p.autoSync)),false);await p.click('#cxToast button');assert.equal(await p.evaluate(()=>playlists.some(p=>p.autoSync)),true)},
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
 async 'Now Playing follows the finger both ways, can be caught in mid-air, and never touches the song'(p){
  await p.setViewportSize({width:390,height:780});const c=await p.context().newCDPSession(p);await c.send('Emulation.setTouchEmulationEnabled',{enabled:true});await play(p,L(0));await sleep(500);const rest=async()=>{await sleep(100);await p.waitForFunction(()=>!AfterhoursRoom.state().moving,null,{timeout:3000})};
  const touch=(type,y)=>c.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:150,y}]}),drag=async(a,b)=>{await touch('touchStart',a);for(let i=1;i<=10;i++){await touch('touchMove',a+(b-a)*i/10);await sleep(16)}await sleep(200)},at=()=>p.evaluate(()=>AfterhoursRoom.state()),t0=await p.evaluate(()=>audio.currentTime),began=performance.now();
  await drag(690,250);let s=await at();assert(s.p>.5&&s.p<.8,'half way, under the finger: '+JSON.stringify(s));await touch('touchEnd');await rest();assert.deepEqual(await at(),{p:1,moving:false,open:true});
  await drag(200,620);s=await at();assert(s.p>.2&&s.p<.5,JSON.stringify(s));await touch('touchEnd');await rest();assert.deepEqual(await at(),{p:0,moving:false,open:false});
  await drag(690,560);await touch('touchEnd');await rest();assert.equal((await at()).open,false,'a small pull goes back');
  await p.evaluate(()=>mobileMiniOpen.click());await sleep(80);await touch('touchStart',600);s=await at();assert(s.p>0&&s.p<1&&!s.moving,'caught: '+JSON.stringify(s));await sleep(200);assert.equal((await at()).p,s.p,'it waits for the finger');await touch('touchEnd');await rest();assert.equal((await at()).moving,false);
  assert.equal(await p.evaluate(()=>right.style.transform+nowArt.style.transform+document.querySelector('.player').style.opacity),'','nothing is left behind');{const t1=await p.evaluate(()=>!audio.paused&&audio.currentTime),gone=(performance.now()-began)/1000;assert(t1>t0+1&&t1<t0+gone+1,'pulling from the line moved the song from '+t0+' to '+t1+' in '+gone+' s')}
  // along the same line it still scrubs, and the sheet stays shut
  if((await at()).open){await p.evaluate(()=>document.getElementById('closeRight').click());await rest()}
  {const r=await p.evaluate(()=>{const r=document.getElementById('seek').getBoundingClientRect();return [r.left,r.top+r.height/2,r.width]}),go=(type,x)=>c.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y:r[1]}]});await go('touchStart',r[0]+20);for(let i=1;i<=8;i++){await go('touchMove',r[0]+20+(r[2]*.5-20)*i/8);await sleep(16)}await go('touchEnd');await sleep(400);const [at2,d,open]=await p.evaluate(()=>[audio.currentTime,audio.duration,AfterhoursRoom.state().open]);assert(Math.abs(at2/d-.5)<.06&&!open,JSON.stringify([at2,d,open]))}
  // turning the phone or widening the window moves the tools once, not for ever
  await p.setViewportSize({width:1280,height:860});await sleep(300);assert(await p.evaluate(()=>!!document.querySelector('.top>.ah-chips')));await p.setViewportSize({width:390,height:780});await sleep(300);assert(await p.evaluate(()=>!!document.querySelector('#home .rm-tools .ah-chips')))},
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
  // lifting the finger must not press what lies under it, wherever on the row you held; the next tap works
  assert.deepEqual([(await now()).cur,(await now()).load],[was.cur,null],'the hold started a song');
  await p.evaluate(()=>{document.getElementById('trackDialog').close();document.querySelector('#rows').scrollIntoView();scrollBy(0,-120)});await sleep(200); // past the crate: songs from top to bottom
  for(const y of [300,420,540,640]){await p.evaluate(()=>document.getElementById('trackDialog').close());const at=await p.evaluate(y=>{const r=[...document.querySelectorAll('#rows tr[data-id]')].find(r=>r.getBoundingClientRect().bottom>y).getBoundingClientRect();return {x:r.left+r.width*.35,y:r.top+r.height/2}},y);
   await touch('touchStart',at.x,at.y);await sleep(900);await touch('touchEnd');await sleep(200);const s=await now();assert.deepEqual([await p.evaluate(()=>document.getElementById('trackDialog').open),s.cur,s.load,s.fav],[true,was.cur,null,was.fav],'held at '+y)}
  assert.equal(await p.evaluate(()=>document.activeElement.id),'trackDialog','no button is marked before you touch one');
  await p.click('#trackDialog .qt-rest');await p.click('#cxSheetActions [data-s=select]');assert.equal(await p.textContent('#cxSelBar b'),'1 selected')},
 async 'Home: the pile. Another and Back, a flick, Play goes on down the pile, and the song you stopped waits on top'(p){
  await p.evaluate(()=>{const A=AfterhoursTasteAdapter;for(const n of ['Long 01','Long 02'])A.feedback(A.key(T.byTitle(n)),'more');view='home';render()});await sleep(900);const st=()=>p.evaluate(()=>({pile:AfterhoursPile.list(),why:document.querySelector('[data-pl=why]').textContent,play:document.querySelector('[data-pl=play] b').textContent,cur:current?.id,on:!audio.paused,q:queue.slice()}));
  const a=await st();assert(a.pile.length>3);await p.click('[data-pl=next]');assert.deepEqual((await st()).pile,[...a.pile.slice(1),a.pile[0]]);await p.click('[data-pl=back]');assert.deepEqual((await st()).pile,a.pile);await sleep(500);
  const r=await p.evaluate(()=>{const r=document.querySelector('.pl-sleeve[data-at="0"]:not([data-gone])').getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]});await p.mouse.move(...r);await p.mouse.down();for(let i=1;i<=6;i++)await p.mouse.move(r[0]-25*i,r[1]);await p.mouse.up();const f=await st();assert.equal(f.pile[0],a.pile[1]);assert.equal(f.on,false,'a flick plays nothing');
  const id=await p.evaluate(()=>{const t=T.byTitle('Long 01').id;while(AfterhoursPile.list()[0]!==t&&AfterhoursPile.list().includes(t))AfterhoursPile.next();return t});const c=await st();assert.equal(c.pile[0],id);await p.click('[data-pl=play]');await p.waitForFunction(id=>current?.id===id&&!audio.paused&&audio.currentTime>.2,id,{timeout:9000});const d=await st();assert.deepEqual(d.q,c.pile.slice(1));assert.equal(d.play,'Pause');
  await p.evaluate(()=>{audio.pause();audio.currentTime=15});await sleep(500);const s=await st();assert.equal(s.why,'You stopped at 0:15');assert.equal(s.play,'Carry on');assert.equal(s.pile[0],id);await p.evaluate(()=>{const A=AfterhoursTasteAdapter;for(const n of ['Long 01','Long 02'])A.feedback(A.key(T.byTitle(n)),'clear')})},
 async 'sleeves: a cover travels to its page and back, flies to the player, and a flick in Now Playing changes the song'(p){
  await p.emulateMedia({reducedMotion:'no-preference'});await p.setViewportSize({width:390,height:844});await p.evaluate(()=>{window.__fly=0;new MutationObserver(l=>{for(const m of l)for(const n of m.addedNodes)if(n.className==='sv-fly')__fly++}).observe(document.body,{childList:true});playlists.push({id:'sv1',name:'Sleeves',ids:['Long 01','Long 02'].map(n=>T.byTitle(n).id)});settings.shuffle=false;view='playlists';render()});await sleep(500);
  const clean=async n=>{await sleep(900);assert.deepEqual(await p.evaluate(()=>[document.querySelectorAll('.sv-fly,.sv-out,.sv-under').length,document.querySelectorAll('.sv-wait').length]),[0,0],n+': nothing left behind')};
  await p.click('#cxHeader .cx-tile[data-go="pl:sv1"] strong');await sleep(80);assert.equal(await p.evaluate(()=>view),'pl:sv1');assert.equal(await p.evaluate(()=>__fly),1,'to the page');await clean('open');assert(await p.isVisible('#cxHeader .cx-mosaic'));
  await p.click('#cxHeader [data-cx=back]');await sleep(120);assert.equal(await p.evaluate(()=>view),'playlists');assert.equal(await p.evaluate(()=>__fly),2,'and back');await clean('back');
  await p.evaluate(()=>{view='all';render()});await sleep(300);await p.click('#rows tr[data-id] .track');await p.waitForFunction(()=>current&&!audio.paused&&audio.currentTime>.2,null,{timeout:9000});assert.equal(await p.evaluate(()=>__fly),3,'to the player');await clean('play');
  await p.evaluate(()=>AfterhoursQueue.set(['Long 02','Long 03'].map(n=>T.byTitle(n).id)));await p.click('#mobileMiniOpen');await sleep(900);
  const flick=async(dx,steps=6)=>{const r=await p.evaluate(()=>{const r=document.getElementById('nowArt').getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]});await p.mouse.move(...r);await p.mouse.down();for(let i=1;i<=steps;i++){await p.mouse.move(r[0]+dx*i/steps,r[1]+1);if(steps>6)await sleep(40)}if(steps>6)await sleep(150);await p.mouse.up()};
  await flick(-40,10);await sleep(400);assert.notEqual(await p.evaluate(()=>current.title),'Long 02','a short pull changes nothing');await clean('short pull');
  await flick(-190);await p.waitForFunction(()=>current?.title==='Long 02'&&!audio.paused,null,{timeout:9000});await clean('flick left');assert(await p.evaluate(()=>document.body.classList.contains('now-screen-open')),'the player stays open');
  await flick(190);await p.waitForFunction(()=>current?.title!=='Long 02',null,{timeout:9000});await clean('flick right');
  await p.emulateMedia({reducedMotion:'reduce'});const n=await p.evaluate(()=>__fly);await p.evaluate(()=>document.getElementById('closeRight').click());await sleep(500);await p.evaluate(()=>{view='playlists';render()});await p.click('#cxHeader .cx-tile[data-go="pl:sv1"] strong');await sleep(200);assert.equal(await p.evaluate(()=>__fly),n,'still with Reduce Motion')},
 async 'quiet: four places and More; every tool, setting and song action is still there'(p){
  await p.setViewportSize({width:1440,height:900});await p.evaluate(()=>{view='home';render()});await sleep(500);const seen=()=>p.evaluate(()=>[...document.querySelectorAll('.sidebar .nav')].filter(b=>b.offsetHeight).map(b=>b.querySelector('span').textContent.trim()));
  assert.deepEqual(await seen(),['Home','Library','Playlists','For you','More','Settings']);
  await p.click('#quietMoreBtn');const names=await p.evaluate(()=>[...document.querySelectorAll('#quietMore section button')].map(b=>b.textContent));for(const n of ['Trending','Podcasts','Requests','Add music','Import playlists','Ask','Start DJ','Lyrics','Features','Brain','Quick Play','Listening room','Headphones','Music DNA','Mix lab','Smart rules','Music map','Discover','Library health','Daily Radio'])assert(names.includes(n),n+' is missing: '+names);assert.equal(new Set(names).size,names.length);
  await p.click('#quietMore section button:text-is("Trending")');await sleep(300);assert.equal(await p.evaluate(()=>view+document.getElementById('quietMore').open),'trendingfalse');assert(await p.evaluate(()=>document.getElementById('quietMoreBtn').classList.contains('active')));
  for(const [name,open] of [['Smart rules','.taste-dialog[open]'],['Quick Play','#quickPlay[open]'],['Headphones','#hpDeck[open]'],['Music DNA','#plus[open]']]){await p.evaluate(()=>AfterhoursQuiet.more());await p.click(`#quietMore section button:text-is("${name}")`);await p.waitForSelector(open,{timeout:4000});await p.evaluate(()=>document.querySelectorAll('dialog[open]').forEach(d=>d.close()))}
  // settings: five names; everything that was in the long list is inside one of them, and opening it again changes nothing
  const had=await p.evaluate(()=>[...document.querySelectorAll('#settings :is(button,input,select)')].filter(x=>!x.matches('.close')).length);const parts=async()=>{await p.click('#settingsBtn');await sleep(350);const r=await p.evaluate(()=>{const s=document.getElementById('settings');return {names:[...s.querySelectorAll(':scope>.qt-part')].map(d=>d.dataset.name),loose:[...s.children].filter(e=>!e.matches('.close,h2,.qt-part')&&e.offsetHeight).map(e=>e.id||e.tagName),n:[...s.querySelectorAll('.qt-part :is(button,input,select)')].length}});await p.evaluate(()=>document.getElementById('settings').close());return r};
  const a=await parts();assert.deepEqual(a.names,['Playback','Library','Lyrics','This device','Your data']);assert.deepEqual(a.loose,[]);assert(a.n>=had,a.n+' of '+had);assert.deepEqual(await parts(),a);
  await p.click('#settingsBtn');await p.click('.qt-part[data-name=Playback]>summary');assert(await p.isVisible('#hpOpen'));await p.click('.qt-part[data-name=Library]>summary');assert(await p.isVisible('#clearDemo'));await p.evaluate(()=>document.getElementById('settings').close());
  // the library plays from its title; a song's sheet and a list keep the rest behind one button
  await p.evaluate(()=>{view='all';render()});await p.click('#playAll');await p.waitForFunction(()=>current&&!audio.paused&&audio.currentTime>.1,null,{timeout:9000});
  await p.evaluate(()=>AfterhoursConnect.openTrack(T.byTitle('Long 01')));await sleep(300);assert(!await p.isVisible('#trackDialog [data-s=remove-app]'));await p.click('#trackDialog .qt-rest');for(const s of ['[data-s=remove-app]','[data-s=versions]','[data-rest]'])assert(await p.isVisible('#trackDialog '+s),s);await p.evaluate(()=>document.getElementById('trackDialog').close());await sleep(100);await p.evaluate(()=>AfterhoursConnect.openTrack(T.byTitle('Long 02')));await sleep(300);assert(!await p.isVisible('#trackDialog [data-s=remove-app]'),'short again');await p.evaluate(()=>document.getElementById('trackDialog').close());
  await p.evaluate(()=>{const id=crypto.randomUUID();playlists.push({id,name:'Q',ids:[T.byTitle('Long 01').id]});AfterhoursConnect.go('pl:'+id)});await sleep(200);assert(!await p.isVisible('#cxHeader [data-h=rename]'));await p.click('#cxHeader [data-cx=head-more]');for(const h of ['queue','rename','dup','delete','select'])assert(await p.isVisible(`#cxHeader [data-h=${h}]`),h);
  await p.evaluate(()=>AfterhoursConnect.go('album:Album 1'));await sleep(200);assert(!await p.isVisible('#cxHeader [data-h=select]'),'closed on the next page')},
 async 'the player takes the colour of the cover, keeps one row of tools, and Home names what it will play'(p){
  await p.setViewportSize({width:390,height:844});await play(p,L(0));await p.evaluate(()=>{view='home';render()});await sleep(400);
  const h=await p.evaluate(()=>({text:document.querySelector('[data-pl=then]').textContent,covers:document.querySelectorAll('.pl-sleeve:not([data-gone]) .art').length}));assert(/^Then .+/.test(h.text),h.text);assert.equal(h.covers,4);assert(!await p.evaluate(()=>{const b=document.getElementById('ahTools'),r=b.getBoundingClientRect();return b.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2))||r.top<innerHeight&&r.left<innerWidth&&b.checkVisibility({opacityProperty:true,visibilityProperty:true})&&!b.closest('#mobileLibraryDrawer')}),'shortcuts wait behind ☰');await p.click('#cxMenu');await p.click('#quietMoreBtn');await sleep(400);assert(await p.evaluate(()=>document.getElementById('quietMore').open&&/Ask.*Start DJ.*Music DNA/s.test(document.getElementById('quietMore').textContent)),'☰ and then More opens the list of everything else');await p.click('#quietMore .close');await sleep(300);
  await p.evaluate(()=>{view='all';render()});assert.equal(await p.evaluate(()=>document.querySelector('.ah-chips').offsetHeight),0,'shortcuts are on Home only');
  await p.click('#mobileMiniOpen');await sleep(600);await p.waitForFunction(()=>[...document.querySelectorAll('#nowArt img')].some(i=>i.complete)).catch(()=>{});await sleep(500); // the real cover first, or it paints over the test colour
  const hue=c=>p.evaluate(async c=>{const tint=()=>document.documentElement.style.getPropertyValue('--tint-h'),was=tint(),v=document.createElement('canvas');v.width=v.height=40;const x=v.getContext('2d');x.fillStyle=c;x.fillRect(0,0,40,40);const i=new Image();document.querySelector('#nowArt').append(i);i.src=v.toDataURL();await i.decode();for(let n=0;n<30&&tint()===was;n++)await new Promise(r=>setTimeout(r,50));await new Promise(r=>setTimeout(r,60));i.remove();return ((+document.documentElement.style.getPropertyValue('--tint-h'))%360+360)%360},c);
  assert(Math.abs(await hue('#2040d0')-229)<6);assert(Math.abs(await hue('#20c040')-132)<6);
  const seen=()=>p.evaluate(()=>[...document.querySelectorAll('#right .expanded-actions>button,#right .pk-row>button')].filter(b=>b.offsetHeight).length);assert.equal(await seen(),5);await p.click('#lkMore');assert.equal(await seen(),12);assert(await p.isVisible('#right .expanded-actions [data-karaoke]'),'karaoke is with the tools');assert.equal(await p.getAttribute('#lkMore','aria-expanded'),'true');await p.click('#lkMore');assert.equal(await seen(),5)},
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
  const r=await q.evaluate(()=>({at:audio.currentTime,paused:audio.paused,fav:favorites.has(T.byTitle('Long 06').id)}));assert(Math.abs(r.at-at)<8,at+' '+JSON.stringify(r));assert(r.paused&&r.fav,JSON.stringify(r));await q.evaluate(()=>toggle());await q.waitForFunction(at=>!audio.paused&&audio.currentTime>at+.1,r.at,{timeout:5000});/* a slow computer needs a moment to open the stream; how fast it starts is measured elsewhere */assert(await moving(q));assert(await q.evaluate(()=>audio.currentTime)>=r.at)},
 async 'two quick taps on a song start it once'(p){
  await p.evaluate(()=>{view='all';render();window.__plays=[];audio.addEventListener('playing',()=>__plays.push(current?.title))});const r=p.locator('#rows tr[data-id] .track').nth(2);const t=await r.locator('b').textContent();await r.dblclick();await p.waitForFunction(t=>current?.title===t&&audio.currentTime>.5,t,{timeout:9000});assert(await moving(p));assert.deepEqual(await p.evaluate(()=>[document.querySelectorAll('audio:not(#outAudio)').length,document.querySelectorAll('#outAudio').length,outAudio.paused&&!outAudio.getAttribute('src')]),[1,1,true],'one player for songs; the one for podcasts is empty and silent')},
 async 'undo in Up next brings back a cleared queue, without the song that has played since'(p){
  await play(p,L(0));await p.evaluate(()=>{AfterhoursQueue.set(['Long 02','Long 03','Long 04'].map(n=>T.byTitle(n).id));renderQueue()});await sleep(50);const names=()=>p.evaluate(()=>queue.map(id=>trackBy(id).title));
  await p.evaluate(()=>{AfterhoursQueue.set([]);renderQueue();document.getElementById('queueTab').click()});await sleep(50);await p.evaluate(()=>document.querySelector('.experience-queue-undo').click());assert.deepEqual(await names(),['Long 02','Long 03','Long 04']);
  await p.evaluate(()=>AfterhoursQueue.move(2,0));await sleep(50);assert.deepEqual(await names(),['Long 04','Long 02','Long 03']);await p.evaluate(()=>next());await p.waitForFunction(()=>current?.title==='Long 04');await p.evaluate(()=>document.querySelector('.experience-queue-undo').click());assert.deepEqual(await names(),['Long 02','Long 03']);
  // what came by itself stays when you take back your own change, and a song you queue yourself outlives Flow's own pick of it
  const r=await p.evaluate(async()=>{const id=n=>T.byTitle(n).id,tick=()=>new Promise(r=>setTimeout(r,30)),out={};AfterhoursQueue.set([id('Long 02')]);await tick();AfterhoursQueue.add([id('Long 03')]);await tick();AfterhoursQueue.feed([id('Long 05')]);AfterhoursQueue.undo();out.fed=queue.map(x=>trackBy(x).title);
   // you clear the list, Flow picks one of the same songs and takes it back: yours keep their order
   AfterhoursQueue.set(['Long 02','Long 03','Long 04'].map(id));await tick();AfterhoursQueue.set([]);AfterhoursQueue.feed([id('Long 03')]);await tick();AfterhoursQueue.undo();AfterhoursQueue.unfeed([id('Long 03')]);out.order=queue.map(x=>trackBy(x).title);
   AfterhoursQueue.set([id('Long 06'),id('Long 06')]);AfterhoursQueue.unfeed([id('Long 06')]);out.mine=queue.map(x=>trackBy(x).title);return out});assert.deepEqual(r,{fed:['Long 02','Long 05'],order:['Long 02','Long 03','Long 04'],mine:['Long 06']})},
 async 'large: Back returns to the same place in a long list, and to the search you came from'(p){
  for(const [w,h,deep] of [[390,780,400],[1280,860,400],[390,780,2500]]){await p.setViewportSize({width:w,height:h});await p.evaluate(()=>{view='all';document.getElementById('search').value='';render()});await sleep(200);
   await toRow(p,deep);const id=await p.evaluate(()=>{const x=[...document.querySelectorAll('#rows tr[data-id]')].find(r=>r.getBoundingClientRect().top>innerHeight*.45&&trackBy(r.dataset.id).album);return x.dataset.id});assert(Math.abs(await p.evaluate(id=>list().findIndex(t=>t.id===id),id)-deep)<30);
   const top=()=>p.evaluate(id=>Math.round(document.querySelector('#rows tr[data-id="'+CSS.escape(id)+'"]')?.getBoundingClientRect().top??-1),id),was=await top();
   await p.evaluate(id=>document.querySelector('#rows tr[data-id="'+CSS.escape(id)+'"] .sub [data-go]').click(),id);await sleep(500);assert(await p.evaluate(()=>view.startsWith('artist:')));
   await p.click('.cx-back');await sleep(deep>1500?2500:250);assert.equal(await p.evaluate(()=>view),'all');const now=await top();assert(Math.abs(now-was)<=3,w+' px wide: row was at '+was+', now '+now)}
  await p.evaluate(()=>{const s=document.getElementById('search');s.value='Long 0';s.dispatchEvent(new Event('input',{bubbles:true}));render()});await sleep(400);await p.evaluate(()=>document.querySelector('#rows .sub [data-go]').click());await sleep(400);
  assert.equal(await p.inputValue('#search'),'');await p.click('.cx-back');await sleep(200);assert.equal(await p.inputValue('#search'),'Long 0');assert.match(await p.textContent('#listTitle'),/Search/);
  // the song you left from is no longer in the list
  await p.evaluate(()=>{document.getElementById('search').value='';for(const t of tracks.slice(100,400))favorites.add(t.id);view='favorites';render()});await sleep(600);await toRow(p,150);await p.evaluate(()=>{const r=[...document.querySelectorAll('#rows tr[data-id]')].find(r=>r.ariaRowIndex==152);r.scrollIntoView({block:'center'});window.__id=r.dataset.id;window.__next=r.nextElementSibling.dataset.id});
  // drawing the rows around it moves scrollY under us for a few frames: measure only once the page holds still
  const still=()=>p.evaluate(()=>new Promise(done=>{let last,n=0;const f=()=>{const now=scrollY+' '+document.documentElement.scrollHeight;n=now===last?n+1:0;last=now;n<10?requestAnimationFrame(f):done()};f()}));
  const at=id=>p.evaluate(id=>Math.round(document.querySelector('#rows tr[data-id="'+CSS.escape(window[id])+'"]')?.getBoundingClientRect().top??-1),id);await still();const y=await p.evaluate(()=>scrollY),gone=await at('__id');await p.evaluate(()=>{document.querySelector('#rows tr[data-id="'+CSS.escape(__id)+'"] .sub [data-go]').click();favorites.delete(__id)});await sleep(400);
  await p.click('.cx-back');await sleep(500);await still();const next=await at('__next');assert(y>500&&Math.abs(next-gone)<=3,'the next song should be where the one that left was, at '+gone+': now '+next);
  // Recently played: the same row comes back, and still does when the song you left from was played and moved to the top
  for(const played of [false,true]){await p.evaluate(()=>{recent=tracks.slice(100,150).map(t=>t.id);view='recent';render()});await sleep(500);await p.evaluate(()=>{const r=document.querySelectorAll('#rows tr[data-id]')[25];r.scrollIntoView({block:'center'});window.__id=r.dataset.id;window.__next=r.nextElementSibling.dataset.id});await still();const was=await at('__next');
   await p.evaluate(played=>{document.querySelector('#rows tr[data-id="'+CSS.escape(__id)+'"] .sub [data-go]').click();if(played)recent=[__id,...recent.filter(x=>x!==__id)]},played);await sleep(400);await p.click('.cx-back');await sleep(500);await still();const now=await at('__next');assert(Math.abs(now-was)<=3,'recent'+(played?', played':'')+': next song was at '+was+', now '+now)}},
 async 'a list you queue keeps the song Flow had already lined up'(p){
  await p.evaluate(()=>{view='all';render()});await play(p,L(0));const id=await p.evaluate(()=>T.until(()=>{const f=AfterhoursFlow.state().flowPick;return f&&queue.length===1&&queue[0]===f&&f},9000).then(()=>AfterhoursFlow.state().flowPick));
  const want=await p.evaluate(id=>{const o=tracks.filter(t=>t.vault&&t.id!==id&&t.id!==current.id).slice(0,2).map(t=>t.id),l=[o[0],id,o[1]];AfterhoursQueue.set(l);return l},id);await sleep(900);assert.deepEqual(await p.evaluate(()=>queue.slice()),want)},
 async 'the song Flow lined up is yours once you queue it: it stays, once, and survives a refresh'(p){
  await p.evaluate(()=>{view='all';render()});const bad=[];
  for(const how of ['first','add','insert','set']){
   await p.evaluate(()=>{AfterhoursQueue.set([])});await play(p,L(how==='first'?0:how==='add'?1:how==='insert'?2:3));
   const id=await p.evaluate(()=>T.until(()=>{const f=AfterhoursFlow.state().flowPick;return f&&queue.length===1&&queue[0]===f&&f},9000).then(()=>AfterhoursFlow.state().flowPick));
   await p.evaluate(([how,id])=>{how==='insert'?AfterhoursQueue.insert(0,id):AfterhoursQueue[how]([id])},[how,id]);const now=await p.evaluate(()=>get('queue',[]));await sleep(1200);
   const r=await p.evaluate(id=>({live:queue.filter(x=>x===id).length,saved:get('queue',[]).filter(x=>x===id).length}),id);if(r.live!==1||r.saved!==1||!now.includes(id))bad.push(how+' '+JSON.stringify({...r,atOnce:now.includes(id)}));}
  assert.deepEqual(bad,[])},
 async 'large: only rows near the screen are drawn, they are the right ones, and opening and scrolling stay quick'(p){
  await rowsWrong(p);await sleep(1500);for(const [w,h] of [[390,844],[1280,860]]){await p.setViewportSize({width:w,height:h});await p.evaluate(()=>{view='home';render();scrollTo(0,0);window.__list=tracks});await sleep(800);
   const r=await p.evaluate(async()=>{const lt=[],po=new PerformanceObserver(l=>l.getEntries().forEach(e=>lt.push(Math.round(e.duration))));po.observe({type:'longtask'});const frame=()=>new Promise(r=>requestAnimationFrame(r)),n=()=>document.querySelectorAll('#rows tr').length,wrong=new Set(),out={},see=()=>{const x=__wrong();if(x)wrong.add(x);out.most=Math.max(out.most||0,n())};
    const t=performance.now();view='all';render();await frame();await new Promise(r=>setTimeout(r,0));out.open=Math.round(performance.now()-t);see();await new Promise(r=>setTimeout(r,400));
    for(const by of [260,-190,1700,-2300])for(let i=0;i<60;i++){scrollBy({top:by,behavior:'instant'});await frame();await new Promise(r=>setTimeout(r,0));see()}
    const at=async y=>{scrollTo({top:y,behavior:'instant'});await frame();await new Promise(r=>setTimeout(r,0));see();return [...document.querySelectorAll('#rows tr[data-id]')].filter(r=>r.getBoundingClientRect().top<innerHeight*.6).at(-1)?.ariaRowIndex-2},H=()=>document.documentElement.scrollHeight;
    out.middle=await at(H()/2);await at(H());out.lastShown=document.querySelector('#rows').lastElementChild.previousElementSibling.dataset.id===tracks.at(-1).id;out.start=await at(0);await new Promise(r=>setTimeout(r,300));
    return {...out,wrong:[...wrong].slice(0,5),n:tracks.length,count:document.querySelector('.table').getAttribute('aria-rowcount'),long:Math.max(0,...lt)}});if(process.env.SHOW)console.log(w,JSON.stringify(r));
   assert.deepEqual(r.wrong,[]);assert(r.most<=120,'rows in the page: '+r.most);assert(Math.abs(r.middle-r.n/2)<60,'middle '+r.middle);assert(r.lastShown,'the last song is at the end');assert.equal(+r.count,r.n+1);
   assert(r.open<400,'first paint '+r.open+' ms');assert(r.long<200,'longest freeze '+r.long+' ms')}
  // “Show all” matches of a search, then a short list again
  await p.evaluate(()=>{const s=document.getElementById('search');s.value='filler';s.dispatchEvent(new Event('input',{bubbles:true}));render()});await sleep(200);assert.equal(await p.locator('#rows tr').count(),61);await p.locator('[data-search-all]').click();await sleep(300);await p.evaluate(()=>{window.__list=list()});assert.equal(await p.evaluate(()=>__list.length),12000);await toRow(p,11000);
  assert.equal(await p.evaluate(()=>__wrong()),'');assert(await p.locator('#rows tr').count()<=120);assert(await p.evaluate(()=>[...document.querySelectorAll('#rows tr[data-id]')].every(r=>r.querySelector('.sub [data-go]'))),'artist links on every row');
  await p.evaluate(()=>{document.getElementById('search').value='';view='home';render()});assert.deepEqual(await p.evaluate(()=>[document.querySelectorAll('#rows tr').length,document.querySelectorAll('.rw-gap').length,document.querySelector('.table').hasAttribute('aria-rowcount')]),[12,0,false])},
 async 'large: rows of different heights never make the page jump or leave a gap'(p){
  await rowsWrong(p);await p.evaluate(()=>{const s=document.createElement('style');s.textContent='#rows tr[aria-rowindex$="3"] .track b{padding-bottom:26px}#rows tr[aria-rowindex$="7"] .track b{padding-bottom:9px}';document.head.append(s);window.__list=tracks});
  for(const [w,h] of [[390,844],[1280,860]]){await p.setViewportSize({width:w,height:h});await p.evaluate(()=>{view='all';render()});await sleep(200);await toRow(p,6000);
   const bad=await p.evaluate(async()=>{const bad=[],frame=()=>new Promise(r=>requestAnimationFrame(()=>setTimeout(r,0))),mid=()=>[...document.querySelectorAll('#rows tr[data-id]')].find(r=>r.getBoundingClientRect().top>innerHeight*.4);
    for(const by of [-330,140,-90])for(let i=0;i<50;i++){const r=mid(),a=r.getBoundingClientRect().top;scrollBy({top:by,behavior:'instant'});await frame();const d=r.isConnected?r.getBoundingClientRect().top-a+by:NaN;if(!(Math.abs(d)<=1.5))bad.push([by,i,d]);const x=__wrong();if(x)bad.push(x);if(i%25===24){const q=mid(),b=q.getBoundingClientRect().top;await new Promise(r=>setTimeout(r,320));const e=q.getBoundingClientRect().top-b;if(Math.abs(e)>1.5)bad.push(['rest',e])}}
    scrollTo({top:0,behavior:'instant'});await frame();await new Promise(r=>setTimeout(r,300));const f=document.querySelector('#rows tr[data-id]'),g=f.getBoundingClientRect().top-document.getElementById('rows').getBoundingClientRect().top;if(f.dataset.id!==tracks[0].id||Math.abs(g)>1)bad.push(['start',g]);return bad.slice(0,6)});assert.deepEqual(bad,[],w+' px wide')}
  await toRow(p,3000);const row=()=>p.evaluate(()=>{const r=[...document.querySelectorAll('#rows tr[data-id]')].find(r=>r.getBoundingClientRect().bottom>0);return r.ariaRowIndex-2}),was=await row();await p.setViewportSize({width:390,height:844});await sleep(400);assert(Math.abs(await row()-was)<=1,'turning the phone keeps the place: '+was+' then '+await row());assert.equal(await p.evaluate(()=>__wrong()),'')},
 async 'large: a song far down can be selected, liked, played and kept by the keyboard'(p){
  await rowsWrong(p);await p.evaluate(()=>{window.__list=tracks;AfterhoursQueue.set([]);const t=T.byTitle('Long 01'),x=tracks.splice(tracks.indexOf(t),1)[0];tracks.splice(7000,0,x);view='all';render()});await sleep(300);await toRow(p,7000);const q='#rows tr[data-id="'+await p.evaluate(()=>tracks[7000].id)+'"]';
  await p.click(q+' [data-action=fav]');assert.equal((await p.textContent(q+' [data-action=fav]')).slice(0,1),'♥');assert.equal(await p.evaluate(()=>__wrong()),'','a change keeps the place');
  await p.click(q+' .track b');await p.waitForFunction(()=>current?.title==='Long 01'&&audio.currentTime>.3,null,{timeout:9000});assert.equal(await p.locator('#rows tr.active').count(),1);assert.equal(await p.textContent(q+' [data-action=play]'),'♫');
  await p.evaluate(()=>scrollTo({top:0,behavior:'instant'}));await sleep(300);assert.equal(await p.locator(q).count(),0);await toRow(p,7000);assert.equal(await p.locator(q+'.active').count(),1,'the playing song is still marked when you come back');
  assert.equal(await p.evaluate(()=>{AfterhoursQueue.set([]);return upcoming(1)[0].id}),await p.evaluate(()=>tracks[7001].id),'the next song follows in the list');
  // select: one, scroll away and back, then all
  // Open the actual accessible selection action on a different visible row; a synthetic touch on the first mounted row may be outside the viewport.
  const selectId=await p.evaluate(id=>[...document.querySelectorAll('#rows tr[data-id]')].find(r=>{const b=r.getBoundingClientRect();return r.dataset.id!==id&&b.top>100&&b.bottom<innerHeight-120})?.dataset.id,await p.evaluate(()=>tracks[7000].id));assert(selectId,'another row is visible');await p.click('#rows tr[data-id="'+selectId+'"] [data-action=more]');await p.click('#trackDialog .qt-rest');await p.click('#cxSheetActions [data-s=select]');await p.waitForFunction(()=>document.body.classList.contains('cx-selecting'));
  assert(await p.evaluate(()=>document.body.classList.contains('cx-selecting')));const base=await p.evaluate(()=>parseInt(document.querySelector('#cxSelBar b').textContent)||0);await toRow(p,7000);await p.click(q);assert(await p.locator(q+'.cx-sel').count());await toRow(p,200);await toRow(p,7000);assert(await p.locator(q+'.cx-sel .cx-tick').count(),'still selected after scrolling away');
  assert.equal(await p.evaluate(()=>parseInt(document.querySelector('#cxSelBar b').textContent)),base+1);await p.click('[data-sel=all]');assert.equal(await p.evaluate(()=>parseInt(document.querySelector('#cxSelBar b').textContent)),12008);await toRow(p,3000);assert.equal(await p.locator('#rows tr[data-id]:not(.cx-sel)').count(),0);await p.click('[data-sel=done]');
  // keyboard: the focused button survives scrolling away, and Tab goes on from there
  await toRow(p,500);const f=await p.evaluate(()=>{const r=[...document.querySelectorAll('#rows tr[data-id]')].find(r=>r.getBoundingClientRect().top>300);r.querySelector('[data-action=more]').focus();return r.ariaRowIndex-2});await toRow(p,9000);assert.equal(await p.evaluate(()=>document.activeElement.closest('tr')?.ariaRowIndex-2),f);assert.equal(await p.evaluate(()=>__wrong()),'');
  await p.keyboard.press('Tab');await sleep(250);assert.equal(await p.evaluate(()=>document.activeElement.closest('tr')?.ariaRowIndex-2),f+1);assert.equal(await p.evaluate(()=>__wrong()),'');
  for(let i=0;i<30;i++)await p.keyboard.press('Tab');await sleep(100);const g=await p.evaluate(()=>{const r=document.activeElement.closest('tr'),b=r.getBoundingClientRect();return [r.ariaRowIndex-2,b.top>=0&&b.bottom<=innerHeight]});assert(g[0]>f+4&&g[1],String(g))},
 async 'large: a long playlist can be reordered far down, and songs swiped, without losing the place'(p){
  await rowsWrong(p);await p.evaluate(()=>{playlists.push({id:'lp1',name:'Long one',ids:tracks.slice(50,850).map(t=>t.id)});view='pl:lp1';render();window.__list=list()});await sleep(300);await toRow(p,600);
  const a=await p.evaluate(()=>{const r=[...document.querySelectorAll('#rows tr[data-id]')].find(r=>r.getBoundingClientRect().top>200);return r.ariaRowIndex-2}),id=k=>p.evaluate(k=>playlists.find(x=>x.id==='lp1').ids[k],k),one=await id(a),three=await id(a+2),y=await p.evaluate(()=>scrollY);
  await p.dragAndDrop('#rows tr[data-id="'+one+'"] .track b','#rows tr[data-id="'+three+'"] .track b');await sleep(250);assert.equal(await id(a+2),one);assert.equal(await id(a+1),three);{const y2=await p.evaluate(()=>scrollY);assert(Math.abs(y2-y)<3,'the page moved from '+y+' to '+y2)};await p.evaluate(()=>{window.__list=list()});assert.equal(await p.evaluate(()=>__wrong()),'');assert(!await p.evaluate(()=>document.body.classList.contains('cx-dragging')));
  await p.locator('#rows tr[data-id="'+one+'"] .cx-remove').click({force:true});await sleep(200);assert.equal(await p.evaluate(()=>list().length),799);assert.equal(await p.locator('#rows tr[data-id="'+one+'"]').count(),0);
  // a finger that scrolls keeps its row; a swipe far down plays that song next
  await p.setViewportSize({width:390,height:844});await sleep(300);const c=await p.context().newCDPSession(p);await c.send('Emulation.setTouchEmulationEnabled',{enabled:true});await toRow(p,400);const g=await p.evaluate(()=>{const r=[...document.querySelectorAll('#rows tr[data-id]')].find(r=>r.getBoundingClientRect().top>300),b=r.getBoundingClientRect();return {id:r.dataset.id,x:b.left+60,y:b.top+b.height/2}});
  const touch=(type,x,y)=>c.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y}]});await touch('touchStart',g.x,g.y);await p.evaluate(()=>scrollBy({top:9000,behavior:'instant'}));await sleep(100);assert.equal(await p.locator('#rows tr[data-id="'+g.id+'"]').count(),1,'the row under the finger stays');await p.evaluate(()=>scrollBy({top:-9000,behavior:'instant'}));await sleep(100);await touch('touchEnd');await sleep(500);
  await p.evaluate(()=>{AfterhoursQueue.set([])});const s=await p.evaluate(()=>{const r=[...document.querySelectorAll('#rows tr[data-id]')].find(r=>r.getBoundingClientRect().top>400),b=r.getBoundingClientRect();return {id:r.dataset.id,x:b.left+60,y:b.top+b.height/2}});await touch('touchStart',s.x,s.y);for(let k=1;k<=8;k++){await touch('touchMove',s.x+k*22,s.y);await sleep(16)}await touch('touchEnd');await sleep(400);assert.equal(await p.evaluate(()=>queue[0]),s.id)},
 async 'the sheet: a song change, a second finger or a quick tap never leave it halfway; lyrics scroll; Reduce Motion can swipe'(p){
  await p.setViewportSize({width:390,height:780});const c=await p.context().newCDPSession(p);await c.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5});await play(p,L(0));
  const touch=(type,...at)=>c.send('Input.dispatchTouchEvent',{type,touchPoints:at.map(([x,y,id=0])=>({x,y,id}))}),st=()=>p.evaluate(()=>({...AfterhoursRoom.state(),half:document.getElementById('right').classList.contains('rm-moving')})),rest=async open=>{const w=new Error().stack.split('\n')[2].match(/:(\d+:\d+)/)?.[1];await p.waitForFunction(o=>{const s=AfterhoursRoom.state();return !s.moving&&s.open===o&&!document.getElementById('right').classList.contains('rm-moving')},open,{timeout:10000}).catch(async()=>{throw Error(w+' not at rest, wanted open '+open+': '+JSON.stringify(await st()))})};
  const mini=()=>p.evaluate(()=>{const r=document.getElementById('miniArt').getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]}),up=async()=>{const [x,y]=await mini();await touch('touchStart',[x,y]);for(let k=1;k<=8;k++){await touch('touchMove',[x,y-k*50]);await sleep(16)}await touch('touchEnd');await rest(true)};
  await up();
  // the cover under the finger is replaced in the middle of the drag
  await touch('touchStart',[195,200]);for(let k=1;k<=5;k++){await touch('touchMove',[195,200+k*20]);await sleep(16)}await p.evaluate(()=>{const a=document.getElementById('nowArt');a.innerHTML=a.innerHTML});const p0=(await st()).p;for(let k=6;k<=20;k++){await touch('touchMove',[195,200+k*20]);await sleep(16)}assert((await st()).p<p0-.2,'still follows the finger');await touch('touchEnd');await rest(false);
  // a second finger comes and goes: the first still leads
  await up();await touch('touchStart',[195,200]);for(let k=1;k<=5;k++){await touch('touchMove',[195,200+k*20]);await sleep(16)}await touch('touchStart',[195,300],[100,500,1]);await touch('touchMove',[195,300]);const q=(await st()).p;for(let k=6;k<=20;k++){await touch('touchMove',[195,200+k*20]);await sleep(16)}assert((await st()).p<q-.2,'the first finger still leads');await touch('touchEnd');await rest(false);
  // a second quick tap while it opens does not send it back
  const again=await mini();await touch('touchStart',again);await touch('touchEnd');await sleep(60);if((await st()).moving){await touch('touchStart',again);await touch('touchEnd')}await rest(true);
  // touched while it moves, slid sideways and let go at once: it finishes what it was doing
  for(let n=0;n<4;n++){const open=(await st()).open;await p.evaluate(o=>document.getElementById(o?'closeRight':'mobileMiniOpen').click(),open);if(open&&!(await st()).moving)await p.evaluate(()=>document.getElementById('mobileMiniOpen').click());await sleep(90);
   await p.evaluate(()=>{const s=document.getElementById('right'),go=(type,x)=>{const t=new Touch({identifier:7,target:s,clientX:x,clientY:600});s.dispatchEvent(new TouchEvent(type,{touches:type==='touchend'?[]:[t],changedTouches:[t],bubbles:true,cancelable:true}))};go('touchstart',100);for(let x=110;x<200;x+=20)go('touchmove',x);go('touchend',200)});
   await p.waitForFunction(()=>{const s=AfterhoursRoom.state();return !s.moving&&(s.p===0||s.p===1)&&!document.getElementById('right').classList.contains('rm-moving')},null,{timeout:3000}).catch(async()=>{throw Error('stuck half way '+JSON.stringify(await st()))})}
  if(!(await st()).open){await p.evaluate(()=>document.getElementById('mobileMiniOpen').click())}await rest(true);
  // lyrics that are scrolled scroll back, the sheet stays
  await p.setViewportSize({width:390,height:1200});await sleep(300);  const at=await p.evaluate(()=>{const l=document.getElementById('lyricPanel');l.innerHTML='<p style="height:3000px">words</p>';l.style.cssText='height:300px;overflow:auto';l.scrollTop=400;const r=l.getBoundingClientRect();return {y:r.top+30,top:l.scrollTop}});assert(at.top>0&&at.y<1160,JSON.stringify(at));await touch('touchStart',[195,at.y]);for(let k=1;k<=6;k++){await touch('touchMove',[195,Math.min(1195,at.y+k*12)]);await sleep(16)}assert.equal((await st()).half,false,'lyrics moved the sheet');await touch('touchEnd');await rest(true);await p.setViewportSize({width:390,height:780});await sleep(300);
  // Reduce Motion: a swipe still closes and opens
  await p.emulateMedia({reducedMotion:'reduce'});await touch('touchStart',[195,200]);for(let k=1;k<=6;k++){await touch('touchMove',[195,200+k*25]);await sleep(16)}await touch('touchEnd');await rest(false);await sleep(250);await up();},
 async 'moving a song in Up next with a finger or the arrow keys'(p){
  await p.setViewportSize({width:390,height:780});const c=await p.context().newCDPSession(p);await c.send('Emulation.setTouchEmulationEnabled',{enabled:true});
  await play(p,L(0));await p.evaluate(()=>{AfterhoursQueue.set(['Long 02','Long 03','Long 04','Long 05','Long 06'].map(n=>T.byTitle(n).id))});await p.evaluate(()=>document.getElementById('mobileNow').click());await sleep(700);await p.evaluate(()=>{document.getElementById('queueTab').click()});await sleep(300);
  await p.waitForFunction(()=>{const r=document.querySelector('#queuePanel .cx-grip')?.getBoundingClientRect(),k=r&&[r.x,r.y,r.width].join(),same=k&&k===window.__k;window.__k=k;return same},null,{polling:120,timeout:5000}); // the panel has finished opening
  const names=()=>p.evaluate(()=>queue.map(id=>trackBy(id).title.slice(-1)).join('')),grip=i=>p.evaluate(i=>{const g=document.querySelectorAll('#queuePanel .cx-qrow[data-qi] .cx-grip')[i];g.scrollIntoView({block:'center'});const r=g.getBoundingClientRect(),q=g.closest('.cx-qrow').getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2,h:q.height,w:g.offsetWidth/* its own size: the press animation shrinks the picture of it for a moment */,seen:!!document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)?.closest('.cx-grip')}},i);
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
  await p.evaluate(()=>{playlists.splice(playlists.findIndex(x=>x.id==='jb1'),1);AfterhoursConnect.setContext('all',tracks.map(t=>t.id));render()});assert.equal(await p.evaluate(()=>document.querySelectorAll('[data-jb="pl:jb1"]').length),0,'a deleted playlist leaves Home')},
 async 'filters: the list you see is the list that plays, and saved songs are marked'(p){
  await p.evaluate(()=>{AfterhoursQuiet.short=0}); // filters on a list as short as this one too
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
  await play(p,L(0));await p.evaluate(()=>{const x=T.byTitle('Long 01');chosen=x;trackDialog.showModal()});await p.click('#trackDialog .qt-rest');await p.waitForSelector('[data-dg-off]');assert.match(await p.textContent('[data-dg-off]'),/Keep offline/);await p.click('[data-dg-off]');await p.evaluate(()=>T.until(()=>AfterhoursPrefetch.offlineState(T.byTitle('Long 01'))==='saved'));await p.waitForFunction(()=>/Offline/.test(document.querySelector('[data-dg-off]').textContent),null,{timeout:3000});await p.evaluate(()=>trackDialog.close());
  await p.evaluate(()=>AfterhoursDiag.open());const t=await p.textContent('#diagBody');assert.match(t,/Long 00/);assert.match(t,/Time to first audio/);assert(!/undefined|NaN/.test(t),t);
  for(const [w,h,n] of [[1280,860,'desktop'],[375,812,'phone']]){await p.setViewportSize({width:w,height:h});await sleep(200);const o=await p.evaluate(()=>[diagDialog.scrollWidth,diagDialog.clientWidth]);assert(o[0]<=o[1]+1,'sideways scroll '+o);if(process.env.SHOTS)await p.screenshot({path:process.env.SHOTS+'/diag-'+n+'.png'});}
  await p.evaluate(()=>{diagDialog.close();document.getElementById('settings').showModal();setTimeout(()=>{document.querySelector('.qt-part[data-name=Playback]').open=true;dgSettings.scrollIntoView()},100)});await sleep(200);if(process.env.SHOTS)await p.screenshot({path:process.env.SHOTS+'/settings.png'});},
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
 async 'next: a song Flow lined up and you then start yourself does not play twice'(p){
  await p.evaluate(()=>{settings.shuffle=false;settings.autoNext=true});await play(p,'Long 01');await p.waitForFunction(()=>{const f=AfterhoursFlow.state().flowPick;return f&&queue.length===1&&queue[0]===f},null,{timeout:9000});
  const r=await p.evaluate(()=>{const f=queue[0],o=tracks.find(t=>t.vault&&t.id!==f&&t.id!==current.id).id;AfterhoursConnect.setContext('album:x',[f,o]);playTrack(trackBy(f));next();return {f,o,at:anchorId(),queue:queue.slice()}});assert.equal(r.at,r.o,'Next goes on to the next song');assert(!r.queue.includes(r.f))},
 async 'pins: a playlist, album and artist on Home, reordered, played, kept after reload'(p){
  await p.setViewportSize({width:390,height:780});await p.evaluate(()=>{playlists.push({id:'pn1',name:'Late <b>drive</b>',ids:['Long 03','Long 05','Long 07'].map(n=>T.byTitle(n).id)});persist();settings.shuffle=false;settings.autoNext=true});
  for(const v of ['pl:pn1','album:Album 1','artist:Artist 2']){await p.evaluate(v=>{view=v;render()},v);await p.click('#cxHeader [data-cx=head-more]');await p.click('#cxHeader [data-pin]');assert.equal(await p.getAttribute('#cxHeader [data-pin]','aria-pressed'),'true')}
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
 async 'phone menu: ☰ opens the whole menu, every row can be reached, and it closes in every way'(p){
  const shown=()=>p.evaluate(()=>{const s=document.querySelector('.sidebar');return s.checkVisibility({visibilityProperty:true})&&s.getBoundingClientRect().left>-1}),open=async()=>{await p.click('#cxMenu');await sleep(450);assert(await shown(),'open')},gone=async w=>{await sleep(450);assert(!await shown(),'still open after '+w);assert(!await p.evaluate(()=>document.querySelector('.main').inert),'page is usable after '+w)};
  await p.evaluate(()=>{playlists.push({id:'kept',name:'Kept list',ids:[]});save('starred-playlists',['kept']);render()});
  for(const [w,h] of [[390,844],[320,568]]){await p.setViewportSize({width:w,height:h});await sleep(450);assert(!await shown(),'closed at first');await open();if(process.env.SHOTS)await p.screenshot({path:`${process.env.SHOTS}/menu-${w}.png`});
   const bad=await p.evaluate(async()=>{const s=document.querySelector('.sidebar'),want=['Home','Library','Playlists','For you','Favorites','Recently played','New songs','Trending','Podcasts','Pep talks','Kept list','New playlist','More','Settings'],o=[],rows=[...s.querySelectorAll('button')].filter(b=>b.checkVisibility()&&b.id!=='closeLibraryDrawer').sort((a,b)=>a.getBoundingClientRect().top-b.getBoundingClientRect().top),names=rows.map(b=>(b.querySelector('span')||b).textContent.trim());if(names.join()!==want.join())o.push(names.join());const lefts=new Set(rows.map(b=>Math.round(b.querySelector('span').getBoundingClientRect().left)));if(lefts.size!==1)o.push('not in one line: '+[...lefts]);
    for(const b of rows){b.scrollIntoView({block:'nearest'});const r=b.getBoundingClientRect();if(r.height<44||!b.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)))o.push('cannot tap '+b.textContent)}return o});assert.deepEqual(bad,[]);
   assert(await p.evaluate(()=>document.querySelector('.main').inert&&document.getElementById('cxMenu').getAttribute('aria-expanded')==='true'),'the page behind waits');await p.click('#closeLibraryDrawer');await gone('✕');assert.equal(await p.evaluate(()=>document.activeElement.id),'cxMenu')}
  await p.setViewportSize({width:390,height:844});for(const v of ['all','studio','trending','new','playlists','favorites','recent','pl:kept','artist:Artist 1','album:Album 1']){await p.evaluate(v=>AfterhoursConnect.go(v),v);await sleep(300);if(process.env.SHOTS)await p.screenshot({path:`${process.env.SHOTS}/ham-${v.split(':')[0]}.png`,clip:{x:0,y:0,width:390,height:420}});
   const at=await p.evaluate(()=>{const b=['cxMenu','quietMenuBtn'].map(i=>document.getElementById(i)).filter(b=>b.checkVisibility()),r=b[0]?.getBoundingClientRect();return b.length===1&&r.width>=44&&r.height>=44&&b[0].contains(document.elementFromPoint(r.left+22,r.top+22))?b[0].id:null});assert(at,'no single ☰ to tap on '+v);await p.click('#'+at);await sleep(450);assert(await shown(),'opens on '+v);await p.click('#closeLibraryDrawer');await gone('✕ on '+v);assert.equal(await p.evaluate(()=>document.activeElement.id),at)}
  await p.evaluate(()=>AfterhoursConnect.go('all'));for(const [name,v] of [['new','new'],['favorites','favorites'],['recent','recent'],['pl:kept','pl:kept'],['home','home']]){await p.evaluate(()=>[...document.querySelectorAll('#cxMenu,#quietMenuBtn')].find(b=>b.checkVisibility()).click());await sleep(450);await p.click(`.sidebar [data-view="${name}"]`);await gone(name);assert.equal(await p.evaluate(()=>view),v)}
  await open();await p.mouse.click(380,400);await gone('the dark part');await open();await p.keyboard.press('Escape');await gone('Escape');
  await p.evaluate(()=>AfterhoursConnect.go('all'));await open();await p.goBack();await gone('Back');
  await open();await p.click('#quietMoreBtn');await gone('More');assert(await p.evaluate(()=>document.getElementById('quietMore').open));await p.click('#quietMore .close');await open();await p.click('#settingsBtn');await gone('Settings');assert(await p.evaluate(()=>document.getElementById('settings').open));await p.evaluate(()=>document.getElementById('settings').close());
  const swipe=(dx,dy)=>p.evaluate(async([dx,dy])=>{const s=document.querySelector('.sidebar'),t=(type,x,y)=>{const o=new Touch({identifier:1,target:s,clientX:x,clientY:y}),l=type==='touchend'?[]:[o];s.dispatchEvent(new TouchEvent(type,{bubbles:true,touches:l,targetTouches:l,changedTouches:[o]}))};t('touchstart',250,300);for(let i=1;i<=5;i++){t('touchmove',250+dx*i/5,300+dy*i/5);await new Promise(r=>setTimeout(r,40))}t('touchend',250+dx,300+dy)},[dx,dy]);
  await open();await swipe(-5,-150);await sleep(400);assert(await shown(),'scrolling the menu keeps it open');await swipe(-20,0);await sleep(400);assert(await shown(),'a small slip keeps it open');await swipe(-160,10);await gone('a swipe');
  await open();await p.setViewportSize({width:1280,height:860});await sleep(400);assert(await shown()&&!await p.evaluate(()=>document.querySelector('.main').inert),'turning into a wide screen leaves the normal menu')},
 async 'new songs: one shelf a day from the catalogue\'s dates, a tap plays on from there'(p){
  await p.evaluate(()=>{const v=tracks.filter(t=>t.vault&&/^Long 0[1-4]$/.test(t.title)),now=Date.now(),D=864e5;v.forEach((t,i)=>t.vault.requestNumber=901+i);const at=[now,now-1,now-D,now-20*D];window.__req=v.map((t,i)=>({number:901+i,title:t.title,artist:t.artist,versions:[],open:{addedAt:at[i]}}));__req.push({number:999,title:'Not here',artist:'X',versions:[],open:{addedAt:now}},{number:998,title:'Old',artist:'X',versions:[]});
   window.AfterhoursVault={...AfterhoursVault,getRequests:()=>__req};AfterhoursConnect.go('new')});await sleep(300);
  const see=()=>p.evaluate(()=>[...document.querySelectorAll('.nw-day')].map(s=>[s.querySelector('h2').firstChild.textContent,[...s.querySelectorAll('b')].map(b=>b.textContent)]));
  const s=await see();assert.equal(s.length,3);assert.deepEqual(s[0],['Today',['Long 01','Long 02']]);assert.deepEqual(s[1],['Yesterday',['Long 03']]);assert.deepEqual(s[2][1],['Long 04']);
  for(const [n,w,h] of [['phone',390,844],['small',320,568],['desktop',1280,860]]){await p.setViewportSize({width:w,height:h});await sleep(300);assert(await p.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1),n+' too wide');if(process.env.SHOTS)await p.screenshot({path:process.env.SHOTS+'/new-'+n+'.png'})}
  await p.click('[data-arrived] >> nth=1');await p.waitForFunction(()=>current?.title==='Long 02'&&!audio.paused,null,{timeout:9000});assert.deepEqual(await p.evaluate(()=>queue.map(id=>trackBy(id).title)),['Long 03','Long 04']);
  await p.click('#quietMoreBtn');await p.click('#quietMore button:text-is("New songs")');assert.equal(await p.evaluate(()=>view),'new')},
 async 'rename: a song takes your name everywhere, keeps playing, is still known by its own, and goes back'(p){
  await p.setViewportSize({width:390,height:844});await play(p,'Long 01');await p.evaluate(()=>{window.__id=current.id;favorites.add(__id);playlists.push({id:'rn1',name:'R',ids:[__id]});persist();view='all';render();AfterhoursConnect.openTrack(trackBy(__id))});await sleep(300);
  await p.click('#trackDialog .qt-rest');await p.click('#cxSheetActions [data-s=rename]');assert.equal(await p.inputValue('#songNameT'),'Long 01');assert(!await p.isVisible('#songNameOwn'));
  await sleep(700);const fits=await p.evaluate(()=>{const d=document.getElementById('songName').getBoundingClientRect(),r=document.querySelector('#songName button[value=save]').getBoundingClientRect();return [d.left>=0,d.right<=innerWidth,r.top>0,r.bottom<=innerHeight,r.height>=44]});assert(fits.every(Boolean),'the window and Save fit a phone: '+fits);if(process.env.SHOTS)await p.screenshot({path:process.env.SHOTS+'/rename.png'});
  await p.fill('#songNameT','My <b>song</b>');await p.click('#songName button[value=save]');await sleep(400);
  const look=()=>p.evaluate(()=>({now:document.getElementById('nowTitle').textContent,row:document.querySelector('#rows tr[data-id="'+__id+'"]')?.textContent||'',t:trackBy(__id).title,fav:favorites.has(__id),pl:playlists.find(x=>x.id==='rn1').ids.map(trackBy)[0].title,have:AfterhoursFind.have({title:'Long 01',artist:'Artist 1',album:'Album 1'})?.id===__id,key:AfterhoursTasteAdapter.key(trackBy(__id)),playing:!audio.paused,cur:current.title}));
  let s=await look();assert.deepEqual([s.now,s.t,s.pl,s.cur],Array(4).fill('My <b>song</b>'));assert(s.row.includes('My <b>song</b>'),s.row);assert(s.fav&&s.have&&s.playing,JSON.stringify(s));const key=s.key;
  await p.evaluate(()=>{rebuild()});assert.equal((await look()).t,'My <b>song</b>','kept when the library is read again');
  await p.evaluate(()=>{AfterhoursConnect.openTrack(trackBy(__id))});await sleep(300);await p.click('#trackDialog .qt-rest');await p.click('#cxSheetActions [data-s=rename]');assert.match(await p.textContent('#songNameWas'),/Long 01/);await p.click('#songNameOwn');await sleep(400);
  s=await look();assert.deepEqual([s.now,s.t,s.key],['Long 01','Long 01',key]);assert(s.row.includes('Long 01')&&s.fav&&s.playing)},
 async 'stars: the side menu shows only starred playlists, kept after reload'(p){
  await p.setViewportSize({width:1280,height:800});await p.evaluate(()=>{playlists.push({id:'st1',name:'Late <b>drive</b>',ids:[T.byTitle('Long 03').id]},{id:'st2',name:'Gym',ids:[T.byTitle('Long 05').id]});persist();view='playlists';render()});
  const menu=()=>p.evaluate(()=>[...document.querySelectorAll('#playlistNav [data-view] span')].map(b=>b.textContent));
  assert.deepEqual(await menu(),[],'nothing starred, nothing listed');assert.match(await p.textContent('#playlistNav'),/Star a playlist/);
  await p.click('.cx-tile [data-cx=star][data-pl=st1]');assert.equal(await p.evaluate(()=>view),'playlists','the star does not open the playlist');assert.deepEqual(await menu(),['Late <b>drive</b>']);
  if(process.env.SHOTS){await sleep(500);await p.screenshot({path:process.env.SHOTS+'/stars-page.png'})}
  await p.evaluate(()=>{view='pl:st2';render()});await p.click('#cxHeader [data-cx=star]');assert.equal(await p.getAttribute('#cxHeader [data-cx=star]','aria-pressed'),'true');assert.deepEqual(await menu(),['Late <b>drive</b>','Gym']);
  for(const width of [760,1000,1280]){await p.setViewportSize({width,height:800});await sleep(150);assert(await p.evaluate(()=>{const y=s=>document.querySelector('#cxHeader '+s).getBoundingClientRect(),a=y('.cx-star'),b=y('[data-cx=head-more]');return b.left>=a.right-16&&Math.abs(a.top+a.height/2-b.top-b.height/2)<4}),'star and ··· share one line at '+width);}
  assert(await p.evaluate(()=>{const row=document.querySelector('#cxHeader .cx-actions'),[a,b]=row.querySelectorAll('button');a.style.letterSpacing=b.style.letterSpacing='2px';const t=[...row.children].map(x=>{const r=x.getBoundingClientRect();return r.top+r.height/2}),ok=Math.max(...t)-Math.min(...t)<4;a.style.letterSpacing=b.style.letterSpacing='';return ok}),'one line also with a wider font');
  if(process.env.SHOTS){await sleep(500);await p.screenshot({path:process.env.SHOTS+'/stars-list.png'})}
  await p.click('#cxHeader [data-cx=star]');assert.deepEqual(await menu(),['Late <b>drive</b>']);
  await p.reload();await p.waitForFunction(()=>document.querySelectorAll('#playlistNav [data-view]').length===1,null,{timeout:30000});assert.deepEqual(await menu(),['Late <b>drive</b>']);
  await p.setViewportSize({width:390,height:780});await p.evaluate(()=>{view='playlists';render()});const small=await p.evaluate(()=>[...document.querySelectorAll('#cxHeader .cx-star')].filter(b=>{const r=b.getBoundingClientRect();return r.width<44||r.height<44}).length);assert.equal(small,0,'stars are at least 44 px');
  if(process.env.SHOTS){await sleep(500);await p.screenshot({path:process.env.SHOTS+'/stars-phone.png'})}
  await p.evaluate(()=>{view='pl:st1';render()});await p.setViewportSize({width:320,height:700});assert(await p.evaluate(()=>document.documentElement.scrollWidth<=321),'no sideways scroll at 320 px');if(process.env.SHOTS){await sleep(500);await p.screenshot({path:process.env.SHOTS+'/stars-320.png'})}},
 async 'rest: a resting song is never picked for you, still plays by hand, and wakes'(p){
  await p.setViewportSize({width:390,height:780});await p.evaluate(()=>{view='all';render();settings.shuffle=true;settings.autoNext=true});
  await p.evaluate(()=>{chosen=T.byTitle('Long 02');trackDialog.showModal()});await p.click('#trackDialog .qt-rest');await p.waitForSelector('#trackDialog [data-rest]');if(process.env.SHOTS){await sleep(300);await p.screenshot({path:process.env.SHOTS+'/rest-menu.png'})}
  await p.click('#trackDialog [data-rest]');assert.equal(await p.evaluate(()=>AfterhoursRest.resting(T.byTitle('Long 02').id)),true);
  const picked=await p.evaluate(async()=>{const ids=['Long 01','Long 02','Long 03'].map(n=>T.byTitle(n).id);playlists.push({id:'rs1',name:'Three',ids});view='pl:rs1';render();AfterhoursConnect.setContext('pl:rs1',ids);await playTrack(T.byTitle('Long 01'));await T.until(()=>current?.title==='Long 01');const seen=new Set();for(let i=0;i<25;i++){recent.length=0;queue.length&&AfterhoursQueue.set([]);for(const t of upcoming(3))seen.add(t.title);next();seen.add(trackBy(anchorId()).title);await new Promise(r=>setTimeout(r,30))}return [...seen]});
  assert(!picked.includes('Long 02'),'shuffle picked '+picked);
  await p.evaluate(()=>{settings.shuffle=false;AfterhoursQueue.set([])});await play(p,'Long 01');await p.evaluate(()=>next());await p.waitForFunction(()=>current?.title==='Long 02',null,{timeout:9000}); // a playlist played in order
  await play(p,'Long 02');await p.evaluate(()=>{view='home';render();scrollTo(0,0)});assert.match(await p.textContent('.rest-link'),/Resting · 1 song/);await p.click('.rest-link');assert.match(await p.textContent('#restDialog'),/Long 02.*back/s);
  if(process.env.SHOTS){await sleep(300);await p.screenshot({path:process.env.SHOTS+'/resting.png'})}
  await p.click('#restDialog [data-rest]');assert.match(await p.textContent('#restDialog'),/Nothing is resting/);assert.equal(await p.evaluate(()=>AfterhoursRest.resting(T.byTitle('Long 02').id)),false);
  // rest all but three: the DJ, Flow and a vibe plan can only offer those
  const r=await p.evaluate(async()=>{restDialog.close();const open=['Long 00','Long 04','Long 05','Long 06'];settings.shuffle=false;AfterhoursQueue.set([]);for(const t of AfterhoursTasteAdapter.library())if(!open.includes(t.title)){const b=document.createElement('button');b.dataset.rest=t.id;document.body.append(b);b.click();b.remove()}
   view='all';render();const x=T.byTitle('Long 00');AfterhoursConnect.setContext('all',tracks.map(t=>t.id));await playTrack(x);await T.until(()=>current?.id===x.id);AfterhoursFlow.refresh();await new Promise(r=>setTimeout(r,500));await T.until(()=>AfterhoursFlow.doors().length,9000);const flow=AfterhoursFlow.doors().map(d=>d.x.t.title),vibe=AfterhoursOracle.preview('chill',8).map(t=>t.title);AfterhoursQueue.set([]);AfterhoursDJ.start('anything');await new Promise(r=>setTimeout(r,500));const dj=AfterhoursDJ.state().plan.map(x=>x.title);AfterhoursDJ.stop();return {flow,vibe,dj}});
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
 async 'passages: the shape of a song appears only once its bytes are held, quiet where it is quiet'(p,rig){
  await p.evaluate(()=>{window.__vault=AfterhoursVault;window.AfterhoursVault={...__vault,heldNow:()=>null}}); // as if the song were only streamed
  await nowPlaying(p);await sleep(2500);
  assert.deepEqual(await p.evaluate(()=>[AfterhoursPassages.state().wave,!!document.querySelector('.ps-has'),getComputedStyle(document.querySelector('.ps-wave')).display]),[false,false,'none'],'the plain line until the bytes are here');
  await p.evaluate(()=>{window.AfterhoursVault=__vault});await held(p);await p.waitForSelector('.ps-has');
  const h=await p.evaluate(async()=>{const s=getComputedStyle(document.querySelector('.ps-wave')),svg=decodeURIComponent((s.maskImage||s.webkitMaskImage).split('svg+xml,')[1]),h=[...svg.matchAll(/height="([\d.]+)"/g)].map(m=>+m[1]),mean=a=>a.reduce((x,y)=>x+y)/a.length;return {n:h.length,quiet:mean(h.slice(4,h.length/2-4)),loud:mean(h.slice(h.length/2+4,-4))}});
  assert(h.n>50&&h.quiet<4&&h.loud>20,JSON.stringify(h));if(process.env.SHOTS)await p.screenshot({path:process.env.SHOTS+'/wave-390.png'})},
 async 'passages: a moment is kept over a reload, and a tap on its tick or its time goes there'(p,rig,b){
  await nowPlaying(p);await held(p);await p.evaluate(()=>AfterhoursPlayer.seek(12));await sleep(300);
  await p.click('#lkMore');await p.click('[data-passages]');await p.click('.ps-mark');await p.fill('.ps-dialog li input','drop');await p.press('.ps-dialog li input','Enter');
  if(process.env.SHOTS){await p.screenshot({path:process.env.SHOTS+'/panel-390.png'});await p.setViewportSize({width:320,height:568});await sleep(400);await p.screenshot({path:process.env.SHOTS+'/panel-320.png'})}
  await p.click('.ps-dialog .close');if(process.env.SHOTS){await p.screenshot({path:process.env.SHOTS+'/tools-320.png'});await p.evaluate(()=>document.getElementById('right').scrollTo(0,0));await sleep(200);await p.screenshot({path:process.env.SHOTS+'/wave-320.png'})}
  await p.close();p=await open(b.ctx,rig,{unlock:false});await nowPlaying(p); // the app opened anew
  {const m=await p.evaluate(()=>AfterhoursPassages.state().marks);assert(m.length===1&&m[0].n==='drop'&&m[0].t>=12&&m[0].t<16,JSON.stringify(m))}
  await p.waitForSelector('.ps-lay b');const box=await p.locator('#expandedSeek').boundingBox(),t=await p.evaluate(()=>AfterhoursPassages.state().marks[0].t);
  await p.mouse.click(box.x+22+(box.width-44)*t/30+7,box.y+box.height/2);await p.waitForFunction(t=>audio.currentTime>=t-.05&&audio.currentTime<t+1,t,{timeout:4000});
  await p.evaluate(()=>AfterhoursPlayer.seek(2));await p.click('#lkMore');await p.click('[data-passages]');await p.click('.ps-go');await p.waitForFunction(t=>audio.currentTime>=t-.05&&audio.currentTime<t+1.5,t,{timeout:4000});
  await p.click('#right [data-passages]');await p.click('.ps-x');assert.equal(await p.evaluate(()=>AfterhoursPassages.state().marks.length),0);assert.equal(await p.locator('.ps-lay b').count(),0)},
 async 'passages: an A to B loop goes round with no false alarm, and a seek outside or another song ends it'(p){
  await nowPlaying(p);await held(p);await p.evaluate(()=>{window.__seeks=[];audio.addEventListener('seeking',()=>__seeks.push(audio.currentTime))});
  await p.click('#lkMore');await p.click('[data-passages]');
  const set=async t=>{await p.evaluate(t=>AfterhoursPlayer.seek(t),t);await sleep(200);await p.click('.ps-ab')};
  await set(5);await set(7);await p.click('.ps-dialog .close');await sleep(300);if(process.env.SHOTS)await p.screenshot({path:process.env.SHOTS+'/loop-390.png'});
  await p.evaluate(()=>{__seeks.length=0});await sleep(5500);
  const r=await p.evaluate(()=>({seeks:__seeks.slice(),at:audio.currentTime,loop:AfterhoursPassages.state().loop,alarms:AfterhoursPlaylog.count()}));
  assert(r.seeks.length>=2&&r.seeks.length<=3&&r.seeks.every(t=>t===r.loop.a),'one seek a lap, each to A '+JSON.stringify(r));assert(r.at>=r.loop.a-.1&&r.at<r.loop.b+.2&&r.loop.a<5.8,JSON.stringify(r));assert.equal(r.alarms,0,'a lap is not a fault');
  await p.evaluate(()=>AfterhoursPlayer.seek(20));await p.waitForFunction(()=>!AfterhoursPassages.state().loop,null,{timeout:3000});await sleep(500);assert(await p.evaluate(()=>audio.currentTime>=20));
  await p.click('#right [data-passages]');await set(5);await set(7);await p.click('.ps-dialog .close');await play(p,'Shaped 1');assert.equal(await p.evaluate(()=>AfterhoursPassages.state().loop),null)},
};
const [part,of]=(process.env.PART||'1/1').split('/').map(Number); // PART=1/3: every third check, starting with the first
const todo=Object.entries(tests).filter(([n])=>!process.argv[2]||n.includes(process.argv[2])).filter((_,i)=>i%of===part-1);let bad=0;const total=todo.length;
const lane=async(jobs)=>{while(jobs.length){const [name,fn]=jobs.shift(),rig=await startRig({root:process.env.APP||undefined,vault:name.startsWith('passages')?shaped:name.startsWith('large')?big:name.startsWith('synced')?linked:vault,net:{ttfb:250,mbps:80}}),b=await launch(rig);
 try{const p=await open(b.ctx,rig);await Promise.race([fn(p,rig,b),sleep(60000).then(()=>{throw Error('test took over 60 s')})]);assert.deepEqual(p.errors,[],'page errors');console.log('ok   '+name);}catch(e){bad++;console.log('FAIL '+name+'\n     '+String(e.message).slice(0,2500));}finally{await b.close().catch(()=>{});rig.stop();}}};
// Shared GitHub runners are CPU-limited; fewer concurrent audio browsers prevents scheduler stalls from masquerading as playback gaps. All checks still run.
const timed=todo.filter(([name])=>name.startsWith('gapless:')||name.startsWith('the browser restarting the service worker'));
const rest=todo.filter(test=>!timed.includes(test));
// Measure sub-second audio transitions in isolation, rather than against the CPU load of another browser.
await lane(timed);
const lanes=+process.env.LANES||(process.env.CI?2:4); // LANES=1: one browser at a time, for a small computer
await Promise.all(Array.from({length:lanes},()=>lane(rest)));console.log(bad?bad+' failed':total+' end-to-end checks passed');process.exit(bad?1:0);
