// Hostile song names, artists, albums, playlist names, lyrics and searches on every screen: none may become page markup,
// and the page's own policy must refuse inline scripts. Usage: [APP=folder] node tests/e2e/inject.e2e.mjs
import {buildVault,startRig,launch,open,sleep} from './rig.mjs';
const EVIL=k=>`${k}"'><i data-pwn=${k}></i><img src=x onerror="window.pwned='${k}'">\` data-pwn=${k} x="`;
const vault=buildVault({long:3,short:0,longSeconds:20,filler:12,edit:(t,i)=>{t.title=EVIL('title')+i;t.artist=EVIL('artist')+i%3;t.album=EVIL('album')+i%2;}});
const rig=await startRig({root:process.env.APP||undefined,vault,net:{ttfb:50,mbps:200}}),b=await launch(rig),bad=new Map(),seen=[];let policy=null;
try{
 const p=await open(b.ctx,rig);await p.evaluate(()=>{window.pwned=null;window.hits=[];new MutationObserver(()=>{for(const e of document.querySelectorAll('[data-pwn]'))if(!e.__s){e.__s=1;const h=e.closest('[id]');hits.push([e.getAttribute('data-pwn'),(h?'#'+h.id:e.parentElement?.className||'?'),(e.parentElement?.outerHTML||'').slice(0,160)])}}).observe(document,{subtree:true,childList:true,attributes:true})});
 const look=async n=>{await sleep(350);seen.push(n);for(const [k,w,h] of await p.evaluate(()=>hits.splice(0)))if(!bad.has(k+' '+w))bad.set(k+' '+w,n+': '+h);await p.evaluate(()=>document.querySelectorAll('dialog[open]').forEach(d=>d.close()))};
 await p.evaluate(e=>{const v=tracks.filter(t=>t.vault);playlists.push({id:'p1',name:e,ids:v.map(t=>t.id)});queue=v.slice(1,3).map(t=>t.id);v[0].lyrics='[00:00.00]'+e+'\n[00:03.00]'+e;persist();playTrack(v[0])},EVIL('list')).catch(e=>console.log('setup: '+e.message));
 await p.waitForFunction(()=>current?.vault,null,{timeout:15000});await look('playing');
 for(const [w,h] of [[1280,860],[390,844]]){await p.setViewportSize({width:w,height:h});
  for(const v of ['home','all','playlists','studio','favorites','recent','requestAll','queue','p1']){await p.evaluate(v=>{view=v;search.value='';render()},v).catch(()=>{});await look(v+'@'+w)}
  await p.evaluate(e=>{view='all';search.value=e;search.dispatchEvent(new Event('input',{bubbles:true}))},EVIL('search'));await sleep(700);await look('search@'+w);await p.evaluate(()=>{search.value='';search.dispatchEvent(new Event('input',{bubbles:true}))});
  for(const s of ['#rows [data-action=more]','#rows [data-action=playlist]','#queueTab','#lyricTab','#lyricsTab'])  {await p.evaluate(s=>document.querySelector(s)?.click(),s);await look(s+'@'+w)}}
 // every feature panel that can be opened from outside
 for(const n of await p.evaluate(()=>Object.keys(window).filter(k=>/^Afterhours/.test(k)&&window[k]&&typeof window[k].open==='function'&&k!=='AfterhoursVault'))){await p.evaluate(n=>{try{Promise.resolve(window[n].open(current)).catch(()=>{})}catch{}},n);await sleep(300);await look(n);await p.keyboard.press('Escape');await p.evaluate(n=>{try{window[n].close?.()}catch{}},n)}
 const ran=await p.evaluate(()=>window.pwned);if(ran)bad.set('SCRIPT RAN',ran);
 policy=await p.evaluate(async()=>{window.inl=0;const s=document.createElement('script');s.textContent='window.inl=1';document.body.append(s);const d=document.createElement('div');d.innerHTML='<img src="data:," onerror="window.inl=2">';document.body.append(d);await new Promise(r=>setTimeout(r,300));return window.inl});
 if(policy)bad.set('POLICY','an injected inline script was allowed to run ('+policy+')');
 for(const e of p.errors)bad.set('page error '+e.slice(0,60),e);
}finally{await b.close();rig.stop()}
for(const [k,v] of bad)console.log('FAIL '+k+'   '+v);console.log(bad.size?bad.size+' failed':seen.length+' screens safe from injected markup');process.exit(bad.size?1:0);
