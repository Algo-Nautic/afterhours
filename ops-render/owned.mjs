// Files the owner already has (store downloads, CD rips): inspect, normalise and catalogue them.
// Nothing here downloads audio. Lossless sources become FLAC (decoded samples compared before use),
// AAC is re-wrapped without re-encoding so it can start playing before it has fully loaded.
import fs from 'node:fs/promises';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {ownedQuality,hashFile} from '../ops-lite/publisher.mjs';

const exec=promisify(execFile),MAX_OUT=100*1024*1024,SHA=/^[0-9a-f]{64}$/;
export const OWNED_MAX_BYTES=200*1024*1024,OWNED_BASIS='owned_copy_private_storage';
// Messages written for the person importing; the server passes them through unchanged.
export class OwnedError extends Error{}
const check=(v,m)=>{if(!v)throw new OwnedError(m);};
const canonical=s=>String(s||'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');

export function parseOwned(headers){
 check(headers['x-afterhours-license']==='owned','Confirm that you own this file');
 const sha=String(headers['x-afterhours-sha256']||'').toLowerCase();check(SHA.test(sha),'The file checksum is missing');
 let m;try{m=JSON.parse(Buffer.from(String(headers['x-afterhours-meta']||''),'base64url').toString('utf8'));}catch{}
 check(m&&typeof m==='object','Song details are missing');
 const clean=v=>typeof v==='string'?v.normalize('NFC').replace(/[\u0000-\u001f\u007f]/g,' ').replace(/\s+/g,' ').trim():'';
 const meta={title:clean(m.title),artist:clean(m.artist),album:clean(m.album)||'Single'};
 check(meta.title&&meta.artist,'Add a title and an artist first');check(Object.values(meta).every(x=>x.length<=299),'Song details are too long');
 return {sha,meta};
}
async function probe(file){
 let p;try{p=JSON.parse((await exec('ffprobe',['-v','error','-show_entries','format=duration,bit_rate:stream=codec_name,codec_type,codec_tag_string,bit_rate','-of','json',file],{timeout:20000,maxBuffer:1024*1024})).stdout);}catch{throw new OwnedError('This file is not readable audio');}
 const audio=(p.streams||[]).filter(x=>x.codec_type==='audio');check(audio.length===1,'This file does not hold exactly one audio track');
 const s=audio[0],duration=Number(p.format?.duration);
 check(!/^(drms|enca)$/i.test(s.codec_tag_string||'')&&s.codec_name&&s.codec_name!=='unknown','This file is copy-protected (DRM) and can’t be imported');
 check(Number.isFinite(duration)&&duration>=1&&duration<=7200,'Songs must be between 1 second and 2 hours long');
 return {codec:s.codec_name,audio_bitrate:Number(s.bit_rate||p.format?.bit_rate||0),duration,valid:true};
}
// Title, artist and album as written in the file (Ogg keeps them on the stream).
export async function readTags(file){
 try{const p=JSON.parse((await exec('ffprobe',['-v','error','-show_entries','format_tags=title,artist,album:stream_tags=title,artist,album','-of','json',file],{timeout:20000,maxBuffer:1024*1024})).stdout),out={};
  for(const t of [...(p.streams||[]).map(x=>x.tags),p.format?.tags])for(const [k,v] of Object.entries(t||{}))if(typeof v==='string'&&v.trim())out[k.toLowerCase()]=v.trim();return out;}catch{return {};}
}
const ff=(args,timeout=180000)=>exec('ffmpeg',['-nostdin','-threads','1','-v','error','-xerror',...args],{timeout,maxBuffer:1024*1024});
const samples=async(file,timeout)=>(await ff(['-i',file,'-map','0:a:0','-c:a','pcm_s32le','-f','md5','-'],timeout)).stdout.trim();
// Files from peers often hold a few bad bytes and still play to the end. How many seconds really come out?
const playable=async(file,timeout)=>{const {stdout}=await exec('ffmpeg',['-nostdin','-threads','1','-v','quiet','-progress','pipe:1','-i',file,'-map','0:a:0','-f','null','-'],{timeout,maxBuffer:8*1024*1024});return Number(stdout.match(/out_time_us=(\d+)(?![\s\S]*out_time_us=\d)/)?.[1]||0)/1e6;};
const playsThrough=async(file,duration,timeout)=>{try{await samples(file,timeout);}catch{if(await playable(file,timeout)<duration*.97)throw Error('damaged');}};
// Returns the file to store. `sourceSha` stays the hash of the file that was handed in, so importing it twice is a no-op.
// any: a downloaded copy in whatever format. What browsers cannot play is converted: lossless to FLAC, the rest to AAC 256.
export async function prepareOwned(file,sourceSha,{any=false}={}){
 let v=await probe(file),out=file;const slow=any?900000:180000;
 try{
  if(v.codec==='alac'||/^pcm_[su](8|16|24)(le|be)?$/.test(v.codec)||any&&/^(ape|wavpack|tta|pcm_.+)$/.test(v.codec)){
   // 32-bit and floating-point sources are rounded to 24 bits, the most FLAC holds here, so their samples cannot be compared.
   const deep=/^pcm_[suf](32|64)/.test(v.codec);out=file+'.flac';await ff(['-i',file,'-map','0:a:0','-map_metadata','-1','-c:a','flac','-compression_level','5',out],slow);
   check(deep||await samples(file,slow)===await samples(out,slow),'The lossless conversion did not match the original');
  }else if(v.codec==='aac'){
   out=file+'.m4a';await ff(['-i',file,'-map','0:a:0','-map_metadata','-1','-c:a','copy','-movflags','+faststart',out],slow);await (any?playsThrough(out,v.duration,slow):samples(out));
  }else if(any&&!/^(flac|mp3)$/.test(v.codec)){
   out=file+'.m4a';await exec('ffmpeg',['-nostdin','-threads','1','-v','error','-i',file,'-map','0:a:0','-map_metadata','-1','-ac','2','-c:a','aac','-b:a','256k','-movflags','+faststart',out],{timeout:slow,maxBuffer:1024*1024});
   check((await probe(out)).duration>=v.duration*.97,'This file is damaged: it could not be played through to the end');
  }else{
   check(v.codec==='flac'||v.codec==='mp3','This format isn’t supported. Use FLAC, ALAC, WAV, AIFF, MP3 or AAC (.m4a)');await (any?playsThrough(file,v.duration,slow):samples(file));
  }
 }catch(e){if(e instanceof OwnedError)throw e;throw new OwnedError('This file is damaged: it could not be played through to the end');}
 if(out!==file){const bitrate=v.audio_bitrate;v=await probe(out);if(v.codec==='aac')v.audio_bitrate=bitrate;}
 const h=await hashFile(out);const most=any?OWNED_MAX_BYTES:MAX_OUT;check(h.bytes<=most,'This song is over '+most/1048576+' MB after conversion');
 const q=ownedQuality(v);check(q,'This format isn’t supported');
 return {file:out,bytes:h.bytes,quality:q.quality,mime:q.mime,sourceSha,verification:{...v,...h}};
}
// Where this recording belongs in the catalogue: an existing copy, a requested song that is still missing, or a new entry.
// how: which playlist a new entry joins and on what basis it is stored.
export function placeOwned(manifest,meta,prepared,how={id:'afterhours-imports',name:'My imports',record:{owned:{basis:OWNED_BASIS}},matchType:'owned_file'}){
 const same=(x,y)=>canonical(x)===canonical(y),near=d=>Math.abs(Number(d)-prepared.verification.duration)<=3;
 const sameSong=x=>same(x.title,meta.title)&&same(x.artist,meta.artist)&&near(x.duration);
 const byHash=manifest.tracks.find(t=>t.sourceSha===prepared.sourceSha||t.sha256===prepared.sourceSha);if(byHash)return {existing:byHash};
 const old=manifest.tracks.find(t=>sameSong(t)&&same(t.album,meta.album));
 if(old&&(!Number(old.requestNumber)||old.quality==='FLAC'||prepared.quality!=='FLAC'))return {existing:old};
 const entry=match=>({number:match.number,quality:prepared.quality,mime:prepared.mime,owned:true,sourceSha:prepared.sourceSha,row:{status:'verified_local',verification:prepared.verification,catalogue_match:{...match.as,duration:prepared.verification.duration,matchType:how.matchType}}});
 if(old)return {manifest,candidate:entry({number:Number(old.requestNumber),as:{title:old.title,artist:old.artist,album:old.album}})};
 const have=new Set(manifest.tracks.map(t=>Number(t.requestNumber)));
 const options=manifest.requests.filter(r=>!have.has(Number(r.number))).flatMap(r=>(r.versions||[]).map(v=>({number:Number(r.number),as:{title:v.title||r.title,artist:v.artist||r.artist,album:v.album},duration:v.duration}))).filter(o=>o.as.album&&sameSong({...o.as,duration:o.duration}));
 const wanted=options.find(o=>same(o.as.album,meta.album))||options[0];
 if(wanted)return {manifest,candidate:entry(wanted)};
 const number=Math.max(0,...manifest.requests.map(r=>Number(r.number)||0),...manifest.tracks.map(t=>Number(t.requestNumber)||0))+1,duration=Math.round(prepared.verification.duration);
 const playlists=manifest.playlists.map(p=>({...p,tracks:[...(p.tracks||[])]}));let p=playlists.find(x=>x.id===how.id);if(!p){p={id:how.id,name:how.name,tracks:[]};playlists.push(p);}
 p.tracks.push({position:p.tracks.length+1,...meta,duration});
 // No `discovery` record: an imported file must never trigger a download, even if its upload fails half-way.
 const request={number,title:meta.title,artist:meta.artist,versions:[{...meta,duration}],...Object.fromEntries(Object.entries(how.record).map(([k,v])=>[k,{...v,addedAt:Date.now()}]))};
 return {manifest:{...manifest,requests:[...manifest.requests,request],playlists},candidate:entry({number,as:meta})};
}
export const removeOwned=files=>Promise.all(files.map(f=>fs.rm(f,{force:true}).catch(()=>{})));
