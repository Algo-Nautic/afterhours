// A single on-demand, bounded Soulseek experiment. Never exposes the slskd API or shares any user music.
import {spawn} from 'node:child_process';
import {mkdirSync} from 'node:fs';
import os from 'node:os';
import {randomBytes} from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import {hashFile} from '../ops-lite/publisher.mjs';
import {validateAudio,coreTitle} from './core.mjs';
const check=(value,message)=>{if(!value)throw Error(message);};
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const norm=s=>String(s||'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
const maximum=60*1024*1024, base='http://127.0.0.1:5030/api/v0';
const artistKey=s=>norm(String(s||'').replace(/%/g,' percent ').replace(/&/g,' and '));
const markers=s=>new Set((String(s||'').toLowerCase().match(/\b(?:live|remix|karaoke|cover|instrumental|acoustic|sped up|slowed|nightcore|8d)\b/g)||[]));
const sameMarkers=(a,b)=>{const x=markers(a),y=markers(b);return [...x].every(m=>y.has(m))&&[...y].every(m=>x.has(m));};
// A transfer that has not started (queued remotely, peer unreachable) or stopped moving is abandoned for the next candidate.
const START_GRACE=30000,STALL=60000,BUDGET=540000,IDLE=4*60*1000,BATCH=3,MAX_CANDIDATES=9;
export function eligibleCandidates(request,responses,peers,stats={}){
 const items=[];Object.assign(stats,{peers:0,files:0,format:0,name:0,version:0,duration:0});
 for(const response of Array.isArray(responses)?responses:[]){
  if(!peers.has(String(response.username||'').toLowerCase())&&!peers.has('any_licensed_peer'))continue;
  stats.peers++;
  for(const file of response.files||[]){stats.files++;
   const fileName=String(file.filename||''),size=Number(file.size);
   if(!Number.isSafeInteger(size)||size<=0||size>maximum)continue;
   const candidate=norm(fileName),flac=/\.flac$/i.test(fileName),mp3=/\.mp3$/i.test(fileName)&&Number(file.bitRate||file.bitrate||0)>=318;
   if(!flac&&!mp3){stats.format++;continue;}
   // The path must name the title and artist, and carry no different-version marker. Many peers do not report
   // a length: those stay eligible (ranked lower) because ffprobe checks the real duration after download.
   const length=Number(file.length),hasLength=Number.isFinite(length)&&length>0;
   const named=request.versions.filter(v=>{const t=norm(coreTitle(v.title||request.title)),a=artistKey(v.artist||request.artist);return t&&a&&candidate.includes(t)&&candidate.includes(a);});
   if(!named.length){stats.name++;continue;}
   const versioned=named.filter(v=>sameMarkers((v.title||request.title)+' '+(v.album||''),fileName));
   if(!versioned.length){stats.version++;continue;}
   const match=versioned.find(v=>!hasLength||Math.abs(length-Number(v.duration))<=3);
   if(!match){stats.duration++;continue;}
   if(match)items.push({username:response.username,filename:fileName,size,quality:flac?2:1,timed:hasLength,albumMatch:request.versions.some(v=>norm(v.album)&&candidate.includes(norm(v.album))),free:!!response.hasFreeUploadSlot,queue:Number(response.queueLength||0),speed:Number(response.uploadSpeed||0)});
  }
 }
 // A free upload slot matters most on a time budget: a queued peer may not start for hours.
 return items.sort((a,b)=>Number(b.free)-Number(a.free)||Number(b.timed)-Number(a.timed)||b.quality-a.quality||Number(b.albumMatch)-Number(a.albumMatch)||a.queue-b.queue||b.speed-a.speed);
}
async function walk(dir){let items=[];for(const entry of await fs.readdir(dir,{withFileTypes:true}).catch(()=>[])){const p=path.join(dir,entry.name);if(entry.isDirectory())items.push(...await walk(p));else if(entry.isFile())items.push(p);}return items;}
const baseName=f=>String(f).replaceAll('\\','/').split('/').at(-1);
// One warm slskd process is shared by every job; it exits after IDLE ms with no job or warm request.
let client=null,closing=Promise.resolve();
async function stopClient(c){
 if(client===c)client=null;clearTimeout(c.idle);
 closing=closing.then(async()=>{if(c.proc&&!c.exited){c.proc.kill('SIGTERM');for(let i=0;i<20&&!c.exited;i++)await sleep(100);if(!c.exited)c.proc.kill('SIGKILL');}await fs.rm(c.dir,{recursive:true,force:true}).catch(()=>{});});
 return closing;
}
const touch=c=>{clearTimeout(c.idle);c.idle=setTimeout(()=>{if(c.jobs>0)touch(c);else stopClient(c);},IDLE);c.idle.unref?.();};
async function rawApi(c,route,method='GET',body){check(!c.exited,'Soulseek client exited');const r=await fetch(base+route,{method,headers:{'X-API-Key':c.apiKey,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{}),redirect:'error',signal:AbortSignal.timeout(10000)});check(r.ok,'Soulseek client API request failed');const text=await r.text();return text?JSON.parse(text):null;}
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
// The same recording shared by many peers is one line. Only what the importer could download is listed; peers are counted, never named.
export function groupFiles(responses,peers,limit=40){
 const groups=[];
 for(const r of Array.isArray(responses)?responses:[]){
  const user=String(r.username||'').toLowerCase();if(!peers.has(user)&&!peers.has('any_licensed_peer'))continue;
  for(const file of r.files||[]){
   const filename=String(file.filename||''),size=Number(file.size),flac=/\.flac$/i.test(filename);
   if(!Number.isSafeInteger(size)||size<=0||size>maximum||!flac&&!(/\.mp3$/i.test(filename)&&Number(file.bitRate||file.bitrate||0)>=318))continue;
   const d=describeFile(filename),duration=Number(file.length)>0?Math.round(Number(file.length)):null,key=norm(d.title)+'|'+artistKey(d.artist);if(!norm(d.title))continue;
   let g=groups.find(g=>g.key===key&&(g.duration===duration||g.duration&&duration&&Math.abs(g.duration-duration)<=3)&&sameMarkers(g.title+' '+g.album,d.title+' '+d.album));
   if(!g)groups.push(g={key,...d,duration,flac:false,users:new Set(),path:filename.split(/[\\/]+/).slice(-3).join('/').slice(0,300)});
   g.users.add(user);g.flac||=flac;
  }
 }
 // A copy whose length is not reported adds nothing when the same song is listed with its length.
 const timed=new Set(groups.filter(g=>g.duration).map(g=>g.key));
 return groups.filter(g=>g.duration||!timed.has(g.key)).sort((a,b)=>b.users.size-a.users.size||Number(b.flac)-Number(a.flac)).slice(0,limit)
  .map(({key,users,...g})=>({...g,title:g.title.slice(0,200),artist:g.artist.slice(0,200),album:g.album.slice(0,200),peers:users.size}));
}
export async function searchSoulseek({text,username,password,peers,onItems=()=>{},binary='/slskd/slskd'}){
 const c=await ensureClient({username,password,binary});c.jobs++;touch(c);let p='';
 try{
  const s=await rawApi(c,'/searches','POST',{searchText:text,searchTimeout:15000});check(typeof s?.id==='string','Soulseek search was not started');
  p='/searches/'+encodeURIComponent(s.id);const t0=Date.now();let items=[];
  while(true){
   const [info,res]=await Promise.all([rawApi(c,p).catch(()=>null),rawApi(c,p+'/responses').catch(()=>null)]);
   if(res){items=groupFiles(res,peers);onItems(items);}
   const age=Date.now()-t0;if(info?.isComplete||items.length&&age>=15000||age>=30000)return items;
   await sleep(1200);
  }
 }finally{c.jobs--;touch(c);if(p){await rawApi(c,p,'PUT').catch(()=>{});rawApi(c,p,'DELETE').catch(()=>{});}}
}
async function searchOnce(api,searchText,request,peers,stats,deadline){
 const s=await api('/searches','POST',{searchText,searchTimeout:20000});check(typeof s?.id==='string','Soulseek search was not started');
 const p='/searches/'+encodeURIComponent(s.id),t0=Date.now();let items=[];
 try{while(true){
  const [info,res]=await Promise.all([api(p).catch(()=>null),api(p+'/responses').catch(()=>null)]);
  if(res)items=eligibleCandidates(request,res,peers,stats);const age=Date.now()-t0;
  // Proceed once a free-slot peer is in (3 s), any eligible peer is in (7 s) or the search ends.
  if(info?.isComplete||(items.some(x=>x.free)&&age>=3000)||(items.length&&age>=7000)||age>=45000||Date.now()>=deadline-15000)break;
  await sleep(1200);
 }}finally{await api(p,'PUT').catch(()=>{});api(p,'DELETE').catch(()=>{});}
 return items;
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
export async function runSoulseekPilot({request,tmp,stage,username,password,peers,binary='/slskd/slskd'}){
 check(username&&password&&peers.size,'Soulseek pilot credentials or approved peer allowlist missing');
 const deadline=Date.now()+BUDGET;
 if(soulseekClientState()==='cold')stage('starting isolated Soulseek client');
 const c=await ensureClient({username,password,binary});c.jobs++;touch(c);
 const api=(route,method,body)=>{check(Date.now()<deadline,'Soulseek pilot time budget exhausted');return rawApi(c,route,method,body);};
 const used=[];
 try{
  // Soulseek matches every search word, so search the core title (no subtitles or featuring credits), then the title alone.
  const words=s=>String(s||'').replace(/[^\p{L}\p{N}\s']/gu,' ').replace(/\s+/g,' ').trim();
  const title=words(coreTitle(request.title)),queries=[...new Set([words(request.artist)+' '+title,title].filter(q=>q.replace(/\s/g,'').length>=3))];
  let candidates=[];const stats={};const seen={peers:0,files:0,format:0,name:0,version:0,duration:0};
  for(const searchText of queries){
   stage('searching Soulseek');
   candidates=await searchOnce(api,searchText,request,peers,stats,deadline);
   for(const k in seen)seen[k]+=stats[k];
   if(candidates.length)break;
  }
  // Say why nothing qualified, so the Requests page shows more than "not found".
  const why=[seen.format&&seen.format+' not FLAC/320 kbps MP3',seen.name&&seen.name+' other songs',seen.version&&seen.version+' other versions (live, remix…)',seen.duration&&seen.duration+' wrong length'].filter(Boolean).join(', ');
  check(candidates.length,'No authorized FLAC or 320 kbps MP3 candidate with matching title, artist and duration found'+(seen.files?' ('+seen.files+' files from '+seen.peers+' peers: '+why+')':' (no search results)'));
  // Locate the finished file by basename+size, move it into the job's tmp (the server deletes tmp), then verify it.
  const finish=async best=>{
   const name=baseName(best.filename),matches=[];for(const f of await walk(c.downloads)){if(path.basename(f)!==name)continue;const st=await fs.stat(f).catch(()=>null);if(st?.size===best.size)matches.push({f,t:st.mtimeMs});}
   check(matches.length>0,'Soulseek completed file could not be located unambiguously');
   const src=matches.sort((a,b)=>b.t-a.t)[0].f,file=path.join(tmp,randomBytes(6).toString('hex')+path.extname(name));
   await fs.copyFile(src,file);await fs.unlink(src).catch(()=>{});
   const h=await hashFile(file);try{return {file,bytes:h.bytes,sha:h.sha256,candidate:await validateAudio(file,request,h.sha256,{allowAlternateRelease:true,pathHint:best.filename})};}catch(e){await fs.unlink(file).catch(()=>{});throw e;}
  };
  const rest=candidates.slice(0,MAX_CANDIDATES);let lastError;
  while(rest.length&&Date.now()<deadline-15000){
   const batch=[];for(let i=0;i<rest.length&&batch.length<BATCH;){if(batch.some(b=>b.username===rest[i].username))i++;else batch.push(...rest.splice(i,1));}
   used.push(...batch);stage('queueing authorized peer transfer',{quality:batch[0].quality===2?'FLAC':'MP3 320',bytes:batch[0].size});
   try{return await raceTransfers({api,batch,deadline,finish,stage});}
   catch(e){if(!lastError?.recordingMismatch||e.recordingMismatch)lastError=e;stage('trying another candidate');}
  }
  throw lastError||Error('Soulseek pilot time budget exhausted');
 }finally{
  c.jobs--;touch(c);
  // Remove this job's transfer records and any leftover files so the warm client's disk and list stay small.
  if(used.length)rawApi(c,'/transfers/downloads/all/completed','DELETE').catch(()=>{});
  const names=new Set(used.map(x=>baseName(x.filename)));
  for(const f of await walk(c.downloads))if(names.has(path.basename(f)))await fs.unlink(f).catch(()=>{});
 }
}
