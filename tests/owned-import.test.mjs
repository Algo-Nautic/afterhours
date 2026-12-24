// Owned-file import end to end: real audio files, the real server and publisher, and an in-memory vault.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import {execFileSync} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {gitBlobHash,digest,vaultKey,sealManifest,loadRemote,verifyPublishedTrack,decrypt} from '../ops-lite/publisher.mjs';
import {createServer} from '../ops-render/server.mjs';
class Git{
 constructor(){this.blobs=new Map();this.trees=new Map();this.commits=new Map();this.heads=new Map();}
 async private(){}
 async putBlob(_r,b){const h=gitBlobHash(b);this.blobs.set(h,Buffer.from(b));return h;}
 async readBlob(_r,h){return Buffer.from(this.blobs.get(h));}
 async head(r){return this.heads.get(r);}
 async commitInfo(_r,s){return this.commits.get(s);}
 async tree(_r,s){return new Map(this.trees.get(s));}
 async commit(_r,_p,base,entries){const t=new Map(this.trees.get(base));for(const e of entries)t.set(e.file,{path:e.file,sha:e.sha,size:this.blobs.get(e.sha).length});const id='t'+this.trees.size;this.trees.set(id,t);const c='c'+this.commits.size;this.commits.set(c,{tree:{sha:id}});return c;}
 async advance(r,parent,commit){if(this.heads.get(r)!==parent)throw Error('Concurrent publisher detected');this.heads.set(r,commit);}
}
const pass='synthetic',git=new Git(),header={version:1,kdf:'PBKDF2-SHA256',iterations:600000,salt:randomBytes(16).toString('base64')};
const raw=sealManifest(header,vaultKey(pass,header),{tracks:[],requests:[{number:7,title:'Wanted Song',artist:'Artist',versions:[{title:'Wanted Song',artist:'Artist',album:'Wanted Album',duration:3}]}],playlists:[]});
git.trees.set('s',new Map([['vault-index.json',{sha:await git.putBlob('',raw),size:raw.length}]]));git.trees.set('m',new Map());git.commits.set('s0',{tree:{sha:'s'}});git.commits.set('m0',{tree:{sha:'m'}});git.heads.set('stream','s0');git.heads.set('media','m0');
const open=()=>loadRemote(git,{stream:'stream',media:'media',pass});
const tmp=await fs.mkdtemp(path.join(os.tmpdir(),'owned-test-'));
const make=(name,freq,args,tags={})=>{const f=path.join(tmp,name);execFileSync('ffmpeg',['-v','error','-f','lavfi','-i',`sine=frequency=${freq}:duration=3`,'-ac','2',...Object.entries(tags).flatMap(([k,v])=>['-metadata',k+'='+v]),...args,f]);return f;};
let enabled=true;
const server=createServer({config:()=>({bearer:'k',owner:'o',stream:'stream',media:'media',token:'t',readToken:'r',pass,enabled,allowed:new Set()}),makeApi:()=>git});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port;
const send=async(buf,meta,h={})=>{const r=await fetch(url+'/v1/owned',{method:'POST',headers:{Authorization:'Bearer k','X-Afterhours-SHA256':digest(buf),'X-Afterhours-License':'owned','X-Afterhours-Meta':Buffer.from(JSON.stringify(meta)).toString('base64url'),...h},body:buf});return {code:r.status,...await r.json()};};
const M=(title,album='Album')=>({title,artist:'Artist',album});
try{
 const T={title:'Héllo केसरिया',artist:'Artist A',album:'Album B'};
 const files={wav:make('w.wav',300,['-c:a','pcm_s24le']),alac:make('a.m4a',310,['-c:a','alac'],T),aac:make('c.m4a',320,['-c:a','aac','-b:a','128k'],T),mp3:make('m.mp3',330,['-c:a','libmp3lame','-b:a','192k'],T),flac:make('f.flac',340,[],T),ogg:make('o.ogg',350,['-c:a','libopus'])};
 const B={};for(const k in files)B[k]=await fs.readFile(files[k]);

 // Tag reading in the player
 const sandbox={window:{},document:{querySelector:()=>null},localStorage:{getItem:()=>null},TextDecoder,TextEncoder,setTimeout,crypto,fetch};
 vm.runInNewContext(await fs.readFile(new URL('../import.js',import.meta.url),'utf8'),sandbox);const tags=async(b,name)=>({...await sandbox.window.AfterhoursImport._tags(new File([b],name))});
 for(const k of ['alac','aac','mp3','flac'])assert.deepEqual(await tags(B[k],'x.'+k),T,k+' tags');
 const v23=await fs.readFile(make('m3.mp3',330,['-c:a','libmp3lame','-id3v2_version','3'],T));assert.deepEqual(await tags(v23,'x.mp3'),T,'ID3v2.3 UTF-16');
 assert.deepEqual(await tags(B.wav,'03 - Some Artist - Some Title.wav'),{title:'Some Title',artist:'Some Artist',album:''});
 assert.equal((await tags(B.wav,'99 Problems.wav')).title,'99 Problems');assert.equal((await tags(B.wav,'01 Intro.wav')).title,'Intro');
 assert.equal((await tags(Buffer.from('ID3garbage'),'Broken.mp3')).title,'Broken');

 // Refusals write nothing
 const before=git.heads.get('stream');
 assert.equal((await send(B.flac,M('X'),{Authorization:'Bearer no'})).code,401);
 assert.match((await send(B.flac,M('X'),{'X-Afterhours-License':'no'})).error,/own this file/);
 assert.match((await send(B.flac,{title:'X'})).error,/title and an artist/);
 assert.match((await send(B.ogg,M('X'))).error,/format isn’t supported/);
 assert.match((await send(Buffer.from('not audio at all'),M('X'))).error,/not readable audio/);
 assert.equal((await send(B.flac,M('X'),{'X-Afterhours-SHA256':'0'.repeat(64)})).code,422);
 enabled=false;assert.equal((await send(B.flac,M('X'))).code,409);enabled=true;
 assert.equal(git.heads.get('stream'),before,'no refused file touched the vault');

 // Every format, two at a time, stored encrypted and readable
 const [a,b]=await Promise.all([send(B.wav,M('Wav')),send(B.alac,M('Alac'))]);assert.equal(a.status,'published',JSON.stringify(a));assert.equal(a.quality,'FLAC');assert.equal(b.quality,'FLAC');
 assert.match((await send(B.mp3,M('Mp3'))).quality,/^MP3 19\d$/);assert.match((await send(B.aac,M('Aac'))).quality,/^AAC \d+$/);
 let r=await open();assert.equal(r.manifest.tracks.length,4);for(const t of r.manifest.tracks)assert(await verifyPublishedTrack(git,r,t));
 const plain=t=>Buffer.concat(t.parts.map((p,i)=>decrypt(r.key,git.blobs.get(r.trees.stream.get(p.file).sha),p.iv,t.id+':'+i)));
 const aac=r.manifest.tracks.find(t=>t.title==='Aac'),ab=plain(aac);assert.equal(aac.mime,'audio/mp4');assert(ab.indexOf('moov')<ab.indexOf('mdat'),'AAC can start before it is fully loaded');
 const wavOut=path.join(tmp,'out.flac');await fs.writeFile(wavOut,plain(r.manifest.tracks.find(t=>t.title==='Wav')));const md5=f=>execFileSync('ffmpeg',['-v','error','-i',f,'-c:a','pcm_s32le','-f','md5','-']).toString();assert.equal(md5(wavOut),md5(files.wav),'WAV to FLAC is bit-exact');
 assert.equal(r.manifest.playlists.find(p=>p.id==='afterhours-imports').tracks.length,4);assert(r.manifest.requests.every(x=>!x.discovery),'imports never queue a download');
 assert(r.manifest.renderImportUsage.rawBytesReserved>0);

 // Same file again, already-owned check, lossless upgrade, and filling a wanted slot
 assert.equal((await send(B.wav,M('Other name'))).status,'in_library');
 const chk=await (await fetch(url+'/v1/owned-check',{method:'POST',headers:{Authorization:'Bearer k'},body:JSON.stringify({hashes:[digest(B.wav),digest(B.flac)]})})).json();assert.deepEqual(chk.have,[digest(B.wav)]);
 assert.equal((await send(B.flac,M('Mp3'))).status,'published');r=await open();assert.equal(r.manifest.tracks.length,4);assert.equal(r.manifest.tracks.find(t=>t.title==='Mp3').quality,'FLAC');
 const other=await fs.readFile(make('w2.flac',360,[]));const w=await send(other,M('wanted song','Greatest Hits'));assert.equal(w.requestNumber,7);assert.equal(w.album,'Wanted Album');
 const cors=await fetch(url+'/v1/owned',{method:'OPTIONS',headers:{Origin:'https://algo-nautic.github.io'}});assert.match(cors.headers.get('access-control-allow-headers'),/X-Afterhours-Meta/);
 console.log('Owned import tests passed');
}finally{await new Promise(r=>server.close(r));await fs.rm(tmp,{recursive:true,force:true});}
