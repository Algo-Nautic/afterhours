// Visits every main view and dialog at several iPhone sizes and measures what a designer would complain about.
// Usage: [APP=folder] [SHOTS=folder] node tests/e2e/ui-audit.mjs [size filter]. Prints one line per finding; exit code 1 when a hard rule breaks.
import fs from 'node:fs';
import {buildVault,startRig,launch,open,sleep} from './rig.mjs';
const SIZES={se:[320,568],mini:[375,667],e16:[390,844],max:[440,956],land:[844,390]};
const vault=buildVault({long:6,short:0,longSeconds:30,filler:60});
const measure=()=>{
 const out=[],vw=document.documentElement.clientWidth,vis=e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return r.width>1&&r.height>1&&s.visibility!=='hidden'&&s.display!=='none'&&+s.opacity>.05&&!e.closest('[inert],[aria-hidden=true]')};
 const top=[...document.querySelectorAll('dialog[open]')].pop(),root=top||document.body,name=e=>{const t=(e.getAttribute('aria-label')||e.title||e.textContent||'').trim().replace(/\s+/g,' ').slice(0,28);return e.tagName.toLowerCase()+(e.id?'#'+e.id:e.classList[0]?'.'+e.classList[0]:'')+' "'+t+'"'};
 if(document.documentElement.scrollWidth>vw+1)out.push(['overflow','page is '+(document.documentElement.scrollWidth-vw)+'px too wide']);
 if(top&&top.scrollWidth>top.clientWidth+1)out.push(['overflow',name(top)+' scrolls sideways by '+(top.scrollWidth-top.clientWidth)]);
 const seen=e=>{const r=e.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;if(x<0||y<0||x>vw||y>innerHeight)return null;const h=document.elementFromPoint(x,y);return h&&(e===h||e.contains(h)||h.contains(e))};
 for(const e of root.querySelectorAll('button,a[href],input,select,[role=button]')){if(!vis(e)||e.type==='file')continue;const r=e.getBoundingClientRect(),sc=e.closest('.ah-chips,[style*="overflow"],nav,.cx-chips');
  let w=r.width,h=r.height;const a=getComputedStyle(e,'::after');if(a.position==='absolute'&&a.content!=='none'){w=Math.max(w,parseFloat(a.width)||0);h=Math.max(h,parseFloat(a.height)||0)}
  const lab=e.closest('label');if(lab&&vis(lab)){const q=lab.getBoundingClientRect();w=Math.max(w,q.width);h=Math.max(h,q.height)}
  if(e.type!=='range'&&(w<40||h<40)&&seen(e))out.push(['small',name(e)+' '+Math.round(w)+'×'+Math.round(h)]);
  if(!(e.getAttribute('aria-label')||e.title||e.textContent.trim()||e.labels?.length||e.placeholder||e.alt))out.push(['nolabel',name(e)]);
  if(!top&&seen(e)&&(r.right>vw+1||r.left<-1)){let p=e.parentElement,scroll=0;while(p&&p!==document.body){const o=getComputedStyle(p).overflowX;if(o==='auto'||o==='scroll')scroll=1;p=p.parentElement}if(!scroll)out.push(['clipped',name(e)+' '+Math.round(r.left)+'..'+Math.round(r.right)])}
  if(!/[\p{L}\p{N}]/u.test(e.getAttribute('aria-label')||e.textContent+(e.labels?.[0]?.textContent||'')+(e.placeholder||'')+(e.alt||'')))out.push(['symbol',name(e)+' is read out as a symbol']);
  const g=e.querySelector('svg');if(g&&vis(g)&&!e.textContent.trim()){const q=g.getBoundingClientRect(),dx=q.left+q.width/2-r.left-r.width/2,dy=q.top+q.height/2-r.top-r.height/2;if(Math.abs(dx)>2.5||Math.abs(dy)>2.5)out.push(['offcentre',name(e)+' '+dx.toFixed(1)+','+dy.toFixed(1)])}}
 for(const e of root.querySelectorAll('h1,h2,h3,p,span,small,b,div')){if(e.children.length||!e.textContent.trim()||!vis(e)||!seen(e))continue;const f=parseFloat(getComputedStyle(e).fontSize);if(f<10.5)out.push(['tiny',name(e)+' '+f+'px'])}
 const s=document.getElementById('search');if(!top&&vw<=720&&s&&vis(s)&&s.getBoundingClientRect().width<vw*.5)out.push(['squeezed','search box is only '+Math.round(s.getBoundingClientRect().width)+'px wide']);
 return out};
