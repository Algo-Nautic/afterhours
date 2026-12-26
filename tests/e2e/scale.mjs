// How the app copes with 1,000 to 100,000 songs, in Chromium. Usage: node tests/e2e/scale.mjs [app-folder] [sizes, e.g. 1000,100000]. Prints JSON; a measurement, not a pass/fail test.
import path from 'node:path';import {buildVault,startRig,launch,open,sleep,REPO} from './rig.mjs';
const root=path.resolve(process.argv[2]||REPO),sizes=(process.argv[3]||'1000,10000,100000').split(',').map(Number),out={};
for(const n of sizes){const rig=await startRig({root,vault:buildVault({long:2,short:1,longSeconds:20,filler:n}),net:{ttfb:20,mbps:1000}}),b=await launch(rig);
 try{const p=await open(b.ctx,rig);await p.setViewportSize({width:390,height:844});await sleep(2500);
  out[n]={'unlock to library ms':p.libraryMs,...await p.evaluate(async()=>{
   const frame=()=>new Promise(r=>requestAnimationFrame(()=>setTimeout(r,0))),med=async(f,k=7)=>{const a=[];for(let i=0;i<k;i++){const t=performance.now();await f(i);a.push(performance.now()-t);await new Promise(r=>setTimeout(r,60))}return +a.sort((x,y)=>x-y)[k>>1].toFixed(1)};
   const s=document.getElementById('search'),type=async v=>{s.value=v;s.dispatchEvent(new Event('input',{bubbles:true}));await frame();await frame()};view='all';render();await frame();
   const r={'search as you type ms':await med(i=>type(['fil','filler 1','artist 3','long','zzz','album 9','ler 22'][i]))};await type('');
   r['open library ms']=await med(async()=>{view='all';render();await frame()});r['open home ms']=await med(async()=>{view='home';render();await frame()});
   r['plan next 3 songs ms']=await med(()=>upcoming(3));settings.shuffle=true;r['plan next 3, shuffle ms']=await med(()=>upcoming(3));settings.shuffle=false;
   r['save state ms']=await med(()=>persist());r['rows in page']=document.querySelectorAll('#rows tr').length;r['memory MB']=Math.round(performance.memory.usedJSHeapSize/1048576);return r})};
 }catch(e){out[n]={failed:String(e.message).slice(0,300)}}finally{await b.close();rig.stop()}}
console.log(JSON.stringify(out,null,1));process.exit(0);
