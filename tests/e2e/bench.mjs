// Playback benchmark. Usage: node tests/e2e/bench.mjs [app-folder]   (prints JSON; compare two folders for before/after)
import path from 'node:path';
import {buildVault,startRig,launch,open,stats,sleep,REPO} from './rig.mjs';
const root=path.resolve(process.argv[2]||REPO),vault=buildVault({long:22,short:8}),out={};
// Independent scenarios, each with its own browser and server, run side by side in small groups.
async function scene(name,fn,net){const rig=await startRig({root,vault,net}),b=await launch(rig);try{const page=await open(b.ctx,rig);out[name]=await fn(page,rig,b);if(page.errors.length)out[name].pageErrors=page.errors.slice(0,3);}catch(e){out[name]={failed:String(e.message).slice(0,200)};}finally{await b.close();rig.stop();}}
const L=i=>'Long '+String(i).padStart(2,'0'),play=(p,t)=>p.evaluate(t=>{const x=T.byTitle(t);return T.start(x.id,()=>playTrack(x))},t);
const quiet=p=>p.evaluate(()=>{settings.autoNext=false});
const scenes=[
 ['cold start',async p=>{await quiet(p);const v=[];for(let i=0;i<20;i++){await p.evaluate(()=>AfterhoursVault.clearCache());v.push(await play(p,L(i)));}return stats(v);}],
 ['cached start',async p=>{await quiet(p);for(let i=0;i<4;i++){await play(p,L(i));await p.evaluate(async i=>{const t=T.byTitle(i);await AfterhoursVault.warm(t.vault,9)},L(i));}const v=[];for(let r=0;r<6;r++)for(let i=0;i<4;i++){v.push(await play(p,L(i)));await sleep(150);}return stats(v);},{ttfb:300}],
 ['Next button',async p=>{await p.evaluate(()=>{view='all';render();});await play(p,L(0));const v=[];for(let i=0;i<15;i++){await sleep(2600);v.push(await p.evaluate(()=>{const from=current.id,t=performance.now();next();return T.until(()=>current&&current.id!==from&&!audio.paused&&audio.readyState>=3&&audio.currentTime>0).then(()=>performance.now()-t)}));}return stats(v);},{ttfb:600,mbps:100}],
 ['song ends to next song',async p=>{const v=[];await p.evaluate(()=>{view='all';render();queue=[];for(let r=0;r<3;r++)for(let i=0;i<8;i++)queue.push(T.byTitle('Short 0'+i).id)});
   // Gap = time without any sounding player around the change of song.
   await p.evaluate(()=>{window.gaps=[];let last=performance.now(),lastSum=-1,id=null,worst=0;const els=()=>[audio,...(window.AfterhoursPlayback?.players?.()||[])];setInterval(()=>{const n=performance.now(),s=els().map(a=>a.paused?0:a.currentTime);const k=s.join();if(k!==lastSum&&s.some(x=>x>0)){worst=Math.max(worst,n-last);last=n;lastSum=k}const c=current?.id;if(c&&c!==id&&audio.currentTime>.7&&!audio.paused){if(id)gaps.push(worst);id=c;worst=0}},4)});
   await play(p,'Short 00');await p.waitForFunction(()=>gaps.length>=6,null,{timeout:75000});return stats(await p.evaluate(()=>gaps));},{ttfb:300,mbps:100}],
 ['seek in cached song',async p=>{await quiet(p);await play(p,L(1));await p.evaluate(async t=>{await AfterhoursVault.warm(T.byTitle(t).vault,9)},L(1));await sleep(500);const v=[];for(let i=0;i<24;i++){v.push(await p.evaluate(at=>{const t=performance.now();audio.currentTime=at;return T.until(()=>!audio.seeking&&audio.readyState>=3&&audio.currentTime>at).then(()=>performance.now()-t)},3+(i*17)%50));await sleep(60);}return stats(v);},{ttfb:300}],
 ['library ready on reopen',async(p,rig,b)=>{const v=[];for(let i=0;i<8;i++){const q=await open(b.ctx,rig,{unlock:false});v.push(q.libraryMs);await q.close();}return stats(v);}],
 ['rapid skip x20',async(p,rig)=>{await p.evaluate(()=>{view='all';render();});await play(p,L(0));rig.log.length=0;const ms=await p.evaluate(async()=>{for(let i=0;i<20;i++){next();await new Promise(r=>setTimeout(r,60))}const id=anchorId(),t=performance.now();await T.until(()=>current?.id===id&&!audio.paused&&audio.currentTime>0);return performance.now()-t});await sleep(1500);return {...stats([ms]),requests:rig.log.length,MB:+(rig.log.reduce((n,x)=>n+x.sent,0)/1048576).toFixed(1)};}],
 ['duplicate downloads',async(p,rig)=>{await quiet(p);rig.log.length=0;for(const i of [1,2,1,2,3,1])await play(p,L(i)),await sleep(1200);const c={};for(const r of rig.log)if(r.file.endsWith('.bin')&&!r.aborted)c[r.file]=(c[r.file]||0)+1;return {requests:rig.log.length,duplicates:Object.values(c).filter(n=>n>1).length};}],
];
const only=process.argv[3];const todo=scenes.filter(s=>!only||s[0].includes(only));
const lane=async()=>{while(todo.length){const s=todo.shift();await scene(...s);}};await Promise.all([lane(),lane(),lane()]);
console.log(JSON.stringify(out,null,1));process.exit(0);
