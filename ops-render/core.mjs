// On-demand HTTPS audio acquisition. No Soulseek emulation, bypasses, or unapproved sources.
import https from 'node:https';
import dns from 'node:dns/promises';
import fs from 'node:fs/promises';
import {createWriteStream} from 'node:fs';
import {pipeline} from 'node:stream/promises';
import {Transform} from 'node:stream';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {createHash,timingSafeEqual} from 'node:crypto';
import {isIP,createConnection} from 'node:net';
import {qualityFor,hashFile} from '../ops-lite/publisher.mjs';
import {prepareOwned} from './owned.mjs';

const exec=promisify(execFile),SHA=/^[0-9a-f]{64}$/i,MAX_BYTES=100*1024*1024;
const check=(v,m)=>{if(!v)throw Error(m);};
// Accents do not make another song: Beyoncé and Beyonce are one name.
const norm=s=>String(s||'').normalize('NFKD').trim().toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
export const safeEqual=(a,b)=>typeof a==='string'&&typeof b==='string'&&a.length>0&&b.length>0&&timingSafeEqual(createHash('sha256').update(a).digest(),createHash('sha256').update(b).digest());
export function publicIPv4(ip){
 if(isIP(ip)!==4)return false;const [a,b,c]=ip.split('.').map(Number);
 return !(a===0||a===10||a===127||a>=224||(a===100&&b>=64&&b<=127)||(a===169&&b===254)||(a===172&&b>=16&&b<=31)||(a===192&&(b===168||b===0||b===2||(b===88&&c===99)))||(a===198&&(b===18||b===19||b===51&&c===100))||(a===203&&b===0&&c===113));
}
export function sourceURL(value,allowed){
 let u;try{u=new URL(value)}catch{throw Error('Invalid source URL');}
 check(u.protocol==='https:'&&!u.username&&!u.password&&!u.hash&&(!u.port||u.port==='443')&&u.href.length<=4096&&!isIP(u.hostname),'Only ordinary HTTPS file links are accepted');
 check(allowed.has(u.hostname.toLowerCase()),'Source host is not in the approved host allowlist');
 return u;
}
export function validateRequest(body,manifest,allowed,fileUpload=false){
 check(body&&Number.isSafeInteger(body.requestNumber)&&body.requestNumber>0,'Choose a known request number');
 check(body.licenseConfirmed===true&&body.licenseBasis===(fileUpload?'authorized_file_upload_and_private_storage':'authorized_https_audio_download_and_private_storage'),'Confirm permission for this exact source and private storage');
 check(typeof body.expectedSha256==='string'&&SHA.test(body.expectedSha256),'Expected source SHA-256 is required');
 const req=manifest.requests.find(r=>Number(r.number)===body.requestNumber);check(req&&req.versions?.length,'Recording must be in the approved exact-request catalogue');
 const u=fileUpload?null:sourceURL(body.sourceUrl,allowed),old=manifest.tracks.find(t=>Number(t.requestNumber)===body.requestNumber);
 if(old&&old.sha256===body.expectedSha256.toLowerCase())return {request:req,url:u,sha:body.expectedSha256.toLowerCase(),already:true};
 check(!old||old.quality!=='FLAC','Existing lossless recording will not be replaced');
 return {request:req,url:u,sha:body.expectedSha256.toLowerCase(),already:false};
}
// One bounded outbound connection to the documented Soulseek service, never a peer search.
export async function testSoulseekServer(){
 const host='vps.slsknet.org',port=2271;
 return new Promise(resolve=>{const socket=createConnection({host,port});let ended=false;const finish=(reachable)=>{if(ended)return;ended=true;socket.destroy();resolve({reachable,host,port,scope:'TCP handshake only; no login, search, transfers or inbound peer test'});};socket.setTimeout(5000,()=>finish(false));socket.once('connect',()=>finish(true));socket.once('error',()=>finish(false));});
}
export async function receiveExact(req,file,expected,{limit=MAX_BYTES}={}){
 const declared=Number(req.headers['content-length']||0);check(!declared||Number.isSafeInteger(declared)&&declared<=limit,'Source exceeds file size cap');
 let bytes=0;const hash=createHash('sha256');
 const transform=new Transform({transform(chunk,_encoding,done){bytes+=chunk.length;if(bytes>limit)return done(Error('Source exceeds file size cap'));hash.update(chunk);done(null,chunk);}});
 await pipeline(req,transform,createWriteStream(file,{flags:'wx',mode:0o600}));
 check(bytes>0&&(!declared||bytes===declared),'Source transfer incomplete');check(hash.digest('hex')===expected,'Source SHA-256 differs from authorized file');return bytes;
}
export async function downloadExact(u,file,expected,{limit=MAX_BYTES,timeout=90000}={}){
 // Resolve, validate and pin one public IPv4 address. No redirects, credentials or non-HTTPS protocol.
 const addresses=await dns.lookup(u.hostname,{family:4,all:true});check(addresses.length&&addresses.every(x=>publicIPv4(x.address)),'Source resolves to non-public or unsupported address');
 const address=addresses[0].address,hash=createHash('sha256');let bytes=0;
 await new Promise((resolve,reject)=>{
  const req=https.request(u,{method:'GET',lookup(_h,_opts,cb){if(_opts?.all)cb(null,[{address,family:4}]);else cb(null,address,4);},servername:u.hostname,headers:{'Accept':'audio/*, application/octet-stream','User-Agent':'Afterhours-authorized-import/1.0'},signal:AbortSignal.timeout(timeout)},async res=>{
   try{
    check(res.statusCode===200,'Source must return a direct successful file response; redirects are not followed');
    const declared=Number(res.headers['content-length']||0);check(!declared||Number.isSafeInteger(declared)&&declared<=limit,'Source exceeds file size cap');
    const transform=new Transform({transform(chunk,_encoding,done){bytes+=chunk.length;if(bytes>limit)return done(Error('Source exceeds file size cap'));hash.update(chunk);done(null,chunk);}});
    await pipeline(res,transform,createWriteStream(file,{flags:'wx',mode:0o600}));check(bytes>0&&(!declared||bytes===declared),'Source transfer incomplete');check(hash.digest('hex')===expected,'Source SHA-256 differs from authorized file');resolve();
   }catch(e){res.destroy();reject(e);}
  });req.on('error',reject);req.end();
 });return bytes;
}
const withoutFeaturing=s=>String(s||'').replace(/\s*[(\[]?\s*\b(?:feat\.?|ft\.?|featuring)\s+.*$/i,'').trim();
// Title without featuring credits, bracketed subtitles or a remaster/version suffix: "Song (From X) - 2011 Remaster" -> "Song".
export const coreTitle=s=>withoutFeaturing(s).replace(/\s*[(\[][^)\]]*[)\]]/g,' ').replace(/\s+-\s+.*\b(?:remaster(?:ed)?|version|mono|stereo|edit|mix|from)\b.*$/i,'').trim();
// Markers that make a different recording. Clean/explicit and remasters are the same recording.
const versionMarkers=s=>new Set((String(s||'').toLowerCase().match(/\b(?:live|remix|karaoke|cover|instrumental|acoustic|sped up|slowed|nightcore|8d)\b/g)||[]));
function sameVersion(wanted,actual){const a=versionMarkers(wanted),b=versionMarkers(actual);return [...a].every(x=>b.has(x))&&[...b].every(x=>a.has(x));}
const artistNorm=s=>norm(String(s||'').replace(/%/g,' percent ').replace(/&/g,' and '));
export const creditedArtists=x=>String(x||'').split(/\s+(?:feat\.?|ft\.?|featuring|and|x|vs\.?|with)\s+|[&,;/]/i).map(s=>s.trim()).filter(Boolean);
function permittedArtist(expected,actual){const a=artistNorm(expected),b=artistNorm(actual);if(!a||!b)return false;if(a===b)return true;const split=x=>String(x||'').split(/\s+(?:feat\.?|ft\.?|featuring|and|x|vs\.?|with)\s+|[&,;/]/i).map(artistNorm).filter(Boolean);if(split(actual).includes(a)||split(expected).includes(b))return true;const short=a.length<b.length?a:b,long=a.length<b.length?b:a;return short.length>=5&&long.includes(short);}
function sameTitle(wanted,actual){const a=norm(coreTitle(wanted)),b=norm(coreTitle(actual));if(!a||!b)return false;if(a===b||norm(withoutFeaturing(wanted))===norm(withoutFeaturing(actual)))return true;const short=a.length<b.length?a:b,long=a.length<b.length?b:a;return short.length>=6&&long.startsWith(short)&&short.length/long.length>=0.6;}
// Exact release first. With allowAlternateRelease (Soulseek), the same recording on any release is accepted:
// same title (ignoring featuring credits, subtitles and remaster labels), credited artist, duration within 3 s
// and no different-version marker (live, remix, instrumental...). Missing title/artist tags fall back to the
// file path, which the search step already required to name both.
export function matchRecording(info,request,{allowAlternateRelease=false,pathHint=''}={}){
 const title=norm(info.title),artist=norm(info.artist),album=norm(info.album);
 const exact=(request.versions||[]).find(v=>title===norm(v.title||request.title)&&artist===norm(v.artist||request.artist)&&album===norm(v.album)&&Number.isFinite(Number(v.duration))&&Math.abs(Number(info.duration)-Number(v.duration))<=2);
 if(exact||!allowAlternateRelease)return exact;
 const hint=norm(pathHint),hinted=a=>!!hint&&[a,...creditedArtists(a)].some(x=>artistNorm(x).length>1&&hint.includes(artistNorm(x)));
 return (request.versions||[]).find(v=>{
  const wantTitle=v.title||request.title,wantArtist=v.artist||request.artist;
  const titleOk=info.title?sameTitle(wantTitle,info.title):!!hint&&hint.includes(norm(coreTitle(wantTitle)));
  const artistOk=info.artist?permittedArtist(wantArtist,info.artist)||hinted(wantArtist)&&sameTitle(wantTitle,info.title||''):hinted(wantArtist);
  return titleOk&&artistOk&&Number.isFinite(Number(v.duration))&&Math.abs(Number(info.duration)-Number(v.duration))<=3&&sameVersion(wantTitle+' '+(v.album||''),(info.title||pathHint)+' '+(info.album||''));
 });
}
export async function validateAudio(file,request,expected,options={}){
 const {stdout}=await exec('ffprobe',['-v','error','-show_entries','format=duration,bit_rate:format_tags=title,artist,album:stream=codec_name,codec_type,bit_rate:stream_tags=title,artist,album','-of','json',file],{timeout:15000,maxBuffer:1024*1024});
 const p=JSON.parse(stdout),f=p.format||{},streams=(p.streams||[]).filter(x=>x.codec_type==='audio');check(streams.length===1,'Expected one audio stream');
 const stream=streams[0],tags={};for(const [k,v] of [...Object.entries(stream.tags||{}),...Object.entries(f.tags||{})])tags[k.toLowerCase()]=v;
 const info={...tags,codec:stream.codec_name,audio_bitrate:Number(stream.bit_rate||f.bit_rate||0),duration:Number(f.duration),valid:true};
 check(Number.isFinite(info.duration)&&info.duration>0&&info.duration<=7200,'Invalid recording duration');
 const q=qualityFor(info);check(q||options.anyFormat,'Only genuine FLAC or qualifying 320 kbps MP3 sources are accepted');
 const version=matchRecording(info,request,options);if(!version){const clip=x=>String(x||'').slice(0,180);const e=Error('Album, artist, title or recording duration differs from the exact approved request');e.recordingMismatch={observed:{title:clip(info.title),artist:clip(info.artist),album:clip(info.album),duration:info.duration},approved:(request.versions||[]).slice(0,6).map(v=>({title:clip(v.title||request.title),artist:clip(v.artist||request.artist),album:clip(v.album),duration:Number(v.duration)}))};throw e;}
 const match={title:version.title||request.title,artist:version.artist||request.artist,album:version.album,duration:Number(version.duration),matchType:norm(info.album)===norm(version.album)?'exact_release':'alternate_release'};
 if(!q){
  // Any other format: made playable first (see prepareOwned), then stored like a file of the owner's own.
  const p=await prepareOwned(file,expected,{any:true}).catch(e=>{throw Error('Downloaded copy is not usable: '+String(e.message).slice(0,120));});
  return {number:Number(request.number),quality:p.quality,mime:p.mime,owned:true,sourceSha:expected,file:p.file,bytes:p.bytes,row:{status:'verified_local',verification:p.verification,catalogue_match:match}};
 }
 await exec('ffmpeg',['-nostdin','-threads','1','-v','error','-xerror','-i',file,'-map','0:a:0','-f','null','-'],{timeout:90000,maxBuffer:1024*1024});
 const h=await hashFile(file);check(h.sha256===expected,'Source changed during verification');
 return {number:Number(request.number),quality:q.quality,mime:q.mime,row:{status:'verified_local',verification:{...info,...h},catalogue_match:match}};
}
export const limits={maxBytes:MAX_BYTES,maxDurationSeconds:7200,concurrentRequests:1};
