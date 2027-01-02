// Every screen has an address: the browser's Back and Forward, a reload, and a first visit that loads its scripts side by side.
// Usage: node tests/e2e/address.e2e.mjs [part of a name]
import assert from 'node:assert/strict';
import {buildVault,startRig,launch,open,sleep} from './rig.mjs';
const at=(p,v)=>p.waitForFunction(v=>view===v,v,{timeout:5000}),hash=p=>p.evaluate(()=>location.hash),side=(p,v)=>p.click(`.sidebar [data-view="${v}"]`),go=(p,v)=>p.evaluate(v=>AfterhoursConnect.go(v),v);
const tests={
 async 'Back and Forward move between screens and the music goes on'(p){
  await p.evaluate(()=>{const t=T.byTitle('Long 00');return T.start(t.id,()=>playTrack(t))});
  await side(p,'all');await at(p,'all');assert.equal(await hash(p),'#/library');await side(p,'studio');await at(p,'studio');assert.equal(await hash(p),'#/for-you');await go(p,'artist:Artist 1');
  await go(p,'new');assert.equal(await hash(p),'#/new-songs');await p.goBack();await at(p,'artist:Artist 1');
  await p.goBack();await at(p,'studio');await p.goBack();await at(p,'all');await p.goBack();await at(p,'home');assert.equal(await hash(p),'');
  await p.goForward();await at(p,'all');await p.goForward();await at(p,'studio');await p.goForward();await at(p,'artist:Artist 1');assert.equal(await hash(p),'#/artist/Artist%201');
  assert(await p.evaluate(()=>!audio.paused&&current.title==='Long 00'),'still playing')},
 async 'the arrow in the app and the Back of the browser are the same step'(p){
  await side(p,'all');await go(p,'album:Album 1');await p.click('#cxHeader [data-cx=back]');await at(p,'all');await p.goBack();await at(p,'home');
  await p.goForward();await at(p,'all');await p.goForward();await at(p,'album:Album 1');await p.click('#cxHeader [data-cx=back]');await at(p,'all')},
 async 'Back closes an open menu, and brings back the search you left'(p){
  await side(p,'all');await p.fill('#search','Long');await sleep(300);await p.evaluate(()=>{document.querySelector('#rows tr[data-id] td').addEventListener('click',e=>{e.stopPropagation();AfterhoursConnect.go('artist:Artist 2')},{once:true})});await p.locator('#rows tr[data-id] td').first().click();await at(p,'artist:Artist 2');
  await p.evaluate(()=>document.getElementById('settings').showModal());await p.goBack();await at(p,'all');assert.equal(await p.evaluate(()=>document.querySelectorAll('dialog[open]').length),0);assert.equal(await p.inputValue('#search'),'Long')},
 async 'a reload opens the same screen, also a playlist, and a playlist that is gone leads Home'(p){
  await side(p,'all');const id=await p.evaluate(()=>{playlists.push({id:'keep-me',name:'Keep',ids:[]});persist();return 'keep-me'});await go(p,'pl:'+id);assert.equal(await hash(p),'#/playlist/keep-me');
  await p.reload();await at(p,'pl:'+id);await p.goBack();await at(p,'all');await p.goForward();await at(p,'pl:'+id);
  await go(p,'new');await p.reload();await at(p,'new');await p.waitForFunction(()=>document.querySelector('#outPage h1')?.textContent==='New songs');await p.goBack();await at(p,'pl:'+id);
  await go(p,'all');await p.evaluate(()=>{playlists.splice(playlists.findIndex(x=>x.id==='keep-me'),1);persist()});await p.goBack();await at(p,'home');assert.equal(await hash(p),'')},
 async 'an address typed by hand works, and nonsense does nothing'(p){
  await p.evaluate(()=>{location.hash='#/favorites'});await at(p,'favorites');await p.evaluate(()=>{location.hash='#/nowhere'});await sleep(200);assert.equal(await p.evaluate(()=>view),'favorites')},
 async 'a first visit asks for its scripts side by side'(p,rig,b){
  const c=await b.ctx.browser()?.newContext?.()||b.ctx,n=await c.newPage();await n.route('**/*.js*',async r=>{await sleep(60);await r.continue()});const t=Date.now();await n.goto(rig.url,{waitUntil:'domcontentloaded'});const ms=Date.now()-t;
  const r=await n.evaluate(()=>{const l=performance.getEntriesByType('resource').filter(x=>/\.js\?v=/.test(x.name)),end=Math.min(...l.map(x=>x.responseEnd));return {n:l.length,early:l.filter(x=>x.startTime<end).length}});
  assert(r.n>100&&r.early>r.n*.9,JSON.stringify({...r,ms}));await n.close()},
};
const vault=buildVault({long:8,short:4,longSeconds:30}),jobs=Object.entries(tests).filter(([n])=>!process.argv[2]||n.includes(process.argv[2])),total=jobs.length;let bad=0;
const lane=async()=>{while(jobs.length){const [name,fn]=jobs.shift(),rig=await startRig({root:process.env.APP||undefined,vault,net:{ttfb:150,mbps:80}}),b=await launch(rig);
 try{const p=await open(b.ctx,rig);await Promise.race([fn(p,rig,b),sleep(40000).then(()=>{throw Error('test took over 40 s')})]);assert.deepEqual(p.errors,[],'page errors');console.log('ok   '+name)}catch(e){bad++;console.log('FAIL '+name+'\n     '+String(e.message).slice(0,1200))}finally{await b.close().catch(()=>{});rig.stop()}}};
await Promise.all(Array.from({length:+process.env.LANES||3},lane));console.log(bad?bad+' failed':total+' address checks passed');process.exit(bad?1:0);
