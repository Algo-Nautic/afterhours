// Clone-free, bounded-memory private media publishing. No local secrets in this source.
import fs from 'node:fs/promises';
import {createReadStream} from 'node:fs';
import path from 'node:path';
import {createHash,createCipheriv,createDecipheriv,pbkdf2Sync,randomBytes} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const MiB=1024*1024, CAP=Math.floor(3.7*1024**3), SHA=/^[0-9a-f]{64}$/i, NAME=/^[a-zA-Z0-9_.-]+$/;
const requireCheck=(v,msg)=>{if(!v)throw Error(msg);};
export const digest=b=>createHash('sha256').update(b).digest('hex');
export const gitBlobHash=b=>createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex');
export async function hashFile(file){const h=createHash('sha256');let bytes=0;for await(const b of createReadStream(file,{highWaterMark:MiB})){bytes+=b.length;h.update(b);}return {sha256:h.digest('hex'),bytes};}
// Runs fn(0..count-1), at most `width` at a time, and hands the results over in order. No more than `width` pieces are in
// memory at once; after a failure nothing new is started, and what was under way is waited for.
export async function* inOrder(count,width,fn){
 const running=[];let next=0;
 try{while(next<count||running.length){while(next<count&&running.length<width){const p=fn(next++);p.catch(()=>{});running.push(p);}yield await running[0];running.shift();}}
 finally{await Promise.allSettled(running);}
}
const TOGETHER=3;
// Working out the key takes long on purpose. The last one is kept, in memory only.
let lastKey=null;
export function vaultKey(pass,index){requireCheck(index.version===1&&index.kdf==='PBKDF2-SHA256'&&index.iterations===600000,'Unexpected vault format');const same=digest(JSON.stringify([pass,index.salt]));if(lastKey?.same!==same)lastKey={same,key:pbkdf2Sync(pass,Buffer.from(index.salt,'base64'),600000,32,'sha256')};return Buffer.from(lastKey.key);}
export function encrypt(key,bytes,aad){const iv=randomBytes(12),c=createCipheriv('aes-256-gcm',key,iv);c.setAAD(Buffer.from(aad));return {iv:iv.toString('base64'),data:Buffer.concat([c.update(bytes),c.final(),c.getAuthTag()])};}
export function decrypt(key,bytes,iv,aad){requireCheck(bytes.length>=16,'Invalid encrypted chunk');const d=createDecipheriv('aes-256-gcm',key,Buffer.from(iv,'base64'));d.setAAD(Buffer.from(aad));d.setAuthTag(bytes.subarray(-16));return Buffer.concat([d.update(bytes.subarray(0,-16)),d.final()]);}
export function openManifest(raw,pass){const header=JSON.parse(raw.toString()),key=vaultKey(pass,header),manifest=JSON.parse(decrypt(key,Buffer.from(header.ciphertext,'base64'),header.iv,'afterhours-manifest-v1'));requireCheck(Array.isArray(manifest.tracks)&&Array.isArray(manifest.requests)&&Array.isArray(manifest.playlists),'Malformed private catalogue');return {header,key,manifest};}
export function sealManifest(header,key,manifest){const {iv,data}=encrypt(key,Buffer.from(JSON.stringify(manifest)),'afterhours-manifest-v1');return Buffer.from(JSON.stringify({version:1,kdf:'PBKDF2-SHA256',iterations:600000,salt:header.salt,iv,ciphertext:data.toString('base64')}));}
export class GitHub {
 constructor(owner,token){requireCheck(NAME.test(owner)&&token,'Missing scoped private repository credentials');this.owner=owner;this.token=token;}
 async call(repo,endpoint,{method='GET',body,raw=false}={}){
  requireCheck(NAME.test(repo)&&(endpoint===''||endpoint.startsWith('/')),'Invalid GitHub request');
  const url='https://api.github.com/repos/'+this.owner+'/'+repo+endpoint;
  const response=await fetch(url,{method,headers:{Authorization:'Bearer '+this.token,Accept:raw?'application/vnd.github.raw+json':'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28','Content-Type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(120000),redirect:'error'});
  if(!response.ok)throw Error('GitHub '+method+' failed: HTTP '+response.status);
  return raw?Buffer.from(await response.arrayBuffer()):response.json();
 }
 async private(repo,write=false){const m=await this.call(repo,'');requireCheck(m.private===true&&m.full_name?.toLowerCase()===(this.owner+'/'+repo).toLowerCase(),'Refusing unexpected or public media repository');if(write)requireCheck(m.permissions?.push===true,'Repository write permission absent');}
 async head(repo){const x=await this.call(repo,'/git/ref/heads/main');requireCheck(x.ref==='refs/heads/main'&&x.object?.sha,'Missing main ref');return x.object.sha;}
 async commitInfo(repo,sha){return this.call(repo,'/git/commits/'+sha);}
 async tree(repo,sha){const x=await this.call(repo,'/git/trees/'+sha+'?recursive=1');requireCheck(x.truncated===false,'Truncated remote tree; stop');return new Map(x.tree.filter(t=>t.type==='blob').map(t=>[t.path,t]));}
 // The bytes as they are, a quarter less to carry than base64. The hash covers their length too.
 async readBlob(repo,sha){const b=await this.call(repo,'/git/blobs/'+sha,{raw:true});requireCheck(gitBlobHash(b)===sha,'Remote blob SHA/size mismatch');return b;}
 async putBlob(repo,data){const x=await this.call(repo,'/git/blobs',{method:'POST',body:{content:data.toString('base64'),encoding:'base64'}});requireCheck(x.sha===gitBlobHash(data),'Uploaded blob hash mismatch');return x.sha;}
 async commit(repo,parent,baseTree,entries){const t=await this.call(repo,'/git/trees',{method:'POST',body:{base_tree:baseTree,tree:entries.map(({file,sha})=>({path:file,mode:'100644',type:'blob',sha}))}});const c=await this.call(repo,'/git/commits',{method:'POST',body:{message:'Publish verified encrypted audio (lite worker)',tree:t.sha,parents:[parent]}});requireCheck(c.sha,'Commit creation failed');return c.sha;}
 async advance(repo,parent,commit){requireCheck(await this.head(repo)===parent,'Concurrent publisher detected; stop');await this.call(repo,'/git/refs/heads/main',{method:'PATCH',body:{sha:commit,force:false}});requireCheck(await this.head(repo)===commit,'Remote main did not confirm the new commit');}
}
// Separate the read-only original vault credential from the streaming publisher.
export class ScopedVaultGitHub extends GitHub {
 constructor(c,write=false){super(c.owner,c.readToken);this.reader=new GitHub(c.owner,c.readToken);this.writer=write?new GitHub(c.owner,c.token):null;this.stream=c.stream;this.media=c.media;this.overflow=Array.isArray(c.overflow)?c.overflow.slice():[];}
 async call(repo,endpoint,opts={}){const method=opts.method||'GET';requireCheck(repo===this.stream||repo===this.media||this.overflow.includes(repo),'Unexpected vault repository');if(repo===this.media){requireCheck(method==='GET','Original vault is read-only');return this.reader.call(repo,endpoint,opts);}if(method!=='GET')requireCheck(this.writer,'Publishing credential unavailable');return (this.writer||this.reader).call(repo,endpoint,opts);}
}
export async function readWorkerProgress(api,remote){
 const entry=remote.trees?.[remote.stream]?.get('lite-progress.json');
 if(!entry)return null;
 const header=JSON.parse((await api.readBlob(remote.stream,entry.sha)).toString());
 requireCheck(header.version===1,'Unknown worker progress version');
 const progress=JSON.parse(decrypt(remote.key,Buffer.from(header.ciphertext,'base64'),header.iv,'afterhours-lite-progress-v1'));
 requireCheck(progress.version===1&&progress.tracks&&typeof progress.tracks==='object','Invalid worker progress');
 const published=new Set(remote.manifest.tracks.map(t=>Number(t.requestNumber))),counts={};
 const requested=new Set(remote.manifest.requests.map(r=>Number(r.number)));
 for(const [number,row] of Object.entries(progress.tracks)){if(published.has(Number(number))||!requested.has(Number(number)))continue;const name=typeof row.status==='string'&&/^[a-z_]{1,60}$/.test(row.status)?row.status:'unknown';counts[name]=(counts[name]||0)+1;}
 return {updatedAt:typeof progress.updatedAt==='string'&&Number.isFinite(Date.parse(progress.updatedAt))?progress.updatedAt:null,counts,pending:Math.max(0,[...requested].filter(n=>!published.has(n)).length)};
}
// The 48 overflow vaults, in the order they fill up. With afterhours-stream and afterhours-media that makes 50 private repos.
export const OVERFLOW=Object.freeze(['afterhours-stream-2','afterhours-media-2',...Array.from({length:46},(_,i)=>'afterhours-stream-'+(i+3))]);
// A vault with less than this free counts as full when looking for the next one. Larger than any single import (200 MiB).
const ROOM=256*MiB;
// Overflow vaults (e.g. afterhours-stream-2, afterhours-media-2) hold encrypted parts only once the stream vault
// is full. The catalogue (vault-index.json) always stays in the stream vault. An overflow vault the token cannot
// reach is skipped, so a missing grant never blocks imports while the stream vault still has room.
const binBytes=tree=>[...tree.entries()].filter(([name])=>name.endsWith('.bin')).reduce((n,[,x])=>n+x.size,0);
const openTree=async(api,repo)=>{const head=await api.head(repo),info=await api.commitInfo(repo,head);return {head,baseTree:info.tree.sha,tree:await api.tree(repo,info.tree.sha)};};
async function loadOverflow(api,repo,write){await api.private(repo,write);const o=await openTree(api,repo);return {repo,...o,used:binBytes(o.tree)};}
export async function loadRemote(api,{stream,media,overflow=[],pass,write=false}){
 requireCheck(stream!==media,'Expected independent private repositories');requireCheck(new Set([stream,media,...overflow]).size===overflow.length+2,'Expected independent private repositories');await Promise.all([api.private(stream,write),api.private(media,false)]);const [main,original]=await Promise.all([openTree(api,stream),openTree(api,media)]),trees={[stream]:main.tree,[media]:original.tree},vaults=[],overflowErrors={};
 const indexEntry=trees[stream].get('vault-index.json');requireCheck(indexEntry?.sha,'Remote index missing');const raw=await api.readBlob(stream,indexEntry.sha),opened=openManifest(raw,pass);
 // Open only the overflow vaults that hold songs, plus the first one with room. The rest stay untouched until needed.
 const holds=new Set(opened.manifest.tracks.flatMap(t=>Array.isArray(t.parts)?t.parts.map(p=>p.repo):[]));let room=false;
 for(const repo of overflow){if(room&&!holds.has(repo))continue;try{const o=await loadOverflow(api,repo,write);trees[repo]=o.tree;vaults.push({repo,head:o.head,baseTree:o.baseTree,used:o.used});if(o.used+ROOM<=CAP)room=true;}catch(e){overflowErrors[repo]=String(e?.message||e).slice(0,200);}}
 const ids=new Set(),numbers=new Set();for(const t of opened.manifest.tracks){requireCheck(typeof t.id==='string'&&!ids.has(t.id),'Duplicate track identifier');ids.add(t.id);if(t.requestNumber!==undefined){requireCheck(!numbers.has(Number(t.requestNumber)),'Duplicate request linkage');numbers.add(Number(t.requestNumber));}requireCheck(Array.isArray(t.parts)&&t.parts.length>0&&t.parts.reduce((n,p)=>n+Number(p.bytes),0)===t.bytes,'Invalid media range table');for(const p of t.parts){const r=trees[p.repo||media]?.get(p.file);requireCheck(r?.size===p.bytes+16&&r.sha,'Remote encrypted chunk missing or wrong size');}}
 const used=binBytes(trees[stream]);
 return {...opened,raw,trees,stream,media,head:main.head,mediaHead:original.head,baseTree:main.baseTree,used,overflow:vaults,overflowErrors};
}
export function qualityFor(v){if(v.codec==='flac')return {quality:'FLAC',mime:'audio/flac'};if(v.codec==='mp3'&&Number(v.audio_bitrate||v.format_bitrate)>=318000)return {quality:'MP3 320',mime:'audio/mpeg'};return null;}
// Owner-supplied files (ops-render/owned.mjs) may also be store-bought AAC or any-bitrate MP3. Peer and URL sources may not.
export function ownedQuality(v){const q=qualityFor(v),kbps=Math.round(Number(v.audio_bitrate||0)/1000);if(q)return q;if(v.codec==='mp3')return {quality:kbps?'MP3 '+kbps:'MP3',mime:'audio/mpeg'};if(v.codec==='aac')return {quality:kbps?'AAC '+kbps:'AAC',mime:'audio/mp4'};return null;}
const isExactCandidate=(n,x)=>Number.isSafeInteger(Number(n))&&Number(n)>0&&x?.status==='verified_local'&&x.verification?.valid===true&&SHA.test(x.verification?.sha256||'')&&qualityFor(x.verification)&&typeof x.organized_path==='string'&&x.catalogue_match?.title&&x.catalogue_match?.artist&&x.catalogue_match?.album&&Number.isFinite(x.catalogue_match?.duration)&&Math.abs(Number(x.verification.duration)-x.catalogue_match.duration)<=2;
export function selectCandidates(progress,upgrades,manifest){
 const by=new Map(manifest.tracks.map(t=>[Number(t.requestNumber),t])),authorized=new Set(manifest.requests.map(r=>Number(r.number))),found=new Map();
 for(const input of [progress.tracks||{},upgrades.tracks||{}])for(const [n,r] of Object.entries(input)){if(!authorized.has(Number(n))||!isExactCandidate(n,r))continue;const old=by.get(Number(n)),q=qualityFor(r.verification),previous=found.get(Number(n));if(old&&(old.sha256===r.verification.sha256||old.quality==='FLAC'||q.quality!=='FLAC'))continue;if(previous&&previous.quality==='FLAC')continue;found.set(Number(n),{number:Number(n),row:r,quality:q.quality,mime:q.mime});}
 return [...found.values()].sort((a,b)=>Number(b.quality==='FLAC')-Number(a.quality==='FLAC')||a.number-b.number);
}
// First vault with room: the stream vault, then each reachable overflow vault in configured order.
export function pickVault(remote,need,cap=CAP){if(remote.used+need<=cap)return remote.stream;for(const o of remote.overflow||[])if(o.used+need<=CAP)return o.repo;return null;}
export function vaultUsage(remote){return [{repo:remote.stream,usedBytes:remote.used,capBytes:CAP,catalogue:true},...(remote.overflow||[]).map(o=>({repo:o.repo,usedBytes:o.used,capBytes:CAP})),...Object.keys(remote.overflowErrors||{}).map(repo=>({repo,unavailable:true}))];}
export async function prepareTrack(api,remote,candidate,file,{cap=CAP}={}){
 const v=candidate.row.verification,match=candidate.row.catalogue_match,q=candidate.owned===true?ownedQuality(v):qualityFor(v);requireCheck(q&&candidate.quality===q.quality,'Unapproved source quality');const pre=await hashFile(file);requireCheck(pre.sha256===v.sha256&&pre.bytes===Number(v.bytes),'Verified source bytes changed');const estimatedParts=pre.bytes<=512*1024?1:1+Math.ceil((pre.bytes-512*1024)/(4*MiB));const need=pre.bytes+16*estimatedParts,target=pickVault(remote,need,cap);requireCheck(target,'Private vault capacity reached; retain source');
 const id=randomBytes(16).toString('hex'),parts=[],entries=[],h=createHash('sha256');let offset=0;const handle=await fs.open(file,'r');
 const send=async i=>{const offset=i&&512*1024+(i-1)*4*MiB,size=Math.min(i===0?512*1024:4*MiB,pre.bytes-offset),buf=Buffer.allocUnsafe(size);let read=0;while(read<size){const r=await handle.read(buf,read,size-read,offset+read);requireCheck(r.bytesRead>0,'Source truncated during publish');read+=r.bytesRead;}const name=id+'-'+i+'.bin',{iv,data}=encrypt(remote.key,buf,id+':'+i);const sha=await api.putBlob(target,data);requireCheck(sha===gitBlobHash(data),'Git blob SHA mismatch');return {buf,part:{file:name,iv,bytes:size,repo:target},entry:{file:name,sha,size:data.length}};};
 try{for await(const {buf,part,entry} of inOrder(estimatedParts,TOGETHER,send)){h.update(buf);parts.push(part);entries.push(entry);offset+=part.bytes;}}
 finally{await handle.close();}
 requireCheck(offset===pre.bytes&&h.digest('hex')===pre.sha256&&(await fs.stat(file)).size===pre.bytes,'Source changed during publish');
 return {entries,target,track:{id,requestNumber:candidate.number,title:match.title,artist:match.artist,album:match.album,duration:v.duration,quality:q.quality,mime:q.mime,sourceSha:candidate.owned===true&&SHA.test(candidate.sourceSha||'')?candidate.sourceSha:pre.sha256,sha256:pre.sha256,bytes:pre.bytes,parts}};
}
export async function verifyPublishedTrack(api,remote,track){
 const read=async i=>{const p=track.parts[i],repo=p.repo||remote.media,meta=remote.trees[repo]?.get(p.file);requireCheck(meta?.size===p.bytes+16,'Published file missing or wrong size');const data=await api.readBlob(repo,meta.sha);requireCheck(gitBlobHash(data)===meta.sha,'Published blob hash mismatch');const plain=decrypt(remote.key,data,p.iv,track.id+':'+i);requireCheck(plain.length===p.bytes,'Published plaintext size mismatch');return plain;};
 const h=createHash('sha256');let bytes=0;for await(const plain of inOrder(track.parts.length,TOGETHER,read)){h.update(plain);bytes+=plain.length;}requireCheck(bytes===track.bytes&&h.digest('hex')===track.sha256,'Published plaintext differs from the source');return true;
}
export async function publishTrack(api,remote,candidate,file,payloadUpdates={},progress=null,features={}){
 const {track,entries,target}=await prepareTrack(api,remote,candidate,file,{cap:remote.manifest.tracks.some(t=>Number(t.requestNumber)===candidate.number)?CAP-1_200_000_000:CAP});const at=remote.manifest.tracks.findIndex(t=>Number(t.requestNumber)===candidate.number),arr=remote.manifest.tracks.slice();if(at>=0){requireCheck(arr[at].quality!=='FLAC'&&track.quality==='FLAC','Only a lossless replacement may replace existing audio');arr[at]=track;}else arr.push(track);
 const manifest={...remote.manifest,...payloadUpdates,tracks:arr.map(t=>{const f=features[String(t.requestNumber)];return f&&!f.unmatched?{...t,features:f}:t;})};
 return commitManifest(api,remote,manifest,entries,track,progress,target);
}
export async function publishCatalogue(api,remote,manifest,progress=null){
 requireCheck(JSON.stringify(manifest.tracks.map(t=>[t.id,t.requestNumber,t.sha256,t.quality,t.mime,t.bytes,t.parts]))===JSON.stringify(remote.manifest.tracks.map(t=>[t.id,t.requestNumber,t.sha256,t.quality,t.mime,t.bytes,t.parts])),'Metadata-only update cannot alter audio or its linkage');
 if(JSON.stringify(manifest)===JSON.stringify(remote.manifest)&&!progress)return {commit:remote.head,confirmed:true,uploadedTracks:remote.manifest.tracks.length,noChange:true,remote};
 return commitManifest(api,remote,manifest,[],null,progress);
}
async function commitParts(api,remote,target,entries,track){
 // Parts land in the overflow vault first; they are inert until the stream vault's catalogue links them.
 const o=(remote.overflow||[]).find(x=>x.repo===target);requireCheck(o,'Unexpected vault repository');await api.private(target,true);
 const next=await api.commit(target,o.head,o.baseTree,entries),info=await api.commitInfo(target,next),tree=await api.tree(target,info.tree.sha);
 for(const [file,meta] of remote.trees[target])requireCheck(tree.get(file)?.sha===meta.sha,'New tree discarded or changed an existing blob');
 for(const x of entries)requireCheck(tree.get(x.file)?.sha===x.sha&&tree.get(x.file)?.size===x.size,'New tree blob mismatch');
 await verifyPublishedTrack(api,{...remote,trees:{...remote.trees,[target]:tree}},track);
 await api.advance(target,o.head,next);await api.private(target,true);requireCheck(await api.head(target)===next,'Overflow vault did not confirm the new commit');
 return tree;
}
async function commitManifest(api,remote,manifest,entries,track,progress,target=remote.stream){
 let trees=remote.trees;if(track&&target!==remote.stream){trees={...trees,[target]:await commitParts(api,remote,target,entries,track)};entries=[];}
 const sealed=sealManifest(remote.header,remote.key,manifest),indexSha=await api.putBlob(remote.stream,sealed);entries.push({file:'vault-index.json',sha:indexSha,size:sealed.length});
 if(progress){const {iv,data}=encrypt(remote.key,Buffer.from(JSON.stringify(progress)),'afterhours-lite-progress-v1');const b=Buffer.from(JSON.stringify({version:1,iv,ciphertext:data.toString('base64')})),sha=await api.putBlob(remote.stream,b);entries.push({file:'lite-progress.json',sha,size:b.length});}
 const [original]=await Promise.all([api.head(remote.media),api.private(remote.stream,true)]);requireCheck(original===remote.mediaHead,'Original media vault changed; stop');const next=await api.commit(remote.stream,remote.head,remote.baseTree,entries);
 const nextInfo=await api.commitInfo(remote.stream,next),nextTree=await api.tree(remote.stream,nextInfo.tree.sha);
 for(const [file,meta] of remote.trees[remote.stream])if(file!=='vault-index.json'&&file!=='lite-progress.json')requireCheck(nextTree.get(file)?.sha===meta.sha,'New tree discarded or changed an existing blob');
 for(const x of entries)requireCheck(nextTree.get(x.file)?.sha===x.sha&&nextTree.get(x.file)?.size===x.size,'New tree blob mismatch');
 if(track){const staged={...remote,trees:{...trees,[remote.stream]:nextTree}};await verifyPublishedTrack(api,staged,track);}
 await api.advance(remote.stream,remote.head,next);
 const [streamHead,mediaHead,committedIndex]=await Promise.all([api.head(remote.stream),api.head(remote.media),api.readBlob(remote.stream,indexSha),api.private(remote.stream,true),api.private(remote.media,false)]);
 requireCheck(streamHead===next&&mediaHead===remote.mediaHead,'Commit changed during confirmation; retain source');
 const hdr=JSON.parse(committedIndex.toString()),actual=JSON.parse(decrypt(remote.key,Buffer.from(hdr.ciphertext,'base64'),hdr.iv,'afterhours-manifest-v1'));
 if(track)requireCheck(actual.tracks.some(t=>t.id===track.id&&t.sha256===track.sha256&&Number(t.requestNumber)===track.requestNumber),'Published catalogue linkage missing');
 // What was just written and read back, in the form loadRemote gives, so the next write need not open everything again.
 // That write still stops if anyone else has moved the branch since (advance).
 const now=track?null:{...remote,raw:committedIndex,manifest:actual,head:next,baseTree:nextInfo.tree.sha,trees:{...trees,[remote.stream]:nextTree}};
 return {commit:next,track,entries,confirmed:true,uploadedTracks:actual.tracks.length,raw:committedIndex,manifest:actual,...(now?{remote:now}:{})};
}
