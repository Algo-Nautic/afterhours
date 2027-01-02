// Podcasts, previews and whole-album import in real Chromium, against stand-ins for Apple, Audius and a podcast host.
// Usage: [SHOTS=folder] node tests/e2e/outside.e2e.mjs
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import {execFileSync} from 'node:child_process';
import {buildVault,startRig,launch,open,sleep} from './rig.mjs';
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'ah-out-')),mp3=(n,s)=>{const f=path.join(tmp,n+'.mp3');execFileSync('ffmpeg',['-v','error','-f','lavfi','-i',`sine=f=300:d=${s}`,'-b:a','64k',f]);return fs.readFileSync(f)};
const long=mp3('ep',120),clip=mp3('clip',3),EVIL='"><i data-pwn=1></i><img src=x onerror="window.pwned=1">';
const song=(id,t,by)=>({id:{attributes:{'im:id':id}},'im:name':{label:t},'im:artist':{label:by},'im:price':{label:'₹ 15'},category:{attributes:{label:'Pop'}},'im:image':[],link:[{attributes:{rel:'alternate',href:'https://music.apple.com/in/album/x/1?i='+id}},{attributes:{rel:'enclosure',href:'https://clips.test/'+id}}]});
const chart={feed:{entry:[song('11','Chart one','A'),song('12','Chart two','B'),song('13',EVIL,EVIL),song('14','Long 01','Artist 1')]}};
const show={kind:'podcast',collectionId:7,collectionName:'Test Show',artistName:'Host'},ep=(id,n,x)=>({kind:'podcast-episode',trackId:id,collectionId:7,trackName:n,episodeUrl:'https://pod.test/'+id,releaseDate:new Date(Date.now()-id*36e5).toISOString(),trackTimeMillis:120000,episodeContentType:'audio',description:'About '+n,...x});
const vault=buildVault({long:4,short:0,longSeconds:40}),rig=await startRig({root:process.env.APP||undefined,vault,net:{ttfb:50,mbps:200}}),b=await launch(rig),fails=[];let n=0;
const ok=(v,m)=>{n++;if(!v){fails.push(m);console.log('FAIL '+m)}};
try{
 const sound=async(r,d)=>{const m=/bytes=(\d+)-(\d*)/.exec(r.request().headers().range||''),a=m?+m[1]:0,z=m&&m[2]?+m[2]:d.length-1;await r.fulfill({status:m?206:200,headers:{'Access-Control-Allow-Origin':'*','Content-Type':'audio/mpeg','Accept-Ranges':'bytes',...(m?{'Content-Range':`bytes ${a}-${z}/${d.length}`}:{})},body:d.subarray(a,z+1)})},json=(r,d)=>r.fulfill({headers:{'Access-Control-Allow-Origin':'*'},json:d});
 await b.ctx.route('https://itunes.apple.com/**',r=>{const u=r.request().url();return json(r,u.includes('topsongs')?chart:u.includes('toppodcasts')?{feed:{entry:[{id:{attributes:{'im:id':'7'}},'im:name':{label:'Test Show'},'im:artist':{label:'Host'}}]}}:u.includes('/search')?{results:[show,{...show,collectionId:8,collectionName:EVIL}]}:{results:[show,ep(1,'Episode one'),ep(2,'Episode two'),ep(3,EVIL,{description:EVIL})]})});
 await b.ctx.route('https://api.audius.co/**',r=>json(r,{data:[]}));await b.ctx.route('https://clips.test/**',r=>sound(r,clip));await b.ctx.route('https://pod.test/**',r=>sound(r,long));
 const p=await open(b.ctx,rig);p.setDefaultTimeout(6000);const st=()=>p.evaluate(()=>AfterhoursOutside.state()),until=(f,a,t=9000)=>p.waitForFunction(f,a,{timeout:t}).then(()=>true,()=>false);
 // your song first, then a preview over it
 await p.evaluate(()=>{const t=T.byTitle('Long 00');return T.start(t.id,()=>playTrack(t))});
 await p.evaluate(()=>{window.lock={};AfterhoursConnect.go('trending')});
 ok(await until(()=>document.querySelectorAll('#outPage .o-row').length===4),'the chart is shown');
 ok(await p.evaluate(()=>getComputedStyle(document.getElementById('libraryListing')).display==='none'),'the song list makes room');
 ok(await p.evaluate(()=>!!document.querySelector('#outPage .o-own')),'a chart song you own says so');
 const journal=await p.evaluate(()=>JSON.stringify(Object.keys(AfterhoursTasteAdapter.journal().tracks)));
 await p.click('.o-row [data-try="ap:11"]');ok(await until(()=>AfterhoursOutside.state().playing&&AfterhoursOutside.state().at>.2),'a preview plays');ok(await p.evaluate(()=>audio.paused),'your song waits');
 ok(await p.evaluate(()=>navigator.mediaSession.metadata.title==='Chart one'),'the lock screen names the preview');
 ok(await p.evaluate(()=>{const a=document.querySelector('.out-bar').getBoundingClientRect(),z=document.querySelector('.player').getBoundingClientRect();return Math.abs(a.top-z.top)<2&&Math.abs(a.width-z.width)<2}),'the bar stands where the player stands');
 ok(await until(()=>AfterhoursOutside.state().id==='ap:12'),'the next preview follows');
 await p.click('.out-bar [data-out=close]');ok(await until(()=>!audio.paused&&current.title==='Long 00'),'closing it lets your song go on');ok(await p.evaluate(()=>navigator.mediaSession.metadata.title==='Long 00'),'and the lock screen shows your song again');
 ok(await p.evaluate(()=>JSON.stringify(Object.keys(AfterhoursTasteAdapter.journal().tracks)))===journal,'previews are not in your history');
 await p.click('[data-want="ap:12"]');await p.click('[data-tab=want]');ok(await p.evaluate(()=>document.querySelectorAll('#outPage .o-row').length===1),'a wanted song is on your list');
 // download: from the list, the exact length found, then progress in the button
 await p.evaluate(()=>{window.asked=[];AfterhoursStats.metadata=async(k,q)=>{asked.push(q);return {recordings:[]}};localStorage['afterhours:onetap-consent-v1']='1';AfterhoursConnect.go('trending')});await p.click('[data-tab=chart]');
 ok(await p.evaluate(()=>document.querySelectorAll('#outPage [data-get]').length===3),'every chart song you do not own can be downloaded');if(process.env.SHOTS)await p.screenshot({path:process.env.SHOTS+'/download.png'});
 await p.click('#outPage [data-get="ap:11"]');ok(await until(()=>document.querySelector('[data-get="ap:11"]').textContent==='Connect'),'without an exact recording the importer is asked to look for it');
 await p.route(u=>u.hostname==='afterhours-https-import.onrender.com',r=>r.fulfill({status:r.request().method()==='OPTIONS'?204:404,headers:{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*'},body:'{}'}));await p.evaluate(()=>{localStorage['afterhours:importer-key-v1']='"synthetic"'});
 ok(await until(()=>document.querySelector('[data-get="ap:11"]').textContent==='Not found'),'a song that cannot be found says so');ok(await p.evaluate(()=>asked[0]?.title==='Chart one'&&AfterhoursFind.status('ap:11').song.artist==='A'),'the right song is looked for');
 // the most played, from the importer: it takes the place of the most bought, and Home shows what you do not have
 await p.unroute(()=>true).catch(()=>{});let asks=[],more=[];await p.route(u=>u.hostname==='afterhours-https-import.onrender.com',r=>{const q=r.request();if(q.method()==='OPTIONS')return r.fulfill({status:204,headers:{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*'}});if(!q.url().endsWith('/v1/chart'))return r.fulfill({status:404,headers:{'Access-Control-Allow-Origin':'*'},body:'{}'});const c=q.postDataJSON().country;asks.push(c);return json(r,{items:[{id:'21',rank:1,title:'Hit '+c,artist:'Star',genre:'Pop'},{id:'22',rank:2,title:'Long 01',artist:'Artist 1',genre:'Pop'},{id:'23',rank:3,title:EVIL,artist:EVIL},...more]})});
 await p.evaluate(()=>{localStorage['afterhours:importer-key-v1']='"synthetic"';return AfterhoursTrending.refresh(true)});await p.evaluate(()=>AfterhoursConnect.go('home'));
 ok(asks.length>=1,'the importer is asked for the chart');ok(await until(()=>/^Hit /.test(document.querySelector('.o-shelf[aria-label="Famous now"] .o-card b')?.textContent||'')),'Home shows famous songs');
 ok(await p.evaluate(()=>{const b=document.querySelector('.o-shelf[aria-label="Famous now"]');return !b.hidden&&!/Long 01/.test(b.textContent)&&/#1 in /.test(b.textContent)}),'not the ones you have, and each says its place');if(process.env.SHOTS){await p.locator('.o-shelf[aria-label="Famous now"]').scrollIntoViewIfNeeded();await p.screenshot({path:process.env.SHOTS+'/famous.png'});}
 await p.evaluate(()=>AfterhoursConnect.go('trending'));ok(await until(()=>/^Most played/.test(document.querySelector('#outPage .o-sub').textContent)),'Trending says what it counts');
 // podcasts
 await p.evaluate(()=>AfterhoursConnect.go('podcasts'));ok(await until(()=>document.querySelector('#outPage [data-show="7"]')),'top shows');
 await p.fill('.po-find input','test');ok(await until(()=>document.querySelector('#outPage [data-show="8"]')),'search finds shows');ok(await p.evaluate(()=>document.querySelector('.po-find input').value==='test'&&document.activeElement.matches('.po-find input')),'typing is not interrupted');
 await p.click('#outPage [data-show="7"]');ok(await until(()=>document.querySelectorAll('#outPage .po-row').length===3),'episodes');
 await p.click('[data-follow]');ok(await until(()=>document.querySelector('[data-follow][aria-pressed=true]')),'follow');
 await p.click('#outPage [data-ep="1"]');ok(await until(()=>AfterhoursOutside.state().playing&&AfterhoursOutside.state().at>.2),'an episode streams');ok(await p.evaluate(()=>audio.paused),'your song stops for it');
 await p.evaluate(()=>AfterhoursOutside.seek(60));await until(()=>AfterhoursOutside.state().at>60.2);
 await p.click('.out-info');await p.click('[data-out=rate]');ok((await st()).rate===1.25,'speed');if(process.env.SHOTS)await p.screenshot({path:process.env.SHOTS+'/sheet.png'});await p.keyboard.press('Escape');
 // a song takes over; the episode keeps its place
 await p.evaluate(()=>{const t=T.byTitle('Long 02');return T.start(t.id,()=>playTrack(t))});ok((await st()).id===null&&await p.evaluate(()=>document.querySelector('.out-bar').hidden&&getComputedStyle(document.querySelector('.player')).visibility==='visible'),'a song takes the player back');
 ok(await p.evaluate(()=>{const e=JSON.parse(localStorage['afterhours:podcasts-v1'])['e:1'];return e.pos>=60&&e.pos<75}),'the place is kept');
 await p.evaluate(()=>AfterhoursConnect.go('home'));ok(await until(()=>document.querySelector('.o-shelf [data-ep="1"]')),'Home offers to continue');
 await p.click('.o-shelf [data-ep="1"]');ok(await until(()=>AfterhoursOutside.state().playing&&AfterhoursOutside.state().at>=60),'it goes on where you stopped');
 await p.evaluate(()=>AfterhoursOutside.close());ok(await p.evaluate(()=>audio.paused),'closing a podcast does not start music');
 // offline
 await p.evaluate(()=>AfterhoursConnect.go('show:7'));await p.click('#outPage [data-keep="2"]');ok(await until(()=>document.querySelector('[data-keep="2"][aria-pressed=true]')),'an episode is saved');
 await b.ctx.unroute('https://pod.test/**');await b.ctx.route('https://pod.test/**',r=>r.abort());await p.click('#outPage [data-ep="2"]');ok(await until(()=>AfterhoursOutside.state().playing&&AfterhoursOutside.state().at>.2),'the saved episode plays without its host');
 await p.evaluate(()=>AfterhoursOutside.close());await p.click('#outPage [data-ep="3"]');ok(await until(()=>/isn’t available/.test(document.getElementById('toast').textContent)),'an episode that cannot load says so');await p.evaluate(()=>AfterhoursOutside.close());
 // back, and hostile names
 await p.evaluate(()=>AfterhoursConnect.go('home'));ok(await p.evaluate(()=>document.getElementById('outPage').hidden&&getComputedStyle(document.getElementById('home')).display!=='none'),'Home comes back');
 ok(await p.evaluate(()=>!window.pwned&&!document.querySelector('[data-pwn]')),'names cannot become markup');
 // a bought album: a real zip made by zip(1), and a damaged one
 const d=path.join(tmp,'Album');fs.mkdirSync(d);fs.copyFileSync(path.join(tmp,'clip.mp3'),path.join(d,'Band - 02 Two.mp3'));fs.writeFileSync(path.join(d,'01 One.wav'),Buffer.alloc(50000,1));fs.writeFileSync(path.join(d,'cover.jpg'),'x');execFileSync('zip',['-qr','../album.zip','.'],{cwd:d});
 const z=fs.readFileSync(path.join(tmp,'album.zip'));fs.writeFileSync(path.join(tmp,'bad.zip'),z.subarray(0,z.length>>1));
 await p.evaluate(()=>document.getElementById('importDialog').showModal());await p.setInputFiles('#ivFiles',[path.join(tmp,'album.zip'),path.join(tmp,'bad.zip')]);ok(await until(()=>AfterhoursImport.items().length===2&&/bad\.zip: not a complete zip/.test(document.getElementById('ivStatus').textContent)),'songs come out of the zip, a damaged zip is named');
 ok(await p.evaluate(async want=>{const x=AfterhoursImport.items();return x.map(i=>i.file.size).join()===want},[50000,clip.length].join()),'whole and in order');await p.evaluate(()=>document.getElementById('importDialog').close());
 // Picked for you: similar artists, recent hits and your own artists; a preview, never a download by itself
 const asked=[],hit=(id,t,by,d)=>({...song(id,t,by),'im:releaseDate':{label:new Date(Date.now()-d*864e5).toISOString()}}),trk=(id,t,by)=>({kind:'song',trackId:id,trackName:t,artistName:by,collectionName:'Al',primaryGenreName:'Pop',artworkUrl100:'',previewUrl:'https://clips.test/'+id,trackViewUrl:'https://music.apple.com/x'});
 await b.ctx.route('https://labs.api.listenbrainz.org/**',r=>json(r,[{name:'Near One',score:90},{name:EVIL,score:80}]));
 await b.ctx.route(/itunes\.apple\.com\/(search\?.*artistTerm|\w\w\/rss\/topsongs)/,r=>{const u=new URL(r.request().url()),q=u.searchParams.get('term');asked.push(q||'chart');return json(r,q?{results:[trk(q.length*100+1,'Best of '+q,q),trk(q.length*100+2,'Second '+q,q),trk(q.length*100+3,'Long 01',q)]}:{feed:{entry:[hit('91','Fresh hit','Artist 1',20),hit('92','Old hit','Artist 1',4000)]}})});
 const day=d=>new Date(Date.now()-d*864e5).toISOString().slice(0,10);more=[{id:'91',rank:4,title:'Fresh hit',artist:'Artist 1',date:day(20)},{id:'92',rank:5,title:'Old hit',artist:'Artist 1',date:day(4000)}];await p.evaluate(()=>AfterhoursTrending.refresh(true));
 await p.setViewportSize({width:390,height:844});await p.evaluate(()=>{window.AfterhoursStats={...window.AfterhoursStats,metadata:async()=>({artist:{id:'b95ce3ff-3d05-4e87-9e01-c97b66af13d4'}})};window.__got=[];for(const t of tracks.filter(t=>t.vault).slice(0,3))favorites.add(t.id);window.AfterhoursFind={...AfterhoursFind,download:s=>{__got.push(s.title)}};AfterhoursConnect.go('new')});
 ok(await until(()=>document.querySelectorAll('.nw-picked .o-card').length>2,null,30000),'picked songs show');const cards=await p.evaluate(()=>[...document.querySelectorAll('.nw-picked .o-card')].map(c=>c.innerText.replace(/\s+/g,' ')));
 ok(cards.some(c=>/Best of Near One.*Like Artist/.test(c)),'similar artist, and why: '+cards);ok(cards.some(c=>/Fresh hit.*Recent hit/.test(c))&&!cards.some(c=>/Old hit/.test(c)),'recent hits only: '+cards);ok(cards.some(c=>/You play them/.test(c)),'more by your own artists: '+cards);
 ok(!await p.evaluate(()=>window.pwned||document.querySelector('[data-pwn]')||__got.length),'names stay text, nothing downloads by itself');
 await p.click('.nw-picked .o-card:has-text("Best of Near One") .o-tap');ok(await until(()=>AfterhoursOutside.state().playing),'a tap plays the preview');await p.click('.nw-picked .o-card:has-text("Best of Near One") [data-get]');ok(await until(()=>__got.join()==='Best of Near One'),'the button downloads that one');
 await p.click('.out-info');await p.click('#outNow button:text-is("Not for me")');ok(await until(()=>!/Best of Near One/.test(document.querySelector('.nw-picked').innerText)),'Not for me takes it away');const before=asked.length;await p.evaluate(()=>{AfterhoursConnect.go('home');AfterhoursConnect.go('new')});await sleep(700);ok(asked.length===before,'looked for once a day');
 // phone and desktop layout
 for(const [s,w,h] of [['phone',390,844],['small',320,568],['desktop',1280,860]]){await p.setViewportSize({width:w,height:h});await p.evaluate(()=>document.querySelector('[data-try]')?.click());for(const v of ['home','new','trending','podcasts','show:7']){await p.evaluate(v=>AfterhoursConnect.go(v),v);await sleep(500);
  const bad=await p.evaluate(()=>{const o=[],vw=document.documentElement.clientWidth;if(document.documentElement.scrollWidth>vw+1)o.push('page too wide');for(const e of document.querySelectorAll('#outPage button,#outPage a,.o-shelf button,.out-bar button')){const r=e.getBoundingClientRect();if(!r.width||!r.height)continue;if(r.height<40||r.width<40)o.push('small '+(e.getAttribute('aria-label')||e.textContent));if(!e.closest('.o-chips,.o-cards')&&(r.right>vw+1||r.left<-1))o.push('cut off '+(e.getAttribute('aria-label')||e.textContent))}return o});ok(!bad.length,s+' '+v+': '+bad.slice(0,4).join('; '));
  if(process.env.SHOTS)await p.screenshot({path:`${process.env.SHOTS}/${s}-${v.replace(':','')}.png`})}}
 ok(!p.errors.length,'page errors: '+p.errors.join(' | '));
}catch(e){fails.push(String(e));console.log('FAIL '+String(e.stack||e).slice(0,600))}finally{await b.close();rig.stop();fs.rmSync(tmp,{recursive:true,force:true})}
console.log(fails.length?fails.length+' failed':n+' checks passed');process.exit(fails.length?1:0);