const go=v=>v?`view='${v}';document.getElementById('search').value='';render();scrollTo(0,0)`:'';
const screens={home:go('home'),library:go('all'),requests:go('requestAll'),playlists:go('playlists'),foryou:go('studio'),favorites:go('favorites'),drive:go('drive'),pepFeed:`AfterhoursPepFeed.open();`,driveWords:`document.querySelector('#outPage [data-tab=words]').click()`,driveMission:`view='drive';render();document.querySelector('#outPage [data-tab=mission]').click()`,driveWatch:`document.querySelector('#outPage [data-tab=watch]').click()`,driveYours:`document.querySelector('#outPage [data-tab=yours]').click()`,search:`view='all';search.value='long';search.dispatchEvent(new Event('input',{bubbles:true}))`,nosong:`view='all';search.value='zzqqx';search.dispatchEvent(new Event('input',{bubbles:true}))`,
 now:`document.getElementById('mobileMiniOpen').click()`,queue:`document.getElementById('queueTab').click()`,settings:`document.getElementById('settings').showModal()`,import:`document.getElementById('importDialog').showModal()`,newplaylist:`document.getElementById('playlistDialog').showModal()`,song:`chosen=T.byTitle('Long 01');document.querySelector('#rows [data-action=more]')?.click()`,diag:`AfterhoursDiag.open()`};
const close=`document.querySelectorAll('dialog[open]').forEach(d=>d.close());document.getElementById('closeRight')?.click()`;
const rows=[],lane=async list=>{for(const [s,[w,h]] of list){const rig=await startRig({root:process.env.APP||undefined,vault,net:{ttfb:80,mbps:200}}),b=await launch(rig);try{
 const p=await b.ctx.newPage();await p.setViewportSize({width:w,height:h});await p.emulateMedia({colorScheme:'dark',reducedMotion:'reduce'});await b.ctx.pages()[0].close().catch(()=>{});
 const q=await open(b.ctx,rig);await q.setViewportSize({width:w,height:h});await q.evaluate(()=>{const t=T.byTitle('Long 00');return T.start(t.id,()=>playTrack(t))});await sleep(500);
 for(const [n,js] of Object.entries(screens)){await q.evaluate(js);await sleep(n==='now'?700:350);const f=await q.evaluate(measure);for(const [k,m] of f)rows.push([s,n,k,m]);if(process.env.SHOTS){fs.mkdirSync(process.env.SHOTS,{recursive:true});await q.screenshot({path:`${process.env.SHOTS}/${s}-${n}.png`})}if(n!=='now'){await q.evaluate(close)}}
 for(const e of q.errors)rows.push([s,'-','error',e]);}catch(e){rows.push([s,'-','error','audit: '+e.message.slice(0,300)])}finally{await b.close().catch(()=>{});rig.stop()}}};
const list=Object.entries(SIZES).filter(([s])=>!process.argv[2]||s===process.argv[2]);await Promise.all([0,1,2].map(i=>lane(list.filter((_,k)=>k%3===i))));
const by=new Map();for(const [s,n,k,m] of rows){const key=k+'\t'+m.replace(/ -?[\d.]+(,|×|\.\.)-?[\d.]+$/,'');const v=by.get(key)||{ex:m,at:new Set()};v.at.add(s+'/'+n);by.set(key,v)}
for(const [key,v] of [...by].sort())console.log(key.split('\t')[0].padEnd(10)+v.ex+'   ['+[...v.at].slice(0,6).join(' ')+(v.at.size>6?' +'+(v.at.size-6):'')+']');
const hard=rows.filter(r=>['error','overflow','clipped','nolabel','offcentre','symbol','squeezed'].includes(r[2]));console.log(hard.length?hard.length+' failed':'UI audit passed');process.exit(hard.length?1:0);
