// Candidate race with a fake slskd API: first valid finisher wins, others are cancelled, failures fall through.
import assert from 'node:assert/strict';
import {raceTransfers} from '../ops-render/pilot.mjs';
const mk=(plan)=>{const log=[],tr={};let n=0;
 const api=async(route,method='GET',body)=>{
  if(method==='POST'){const id='t'+(++n),user=decodeURIComponent(route.split('/').at(-1));tr[user+'/'+id]={user,polls:0};return {enqueued:[{id}]};}
  const parts=route.split('/'),id=decodeURIComponent(parts.at(-1)),user=decodeURIComponent(parts.at(-2)),t=tr[user+'/'+id];
  if(method==='DELETE'){log.push('del:'+user);return null;}
  t.polls++;const p=plan[user];return p(t.polls);};
 return {api,log};};
const cand=u=>({username:u,filename:'x\\'+u+'.flac',size:10,quality:2});
const nap=()=>new Promise(r=>setTimeout(r,5));
const run=(plan,batch,finish)=>{const {api,log}=mk(plan);const pcts=[];return raceTransfers({api,batch:batch.map(cand),deadline:Date.now()+5000,finish:finish||(async b=>({won:b.username})),stage:(p,x)=>x?.transferPercent!==undefined&&pcts.push(x.transferPercent),nap,pollMs:5,startGrace:60}).then(v=>({v,log,pcts}),e=>({e,log,pcts}));};
const ok={state:'Completed, Succeeded',bytesTransferred:10,percentComplete:100},run1=n=>({state:'InProgress',bytesTransferred:5,percentComplete:50}),idle={state:'Queued, Remotely',bytesTransferred:0,percentComplete:0};
// fastest valid wins, losers cancelled
let r=await run({a:()=>idle,b:n=>n>2?ok:run1(n),c:()=>run1()},['a','b','c']);
assert.equal(r.v.won,'b');assert.deepEqual(r.log.sort(),['del:a','del:c']);assert.ok(Math.max(...r.pcts)>=50);
// a winner that fails validation is skipped in favour of the next finisher
r=await run({a:()=>ok,b:n=>n>3?ok:run1(n)},['a','b'],async b=>{if(b.username==='a')throw Error('Soulseek completed file is not the requested recording');return {won:b.username};});
assert.equal(r.v.won,'b');
// all fail: error keeps its Soulseek prefix; recordingMismatch is preferred
const mism=Object.assign(Error('Album, artist, title or recording duration differs'),{recordingMismatch:{x:1}});
r=await run({a:()=>idle,b:()=>({state:'Completed, Errored',bytesTransferred:0})},['a','b']);
assert.match(r.e.message,/^Soulseek transfer/);
r=await run({a:()=>ok,b:()=>ok},['a','b'],async b=>{throw b.username==='a'?mism:Error('Soulseek client other');});
assert.equal(r.e,mism);
console.log('Render candidate race tests passed: first valid wins, losers cancelled, failures keep prefixes and recordingMismatch');
