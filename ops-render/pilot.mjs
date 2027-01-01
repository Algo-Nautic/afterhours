// A single on-demand, bounded Soulseek experiment. Never exposes the slskd API or shares any user music.
import {spawn} from 'node:child_process';
import {mkdirSync} from 'node:fs';
import os from 'node:os';
import {randomBytes} from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import {hashFile} from '../ops-lite/publisher.mjs';
import {validateAudio,coreTitle,creditedArtists} from './core.mjs';
import {prepareOwned,readTags} from './owned.mjs';
const check=(value,message)=>{if(!value)throw Error(message);};
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const norm=s=>String(s||'').normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
const maximum=200*1024*1024, base='http://127.0.0.1:5030/api/v0';
const artistKey=s=>norm(String(s||'').replace(/%/g,' percent ').replace(/&/g,' and '));
const markers=s=>new Set((String(s||'').toLowerCase().match(/\b(?:live|remix|karaoke|cover|instrumental|acoustic|sped up|slowed|nightcore|8d)\b/g)||[]));
const sameMarkers=(a,b)=>{const x=markers(a),y=markers(b);return [...x].every(m=>y.has(m))&&[...y].every(m=>x.has(m));};
// A transfer that has not started (queued remotely, peer unreachable) or stopped moving is abandoned for the next candidate.
const START_GRACE=30000,STALL=60000,BUDGET=540000,IDLE=20*60*1000,BATCH=3,MAX_CANDIDATES=24,PATIENT=240000;
// slskd stops at 100 answers unless told otherwise, which hides most copies of a well-known song.
const LIMITS={responseLimit:250,fileLimit:10000};
// The short search that runs before the full one: it ends at 30 answers or after three seconds, so the first songs are there early.
const QUICK={wait:3000,pollMs:300,limits:{responseLimit:30,fileLimit:1000}};
const LOSSLESS={flac:'FLAC',wav:'WAV',aif:'AIFF',aiff:'AIFF',ape:'APE',wv:'WavPack',tta:'TTA',alac:'ALAC'},LOSSY={mp3:'MP3',m4a:'AAC',aac:'AAC',ogg:'OGG',oga:'OGG',opus:'Opus',wma:'WMA',mpc:'Musepack',mp2:'MP2'};
// What a shared file is, from its name and what its peer reports. quality: 2 lossless, 1 MP3 320, 0 any other audio; null: not audio.
export function formatOf(file){
 const ext=/\.([a-z0-9]{2,4})$/i.exec(String(file.filename||''))?.[1].toLowerCase(),kbps=Number(file.bitRate||file.bitrate||0);
 if(ext==='m4a'&&kbps>500)return {label:'ALAC',quality:2};
 if(Object.hasOwn(LOSSLESS,ext||''))return {label:LOSSLESS[ext],quality:2};
 if(!Object.hasOwn(LOSSY,ext||''))return null;
 return {label:LOSSY[ext]+(kbps>=318&&ext==='mp3'?' 320':kbps?' '+kbps:''),quality:ext==='mp3'&&kbps>=318?1:0};
}
const usable=file=>{const size=Number(file.size);return Number.isSafeInteger(size)&&size>0&&size<=maximum;};
// FLAC and MP3 320 before any other format. Then a free upload slot matters most: a queued peer may not start for hours.
const byBest=(a,b)=>Number(b.quality>0)-Number(a.quality>0)||Number(b.free)-Number(a.free)||Number(b.timed)-Number(a.timed)||b.quality-a.quality||Number(!!b.albumMatch)-Number(!!a.albumMatch)||a.queue-b.queue||b.speed-a.speed;
const source=(response,file,quality)=>({username:response.username,filename:String(file.filename),size:Number(file.size),quality,timed:Number(file.length)>0,free:!!response.hasFreeUploadSlot,queue:Number(response.queueLength||0),speed:Number(response.uploadSpeed||0)});
export function eligibleCandidates(request,responses,peers,stats={}){
 const items=[];Object.assign(stats,{peers:0,files:0,format:0,name:0,version:0,duration:0});
 for(const response of Array.isArray(responses)?responses:[]){
  if(!peers.has(String(response.username||'').toLowerCase())&&!peers.has('any_licensed_peer'))continue;
  stats.peers++;
  for(const file of response.files||[]){stats.files++;
   const fileName=String(file.filename||'');if(!usable(file))continue;
   const candidate=norm(fileName),format=formatOf(file);if(!format){stats.format++;continue;}
   // The path must name the title and artist, and carry no different-version marker. Many peers do not report
   // a length: those stay eligible (ranked lower) because ffprobe checks the real duration after download.
   const length=Number(file.length),hasLength=Number.isFinite(length)&&length>0;
   const named=request.versions.filter(v=>{const t=norm(coreTitle(v.title||request.title)),who=v.artist||request.artist;return t&&candidate.includes(t)&&[who,...creditedArtists(who)].some(x=>artistKey(x).length>1&&candidate.includes(artistKey(x)));});
   if(!named.length){stats.name++;continue;}
   const versioned=named.filter(v=>sameMarkers((v.title||request.title)+' '+(v.album||''),fileName));
   if(!versioned.length){stats.version++;continue;}
   const match=versioned.find(v=>!hasLength||!Number(v.duration)||Math.abs(length-Number(v.duration))<=3);
   if(!match){stats.duration++;continue;}
   items.push({...source(response,file,format.quality),albumMatch:request.versions.some(v=>norm(v.album)&&candidate.includes(norm(v.album)))});
  }
 }
 return items.sort(byBest);
}
async function walk(dir){let items=[];for(const entry of await fs.readdir(dir,{withFileTypes:true}).catch(()=>[])){const p=path.join(dir,entry.name);if(entry.isDirectory())items.push(...await walk(p));else if(entry.isFile())items.push(p);}return items;}
const baseName=f=>String(f).replaceAll('\\','/').split('/').at(-1);
// One warm slskd process is shared by every job; it exits after IDLE ms with no job or warm request. Starting it again and
// logging in takes most of a minute on Render, which itself sleeps after 15 quiet minutes, so it stays at least as long as that.
let client=null,closing=Promise.resolve();
async function stopClient(c){
 if(client===c)client=null;clearTimeout(c.idle);
 closing=closing.then(async()=>{if(c.proc&&!c.exited){c.proc.kill('SIGTERM');for(let i=0;i<20&&!c.exited;i++)await sleep(100);if(!c.exited)c.proc.kill('SIGKILL');}await fs.rm(c.dir,{recursive:true,force:true}).catch(()=>{});});
 return closing;
}
const touch=c=>{clearTimeout(c.idle);c.idle=setTimeout(()=>{if(c.jobs>0)touch(c);else stopClient(c);},IDLE);c.idle.unref?.();};
async function rawApi(c,route,method='GET',body){check(!c.exited,'Soulseek client exited');const r=await fetch(base+route,{method,headers:{'X-API-Key':c.apiKey,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{}),redirect:'error',signal:AbortSignal.timeout(20000)});check(r.ok,'Soulseek client API request failed');const text=await r.text();return text?JSON.parse(text):null;}
async function pollUntil(c,fn,until,ms=1500){while(Date.now()<until&&!c.exited){const value=await fn().catch(()=>null);if(value)return value;await sleep(ms);}throw Error('Soulseek pilot timed out');}
const loggedIn=c=>rawApi(c,'/application').then(x=>x?.server?.isLoggedIn===true);
function startClient({username,password,binary='/slskd/slskd'}){
 const dir=path.join(os.tmpdir(),'afterhours-slskd-'+randomBytes(6).toString('hex')),app=path.join(dir,'client'),downloads=path.join(dir,'downloads'),incomplete=path.join(dir,'incomplete'),emptyShare=path.join(dir,'empty-share'),home=path.join(dir,'home');
 for(const p of [app,downloads,incomplete,emptyShare,home])mkdirSync(p,{recursive:true,mode:0o700});
 const apiKey=randomBytes(32).toString('hex'),c={dir,downloads,apiKey,username,exited:false,jobs:0,proc:null,idle:null,ready:null};
 const env={PATH:'/usr/local/bin:/usr/bin:/bin',HOME:home,TMPDIR:dir,DOTNET_EnableDiagnostics:'0',DOTNET_BUNDLE_EXTRACT_BASE_DIR:path.join(dir,'.net'),DOTNET_gcServer:'0',DOTNET_GCHeapHardLimit:'0x10000000',DOTNET_GCConserveMemory:'9',APP_DIR:app,SLSKD_APP_DIR:app,SLSKD_SLSK_USERNAME:username,SLSKD_SLSK_PASSWORD:password,SLSKD_HTTP_IP_ADDRESS:'127.0.0.1',SLSKD_HTTPS_IP_ADDRESS:'127.0.0.1',SLSKD_HTTP_PORT:'5030',SLSKD_HTTPS_PORT:'5031',SLSKD_SLSK_LISTEN_PORT:'50300',SLSKD_DOWNLOADS_DIR:downloads,SLSKD_INCOMPLETE_DIR:incomplete,SLSKD_SHARED_DIR:emptyShare,SLSKD_REMOTE_CONFIGURATION:'false',SLSKD_NO_DISK_LOGGER:'true',SLSKD_API_KEY:apiKey};
 c.ready=(async()=>{
  await closing;
  c.proc=spawn(binary,['--app-dir',app],{env,cwd:app,stdio:'ignore'});c.proc.on('exit',()=>{c.exited=true;if(client===c){client=null;clearTimeout(c.idle);}});c.proc.on('error',()=>{c.exited=true;});
  await pollUntil(c,()=>loggedIn(c),Date.now()+60000);
 })();
 c.ready.catch(()=>{if(client===c)stopClient(c);});
 return c;
}
async function ensureClient(o){
 if(client&&(client.exited||client.username!==o.username))stopClient(client);
 if(!client)client=startClient(o);
 const c=client;touch(c);
 try{await c.ready;}catch{await stopClient(c);throw Error('Soulseek client did not start or log in');}
 // A client that lost its Soulseek login is restarted rather than reused.
 if(!await loggedIn(c).catch(()=>false)&&!await pollUntil(c,()=>loggedIn(c),Date.now()+20000).catch(()=>false)){await stopClient(c);throw Error('Soulseek client is not logged in');}
 return c;
}
// Start (or keep alive) the shared client ahead of the first job. Never rejects.
export function warmSoulseek({username,password,binary}={}){
 if(!username||!password)return Promise.resolve(false);
 return ensureClient({username,password,binary}).then(()=>true,()=>false);
}
export const soulseekClientState=()=>!client||client.exited?'cold':'warm';
// ---------- free-text search: what is on Soulseek for these words, without downloading anything ----------
const VERSION=/\b(?:live|remix|mix|edit|version|acoustic|unplugged|instrumental|karaoke|cover|remaster(?:ed)?|sped up|slowed|demo)\b/i;
// "Artist\Album\03 - Song - Live.flac" -> {title:'Song (Live)', artist:'Artist', album:'Album'}. Peers name files freely, so this is a good guess.
export function describeFile(filename){
 const seg=String(filename||'').split(/[\\/]+/).filter(Boolean),clean=s=>String(s||'').replace(/_/g,' ').replace(/\s+/g,' ').trim();
 const name=clean(clean(seg.at(-1)).replace(/\.[a-z0-9]{2,4}$/i,'').replace(/^(?:\d{1,2}-)?(?:0\d(?=\D)|\d{1,3}(?=\s*[-.)]))\s*[-.)]?\s*/,''));
 const parts=name.split(/\s+-\s+/).map(clean).filter(p=>p&&!/^\d{1,3}\.?$/.test(p));
 if(parts.length>1&&VERSION.test(parts.at(-1))&&(parts.length>2||!VERSION.test(parts[0]))){const v=parts.pop();parts.push(parts.pop()+' ('+v+')');}
 return {title:parts.at(-1)||name,artist:parts.length>1?parts[0]:seg.length>3?clean(seg.at(-3)):'',album:seg.length>1?clean(seg.at(-2)):''};
}
// The same recording shared by many peers is one line. Any audio format is listed. `sources` stays on the server: peers are counted, never named.
export function groupSources(responses,peers,limit=200){
 const groups=[],byKey=new Map();
 for(const r of Array.isArray(responses)?responses:[]){
  const user=String(r.username||'').toLowerCase();if(!peers.has(user)&&!peers.has('any_licensed_peer'))continue;
  for(const file of r.files||[]){
   const filename=String(file.filename||''),format=usable(file)&&formatOf(file);if(!format)continue;
   const d=describeFile(filename),duration=Number(file.length)>0?Math.round(Number(file.length)):null,key=norm(d.title)+'|'+artistKey(d.artist);if(!norm(d.title))continue;
   if(!byKey.has(key))byKey.set(key,[]);const same=byKey.get(key);
   let g=same.find(g=>(g.duration===duration||g.duration&&duration&&Math.abs(g.duration-duration)<=3)&&sameMarkers(g.title+' '+g.album,d.title+' '+d.album));
   if(!g){g={key,...d,duration,format:format.label,quality:format.quality,users:new Set(),sources:[],path:filename.split(/[\\/]+/).slice(-3).join('/').slice(0,300)};same.push(g);groups.push(g);}
   g.users.add(user);g.sources.push(source(r,file,format.quality));if(format.quality>g.quality)Object.assign(g,{quality:format.quality,format:format.label});
  }
 }
 // A copy whose length is not reported adds nothing when the same song is listed with its length.
 return groups.filter(g=>g.duration||!byKey.get(g.key).some(x=>x.duration)).sort((a,b)=>b.users.size-a.users.size||b.quality-a.quality).slice(0,limit)
  .map(g=>({...g,title:g.title.slice(0,200),artist:g.artist.slice(0,200),album:g.album.slice(0,200),sources:g.sources.sort(byBest).slice(0,MAX_CANDIDATES)}));
}
export const publicItem=({title,artist,album,duration,format,quality,path:p,users,peers,origin,stream})=>({title,artist,album,duration,format,flac:format==='FLAC',peers:users?users.size:peers||1,path:p,...(origin?{origin}:{}),...(stream?{stream}:{}),...(quality===undefined?{}:{quality})});
export const groupFiles=(responses,peers,limit)=>groupSources(responses,peers,limit).map(publicItem);
// The line that was tapped, in a fresh or remembered result.
export function findGroup(groups,item){
 const key=norm(item.title)+'|'+artistKey(item.artist),off=g=>item.duration&&g.duration?Math.abs(g.duration-item.duration):0;
 return groups.filter(g=>g.key===key&&off(g)<=3&&sameMarkers(g.title+' '+g.album,item.title+' '+item.album)).sort((a,b)=>off(a)-off(b))[0]||null;
}
// slskd keeps what a search has found to itself until the search has ended (endedAt). So: let it run, end it, and only
// then read it. Reading earlier gives an empty list, and deleting a running search throws everything away.
export async function collectResponses({api,text,wait=15000,settle=15000,pollMs=700,limits=LIMITS,nap=sleep,now=Date.now}){
 let s=null;
 // Only one search may be starting at any moment; another one is refused and may ask again.
 for(let i=0;!s;i++){try{s=await api('/searches','POST',{searchText:text,searchTimeout:8000,...limits});}catch(e){if(i>=4)throw e;await nap(700);}}
 check(typeof s.id==='string','Soulseek search was not started');
 const p='/searches/'+encodeURIComponent(s.id),t0=now();let ended=false,stopped=0;
 try{
  while(!ended){
   ended=!!(await api(p).catch(()=>null))?.endedAt;if(ended)break;
   if(!stopped&&now()-t0>=wait){stopped=now();await api(p,'PUT').catch(()=>{});}
   if(stopped&&now()-stopped>settle)throw Error('Soulseek search did not finish');
   await nap(pollMs);
  }
  const found=await api(p+'/responses').catch(()=>api(p+'/responses'));check(Array.isArray(found),'Soulseek search could not be read');return found;
 }finally{if(!ended)await api(p,'PUT').catch(()=>{});api(p,'DELETE').catch(()=>{});}
}
// The full result, in the order of what was shown first: a song keeps its place and its
// name and length, by which the player knows it when Get was tapped early; new ones come after it.
export function keepPlaces(first,full){
 const left=new Set(full),kept=first.map(g=>{const now=findGroup([...left],g);if(now)left.delete(now);return now?{...now,title:g.title,artist:g.artist,album:g.album,duration:g.duration}:g;});
 return [...kept,...left];
}
// Two searches for the same words: a short one, shown while the full one is still collecting. One after the other, because
// Render's free processor is so small that side by side they slow each other down.
export async function searchGroups({api,text,peers,onGroups=()=>{},collect=collectResponses}){
 let first=[];
 try{first=groupSources(await collect({api,text,...QUICK}),peers);if(first.length)onGroups(first);}catch{}
 try{return keepPlaces(first,groupSources(await collect({api,text}),peers));}
 catch(e){if(first.length)return first;throw e;}
}
// Peers' file names often have no accents or apostrophes, and Soulseek compares words literally.
export const plainWords=s=>/\p{Script=Latin}/u.test(s)?s.normalize('NFKD').replace(/\p{M}/gu,'').replace(/'/g,' ').replace(/\s+/g,' ').trim():s;
export async function searchSoulseek({text,username,password,peers,onGroups,binary='/slskd/slskd'}){
 const c=await ensureClient({username,password,binary});c.jobs++;touch(c);
 try{let groups=[];for(const words of new Set([text,plainWords(text)])){groups=await searchGroups({api:(...a)=>rawApi(c,...a),text:words,peers,onGroups});if(groups.length)break;}return groups;}
 finally{c.jobs--;touch(c);}
}
// Races up to batch.length candidate transfers. The first to finish AND pass finish() wins; the rest are cancelled.
export async function raceTransfers({api,batch,deadline,finish,stage=()=>{},nap=sleep,startGrace=START_GRACE,stall=STALL,pollMs=2500}){
 let done=false,wake;const stop=new Promise(r=>wake=r),paths=[],pct=new Map(),wait=ms=>Promise.race([nap(ms),stop]);
 const lane=async(best,i)=>{
  const tb='/transfers/downloads/'+encodeURIComponent(best.username),response=await api(tb,'POST',[{filename:best.filename,size:best.size}]);
  const transfer=response?.enqueued?.[0];check(transfer?.id,'Soulseek transfer was not enqueued');const tp=tb+'/'+encodeURIComponent(transfer.id);paths[i]=tp;
  const began=Date.now();let lastBytes=-1,movedAt=Date.now(),success=false;
  while(Date.now()<deadline&&!done){
   const t=await api(tp),state=String(t?.state||'').toLowerCase(),got=Number(t?.bytesTransferred||0);
   pct.set(i,Math.max(0,Math.min(100,Number(t.percentComplete||0))));stage('downloading Soulseek recording',{transferPercent:Math.max(...pct.values())});
   if(state.includes('succeeded')){success=true;break;}
   if(/errored|cancell?ed|rejected|aborted|timed.?out|failed/.test(state))throw Error('Soulseek transfer failed ('+state.slice(0,40)+')');
   if(got!==lastBytes){lastBytes=got;movedAt=Date.now();}
   if(got===0&&Date.now()-began>startGrace)throw Error('Soulseek transfer did not start (peer busy or unreachable)');
   if(got>0&&Date.now()-movedAt>stall)throw Error('Soulseek transfer stalled');
   await wait(pollMs);
  }
  check(success||done,'Soulseek transfer did not finish within the pilot time budget');
  check(success,'Soulseek transfer was cancelled');
  stage('checking exact recording');return finish(best);
 };
 let lastError,won=-1;
 try{
  return await new Promise((resolve,reject)=>{let left=batch.length;
   batch.forEach((best,i)=>lane(best,i).then(v=>{if(won<0){won=i;done=true;wake();resolve(v);}},e=>{if(!done&&(!lastError?.recordingMismatch||e.recordingMismatch))lastError=e;if(--left===0&&won<0)reject(lastError||Error('Soulseek transfer failed'));}));
  });
 }finally{done=true;wake();await Promise.all(paths.map((p,i)=>i!==won&&p?api(p,'DELETE').catch(()=>{}):null));}
}
// Runs work(c, api, used) on the shared client within the time budget, and tidies up what it transferred.
async function withClient({username,password,peers,binary,stage},work){
 check(username&&password&&peers.size,'Soulseek pilot credentials or approved peer allowlist missing');
 const deadline=Date.now()+BUDGET;
 if(soulseekClientState()==='cold')stage('starting isolated Soulseek client');
 const c=await ensureClient({username,password,binary});c.jobs++;touch(c);
 const api=(route,method,body)=>{check(Date.now()<deadline,'Soulseek pilot time budget exhausted');return rawApi(c,route,method,body);},used=[];
 try{return await work({c,api,used,deadline});}
 finally{
  c.jobs--;touch(c);
  // Remove this job's transfer records and any leftover files so the warm client's disk and list stay small.
  if(used.length)rawApi(c,'/transfers/downloads/all/completed','DELETE').catch(()=>{});
  const names=new Set(used.map(x=>baseName(x.filename)));
  for(const f of await walk(c.downloads))if(names.has(path.basename(f)))await fs.unlink(f).catch(()=>{});
 }
}
// Tries the candidates in small batches until one arrives and accept(file, hash, best) is satisfied with it.
async function fetchBest({c,api,used,deadline},{candidates,tmp,stage,accept}){
 // Locate the finished file by basename+size, move it into the job's tmp (the server deletes tmp), then verify it.
 const finish=async best=>{
  const name=baseName(best.filename),matches=[];for(const f of await walk(c.downloads)){if(path.basename(f)!==name)continue;const st=await fs.stat(f).catch(()=>null);if(st?.size===best.size)matches.push({f,t:st.mtimeMs});}
  check(matches.length>0,'Soulseek completed file could not be located unambiguously');
  const src=matches.sort((a,b)=>b.t-a.t)[0].f,file=path.join(tmp,randomBytes(6).toString('hex')+path.extname(name));
  await fs.copyFile(src,file);await fs.unlink(src).catch(()=>{});
  try{return await accept(file,await hashFile(file),best);}catch(e){await fs.unlink(file).catch(()=>{});throw e;}
 };
 const rest=candidates.slice(0,MAX_CANDIDATES);let lastError;
 while(rest.length&&Date.now()<deadline-15000){
  const batch=[];for(let i=0;i<rest.length&&batch.length<BATCH;){if(batch.some(b=>b.username===rest[i].username))i++;else batch.push(...rest.splice(i,1));}
  used.push(...batch);stage('queueing authorized peer transfer',{quality:batch[0].quality===2?'FLAC':batch[0].quality===1?'MP3 320':'other',bytes:batch[0].size});
  // Nobody left to try after these: wait in their queues instead of giving up after half a minute.
  try{return await raceTransfers({api,batch,deadline,finish,stage,startGrace:rest.length?START_GRACE:PATIENT});}
  catch(e){if(!lastError?.recordingMismatch||e.recordingMismatch)lastError=e;stage('trying another candidate');}
 }
 throw lastError||Error('Soulseek pilot time budget exhausted');
}
// The searches worth trying, best first. Soulseek needs every word to match, so later ones ask for less.
export function queriesFor(title,artist){
 const words=s=>String(s||'').replace(/[^\p{L}\p{N}\p{M}\s']/gu,' ').replace(/\s+/g,' ').trim(),t=words(coreTitle(title)),full=words(artist)+' '+t;
 return [...new Set([full,plainWords(full),...creditedArtists(artist).slice(0,2).map(a=>words(a)+' '+t),t].filter(q=>q.replace(/\s/g,'').length>=3))];
}
async function findCandidates({api,deadline},request,peers,stage){
 let candidates=[];const stats={},seen={peers:0,files:0,format:0,name:0,version:0,duration:0};
 for(const searchText of queriesFor(request.title,request.artist)){
  if(Date.now()>deadline-60000)break;
  stage('searching Soulseek');
  candidates=eligibleCandidates(request,await collectResponses({api,text:searchText,wait:12000}),peers,stats);
  for(const k in seen)seen[k]+=stats[k];
  if(candidates.length)break;
 }
 // Say why nothing qualified, so the Requests page shows more than "not found".
 const why=[seen.format&&seen.format+' not audio',seen.name&&seen.name+' other songs',seen.version&&seen.version+' other versions (live, remix…)',seen.duration&&seen.duration+' wrong length'].filter(Boolean).join(', ');
 check(candidates.length,'No authorized copy with matching title, artist and duration found on Soulseek'+(seen.files?' ('+seen.files+' files from '+seen.peers+' peers: '+why+')':' (no search results)'));
 return candidates;
}
export function runSoulseekPilot({request,tmp,stage,username,password,peers,binary='/slskd/slskd'}){
 return withClient({username,password,peers,binary,stage},async job=>fetchBest(job,{candidates:await findCandidates(job,request,peers,stage),tmp,stage,
  accept:async(file,h,best)=>{const candidate=await validateAudio(file,request,h.sha256,{allowAlternateRelease:true,anyFormat:true,pathHint:best.filename});return {file:candidate.file||file,bytes:candidate.bytes||h.bytes,sha:h.sha256,candidate};}}));
}
// A downloaded file, made playable, with the names in its own tags.
export async function acceptAny(file,h,item,tried=new Set()){
 check(!tried.has(h.sha256),'Downloaded copy is one that was turned down before');
 const tags=await readTags(file);let prepared;
 try{prepared=await prepareOwned(file,h.sha256,{any:true});}catch(e){throw Error('Downloaded copy is not usable: '+String(e.message).slice(0,120));}
 check(!item.duration||Math.abs(prepared.verification.duration-item.duration)<=6,'Downloaded copy has another length than the one listed');
 return {prepared,meta:nameSong(item,tags),size:h.bytes};
}
// Names for the library. A catalogue song keeps its own; for a file, its tags beat what was guessed from its path,
// unless they hide which version it is.
export function nameSong(item,tags={}){
 const clean=s=>String(s||'').normalize('NFC').replace(/[\u0000-\u001f\u007f]/g,' ').replace(/\s+/g,' ').trim().slice(0,290);
 const pick=k=>clean(item.catalogue?item[k]||tags[k]:tags[k]||item[k]);
 return {title:!item.catalogue&&clean(tags.title)&&!sameMarkers(tags.title,item.title)?clean(item.title):pick('title'),artist:pick('artist')||'Unknown artist',album:pick('album')||'Single'};
}
// One song exactly as it was listed (or named by a catalogue), in any format, without a MusicBrainz recording.
// tried: sizes and hashes of copies that were heard and turned down. The same file shared by someone else has the same size.
export async function grabCandidates(job,{item,sources,tried=new Set(),peers,stage=()=>{},collect}){
 const fresh=list=>(list||[]).filter(x=>!tried.has(x.size));
 let found=fresh(sources);
 if(!found.length&&item.text){stage('searching Soulseek');found=fresh(findGroup(await searchGroups({api:job.api,text:item.text,peers,...(collect?{collect}:{})}),item)?.sources);}
 if(!found.length)found=fresh(await findCandidates(job,{title:item.title,artist:item.artist,versions:[{title:item.title,artist:item.artist,album:item.album,duration:item.duration}]},peers,stage));
 check(found.length,'Soulseek search found no other copy of this song');
 return found;
}
export function runSoulseekGrab({item,sources,tried,tmp,stage,username,password,peers,binary='/slskd/slskd'}){
 return withClient({username,password,peers,binary,stage},async job=>
  fetchBest(job,{candidates:await grabCandidates(job,{item,sources,tried,peers,stage}),tmp,stage,accept:(file,h)=>acceptAny(file,h,item,tried)}));
}
