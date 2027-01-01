'use strict';
(function(root){
 const P=typeof module!=='undefined'&&module.exports?require('./picks.js'):root.AfterhoursPicks;
 const normalize=s=>String(s||'').normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
 const day=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
 const band=h=>Math.max(0,Math.min(3,Math.floor(Number(h)/6)||0));
 const bands=['Late night','Morning','Afternoon','Evening'];
 const number=v=>Number.isFinite(Number(v))?Math.max(0,Number(v)):0;
 const add=(map,key,value)=>{if(key)map.set(key,(map.get(key)||0)+value)};
 const top=(m)=>[...m.entries()].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]));
 function model(library,journal,key,now=new Date()){
  const tracks=journal?.tracks||{},events=journal?.events||[],artist=new Map(),genre=new Map(),writer=new Map(),hour=new Map(),transitions=new Map(),artistNames=new Map(),genres=new Map(),writers=new Map(),known=new Map(library.map(t=>[key(t),t]));
  let heardArtists=new Set(),heard=0,metadata=0;
  for(const [k,r] of Object.entries(tracks)){
   const t=known.get(k),an=normalize(r.artist||t?.artist);
   if(number(r.count)>0&&an){heardArtists.add(an);heard+=number(r.count)}
   const weight=Math.max(0,number(r.listenedSeconds)/120+number(r.completions)*2+number(r.count)*.4-number(r.skips)*1.5);
   add(artist,an,weight);if(an)artistNames.set(an,r.artist||t?.artist);
   const f=t?.vault?.features;if(!f||!weight||(!(f.tags||[]).length&&!(f.writers||[]).length))continue;metadata++;
   for(const g of f.tags||[]){const n=normalize(g);if(n){add(genre,n,weight);genres.set(n,g)}}
   for(const w of f.writers||[]){const n=normalize(w.name);if(n){add(writer,n,weight);writers.set(n,w.name)}}
  }
  // Recency-weighted time preferences and real consecutive starts. Short skips do not train affinity.
  const nowMs=now.getTime(), recent=events.filter(e=>e?.trackKey&&number(e.startedAt)).slice().sort((a,b)=>number(a.startedAt)-number(b.startedAt));
  for(let i=0;i<recent.length;i++){
   const e=recent[i],age=Math.max(0,(nowMs-number(e.startedAt))/86400000),w=Math.min(4,number(e.listenedSeconds)/60)*Math.exp(-age/30);
   if(!e.earlySkip&&w&&Number.isInteger(e.localHour)&&e.localHour>=0&&e.localHour<24){const a=normalize(e.artist||known.get(e.trackKey)?.artist);add(hour,band(e.localHour)+'|'+a,w);}
   if(i>0){const p=recent[i-1],gap=number(e.startedAt)-number(p.endedAt||p.startedAt);if(!p.earlySkip&&!e.earlySkip&&number(p.listenedSeconds)>=30&&number(e.listenedSeconds)>=30&&gap>=0&&gap<=15*60*1000){const a=normalize(p.artist),b=normalize(e.artist);if(a&&b&&a!==b)add(transitions,a+'|'+b,w)}}
  }
  let streak=0,date=new Date(now);if(!number(journal?.days?.[day(date)]?.seconds))date.setDate(date.getDate()-1);
  while(number(journal?.days?.[day(date)]?.seconds)>0&&streak<3660){streak++;date.setDate(date.getDate()-1)}
  const label=(m,names)=>top(m).filter(([,v])=>v>0).slice(0,3).map(([k,v])=>({name:names.get(k)||k,weight:v}));
  return {library,journal,hourNow:now.getHours(),tracks,feedback:journal?.tasteFeedback||{},artist,genre,writer,hour,transitions,streak,heardArtists:heardArtists.size,heard,metadata,artistTop:label(artist,artistNames),genreTop:label(genre,genres),writerTop:label(writer,writers),timeBand:band(now.getHours()),timeLabel:bands[band(now.getHours())],now:nowMs};
 }
 // Who you tend to play after the artist that is on: a small nudge on top of the shared ranker (picks.js).
 function recommend(library,state,key,{mode='balanced',favorites=()=>false,current=null,limit=12}={}){
  const cur=normalize(current?.artist),follow=t=>cur?Math.min(.08,.03*Math.log1p(state.transitions.get(cur+'|'+normalize(t.artist))||0)):0;
  const m=P.model({library:state.library||library,journal:state.journal,key,liked:favorites,feature:P.feature,now:state.now,hour:state.hourNow});
  return P.rank(m,library,{mode,limit,skip:current?key(current):null,bonus:follow}).map(r=>({t:r.t,score:r.score,reason:r.why,a:r.a,id:r.id}));
 }
 const api={model,recommend};if(typeof module!=='undefined'&&module.exports)module.exports=api;else{
  let mode='balanced',adapter=null,selection=[];
  function render(a){adapter=a;const host=document.getElementById('intelligenceCard');if(!host)return;const m=model(a.library,a.journal,a.key),current=a.current,opts={mode,favorites:a.favorite,current,limit:12};selection=recommend(a.library,m,a.key,opts);
   const set=(id,v)=>document.getElementById(id).textContent=v;set('intelligenceContext',m.heard?m.timeLabel+' · tailored from your history':'Ready to learn from your listening');
   set('intelligenceStreak',m.streak+' day'+(m.streak===1?'':'s'));set('intelligenceArtists',String(m.heardArtists));set('intelligenceGenre',m.genreTop[0]?.name||'Not enough data');set('intelligenceWriter',m.writerTop[0]?.name||'Not enough data');set('intelligenceEvidence',m.metadata?m.metadata+' listened recordings with verified credits or tags':'Verified credits will appear as your listening history grows');
   const list=document.getElementById('intelligencePreview');list.replaceChildren();for(const r of selection.slice(0,3)){const el=document.createElement('button');el.type='button';el.className='intelligence-track';el.dataset.smartId=r.id;const title=document.createElement('strong'),sub=document.createElement('small');title.textContent=r.t.title;sub.textContent=r.reason+' · '+r.t.artist;el.append(title,sub);list.append(el)}if(!selection.length)list.textContent='Unlock your library to create a session.';
   for(const b of host.querySelectorAll('[data-taste-mode]'))b.setAttribute('aria-pressed',String(b.dataset.tasteMode===mode));document.getElementById('intelligencePlay').textContent=selection.length?'▶ Start '+selection.length+'-track session':'▶ Start session';document.getElementById('intelligencePlay').disabled=!selection.length;document.getElementById('intelligenceQueue').disabled=!selection.length;
  }
  function bind(){const host=document.getElementById('intelligenceCard');if(!host)return;host.addEventListener('click',e=>{const b=e.target.closest('button');if(!b||!adapter)return;if(b.dataset.tasteMode){mode=b.dataset.tasteMode;render(adapter)}else if(b.dataset.smartId){const r=selection.find(x=>x.id===b.dataset.smartId);if(r)adapter.play(r.t)}else if(b.id==='intelligencePlay')adapter.session(selection.map(x=>x.t),false);else if(b.id==='intelligenceQueue')adapter.session(selection.map(x=>x.t),true)});}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',bind,{once:true});else bind();
  root.AfterhoursIntelligence={...api,render};
 }
})(typeof window==='undefined'?globalThis:window);
