import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {digest,encrypt,readWorkerProgress} from '../ops-lite/publisher.mjs';
import {publicIPv4,sourceURL,validateRequest,validateAudio} from '../ops-render/core.mjs';
import {eligibleCandidates} from '../ops-render/pilot.mjs';
import {createServer,reserveUsage,ScopedVaultGitHub} from '../ops-render/server.mjs';
for(const ip of ['127.0.0.1','10.1.1.1','172.16.0.1','192.168.0.1','169.254.169.254','100.64.0.1','198.18.0.1','192.0.2.1','::1','224.1.1.1'])assert.equal(publicIPv4(ip),false,ip);
assert(publicIPv4('8.8.8.8'));
const allowed=new Set(['music.example.com']);assert.equal(sourceURL('https://music.example.com/file.flac',allowed).hostname,'music.example.com');
for(const u of ['http://music.example.com/file','https://127.0.0.1/file','https://user:pass@music.example.com/file','https://music.example.com.evil.test/file','https://music.example.com:8443/file'])assert.throws(()=>sourceURL(u,allowed));
const scope=new ScopedVaultGitHub({owner:'test',stream:'stream',media:'media',readToken:'read',token:'write'},true);
scope.reader.call=async()=> 'reader';scope.writer.call=async()=> 'writer';
assert.equal(await scope.call('media',''), 'reader');assert.equal(await scope.call('stream',''), 'writer');
await assert.rejects(()=>scope.call('media','',{method:'POST'}));await assert.rejects(()=>scope.call('other',''));
const progressKey=Buffer.alloc(32,4),envelope=encrypt(progressKey,Buffer.from(JSON.stringify({version:1,updatedAt:'2026-12-15T00:00:00Z',tracks:{1:{status:'queued'},2:{status:'downloading'},3:{status:'failed'},99:{status:'queued'}}})),'afterhours-lite-progress-v1');
const progressBytes=Buffer.from(JSON.stringify({version:1,iv:envelope.iv,ciphertext:envelope.data.toString('base64')}));
const summary=await readWorkerProgress({readBlob:async()=>progressBytes},{stream:'stream',key:progressKey,trees:{stream:new Map([['lite-progress.json',{sha:'test'}]])},manifest:{tracks:[{requestNumber:1}],requests:[{number:1},{number:2},{number:3}]}});
assert.deepEqual(summary.counts,{downloading:1,failed:1});assert.equal(summary.pending,2);assert.equal(summary.updatedAt,'2026-12-15T00:00:00Z');
const pilotReq={artist:'Test Artist',title:'Test Tone',versions:[{artist:'Test Artist',title:'Test Tone',album:'Test Album',duration:2}]};
const files=[{filename:'Test Artist/Test Album/Test Tone.mp3',size:400,length:2,bitRate:320},{filename:'Test Artist/Test Album/Test Tone.flac',size:600,length:2},{filename:'Test Artist/Wrong Album/Test Tone.flac',size:600,length:2},{filename:'Test Artist/Test Album/Test Tone.flac',size:600,length:200}];
assert.equal(eligibleCandidates(pilotReq,[{username:'approved',files}],new Set(['approved']))[0].quality,2);
assert.equal(eligibleCandidates(pilotReq,[{username:'unapproved',files}],new Set(['approved'])).length,0);
assert.equal(eligibleCandidates(pilotReq,[{username:'approved',files}],new Set(['approved'])).length,3);
const tmp=await fs.mkdtemp(path.join(os.tmpdir(),'render-ingest-test-'));const file=path.join(tmp,'tone.flac');
try{
 execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','sine=frequency=440:duration=2','-metadata','title=Test Tone','-metadata','artist=Test Artist','-metadata','album=Test Album','-c:a','flac',file]);
 const audio=await fs.readFile(file),sha=digest(audio),request={number:1,title:'Test Tone',artist:'Test Artist',versions:[{title:'Test Tone',artist:'Test Artist',album:'Test Album',duration:2}]};
 const body={requestNumber:1,sourceUrl:'https://music.example.com/file.flac',expectedSha256:sha,licenseConfirmed:true,licenseBasis:'authorized_https_audio_download_and_private_storage',publish:false};
 const manifest={tracks:[],requests:[request],playlists:[]};
 assert.throws(()=>validateRequest({...body,licenseConfirmed:false},manifest,allowed));assert.throws(()=>validateRequest({...body,requestNumber:2},manifest,allowed));assert.throws(()=>validateRequest({...body,expectedSha256:'wrong'},manifest,allowed));
 const c=await validateAudio(file,request,sha);assert.equal(c.quality,'FLAC');assert.equal(c.row.verification.sha256,sha);
 await assert.rejects(()=>validateAudio(file,{...request,versions:[{...request.versions[0],album:'Incorrect'}]},sha));const alternate=await validateAudio(file,{...request,versions:[{...request.versions[0],album:'Another Album'}]},sha,{allowAlternateRelease:true});assert.equal(alternate.row.catalogue_match.matchType,'alternate_release');assert.equal(alternate.row.catalogue_match.album,'Another Album');assert.equal(alternate.row.verification.album,'Test Album');await assert.rejects(()=>validateAudio(file,{...request,versions:[{...request.versions[0],title:'Test Tone (Live)'}]},sha,{allowAlternateRelease:true}));
 await assert.rejects(()=>validateAudio(file,request,'0'.repeat(64)));
 assert.throws(()=>reserveUsage({renderImportUsage:{month:'2026-12',rawBytesReserved:2_499_999_999}},2,new Date('2026-12-15')));
 let enabled=false,published=0,reservations=0,head='original',state=structuredClone(manifest),probeBlob;
 const server=createServer({config:()=>({bearer:'synthetic-bearer',owner:'test',stream:'stream',media:'media',token:'test-token',readToken:'test-read-token',pass:'test-pass',allowed,enabled}),
 testSoulseekServer:async()=>({reachable:true,scope:'synthetic test'}),makeApi:()=>({private:async()=>{},head:async()=>head,putBlob:async(_repo,b)=>{probeBlob=b;return 'synthetic';},readBlob:async()=>probeBlob}),loadRemote:async()=>({manifest:state,head,key:Buffer.alloc(32,1)}),
 downloadExact:async(_u,f)=>{await fs.writeFile(f,audio);return audio.length;},
 publishCatalogue:async(_api,_remote,next)=>{state=next;head='reserved';reservations++;return {confirmed:true,commit:head};},
 publishTrack:async(_api,_remote,c)=>{published++;state={...state,tracks:[{requestNumber:c.number,sha256:c.row.verification.sha256,quality:c.quality}]};return {confirmed:true,commit:'published',track:{quality:c.quality,bytes:c.row.verification.bytes},uploadedTracks:1};}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port;
 try{
 const send=(b,auth='Bearer synthetic-bearer')=>fetch(url+'/v1/import',{method:'POST',headers:{'Content-Type':'application/json',Authorization:auth},body:JSON.stringify(b)});
 assert.equal((await fetch(url+'/healthz')).status,200);const missingResponse=await fetch(url+'/v1/catalogue',{method:'POST',headers:{Authorization:'Bearer synthetic-bearer'}});assert.equal(missingResponse.status,200);assert.equal((await missingResponse.json()).missing[0].number,1);assert.equal((await fetch(url+'/v1/catalogue',{method:'POST'})).status,401);const pre=await fetch(url+'/v1/preflight',{method:'POST',headers:{Authorization:'Bearer synthetic-bearer'}});assert.equal(pre.status,200);assert.equal((await pre.json()).publisher.verified,true);assert.equal(head,'original');assert.equal((await send(body,'bad')).status,401);assert.equal((await send({...body,publish:true})).status,409);
 let r=await send(body);assert.equal(r.status,200);assert.equal((await r.json()).status,'verified_only');assert.equal(published,0);
 const upload=async(hash=sha,license='authorized')=>fetch(url+'/v1/upload',{method:'POST',headers:{Authorization:'Bearer synthetic-bearer','Content-Type':'application/octet-stream','X-Afterhours-Request-Number':'1','X-Afterhours-SHA256':hash,'X-Afterhours-License':license,'X-Afterhours-Publish':'false'},body:audio});
 r=await upload();assert.equal(r.status,200);assert.equal((await r.json()).status,'verified_only');assert.equal((await upload('0'.repeat(64))).status,422);assert.equal((await upload(sha,'no')).status,422);assert.equal(published,0);
 enabled=true;r=await send({...body,publish:true});assert.equal(r.status,200);assert.equal((await r.json()).status,'published');assert.equal(published,1);assert.equal(reservations,1);const status=await fetch(url+'/v1/status',{method:'POST',headers:{Authorization:'Bearer synthetic-bearer'}});assert.equal((await status.json()).job.phase,'published');assert.equal((await fetch(url+'/v1/status',{method:'POST'})).status,401);
 r=await send({...body,publish:true});assert.equal((await r.json()).status,'already_published');assert.equal(published,1);
 }finally{await new Promise(r=>server.close(r));}
 console.log('Render HTTPS importer tests passed: synthetic FLAC, metadata and hash rejection, allowlist/SSRF, auth, disabled write, quota, mock direct publish and idempotency');
}finally{await fs.rm(tmp,{recursive:true,force:true});}
