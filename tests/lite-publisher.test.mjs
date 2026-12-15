import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {randomBytes} from 'node:crypto';
import {gitBlobHash,digest,vaultKey,sealManifest,loadRemote,selectCandidates,publishTrack,publishCatalogue,verifyPublishedTrack} from '../ops-lite/publisher.mjs';

class FakeGit {
 constructor(){this.blobs=new Map();this.trees=new Map();this.commits=new Map();this.heads=new Map();this.maxBlob=0;this.advanceCount=0;this.reject=false;this.corrupt=false;this.isPrivate=true;this.dropExisting=false;}
 async private(){if(!this.isPrivate)throw Error('public');}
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
 console.log('Lite publisher tests passed: exact plaintext SHA, bounded chunk size, retained blobs, atomic ref advance, race/corruption/public/source guards');
}finally{await fs.rm(tmp,{recursive:true,force:true})}
