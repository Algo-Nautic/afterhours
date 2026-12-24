'use strict';
(() => {
// Performance intelligence: real measured startup latency (journal loadMs), bounded encrypted prefetch policy,
// and plain-language device/network advice. Local only; nothing leaves this device.
const KEY='afterhours:perf-v1',DAY=864e5,MIN_ADVICE=5;
const lsGet=(k,d)=>{try{return JSON.parse(localStorage.getItem(k))??d}catch{return d}};
const lsSet=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch{}};
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let store=(()=>{const s=lsGet(KEY,null);return s&&typeof s==='object'&&s.plays&&typeof s.plays==='object'?s:{plays:{},order:[]}})();
if(!Array.isArray(store.order))store.order=Object.keys(store.plays);
function persist(){while(store.order.length>400){delete store.plays[store.order.shift()]}lsSet(KEY,store)}

// ---------- analytics ----------
function pct(sorted,p){const n=sorted.length;if(!n)return null;if(n===1)return sorted[0];const r=(n-1)*p,lo=Math.floor(r),hi=Math.ceil(r);return sorted[lo]+(sorted[hi]-sorted[lo])*(r-lo)}
function summarize(vals){const v=vals.filter(Number.isFinite).sort((a,b)=>a-b);return{n:v.length,p50:pct(v,.5),p90:pct(v,.9)}}
function journalEvents(){const j=lsGet('afterhours:listening-journal-v1',{});return Array.isArray(j.events)?j.events:[]}
function measured(){return journalEvents().filter(e=>e&&Number.isFinite(e.loadMs)&&e.loadMs>=0&&e.loadMs<120000).map(e=>{const m=store.plays[e.id]||{};return{id:e.id,at:e.startedAt,ms:e.loadMs,q:String(e.quality||'').toUpperCase()||'UNKNOWN',src:m.src||null,net:m.net||null,hit:typeof m.hit==='boolean'?m.hit:null,key:e.trackKey}})}
const family=q=>/FLAC|ALAC|WAV|AIFF|LOSSLESS/.test(q)?q:/MP3|AAC|M4A|OGG|OPUS/.test(q)?q:q;
function analyse(now=Date.now()){
  const all=measured(),by=f=>{const g={};for(const r of all){const k=f(r);if(k==null)continue;(g[k]=g[k]||[]).push(r.ms)}return Object.fromEntries(Object.entries(g).map(([k,v])=>[k,summarize(v)]))};
  const within=d=>all.filter(r=>now-r.at<=d*DAY).map(r=>r.ms);
  const hits=all.filter(r=>r.hit===true).map(r=>r.ms),miss=all.filter(r=>r.hit===false).map(r=>r.ms);
  return{overall:summarize(all.map(r=>r.ms)),byQuality:by(r=>family(r.q)),bySource:by(r=>r.src),byNetwork:by(r=>r.net),
    trend:{d7:summarize(within(7)),d30:summarize(within(30))},prefetch:{hit:summarize(hits),miss:summarize(miss)},records:all}
}
function advice(a=analyse()){
  const q=a.byQuality,flac=q.FLAC,mp3=q.MP3;
  if(!flac||!mp3||flac.n<MIN_ADVICE||mp3.n<MIN_ADVICE)return null;
  if(!(flac.p90>2*mp3.p90&&flac.p90>3000))return null;
  const c=navigator.connection,where=c?.type==='cellular'?'On mobile data':'On this connection'+(c?.effectiveType?' ('+c.effectiveType+')':'');
  const s=x=>(x/1000).toFixed(1)+' s';
  return where+', FLAC takes ~'+s(flac.p50)+' to start here vs '+s(mp3.p50)+' for MP3 (slowest 1 in 10: '+s(flac.p90)+' vs '+s(mp3.p90)+'). MP3 or a saved-offline copy starts faster when you are in a hurry.'
}

// ---------- recording per play (source path, network, prefetch hit) ----------
let lastPrefetch=null; // {id,at}
const audioEl=()=>typeof audio!=='undefined'?audio:document.querySelector('audio');
function netNow(){const c=navigator.connection;return c?(c.type==='cellular'?'cellular':c.effectiveType||c.type||null):null}
function annotate(){
  const a=audioEl();if(!a||typeof current==='undefined'||!current)return;
  const ev=journalEvents()[0];if(!ev||!Number.isFinite(ev.loadMs)||store.plays[ev.id])return;
  const src=/^blob:/.test(a.currentSrc||a.src||'')?'blob':/__vault_audio__/.test(a.currentSrc||a.src||'')?'stream':null;
  const began=ev.startedAt-ev.loadMs;
  const hit=!!(current.vault&&lastPrefetch&&lastPrefetch.id===current.id&&began>=lastPrefetch.at-1500&&began-lastPrefetch.at<=90000);
  store.plays[ev.id]={src,net:netNow(),hit,at:ev.startedAt};store.order.push(ev.id);persist();
  if(hit)lastPrefetch=null;
  refresh();
}

// ---------- prefetch policy ----------
// vault.js holds prefetched ciphertext for only 90 s (at most 2 segments / 24 MB), so fetch the next track's
// first two segments during the last ~70 s of the current one, and fetch them again if a pause let them expire.
// Runs while the screen is locked or the tab is hidden too: that is when most listening happens.
const PF_LEAD=70,PF_PARTS=2,PF_REFRESH=75000;
let doneFor=null; // {key:'currentId>nextId', at}
function allowed(){
  const c=navigator.connection;
  if(c&&(c.saveData||/^(slow-2g|2g)$/.test(c.effectiveType||'')))return false;
  if(Number.isFinite(navigator.deviceMemory)&&navigator.deviceMemory<=2)return false;
  return true;
}
function nextTrack(){
  try{
    const id=Array.isArray(queue)&&queue.length?queue[0]:null;
    if(id!=null){const t=trackBy(id);return t&&t.vault?t:null}
    if(typeof settings!=='undefined'&&settings.shuffle){const t=typeof shufflePeek==='function'?shufflePeek():null;return t&&t.vault&&t.id!==current.id?t:null}
    const l=(typeof playSource==='function'?playSource():typeof list==='function'?list():tracks).filter(playable),i=l.findIndex(t=>t.id===current.id);
    const t=i>=0?l[(i+1)%l.length]:null;return t&&t.vault&&t.id!==current.id?t:null;
  }catch{return null}
}
async function fetchAhead(n,key){
  doneFor={key,at:Date.now()};
  const parts=Math.min(PF_PARTS,Array.isArray(n.vault.parts)?n.vault.parts.length:0);
  for(let i=0;i<parts;i++){
    const ok=await window.AfterhoursVault.prefetch(n.vault,i).catch(()=>false);
    if(!ok)break;
    if(i===0)lastPrefetch={id:n.id,at:Date.now()};
  }
}
function consider(){
  const a=audioEl();
  if(!a||a.paused||typeof current==='undefined'||!current?.vault)return;
  const d=a.duration,t=a.currentTime;if(!Number.isFinite(d)||d<=0||d-t>PF_LEAD)return;
  if(!allowed()||!window.AfterhoursVault?.prefetch)return;
  const n=nextTrack();if(!n)return;
  const key=current.id+'>'+n.id;
  if(doneFor&&doneFor.key===key&&Date.now()-doneFor.at<PF_REFRESH)return;
  fetchAhead(n,key);
}

// ---------- UI ----------
const css=document.createElement('style');css.textContent=`
#nowQuality[data-perf]{cursor:pointer;text-decoration:underline dotted rgba(212,231,204,.55);text-underline-offset:3px}
#nowQuality[data-perf]:focus-visible{outline:2px solid var(--accent,#c3ef87);outline-offset:2px}
.perf-pop{position:fixed;z-index:2147483000;width:min(340px,calc(100vw - 24px));max-height:min(70vh,520px);overflow:auto;background:#1b241d;color:#e8eee6;border:1px solid #35443a;border-radius:14px;padding:14px 14px 12px;box-shadow:0 18px 50px rgba(0,0,0,.55);font:13px/1.45 'DM Sans',system-ui,sans-serif}
.perf-pop[hidden]{display:none}
.perf-pop h3,.perf-health h4{margin:0 0 6px;font:600 15px 'Space Grotesk','DM Sans',system-ui,sans-serif;color:#f3f1f4}
.perf-x{position:absolute;top:6px;right:8px;background:none;border:0;color:#9aa89a;font-size:16px;cursor:pointer;padding:6px}
.perf-big{font:600 26px 'Space Grotesk','DM Sans',system-ui,sans-serif;color:#d3f4ae}
.perf-sub{color:#9aa89a;font-size:12px}
.perf-grid{display:grid;grid-template-columns:1fr auto auto auto;gap:3px 12px;margin:8px 0;font-variant-numeric:tabular-nums}
.perf-grid b{color:#9aa89a;font-weight:500;font-size:11px;text-align:right}.perf-grid span:nth-child(4n+2),.perf-grid span:nth-child(4n+3),.perf-grid span:nth-child(4n){text-align:right}
.perf-advice{margin:8px 0 0;padding:8px 10px;border-radius:10px;background:#263226;border:1px solid #455b43;color:#d3f4ae}
.perf-health{margin-top:6px}
.perf-health[hidden]{display:none}
.perf-row{display:flex;align-items:center;justify-content:space-between;gap:10px}
.perf-health-body{margin-top:8px}
`;document.head.appendChild(css);
const fmtMs=ms=>ms==null?'—':ms<1000?Math.round(ms)+' ms':(ms/1000).toFixed(1)+' s';
const row=(l,s)=>'<span>'+esc(l)+'</span><span>'+s.n+'</span><span>'+fmtMs(s.p50)+'</span><span>'+fmtMs(s.p90)+'</span>';
function body(){
  const a=analyse(),recs=a.records;
  if(!a.overall.n)return'<p class="perf-sub">No measured starts yet. Play a track and its real startup time will appear here.</p>';
  let h='';
  const cur=typeof current!=='undefined'&&current?recs.find(r=>r.key===(window.AfterhoursSonic?.key?.(current)||current.id))||null:null;
  const latest=typeof current!=='undefined'&&current?journalEvents().find(e=>e&&e.trackKey===(window.AfterhoursTasteAdapter?.key?.(current)??(typeof tokenOf==='function'?tokenOf(current):current.id))&&Number.isFinite(e.loadMs)):null;
  const m=latest?store.plays[latest.id]:null;
  if(latest){h+='<div class="perf-sub">This track, last start</div><div class="perf-big">'+fmtMs(latest.loadMs)+'</div><div class="perf-sub">'+esc(String(latest.quality||'').toUpperCase()||'quality unknown')+(m?.src?' · '+(m.src==='stream'?'streamed':'compatibility fallback'):'')+(m?.net?' · '+esc(m.net):'')+(m?'':' · path not recorded')+'</div>'
    +'<div class="perf-sub">Prefetch: '+(m?(m.hit?'hit, the next track was already fetched':'miss, fetched on demand'):'not recorded for this play')+'</div>'}
  else h+='<div class="perf-sub">This track has no measured start yet (it may have been resumed rather than started).</div>';
  h+='<div class="perf-grid"><b></b><b>n</b><b>P50</b><b>P90</b>'+row('All starts',a.overall);
  for(const[k,s]of Object.entries(a.byQuality))h+=row(k,s);
  for(const[k,s]of Object.entries(a.bySource))h+=row(k==='stream'?'Streamed':'Fallback',s);
  for(const[k,s]of Object.entries(a.byNetwork))h+=row('Net '+k,s);
  h+=row('Last 7 days',a.trend.d7)+row('Last 30 days',a.trend.d30);
  h+='</div>';
  if(a.prefetch.hit.n||a.prefetch.miss.n)h+='<div class="perf-sub">Prefetch hit P50 '+fmtMs(a.prefetch.hit.p50)+' (n='+a.prefetch.hit.n+') vs miss P50 '+fmtMs(a.prefetch.miss.p50)+' (n='+a.prefetch.miss.n+')</div>';
  else h+='<div class="perf-sub">Prefetch hit vs miss appears after plays that follow a prefetch are recorded.</div>';
  const adv=advice(a);
  h+=adv?'<div class="perf-advice">'+esc(adv)+'</div>':'<div class="perf-sub" style="margin-top:6px">Advice needs at least '+MIN_ADVICE+' FLAC and '+MIN_ADVICE+' MP3 starts on this device.</div>';
  h+='<div class="perf-sub" style="margin-top:6px">Measured on this device only. Source path, network and prefetch are recorded from now on.</div>';
  return h;
}
let pop=null,anchor=null;
function place(){
  if(!pop||pop.hidden||!anchor)return;
  const r=anchor.getBoundingClientRect(),w=pop.offsetWidth,h=pop.offsetHeight;
  let x=Math.min(Math.max(12,r.right-w),innerWidth-w-12),y=r.bottom+8;
  if(y+h>innerHeight-12)y=Math.max(12,r.top-h-8);
  pop.style.left=x+'px';pop.style.top=y+'px';
}
function open(el){
  if(!pop){pop=document.createElement('div');pop.className='perf-pop';pop.setAttribute('role','dialog');pop.setAttribute('aria-label','Playback health');pop.hidden=true;document.body.appendChild(pop)}
  anchor=el;pop.innerHTML='<button class="perf-x" aria-label="Close playback health">✕</button><h3>Playback health</h3><div class="perf-pop-body">'+body()+'</div>';pop.hidden=false;place();pop.querySelector('.perf-x').focus({preventScroll:true});
}
function close(){if(pop&&!pop.hidden){pop.hidden=true;anchor?.focus?.({preventScroll:true})}}
function refresh(){
  if(pop&&!pop.hidden){const b=pop.querySelector('.perf-pop-body');if(b){b.innerHTML=body();place()}}
  const hb=document.getElementById('perfHealthBody');if(hb&&!hb.closest('[hidden]'))hb.innerHTML=body();
  const sum=document.getElementById('perfHealthSummary');if(sum){const o=analyse().overall;sum.textContent=o.n?'P50 '+fmtMs(o.p50)+' · P90 '+fmtMs(o.p90)+' · '+o.n+' measured starts':'No measured starts yet.'}
}
document.addEventListener('click',e=>{
  const q=e.target.closest?.('#nowQuality');
  if(q){e.preventDefault();pop&&!pop.hidden&&anchor===q?close():open(q);return}
  if(e.target.closest?.('.perf-x')){close();return}
  if(pop&&!pop.hidden&&!e.target.closest('.perf-pop'))close();
});
document.addEventListener('keydown',e=>{
  if(e.key==='Escape')close();
  if((e.key==='Enter'||e.key===' ')&&e.target?.id==='nowQuality'){e.preventDefault();open(e.target)}
});
addEventListener('resize',place);
function decorate(){
  const q=document.getElementById('nowQuality');
  if(q&&!q.dataset.perf){q.dataset.perf='1';q.setAttribute('role','button');q.tabIndex=0;q.setAttribute('aria-haspopup','dialog');q.setAttribute('aria-label','Playback health');q.title='Playback health'}
  const s=document.getElementById('settings');
  if(s&&!document.getElementById('perfHealthRow')){
    const anchorEl=[...s.querySelectorAll('h3')].find(h=>/Remembered device/.test(h.textContent));
    const wrap=document.createElement('div');wrap.id='perfHealthRow';
    wrap.innerHTML='<h3>Playback health</h3><div class="perf-row"><p id="perfHealthSummary" style="margin:0"></p><button type="button" id="perfHealthToggle" class="green" aria-expanded="false">Details</button></div><div class="perf-health" id="perfHealth" hidden><div class="perf-health-body" id="perfHealthBody"></div></div><hr>';
    anchorEl?s.insertBefore(wrap,anchorEl):s.appendChild(wrap);
    wrap.querySelector('#perfHealthToggle').onclick=ev=>{const p=wrap.querySelector('#perfHealth');p.hidden=!p.hidden;ev.currentTarget.setAttribute('aria-expanded',String(!p.hidden));if(!p.hidden)wrap.querySelector('#perfHealthBody').innerHTML=body()};
    refresh();
  }
}
decorate();new MutationObserver(decorate).observe(document.body,{childList:true,subtree:true});
const a0=audioEl();
if(a0){
  a0.addEventListener('playing',()=>setTimeout(annotate,0));
  let lt=0;a0.addEventListener('timeupdate',()=>{const n=performance.now();if(n-lt<1000)return;lt=n;consider()});
  a0.addEventListener('loadstart',()=>{});
}
// reset the per-track prefetch latch whenever the track changes
let lastId=null;setInterval(()=>{const id=typeof current!=='undefined'&&current?current.id:null;if(id!==lastId){lastId=id;doneFor=null;if(pop&&!pop.hidden)refresh()}},1500);
window.AfterhoursPerf=Object.freeze({analyse,advice,summarize,percentile:pct,open:()=>open(document.getElementById('nowQuality')),refresh,prefetchState:()=>({lastPrefetch,doneFor})});
})();
