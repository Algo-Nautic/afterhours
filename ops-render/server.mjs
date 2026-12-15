import http from 'node:http';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {ScopedVaultGitHub,loadRemote,publishTrack,publishCatalogue,encrypt,readWorkerProgress} from '../ops-lite/publisher.mjs';
import {runSoulseekPilot} from './pilot.mjs';
import {safeEqual,validateRequest,downloadExact,receiveExact,testSoulseekServer,validateAudio,limits} from './core.mjs';
const here=path.dirname(fileURLToPath(import.meta.url));
const MAX_MONTHLY_RAW=2_500_000_000;
const check=(v,m)=>{if(!v)throw Error(m);};
const json=(r,code,body)=>{r.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});r.end(JSON.stringify(body));};
const readBody=async req=>{let b='',n=0;for await(const c of req){n+=c.length;if(n>32768)throw Error('Request is too large');b+=c.toString('utf8');}return JSON.parse(b);};
const config=()=>({
 bearer:process.env.INGEST_BEARER||'',
 owner:process.env.GITHUB_OWNER||'',
 stream:process.env.GITHUB_STREAM_REPO||'afterhours-stream',
 media:process.env.GITHUB_MEDIA_REPO||'afterhours-media',
 token:process.env.GITHUB_PUBLISH_TOKEN||'',
 readToken:process.env.GITHUB_READ_TOKEN||'',
 pass:process.env.VAULT_PASSPHRASE||'',
 soulseekUser:process.env.SOULSEEK_USERNAME||'',
 soulseekPass:process.env.SOULSEEK_PASSWORD||'',
 soulseekPeers:new Set((process.env.SOULSEEK_APPROVED_PEERS||'').split(',').map(x=>x.trim().toLowerCase()).filter(Boolean)),
 allowed:new Set((process.env.SOURCE_HOSTS||'').split(',').map(x=>x.trim().toLowerCase()).filter(Boolean)),
 enabled:process.env.ENABLE_PUBLISH==='true'&&process.env.CUTOVER_CONFIRMED==='previous-publisher-stopped'
});
export function reserveUsage(manifest,bytes,now=new Date()){
 const month=now.toISOString().slice(0,7),old=manifest.renderImportUsage;const previous=old?.month===month?Number(old.rawBytesReserved):0;
 check(Number.isSafeInteger(previous)&&previous>=0&&Number.isSafeInteger(bytes)&&bytes>0,'Invalid usage reservation');
 check(previous+bytes<=MAX_MONTHLY_RAW,'Monthly prototype import budget reached; wait for the next month');
 return {month,rawBytesReserved:previous+bytes,maxRawBytes:MAX_MONTHLY_RAW};
}
export {ScopedVaultGitHub};
export function createServer(deps={}){
 const getConfig=deps.config||config,makeApi=deps.makeApi||((c,write)=>new ScopedVaultGitHub(c,write)),fetchAudio=deps.downloadExact||downloadExact,probeSoulseek=deps.testSoulseekServer||testSoulseekServer,verify=deps.validateAudio||validateAudio,readRemote=deps.loadRemote||loadRemote,commitTrack=deps.publishTrack||publishTrack,commitMeta=deps.publishCatalogue||publishCatalogue;
 const recentAttempts=[];let busy=false,scan=null,writeTest=null,writeTestRunning=false,soulseekProbe=null;
 let job={phase:'idle',requestNumber:null,updatedAt:new Date().toISOString()};
 const stage=(phase,extra={})=>{job={...job,...extra,phase,updatedAt:new Date().toISOString()};};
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

 return http.createServer(async(req,res)=>{
  const route=new URL(req.url,'http://localhost').pathname;
  if(route==='/healthz'&&req.method==='GET')return json(res,200,{ok:true,service:'afterhours-https-ingest',mode:getConfig().enabled?'publish-enabled':'validate-only'});
  if(route==='/'&&req.method==='GET'){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; form-action 'self'; frame-ancestors 'none'",'X-Content-Type-Options':'nosniff'});return res.end(await fs.readFile(path.join(here,'index.html')));}
  if(route==='/status'&&req.method==='GET'){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; form-action 'self'; frame-ancestors 'none'",'X-Content-Type-Options':'nosniff'});return res.end(await fs.readFile(path.join(here,'status.html')));}
  if(route==='/status.js'&&req.method==='GET'){res.writeHead(200,{'Content-Type':'application/javascript','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});return res.end(await fs.readFile(path.join(here,'status.js')));}
  if(route==='/ui.js'&&req.method==='GET'){res.writeHead(200,{'Content-Type':'application/javascript','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});return res.end(await fs.readFile(path.join(here,'ui.js')));}
  if(route==='/style.css'&&req.method==='GET'){res.writeHead(200,{'Content-Type':'text/css','Cache-Control':'no-store'});return res.end(await fs.readFile(path.join(here,'style.css')));}
  if(!((route==='/v1/import'||route==='/v1/catalogue'||route==='/v1/soulseek-pilot'||route==='/v1/upload'||route==='/v1/preflight'||route==='/v1/status')&&req.method==='POST'))return json(res,404,{error:'Not found'});
  const c=getConfig();if(!c.bearer||!safeEqual(req.headers.authorization,'Bearer '+c.bearer))return json(res,401,{error:'Unauthorized'});
  if(route==='/v1/status'){
   // User-initiated refresh; the live current-session poll never queries GitHub repeatedly.
   let worker=null,remoteError=false;
   if(req.headers['x-afterhours-refresh']==='1'){try{const api=makeApi(c,false),remote=await readRemote(api,{stream:c.stream,media:c.media,pass:c.pass,write:false});scan={tracks:remote.manifest.tracks.length,requests:remote.manifest.requests.length,flac:remote.manifest.tracks.filter(t=>t.quality==='FLAC').length,mp3:remote.manifest.tracks.filter(t=>t.quality==='MP3 320').length,checkedAt:new Date().toISOString()};worker=await readWorkerProgress(api,remote);}catch{remoteError=true;}}
   return json(res,200,{job,busy,catalogue:scan,worker,remoteError,writeTest,publishingEnabled:c.enabled,recentAttempts});
  }
  if(!c.owner||!c.readToken||!c.pass)return json(res,503,{error:'Vault read configuration missing'});
  if(route==='/v1/catalogue'){try{const api=makeApi(c,false),remote=await readRemote(api,{stream:c.stream,media:c.media,pass:c.pass,write:false});const available=new Set(remote.manifest.tracks.map(t=>Number(t.requestNumber)));const missing=remote.manifest.requests.filter(r=>!available.has(Number(r.number))).map(r=>({number:Number(r.number),title:r.title,artist:r.artist,album:r.versions?.[0]?.album||'',eligible:!!r.versions?.length}));return json(res,200,{available:remote.manifest.tracks.length,requested:remote.manifest.requests.length,missing,publishingEnabled:c.enabled,soulseekConfigured:!!(c.soulseekUser&&c.soulseekPass&&c.soulseekPeers?.size)});}catch{return json(res,422,{error:'Unable to read private catalogue'});}}
  if(route==='/v1/preflight'){try{const remote=await readRemote(makeApi(c,false),{stream:c.stream,media:c.media,pass:c.pass,write:false});scan={tracks:remote.manifest.tracks.length,requests:remote.manifest.requests.length,checkedAt:new Date().toISOString()};const publisher=await probePublisher(c,remote);soulseekProbe ||= await probeSoulseek();return json(res,200,{ok:true,...scan,writeConfigured:!!c.token,publisher,soulseek:soulseekProbe,publishingEnabled:c.enabled});}catch{return json(res,422,{error:'Unable to authenticate or verify the private vaults'});}}
  const fileUpload=route==='/v1/upload',pilot=route==='/v1/soulseek-pilot';
  if(pilot&&(!c.soulseekUser||!c.soulseekPass||!c.soulseekPeers?.size))return json(res,503,{error:'Soulseek login or approved peer source policy is missing'});
  if(!fileUpload&&!pilot&&!c.allowed.size)return json(res,503,{error:'Approved source host missing'});
  if(busy)return json(res,409,{error:'Another import is running; retry when it completes'});
  busy=true;job={phase:'validating request',requestNumber:null,bytes:null,quality:null,updatedAt:new Date().toISOString()};let tmp=null;
  try{
   const body=fileUpload?{requestNumber:Number(req.headers['x-afterhours-request-number']),expectedSha256:req.headers['x-afterhours-sha256'],licenseConfirmed:req.headers['x-afterhours-license']==='authorized',licenseBasis:'authorized_file_upload_and_private_storage',publish:req.headers['x-afterhours-publish']==='true'}:await readBody(req);stage('matching catalogue',{requestNumber:Number.isSafeInteger(body.requestNumber)?body.requestNumber:null});check(typeof body.publish==='boolean','Set publish explicitly');
   if(body.publish&&(!c.enabled||!c.token))return json(res,409,{error:'Publishing disabled: this prototype has not been given single-writer ownership'});
   const api=makeApi(c,body.publish),opts={stream:c.stream,media:c.media,pass:c.pass,write:body.publish},remote=await readRemote(api,opts);
   let r,file,bytes,candidate;
   if(pilot){
    check(body.licenseConfirmed===true&&body.licenseBasis==='authorized_soulseek_download_and_private_storage','Confirm permission for this exact source and private storage');
    const request=remote.manifest.requests.find(x=>Number(x.number)===Number(body.requestNumber));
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
   // Reserve conservative raw-byte allowance in the encrypted manifest before uploading; failed attempts
   // keep the reservation. This is not a Render billing meter, and no keep-alive traffic is generated.
   stage('reserving upload allowance');const usage=reserveUsage(remote.manifest,bytes),reservation=await commitMeta(api,remote,{...remote.manifest,renderImportUsage:usage});
   check(reservation.confirmed,'Could not confirm import allowance reservation');
   const reserved=await readRemote(api,opts);check(reserved.head===reservation.commit,'Concurrent update; stop and retry');
   stage('encrypting and publishing');const result=await commitTrack(api,reserved,candidate,file,{renderImportUsage:usage});
   check(result.confirmed,'Publication was not confirmed');await fs.rm(tmp,{recursive:true,force:true});tmp=null;
   scan={tracks:result.uploadedTracks,requests:remote.manifest.requests.length,checkedAt:new Date().toISOString()};stage('published',{quality:result.track.quality,bytes:result.track.bytes});
   return json(res,200,{status:'published',requestNumber:body.requestNumber,quality:result.track.quality,bytes:result.track.bytes,commit:result.commit,uploadedTracks:result.uploadedTracks});
  }catch(e){if(tmp){await fs.rm(tmp,{recursive:true,force:true}).catch(()=>{});tmp=null;}const failedPhase=job.phase;const known=['Expected source SHA-256','Album, artist, title or recording duration','Source host is not','Recording must be in','Source SHA-256 differs','Only genuine FLAC','Source must return','Source exceeds','Existing lossless','Confirm permission','Source resolves','Source transfer','Monthly prototype import budget','Concurrent update','GitHub ','Invalid source URL','Only ordinary HTTPS','Recording must','Source changed','Unapproved source quality','Private vault capacity','Soulseek pilot','Soulseek client','Soulseek transfer','Soulseek search','Soulseek completed','No exact authorized'];const msg=String(e?.message||'');const error=known.some(prefix=>msg.startsWith(prefix))?msg.slice(0,200):'Import could not be verified. No unverified recording was published.';stage('failed',{lastPhase:failedPhase,error,...(e.recordingMismatch?{recordingMismatch:e.recordingMismatch}:{})});return json(res,422,{error,...(e.recordingMismatch?{recordingMismatch:e.recordingMismatch}:{})});}
  finally{if(tmp)await fs.rm(tmp,{recursive:true,force:true}).catch(()=>{});if(job.requestNumber){recentAttempts.unshift({requestNumber:job.requestNumber,phase:job.phase,quality:job.quality,error:job.error||null,updatedAt:job.updatedAt});if(recentAttempts.length>30)recentAttempts.pop();}busy=false;}
 });
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const server=createServer();server.listen(Number(process.env.PORT||10000),'0.0.0.0',()=>console.log('Afterhours HTTPS importer listening (configuration details withheld)'));
}
