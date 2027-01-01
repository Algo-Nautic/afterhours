// Storing a song, from /v1/grab to the confirmed catalogue, against a stand-in for GitHub's own web API.
// Nothing leaves this computer. Every check has to stay, and the waiting must not come back.
// Measure: LATENCY=250 RATE=3 MB=26 node tests/publish-speed.test.mjs   (ms an answer, MB/s a connection, song size)
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';import os from 'node:os';import path from 'node:path';
import {randomBytes,createHash} from 'node:crypto';
import {createServer} from '../ops-render/server.mjs';
import {gitBlobHash,digest,vaultKey,sealManifest,loadRemote,verifyPublishedTrack,ScopedVaultGitHub} from '../ops-lite/publisher.mjs';
const LATENCY=+process.env.LATENCY||4,RATE=+process.env.RATE||2000,MB=+process.env.MB||13,pass='synthetic-test-only',real=globalThis.fetch;
const wait=ms=>new Promise(r=>setTimeout(r,ms)),id=x=>createHash('sha1').update(x).digest('hex');
class Hub{
 constructor(){this.repos={};this.log=[];this.now=0;this.most=0;this.fault=null;for(const r of ['stream','media']){const t=this.tree(new Map());this.repos[r]={head:this.commit(t)};}}
 blobs=new Map();trees=new Map();commits=new Map();
 blob(b){const h=gitBlobHash(b);this.blobs.set(h,b);return h;}
 tree(m){const h=id(JSON.stringify([...m]));this.trees.set(h,m);return h;}
 commit(tree){const h=id(tree+this.commits.size);this.commits.set(h,tree);return h;}
 async fetch(url,o={}){
  const u=new URL(url);if(u.hostname!=='api.github.com')return real(url,o);
  const [, ,,repo,...rest]=u.pathname.split('/'),at='/'+rest.join('/'),post=o.method&&o.method!=='GET',body=o.body?JSON.parse(o.body):null,big=/^\/git\/blobs/.test(at);
  const kind=(o.method||'GET')+' '+(rest.slice(0,2).join('/')||'repo');this.log.push(kind);if(big){this.now++;this.most=Math.max(this.most,this.now);}
  let out,raw=null;const R=this.repos[repo];
  if(at==='/')out={private:this.fault!=='public',full_name:'o/'+repo,permissions:{push:true}};
  else if(at==='/git/ref/heads/main')out={ref:'refs/heads/main',object:{sha:R.head}};
  else if(at==='/git/blobs'){out={sha:this.blob(Buffer.from(body.content,'base64'))};}
  else if(at.startsWith('/git/blobs/')){let b=this.blobs.get(rest[2]);if(this.fault==='corrupt'&&b.length>600000){b=Buffer.from(b);b[9]^=1;}if(/raw/.test(o.headers.Accept))raw=b;else out={encoding:'base64',content:b.toString('base64'),size:b.length};}
  else if(at==='/git/trees'){const m=new Map(this.trees.get(body.base_tree));for(const e of body.tree)m.set(e.path,e.sha);if(this.fault==='lost')m.delete('keep.bin');out={sha:this.tree(m)};}
  else if(at.startsWith('/git/trees/'))out={truncated:false,tree:[...this.trees.get(rest[2])].map(([p,sha])=>({path:p,sha,type:'blob',size:this.blobs.get(sha).length}))};
  else if(at==='/git/commits'){out={sha:this.commit(body.tree)};if(this.fault==='race'&&this.log.filter(x=>x==='POST git/commits').length===2)R.head='0'.repeat(40);}
  else if(at.startsWith('/git/commits/'))out={tree:{sha:this.commits.get(rest[2])}};
  else if(at==='/git/refs/heads/main'&&post){assert.equal(body.force,false);R.head=body.sha;out={};}
  else throw Error('Unexpected call '+kind);
  const text=raw||JSON.stringify(out),bytes=(o.body?.length||0)+text.length;
  await wait(LATENCY+bytes/(RATE*1000));if(big)this.now--;return new Response(text);
 }
}
const tmp=await fs.mkdtemp(path.join(os.tmpdir(),'publish-speed-')),servers=[];
const source=randomBytes(Math.round(MB*1048576)+9),file=path.join(tmp,'s.flac'),sha=digest(source);await fs.writeFile(file,source);
async function store(fault=null){
 const hub=new Hub(),header={version:1,kdf:'PBKDF2-SHA256',iterations:600000,salt:randomBytes(16).toString('base64')},raw=sealManifest(header,vaultKey(pass,header),{tracks:[],requests:[],playlists:[]});
 hub.repos.stream.head=hub.commit(hub.tree(new Map([['vault-index.json',hub.blob(raw)],['keep.bin',hub.blob(Buffer.from('existing'))]])));const before=hub.repos.stream.head;
 globalThis.fetch=(u,o)=>hub.fetch(u,o);
 const c={bearer:'k',owner:'o',stream:'stream',media:'media',overflow:[],token:'t',readToken:'r',pass,enabled:true,soulseekUser:'u',soulseekPass:'p',soulseekPeers:new Set(['x']),allowed:new Set()};
 const s=createServer({config:()=>c,warm:async()=>true,searchSoulseek:async()=>[],runSoulseekGrab:async()=>{throw Error('no');},
  openGrab:async()=>{hub.fault=fault;hub.log.length=0;hub.started=Date.now();return {prepared:{file,bytes:source.length,quality:'FLAC',mime:'audio/flac',sourceSha:sha,verification:{valid:true,codec:'flac',duration:200,sha256:sha,bytes:source.length}},meta:{title:'Song',artist:'Artist',album:'Album'}};}});
 servers.push(s);await new Promise(r=>s.listen(0,'127.0.0.1',r));
 const post=async(route,b)=>(await real('http://127.0.0.1:'+s.address().port+route,{method:'POST',headers:{Authorization:'Bearer k'},body:JSON.stringify(b||{})})).json();
 await post('/v1/grab',{title:'Song',artist:'Artist',album:'Album',duration:200,origin:'Jamendo',licenseConfirmed:true,licenseBasis:'user_authorized_soulseek_download_and_private_cloud_storage'});
 let st;do{await wait(5);st=await post('/v1/status');}while(!st.recentAttempts.length);
 const ms=Date.now()-hub.started,log=[...hub.log];hub.fault=null;return {hub,ms,log,st,before,api:new ScopedVaultGitHub(c,false)};
}
try{
 const r=await store(),count=k=>r.log.filter(x=>x===k).length,parts=1+Math.ceil((source.length-512*1024)/(4*1048576));
 assert.equal(r.st.recentAttempts[0].phase,'published',JSON.stringify(r.st.recentAttempts[0]));
 console.log(`stored ${MB} MB in ${(r.ms/1000).toFixed(1)} s, ${r.log.length} calls, ${r.hub.most} pieces at once`);
 const now=await loadRemote(r.api,{stream:'stream',media:'media',pass});assert.equal(now.manifest.tracks[0].sha256,sha);assert(now.trees.stream.has('keep.bin'));assert.equal(await verifyPublishedTrack(r.api,now,now.manifest.tracks[0]),true);
 assert(now.manifest.renderImportUsage.rawBytesReserved===source.length,'the allowance is written down');
 if(!process.env.OLD){
  assert(r.hub.most>1&&r.hub.most<=3,'pieces travel together, three at most: memory is small there');
  assert.equal(count('POST git/blobs'),parts+2,'each piece once, and the catalogue twice');assert.equal(count('GET git/blobs'),parts+3,'each piece is read back once; the catalogue on opening and after each write');
  assert(r.log.length<=parts*2+40,'no call came back: '+r.log.length);
  // Whatever goes wrong, the song is not listed and the catalogue stays readable.
  for(const fault of ['corrupt','lost','race','public']){const x=await store(fault);assert.equal(x.st.recentAttempts[0].phase,'failed',fault);if(fault==='race')continue;const m=await loadRemote(x.api,{stream:'stream',media:'media',pass});assert.equal(m.manifest.tracks.length,0,fault);assert(m.trees.stream.has('keep.bin'),fault);}
 }
 console.log('publish-speed ok');
}finally{globalThis.fetch=real;for(const s of servers)s.close();await fs.rm(tmp,{recursive:true,force:true});}
