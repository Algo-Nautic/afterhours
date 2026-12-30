// The Discovery Radar in real Chromium against a stand-in for the music directory: does what you like decide what it finds and shows?
// Usage: node tests/e2e/radar.e2e.mjs
import {buildVault,startRig,launch,open} from './rig.mjs';
const vault=buildVault({long:4,short:0,longSeconds:40}),rig=await startRig({root:process.env.APP||undefined,vault,net:{ttfb:50,mbps:200}}),b=await launch(rig),fails=[];let n=0;
const ok=(v,m)=>{n++;if(!v){fails.push(m);console.log('FAIL '+m)}};
try{
 const p=await open(b.ctx,rig);p.setDefaultTimeout(6000);
 await p.evaluate(()=>{
  const last=Date.now()-864e5,own=lib=>lib[0],t=own(tracks.filter(x=>x.vault)),J={tracks:{l:{artist:'Loved',count:9,completions:9,skips:0,last},s:{artist:'Skipped',count:40,completions:1,skips:38,last}},tasteFeedback:{}};window.OWN=t;
  AfterhoursDiscoveryAdapter.aggregate=()=>J;window.asked=[];
  const rec=(id,title,artist,releaseCount)=>({id,title,artist,releaseCount,duration:200,tags:[],releases:[{title:'R',date:'2020',id:'r'}]});
  AfterhoursStats.metadata=async(route,q)=>{asked.push(route+':'+Object.values(q).join('|'));
   if(route==='related')return {similar:[{name:'Skipped',match:1},{name:'Neighbour',match:.9}],related:[]};
   if(route==='writer')return {works:[{title:'Written song',type:'Song'}]};
   if(route==='discover'&&q.title)return {recordings:[rec('w1',q.title,'Someone',1)]};
   if(route==='discover'&&q.artist==='Neighbour')return {recordings:[rec('n1','Rare','Neighbour',1),rec('n2','Known','Neighbour',30),rec('n3','Middle','Neighbour',5),rec('n4',t.title+' (Remastered 2011)',t.artist,9)]};
   if(route==='discover')return {recordings:[rec('d1','Deep cut',q.artist,3)]};
   return {recordings:[],releases:[]}};
  localStorage.setItem('afterhours:radar-v1',JSON.stringify({at:Date.now(),cands:[{id:'old',title:'Old pick',artist:'Old',sources:[],reasons:[],score:9}]}));
  AfterhoursRadar.open()});
 const settled=()=>p.waitForFunction(()=>asked.length>3&&!document.querySelector('.rd-root').classList.contains('scanning'),null,{timeout:45000}).then(()=>true,()=>false);
 ok(await settled(),'the scan ends');const asked=await p.evaluate(()=>asked);
 ok(asked.includes('related:Loved')&&!asked.some(x=>/Skipped/.test(x)),'it searches from artists you finish, never from ones you skip: '+asked);
 const shown=()=>p.evaluate(()=>[...document.querySelectorAll('.rd-lane .rd-card strong')].map(x=>x.textContent)),s=await shown();
 ok(s.includes('Known')&&s.indexOf('Known')<s.indexOf('Middle'),'a new artist starts with the best-known song: '+s);ok(!s.includes('Rare'),'two songs an artist, not a wall of one');ok(!s.includes('Old pick'),'picks from the old ranking are gone');
 ok(await p.evaluate(()=>document.querySelector('.rd-body').textContent.includes('People who play Loved also play Neighbour')),'it says why');
 if(process.env.SHOTS)for(const [w,h] of [[1280,860],[390,844]]){await p.setViewportSize({width:w,height:h});await p.waitForTimeout(400);await p.screenshot({path:`${process.env.SHOTS}/radar-${w}.png`})}
 await p.click('.rd-card[data-id=n2] [data-act=dismiss]');ok(!(await shown()).includes('Known'),'Not for me takes it away');
 ok(await p.evaluate(()=>JSON.parse(localStorage.getItem('afterhours:radar-v1')).tried?.neighbour>0),'it remembers whom it tried');
 await p.evaluate(()=>{asked.length=0;asked.push('','','');AfterhoursRadar.open({writer:'A Writer'})});ok(await settled(),'the songwriter scan ends');
 ok(await p.evaluate(()=>asked.filter(Boolean)[0]==='writer:A Writer'),'“Find more by” a songwriter searches for that songwriter');ok(await p.waitForFunction(()=>[...document.querySelectorAll('.rd-lane .rd-card strong')].some(x=>x.textContent==='Written song'),null,{timeout:15000}).then(()=>true,()=>false),'and shows their songs');
}catch(e){fails.push(e.message);console.log('FAIL '+e.stack)}finally{await b.close();rig.stop()}
console.log(fails.length?fails.length+' of '+n+' failed':n+' radar checks passed');process.exit(fails.length?1:0);
