// Songs fetched as they were listed: any format, no MusicBrainz recording, and the Internet Archive as the second source.
// Real audio files and a mocked network. Nothing leaves this computer.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';import os from 'node:os';import path from 'node:path';
import {execFileSync} from 'node:child_process';import {createHash} from 'node:crypto';
import {createServer,parseGrab} from '../ops-render/server.mjs';
import {prepareOwned} from '../ops-render/owned.mjs';import {validateAudio} from '../ops-render/core.mjs';import {hashFile} from '../ops-lite/publisher.mjs';
import {groupSources,findGroup,nameSong,acceptAny,formatOf} from '../ops-render/pilot.mjs';
import {itemFiles,openItem,searchArchive,archiveGrab,archiveRequest,archiveHost,downloadArchive} from '../ops-render/archive.mjs';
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

 // The route: private, authorised, queued once, tried on both sources, and named in /v1/status until it has landed.
 let state={tracks:[],requests:[],playlists:[]},head=0,asked=[],order=[],soul=true,open;const gate=new Promise(r=>open=r),prepared={file:'/dev/null',bytes:10,quality:'AAC 256',mime:'audio/mp4',sourceSha:'a'.repeat(64),verification:{duration:4}};
 const s=createServer({config:()=>({bearer:'k',owner:'o',stream:'s',media:'m',token:'t',readToken:'r',pass:'p',enabled:true,soulseekUser:'u',soulseekPass:'pw',soulseekPeers:new Set(['any_licensed_peer']),allowed:new Set()}),makeApi:()=>({}),warm:async()=>true,
  loadRemote:async()=>({manifest:structuredClone(state),head}),publishCatalogue:async(_a,_r,next)=>{state=next;return {confirmed:true,commit:++head};},
  publishTrack:async(_a,_r,c)=>{const m=c.row.catalogue_match;state={...state,tracks:[...state.tracks,{requestNumber:c.number,...m,quality:c.quality}]};head++;return {confirmed:true,track:{quality:c.quality,bytes:10}};},
  searchSoulseek:async o=>{asked.push(o.text);if(o.text==='down')throw Error('login');return [{key:'nightsong|realartist',title:'Night Song',artist:'Real Artist',album:'Al',duration:4,format:'OGG',quality:0,users:new Set(['x']),sources:[{username:'x'}]}];},
  searchArchive:async()=>[{title:'Open',artist:'B',album:'',duration:4,format:'FLAC',quality:2,origin:'Internet Archive',users:new Set(['ia:x']),sources:[]}],
  runSoulseekGrab:async o=>{order.push(['soulseek',o.item.title,o.sources?.length||0]);await gate;if(!soul)throw Error('Soulseek transfer failed');return {prepared,meta:{title:o.item.title,artist:o.item.artist,album:o.item.album||'Single'}};},
  archiveGrab:async o=>{order.push(['archive',o.item.title]);if(o.item.title==='Nowhere')throw Error('Internet Archive does not have this song');return {prepared:{...prepared,sourceSha:'b'.repeat(64)},meta:{title:o.item.title,artist:o.item.artist,album:'Single'}};}});
 server.push(s);await new Promise(r=>s.listen(0,'127.0.0.1',r));
 const post=async(route,b,auth='Bearer k')=>{const r=await fetch('http://127.0.0.1:'+s.address().port+route,{method:'POST',headers:{Authorization:auth},body:JSON.stringify(b||{})});return {code:r.status,...await r.json()};};
 const lic={licenseConfirmed:true,licenseBasis:'user_authorized_soulseek_download_and_private_cloud_storage'},one={title:'Night Song',artist:'Real Artist',album:'Al',duration:4,text:'night song',...lic};
 const until=async f=>{for(let i=0;i<200;i++){const x=await post('/v1/status');if(f(x))return x;await new Promise(r=>setTimeout(r,20));}assert.fail('timed out');};
 assert.equal((await post('/v1/grab',one,'Bearer no')).code,401);assert.equal((await post('/v1/grab',{...one,licenseConfirmed:false})).code,422);assert.equal((await post('/v1/grab',{...one,title:''})).code,422);
 await post('/v1/search',{text:'night song'});await new Promise(r=>setTimeout(r,20));const list=await post('/v1/search',{text:'night song'});
 assert.deepEqual([list.state,list.items.map(x=>[x.title,x.format,x.peers,x.origin||''])],['done',[['Night Song','OGG',1,''],['Open','FLAC',1,'Internet Archive']]]);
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
 console.log('render-grab ok');
}finally{for(const s of server)s.close();await fs.rm(tmp,{recursive:true,force:true});}
