// A single on-demand, bounded Soulseek experiment. Never exposes the slskd API or shares any user music.
import {spawn} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import {hashFile} from '../ops-lite/publisher.mjs';
import {validateAudio} from './core.mjs';
const check=(value,message)=>{if(!value)throw Error(message);};
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const norm=s=>String(s||'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
const maximum=60*1024*1024, base='http://127.0.0.1:5030/api/v0';
export function eligibleCandidates(request,responses,peers){
 const items=[];
 for(const response of Array.isArray(responses)?responses:[]){
  if(!peers.has(String(response.username||'').toLowerCase())&&!peers.has('any_licensed_peer'))continue;
  for(const file of response.files||[]){
   const fileName=String(file.filename||''),size=Number(file.size);
   if(!Number.isSafeInteger(size)||size<=0||size>maximum)continue;
   const candidate=norm(fileName),flac=/\.flac$/i.test(fileName),mp3=/\.mp3$/i.test(fileName)&&Number(file.bitRate||file.bitrate||0)>=318;
   if(!flac&&!mp3)continue;
   const exact=request.versions.some(v=>norm(v.title||request.title)&&candidate.includes(norm(String(v.title||request.title).replace(/\s*[(\[]?\s*\b(?:feat\.?|ft\.?|featuring)\s+.*$/i,'')))&&norm(v.artist||request.artist)&&candidate.includes(norm(v.artist||request.artist))&&Number.isFinite(Number(file.length))&&Math.abs(Number(file.length)-Number(v.duration))<=2);
   if(exact)items.push({username:response.username,filename:fileName,size,quality:flac?2:1,albumMatch:request.versions.some(v=>norm(v.album)&&candidate.includes(norm(v.album))),free:!!response.hasFreeUploadSlot,speed:Number(response.uploadSpeed||0)});
  }
 }
 return items.sort((a,b)=>b.quality-a.quality||Number(b.albumMatch)-Number(a.albumMatch)||Number(b.free)-Number(a.free)||b.speed-a.speed);
}
async function walk(dir){let items=[];for(const entry of await fs.readdir(dir,{withFileTypes:true})){const p=path.join(dir,entry.name);if(entry.isDirectory())items.push(...await walk(p));else if(entry.isFile())items.push(p);}return items;}
export async function runSoulseekPilot({request,tmp,stage,username,password,peers,binary='/slskd/slskd'}){
 check(username&&password&&peers.size,'Soulseek pilot credentials or approved peer allowlist missing');
 const app=path.join(tmp,'client'),downloads=path.join(tmp,'downloads'),incomplete=path.join(tmp,'incomplete'),emptyShare=path.join(tmp,'empty-share'),home=path.join(tmp,'home');
 await Promise.all([app,downloads,incomplete,emptyShare,home].map(p=>fs.mkdir(p,{recursive:true,mode:0o700})));
 const apiKey=randomBytes(32).toString('hex'),deadline=Date.now()+420000;let exited=false,proc;
 const env={PATH:'/usr/local/bin:/usr/bin:/bin',HOME:home,TMPDIR:tmp,DOTNET_EnableDiagnostics:'0',DOTNET_BUNDLE_EXTRACT_BASE_DIR:path.join(tmp,'.net'),DOTNET_gcServer:'0',DOTNET_GCHeapHardLimit:'0x10000000',DOTNET_GCConserveMemory:'9',APP_DIR:app,SLSKD_APP_DIR:app,SLSKD_SLSK_USERNAME:username,SLSKD_SLSK_PASSWORD:password,SLSKD_HTTP_IP_ADDRESS:'127.0.0.1',SLSKD_HTTPS_IP_ADDRESS:'127.0.0.1',SLSKD_HTTP_PORT:'5030',SLSKD_HTTPS_PORT:'5031',SLSKD_SLSK_LISTEN_PORT:'50300',SLSKD_DOWNLOADS_DIR:downloads,SLSKD_INCOMPLETE_DIR:incomplete,SLSKD_SHARED_DIR:emptyShare,SLSKD_REMOTE_CONFIGURATION:'false',SLSKD_NO_DISK_LOGGER:'true',SLSKD_API_KEY:apiKey};
 async function api(route,method='GET',body){check(!exited&&Date.now()<deadline,'Soulseek pilot time budget exhausted');const r=await fetch(base+route,{method,headers:{'X-API-Key':apiKey,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{}),redirect:'error',signal:AbortSignal.timeout(10000)});check(r.ok,'Soulseek client API request failed');const text=await r.text();return text?JSON.parse(text):null;}
 async function poll(fn,until,ms=1500){while(Date.now()<until&&!exited){const value=await fn().catch(()=>null);if(value)return value;await sleep(ms);}throw Error('Soulseek pilot timed out');}
 try{
  stage('starting isolated Soulseek client');
  proc=spawn(binary,['--app-dir',app],{env,cwd:app,stdio:'ignore'});proc.on('exit',()=>exited=true);proc.on('error',()=>exited=true);
  await poll(async()=>{const x=await api('/application');return x?.server?.isLoggedIn===true;},Math.min(deadline,Date.now()+60000));
  stage('searching Soulseek');
  const search=await api('/searches','POST',{searchText:request.artist+' '+request.title,searchTimeout:20000});
  check(typeof search?.id==='string','Soulseek search was not started');
  const searchPath='/searches/'+encodeURIComponent(search.id);
  await poll(async()=>{const x=await api(searchPath);return x?.isComplete;},Math.min(deadline,Date.now()+45000));
  const candidates=eligibleCandidates(request,await api(searchPath+'/responses'),peers);
  check(candidates.length,'No authorized FLAC or 320 kbps MP3 candidate with matching title, artist and duration found');
  let lastError;for(const best of candidates.slice(0,3)){if(Date.now()>deadline-15000)break;try{stage('queueing authorized peer transfer',{quality:best.quality===2?'FLAC':'MP3 320',bytes:best.size});
  const transferBase='/transfers/downloads/'+encodeURIComponent(best.username),response=await api(transferBase,'POST',[{filename:best.filename,size:best.size}]);
  const transfer=response?.enqueued?.[0];check(transfer?.id,'Soulseek transfer was not enqueued');const transferPath=transferBase+'/'+encodeURIComponent(transfer.id);
  stage('downloading Soulseek recording',{transferPercent:0});
  let success=false;
  try{
   while(Date.now()<deadline&&!exited){
    const t=await api(transferPath),state=String(t?.state||'').toLowerCase();
    stage('downloading Soulseek recording',{transferPercent:Math.max(0,Math.min(100,Number(t.percentComplete||0)))});
    if(state.includes('succeeded')){success=true;break;}
    if(/errored|cancell?ed|rejected|aborted|timed.?out|failed/.test(state))throw Error('Soulseek transfer failed');
    await sleep(2500);
   }
  }finally{if(!success)await api(transferPath,'DELETE').catch(()=>{});}
  check(success,'Soulseek transfer did not finish within the pilot time budget');
  stage('checking exact recording');
  const name=best.filename.replaceAll('\\','/').split('/').at(-1);
  const matches=[];for(const f of await walk(downloads))if(path.basename(f)===name&&(await fs.stat(f)).size===best.size)matches.push(f);
  check(matches.length===1,'Soulseek completed file could not be located unambiguously');
  const file=matches[0],h=await hashFile(file);let candidate;try{candidate=await validateAudio(file,request,h.sha256,{allowAlternateRelease:true});}catch(e){await fs.unlink(file).catch(()=>{});throw e;}
  return {file,bytes:h.bytes,sha:h.sha256,candidate};
 }catch(e){lastError=e;stage('trying another candidate');}}throw lastError||Error('Soulseek pilot time budget exhausted');
 } finally{
  if(proc&&!exited){proc.kill('SIGTERM');for(let i=0;i<10&&!exited;i++)await sleep(100);if(!exited)proc.kill('SIGKILL');}
 }
}
