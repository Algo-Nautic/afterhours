'use strict';
// Private compound search and exact-period Time Machine. No external metadata or LLM calls.
(function (root) {
 const pad = n => String(n).padStart(2, '0');
 const key = t => t?.vault?.requestNumber ? 'req-' + t.vault.requestNumber : t?.requestedNumber ? 'req-' + t.requestedNumber : t?.id;
 const dateKey = d => [d.getFullYear(), pad(d.getMonth()+1), pad(d.getDate())].join('-');
 const norm = s => String(s ?? '').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().trim();
 const months = 'january february march april may june july august september october november december'.split(' ');
 const languageAliases = Object.freeze({
  hindi:['hindi','hi','hin'], english:['english','en','eng'], punjabi:['punjabi','pa','pan'], marathi:['marathi','mr','mar'],
  tamil:['tamil','ta','tam'], telugu:['telugu','te','tel'], bengali:['bengali','bn','ben'], gujarati:['gujarati','gu','guj'],
  urdu:['urdu','ur','urd'], spanish:['spanish','es','spa'], korean:['korean','ko','kor'], japanese:['japanese','ja','jpn'],
  french:['french','fr','fra','fre'], malayalam:['malayalam','ml','mal'], kannada:['kannada','kn','kan']
 });
 const genres = ['jazz','rock','pop','hip hop','rap','classical','metal','blues','folk','country','reggae','electronic','bollywood','soul','indie','r&b'];
 function rangeOf(from, to=from) {
  const parse = v => {
   const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v || ''); if (!m) return null;
   const d = new Date(+m[1], +m[2]-1, +m[3]);
   return dateKey(d) === v && +m[1] >= 1900 ? d : null;
  };
  const a=parse(from), z=parse(to); if (!a || !z || a>z) return null;
  const b=new Date(z.getFullYear(),z.getMonth(),z.getDate()+1);
  return { from, to, start:a.getTime(), end:b.getTime() };
 }
 function yearRange(a,b=a){return rangeOf(a+'-01-01',b+'-12-31');}
 function monthRange(y,m){return rangeOf(dateKey(new Date(y,m,1)),dateKey(new Date(y,m+1,0)));}
 function parseIntent(text, now = new Date()) {
  const raw = String(text||'').trim(), s=norm(raw).replace(/[’']/g,"'");
  const language = Object.keys(languageAliases).find(l=>new RegExp('\\b'+l+'\\s+(?:songs?|tracks?|music|mix|playlist)\\b').test(s))||null;
  const genre = genres.find(g=>new RegExp('(?:^|\\s)'+g.replace(/ /g,'[ -]')+'(?:\\s+(?:songs?|tracks?|music|mix|playlist)|$)').test(s))||null;
  const listening = /\b(?:i (?:played|heard|listened)|my (?:college|school|childhood|university|history|listening)|listening history|time machine|replay|what i (?:played|heard)|(?:songs?|tracks?|music) (?:i |that i )?(?:played|heard|listened to))\b/.test(s);
  const personalPeriod = /\b(?:college|school|childhood|university)\s*(?:days|years|era)?\b/.test(s) && /\bmy\b/.test(s);
  const release = /\b(?:released|release year|recorded)\s+(?:in\s+)?(\d{4})\b/.exec(s);
  const dateRange = /\b(\d{4}-\d{2}-\d{2})\s*(?:to|through|until|–)\s*(\d{4}-\d{2}-\d{2})\b/.exec(s);
  const yearSpan = /\b(\d{4})\s*(?:to|through|until|–|-)\s*(\d{4})\b/.exec(s);
  const exactDay = /\b(\d{4}-\d{2}-\d{2})\b/.exec(s);
  const month = new RegExp('\\b('+months.join('|')+')\\s+(\\d{4})\\b').exec(s);
  const yr = /\b(?:in|from|during|back in|of)\s+(\d{4})\b/.exec(s);
  const relative = /\b(yesterday|today|last week|last month|last year|this month|this year)\b/.exec(s);
  const periodMention=!!(dateRange||yearSpan||exactDay||month||yr||relative);
  // Keep plain title/artist searches with existing search; a personal or explicitly musical phrase opens the local query.
  const musical=/\b(?:play|queue|songs?|tracks?|music|playlist|mix|replay)\b/.test(s);
  const history= personalPeriod||listening||(musical&&periodMention&&!release);
  if (!(history||release||language||(genre&&musical))) return null;
  if(/^what (?:did|have) i (?:play|listen(?: to)?|hear)(?:ed)? ?(?:today|yesterday|last night|this week)?\??$/i.test(raw))return null; // retain the existing Ask answer
  let range=null, invalid=false;
  if(history){
   if(dateRange)range=rangeOf(dateRange[1],dateRange[2]);
   else if(exactDay)range=rangeOf(exactDay[1]);
   else if(yearSpan)range=yearRange(yearSpan[1],yearSpan[2]);
   else if(month)range=monthRange(+month[2],months.indexOf(month[1]));
   else if(yr)range=yearRange(yr[1]);
   else if(relative){
    const y=now.getFullYear(), m=now.getMonth(), d=now.getDate(), word=relative[1];
    if(word==='today'||word==='yesterday')range=rangeOf(dateKey(new Date(y,m,d-(word==='yesterday'?1:0))));
    else if(word==='last week'){const end=new Date(y,m,d-1);range=rangeOf(dateKey(new Date(y,m,d-7)),dateKey(end));}
    else if(word==='last month') {const prev=new Date(y,m-1,1);range=monthRange(prev.getFullYear(),prev.getMonth());}
    else if(word==='this month')range=rangeOf(dateKey(new Date(y,m,1)),dateKey(now));
    else if(word==='last year')range=yearRange(y-1);
    else if(word==='this year')range=rangeOf(y+'-01-01',dateKey(now));
   }
   invalid=periodMention&&!range;
  }
  const timing=/\b(?:late[ -]night|night[ -]drive)\b/.test(s)?'late night':null;
  const energy=/\b(?:chill|calm|relax(?:ing)?|mellow|soft|slow|sleep|quiet|peaceful)\b/.test(s)?'low':/\b(?:upbeat|hype|energetic|workout|gym|fast|party|dance)\b/.test(s)?'high':null;
  const count=/\b(\d{1,3})\s+(?:[a-z-]+\s+){0,3}(?:songs?|tracks?)\b/.exec(s);
  const bpm=/\b(\d{2,3})\s*bpm\b/.exec(s);
  const by=/\bby\s+([^,]+?)(?=\s+(?:from|in|during|with|for|released|that|and)\b|,|$)/i.exec(raw);
  const favorite=/\b(?:favou?rites?|liked|loved)\b/.test(s);
  return {raw,history,personalPeriod,range,invalid,language,genre,releaseYear:release?+release[1]:null,timing,energy,bpm:bpm?+bpm[1]:null,artist:by?by[1].trim():null,favorite,count:count?Math.max(1,Math.min(100,+count[1])):null};
 }
 // Only fields explicitly declared in local catalog metadata are considered; never guess from artist/script.
 function languageOf(t){const f=t?.vault?.features||{}, v=t?.vault||{};return [t?.language,t?.languages,v.language,v.languages,f.language,f.languages].flat().filter(x=>typeof x==='string').map(norm);}
 function genreOf(t){const f=t?.vault?.features||{},v=t?.vault||{};return [t?.genre,t?.genres,v.genre,v.genres,f.genre,f.genres,f.tags].flat().filter(x=>typeof x==='string').map(x=>norm(x).replace(/-/g,' '));}
 function yearOf(t){const v=t?.vault||{},f=v.features||{};const m=[t?.year,t?.releaseYear,t?.releaseDate,v.year,v.releaseYear,v.releaseDate,f.year,f.releaseYear,f.releaseDate].find(x=>/^\d{4}(?:-\d{2}(?:-\d{2})?)?$/.test(String(x??'')));return m?Number(String(m).slice(0,4)):null;}
 function cleanEvents(events, now) {
  const map=new Map();
  for(const e of events||[]){
   if(!e||typeof e.id!=='string'||typeof e.trackKey!=='string'||!e.trackKey||!Number.isFinite(e.startedAt)||e.startedAt<0||e.startedAt>now)continue;
   const old=map.get(e.id);if(!old||(Number(e.updatedAt)||0)>(Number(old.updatedAt)||0))map.set(e.id,e);
  }
  return [...map.values()].sort((a,b)=>a.startedAt-b.startedAt);
 }
 function late(e){const h=Number.isFinite(e.localHour)?e.localHour:new Date(e.startedAt).getHours();return h>=22||h<5;}
 function select(intent,{events=[],library=[],range=intent.range,order='top',now=Date.now(),isPlayable=()=>true,features=()=>null,favorites=new Set()}={}){
  if(intent.history&&!range)return {rows:[],plays:0,seconds:0,unavailable:0,matched:0,needRange:true};
  const hist=new Map();let plays=0,seconds=0;
  if(intent.history)for(const e of cleanEvents(events,now)){
   if(e.startedAt<range.start||e.startedAt>=range.end||intent.timing&&!late(e))continue;
   const sec=Number.isFinite(e.listenedSeconds)?Math.max(0,e.listenedSeconds):0;if(!sec)continue;
   let row=hist.get(e.trackKey);
   if(!row){row={key:e.trackKey,title:e.title||'Untitled',artist:e.artist||'',first:e.startedAt,last:e.startedAt,seconds:0,plays:0};hist.set(e.trackKey,row);}
   row.last=e.startedAt;row.seconds+=sec;row.plays++;seconds+=sec;plays++;
  }
  const lib=new Map();
  for(const t of library||[]){const k=key(t);if(k&&isPlayable(t)&&!lib.has(k))lib.set(k,t);}
  const candidates=intent.history?[...hist.values()]:[...lib].map(([key,t])=>({key,title:t.title,artist:t.artist,first:0,last:0,seconds:0,plays:0}));
  const rows=[];let unavailable=0,unverified=0;
  for(const row of candidates){
   const t=lib.get(row.key); if(!t){unavailable++;continue;}
   if(intent.artist&&!norm(t.artist).includes(norm(intent.artist)))continue;
   if(intent.favorite&&!favorites.has(t.id))continue;
   if(intent.language){const values=languageOf(t);if(!values.length){unverified++;continue;}if(!values.some(v=>languageAliases[intent.language].includes(v)))continue;}
   if(intent.genre){const values=genreOf(t);if(!values.length){unverified++;continue;}if(!values.includes(intent.genre))continue;}
   if(intent.releaseYear){const y=yearOf(t);if(y==null){unverified++;continue;}if(y!==intent.releaseYear)continue;}
   let score=0;
   // For period-based late-night searches use actual listening hour. Otherwise use measured sound only.
   if(intent.energy||intent.bpm||(!intent.history&&intent.timing)){
    const f=features(t);if(!f||f.estimated===true){unverified++;continue;}
    if(intent.energy||intent.timing&&!intent.history){if(!Number.isFinite(f.energy)){unverified++;continue;}const target=intent.energy==='high'?.8:.25;score+=1-Math.abs(target-f.energy);}
    if(intent.bpm){if(!Number.isFinite(f.bpm)){unverified++;continue;}score+=1-Math.min(1,Math.abs(intent.bpm-f.bpm)/50);}
   }
   rows.push({...row,track:t,score});
  }
  rows.sort((a,b)=>order==='chronological'&&intent.history?a.first-b.first||a.key.localeCompare(b.key):b.score-a.score||b.seconds-a.seconds||b.plays-a.plays||String(a.title).localeCompare(String(b.title)));
  const matched=rows.length;
  return {rows:rows.slice(0,intent.count||100),plays,seconds,unavailable,unverified,matched,needRange:false};
 }
 // Do not autocomplete a partially typed conversational command with an external service.
 const isPrivateDraft=text=>!!parseIntent(text)||/^(?:play|queue|replay|add|make me|show me|what did i|what have i|find me)\s+/i.test(String(text||'').trim())||/\bmy (?:college|school|childhood|university|listening|history)\b/i.test(String(text||''));
 const api={parseIntent,isPrivateDraft,rangeOf,select,dateKey,languageOf,genreOf,yearOf,cleanEvents};
 if(typeof module!=='undefined'&&module.exports){module.exports=api;return;}
 let dialog, intent, archive=[],cursor=null,done=false,busy=false,unreadable=0,error='',generation=null,session=0;
 const $ = q=>dialog.querySelector(q);
 const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;};
 const button=(text,fn)=>{const b=el('button',text);b.type='button';b.onclick=fn;return b;};
 const snapshot=()=>{
  try{return root.AfterhoursStats?.getAggregate?.()?.events||root.AfterhoursTasteAdapter?.journal?.()?.events||[];}catch{return [];}
 };
 const library=()=>{try{return [...(typeof requestedRows!=='undefined'?requestedRows:[]),...(typeof tracks!=='undefined'?tracks:[])];}catch{return [];}};
 const ready=t=>{try{return playable(t)&&!root.AfterhoursPlayback?.blocked?.(t);}catch{return false;}};
 const measured=t=>{try{return root.AfterhoursSonic?.isReal?.(t)?root.AfterhoursSonic.features(t):null;}catch{return null;}};
 const reset=()=>{archive=[];cursor=null;done=false;unreadable=0;error='';};
 function ensure(){
  if(dialog)return;
  const style=el('style');
  style.textContent='.ah-personal{color:inherit;background:var(--panel,#16161b);border:1px solid #fff2;border-radius:20px;width:min(680px,calc(100vw - 24px));padding:20px;max-height:calc(100dvh - 32px);overflow:auto}.ah-personal::backdrop{background:#000a;backdrop-filter:blur(6px)}.ah-personal header{display:flex;align-items:flex-start;justify-content:space-between;gap:12px}.ah-personal h2{margin:0}.ah-personal p{font-size:13px;color:var(--muted,#aaa);line-height:1.5}.ah-personal form,.ah-personal .tm-actions{display:flex;gap:10px;flex-wrap:wrap;align-items:end}.ah-personal label{display:grid;gap:6px;flex:1;font-size:12px;min-width:125px}.ah-personal input,.ah-personal select,.ah-personal button{background:#ffffff10;color:inherit;border:1px solid #fff2;border-radius:10px;min-height:42px;padding:8px 12px;font:inherit}.ah-personal button:disabled{opacity:.45}.ah-personal button.primary{background:var(--accent,#c3ef87);color:#111}.ah-personal .tm-results{padding:0;list-style:none;display:grid;gap:5px}.ah-personal li{padding:12px 0;display:flex;align-items:center;border-bottom:1px solid #fff1;gap:10px}.ah-personal li div{min-width:0;flex:1;overflow-wrap:anywhere}.ah-personal li small{display:block;color:var(--muted,#aaa)}.ah-personal .tm-actions{margin:12px 0}.ah-personal [hidden]{display:none!important}';
  document.head.append(style);
  dialog=el('dialog',null,'ah-personal');dialog.setAttribute('aria-labelledby','personal-search-heading');
  dialog.innerHTML='<header><h2 id="personal-search-heading">Musical Time Machine</h2><button type="button" data-close aria-label="Close">✕</button></header><p data-query></p><form><label>From<input type="date" data-from></label><label>Through<input type="date" data-to></label><label>Order<select data-order><option value="top">Top listening / match</option><option value="chronological">Original listening order</option></select></label></form><p aria-live="polite" data-coverage></p><div class="tm-actions" data-actions></div><ol class="tm-results" data-results></ol>';
  document.body.append(dialog);
  $('[data-close]').onclick=()=>dialog.close();
  dialog.addEventListener('close',()=>{session++;});
  $('form').onsubmit=e=>e.preventDefault();$('form').onchange=paint;
 }
 function open(text){
  ensure();const g=root.AfterhoursStats?.archiveGeneration?.()??0;
  if(generation!==g){generation=g;reset();}
  intent=parseIntent(text)||{raw:'',history:true,range:rangeOf(dateKey(new Date(new Date().getFullYear(),new Date().getMonth(),1)),dateKey(new Date()))};
  const title=intent.history?'Musical Time Machine':'Private smart search';$('#personal-search-heading').textContent=title;
  $('form').hidden=!intent.history;
  $('[data-from]').value=intent.range?.from||'';$('[data-to]').value=intent.range?.to||'';
  $('[data-order]').value='top';
  if(!dialog.open)dialog.showModal();paint();
 }
 function paint(){
  if(!intent||!dialog?.open)return;
  const g=root.AfterhoursStats?.archiveGeneration?.()??0;if(g!==generation){generation=g;reset();}
  const filterRange=rangeOf($('[data-from]').value,$('[data-to]').value);
  const filters=[intent.language&&'Language: '+intent.language,intent.genre&&'Genre: '+intent.genre,intent.releaseYear&&'Released: '+intent.releaseYear,intent.timing&&(intent.history?'Recorded listening hour: 22:00–05:00':'Low-energy sound, measured only'),intent.energy&&'Measured '+intent.energy+' energy',intent.bpm&&intent.bpm+' BPM target',intent.artist&&'Artist: '+intent.artist,intent.favorite&&'Favourites'].filter(Boolean);
  $('[data-query]').textContent=[intent.raw,filters.join(' · '),intent.personalPeriod&&!filterRange?'Choose the actual dates of your life period. We do not assume them.':''].filter(Boolean).join(' — ');
  const result=select(intent,{events:[...snapshot(),...archive],library:library(),range:filterRange,order:$('[data-order]').value,isPlayable:ready,features:measured,favorites:typeof favorites!=='undefined'?favorites:new Set()});
  const coverage=$('[data-coverage]');const all=cleanEvents([...snapshot(),...archive],Date.now());
  coverage.textContent=(result.needRange?'Choose a valid inclusive date range.':result.matched?result.matched+' available matches'+(result.rows.length<result.matched?' · showing '+result.rows.length:''):'No matching playable tracks. ') + (intent.history?' · '+result.plays+' audible plays in period, '+Math.round(result.seconds/60)+' min. '+(all.length?'Observed history '+dateKey(new Date(all[0].startedAt))+' – '+dateKey(new Date(all.at(-1).startedAt))+'. ':'No recorded history. ')+(done?'Archive fully read.':'History may be incomplete. '):'')+(result.unavailable?' '+result.unavailable+' unavailable recordings excluded.':'')+(result.unverified?' '+result.unverified+' tracks excluded because supporting metadata or measurements are missing.':'')+(unreadable?' '+unreadable+' encrypted records unreadable.':'')+(error?' '+error:'');
  const actions=$('[data-actions]'),results=$('[data-results]');actions.replaceChildren();results.replaceChildren();
  if(intent.history){const load=button(busy?'Reading…':'Read older encrypted history',loadMore);load.disabled=busy||done;actions.append(load);}
  const ids=result.rows.map(r=>r.track.id);const validRows=()=>generation!==(root.AfterhoursStats?.archiveGeneration?.()??0)?[]:ids.map(id=>library().find(t=>t.id===id&&ready(t))).filter(Boolean);
  const play=button('▶ Play mix',()=>{const ts=validRows();if(!ts.length)return;AfterhoursQueue.first(ts.slice(1).map(t=>t.id));persist();renderQueue();dialog.close();playTrack(ts[0]);});play.className='primary';
  const queueBtn=button('＋ Queue',()=>{const ts=validRows();if(!ts.length)return;AfterhoursQueue.add(ts.map(t=>t.id));persist();renderQueue();toast('Queued '+ts.length+' tracks');});
  const saveBtn=button('Save playlist',()=>{const ts=validRows();if(!ts.length)return;const label=intent.history?'Time Machine · '+filterRange.from+' – '+filterRange.to:'Private search mix';playlists.push({id:'user-'+crypto.randomUUID(),name:label,ids:ts.map(t=>t.id)});persist();render();toast('Saved '+label);});
  for(const b of [play,queueBtn,saveBtn]){b.disabled=!ids.length;actions.append(b);}
  for(const row of result.rows){const item=el('li'),txt=el('div');txt.append(el('strong',row.track.title||'Untitled'),el('small',(row.track.artist||'')+(intent.history?' · '+row.plays+' plays · '+Math.round(row.seconds/60)+' min':'')));item.append(txt,button('Play',()=>{const t=validRows().find(x=>x.id===row.track.id);if(t){dialog.close();playTrack(t);}}));results.append(item);}
 }
 async function loadMore(){
  if(busy||done)return;const g=generation,s=session;busy=true;error='';paint();
  try{for(let i=0;i<5;i++){const p=await root.AfterhoursStats.readArchivePage(cursor);if(g!==root.AfterhoursStats.archiveGeneration()||s!==session)break;archive=cleanEvents([...archive,...(p.events||[])],Date.now());unreadable+=p.unreadable||0;cursor=p.next;if(p.complete||!cursor){done=true;break;}}}
  catch(e){if(s===session&&g===generation)error='Could not read older history. Unlock your synced library and retry.';}
  finally{busy=false;if(dialog?.open)paint();}
 }
 function preview(text,n=8){
  const q=parseIntent(text);if(!q)return null;
  return select(q,{events:[...snapshot(),...(generation===(root.AfterhoursStats?.archiveGeneration?.()??0)?archive:[])],library:library(),isPlayable:ready,features:measured,favorites:typeof favorites!=='undefined'?favorites:new Set()}).rows.slice(0,n).map(x=>x.track);
 }
 root.AfterhoursPersonalSearch={...api,open,preview};
 root.AfterhoursHub?.register({id:'time-machine',label:'Musical Time Machine',icon:'◴',hint:'Replay a day, month, year or era',order:19,open:()=>open()});
})(typeof window==='undefined'?globalThis:window);
