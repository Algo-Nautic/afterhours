// Random commands and failures against the real player, with rules that must hold whatever happens. Chromium, silent.
// Usage: node tests/e2e/chaos.e2e.mjs            four random histories, about 45 s
//        SEED=123 node tests/e2e/chaos.e2e.mjs   repeat one exactly (every failure prints its seed and last commands)
//        SECONDS=300 APP=/other/folder ...       longer, or another copy of the app
import {buildVault,startRig,launch,open,sleep} from './rig.mjs';
const seconds=+process.env.SECONDS||40,seeds=process.env.SEED?[+process.env.SEED]:Array.from({length:4},()=>Math.floor(Math.random()*1e9));
const vault=buildVault({long:8,short:4,longSeconds:60,shortSeconds:8});
const rng=s=>()=>{s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296};
async function history(seed){
 const R=rng(seed),pick=a=>a[Math.floor(R()*a.length)],rig=await startRig({root:process.env.APP||undefined,vault,net:{ttfb:80,mbps:120}}),b=await launch(rig),said=[],done={};let commands=0;
 const fail=m=>{throw Error(`${m}\n     seed ${seed}, last commands: ${said.slice(-14).join(' · ')}`)};
 try{
  const p=await open(b.ctx,rig);
  await p.evaluate(()=>{ // every player element ever made, sampled 20 times a second
   const all=new Set([audio]),play=HTMLMediaElement.prototype.play;HTMLMediaElement.prototype.play=function(){all.add(this);return play.apply(this,arguments)};
   const was=new Map();let two=0;window.C={worst:0,title:''};
   setInterval(()=>{let n=0;for(const e of all){const t=e.currentTime,l=was.get(e);if(!e.paused&&!e.muted&&e.volume>0&&l!==undefined&&t>l)n++;was.set(e,t)}two=n>1?two+50:0;C.worst=Math.max(C.worst,two)},50);
  });
  const titles=await p.evaluate(()=>tracks.filter(t=>t.vault).map(t=>t.title));
  const state=()=>p.evaluate(()=>({id:current?.title,loading:loadingTrack?.title,shown:document.getElementById('nowTitle').textContent,paused:audio.paused,at:audio.currentTime,dur:audio.duration,ready:audio.readyState}));
  const act={
   play:async()=>{const t=pick(titles);await p.keyboard.press('Shift');await p.evaluate(t=>{playTrack(T.byTitle(t))},t);return 'play '+t},
   rapid:async()=>{const l=Array.from({length:3+Math.floor(R()*25)},()=>pick(titles));await p.keyboard.press('Shift');await p.evaluate(l=>{for(const t of l)playTrack(T.byTitle(t))},l);const last=l.at(-1);
    await p.waitForFunction(t=>current?.title===t||(!loadingTrack&&!current),last,{timeout:12000}).catch(()=>fail('after '+l.length+' quick choices the last one did not win'));const s=await state();if(s.id&&s.id!==last)fail(`chose ${last}, got ${s.id}`);return l.length+' quick choices'},
   next:async()=>{const n=1+Math.floor(R()*4);await p.evaluate(n=>{for(let i=0;i<n;i++)next()},n);return 'next x'+n},
   previous:async()=>{await p.evaluate(()=>{previous()});return 'previous'},
   toggle:async()=>{const n=1+Math.floor(R()*3);await p.evaluate(n=>{for(let i=0;i<n;i++)toggle()},n);return 'play/pause x'+n},
   pause:async()=>{await p.evaluate(()=>{if(!audio.paused)toggle()});const a=await state();if(!a.id)return 'pause (loading)';await sleep(600);const s=await state();if(s.id===a.id&&!s.paused)fail('paused, but it went on by itself');return 'pause'},
   seek:async()=>{const f=R()*.8,s=await state();if(!s.id||!Number.isFinite(s.dur)||!(s.dur>5)||s.ready<1)return 'seek (nothing)';const to=f*s.dur;await p.keyboard.press('Shift'); // a real key: the rewind alarm must know a person asked
     const r=await p.evaluate(async to=>{const id=current?.id;audio.currentTime=to;const t=performance.now();while(performance.now()-t<4000&&(audio.seeking||audio.readyState<2)&&current?.id===id)await new Promise(r=>setTimeout(r,20));return {same:current?.id===id,at:audio.currentTime,waited:performance.now()-t,seeking:audio.seeking||audio.readyState<2}},to);
     if(r.same&&!r.seeking&&!(r.at>to-.6&&r.at<to+.6+r.waited/1000))fail(`asked for ${to.toFixed(1)} s, was at ${r.at.toFixed(1)} s`);return 'seek '+to.toFixed(0)},
   listen:async()=>{const n=3+R()*5;await sleep(n*1000);return 'listen '+n.toFixed(0)+' s'}, // most of real life; without it a slow rewind goes unseen
   page:async()=>{const v=pick(['home','all','favorites','recent','studio']);await p.evaluate(v=>{view=v;render()},v);return 'page '+v},
   search:async()=>{const v=pick(['Long','Short 01','zzz','']);await p.fill('#search',v);return 'search '+v},
   mode:async()=>{const v=pick(['shuffle','repeat']);await p.evaluate(v=>document.getElementById(v).click(),v);return v},
   queue:async()=>{const t=pick(titles);await p.evaluate(t=>{queue.push(T.byTitle(t).id);persist();renderQueue()},t);return 'queue '+t},
   outage:async()=>{rig.cond.offline=true;await sleep(200+R()*1500);rig.cond.offline=false;return 'outage'},
   errors:async()=>{rig.cond.failNext=1+Math.floor(R()*3);return rig.cond.failNext+' server errors'},
   cut:async()=>{rig.cond.cutAfter=64*1024*(1+Math.floor(R()*6));return 'cut download'},
   slow:async()=>{rig.cond.ttfb=pick([10,80,600]);rig.cond.mbps=pick([8,120]);return 'speed '+rig.cond.mbps},
   lock:async()=>{await p.evaluate(()=>{dispatchEvent(new Event('pagehide'));dispatchEvent(new Event('pageshow'));document.dispatchEvent(new Event('visibilitychange'))});return 'leave and return'}};
  const names=Object.entries({listen:3,play:4,rapid:2,next:4,previous:3,toggle:3,pause:2,seek:4,page:3,search:1,mode:1,queue:2,outage:1,errors:1,cut:1,slow:1,lock:1}).flatMap(([k,n])=>Array(n).fill(k)),end=Date.now()+seconds*1000;
  while(Date.now()<end){
   for(let i=0;i<8;i++){const k=pick(names);if(/next|previous|toggle/.test(k))await p.keyboard.press('Shift');said.push(await act[k]());done[k]=1;commands++;await sleep(R()*R()*900);}
   // Whatever happened, a song you choose now plays, once, from the start, with the right title.
   Object.assign(rig.cond,{offline:false,failNext:0,cutAfter:0,ttfb:80,mbps:120});const t=pick(titles);said.push('CHOOSE '+t);await p.keyboard.press('Shift');await p.evaluate(t=>{settings.repeat=false;playTrack(T.byTitle(t))},t);
   await p.waitForFunction(t=>current?.title===t&&!audio.paused&&audio.currentTime>.4,t,{timeout:10000}).catch(async()=>fail(`chose ${t}, but it does not play: `+JSON.stringify(await state())));
   const r=await p.evaluate(()=>({shown:document.getElementById('nowTitle').textContent,mini:document.getElementById('miniTitle').textContent,id:current.title,worst:C.worst,rewinds:AfterhoursPlaylog?.rewinds()??[]}));
   if(r.shown!==r.id||r.mini!==r.id)fail(`playing ${r.id}, showing ${r.shown} / ${r.mini}`);if(r.worst>400)fail(`two songs sounded together for ${r.worst} ms`);if(r.rewinds.length)fail('a song jumped back by itself: '+JSON.stringify({...r.rewinds[0],events:undefined})+'\n     '+r.rewinds[0].events.slice(-14).map(({t,event,session,at,source,by,to})=>[t,event,'#'+session,at,source,by,to].filter(x=>x!==undefined).join(' ')).join('\n     '));if(p.errors.length)fail('page error: '+p.errors[0]);
  }
  return `ok   seed ${seed}: ${commands} random commands, ${Object.keys(done).length} kinds`;
 }finally{await b.close().catch(()=>{});rig.stop();}
}
const out=await Promise.all(seeds.map(s=>history(s).catch(e=>'FAIL '+String(e.message).slice(0,2600))));
console.log(out.join('\n'));const bad=out.filter(x=>x.startsWith('FAIL')).length;console.log(bad?bad+' failed':'all random histories passed');process.exit(bad?1:0);
