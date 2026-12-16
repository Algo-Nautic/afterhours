// A single on-demand, bounded Soulseek experiment. Never exposes the slskd API or shares any user music.
import {spawn} from 'node:child_process';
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
const START_GRACE=60000,STALL=60000,BUDGET=540000;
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
async function walk(dir){let items=[];for(const entry of await fs.readdir(dir,{withFileTypes:true})){const p=path.join(dir,entry.name);if(entry.isDirectory())items.push(...await walk(p));else if(entry.isFile())items.push(p);}return items;}
export async function runSoulseekPilot({request,tmp,stage,username,password,peers,binary='/slskd/slskd'}){
 check(username&&password&&peers.size,'Soulseek pilot credentials or approved peer allowlist missing');
 const app=path.join(tmp,'client'),downloads=path.join(tmp,'downloads'),incomplete=path.join(tmp,'incomplete'),emptyShare=path.join(tmp,'empty-share'),home=path.join(tmp,'home');
 await Promise.all([app,downloads,incomplete,emptyShare,home].map(p=>fs.mkdir(p,{recursive:true,mode:0o700})));
 const apiKey=randomBytes(32).toString('hex'),deadline=Date.now()+BUDGET;let exited=false,proc;
 const env={PATH:'/usr/local/bin:/usr/bin:/bin',HOME:home,TMPDIR:tmp,DOTNET_EnableDiagnostics:'0',DOTNET_BUNDLE_EXTRACT_BASE_DIR:path.join(tmp,'.net'),DOTNET_gcServer:'0',DOTNET_GCHeapHardLimit:'0x10000000',DOTNET_GCConserveMemory:'9',APP_DIR:app,SLSKD_APP_DIR:app,SLSKD_SLSK_USERNAME:username,SLSKD_SLSK_PASSWORD:password,SLSKD_HTTP_IP_ADDRESS:'127.0.0.1',SLSKD_HTTPS_IP_ADDRESS:'127.0.0.1',SLSKD_HTTP_PORT:'5030',SLSKD_HTTPS_PORT:'5031',SLSKD_SLSK_LISTEN_PORT:'50300',SLSKD_DOWNLOADS_DIR:downloads,SLSKD_INCOMPLETE_DIR:incomplete,SLSKD_SHARED_DIR:emptyShare,SLSKD_REMOTE_CONFIGURATION:'false',SLSKD_NO_DISK_LOGGER:'true',SLSKD_API_KEY:apiKey};
 async function api(route,method='GET',body){check(!exited&&Date.now()<deadline,'Soulseek pilot time budget exhausted');const r=await fetch(base+route,{method,headers:{'X-API-Key':apiKey,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{}),redirect:'error',signal:AbortSignal.timeout(10000)});check(r.ok,'Soulseek client API request failed');const text=await r.text();return text?JSON.parse(text):null;}
 async function poll(fn,until,ms=1500){while(Date.now()<until&&!exited){const value=await fn().catch(()=>null);if(value)return value;await sleep(ms);}throw Error('Soulseek pilot timed out');}
 try{
  stage('starting isolated Soulseek client');
  proc=spawn(binary,['--app-dir',app],{env,cwd:app,stdio:'ignore'});proc.on('exit',()=>exited=true);proc.on('error',()=>exited=true);
  await poll(async()=>{const x=await api('/application');return x?.server?.isLoggedIn===true;},Math.min(deadline,Date.now()+60000));
  // Soulseek matches every search word, so search the core title (no subtitles or featuring credits), then the title alone.
  const words=s=>String(s||'').replace(/[^\p{L}\p{N}\s']/gu,' ').replace(/\s+/g,' ').trim();
  const title=words(coreTitle(request.title)),queries=[...new Set([words(request.artist)+' '+title,title].filter(q=>q.replace(/\s/g,'').length>=3))];
  let candidates=[];const stats={};const seen={peers:0,files:0,format:0,name:0,version:0,duration:0};
  for(const searchText of queries){
   stage('searching Soulseek');
   const search=await api('/searches','POST',{searchText,searchTimeout:20000});
   check(typeof search?.id==='string','Soulseek search was not started');
   const searchPath='/searches/'+encodeURIComponent(search.id);
   await poll(async()=>{const x=await api(searchPath);return x?.isComplete;},Math.min(deadline,Date.now()+45000));
   candidates=eligibleCandidates(request,await api(searchPath+'/responses'),peers,stats);
   for(const k in seen)seen[k]+=stats[k];
   if(candidates.length)break;
  }
  // Say why nothing qualified, so the Requests page shows more than "not found".
  const why=[seen.format&&seen.format+' not FLAC/320 kbps MP3',seen.name&&seen.name+' other songs',seen.version&&seen.version+' other versions (live, remix…)',seen.duration&&seen.duration+' wrong length'].filter(Boolean).join(', ');
  check(candidates.length,'No authorized FLAC or 320 kbps MP3 candidate with matching title, artist and duration found'+(seen.files?' ('+seen.files+' files from '+seen.peers+' peers: '+why+')':' (no search results)'));
  let lastError;for(const best of candidates.slice(0,6)){if(Date.now()>deadline-15000)break;try{stage('queueing authorized peer transfer',{quality:best.quality===2?'FLAC':'MP3 320',bytes:best.size});
  const transferBase='/transfers/downloads/'+encodeURIComponent(best.username),response=await api(transferBase,'POST',[{filename:best.filename,size:best.size}]);
  const transfer=response?.enqueued?.[0];check(transfer?.id,'Soulseek transfer was not enqueued');const transferPath=transferBase+'/'+encodeURIComponent(transfer.id);
  stage('downloading Soulseek recording',{transferPercent:0});
  let success=false;const began=Date.now();let lastBytes=-1,movedAt=Date.now();
  try{
   while(Date.now()<deadline&&!exited){
    const t=await api(transferPath),state=String(t?.state||'').toLowerCase(),got=Number(t?.bytesTransferred||0);
    stage('downloading Soulseek recording',{transferPercent:Math.max(0,Math.min(100,Number(t.percentComplete||0)))});
    if(state.includes('succeeded')){success=true;break;}
    if(/errored|cancell?ed|rejected|aborted|timed.?out|failed/.test(state))throw Error('Soulseek transfer failed ('+state.slice(0,40)+')');
    if(got!==lastBytes){lastBytes=got;movedAt=Date.now();}
    if(got===0&&Date.now()-began>START_GRACE)throw Error('Soulseek transfer did not start (peer busy or unreachable)');
    if(got>0&&Date.now()-movedAt>STALL)throw Error('Soulseek transfer stalled');
    await sleep(2500);
   }
  }finally{if(!success)await api(transferPath,'DELETE').catch(()=>{});}
  check(success,'Soulseek transfer did not finish within the pilot time budget');
  stage('checking exact recording');
  const name=best.filename.replaceAll('\\','/').split('/').at(-1);
  const matches=[];for(const f of await walk(downloads))if(path.basename(f)===name&&(await fs.stat(f)).size===best.size)matches.push(f);
  check(matches.length===1,'Soulseek completed file could not be located unambiguously');
  const file=matches[0],h=await hashFile(file);let candidate;try{candidate=await validateAudio(file,request,h.sha256,{allowAlternateRelease:true,pathHint:best.filename});}catch(e){await fs.unlink(file).catch(()=>{});throw e;}
  return {file,bytes:h.bytes,sha:h.sha256,candidate};
 }catch(e){if(!lastError?.recordingMismatch||e.recordingMismatch)lastError=e;stage('trying another candidate');}}throw lastError||Error('Soulseek pilot time budget exhausted');
 } finally{
  if(proc&&!exited){proc.kill('SIGTERM');for(let i=0;i<10&&!exited;i++)await sleep(100);if(!exited)proc.kill('SIGKILL');}
 }
}
