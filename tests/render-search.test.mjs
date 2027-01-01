// Free-text Soulseek search: files become songs, and the route is private, polled and never downloads. Mocks only.
import assert from 'node:assert/strict';
import {describeFile,groupFiles,collectResponses,searchGroups} from '../ops-render/pilot.mjs';
import {createServer} from '../ops-render/server.mjs';
const d=f=>{const x=describeFile(f);return [x.title,x.artist,x.album]};
assert.deepEqual(d('@@a\\Music\\Radiohead\\OK Computer\\02 - Karma Police.flac'),['Karma Police','Radiohead','OK Computer']);
assert.deepEqual(d('@@a\\x\\Radiohead - OK Computer - 06 - Karma_Police.mp3'),['Karma Police','Radiohead','x']);
assert.deepEqual(d('m\\Jay-Z\\Black\\99 Problems.flac'),['99 Problems','Jay-Z','Black'],'a number can be part of the name');
assert.deepEqual(d('m\\Jay-Z\\Black\\1-09 99 Problems.flac'),['99 Problems','Jay-Z','Black']);
assert.deepEqual(d('m\\Oasis\\B\\01. Wonderwall - Live.flac'),['Wonderwall (Live)','Oasis','B']);
assert.deepEqual(d('song.mp3'),['song','','']);
const file=(filename,o={})=>({filename,size:5e6,bitRate:320,length:200,...o}),any=new Set(['any_licensed_peer']);
const res=[{username:'A',files:[file('m\\X\\Al\\01 - Song.mp3'),file('m\\X\\Al\\01 - Song.flac',{length:202}),file('m\\X\\Al\\02 - Song (Live).mp3'),file('m\\X\\Al\\Low.mp3',{bitRate:128}),file('m\\X\\Al\\cover.jpg')]},
 {username:'B',files:[file('m\\X\\Other\\Song.mp3',{length:undefined}),file('m\\X\\Other\\Song.mp3',{length:201}),file('m\\X\\Other\\Song.mp3',{length:300})]}];
const g=groupFiles(res,any);
assert.deepEqual(g.map(x=>[x.title,x.duration,x.format,x.peers]),[['Song',200,'FLAC',2],['Song (Live)',200,'MP3 320',1],['Song',300,'MP3 320',1],['Low',200,'MP3 128',1]],'every audio file is listed, pictures are not');
assert(!JSON.stringify(g).includes('users')&&!g.some(x=>'username' in x),'peers are counted, not named');
assert.deepEqual(groupFiles(res,new Set(['b'])).map(x=>x.peers),[1,1],'only approved peers');

// slskd shows what it found only once a search has ended: a busy search is ended first, then read, then removed.
{let t=0,ended=null,log=[],busyOnce=true;const nap=async ms=>{t+=ms;},now=()=>t;
 const api=async(route,method='GET')=>{log.push(method+' '+route);if(method==='POST'){if(busyOnce){busyOnce=false;throw Error('429');}return {id:'s1'};}if(method==='PUT'){ended=t+1500;return null;}if(method==='DELETE')return null;
  const over=ended!==null&&t>=ended;if(route.endsWith('/responses'))return over?[{username:'a'}]:[];return {isComplete:ended!==null,endedAt:over?'x':null};};
 assert.deepEqual(await collectResponses({api,text:'x',nap,now}),[{username:'a'}]);assert(t<20000);assert.equal(log.filter(x=>x.startsWith('POST')).length,2,'a refused start is tried again');
 assert(log.indexOf('PUT /searches/s1')<log.indexOf('GET /searches/s1/responses')&&log.at(-1)==='DELETE /searches/s1',log.join());
 await assert.rejects(collectResponses({api:async(r,m)=>m==='POST'?{id:'s'}:null,text:'x',nap,now}),/did not finish/);}

// A short search before the full one: its songs are shown early and keep their places; either one may fail.
{const many=(...names)=>names.map(([u,t,l=200])=>({username:u,files:[file('m\\X\\Al\\'+t+'.mp3',{length:l})]})),names=g=>g.map(x=>[x.title,x.users.size]);
 const go=async(quick,full)=>{const shown=[],asks=[];let out;try{out=names(await searchGroups({api:null,text:'x',peers:any,onGroups:g=>shown.push(names(g)),collect:async o=>{asks.push(o);const short=!!o.limits;await new Promise(r=>setTimeout(r,short?1:20));const r=short?quick:full;if(!r)throw Error('down');return r;}}));}catch(e){out=e.message;}return {shown,out,asks};};
 let x=await go(many(['a','One'],['b','Two'],['c','Gone']),many(['a','One'],['b','Two'],['d','Two'],['e','New'],['f','New'],['g','New']));
 assert.deepEqual(x.shown,[[['One',1],['Two',1],['Gone',1]]]);assert.deepEqual(x.out,[['One',1],['Two',2],['Gone',1],['New',3]],'places stay, peers are counted again, new songs follow');
 assert(x.asks[0].limits.responseLimit<=50&&x.asks[0].wait<=3000&&!x.asks[1].limits,'one short, then one full');
 x=await go(many(['a','one',200]),many(['b','One',202],['a','one',202]));assert.deepEqual(x.out,[['one',2]],'the row keeps the name it was shown with');
 x=await go(null,many(['a','One']));assert.deepEqual([x.shown,x.out],[[],[['One',1]]]);
 x=await go(many(['a','One']),null);assert.deepEqual(x.out,[['One',1]],'the early songs stay when the full search fails');
 x=await go(null,null);assert.equal(x.out,'down');x=await go([],[]);assert.deepEqual([x.shown,x.out],[[],[]]);}

let calls=[],finish,fail=false;const conf={bearer:'k',soulseekUser:'u',soulseekPass:'pw',soulseekPeers:any,allowed:new Set()};
const server=createServer({config:()=>conf,runSoulseekPilot:async()=>{throw Error('must not download')},searchSoulseek:async o=>{calls.push(o.text);if(fail)throw Error('x');o.onGroups([{title:'early'}]);return new Promise(r=>finish=()=>r([{title:'final',sources:[{username:'secret'}]}]))}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const post=async(text,auth='Bearer k')=>{const r=await fetch('http://127.0.0.1:'+server.address().port+'/v1/search',{method:'POST',headers:{Authorization:auth,Origin:'https://algo-nautic.github.io'},body:JSON.stringify({text})});return {status:r.status,cors:r.headers.get('access-control-allow-origin'),...await r.json()}},tick=()=>new Promise(r=>setTimeout(r,10));
assert.equal((await post('karma police','Bearer no')).status,401);
for(const bad of ['ab','--- !','x'.repeat(121),7])assert.equal((await post(bad)).status,422);
assert.deepEqual(calls,[]);
let r=await post(' Karma -Police! ');assert.equal(r.status,200);assert.equal(r.state,'searching');assert.equal(r.cors,'https://algo-nautic.github.io');await tick();
r=await post('karma police');assert.deepEqual([r.state,r.items.map(x=>x.title)],['searching',['early']]);assert.deepEqual(calls,['Karma Police'],'asking again reads the same search');
const done=finish;await post('second one');await tick();assert.equal((await post('third one')).status,429);
done();await tick();r=await post('karma police');assert.deepEqual([r.state,r.items.map(x=>x.title)],['done',['final']]);assert(!JSON.stringify(r).includes('secret'),'peers are never named');
fail=true;await post('broken one');await tick();assert.equal((await post('broken one')).state,'failed');
conf.soulseekPass='';assert.equal((await post('karma police')).status,503);
server.close();console.log('render-search ok');
