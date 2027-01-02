'use strict';
// Contextual UI adapter: existing intelligence engines stay independent, their entry points belong to listening.
(function(root){
 const sameMultiset=(before,after)=>{if(before.length!==after.length)return false;const counts=new Map();for(const x of before)counts.set(x,(counts.get(x)||0)+1);for(const x of after){if(!counts.get(x))return false;counts.set(x,counts.get(x)-1);}return true};
 function stableRank(ids,score){return ids.map((id,index)=>({id,index,score:Number(score(id))||0})).sort((a,b)=>b.score-a.score||a.index-b.index).map(x=>x.id)}
 if(typeof module!=='undefined'&&module.exports){module.exports={sameMultiset,stableRank};return;}
 const $x=id=>document.getElementById(id),adapter=()=>root.AfterhoursTasteAdapter;
 let selectedTrack=null,recs=[],recsSignature='',ready=false;
 const library=()=>adapter()?.library()||[],journal=()=>adapter()?.journal()||{},key=t=>adapter()?.key(t)||t?.id;
 const node=(tag,value,cls)=>{const e=document.createElement(tag);if(cls)e.className=cls;e.textContent=value;return e};
 const count=n=>Number(n||0).toLocaleString();
 const timeLabel=()=>{const h=new Date().getHours();return h<6?'Late night':h<12?'Morning':h<18?'Afternoon':'Evening'};
 function selectView(v){view=v;$x('search').value='';render();window.scrollTo({top:0,behavior:'instant'});}
 function forYou(target){if(document.body.classList.contains('now-screen-open'))$x('closeRight')?.click();selectView('studio');if(target)$x(target)?.scrollIntoView({block:'start',behavior:'smooth'});}
 function discover(track){forYou('discoverQuery');if(track){const w=track.vault?.features?.writers?.[0]?.name;$x('discoverQuery').value=w||track.artist||'';}}
 function libView(){selectView(requestedRows.length?'requestAll':'all');}
 function openModule(name){const m={memory:root.AfterhoursMemory,rules:root.AfterhoursTasteRules,galaxy:root.AfterhoursGalaxy,oracle:root.AfterhoursOracle,void:root.AfterhoursVoid}[name];if(m?.open)m.open();else toast('This feature is temporarily unavailable.');}
 function session(append=false){const pool=recs.map(r=>r.t);if(!pool.length){toast('Add or unlock playable music first');return;}adapter()?.play(pool,append);}
 function getRecommendations(){const a=adapter(),i=root.AfterhoursIntelligence;if(!a||!i)return [];const pool=library(),j=journal(),state=i.model(pool,j,key);return i.recommend(pool.filter(t=>!root.AfterhoursRest?.resting(t.id)),state,key,{mode:'balanced',favorites:a.favorite,current:audio.paused?null:current,limit:12})}
 function paintSuggestions(){const j=journal(),pool=library();const sig=pool.map(t=>key(t)).join('|')+';'+(j.starts||0)+';'+JSON.stringify(j.tasteFeedback||{})+';'+String(current?.id)+';'+audio.paused+';'+new Date().getHours();if(sig===recsSignature)return;recsSignature=sig;recs=getRecommendations();}
 function memoryLine(j){const seconds=Math.floor(j.minutesSeconds||0),minutes=Math.floor(seconds/60);
 $x('experienceMemoryValue').textContent=j.starts?(minutes?count(minutes)+' min':count(seconds)+' sec')+' heard':'Your story starts here';
 $x('experienceMemoryDetail').textContent=j.starts?count(j.starts)+(j.starts===1?' play':' plays')+' · View history →':'View your listening history →';}
 // quiet: a song started or played on. The numbers move; the picks and shelves stay as they are.
 function renderExperience(quiet){if(!ready)return;if(quiet===true){memoryLine(journal());return paintNow()}const j=journal(),pool=library(),req=requestedRows.length,available=requestedRows.filter(playable).length,flac=(req?requestedRows:pool).filter(t=>playable(t)&&t.quality==='FLAC').length,h=timeLabel();
 const who=root.AfterhoursPeople?.current()?root.AfterhoursPeople.name():'Jai',to=who&&', '+who;$x('experienceGreeting').textContent=h==='Late night'?'Still up'+to+'?':'Good '+h.toLowerCase()+to+'.';
 $x('home').dataset.hour=h.toLowerCase().replace(' ','-');
 memoryLine(j);
 $x('experienceLibraryValue').textContent=req?(available+' / '+req+' ready'):pool.length+' playable';
 $x('experienceLibraryDetail').textContent=flac?flac+' FLAC · Browse library →':'Browse your library →';
 $x('experienceLibraryTools').hidden=view==='home'&&!$x('search').value.trim();const arrivals=root.AfterhoursOracle?.newArrivals?.()||[];$x('experienceNew').hidden=!arrivals.length;$x('experienceNew').textContent='▶ Play '+arrivals.length+' new';
 $x('experienceSeeAll').hidden=view!=='home'||!!$x('search').value.trim();
 if(view==='home'&&!$x('search').value.trim()){$x('listTitle').textContent='Your library at a glance';$x('count').textContent='Showing '+Math.min(12,list().length)+' of '+list().length;}
 paintSuggestions();root.AfterhoursJumpBack?.paint();root.AfterhoursPile?.render();paintNow();if(selectedTrack&&$x('trackDialog').open)paintTrack(selectedTrack);
 }
 function preference(t,holder){const state=journal().tasteFeedback?.[key(t)]?.value||'clear';for(const b of holder.querySelectorAll('[data-exp-feedback]')){b.disabled=!t||!playable(t);b.setAttribute('aria-pressed',String(state===b.dataset.expFeedback));}}
 function paintNow(){if(!ready)return;const t=current,stats=journal().tracks?.[key(t)]||{},writers=t?.vault?.features?.writers||[],tags=t?.vault?.features?.tags||[],pref=journal().tasteFeedback?.[key(t)]?.value;let reason='Choose a song to personalize what comes next.';if(t){const parts=[];if(pref==='more')parts.push('You asked for more');if(pref==='less')parts.push('Less like this');if(pref==='hide')parts.push('Hidden from smart mixes');if(stats.count)parts.push(count(stats.count)+' start'+(stats.count===1?'':'s'));if(writers.length)parts.push('Written by '+writers.slice(0,2).map(w=>w.name).join(', '));else if(tags.length)parts.push(tags.slice(0,2).join(' · '));reason=parts.length?parts.join(' · '):'This recording helps Afterhours learn your taste.';}
 $x('experienceNowReason').textContent=reason;preference(t,$x('experienceNowFeedback'));$x('experienceSimilar').disabled=!t||!playable(t);$x('experienceNowVisual').disabled=!t;$x('experienceNowCredits').disabled=!t;}
 function paintTrack(t){if(!ready)return;selectedTrack=t;preference(t,$x('experienceTrackFeedback'));const features=t?.vault?.features,credits=features?.writers||[],tags=features?.tags||[];$x('experienceTrackCredits').textContent=credits.length?'Credited writers: '+credits.map(w=>w.name).join(', '):tags.length?'Verified tags: '+tags.slice(0,4).join(' · '):'No verified credits linked yet.';}
 function queuePaint(){if(!ready)return;const panel=$x('queuePanel');if(!panel)return;const old=panel.querySelector('.experience-queue-tools');if(old)old.remove();const undoButton=()=>{const b=node('button','↶ Undo','experience-queue-undo');b.type='button';b.setAttribute('aria-label','Undo the last change to Up next');b.onclick=()=>{if(AfterhoursQueue.undo())toast('Up next is as it was')};return b};if(!queue.length){const b=node('button','✦ Start a personalized queue','experience-queue-fill');b.type='button';b.onclick=()=>session(true);if(AfterhoursQueue.canUndo){const box=node('div','','experience-queue-tools');box.append(b,undoButton());panel.prepend(box)}else panel.prepend(b);return;}
 const bar=node('div','','experience-queue-tools'),copy=node('div','','experience-queue-copy');copy.append(node('strong','Up next'),node('small',queue.length+' tracks · keep full control'));bar.append(copy);const b=node('button','↕ Smart order');b.type='button';b.disabled=queue.length<2;b.onclick=smartOrder;bar.append(b);if(AfterhoursQueue.canUndo)bar.append(undoButton());panel.prepend(bar);}
 function smartOrder(){const before=queue.slice();if(before.length<2)return;const list=before.map(trackBy),sonic=root.AfterhoursSonic,oracle=root.AfterhoursOracle;let after=null,measured=false;
 if(before.length<=25&&new Set(before).size===before.length&&list.every(t=>t&&playable(t)&&sonic?.isReal?.(t))&&current&&sonic?.isReal?.(current)&&oracle?.buildFlow){const result=oracle.buildFlow(current,{pool:list,length:list.length+1,arc:'wave'}).slice(1).map(t=>t.id);if(sameMultiset(before,result)){after=result;measured=true;}}
 if(!after){const i=root.AfterhoursIntelligence,a=adapter();if(!i||!a)return;const state=i.model(library(),journal(),key),rank=i.recommend(list.filter(t=>t&&playable(t)),state,key,{mode:'balanced',favorites:a.favorite,limit:list.length});const scores=new Map(rank.map(r=>[r.id,r.score]));after=stableRank(before,id=>scores.get(key(trackBy(id)))??-1000);}
 if(!sameMultiset(before,after)){toast('Queue unchanged');return}AfterhoursQueue.set(after);persist();renderQueue();toast(measured?'Harmonic queue order applied':'Taste-based queue order applied');}
 function bind(){if(ready)return;ready=true;document.body.classList.add('experience-ready');const by=id=>$x(id),actions={experienceAsk:()=>root.AfterhoursOracle?.open($x('search').value||''),experienceMemory:()=>openModule('memory'),experienceLibrary:libView,experienceRules:()=>openModule('rules'),experienceGalaxy:()=>openModule('galaxy'),experienceDiscover:()=>discover(),experienceNew:()=>{const arr=root.AfterhoursOracle?.newArrivals?.()||[];if(arr.length)adapter()?.play(arr,false)},experienceYouMemory:()=>openModule('memory'),experienceYouRules:()=>openModule('rules'),experienceNowVisual:()=>openModule('void'),experienceSimilar:()=>root.AfterhoursOracle?.open('more like this'),experienceNowCredits:()=>discover(current)};for(const [id,action] of Object.entries(actions))if(by(id))by(id).onclick=action;
 for(const [id,getTrack] of [['experienceNowFeedback',()=>current],['experienceTrackFeedback',()=>selectedTrack]])by(id).onclick=e=>{const b=e.target.closest('[data-exp-feedback]'),t=getTrack();if(!b||!t||!playable(t))return;adapter()?.feedback(key(t),b.dataset.expFeedback);preference(t,by(id));toast(b.dataset.expFeedback==='clear'?'Taste feedback reset':'Taste preference saved');};
 const link=node('button','View full library →','experience-see-all');link.id='experienceSeeAll';link.type='button';link.onclick=libView;by('libraryListing').append(link);
 renderExperience();queuePaint();
 }
 root.AfterhoursExperience={picks:()=>{if(ready)paintSuggestions();return recs},render:renderExperience,now:paintNow,queue:queuePaint,track:paintTrack};
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',bind,{once:true});else bind();
})(typeof window==='undefined'?globalThis:window);
