// scripts/vault-backup.mjs: copies every encrypted file, resumes, spots damage, keeps old song lists, refuses a bad download.
import assert from 'node:assert/strict';import fs from 'node:fs/promises';import os from 'node:os';import path from 'node:path';import {randomBytes} from 'node:crypto';
import {backup,REPOS} from '../scripts/vault-backup.mjs';import {gitBlobHash} from '../ops-lite/publisher.mjs';
const dir=await fs.mkdtemp(path.join(os.tmpdir(),'ah-backup-'));
try{
 assert.equal(new Set(REPOS).size,50);
 const id=c=>c.repeat(32),repos={a:{[id('a')+'-0.bin']:randomBytes(900),[id('a')+'-1.bin']:randomBytes(700),'vault-index.json':Buffer.from('{"v":1}'),'README.md':Buffer.from('x')},b:{}};
 let blobs=0,garble=false;const api=async(p,raw)=>{const [repo,,kind,sha]=p.split('/');if(kind==='trees')return {truncated:false,tree:Object.entries(repos[repo]).map(([n,b])=>({path:n,type:'blob',sha:gitBlobHash(b),size:b.length}))};
  assert(raw);blobs++;const b=Object.values(repos[repo]).find(b=>gitBlobHash(b)===sha);if(!garble)return b;const c=Buffer.from(b);c[0]^=1;return c};
 const go=o=>backup({api,dir,repos:['a','b'],...o});
 let r=await go();assert.deepEqual([r.files,r.copied,r.failed.length],[3,3,0]);assert.deepEqual(await fs.readFile(path.join(dir,'a',id('a')+'-0.bin')),repos.a[id('a')+'-0.bin']);
 blobs=0;r=await go();assert.equal(r.copied,0);assert.equal(blobs,0,'a second run downloads nothing');assert.equal((await go({check:true})).bad.length,0);
 const f=path.join(dir,'a',id('a')+'-1.bin'),x=await fs.readFile(f);x[5]^=1;await fs.writeFile(f,x);assert.deepEqual((await go({check:true})).bad,['a/'+id('a')+'-1.bin'],'one changed byte is found');
 await fs.rm(f);garble=true;r=await go();assert.equal(r.failed.length,1);assert.equal(await fs.stat(f).catch(()=>null),null,'a damaged download is not kept');garble=false;
 repos.a['vault-index.json']=Buffer.from('{"v":2}');r=await go();assert.equal(r.copied,2);assert.equal((await fs.readdir(path.join(dir,'a'))).filter(n=>n.startsWith('vault-index.json')).length,2,'the older song list is kept');
 await assert.rejects(()=>backup({api:async()=>({truncated:true,tree:[]}),dir,repos:['a']}),/incomplete/);
 const gone=async(p,raw)=>{if(p.startsWith('c/'))throw Object.assign(Error('GitHub answered 404'),{status:404});return api(p,raw)};
 r=await backup({api:gone,dir,repos:['a','b','c']});assert.deepEqual(r.absent,['c'],'a repo that does not exist yet is skipped and reported');await assert.rejects(()=>backup({api:gone,dir,repos:['c','a','b']}),/404/,'a main vault must be there');
 console.log('vault-backup: ok');
}finally{await fs.rm(dir,{recursive:true,force:true})}
