'use strict';
// Offline harness for the real page handlers. No fetch, media or timers.
const assert = require('node:assert/strict'), vm = require('node:vm'), fs = require('node:fs');
const src = fs.readFileSync(require.resolve('../podcasts.js'), 'utf8');
const now = Date.now(), cache = { 7: { at: now - 4 * 3600000, list: [{id:'21', title:'Old', at:now}] } };
const db = { 'podcasts-v1': {'s:7':{name:'Show'}}, 'podcast-episodes-v1':cache, 'podcast-top-v1':{country:'IN',at:now,list:[]} };
const listeners = {}, pages = {}, addEventListener = (k,v) => { listeners[k]=v; };
const document = {
 hidden:true, addEventListener, head:{append(){}}, getElementById(){return null;},
 createElement(){return {setAttribute(){},addEventListener(){}};}
};
const episode = { kind:'podcast-episode', trackId:22, collectionId:7, trackName:'New',
 episodeUrl:'https://example.invalid/22',releaseDate:new Date(now).toISOString() };
let calls=0, answer, time=now;
class Clock extends Date { static now(){return time;} }
const outside = {
 country:'IN', page(k,p){pages[k]=p;}, json:async url=>{
  assert.match(url,/lookup\?id=7&/); calls++;
  if(answer instanceof Error) throw answer;
  return answer;
 }, cover:()=>'',on:()=>false,playing:()=>false
};
const context = {
 window:{AfterhoursOutside:outside,addEventListener}, document,navigator:{onLine:false},
 get:(k,d)=>db[k]||d, save:(k,v)=>{db[k]=v;}, addEventListener,view:'test',
 setTimeout(){},clearTimeout(){},Date:Clock,esc:String
};
vm.runInNewContext(src,context);
const api=context.window.AfterhoursPodcasts, manual=()=>pages.podcasts.click({target:{closest:s=>s==='[data-check]'?{dataset:{check:''}}:null}});
const label={}, button={}, row={querySelector:s=>s==='button'?button:label}, box={querySelectorAll:()=>[],contains:()=>false};
const draw=()=>pages.podcasts.draw({querySelector:s=>s==='.po-check'?row:box});
const settle=()=>new Promise(r=>setImmediate(r));
(async()=>{
 draw(); assert.match(label.textContent,/Offline/); assert(button.disabled);
 context.navigator.onLine=true;
 listeners.online(); assert.equal(calls,0,'hidden tab stays quiet');
 document.hidden=false;
 answer=new Error('down');
 listeners.visibilitychange(); listeners.online(); await settle();
 assert.equal(calls,1,'one active lookup'); assert.equal(cache[7].list[0].title,'Old');
 draw(); assert.match(label.textContent,/couldn’t update/); assert.equal(calls,1,'failure retry backoff');
 answer={results:[]}; await manual(); await manual();
 assert.equal(calls,2,'manual retry is paced'); assert.equal(cache[7].list[0].title,'Old');
 time+=31000; answer={results:[episode,episode]}; await manual();
 assert.equal(cache[7].list.length,1); assert.equal(cache[7].list[0].title,'New');
 draw(); assert.match(label.textContent,/checked/); assert.doesNotMatch(label.textContent,/couldn’t/);
 listeners.visibilitychange(); assert.equal(calls,3,'fresh show skipped');
 time+=4*3600000; context.navigator.onLine=false; await api.check();
 assert.equal(calls,3); context.navigator.onLine=true; listeners.online(); await settle();
 assert.equal(calls,4,'online checks stale shows');
 assert.equal(require('../podcasts.js').fresh([cache[7].list[0],cache[7].list[0]],{},time).length,1);
 console.log('Podcast refresh passed');
})().catch(e=>{console.error(e);process.exitCode=1;});
