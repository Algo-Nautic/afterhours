import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {randomBytes} from 'node:crypto';
import {gitBlobHash,digest,vaultKey,sealManifest,loadRemote,selectCandidates,publishTrack,publishCatalogue,verifyPublishedTrack,pickVault,vaultUsage,OVERFLOW} from '../ops-lite/publisher.mjs';

class FakeGit {
 constructor(){this.blobs=new Map();this.trees=new Map();this.commits=new Map();this.heads=new Map();this.maxBlob=0;this.advanceCount=0;this.reject=false;this.corrupt=false;this.isPrivate=true;this.dropExisting=false;}
 async private(repo){if(!this.isPrivate)throw Error('public');if(this.missing?.has(repo))throw Error('GitHub GET failed: HTTP 404');}
 async putBlob(repo,b){this.maxBlob=Math.max(this.maxBlob,b.length);const h=gitBlobHash(b);this.blobs.set(h,Buffer.from(b));return h;}
 async readBlob(repo,h){const b=this.blobs.get(h);if(!b)throw Error('missing');return this.corrupt&&b.length>500000?Buffer.concat([Buffer.from([b[0]^1]),b.subarray(1)]):Buffer.from(b);}
 async head(repo){return this.heads.get(repo);}
 async commitInfo(repo,sha){return this.commits.get(sha);}
 async tree(repo,sha){return new Map(this.trees.get(sha));}
 async commit(repo,parent,base,entries){const tree=new Map(this.trees.get(base));if(this.dropExisting)tree.delete('keep.bin');for(const e of entries)tree.set(e.file,{path:e.file,sha:e.sha,size:this.blobs.get(e.sha).length});const id='tree-'+this.trees.size;this.trees.set(id,tree);const c='commit-'+this.commits.size;this.commits.set(c,{tree:{sha:id}});return c;}
 async advance(repo,parent,commit){if(this.reject||this.heads.get(repo)!==parent)throw Error('Concurrent publisher detected');this.heads.set(repo,commit);this.advanceCount++;}
 async init(pass){const h={version:1,kdf:'PBKDF2-SHA256',iterations:600000,salt:randomBytes(16).toString('base64')},key=vaultKey(pass,h),m={tracks:[],requests:[{number:1,title:'Test',artist:'Artist',versions:[]}],playlists:[],statsSync:{endpoint:'mock',secret:'mock'}};const raw=sealManifest(h,key,m),sha=await this.putBlob('stream',raw),keep=await this.putBlob('stream',Buffer.from('existing data'));this.trees.set('ts',new Map([['vault-index.json',{sha,size:raw.length}],['keep.bin',{sha:keep,size:13}]]));this.trees.set('tm',new Map());this.commits.set('cs',{tree:{sha:'ts'}});this.commits.set('cm',{tree:{sha:'tm'}});this.heads.set('stream','cs');this.heads.set('media','cm');}
}
const tmp=await fs.mkdtemp(path.join(os.tmpdir(),'afterhours-lite-test-'));
try{
 const source=randomBytes(9*1024*1024+9),file=path.join(tmp,'test.flac');await fs.writeFile(file,source);const sha=digest(source),candidate={number:1,quality:'FLAC',row:{status:'verified_local',organized_path:file,verification:{valid:true,codec:'flac',sha256:sha,bytes:source.length,duration:120},catalogue_match:{title:'Test',artist:'Artist',album:'Album',duration:120}}};
 const pass='synthetic-test-only',api=new FakeGit();await api.init(pass);
 const remote=await loadRemote(api,{stream:'stream',media:'media',pass,write:true});
 const selected=selectCandidates({tracks:{'1':candidate.row,'2':candidate.row}}, {},remote.manifest);assert.equal(selected.length,1);
 const result=await publishTrack(api,remote,candidate,file,{}, {version:1,tracks:{1:{status:'verified_local'}}});assert.equal(result.confirmed,true);assert.equal(result.uploadedTracks,1);assert.equal(api.advanceCount,1);assert.equal(result.track.sha256,sha);assert(api.maxBlob<=4*1024*1024+16);
 const current=await loadRemote(api,{stream:'stream',media:'media',pass});assert.equal(current.manifest.statsSync.secret,'mock');assert(current.trees.stream.has('keep.bin'));assert(current.trees.stream.has('lite-progress.json'));assert.equal(await verifyPublishedTrack(api,current,current.manifest.tracks[0]),true);assert.equal(selectCandidates({tracks:{'1':candidate.row}}, {},current.manifest).length,0);assert.deepEqual(await fs.readFile(file),source);const meta=await publishCatalogue(api,current,{...current.manifest,playlists:[{name:'Test playlist',tracks:[]}]});assert.equal(meta.confirmed,true);assert.equal(meta.uploadedTracks,1);const afterwards=await loadRemote(api,{stream:'stream',media:'media',pass});assert.equal(afterwards.manifest.playlists[0].name,'Test playlist');assert.equal(afterwards.manifest.tracks[0].sha256,sha);await assert.rejects(()=>publishCatalogue(api,afterwards,{...afterwards.manifest,tracks:[{...afterwards.manifest.tracks[0],requestNumber:999}]}));
 for(const fault of ['reject','corrupt','dropExisting']){const a=new FakeGit();await a.init(pass);const old=await loadRemote(a,{stream:'stream',media:'media',pass,write:true});a[fault]=true;await assert.rejects(()=>publishTrack(a,old,candidate,file));assert.equal(a.advanceCount,0);assert.equal(await a.head('stream'),'cs');}
 const reject=new FakeGit();await reject.init(pass);reject.isPrivate=false;await assert.rejects(()=>loadRemote(reject,{stream:'stream',media:'media',pass}));
 const altered={...candidate,row:{...candidate.row,verification:{...candidate.row.verification,sha256:'0'.repeat(64)}}};const check=new FakeGit();await check.init(pass);const old=await loadRemote(check,{stream:'stream',media:'media',pass,write:true});await assert.rejects(()=>publishTrack(check,old,altered,file));assert.equal(check.advanceCount,0);
 {// Overflow: a full stream vault sends parts to the first reachable overflow vault; the catalogue stays in stream.
  const o=new FakeGit();await o.init(pass);o.trees.set('to',new Map([['README.md',{sha:'readme',size:10}]]));o.commits.set('co',{tree:{sha:'to'}});o.heads.set('stream-2','co');o.missing=new Set(['media-2']);
  const opts={stream:'stream',media:'media',overflow:['media-2','stream-2'],pass,write:true},before=await loadRemote(o,opts);
  assert.deepEqual(before.overflow.map(x=>x.repo),['stream-2']);assert(before.overflowErrors['media-2']);assert.equal(pickVault(before,100),'stream');
  before.used=4*1024**3;assert.equal(pickVault(before,100),'stream-2');assert.equal(vaultUsage(before).find(v=>v.repo==='media-2').unavailable,true);
  const r=await publishTrack(o,before,candidate,file);assert.equal(r.confirmed,true);assert(r.track.parts.every(p=>p.repo==='stream-2'));assert.equal(o.advanceCount,2);
  const after=await loadRemote(o,opts);assert.equal(after.manifest.tracks[0].parts[0].repo,'stream-2');assert(after.trees['stream-2'].has(r.track.parts[0].file));assert(!after.trees.stream.has(r.track.parts[0].file));assert(after.trees['stream-2'].has('README.md'));assert.equal(await verifyPublishedTrack(o,after,after.manifest.tracks[0]),true);assert(after.overflow[0].used>source.length);
  const none=new FakeGit();await none.init(pass);const full=await loadRemote(none,{stream:'stream',media:'media',pass,write:true});full.used=4*1024**3;await assert.rejects(()=>publishTrack(none,full,candidate,file),/capacity reached/);assert.equal(none.advanceCount,0);
  await assert.rejects(()=>loadRemote(o,{...opts,overflow:['stream']}),/independent/);
 }
 {// 50 repos: only the vaults that hold songs and the first with room are opened, and a full vault hands over to the next.
  assert.equal(new Set(['afterhours-stream','afterhours-media',...OVERFLOW]).size,50);assert.equal(OVERFLOW.at(-1),'afterhours-stream-48');
  const app=await fs.readFile(new URL('../vault.js',import.meta.url),'utf8'),allowed=new Function('return '+/const allowedRepos=(new Set\(.+\));/.exec(app)[1])();assert.deepEqual([...allowed].sort(),['afterhours-stream','afterhours-media',...OVERFLOW].sort(),'the app and the importer know the same repos');
  const o=new FakeGit();await o.init(pass);const names=Array.from({length:48},(_,i)=>'v'+i),seen=[];for(const n of names){o.trees.set('t-'+n,new Map());o.commits.set('c-'+n,{tree:{sha:'t-'+n}});o.heads.set(n,'c-'+n);}
  const head=o.head.bind(o);o.head=async r=>{seen.push(r);return head(r);};const opts={stream:'stream',media:'media',overflow:names,pass,write:true};
  const a=await loadRemote(o,opts);assert.deepEqual(a.overflow.map(x=>x.repo),['v0']);assert(!seen.includes('v1'));
  a.used=4*1024**3;const r=await publishTrack(o,a,candidate,file);assert(r.track.parts.every(p=>p.repo==='v0'));
  o.trees.get((await o.commitInfo('v0',o.heads.get('v0'))).tree.sha).set('big.bin',{sha:'big',size:3.6*1024**3});o.trees.set('t-v1',new Map([['full.bin',{sha:'full',size:3.7*1024**3}]]));seen.length=0;
  const b=await loadRemote(o,opts);assert.deepEqual(b.overflow.map(x=>x.repo),['v0','v1','v2'],'a full empty-handed vault is passed over');assert(!seen.includes('v3'));b.used=4*1024**3;assert.equal(pickVault(b,200*1024**2),'v2');
 }
 console.log('Lite publisher tests passed: overflow vaults, exact plaintext SHA, bounded chunk size, retained blobs, atomic ref advance, race/corruption/public/source guards');
}finally{await fs.rm(tmp,{recursive:true,force:true})}
