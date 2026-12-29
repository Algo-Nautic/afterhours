// Compares the main phone screens with saved pictures (tests/looks). Usage: node tests/e2e/looks.e2e.mjs [--save] [screen]
// Pictures are small and soft on purpose: a different font smoothing passes, a moved or recoloured part does not. After a wanted
// change, look at the new screens, then run with --save. A failure writes the new and the old picture side by side to $OUT.
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
import {buildVault,startRig,launch,open,sleep,REPO} from './rig.mjs';
const save=process.argv.includes('--save'),only=process.argv.slice(2).find(a=>!a.startsWith('--'))||'',DIR=path.join(REPO,'tests/looks'),OUT=process.env.OUT||path.join(os.tmpdir(),'afterhours-looks'),LIMIT=.012;
const go=v=>`view='${v}';document.getElementById('search').value='';render();scrollTo(0,0)`;
const screens={home:go('home'),library:go('all'),playlists:go('playlists'),foryou:go('studio'),now:`document.getElementById('mobileMiniOpen').click()`,more:`document.getElementById('lkMore').click()`,settings:`document.getElementById('closeRight').click();setTimeout(()=>document.getElementById('settings').showModal(),600)`};
const vault=buildVault({long:6,short:0,longSeconds:60,filler:20}),rig=await startRig({root:process.env.APP||undefined,vault,net:{ttfb:20,mbps:500}}),b=await launch(rig);let bad=0;
try{const p=await b.ctx.newPage();await b.ctx.pages()[0].close();await p.close().catch(()=>{});
}catch{}
try{const p=await b.ctx.newPage();await p.setViewportSize({width:390,height:844});await p.emulateMedia({colorScheme:'dark',reducedMotion:'reduce'});await p.clock.setFixedTime(new Date('2026-06-10T20:00:00'));
 const q=await open({pages:()=>[p],newPage:()=>p},rig);await q.evaluate(()=>{const t=T.byTitle('Long 00');return T.start(t.id,()=>playTrack(t))});await sleep(3500);await q.evaluate(()=>{audio.pause();audio.currentTime=20});
 // covers, suggestions and numbers differ from run to run: they are covered, their size and place still count
 await q.addStyleTag({content:`.art,.art *,canvas,.hero-fan,.experience-pick *,.toast,#toast,.ldt,.sn-pill,[class*=analys],#sonicDna,.jb-row *,#pile :is(h2,p,[data-pl=then]),.pl-sleeve::before{color:transparent!important;background-image:none!important}.art img,.art svg,.pl-sleeve::before,canvas,.toast,#toast,.ldt,#brainChip,.bn-pill{visibility:hidden!important}.art{background:#333!important}*{animation:none!important;transition:none!important;caret-color:transparent!important}html{--tint-h:128!important;--tint-s:14%!important}`});
 await q.evaluate(()=>document.fonts.ready);const compare=await b.ctx.newPage();await compare.goto('about:blank');
 for(const [n,js] of Object.entries(screens)){await q.evaluate(js);await sleep(1100);if(!n.includes(only))continue;const shot=(await q.screenshot()).toString('base64'),f=path.join(DIR,n+'.png'),old=fs.existsSync(f)&&!save?fs.readFileSync(f).toString('base64'):null;
  const r=await compare.evaluate(async([a,b])=>{const W=195,H=422,read=async s=>{const i=new Image();i.src='data:image/png;base64,'+s;await i.decode();const c=document.createElement('canvas');c.width=W;c.height=H;const x=c.getContext('2d',{willReadFrequently:true});x.imageSmoothingQuality='high';x.drawImage(i,0,0,W,H);return c},A=await read(a),out={small:A.toDataURL('image/png').split(',')[1]};if(!b)return out;
   const B=await read(b),soft=c=>{const d=document.createElement('canvas');d.width=W;d.height=H;const x=d.getContext('2d',{willReadFrequently:true});x.filter='blur(1.5px)';x.drawImage(c,0,0);return x.getImageData(0,0,W,H).data},x=soft(A),y=soft(B);let n=0;for(let i=0;i<x.length;i+=4)if(Math.max(Math.abs(x[i]-y[i]),Math.abs(x[i+1]-y[i+1]),Math.abs(x[i+2]-y[i+2]))>18)n++;
   const s=document.createElement('canvas');s.width=W*2+8;s.height=H;const z=s.getContext('2d');z.drawImage(B,0,0);z.drawImage(A,W+8,0);return {...out,share:n/(W*H),side:s.toDataURL('image/png').split(',')[1]}},[shot,old]);
  if(save){fs.mkdirSync(DIR,{recursive:true});fs.writeFileSync(f,Buffer.from(r.small,'base64'));console.log('saved '+n);continue}
  if(!old){bad++;console.log('FAIL '+n+': no saved picture');continue}
  if(r.share>LIMIT){bad++;fs.mkdirSync(OUT,{recursive:true});const o=path.join(OUT,n+'.png');fs.writeFileSync(o,Buffer.from(r.side,'base64'));console.log(`FAIL ${n}: ${(r.share*100).toFixed(1)}% looks different, see ${o} (old, new)`)}else console.log(`ok   ${n} ${(r.share*100).toFixed(2)}%`)}
}finally{await b.close();rig.stop();fs.rmSync(vault.dir||'/nonexistent',{recursive:true,force:true})}
console.log(bad?bad+' failed':'all screens look as saved');process.exit(bad?1:0);
