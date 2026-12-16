// In-app request → register → queued Soulseek download → publish, with mocks only (no network, no vault writes).
import assert from 'node:assert/strict';
import {createServer} from '../ops-render/server.mjs';
const rec={recordingId:'11111111-1111-1111-1111-111111111111',releaseId:'22222222-2222-2222-2222-222222222222',title:'New Song',artist:'New Artist',album:'New Album',duration:200,licenseConfirmed:true,licenseBasis:'user_authorized_soulseek_download_and_private_cloud_storage',updatedAt:1};
let state={tracks:[],requests:[{number:1,title:'Old',artist:'A',versions:[{title:'Old',artist:'A',album:'X',duration:100}]}],playlists:[]},head='h0',commits=0,pilots=[],warms=[],release;
const gate=new Promise(r=>release=r);
const server=createServer({
 config:()=>({bearer:'k',owner:'o',stream:'s',media:'m',token:'t',readToken:'r',pass:'p',enabled:true,soulseekUser:'u',soulseekPass:'pw',soulseekPeers:new Set(['any_licensed_peer']),allowed:new Set()}),
 makeApi:()=>({}),
 loadRemote:async()=>({manifest:structuredClone(state),head,key:Buffer.alloc(32)}),
 publishCatalogue:async(_a,remote,next)=>{assert.equal(remote.head,head,'writes must start from the live head');state=next;head='h'+(++commits);return {confirmed:true,commit:head};},
 publishTrack:async(_a,remote,c)=>{assert.equal(remote.head,head);state={...state,tracks:[...state.tracks,{requestNumber:c.number,quality:c.quality}]};head='h'+(++commits);return {confirmed:true,commit:head,track:{quality:c.quality,bytes:10},uploadedTracks:state.tracks.length};},
 warm:async o=>{warms.push(o.username);return true;},
 runSoulseekPilot:async({request,stage})=>{pilots.push(request.number);stage('searching Soulseek');await gate;return {sha:'x',file:'/dev/null',bytes:10,candidate:{number:request.number,quality:'FLAC',row:{verification:{bytes:10}}}};},
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port;
const post=(route,body,auth='Bearer k',extra={})=>fetch(url+route,{method:'POST',headers:{Authorization:auth,'Content-Type':'application/json',...extra},body:JSON.stringify(body||{})});
// CORS: app origin allowed, others refused
let r=await fetch(url+'/v1/request',{method:'OPTIONS',headers:{Origin:'https://algo-nautic.github.io'}});assert.equal(r.status,204);assert.equal(r.headers.get('access-control-allow-origin'),'https://algo-nautic.github.io');
r=await fetch(url+'/v1/request',{method:'OPTIONS',headers:{Origin:'https://evil.example'}});assert.equal(r.status,403);
r=await post('/v1/status',{},'Bearer k',{Origin:'https://evil.example'});assert.equal(r.headers.get('access-control-allow-origin'),null);
// warm: auth required, injected warm called
assert.equal((await post('/v1/warm',{},'Bearer bad')).status,401);assert.equal(warms.length,0);
r=await post('/v1/warm',{},'Bearer k',{Origin:'https://algo-nautic.github.io'});assert.equal(r.status,200);let w=await r.json();assert.equal(w.ok,true);assert.equal(w.soulseek,'warming');assert.equal(w.busy,false);assert.deepEqual(w.queue,[]);assert.deepEqual(warms,['u']);
await new Promise(r=>setTimeout(r,20));assert.equal((await (await post('/v1/warm')).json()).soulseek,'ready');
// auth + authorization checks
assert.equal((await post('/v1/request',rec,'Bearer bad')).status,401);
assert.equal((await post('/v1/request',{...rec,licenseConfirmed:false})).status,422);
// request → registered with autoDownload and download starts
const warmsBefore=warms.length;r=await post('/v1/request',rec,'Bearer k',{Origin:'https://algo-nautic.github.io'});const j=await r.json();
assert.equal(r.status,202);assert.equal(j.requestNumber,2);assert.equal(r.headers.get('access-control-allow-origin'),'https://algo-nautic.github.io');
assert.equal(state.requests.find(x=>x.number===2).discovery.autoDownload,true);
await new Promise(r=>setTimeout(r,50));assert.deepEqual(pilots,[2]);assert.ok(warms.length>warmsBefore,'enqueue warms the client');
let st=await (await post('/v1/status')).json();assert.equal(st.job.requestNumber,2);assert.equal(st.job.phase,'searching Soulseek');
// a second request while the first downloads: registration commits safely, then queues
r=await post('/v1/request',{...rec,recordingId:'33333333-3333-3333-3333-333333333333',title:'Second'});assert.equal(r.status,202);assert.equal((await r.json()).requestNumber,3);
st=await (await post('/v1/status')).json();assert.deepEqual(st.queue,[3]);
// repeat of the same request does not duplicate
r=await post('/v1/request',rec);assert.equal((await r.json()).requestNumber,2);
release();
for(let i=0;i<50&&state.tracks.length<2;i++)await new Promise(r=>setTimeout(r,20));
assert.deepEqual(state.tracks.map(t=>t.requestNumber),[2,3]);assert.deepEqual(pilots,[2,3]);
// already in library → no new download
r=await post('/v1/request',rec);assert.equal((await r.json()).status,'in_library');
// resume after wake: an autoDownload request still missing is picked up
// resume first relabels a Soulseek track published under the file's own album tag with the requested album
state={...state,tracks:state.tracks.map(t=>t.requestNumber===2?{...t,album:'DJ Pool - Not For Sale'}:t.requestNumber===3?{...t,album:'New Album'}:t)};
state.requests.push({number:4,title:'Pending',artist:'B',versions:[{title:'Pending',artist:'B',album:'Y',duration:120}],discovery:{autoDownload:true}});
assert.equal(await server.resume(),1);
for(let i=0;i<50&&state.tracks.length<3;i++)await new Promise(r=>setTimeout(r,20));
assert.deepEqual(state.tracks.map(t=>t.requestNumber),[2,3,4]);
assert.deepEqual(state.tracks.map(t=>t.album),['New Album','New Album',undefined]);
// an older request without a discovery record gets flagged when the app sends it, so resume retries it
state.requests.push({number:5,title:'Legacy',artist:'C',versions:[{title:'Legacy',artist:'C',album:'Z',duration:150}]});
r=await post('/v1/request',{...rec,recordingId:'55555555-5555-5555-5555-555555555555',title:'Legacy',artist:'C',album:'Z',duration:150});assert.equal((await r.json()).requestNumber,5);
assert.equal(state.requests.find(x=>x.number===5).discovery.autoDownload,true);
for(let i=0;i<50&&state.tracks.length<4;i++)await new Promise(r=>setTimeout(r,20));
assert.deepEqual(state.tracks.map(t=>t.requestNumber),[2,3,4,5]);
server.close();console.log('Render in-app request tests passed: CORS, auth, register+autoDownload, queue order, no duplicate, in-library, resume');
