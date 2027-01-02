import http from 'node:http';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {ScopedVaultGitHub,loadRemote,publishTrack,publishCatalogue,encrypt,readWorkerProgress,vaultUsage,OVERFLOW} from '../ops-lite/publisher.mjs';
import {registerDiscovery} from './requests.mjs';
import {createHash,randomBytes} from 'node:crypto';
import {createReadStream} from 'node:fs';
import {runSoulseekPilot,runSoulseekGrab,searchSoulseek,warmSoulseek,publicItem,findGroup} from './pilot.mjs';
import {searchOpen,openRequest,openGrab,ORIGINS} from './sources.mjs';
import {jamendoPick,jamendoStyles} from './jamendo.mjs';
import {searchLyrics} from './lyrics.mjs';
import {mostPlayed,isCountry} from './charts.mjs';
import {safeEqual,validateRequest,downloadExact,receiveExact,testSoulseekServer,validateAudio,limits} from './core.mjs';
import {parseOwned,prepareOwned,placeOwned,OwnedError,OWNED_MAX_BYTES} from './owned.mjs';
const here=path.dirname(fileURLToPath(import.meta.url));
// No per-day limit. The only cap is monthly raw audio, sized to stay inside the free plan's 5 GB
// outbound bandwidth (base64 upload overhead included). Raise MONTHLY_RAW_LIMIT_GB on a paid plan.
const MAX_MONTHLY_RAW=Math.round((Number(process.env.MONTHLY_RAW_LIMIT_GB)>0?Number(process.env.MONTHLY_RAW_LIMIT_GB):2.5)*1e9);
// The player (GitHub Pages) calls /v1/request and /v1/status directly with the importer key.
const APP_ORIGINS=new Set(['https://algo-nautic.github.io',...(process.env.APP_ORIGINS||'').split(',').map(x=>x.trim()).filter(Boolean)]);
const KNOWN_ERRORS=['Expected source SHA-256','Album, artist, title or recording duration','Source host is not','Recording must be in','Source SHA-256 differs','Only genuine FLAC','Source must return','Source exceeds','Existing lossless','Confirm permission','Source resolves','Source transfer','Monthly prototype import budget','Concurrent update','GitHub ','Invalid source URL','Only ordinary HTTPS','Recording must','Source changed','Unapproved source quality','Private vault capacity','Soulseek pilot','Soulseek client','Soulseek transfer','Soulseek search','Soulseek completed','No exact authorized','No authorized','Downloaded copy',...ORIGINS,'A valid, explicitly authorized'];
const publicError=e=>{if(e instanceof OwnedError)return e.message;const msg=String(e?.message||'');return KNOWN_ERRORS.some(prefix=>msg.startsWith(prefix))?msg.slice(0,300):'Import could not be verified. No unverified recording was published.';};
const check=(v,m)=>{if(!v)throw Error(m);};
const json=(r,code,body)=>{r.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});r.end(JSON.stringify(body));};
const readBody=async req=>{const b=[];let n=0;for await(const c of req){n+=c.length;if(n>32768)throw Error('Request is too large');b.push(c);}return JSON.parse(Buffer.concat(b).toString('utf8'));};/* join first: a letter such as é can be split between two packets */
const GRAB_BASIS='user_authorized_soulseek_download_and_private_cloud_storage';
// Songs the player picks by itself. Only Jamendo's: published under Creative Commons, with downloads allowed by the artist.
// They never reach Soulseek, and stop at half of the month's allowance so that the songs you ask for keep the rest.
const FREE_BASIS='creative_commons_download_allowed_by_artist',FREE_SHARE=.5;
// A tapped song: its names as listed, the words that found it and where it was seen. The id is the same for the same song.
export function parseGrab(b){
 const clean=(v,n)=>typeof v==='string'?v.normalize('NFC').replace(/[\u0000-\u001f\u007f]/g,' ').replace(/\s+/g,' ').trim().slice(0,n):'';
 const free=b?.licenseBasis===FREE_BASIS&&b.origin==='Jamendo';
 check(b&&b.licenseConfirmed===true&&(b.licenseBasis===GRAB_BASIS||free),'Confirm permission for this exact source and private storage');
 const duration=Number(b.duration),item={title:clean(b.title,290),artist:clean(b.artist,290),album:clean(b.album,290),duration:Number.isFinite(duration)&&duration>0&&duration<=7200?Math.round(duration):null,catalogue:b.catalogue===true,origin:ORIGINS.includes(b.origin)?b.origin:'',text:searchWords(b.text).slice(0,120)};
 check(item.title&&(item.artist||!item.catalogue),'Recording must have a title and an artist');
 if(free)item.free=true;else if(b.hold===true)item.hold=true;
 return {...item,id:(free?'f':'g')+createHash('sha256').update(JSON.stringify([item.title,item.artist,item.album,item.duration,item.origin==='Internet Archive'||item.origin||false].map(x=>typeof x==='string'?x.toLowerCase():x))).digest('hex').slice(0,16)};
}
const searchWords=v=>typeof v==='string'?v.normalize('NFKC').replace(/[^\p{L}\p{N}\p{M}\s']/gu,' ').replace(/\s+/g,' ').trim():'';
const config=()=>({
 bearer:process.env.INGEST_BEARER||'',
 owner:process.env.GITHUB_OWNER||'',
 stream:process.env.GITHUB_STREAM_REPO||'afterhours-stream',
 media:process.env.GITHUB_MEDIA_REPO||'afterhours-media',
 overflow:(process.env.GITHUB_OVERFLOW_REPOS??OVERFLOW.join(',')).split(',').map(x=>x.trim()).filter(Boolean),
 token:process.env.GITHUB_PUBLISH_TOKEN||'',
 readToken:process.env.GITHUB_READ_TOKEN||'',
 pass:process.env.VAULT_PASSPHRASE||'',
 soulseekUser:process.env.SOULSEEK_USERNAME||'',
 soulseekPass:process.env.SOULSEEK_PASSWORD||'',
 soulseekPeers:new Set((process.env.SOULSEEK_APPROVED_PEERS||'').split(',').map(x=>x.trim().toLowerCase()).filter(Boolean)),
 allowed:new Set((process.env.SOURCE_HOSTS||'').split(',').map(x=>x.trim().toLowerCase()).filter(Boolean)),
 enabled:process.env.ENABLE_PUBLISH==='true'&&process.env.CUTOVER_CONFIRMED==='previous-publisher-stopped'
});
export function reserveUsage(manifest,bytes,now=new Date(),share=1){
 const month=now.toISOString().slice(0,7),old=manifest.renderImportUsage;const previous=old?.month===month?Number(old.rawBytesReserved):0;
 check(Number.isSafeInteger(previous)&&previous>=0&&Number.isSafeInteger(bytes)&&bytes>0,'Invalid usage reservation');
 check(previous+bytes<=MAX_MONTHLY_RAW*share,'Monthly prototype import budget reached; wait for the next month');
 return {month,rawBytesReserved:previous+bytes,maxRawBytes:MAX_MONTHLY_RAW};
}
export {ScopedVaultGitHub};
export function createServer(deps={}){
 const getConfig=deps.config||config,makeApi=deps.makeApi||((c,write)=>new ScopedVaultGitHub(c,write)),fetchAudio=deps.downloadExact||downloadExact,probeSoulseek=deps.testSoulseekServer||testSoulseekServer,verify=deps.validateAudio||validateAudio,readRemote=deps.loadRemote||loadRemote,commitTrack=deps.publishTrack||publishTrack,commitMeta=deps.publishCatalogue||publishCatalogue;
 const recentAttempts=[];let busy=false,scan=null,labels={},recentPublished=[],writeTest=null,writeTestRunning=false,soulseekProbe=null;
 let job={phase:'idle',requestNumber:null,updatedAt:new Date().toISOString()};
 const stage=(phase,extra={})=>{job={...job,...extra,phase,updatedAt:new Date().toISOString()};};
 const runPilot=deps.runSoulseekPilot||runSoulseekPilot;
 // Tests that inject a pilot never spawn slskd: their default warm is a no-op.
 const warmFn=deps.warm||(deps.runSoulseekPilot?()=>Promise.resolve(false):warmSoulseek);let warmedAt=0;
 let warmOkAt=0;const warm=c=>{if(!c.soulseekUser||!c.soulseekPass)return 'unconfigured';const ready=Date.now()-warmOkAt<200000;try{Promise.resolve(warmFn({username:c.soulseekUser,password:c.soulseekPass})).then(ok=>{if(ok)warmOkAt=Date.now();},()=>{});}catch{}return ready?'ready':'warming';};
 // Free-text searches run beside the queue and are read by asking again, so a phone never waits on one long request.
 const findLyrics=deps.searchLyrics||searchLyrics,findChart=deps.mostPlayed||mostPlayed;
 const searchFn=deps.searchSoulseek||searchSoulseek,searches=new Map();
 // Tests that replace Soulseek never reach the open sources either, unless they bring their own.
 const mocked=!!(deps.searchSoulseek||deps.runSoulseekPilot),none=async()=>{throw Error('No open source has this song');};
 const searchOthers=deps.searchOpen||(mocked?async()=>[]:searchOpen),requestOthers=deps.openRequest||(mocked?none:openRequest),grabOthers=deps.openGrab||(mocked?none:openGrab),grabSoulseek=deps.runSoulseekGrab||runSoulseekGrab;
 function searchText(c,text){
  const key=text.toLowerCase();let s=searches.get(key);
  if(!s||s.state!=='searching'&&Date.now()-s.at>(s.state==='failed'||s.soulseekDown?3000:120000)){
   if([...searches.values()].filter(x=>x.state==='searching').length>=2)return null;
   s={state:'searching',at:Date.now(),soulseek:[],open:[]};searches.delete(key);searches.set(key,s);
   for(const [k,x] of searches)if(searches.size>6&&x.state!=='searching')searches.delete(k);
   const own=s;let down=false;
   const peers=Promise.resolve().then(()=>searchFn({text,username:c.soulseekUser,password:c.soulseekPass,peers:c.soulseekPeers,onGroups:g=>{own.soulseek=g;}})).then(g=>{own.soulseek=g;},()=>{down=true;});
   const second=Promise.resolve().then(()=>searchOthers({text,onGroups:g=>{own.open=g;}})).then(g=>{own.open=g;},()=>{});
   Promise.all([peers,second]).then(()=>{own.soulseekDown=down;own.state=down&&!own.open.length&&!own.soulseek.length?'failed':'done';own.at=Date.now();});
  }
  return s;
 }
 // The open sources answer in about a second, Soulseek in fifteen. Their first songs lead and keep that place; how many is
 // settled when Soulseek's songs arrive, so nothing moves under a finger. The rest stand after Soulseek's.
 const LEAD=8;
 const listed=s=>{if(!s.soulseek.length&&s.state==='searching')return s.open.slice(0,LEAD);s.lead??=Math.min(LEAD,s.open.length);return [...s.open.slice(0,s.lead),...s.soulseek,...s.open.slice(s.lead)];};
 // Every catalogue write (registration, allowance reservation + track publication) runs under one
 // lock and starts from a fresh read, so an in-app request can never overwrite a publish in progress.
 let writeChain=Promise.resolve();
 const withWriteLock=fn=>{const run=writeChain.then(fn,fn);writeChain=run.catch(()=>{});return run;};
 async function publishVerified(api,opts,candidate,file,bytes){
  return withWriteLock(async()=>{
   // Reserve conservative raw-byte allowance in the encrypted manifest before uploading; failed attempts
   // keep the reservation. This is not a Render billing meter, and no keep-alive traffic is generated.
   stage('reserving upload allowance');const fresh=await readRemote(api,opts);const usage=reserveUsage(fresh.manifest,bytes),reservation=await commitMeta(api,fresh,{...fresh.manifest,renderImportUsage:usage});
   check(reservation.confirmed,'Could not confirm import allowance reservation');
   const reserved=reservation.remote||await readRemote(api,opts);check(reserved.head===reservation.commit,'Concurrent update; stop and retry');
   stage('encrypting and publishing');const result=await commitTrack(api,reserved,candidate,file,{renderImportUsage:usage});
   check(result.confirmed,'Publication was not confirmed');return result;
  });
 }
 // A song that has no catalogue request yet: entry and upload allowance are written together, then the audio.
 function publishPlaced(api,opts,meta,prepared,how,share=1,extra=0){
  return withWriteLock(async()=>{
   const fresh=await readRemote(api,opts),place=placeOwned(fresh.manifest,meta,prepared,how);
   if(place.existing)return {status:'in_library',requestNumber:Number(place.existing.requestNumber)||null,title:place.existing.title,artist:place.existing.artist,album:place.existing.album,quality:place.existing.quality,bytes:place.existing.bytes};
   const usage=reserveUsage(fresh.manifest,prepared.bytes+extra,new Date(),share),reservation=await commitMeta(api,fresh,{...place.manifest,renderImportUsage:usage});
   check(reservation.confirmed,'Could not confirm import allowance reservation');
   const reserved=reservation.remote||await readRemote(api,opts);check(reserved.head===reservation.commit,'Concurrent update; stop and retry');
   const result=await commitTrack(api,reserved,place.candidate,prepared.file,{renderImportUsage:usage});check(result.confirmed,'Publication was not confirmed');
   const as=place.candidate.row.catalogue_match;return {status:'published',requestNumber:place.candidate.number,title:as.title,artist:as.artist,album:as.album,quality:prepared.quality,bytes:prepared.bytes};
  });
 }
 // Files the owner already has. Up to two are received at once; checking and publishing run one at a time.
 let ownedChain=Promise.resolve(),receiving=0;
 async function importOwned(c,req){
  const {sha,meta}=parseOwned(req.headers),tmp=await fs.mkdtemp(path.join(os.tmpdir(),'afterhours-owned-'));
  try{
   const file=path.join(tmp,'source');receiving++;try{await receiveExact(req,file,sha,{limit:OWNED_MAX_BYTES});}finally{receiving--;}
   const run=ownedChain.then(async()=>{
    const prepared=await prepareOwned(file,sha),api=makeApi(c,true),opts={stream:c.stream,media:c.media,overflow:c.overflow,pass:c.pass,write:true};
    return publishPlaced(api,opts,meta,prepared);
   });
   ownedChain=run.catch(()=>{});return await run;
  }finally{await fs.rm(tmp,{recursive:true,force:true}).catch(()=>{});}
 }
 // In-app requests: registered, then downloaded one at a time, in the order they were made.
 const queue=[];let draining=false;
 const sleep=ms=>new Promise(r=>setTimeout(r,ms));
 async function importQueued(c,n){
  busy=true;job={phase:'matching catalogue',requestNumber:n,bytes:null,quality:null,error:null,lastPhase:null,recordingMismatch:null,updatedAt:new Date().toISOString()};let tmp=null;
  try{
   const api=makeApi(c,true),opts={stream:c.stream,media:c.media,overflow:c.overflow,pass:c.pass,write:true},remote=await readRemote(api,opts);
   const request=remote.manifest.requests.find(x=>Number(x.number)===n);if(request)labels[String(n)]={title:request.title,artist:request.artist};
   check(request?.versions?.length,'Recording must be in the approved exact-request catalogue');
   if(remote.manifest.tracks.some(t=>Number(t.requestNumber)===n)){stage('already published');return;}
   tmp=await fs.mkdtemp(path.join(os.tmpdir(),'afterhours-render-'));
   const outcome=await runPilot({request,tmp,stage,username:c.soulseekUser,password:c.soulseekPass,peers:c.soulseekPeers}).catch(e=>requestOthers({request,tmp,stage}).catch(()=>{throw e;}));
   stage('verified',{quality:outcome.candidate.quality});
   const result=await publishVerified(api,opts,outcome.candidate,outcome.file,outcome.bytes);
   scan={tracks:result.uploadedTracks,requests:remote.manifest.requests.length,checkedAt:new Date().toISOString()};
   recentPublished=[{requestNumber:n,...labels[String(n)],quality:result.track.quality,bytes:result.track.bytes},...recentPublished.filter(x=>Number(x.requestNumber)!==n)].slice(0,12);
   stage('published',{quality:result.track.quality,bytes:result.track.bytes});
  }catch(e){const failedPhase=job.phase;stage('failed',{lastPhase:failedPhase,error:publicError(e),...(e.recordingMismatch?{recordingMismatch:e.recordingMismatch}:{})});console.log('Request',n,'failed at',failedPhase+':',String(e?.message||e).slice(0,300));}
  finally{if(tmp)await fs.rm(tmp,{recursive:true,force:true}).catch(()=>{});if(job.phase==='published')console.log('Request',n,'published',job.quality||'');recentAttempts.unshift({requestNumber:n,phase:job.phase,quality:job.quality,error:job.error||null,...(job.recordingMismatch?{recordingMismatch:job.recordingMismatch}:{}),updatedAt:job.updatedAt});if(recentAttempts.length>30)recentAttempts.pop();busy=false;}
 }
 // A song tapped in the search list. It needs no MusicBrainz recording: what was listed is what is fetched.
 const grabs=new Map(),GRABBED={id:'afterhours-discovery',name:'Discovery Requests',record:{soulseek:{basis:GRAB_BASIS}},matchType:'listed_file'};
 const FRESH={id:'afterhours-fresh',name:'Fresh for you',record:{open:{basis:FREE_BASIS,source:'Jamendo'}},matchType:'listed_file'},grabFree=deps.grabFree||(mocked?none:jamendoPick),freeStyles=deps.jamendoStyles||jamendoStyles;
 // Heard before it is stored: a song asked for with `hold` waits here, on this server only, until you keep it or turn it down.
 // id -> {item,sources,tried,prepared,meta,size,tmp,key,state:'ready'|'keeping'|'kept',sent,error,timer}. Its address holds a random key, because
 // an audio element cannot send the importer key. What nobody answers is dropped after half an hour, or when a gigabyte is waiting.
 const held=new Map(),refused=new Map(),HOLD=deps.holdMs||30*60000,AFTER=10*60000,HOLD_BYTES=1e9;let heardBytes=0;
 const attempt=x=>{recentAttempts.unshift({...x,updatedAt:new Date().toISOString()});if(recentAttempts.length>30)recentAttempts.pop();};
 const letGo=(id,h)=>{clearTimeout(h.timer);if(held.get(id)===h)held.delete(id);return fs.rm(h.tmp,{recursive:true,force:true}).catch(()=>{});};
 const expire=(id,h)=>{if(h.state==='keeping')return;if(h.state==='ready')attempt({requestNumber:id,phase:'failed',error:'Nobody said it was the right song, so it was not stored'});letGo(id,h);};
 const hold=(id,h)=>{
  const old=held.get(id);if(old)letGo(id,old);held.set(id,h);h.timer=setTimeout(()=>expire(id,h),HOLD);h.timer.unref?.();
  let all=0;for(const [k,x] of [...held].reverse()){all+=x.prepared.bytes;if(all>HOLD_BYTES&&x!==h)expire(k,x);}
 };
 const heldList=()=>[...held].filter(([,h])=>h.state!=='kept').map(([id,h])=>({requestNumber:id,state:h.state,hear:'/v1/hear/'+h.key,title:h.meta.title,artist:h.meta.artist,duration:Math.round(h.prepared.verification.duration),quality:h.prepared.quality,...(h.error?{error:h.error}:{})}));
 async function hear(req,res,key){
  const h=[...held.values()].find(h=>safeEqual(h.key,key));if(!h)return json(res,404,{error:'Not found'});
  const size=h.prepared.bytes,m=/^bytes=(\d*)-(\d*)$/.exec(req.headers.range||'');let a=0,z=size-1;
  if(m&&(m[1]||m[2])){if(m[1]){a=Number(m[1]);if(m[2])z=Math.min(z,Number(m[2]));}else a=Math.max(0,size-Number(m[2]));}
  const head={'Content-Type':h.prepared.mime,'Accept-Ranges':'bytes','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'cross-origin'};
  if(a>z||a>=size){res.writeHead(416,{...head,'Content-Range':'bytes */'+size});return res.end();}
  // Listening uses the same monthly traffic as storing: three times through is plenty to know a song.
  if(h.sent>size*3){res.writeHead(429,head);return res.end();}
  res.writeHead(m?206:200,{...head,'Content-Length':z-a+1,...(m?{'Content-Range':`bytes ${a}-${z}/${size}`}:{})});
  if(req.method==='HEAD')return res.end();
  const from=createReadStream(h.prepared.file,{start:a,end:z});from.on('data',b=>{h.sent+=b.length;heardBytes+=b.length;});
  from.on('error',()=>res.destroy());res.on('close',()=>from.destroy());from.pipe(res);
 }
 async function importGrab(c,id){
  const {item,sources,kept,tried}=grabs.get(id);let tmp=null,done=null,waiting=false;
  busy=true;job={phase:'searching',requestNumber:id,bytes:null,quality:null,error:null,lastPhase:null,recordingMismatch:null,updatedAt:new Date().toISOString()};
  try{
   if(!kept)tmp=await fs.mkdtemp(path.join(os.tmpdir(),'afterhours-grab-'));
   const peers=()=>grabSoulseek({item,tried,sources:item.origin?null:sources,tmp,stage,username:c.soulseekUser,password:c.soulseekPass,peers:c.soulseekPeers}),second=()=>grabOthers({item,tried,sources:item.origin?sources:null,tmp,stage});
   const [one,other]=item.origin?[second,peers]:[peers,second];
   const {prepared,meta,size}=kept||(item.free?await grabFree({item,tmp,stage}):await one().catch(e=>other().catch(()=>{throw e;})));
   if(item.hold&&!kept){
    hold(id,{item,sources,tried,prepared,meta,size,tmp,key:randomBytes(32).toString('hex'),state:'ready',sent:0});
    waiting=true;tmp=null;labels[id]={title:meta.title,artist:meta.artist};stage('waiting for you to listen',{quality:prepared.quality,bytes:prepared.bytes});return;
   }
   stage('publishing',{quality:prepared.quality});
   // Storing a byte sends a third more than that, so what was listened to counts for three quarters.
   const heard=item.free?0:Math.round(heardBytes*.75);
   done=await publishPlaced(makeApi(c,true),{stream:c.stream,media:c.media,overflow:c.overflow,pass:c.pass,write:true},meta,prepared,item.free?FRESH:GRABBED,item.free?FREE_SHARE:1,heard);
   if(!item.free)heardBytes=Math.max(0,heardBytes-Math.ceil(heard/.75));
   labels[id]={title:done.title,artist:done.artist};
   if(done.status==='published')recentPublished=[{requestNumber:done.requestNumber,title:done.title,artist:done.artist,quality:done.quality,bytes:done.bytes},...recentPublished].slice(0,12);
   stage('published',{quality:done.quality,bytes:done.bytes,publishedNumber:done.requestNumber});
   if(kept){kept.state='kept';clearTimeout(kept.timer);kept.timer=setTimeout(()=>letGo(id,kept),AFTER);kept.timer.unref?.();}   // it may still be playing from here
  }catch(e){
   if(kept){kept.state='ready';kept.error=publicError(e);waiting=true;}   // still here: keeping it can be tried again
   const failedPhase=job.phase;stage('failed',{lastPhase:failedPhase,error:publicError(e)});console.log('Grab',id,'failed at',failedPhase+':',String(e?.message||e).slice(0,300));}
  finally{
   if(tmp)await fs.rm(tmp,{recursive:true,force:true}).catch(()=>{});
   if(!waiting)recentAttempts.unshift({requestNumber:id,phase:job.phase,quality:job.quality,error:job.error||null,...(done?{publishedNumber:done.requestNumber}:{}),updatedAt:job.updatedAt});if(recentAttempts.length>30)recentAttempts.pop();
   grabs.delete(id);busy=false;
  }
 }
 async function drain(){
  if(draining)return;draining=true;
  try{while(queue.length){if(busy){await sleep(3000);continue;}const c=getConfig();if(!c.enabled||!c.token)break;const n=queue.shift();await (typeof n==='string'?importGrab(c,n):importQueued(c,n));}}
  finally{draining=false;}
 }
 const enqueue=n=>{if(!queue.includes(n)&&!(busy&&job.requestNumber===n))queue.push(n);drain();return queue.indexOf(n)+1;};
 // After Render wakes from sleep, pick up in-app requests that are still missing.
 async function resume(){
  const c=getConfig();if(!c.enabled||!c.token||!c.owner||!c.readToken||!c.pass)return 0;
  await repairAlbums(c).catch(()=>console.log('Album repair skipped'));
  const remote=await readRemote(makeApi(c,false),{stream:c.stream,media:c.media,overflow:c.overflow,pass:c.pass,write:false});
  const have=new Set(remote.manifest.tracks.map(t=>Number(t.requestNumber)));let n=0;
  for(const r of remote.manifest.requests)if(r.discovery?.autoDownload&&r.versions?.length&&!have.has(Number(r.number))){enqueue(Number(r.number));n++;}
  return n;
 }
 // Soulseek copies published before Dec 17 2026 kept the file's own album tag (e.g. a DJ-pool label), so the
 // player's requested-playlist slot (matched by album) still showed them as missing. Relabel those tracks with
 // the requested album. Metadata only: the audio, hashes and request linkage are unchanged.
 async function repairAlbums(c){
  return withWriteLock(async()=>{
   const api=makeApi(c,true),remote=await readRemote(api,{stream:c.stream,media:c.media,overflow:c.overflow,pass:c.pass,write:true});
   const byNumber=new Map(remote.manifest.requests.map(r=>[Number(r.number),r]));let fixed=0;
   const tracks=remote.manifest.tracks.map(t=>{const r=byNumber.get(Number(t.requestNumber)),v=r?.discovery&&r.versions?.[0];if(!v?.album||(r.versions||[]).some(x=>x.album===t.album))return t;fixed++;return {...t,album:v.album};});
   if(!fixed)return 0;
   const result=await commitMeta(api,remote,{...remote.manifest,tracks});check(result.confirmed,'Catalogue change not confirmed');
   console.log('Relabelled',fixed,'Soulseek track(s) with the requested album');return fixed;
  });
 }
 async function probePublisher(c,remote){
  if(!c.token)return {configured:false,verified:false};
  if(writeTest)return writeTest;
  if(writeTestRunning)return {configured:true,verified:false,pending:true};
  writeTestRunning=true;
  try{
   const api=makeApi(c,true);await api.private(c.stream,true);
   const before=await api.head(c.stream);
   const {iv,data}=encrypt(remote.key,Buffer.from('Afterhours synthetic credential test; no recording'), 'afterhours-render-publisher-probe-v1');
   const bytes=Buffer.from(JSON.stringify({iv,ciphertext:data.toString('base64')}));
   const sha=await api.putBlob(c.stream,bytes),actual=await api.readBlob(c.stream,sha);
   check(actual.equals(bytes)&&await api.head(c.stream)===before,'Publisher probe integrity failure');
   return writeTest={configured:true,verified:true,catalogueUnchanged:true};
  } catch{return {configured:true,verified:false};} finally{writeTestRunning=false;}
 }

 const server=http.createServer(async(req,res)=>{
  const route=new URL(req.url,'http://localhost').pathname;
  const origin=req.headers.origin;
  if(route.startsWith('/v1/hear/')&&(req.method==='GET'||req.method==='HEAD'))return hear(req,res,route.slice(9));
  if(origin&&APP_ORIGINS.has(origin)&&route.startsWith('/v1/')){res.setHeader('Access-Control-Allow-Origin',origin);res.setHeader('Vary','Origin');}
  if(req.method==='OPTIONS'&&route.startsWith('/v1/')){
   if(!origin||!APP_ORIGINS.has(origin)){res.writeHead(403);return res.end();}
   res.writeHead(204,{'Access-Control-Allow-Methods':'POST','Access-Control-Allow-Headers':'Authorization, Content-Type, X-Afterhours-SHA256, X-Afterhours-License, X-Afterhours-Meta','Access-Control-Max-Age':'600'});return res.end();
  }
  if(route==='/healthz'&&req.method==='GET')return json(res,200,{ok:true,service:'afterhours-https-ingest',mode:getConfig().enabled?'publish-enabled':'validate-only'});
  if(route==='/'&&req.method==='GET'){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; form-action 'self'; frame-ancestors 'none'",'X-Content-Type-Options':'nosniff'});return res.end(await fs.readFile(path.join(here,'index.html')));}
  if(route==='/status'&&req.method==='GET'){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; form-action 'self'; frame-ancestors 'none'",'X-Content-Type-Options':'nosniff'});return res.end(await fs.readFile(path.join(here,'status.html')));}
  if(route==='/status.js'&&req.method==='GET'){res.writeHead(200,{'Content-Type':'application/javascript','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});return res.end(await fs.readFile(path.join(here,'status.js')));}
  if(route==='/ui.js'&&req.method==='GET'){res.writeHead(200,{'Content-Type':'application/javascript','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});return res.end(await fs.readFile(path.join(here,'ui.js')));}
  if(route==='/dashboard.css'&&req.method==='GET'){res.writeHead(200,{'Content-Type':'text/css','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});return res.end(await fs.readFile(path.join(here,'dashboard.css')));}
  if(route==='/style.css'&&req.method==='GET'){res.writeHead(200,{'Content-Type':'text/css','Cache-Control':'no-store'});return res.end(await fs.readFile(path.join(here,'style.css')));}
  if(!((route==='/v1/import'||route==='/v1/register'||route==='/v1/request'||route==='/v1/catalogue'||route==='/v1/soulseek-pilot'||route==='/v1/upload'||route==='/v1/preflight'||route==='/v1/status'||route==='/v1/warm'||route==='/v1/search'||route==='/v1/lyrics'||route==='/v1/chart'||route==='/v1/grab'||route==='/v1/keep'||route==='/v1/free'||route==='/v1/owned'||route==='/v1/owned-check')&&req.method==='POST'))return json(res,404,{error:'Not found'});
  const c=getConfig();if(!c.bearer||!safeEqual(req.headers.authorization,'Bearer '+c.bearer))return json(res,401,{error:'Unauthorized'});
  if(route==='/v1/warm')return json(res,200,{ok:true,soulseek:warm(c),busy,queue:[...queue]});
  if(route==='/v1/search'){
   if(!c.soulseekUser||!c.soulseekPass||!c.soulseekPeers?.size)return json(res,503,{error:'Soulseek login or approved peer source policy is missing'});
   let text='';try{text=searchWords((await readBody(req)).text);}catch{}
   if(text.replace(/\s/g,'').length<3||text.length>120)return json(res,422,{error:'Type 3 to 120 letters'});
   const s=searchText(c,text);return s?json(res,200,{state:s.state,items:listed(s).map(publicItem),...(s.soulseekDown?{soulseekDown:true}:{})}):json(res,429,{error:'Two searches are already running'});
  }
  if(route==='/v1/free'){
   // Creative Commons songs of up to four styles, most played first. Nothing is downloaded.
   let styles=[];try{const b=await readBody(req);styles=(Array.isArray(b.styles)?b.styles:[]).map(x=>String(x).toLowerCase().replace(/[^a-z0-9]/g,'')).filter(Boolean).slice(0,4);}catch{}
   if(!styles.length)return json(res,422,{error:'Name at least one style'});
   try{return json(res,200,{items:await freeStyles(styles)});}catch(e){return json(res,503,{error:publicError(e)});}
  }
  if(route==='/v1/lyrics'){
   // Songs that have these words in their lyrics. Nothing is downloaded, and the words are not logged.
   let text='';try{text=searchWords((await readBody(req)).text).slice(0,160);}catch{}
   if(text.split(' ').length<2||text.replace(/\s/g,'').length<6)return json(res,422,{error:'Type a few more words of the song'});
   try{return json(res,200,{items:await findLyrics(text)});}catch{return json(res,503,{error:'Lyrics search did not answer'});}
  }
  if(route==='/v1/chart'){
   // What a country plays most (charts.mjs).
   let country='';try{country=(await readBody(req)).country;}catch{}
   if(!isCountry(country))return json(res,422,{error:'Name a country by its two letters'});
   try{return json(res,200,{items:await findChart(country)});}catch{return json(res,503,{error:'The chart did not answer'});}
  }
  if(route==='/v1/status'){
   // User-initiated refresh; the live current-session poll never queries GitHub repeatedly.
   let worker=null,remoteError=false;
   if(req.headers['x-afterhours-refresh']==='1'){try{const api=makeApi(c,false),remote=await readRemote(api,{stream:c.stream,media:c.media,overflow:c.overflow,pass:c.pass,write:false});scan={tracks:remote.manifest.tracks.length,requests:remote.manifest.requests.length,flac:remote.manifest.tracks.filter(t=>t.quality==='FLAC').length,mp3:remote.manifest.tracks.filter(t=>t.quality==='MP3 320').length,checkedAt:new Date().toISOString()};labels=Object.fromEntries(remote.manifest.requests.map(x=>[String(x.number),{title:x.title,artist:x.artist}]));recentPublished=remote.manifest.tracks.slice(-12).reverse().map(t=>({requestNumber:t.requestNumber,title:t.title,artist:t.artist,quality:t.quality,bytes:t.bytes}));worker=await readWorkerProgress(api,remote);}catch{remoteError=true;}}
   return json(res,200,{job,busy,catalogue:scan,worker,remoteError,writeTest,publishingEnabled:c.enabled,recentAttempts:recentAttempts.map(a=>({...a,...labels[String(a.requestNumber)]})),activeRecording:labels[String(job.requestNumber)]||null,recentPublished,queue:[...queue],held:heldList()});
  }
  if(!c.owner||!c.readToken||!c.pass)return json(res,503,{error:'Vault read configuration missing'});
  if(route==='/v1/owned-check'){
   // Which of these files are already in the vault? Lets the player skip uploading them.
   try{const {hashes}=await readBody(req);if(!Array.isArray(hashes)||hashes.length>400)return json(res,422,{error:'Send up to 400 checksums'});const remote=await readRemote(makeApi(c,false),{stream:c.stream,media:c.media,overflow:c.overflow,pass:c.pass,write:false}),known=new Set(remote.manifest.tracks.flatMap(t=>[t.sourceSha,t.sha256]));return json(res,200,{have:hashes.filter(h=>typeof h==='string'&&known.has(h)),publishingEnabled:c.enabled&&!!c.token});}catch{return json(res,422,{error:'Unable to read private catalogue'});}
  }
  if(route==='/v1/owned'){
   if(!c.enabled||!c.token){req.resume();return json(res,409,{error:'Cloud publishing disabled'});}
   if(receiving>=2){req.resume();return json(res,429,{error:'Two files are already uploading; retry shortly'});}
   try{return json(res,200,await importOwned(c,req));}catch(e){req.resume();console.log('Owned file import failed:',String(e?.message||e).slice(0,200));return json(res,422,{error:publicError(e)});}
  }
  if(route==='/v1/register'){
   if(!c.enabled||!c.token)return json(res,409,{error:'Cloud publishing disabled'});
   if(busy)return json(res,409,{error:'Another import is running; retry when it completes'});
   busy=true;try{const body=await readBody(req);const api=makeApi(c,true),remote=await readRemote(api,{stream:c.stream,media:c.media,overflow:c.overflow,pass:c.pass,write:true}),r=registerDiscovery(remote.manifest,body);if(!r.existing){const result=await commitMeta(api,remote,r.manifest);check(result.confirmed,'Catalogue change not confirmed');}return json(res,200,{ok:true,requestNumber:r.number,existing:r.existing});}catch(e){return json(res,422,{error:String(e.message||'Could not register recording').slice(0,180)});}finally{busy=false;}
  }
  if(route==='/v1/request'){
   // One call from the player: register the exact authorized recording, then queue its download.
   if(!c.enabled||!c.token)return json(res,409,{error:'Cloud publishing disabled'});
   if(!c.soulseekUser||!c.soulseekPass||!c.soulseekPeers?.size)return json(res,503,{error:'Soulseek login or approved peer source policy is missing'});
   try{
    const body=await readBody(req);
    const r=await withWriteLock(async()=>{
     const api=makeApi(c,true),remote=await readRemote(api,{stream:c.stream,media:c.media,overflow:c.overflow,pass:c.pass,write:true}),reg=registerDiscovery(remote.manifest,body);
     const inLibrary=remote.manifest.tracks.some(t=>Number(t.requestNumber)===reg.number);
     const entry=reg.manifest.requests.find(x=>Number(x.number)===reg.number);
     // Older requests (made before in-app requests existed) have no discovery record; the app's request carries
     // the same validated authorization, so record it and flag the request for auto-download (and resume).
     if(!inLibrary&&entry&&(!reg.existing||!entry.discovery?.autoDownload)){
      const authorized={id:body.recordingId+':'+body.releaseId,recordingId:body.recordingId,releaseId:body.releaseId,licenseBasis:body.licenseBasis,authorizedAt:Number.isFinite(body.updatedAt)?body.updatedAt:Date.now()};
      const manifest={...reg.manifest,requests:reg.manifest.requests.map(x=>Number(x.number)===reg.number?{...x,discovery:{...(x.discovery||authorized),autoDownload:true}}:x)};
      const result=await commitMeta(api,remote,manifest);check(result.confirmed,'Catalogue change not confirmed');
     }
     if(entry)labels[String(reg.number)]={title:entry.title,artist:entry.artist};
     return {...reg,inLibrary};
    });
    if(r.inLibrary)return json(res,200,{status:'in_library',requestNumber:r.number});
    warm(c);const position=enqueue(r.number);
    return json(res,202,{status:busy&&job.requestNumber===r.number?'downloading':'queued',requestNumber:r.number,position});
   }catch(e){return json(res,422,{error:publicError(e)});}
  }
  if(route==='/v1/grab'){
   // One song from the search list, or one no exact recording was found for: queued behind the others.
   if(!c.enabled||!c.token)return json(res,409,{error:'Cloud publishing disabled'});
   let item;try{item=parseGrab(await readBody(req));}catch(e){return json(res,422,{error:publicError(e)});}
   if(!item.free&&(!c.soulseekUser||!c.soulseekPass||!c.soulseekPeers?.size))return json(res,503,{error:'Soulseek login or approved peer source policy is missing'});
   const had=recentAttempts.find(a=>a.requestNumber===item.id);if(had?.phase==='published')return json(res,200,{status:'in_library',requestNumber:item.id,publishedNumber:had.publishedNumber});
   if(held.has(item.id)&&held.get(item.id).state!=='kept')return json(res,202,{status:'waiting',requestNumber:item.id});
   if(!grabs.has(item.id)){
    if(grabs.size>=200)return json(res,429,{error:'Two hundred songs are already waiting'});
    const s=searches.get(item.text.toLowerCase());grabs.set(item.id,{item,sources:s?findGroup(item.origin?s.open.filter(g=>g.origin===item.origin):s.soulseek,item)?.sources:refused.get(item.id)?.sources||null,tried:refused.get(item.id)?.tried||new Set()});labels[item.id]={title:item.title,artist:item.artist};
   }
   if(!item.origin)warm(c);const position=enqueue(item.id);
   return json(res,202,{status:busy&&job.requestNumber===item.id?'downloading':'queued',requestNumber:item.id,position});
  }
  if(route==='/v1/keep'){
   // The answer after listening. keep: it is stored now, before whatever is still waiting. Otherwise it is deleted, and asking again brings another copy.
   if(!c.enabled||!c.token)return json(res,409,{error:'Cloud publishing disabled'});
   let b;try{b=await readBody(req);check(typeof b?.requestNumber==='string'&&typeof b.keep==='boolean','Recording must be named');}catch(e){return json(res,422,{error:publicError(e)});}
   const id=b.requestNumber,h=held.get(id);if(!h)return json(res,410,{error:'This song is no longer waiting. Get it again'});
   if(b.keep){if(h.state==='ready'){h.state='keeping';h.error='';grabs.set(id,{item:h.item,kept:h});if(!queue.includes(id))queue.unshift(id);drain();}return json(res,202,{status:'keeping',requestNumber:id});}
   if(h.state!=='ready')return json(res,409,{error:'This song is already being stored'});
   const tried=new Set(h.tried);tried.add(h.prepared.sourceSha);if(h.size)tried.add(h.size);
   refused.delete(id);refused.set(id,{sources:h.sources,tried});if(refused.size>100)refused.delete(refused.keys().next().value);
   await letGo(id,h);return json(res,200,{status:'turned_down',requestNumber:id});
  }
  if(route==='/v1/catalogue'){try{const api=makeApi(c,false),remote=await readRemote(api,{stream:c.stream,media:c.media,overflow:c.overflow,pass:c.pass,write:false});const available=new Set(remote.manifest.tracks.map(t=>Number(t.requestNumber)));const missing=remote.manifest.requests.filter(r=>!available.has(Number(r.number))).map(r=>({number:Number(r.number),title:r.title,artist:r.artist,album:r.versions?.[0]?.album||'',eligible:!!r.versions?.length}));return json(res,200,{available:remote.manifest.tracks.length,requested:remote.manifest.requests.length,missing,publishingEnabled:c.enabled,soulseekConfigured:!!(c.soulseekUser&&c.soulseekPass&&c.soulseekPeers?.size)});}catch{return json(res,422,{error:'Unable to read private catalogue'});}}
  if(route==='/v1/preflight'){try{const remote=await readRemote(makeApi(c,false),{stream:c.stream,media:c.media,overflow:c.overflow,pass:c.pass,write:false});scan={tracks:remote.manifest.tracks.length,requests:remote.manifest.requests.length,checkedAt:new Date().toISOString()};const publisher=await probePublisher(c,remote);soulseekProbe ||= await probeSoulseek();return json(res,200,{ok:true,...scan,vaults:remote.used===undefined?undefined:vaultUsage(remote),writeConfigured:!!c.token,publisher,soulseek:soulseekProbe,publishingEnabled:c.enabled});}catch{return json(res,422,{error:'Unable to authenticate or verify the private vaults'});}}
  const fileUpload=route==='/v1/upload',pilot=route==='/v1/soulseek-pilot';
  if(pilot&&(!c.soulseekUser||!c.soulseekPass||!c.soulseekPeers?.size))return json(res,503,{error:'Soulseek login or approved peer source policy is missing'});
  if(!fileUpload&&!pilot&&!c.allowed.size)return json(res,503,{error:'Approved source host missing'});
  if(busy)return json(res,409,{error:'Another import is running; retry when it completes'});
  busy=true;job={phase:'validating request',requestNumber:null,bytes:null,quality:null,updatedAt:new Date().toISOString()};let tmp=null;
  try{
   const body=fileUpload?{requestNumber:Number(req.headers['x-afterhours-request-number']),expectedSha256:req.headers['x-afterhours-sha256'],licenseConfirmed:req.headers['x-afterhours-license']==='authorized',licenseBasis:'authorized_file_upload_and_private_storage',publish:req.headers['x-afterhours-publish']==='true'}:await readBody(req);stage('matching catalogue',{requestNumber:Number.isSafeInteger(body.requestNumber)?body.requestNumber:null});check(typeof body.publish==='boolean','Set publish explicitly');
   if(body.publish&&(!c.enabled||!c.token))return json(res,409,{error:'Publishing disabled: this prototype has not been given single-writer ownership'});
   const api=makeApi(c,body.publish),opts={stream:c.stream,media:c.media,overflow:c.overflow,pass:c.pass,write:body.publish},remote=await readRemote(api,opts);
   let r,file,bytes,candidate;
   if(pilot){
    check(body.licenseConfirmed===true&&body.licenseBasis==='authorized_soulseek_download_and_private_storage','Confirm permission for this exact source and private storage');
    const request=remote.manifest.requests.find(x=>Number(x.number)===Number(body.requestNumber));if(request)labels[String(request.number)]={title:request.title,artist:request.artist};
    check(request?.versions?.length&&!remote.manifest.tracks.some(t=>Number(t.requestNumber)===Number(request.number)),'Recording must be in the approved exact-request catalogue and not already integrated');
    tmp=await fs.mkdtemp(path.join(os.tmpdir(),'afterhours-render-'));const outcome=await runSoulseekPilot({request,tmp,stage,username:c.soulseekUser,password:c.soulseekPass,peers:c.soulseekPeers});
    r={sha:outcome.sha,request};({file,bytes,candidate}=outcome);
   }else{
    r=validateRequest(body,remote.manifest,c.allowed,fileUpload);
    if(r.already){stage('already published');return json(res,200,{status:'already_published',requestNumber:body.requestNumber});}
    tmp=await fs.mkdtemp(path.join(os.tmpdir(),'afterhours-render-'));file=path.join(tmp,'source.audio');
    stage(fileUpload?'receiving authorized file':'downloading');bytes=fileUpload?await receiveExact(req,file,r.sha,{limit:limits.maxBytes}):await fetchAudio(r.url,file,r.sha,{limit:limits.maxBytes});stage('verifying audio',{bytes});candidate=await verify(file,r.request,r.sha);
   }
   stage('verified',{quality:candidate.quality});
   if(!body.publish){await fs.rm(tmp,{recursive:true,force:true});tmp=null;return json(res,200,{status:'verified_only',requestNumber:body.requestNumber,quality:candidate.quality,bytes,sha256:r.sha,message:'Exact audio verified. No cloud write was made.'});}
   const result=await publishVerified(api,opts,candidate,file,bytes);await fs.rm(tmp,{recursive:true,force:true});tmp=null;
   scan={tracks:result.uploadedTracks,requests:remote.manifest.requests.length,flac:result.manifest?.tracks?.filter(x=>x.quality==='FLAC').length,mp3:result.manifest?.tracks?.filter(x=>x.quality==='MP3 320').length,checkedAt:new Date().toISOString()};recentPublished=[{requestNumber:body.requestNumber,...labels[String(body.requestNumber)],quality:result.track.quality,bytes:result.track.bytes},...recentPublished.filter(x=>Number(x.requestNumber)!==Number(body.requestNumber))].slice(0,12);stage('published',{quality:result.track.quality,bytes:result.track.bytes});
   return json(res,200,{status:'published',requestNumber:body.requestNumber,quality:result.track.quality,bytes:result.track.bytes,commit:result.commit,uploadedTracks:result.uploadedTracks});
  }catch(e){if(tmp){await fs.rm(tmp,{recursive:true,force:true}).catch(()=>{});tmp=null;}const failedPhase=job.phase;const known=['Expected source SHA-256','Album, artist, title or recording duration','Source host is not','Recording must be in','Source SHA-256 differs','Only genuine FLAC','Source must return','Source exceeds','Existing lossless','Confirm permission','Source resolves','Source transfer','Monthly prototype import budget','Concurrent update','GitHub ','Invalid source URL','Only ordinary HTTPS','Recording must','Source changed','Unapproved source quality','Private vault capacity','Soulseek pilot','Soulseek client','Soulseek transfer','Soulseek search','Soulseek completed','No exact authorized','No authorized'];const msg=String(e?.message||'');const error=known.some(prefix=>msg.startsWith(prefix))?msg.slice(0,200):'Import could not be verified. No unverified recording was published.';stage('failed',{lastPhase:failedPhase,error,...(e.recordingMismatch?{recordingMismatch:e.recordingMismatch}:{})});return json(res,422,{error,...(e.recordingMismatch?{recordingMismatch:e.recordingMismatch}:{})});}
  finally{if(tmp)await fs.rm(tmp,{recursive:true,force:true}).catch(()=>{});if(job.requestNumber){recentAttempts.unshift({requestNumber:job.requestNumber,phase:job.phase,quality:job.quality,error:job.error||null,updatedAt:job.updatedAt});if(recentAttempts.length>30)recentAttempts.pop();}busy=false;}
 });
 server.resume=resume;
 return server;
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const server=createServer();server.listen(Number(process.env.PORT||10000),'0.0.0.0',()=>console.log('Afterhours HTTPS importer listening (configuration details withheld)'));
 setTimeout(()=>server.resume().then(n=>{if(n)console.log('Resumed in-app requests:',n);},()=>console.log('Resume skipped: vault unavailable')),3000);
}
