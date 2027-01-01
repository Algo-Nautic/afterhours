// Songs fetched as they were listed: any format, no MusicBrainz recording, and the Internet Archive as the second source.
// Real audio files and a mocked network. Nothing leaves this computer.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';import os from 'node:os';import path from 'node:path';
import {execFileSync} from 'node:child_process';import {createHash} from 'node:crypto';
import {createServer,parseGrab} from '../ops-render/server.mjs';
import {prepareOwned} from '../ops-render/owned.mjs';import {validateAudio} from '../ops-render/core.mjs';import {hashFile} from '../ops-lite/publisher.mjs';
import {grabCandidates,groupSources,findGroup,nameSong,acceptAny,formatOf} from '../ops-render/pilot.mjs';
import {itemFiles,openItem,archive,archiveHost} from '../ops-render/archive.mjs';
import {jamendo,jamendoSong,jamendoStyles,jamendoPick} from '../ops-render/jamendo.mjs';import {audius,audiusSong} from '../ops-render/audius.mjs';
import {searchOpen,openRequest,openGrab,ORIGINS} from '../ops-render/sources.mjs';import {httpsHost,publicFetch} from '../ops-render/open.mjs';
const {search:searchArchive,grab:archiveGrab,song:archiveRequest,download:downloadArchive}=archive;
const tmp=await fs.mkdtemp(path.join(os.tmpdir(),'grab-test-')),stage=()=>{};
const make=(name,args,tags={})=>{const f=path.join(tmp,name);execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','sine=frequency=330:duration=4','-ac','2',...Object.entries(tags).flatMap(([k,v])=>['-metadata',k+'='+v]),...args,f]);return f;};
const T={title:'Night Song',artist:'Real Artist',album:'Real Album'};
const server=[];
try{
 // Every common format becomes something a phone can play.
 const files={'a.ogg':[['-c:a','libopus'],/^AAC/],'b.wma':[['-c:a','wmav2'],/^AAC/],'c.wv':[['-c:a','wavpack'],/^FLAC$/],'d.wav':[['-c:a','pcm_f32le'],/^FLAC$/],'e.mp3':[['-c:a','libmp3lame','-b:a','128k'],/^MP3 128$/],'f.m4a':[['-c:a','aac','-b:a','128k'],/^AAC/]};
 for(const [name,[args,want]] of Object.entries(files)){
  const f=make(name,args,T),h=await hashFile(f),r=await acceptAny(f,h,{title:'Night Song',artist:'',album:'x',duration:4});
  assert.match(r.prepared.quality,want,name);assert(Math.abs(r.prepared.verification.duration-4)<.2,name);assert.equal(r.meta.artist,'Real Artist',name+' keeps its tags');
 }
 await assert.rejects(prepareOwned(path.join(tmp,'a.ogg'),'0'.repeat(64)),/format/,'files people hand in themselves keep the old rules');
 // An exact request takes them too, and still refuses another song.
 const ogg=path.join(tmp,'a.ogg'),oh=await hashFile(ogg),req={number:5,title:'Night Song',artist:'Real Artist',versions:[{title:'Night Song',artist:'Real Artist',album:'Other',duration:4}]};
 const v=await validateAudio(ogg,req,oh.sha256,{allowAlternateRelease:true,anyFormat:true});assert(v.owned&&/^AAC/.test(v.quality)&&v.row.catalogue_match.album==='Other');
 await assert.rejects(validateAudio(ogg,req,oh.sha256,{allowAlternateRelease:true}),/Only genuine/);
 await assert.rejects(validateAudio(ogg,{...req,versions:[{title:'Day Song',artist:'Real Artist',album:'x',duration:4}]},oh.sha256,{allowAlternateRelease:true,anyFormat:true}),/differs/);
 // A few bad bytes are fine, half a song is not.
 const mp3=await fs.readFile(path.join(tmp,'e.mp3'));const bad=Buffer.from(mp3);bad.fill(0x55,30000,30200);const bf=path.join(tmp,'bad.mp3');await fs.writeFile(bf,bad);
 assert.match((await prepareOwned(bf,'0'.repeat(64),{any:true})).quality,/^MP3/);
 await assert.rejects(acceptAny(path.join(tmp,'e.mp3'),oh,{title:'x',artist:'y',duration:200}),/another length/);

 assert.equal(formatOf({filename:'a.jpg'}),null);assert.deepEqual(formatOf({filename:'a.M4A',bitRate:900}),{label:'ALAC',quality:2});
 const it={title:'Song (Live)',artist:'A',album:'B'};
 assert.equal(nameSong(it,{title:'Song',artist:'Tag'}).title,'Song (Live)','a tag may not hide that it is live');assert.equal(nameSong(it,{title:'Song - Live',artist:'Tag'}).artist,'Tag');
 assert.deepEqual(nameSong({title:'S',artist:'A',album:'',catalogue:true},{title:'WRONG',artist:'W',album:'Alb'}),{title:'S',artist:'A',album:'Alb'});
 const g=groupSources([{username:'u',files:[{filename:'m\\A\\B\\Song.mp3',size:5,length:100,bitRate:192},{filename:'m\\A\\B\\Song.mp3',size:6,length:300}]}],new Set(['u']));
 assert.equal(findGroup(g,{title:'song',artist:'a',album:'B',duration:301}).duration,300);assert.equal(findGroup(g,{title:'song',artist:'a',album:'B',duration:200}),null);

 // The Internet Archive: only openly shared items, only its own servers, and the checksum has to be right.
 assert(openItem({collection:['netlabels']})&&openItem({licenseurl:'http://creativecommons.org/licenses/by/3.0/'}));
 for(const m of [{licenseurl:'https://creativecommons.org/publicdomain/mark/1.0/'},{collection:['etree','stream_only']},{collection:'opensource_audio'},{collection:['etree'],'access-restricted-item':'true'}])assert(!openItem(m));
 for(const [u,ok] of [['https://dn7.ca.archive.org/x',1],['http://archive.org/x',0],['https://archive.org.evil.com/x',0],['https://evilarchive.org/x',0],['https://archive.org:8443/x',0]])assert.equal(archiveHost(new URL(u)),!!ok,u);
 const audio=await fs.readFile(make('ia.flac',[],T)),sha1=createHash('sha1').update(audio).digest('hex');
 const item={metadata:{identifier:'open-item',title:'Real Album',creator:'Real Artist',collection:['netlabels']},files:[{name:'01.flac',title:'Night Song',length:'4.0',size:String(audio.length),sha1,source:'original'},{name:'01.mp3',original:'01.flac',length:'00:04',size:'900',bitrate:'192',source:'derivative'},{name:'secret.flac',title:'Night Song',private:'true',size:'5'},{name:'cover.jpg',size:'9'}]};
 assert.deepEqual(itemFiles(item).files.map(f=>[f.title,f.length]),[['Night Song',4],['Night Song',4]]);assert.equal(itemFiles({...item,metadata:{...item.metadata,collection:[]}}),null);
 const getter=async u=>u.includes('/metadata/')?item:{response:{docs:[{identifier:'open-item'},{identifier:'../x'}]}};
 const hits=await searchArchive({text:'real night',getter});assert.deepEqual(hits.map(x=>[x.title,x.artist,x.format,x.origin,x.sources.length]),[['Night Song','Real Artist','FLAC','Internet Archive',2]]);
 assert.deepEqual(await searchArchive({text:'other words',getter}),[]);
 let body=audio,to='https://dn1.ca.archive.org/f';const request=async u=>String(u).startsWith('https://archive.org')?new Response(null,{status:302,headers:{location:to}}):new Response(body);
 const want={title:'Night Song',artist:'Real Artist',album:'',duration:4,text:'real night'};
 let r=await archiveGrab({item:want,tmp,stage,getter,request});assert.equal(r.prepared.quality,'FLAC');assert.equal(r.meta.album,'Real Album');
 r=await archiveRequest({request:req,tmp,stage,getter,request_:request});assert.equal(r.candidate.quality,'FLAC');assert.equal(r.candidate.number,5);
 await assert.rejects(archiveRequest({request:{...req,title:'Day Song',versions:[{title:'Day Song',artist:'Real Artist',album:'x',duration:4}]},tmp,stage,getter,request_:request}),/does not have/);
 body=Buffer.from(audio);body[500]^=1;await assert.rejects(downloadArchive(hits[0].sources[0],path.join(tmp,'x1'),{request}),/damaged/);
 to='https://evil.example/f';await assert.rejects(downloadArchive(hits[0].sources[0],path.join(tmp,'x2'),{request}),/elsewhere/);

 // Jamendo: off without a client ID; Creative Commons and allowed downloads only, FLAC before MP3, and only its own servers.
 delete process.env.JAMENDO_CLIENT_ID;assert.equal(jamendo.enabled(),false);process.env.JAMENDO_CLIENT_ID='test-id';assert.equal(jamendo.enabled(),true);
 const cc='http://creativecommons.org/licenses/by-sa/3.0/',jam=(id,name,artist_name,o={})=>({name,artist_name,album_name:'Real Album',duration:4,license_ccurl:cc,audiodownload_allowed:true,audiodownload:'https://prod-1.storage.jamendo.com/download/track/'+id+'/flac/',...o});
 for(const o of [{license_ccurl:''},{audiodownload_allowed:false},{audiodownload:''},{audiodownload:'https://jamendo.com.evil.example/download/track/1/flac/'},{duration:0}])assert.equal(jamendoSong(jam(1,'x','y',o)),null,JSON.stringify(o));
 let jq=[];const jget=async u=>{const q=new URL(u).searchParams;jq.push([q.get('search'),q.get('client_id'),q.get('audiodlformat')]);return {headers:{status:'success'},results:[jam(7,'Night Song','Real Artist'),jam(8,'Else','Other')]};};
 let jh=await jamendo.search({text:'real night',getter:jget});assert.deepEqual(jh.map(x=>[x.title,x.artist,x.album,x.format,x.origin,x.users.size]),[['Night Song','Real Artist','Real Album','FLAC','Jamendo',1]]);
 assert.deepEqual(jq,[['real night','test-id','flac']]);assert.deepEqual(jh[0].sources.map(x=>x.ref.format),['flac','mp32']);
 await assert.rejects(jamendo.search({text:'real night',getter:async()=>({headers:{status:'failed',code:5},results:[]})}),/did not accept/);
 // No FLAC there: the MP3 is taken. 
 const mp3ok=await fs.readFile(path.join(tmp,'e.mp3'));let went=[];const jreq=async u=>{went.push(new URL(u).pathname.split('/')[4]);return went.at(-1)==='flac'?new Response('no',{status:404}):new Response(mp3ok,{headers:{'content-length':String(mp3ok.length)}});};
 let jr=await jamendo.grab({item:{...want,origin:'Jamendo'},sources:jh[0].sources,tmp,stage,request:jreq});assert.match(jr.prepared.quality,/^MP3/);assert.deepEqual(went,['flac','mp32']);
 jq=[];jr=await jamendo.song({request:req,tmp,stage,getter:jget,request_:async()=>new Response(audio)});assert.equal(jr.candidate.quality,'FLAC');assert.deepEqual(jq,[['Real Artist Night Song','test-id','flac']]);
 await assert.rejects(jamendo.download(jh[0].sources[0],path.join(tmp,'x3'),{request:async()=>new Response(audio.subarray(0,900),{headers:{'content-length':String(audio.length)}})}),/damaged/);
 await assert.rejects(jamendo.download(jh[0].sources[0],path.join(tmp,'x4'),{request:async()=>new Response(null,{status:302,headers:{location:'https://evil.example/f'}})}),/elsewhere/);

 // Audius: only what the artist gives away.
 const au=o=>({id:'aB1',title:'Real Artist - Night Song',duration:4,user:{name:'Real Artist'},is_downloadable:true,access:{stream:true,download:true},is_original_available:true,orig_filename:'n.wav',...o});
 for(const o of [{is_downloadable:false},{access:{stream:true,download:false}},{is_download_gated:true},{is_stream_gated:true},{download_conditions:{usdc_purchase:{}}},{is_delete:true},{is_available:false},{is_unlisted:true},{id:'../x'}])assert.equal(audiusSong(au(o)),null,JSON.stringify(o));
 assert.match(audiusSong(au({})).files[0].filename,/\.wav$/);assert.deepEqual([audiusSong(au({is_original_available:false})).files[0]].map(f=>[/\.mp3$/.test(f.filename),f.bitRate]),[[true,320]]);
 const aget=async()=>({data:[au({title:'Night Song'}),au({id:'zz',is_download_gated:true})]});
 const ah=await audius.search({text:'real night',getter:aget});assert.deepEqual(ah.map(x=>[x.title,x.artist,x.format,x.origin]),[['Night Song','Real Artist','WAV','Audius']]);
 let hop='https://node.example/f';const areq=async u=>String(u).startsWith('https://api.audius.co/v1/tracks/aB1/download')?new Response(null,{status:302,headers:{location:hop}}):new Response(audio);
 assert.equal((await audius.grab({item:want,tmp,stage,getter:aget,request:areq})).prepared.quality,'FLAC');
 for(const bad of ['http://node.example/f','https://10.0.0.1/f','https://[::1]/f','https://node.example:8443/f','https://u:p@node.example/f']){assert(!httpsHost(new URL(bad)),bad);hop=bad;await assert.rejects(audius.download(ah[0].sources[0],path.join(tmp,'x5'),{request:areq}),/elsewhere/);}
 await assert.rejects(publicFetch('https://localhost/f'),/non-public/);

 // Together: one that is down hides nothing, and the source a song was listed by is asked first, with its own copies.
 assert.deepEqual(ORIGINS,['Internet Archive','Jamendo','Audius']);
 const fake=(name,o={})=>({name,enabled:()=>true,search:async()=>[{origin:name}],song:async()=>{ran.push(name);if(o.fails)throw Error(name+' no');return name;},grab:async x=>{ran.push([name,x.sources]);if(o.fails)throw Error(name+' no');return name;},...o});let ran=[];
 assert.deepEqual(await searchOpen({text:'x',sources:[fake('A',{search:async()=>{throw Error('down');}}),fake('B'),fake('C',{enabled:()=>false})]}),[{origin:'B'}]);
 assert.equal(await openRequest({sources:[fake('A',{fails:true}),fake('B')]}),'B');assert.deepEqual(ran,['A','B']);await assert.rejects(openRequest({sources:[fake('A',{fails:true})]}),/A no/);
 ran=[];assert.equal(await openGrab({item:{origin:'B'},sources:[1],from:[fake('A'),fake('B',{fails:true})]}),'A');assert.deepEqual(ran,[['B',[1]],['A',null]]);
 // Each source is shown when it answers, and what was there stays in front.
 let slow;const seen=[],late=searchOpen({text:'x',onGroups:g=>seen.push(g.map(x=>x.origin)),sources:[fake('A',{search:()=>new Promise(r=>slow=()=>r([{origin:'A'}]))}),fake('B')]});await new Promise(r=>setTimeout(r,5));assert.deepEqual(seen,[['B']]);slow();assert.deepEqual((await late).map(x=>x.origin),['B','A']);
 // Where a listed song can be heard from at once: only the source's own address, as an MP3 when there is one.
 assert.equal(ah[0].stream,'https://api.audius.co/v1/tracks/aB1/stream');assert.equal(hits[0].stream,'https://archive.org/download/open-item/01.mp3');assert.equal(jh[0].stream,undefined);
 const au2=async audio=>(await jamendo.search({text:'real night',getter:async()=>({headers:{status:'success'},results:[jam(7,'Night Song','Real Artist',{audio})]})}))[0].stream;
 assert.equal(await au2('https://prod-1.storage.jamendo.com/?trackid=7&format=mp32'),'https://prod-1.storage.jamendo.com/?trackid=7&format=mp32');for(const u of ['http://prod-1.storage.jamendo.com/x','https://evil.example/x','javascript:alert(1)'])assert.equal(await au2(u),undefined,u);
 // Numbers given before Jamendo and Audius existed stay the same.
 const L={licenseConfirmed:true,licenseBasis:'user_authorized_soulseek_download_and_private_cloud_storage',title:'S',artist:'A',album:'B',duration:9},idOf=x=>'g'+createHash('sha256').update(JSON.stringify(['s','a','b',9,x])).digest('hex').slice(0,16);
 assert.deepEqual([parseGrab(L).id,parseGrab({...L,origin:'Internet Archive'}).id,parseGrab({...L,origin:'Jamendo'}).id,parseGrab({...L,origin:'nowhere'}).origin],[idOf(false),idOf(true),idOf('jamendo'),'']);

 // The route: private, authorised, queued once, tried on both sources, and named in /v1/status until it has landed.
 let state={tracks:[],requests:[],playlists:[]},head=0,asked=[],order=[],soul=true,open;const gate=new Promise(r=>open=r),prepared={file:'/dev/null',bytes:10,quality:'AAC 256',mime:'audio/mp4',sourceSha:'a'.repeat(64),verification:{duration:4}};
 const s=createServer({config:()=>({bearer:'k',owner:'o',stream:'s',media:'m',token:'t',readToken:'r',pass:'p',enabled:true,soulseekUser:'u',soulseekPass:'pw',soulseekPeers:new Set(['any_licensed_peer']),allowed:new Set()}),makeApi:()=>({}),warm:async()=>true,
  loadRemote:async()=>({manifest:structuredClone(state),head}),publishCatalogue:async(_a,_r,next)=>{state=next;return {confirmed:true,commit:++head};},
  publishTrack:async(_a,_r,c)=>{const m=c.row.catalogue_match;state={...state,tracks:[...state.tracks,{requestNumber:c.number,...m,quality:c.quality}]};head++;return {confirmed:true,track:{quality:c.quality,bytes:10}};},
  searchSoulseek:async o=>{asked.push(o.text);if(o.text==='down')throw Error('login');return [{key:'nightsong|realartist',title:'Night Song',artist:'Real Artist',album:'Al',duration:4,format:'OGG',quality:0,users:new Set(['x']),sources:[{username:'x'}]}];},
  searchOpen:async()=>[{title:'Open',artist:'B',album:'',duration:4,format:'FLAC',quality:2,origin:'Internet Archive',users:new Set(['ia:x']),sources:[]}],
  runSoulseekGrab:async o=>{order.push(['soulseek',o.item.title,o.sources?.length||0]);await gate;if(!soul)throw Error('Soulseek transfer failed');return {prepared,meta:{title:o.item.title,artist:o.item.artist,album:o.item.album||'Single'}};},
  openGrab:async o=>{order.push(['archive',o.item.title]);if(o.item.title==='Nowhere')throw Error('Internet Archive does not have this song');return {prepared:{...prepared,sourceSha:'b'.repeat(64)},meta:{title:o.item.title,artist:o.item.artist,album:'Single'}};}});
 server.push(s);await new Promise(r=>s.listen(0,'127.0.0.1',r));
 const post=async(route,b,auth='Bearer k')=>{const r=await fetch('http://127.0.0.1:'+s.address().port+route,{method:'POST',headers:{Authorization:auth},body:JSON.stringify(b||{})});return {code:r.status,...await r.json()};};
 const lic={licenseConfirmed:true,licenseBasis:'user_authorized_soulseek_download_and_private_cloud_storage'},one={title:'Night Song',artist:'Real Artist',album:'Al',duration:4,text:'night song',...lic};
 const until=async f=>{for(let i=0;i<200;i++){const x=await post('/v1/status');if(f(x))return x;await new Promise(r=>setTimeout(r,20));}assert.fail('timed out');};
 assert.equal((await post('/v1/grab',one,'Bearer no')).code,401);assert.equal((await post('/v1/grab',{...one,licenseConfirmed:false})).code,422);assert.equal((await post('/v1/grab',{...one,title:''})).code,422);
 await post('/v1/search',{text:'night song'});await new Promise(r=>setTimeout(r,20));const list=await post('/v1/search',{text:'night song'});
 assert.deepEqual([list.state,list.items.map(x=>[x.title,x.format,x.peers,x.origin||''])],['done',[['Open','FLAC',1,'Internet Archive'],['Night Song','OGG',1,'']]]);
 // Soulseek did not answer: the second source is shown, and asking again a little later really asks again.
 await post('/v1/search',{text:'down'});await new Promise(r=>setTimeout(r,20));const half=await post('/v1/search',{text:'down'});assert.deepEqual([half.state,half.soulseekDown,half.items.length],['done',true,1]);
 const now=Date.now;Date.now=()=>now()+5000;await post('/v1/search',{text:'down'});await post('/v1/search',{text:'night song'});Date.now=now;assert.deepEqual(asked,['night song','down','down']);
 const a=await post('/v1/grab',one),b=await post('/v1/grab',one);assert.equal(a.code,202);assert.match(a.requestNumber,/^g[0-9a-f]{16}$/);assert.equal(b.requestNumber,a.requestNumber);
 let st=await post('/v1/status');assert.equal(st.job.requestNumber,a.requestNumber);assert.deepEqual(st.queue,[],'the same song waits once');open();
 st=await until(x=>x.recentAttempts.length===1);assert.deepEqual([st.recentAttempts[0].phase,st.recentAttempts[0].publishedNumber],['published',1]);
 assert.deepEqual(order,[['soulseek','Night Song',1]],'the copies found by the search are used');
 assert.equal(state.playlists[0].id,'afterhours-discovery');assert(state.requests[0].soulseek&&!state.requests[0].discovery&&!state.requests[0].owned);
 assert.deepEqual([(await post('/v1/grab',one)).status,order.length],['in_library',1]);
 soul=false;await post('/v1/grab',{...one,title:'Second'});await post('/v1/grab',{...one,title:'Open',artist:'B',album:'',origin:'Internet Archive'});await post('/v1/grab',{...one,title:'Nowhere'});
 st=await until(x=>x.recentAttempts.length===4);assert.deepEqual(st.recentAttempts.map(x=>x.phase),['failed','published','published','published']);assert.match(st.recentAttempts[0].error,/Soulseek transfer failed/);
 assert.deepEqual(order.slice(1).map(x=>x.slice(0,2)),[['soulseek','Second'],['archive','Second'],['archive','Open'],['soulseek','Nowhere'],['archive','Nowhere']]);
 assert.equal(parseGrab({...one}).id,a.requestNumber,'the same song keeps its number after a restart');
 // Songs the player picks by itself: Jamendo only, never Soulseek, in their own list, and at most half of the month.
 process.env.JAMENDO_CLIENT_ID='test-id';
 const sq=[],sget=async u=>{const q=new URL(u).searchParams;sq.push([q.get('tags'),q.get('order'),q.get('include')]);if(q.get('tags')==='blues')throw Error('x');return {headers:{status:'success'},results:[jam(7,'Night Song','Real Artist',{musicinfo:{tags:{genres:[q.get('tags')],vartags:['calm']}}}),jam(8,'No','Licence',{license_ccurl:''}),jam(9,'Not','Allowed',{audiodownload_allowed:false})]};};
 const sty=await jamendoStyles(['pop','soul','blues','bad&x=1'],{getter:sget});assert.deepEqual(sty.map(x=>[x.title,x.duration,x.licence,x.tags]),[['Night Song',4,cc,['pop','calm','soul']]]);assert.deepEqual(sq.map(x=>x[0]),['pop','soul','blues']);assert.deepEqual(sq[0].slice(1),['popularity_month','musicinfo']);
 await assert.rejects(jamendoStyles(['blues'],{getter:sget}));
 went=[];const pk=await jamendoPick({item:{title:'Night Song',artist:'Real Artist',album:'Real Album',duration:4,text:''},tmp,stage,getter:jget,request:jreq});assert.match(pk.prepared.quality,/^MP3/);assert.deepEqual(went,['mp32'],'the small file, at once');
 await assert.rejects(jamendoPick({item:{title:'Other Song',artist:'Real Artist',duration:4},tmp,stage,getter:jget,request:jreq}),/does not have/);
 const free={title:'Free Song',artist:'Cc Artist',album:'Alb',duration:4,text:'',origin:'Jamendo',licenseConfirmed:true,licenseBasis:'creative_commons_download_allowed_by_artist'};
 for(const origin of ['','Audius','Internet Archive'])assert.throws(()=>parseGrab({...free,origin}),/Confirm permission/,'only Jamendo states this permission');
 state={tracks:[],requests:[],playlists:[]};let got=[],big=10;const s2=createServer({config:()=>({bearer:'k',owner:'o',stream:'s',media:'m',token:'t',readToken:'r',pass:'p',enabled:true,soulseekUser:'',soulseekPass:'',allowed:new Set()}),makeApi:()=>({}),
  loadRemote:async()=>({manifest:structuredClone(state),head}),publishCatalogue:async(_a,_r,next)=>{state=next;return {confirmed:true,commit:++head};},publishTrack:async(_a,_r,c)=>{state={...state,tracks:[...state.tracks,{requestNumber:c.number,...c.row.catalogue_match,quality:c.quality}]};head++;return {confirmed:true,track:{quality:c.quality,bytes:10}};},
  runSoulseekGrab:async()=>{got.push('soulseek');throw Error('no');},openGrab:async()=>{got.push('open');throw Error('no');},jamendoStyles:async x=>{got.push(x);return [{title:'Free Song'}];},
  grabFree:async o=>{got.push('jamendo');if(o.item.title==='Gone')throw Error('Jamendo does not have this song');return {prepared:{...prepared,bytes:big,sourceSha:createHash('sha256').update(o.item.title).digest('hex')},meta:{title:o.item.title,artist:o.item.artist,album:'Alb'}};}});
 server.push(s2);await new Promise(r=>s2.listen(0,'127.0.0.1',r));const ask2=async(route,b,auth='Bearer k')=>{const r=await fetch('http://127.0.0.1:'+s2.address().port+route,{method:'POST',headers:{Authorization:auth},body:JSON.stringify(b||{})});return {code:r.status,...await r.json()};};
 const until2=async n=>{for(let i=0;i<200;i++){const x=await ask2('/v1/status');if(x.recentAttempts.length===n)return x.recentAttempts[0];await new Promise(r=>setTimeout(r,20));}assert.fail('timed out');};
 assert.equal((await ask2('/v1/free',{styles:['pop']},'Bearer no')).code,401);assert.equal((await ask2('/v1/free',{styles:[]})).code,422);assert.equal((await ask2('/v1/free',{styles:['Hip Hop','a','b','c','d']})).items.length,1);assert.deepEqual(got.pop(),['hiphop','a','b','c']);
 const f1=await ask2('/v1/grab',free);assert.equal(f1.code,202,'works without a Soulseek login');assert.match(f1.requestNumber,/^f[0-9a-f]{16}$/);assert.equal((await until2(1)).phase,'published');
 assert.equal(state.playlists[0].name,'Fresh for you');assert(state.requests[0].open.addedAt&&!state.requests[0].soulseek&&!state.requests[0].discovery);
 await ask2('/v1/grab',{...free,title:'Gone'});assert.equal((await until2(2)).phase,'failed');assert.deepEqual(got,['jamendo','jamendo'],'a miss never goes to Soulseek');
 big=1.3e9;await ask2('/v1/grab',{...free,title:'Huge'});const over=await until2(3);assert.deepEqual([over.phase,/budget/.test(over.error)],['failed',true]);
 // Heard first: a song asked for with `hold` is kept on the importer, can be listened to by its address alone, and is stored only on a yes.
 state={tracks:[],requests:[],playlists:[]};const song=Buffer.from(Array.from({length:1000},(_,i)=>i%251)),tries=[];let copy=0,dirs=[],broken=false;
 const s3=createServer({config:()=>({bearer:'k',owner:'o',stream:'s',media:'m',token:'t',readToken:'r',pass:'p',enabled:true,soulseekUser:'u',soulseekPass:'pw',soulseekPeers:new Set(['any_licensed_peer']),allowed:new Set()}),makeApi:()=>({}),warm:async()=>true,holdMs:2500,
  loadRemote:async()=>({manifest:structuredClone(state),head}),publishCatalogue:async(_a,_r,next)=>{state=next;return {confirmed:true,commit:++head};},
  publishTrack:async(_a,_r,c,file)=>{if(broken)throw Error('GitHub is down');assert.deepEqual(await fs.readFile(file),song,'what was heard is what is stored');state={...state,tracks:[...state.tracks,{requestNumber:c.number,...c.row.catalogue_match,quality:c.quality}]};head++;return {confirmed:true,track:{quality:c.quality,bytes:1000}};},
  searchSoulseek:async()=>[],openGrab:async()=>{throw Error('no');},
  runSoulseekGrab:async o=>{tries.push([...o.tried]);copy++;dirs.push(o.tmp);const file=path.join(o.tmp,'x');await fs.writeFile(file,song);return {prepared:{file,bytes:1000,quality:'FLAC',mime:'audio/flac',sourceSha:String(copy).repeat(64),verification:{duration:4}},meta:{title:o.item.title,artist:o.item.artist,album:'Single'},size:5000+copy};}});
 server.push(s3);await new Promise(r=>s3.listen(0,'127.0.0.1',r));const at3='http://127.0.0.1:'+s3.address().port,ask3=async(route,b,auth='Bearer k')=>{const r=await fetch(at3+route,{method:'POST',headers:{Authorization:auth},body:JSON.stringify(b||{})});return {code:r.status,...await r.json()};};
 const until3=async f=>{for(let i=0;i<600;i++){const x=await ask3('/v1/status');if(f(x))return x;await new Promise(r=>setTimeout(r,10));}assert.fail('timed out');},there=d=>fs.access(d).then(()=>true,()=>false);
 const h1=await ask3('/v1/grab',{...one,hold:true});assert.equal(h1.requestNumber,a.requestNumber,'the same song has the same number');let w=await until3(x=>x.held.length&&!x.busy);
 assert.deepEqual([w.held[0].requestNumber,w.held[0].state,w.held[0].duration,w.held[0].quality,w.recentAttempts.length,state.tracks.length,state.requests.length],[h1.requestNumber,'ready',4,'FLAC',0,0,0],'nothing is written before the answer');
 const ear=w.held[0].hear;assert.match(ear,/^\/v1\/hear\/[0-9a-f]{64}$/);assert(!JSON.stringify(w).includes(dirs[0]));
 let res=await fetch(at3+ear);assert.deepEqual([res.status,res.headers.get('content-type'),Buffer.from(await res.arrayBuffer()).equals(song)],[200,'audio/flac',true]);
 for(const [range,code,want] of [['bytes=0-1',206,song.subarray(0,2)],['bytes=990-',206,song.subarray(990)],['bytes=-5',206,song.subarray(995)],['bytes=990-5000',206,song.subarray(990)],['bytes=1000-',416,Buffer.alloc(0)]]){res=await fetch(at3+ear,{headers:{range}});assert.equal(res.status,code,range);assert(Buffer.from(await res.arrayBuffer()).equals(want),range);}
 for(const bad of ['/v1/hear/','/v1/hear/'+'0'.repeat(64)])assert.equal((await fetch(at3+bad)).status,404);
 assert.equal((await ask3('/v1/keep',{requestNumber:h1.requestNumber,keep:true},'Bearer no')).code,401);assert.equal((await ask3('/v1/keep',{requestNumber:h1.requestNumber})).code,422);assert.equal((await ask3('/v1/keep',{requestNumber:'gnone',keep:true})).code,410);
 // Wrong: deleted at once, and the next copy is another one.
 assert.equal((await ask3('/v1/keep',{requestNumber:h1.requestNumber,keep:false})).status,'turned_down');assert.equal(await there(dirs[0]),false);assert.equal((await fetch(at3+ear)).status,404);assert.equal(state.tracks.length,0);
 await ask3('/v1/grab',{...one,hold:true});w=await until3(x=>x.held.length&&!x.busy);const lastEar=w.held[0].hear;assert.notEqual(lastEar,ear);assert.deepEqual(tries,[[],['1'.repeat(64),5001]],'the importer knows which copy was wrong');
 // A store that fails keeps the song here, so the yes can be given again; then it is stored without another download.
 broken=true;await ask3('/v1/keep',{requestNumber:h1.requestNumber,keep:true});w=await until3(x=>x.held[0]?.error);assert.deepEqual([w.held[0].state,/GitHub/.test(w.held[0].error)],['ready',true]);broken=false;
 assert.equal((await ask3('/v1/keep',{requestNumber:h1.requestNumber,keep:true})).code,202);w=await until3(x=>x.recentAttempts.length);assert.deepEqual([w.recentAttempts[0].phase,w.recentAttempts[0].publishedNumber,w.held.length,tries.length,state.tracks.length],['published',1,0,2,1]);
 assert.equal((await fetch(at3+lastEar)).status,200,'it can play to its end while it lands');
 // No answer: it is dropped, and says so.
 await ask3('/v1/grab',{...one,title:'Forgotten',hold:true});w=await until3(x=>x.recentAttempts.length===2);for(let i=0;i<50&&await there(dirs[2]);i++)await new Promise(r=>setTimeout(r,20));assert.deepEqual([w.recentAttempts[0].phase,w.held.length,await there(dirs[2]),state.tracks.length],['failed',0,false,1]);
 // Which copies are tried: none that was turned down, and the words are searched again when the list is used up.
 const src=(size,username='p')=>({username,filename:'m\\Real Artist\\Al\\Night Song.flac',size,length:4}),jobOf={api:null,deadline:Date.now()+1e6},pick3=o=>grabCandidates(jobOf,{item:{...one,title:'Night Song'},peers:new Set(['any_licensed_peer']),...o});
 assert.deepEqual((await pick3({sources:[{size:1},{size:2}],tried:new Set([1])})).map(x=>x.size),[2]);
 assert.deepEqual((await pick3({sources:[{size:1}],tried:new Set([1]),collect:async()=>[{username:'p',files:[src(1),src(3)]}]})).map(x=>x.size),[3]);
 console.log('render-grab ok');
}finally{for(const s of server)s.close();await fs.rm(tmp,{recursive:true,force:true});}
