// Only read the journal the user has already unlocked. No remote requests.
const monthOf = t => {
  const d=new Date(t);
  return d.getFullYear()*12+d.getMonth();
};
const label = m => new Date(Math.floor(m/12),m%12,1).toLocaleDateString('en',{month:'long',year:'numeric'});
const pct = n => n==null?'—':Math.round(n*100)+'%';
const time = s => s<60?Math.round(s)+' sec':s<3600?Math.round(s/60)+' min':(s/3600).toFixed(1)+' h';
const phase = e => {
  const h=e.localHour??new Date(e.startedAt).getHours();
  return h<5||h>=22?'Late night':h<12?'Morning':h<17?'Afternoon':'Evening';
};
const date = e => new Date(e.startedAt).toLocaleString('en',{day:'numeric',month:'short',year:'numeric',hour:'numeric',minute:'2-digit'});
const rank = m => [...m].sort((a,b)=>b[1]-a[1]);
const dayKey = e => new Date(e.startedAt).toDateString();
const sum = events => events.reduce((n,e)=>n+e.listenedSeconds,0);
export function chapters(events,now=Date.now()){
  const out=new Map();
  for(const e of events){
    if(!(e.startedAt>0&&e.startedAt<=now&&Number.isFinite(e.listenedSeconds)&&e.listenedSeconds>0))continue;
    const m=monthOf(e.startedAt);
    if(!out.has(m))out.set(m,[]);
    out.get(m).push(e);
  }
  for(const rows of out.values())rows.sort((a,b)=>a.startedAt-b.startedAt);
  return out;
}
export function portrait(rows,prior=[]){
  const artists=new Map(),songs=new Map(),times=new Map(),past=new Map();
  const add=(m,k,s)=>m.set(k,(m.get(k)||0)+s);
  for(const e of prior)if(e.artist)add(past,e.artist,e.listenedSeconds);
  for(const e of rows){
    add(times,phase(e),e.listenedSeconds);
    if(e.artist)add(artists,e.artist,e.listenedSeconds);
    const id=e.idTrack||JSON.stringify([e.artist,e.title]);
    if(!songs.has(id))songs.set(id,[]);
    songs.get(id).push(e);
  }
  const days=new Set(rows.map(dayKey)).size;
  const total=sum(rows), top=rank(artists)[0], peak=rank(times)[0];
  const ordered=[...songs.values()].map(a=>({a,s:sum(a),days:new Set(a.map(dayKey)).size})).sort((a,b)=>b.s-a.s);
  const repeat=ordered.filter(x=>x.days>=2).sort((a,b)=>b.days-a.days)[0];
  const finished=rows.filter(e=>e.duration>0&&!e.earlySkip&&e.listenedSeconds>=.8*e.duration);
  const known=rows.filter(e=>e.duration>0);
  const skips=rows.filter(e=>e.earlySkip);
  const claims=[];
  if(top)claims.push(['Most time',top[0],time(top[1])+' · '+pct(top[1]/total)+' of listening',rows.filter(e=>e.artist===top[0])]);
  if(repeat)claims.push(['On different days',repeat.a[0].title,repeat.days+' days · '+time(repeat.s),repeat.a]);
  if(peak)claims.push(['Listening window',peak[0],pct(peak[1]/total)+' of time by start hour',rows.filter(e=>phase(e)===peak[0])]);
  if(prior.length){
    const gain=rank(new Map([...artists].map(([name,s])=>[name,s-(past.get(name)||0)])))[0];
    if(gain?.[1]>0)claims.push(['Biggest gain',gain[0],'Up '+time(gain[1])+' from the previous period',prior.concat(rows).filter(e=>e.artist===gain[0])]);
  }
  if(known.length)claims.push(['Follow-through',pct(finished.length/known.length)+' finished',finished.length+' of '+known.length+' known lengths · heard ≥80% without an early skip',known]);
  if(skips.length)claims.push(['Early skips',skips.length+' of '+rows.length+' starts','A skip is a signal, not a dislike.',skips]);
  const sound=rows.filter(e=>e.sound&&!e.sound.estimated&&e.sound.bpm>0);
  if(sound.length)claims.push(['Tempo',Math.round(sound.reduce((n,e)=>n+e.sound.bpm*e.listenedSeconds,0)/sum(sound))+' BPM',pct(sum(sound)/total)+' of time analyzed · time-weighted estimate',sound]);
  // Compare like-for-like starts. A short run of a single track should not define a preference.
  const finishRate=list=>list.filter(e=>!e.earlySkip&&e.listenedSeconds>=.8*e.duration).length/list.length;
  for(const [field,split,lower,higher] of [['energy',.5,'Lower energy','Higher energy'],['bpm',115,'Under 115 BPM','115 BPM and up']]){
    const measured=known.filter(e=>e.sound&&!e.sound.estimated&&Number.isFinite(e.sound[field])&&(field!=='bpm'||e.sound.bpm>0));
    const a=measured.filter(e=>e.sound[field]<split),b=measured.filter(e=>e.sound[field]>=split);
    if([a,b].some(list=>list.length<5||new Set(list.map(e=>e.idTrack)).size<3))continue;
    const x=finishRate(a),y=finishRate(b);
    claims.push(['Finish pattern',Math.abs(x-y)<.1?'Similar finish rates':(x>y?lower:higher)+' leads',
      lower+' · '+pct(x)+' of '+a.length+' starts. '+higher+' · '+pct(y)+' of '+b.length+' starts.',measured]);
  }
  const keepers=ordered.filter(x=>x.days>=3&&x.a.filter(e=>e.earlySkip).length<x.a.length/2);
  if(keepers.length)claims.push(['In rotation',keepers.length+' repeat '+(keepers.length===1?'track':'tracks'),'Played on at least three days with fewer than half early skips',keepers.flatMap(x=>x.a)]);
  return {days,total,claims,ordered,top,artists:artists.size};
}
// Compare distributions, so spending longer listening in one period does not itself change taste.
export function compareTaste(left,right){
  function shares(rows){
    const artists=new Map();
    let total=0;
    for(const e of rows){
      const name=e.artist?.trim();
      if(!name||!(e.listenedSeconds>0)||!Number.isFinite(e.listenedSeconds))continue;
      const key=name.toLowerCase();
      const item=artists.get(key)||{name,seconds:0};
      total+=e.listenedSeconds;
      item.seconds+=e.listenedSeconds;
      artists.set(key,item);
    }
    return {artists,total};
  }
  const a=shares(left),b=shares(right);
  if(!a.total||!b.total)return null;
  const changes=Array.from(new Set([...a.artists.keys(),...b.artists.keys()]),key=>{
    const x=a.artists.get(key),y=b.artists.get(key);
    const before=(x?.seconds||0)/a.total,after=(y?.seconds||0)/b.total;
    return {name:(y||x).name,before,after,delta:after-before};
  }).sort((x,y)=>Math.abs(y.delta)-Math.abs(x.delta)||y.after-x.after);
  const overlap=changes.reduce((n,x)=>n+Math.min(x.before,x.after),0);
  return {overlap,changes};
}

export function timeMixes(left,right,tracks){
  const heard=rows=>new Set(rows.map(e=>e.idTrack));
  const a=heard(left),b=heard(right);
  function picks(rows,include){
    const seconds=new Map();
    for(const e of rows){
      if(!tracks.has(e.idTrack)||e.earlySkip||!include(e.idTrack))continue;
      seconds.set(e.idTrack,(seconds.get(e.idTrack)||0)+e.listenedSeconds);
    }
    return rank(seconds).slice(0,20).map(([id])=>tracks.get(id));
  }
  return [
    picks(left,id=>!b.has(id)),
    picks(left.concat(right),id=>a.has(id)&&b.has(id)),
    picks(right,id=>!a.has(id))
  ];
}

function machine(host,{groups,selected,yearly,filter,tracks,player,esc,append}){
  const periods=new Map(),days=new Map(),daily=new Map();
  for(const [month,events] of groups){
    for(const e of events){
      if(filter!=='All hours'&&phase(e)!==filter)continue;
      const key=yearly?Math.floor(month/12):month;
      if(!periods.has(key))periods.set(key,[]);
      periods.get(key).push(e);
      const day=dayKey(e);
      const stamp=new Date(e.startedAt).setHours(0,0,0,0);
      if(!daily.has(stamp))daily.set(stamp,[]);
      daily.get(stamp).push(e);
      if(key!==(yearly?Math.floor(selected/12):selected))continue;
      if(!days.has(day))days.set(day,[]);
      days.get(day).push(e);
    }
  }
  let byDay=periods.size<2;
  let buckets=byDay?daily:periods;
  let keys=[...buckets.keys()].sort((a,b)=>b-a);
  const dates=[...days.keys()].sort((a,b)=>days.get(b)[0].startedAt-days.get(a)[0].startedAt);
  const target=yearly?Math.floor(selected/12):selected;
  const periodName=k=>yearly?String(k):label(k);
  const name=k=>byDay?dayKey(k):periodName(k);
  const $=id=>host.querySelector('#'+id);
  const options=()=>keys.map(k=>'<option value="'+k+'">'+name(k)+'</option>').join('');
  host.innerHTML=`<section class="tm"><small>TIME MACHINE · ${esc(filter)}</small>
    <strong>How has your taste changed?</strong>
    ${keys.length>=2?`${periods.size>1?'<button id="tmScale"></button>':''}<div class="tm-pair"><label>From<select id="tmLeft"></select></label><label>To<select id="tmRight"></select></label></div>
      <div id="tmResult"></div>`:'<p>Listen on two different days in this window to unlock comparisons.</p>'}
    <div id="tmDay"></div></section>`;
  function playlist(node,title,list){
    if(!list.length)return;
    const block=document.createElement('details');
    block.innerHTML='<summary>'+esc(title)+' · '+list.length+'</summary><p>Starts now. Your existing queue follows this set.</p><div class="airLine"><button class="airPlay">▶ Play first</button><button>Save playlist</button></div><ol>'+list.map(t=>'<li>'+esc(t.title)+' · '+esc(t.artist)+'</li>').join('')+'</ol>';
    const [play,save]=block.querySelectorAll('button');
    play.onclick=()=>{player.play(list,false,{priority:true});host.closest('dialog')?.close()};
    save.onclick=()=>{player.saveList(title,list);save.disabled=true;save.textContent='Saved ✓'};
    node.append(block);
  }
  if(dates.length){
    const day=$('tmDay');
    day.innerHTML='<h3>Replay a day · '+periodName(target)+'</h3><select aria-label="Listening day" id="tmDate">'+dates.map((d,i)=>'<option value="'+i+'">'+d+' · '+time(sum(days.get(d)))+'</option>').join('')+'</select><div id="tmRun"></div>';
    const showDay=()=>{
      const d=dates[+$('tmDate').value],rows=days.get(d),out=$('tmRun');
      const songs=rows.filter(e=>!e.earlySkip).map(e=>tracks.get(e.idTrack)).filter(Boolean);
      out.innerHTML='<p>'+rows.length+' starts · '+songs.length+' playable in order. Repeats stay. Early skips and unavailable songs are left out.</p>';
      playlist(out,d+' · '+filter,songs);
    };
    $('tmDate').onchange=showDay;
    showDay();
  }
  if(keys.length<2)return;
  const left=$('tmLeft'),right=$('tmRight'),out=$('tmResult');
  function setup(){
    buckets=byDay?daily:periods;
    keys=[...buckets.keys()].sort((a,b)=>b-a);
    left.innerHTML=right.innerHTML=options();
    const end=byDay&&dates.length?new Date(days.get(dates[0])[0].startedAt).setHours(0,0,0,0):target;
    const index=Math.max(0,keys.indexOf(end));
    const start=Math.min(index+1,keys.length-1);
    left.value=String(keys[start]);
    right.value=String(keys[start-1]);
    const scale=$('tmScale');
    if(scale)scale.textContent=byDay?(yearly?'Compare years':'Compare months'):'Compare individual days';
    draw();
  }
  if($('tmScale'))$('tmScale').onclick=()=>{byDay=!byDay;setup()};
  function draw(){
    const from=+left.value,to=+right.value;
    append('');
    if(from===to){out.textContent='Choose two different periods.';return}
    const a=buckets.get(from),b=buckets.get(to),result=compareTaste(a,b);
    const title=name(from)+' → '+name(to);
    out.innerHTML='<p>'+time(sum(a))+' across '+a.length+' starts → '+time(sum(b))+' across '+b.length+' starts</p>';
    if(result){
      const {overlap,changes}=result;
      const line=x=>x.name+' · '+pct(x.before)+' → '+pct(x.after);
      const summary=pct(overlap)+' artist overlap';
      append('\n\nTime Machine · '+title+' · '+filter+'\n'+summary+'\n'+changes.slice(0,6).map(line).join('\n'));
      out.insertAdjacentHTML('beforeend',`<div class="tm-score"><div class="tm-ring" style="--share:${overlap*100}%"><b>${pct(overlap)}</b></div>
        <div>Artist overlap<p>Biggest changes in listening share</p></div></div>
        ${changes.slice(0,6).map(x=>'<div class="tm-artist">'+esc(line(x))+'<i style="width:'+x.before*100+'%"></i><i style="width:'+x.after*100+'%"></i></div>').join('')}
        <details><summary>How did I change?</summary><p>Peach shows the first period, lilac the second. Each bar shows an artist’s share of time with known artist names. We add the smaller share for every matched artist. Identical shares give 100%, no shared artists gives 0%. Short or incomplete histories can swing this score. Artist credits match by name, ignoring case.</p></details>`);
    }else out.insertAdjacentHTML('beforeend','<p>Artist names are missing for one or both periods.</p>');
    const sets=timeMixes(a,b,tracks);
    if(sets.some(s=>s.length)){
      out.insertAdjacentHTML('beforeend','<h3>Hear the difference</h3><p>Up to 20 playable tracks per mix, ranked by time heard outside early skips. Any recorded start counts toward which period a track belongs to.</p>');
      sets.forEach((list,i)=>playlist(out,['Only in '+name(from),'Both · '+title,'Only in '+name(to)][i]+' · '+filter,list));
    }
  }
  left.onchange=right.onchange=draw;
  setup();
}

const encoder=new TextEncoder();
async function keyFor(secret,salt){
  const base=await crypto.subtle.importKey('raw',encoder.encode(secret),'PBKDF2',false,['deriveKey']);
  return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:600000,hash:'SHA-256'},base,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
export async function seal(data,secret,site){
  const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));
  const bytes=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:encoder.encode('taste-v1:'+site)},await keyFor(secret,salt),encoder.encode(JSON.stringify(data)));
  return new Blob(['AHT1',salt,iv,bytes],{type:'application/octet-stream'});
}
export async function unseal(file,secret,site){
  if(file.size>12000000||file.size<48)throw Error();
  const bytes=new Uint8Array(await file.arrayBuffer());
  if(new TextDecoder().decode(bytes.slice(0,4))!=='AHT1')throw Error();
  const raw=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.slice(20,32),additionalData:encoder.encode('taste-v1:'+site)},await keyFor(secret,bytes.slice(4,20)),bytes.slice(32));
  return JSON.parse(new TextDecoder().decode(raw));
}
export function journalView({root,player,log,eligible,site}){
  const $=id=>root.querySelector('#'+id), esc=s=>player.esc(String(s??''));
  const local='ah:taste-book:1', groups=chapters(log.events()), now=monthOf(Date.now());
  const tracks=new Map(player.tracks().filter(eligible).map(t=>[t.id,t]));
  const all=[...groups.keys()].sort((a,b)=>b-a);
  let book={},selected=all[0]??now,yearly=false,filter='All hours',pending;
  try{const saved=JSON.parse(localStorage.getItem(local));if(saved&&typeof saved==='object'&&!Array.isArray(saved))book=saved}catch{}
  const write=next=>{try{localStorage.setItem(local,JSON.stringify(next));book=next;return true}catch{player.toast('Could not save. Check browser storage.');return false}};
  const download=(blob,name)=>{const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)};
  const toText=(name,p,rows)=>[name,time(p.total)+' · '+rows.length+' starts · '+p.days+' days · '+p.artists+' artists',...p.claims.map(([tag,title,reason])=>tag+' — '+title+' · '+reason),'Top tracks',...p.ordered.slice(0,10).map(({a,s})=>a[0].title+' — '+a[0].artist+' · '+time(s))].join('\n');
  root.innerHTML=`<style>
  #tasteBook{max-width:960px;margin:auto;overflow-wrap:anywhere}
  #tasteBook section{border:1px solid #ffffff18;background:#19191f;border-radius:20px;padding:18px;margin:14px 0}
  #tasteBook .tj-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,235px),1fr));gap:10px}
  #tasteBook .tj-grid details{border-radius:15px;padding:15px;background:linear-gradient(130deg,#302632,#1d1b24);border:1px solid #ffffff15}
  #tasteBook summary{cursor:pointer;line-height:1.5}
  #tasteBook small{font:700 10px system-ui;letter-spacing:1.6px;text-transform:uppercase;color:#ffb292}
  #tasteBook strong{display:block;font:750 23px/1.15 system-ui;letter-spacing:-.04em;margin:7px 0}
  #tasteBook p,#tasteBook pre{font:500 14px/1.55 system-ui;white-space:pre-wrap;color:#cbc7d4}
  #tasteBook .tj-chart{display:flex;gap:5px;overflow-x:auto;margin:16px 0}
  #tasteBook .tj-chart button{display:flex;flex-direction:column;justify-content:end;flex:1 0 40px;height:108px;gap:6px;background:#ffffff06;color:#dbd5e6;font-size:11px;border-radius:12px;padding:8px 0}
  #tasteBook .tj-chart button[aria-pressed=true]{border-color:#ff926d;background:#ff845f18}
  #tasteBook textarea,#tasteBook input,#tasteBook select{border-radius:12px;padding:10px;max-width:100%;background:#25252c;color:#fff}
  #tasteBook textarea{display:block;width:100%;min-height:88px;margin:10px 0}
  #tasteBook .tj-proof{max-height:240px;overflow:auto;margin-top:10px}
  #tasteBook .tj-proof p{border-top:1px solid #ffffff17;padding:8px 0;margin:0;font-size:12px}
  #tasteBook .tm{background:radial-gradient(ellipse at 90% 0,#38243f,transparent 45%),#121216}
  #tasteBook .tm-pair{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,155px),1fr));gap:10px;margin-top:20px}
  #tasteBook .tm label{min-width:0;font-size:13px}
  #tasteBook .tm select{display:block;width:100%;margin-top:5px;font-size:16px}
  #tasteBook .tm-score{display:flex;align-items:center;gap:16px;margin:20px 0;font-weight:750}
  #tasteBook .tm-score p{margin:4px 0;font-weight:400}
  #tasteBook .tm-ring{flex:none;padding:7px;border-radius:50%;background:conic-gradient(#ffc49b,#c8a6ff var(--share),#ffffff14 var(--share))}
  #tasteBook .tm-ring b{display:grid;place-items:center;background:#18141e;border-radius:50%;width:68px;height:68px;font-size:20px}
  #tasteBook .tm-artist{font:600 13px system-ui;margin:16px 0}
  #tasteBook .tm-artist i{display:block;border-radius:6px;height:5px;background:#ffc49b;margin:4px 0}
  #tasteBook .tm-artist i+i{background:#c8a6ff}
  #tasteBook .tm details{padding:12px 0;border-top:1px solid #ffffff20}
  #tasteBook .tm ol{max-height:190px;overflow:auto;padding-left:24px;font:14px/1.7 system-ui}
  </style><div id="tasteBook"><div id="tjReport"></div>
  <section><small>Personal record</small><h3>What this music means to me</h3>
  <p>Save a dated copy of this report with your own note. Copies stay in this browser unencrypted, even if listening history is cleared. Avoid sensitive details on shared devices.</p>
  <label><input type="checkbox" id="tjAuto"> Keep one automatic report per month on this device</label>
  <p>When enabled, opening Journal saves each available month and refreshes it as plays accumulate. Turning this off stops updates. Saved reports stay until deleted.</p>
  <textarea id="tjNote" placeholder="A song I keep coming back to, a place, a change in my routine…" maxlength="900" aria-label="Taste journal note"></textarea>
  <div class="airLine"><button id="tjSave" class="airPlay">Save entry</button><button id="tjText">Download report (.txt)</button></div><div role="status" id="tjStatus"></div><div id="tjEntries"></div></section>
  <section><small>Portable journal</small><h3>Encrypted backup</h3><p>Only saved entries, including notes and track names. No audio, credentials or raw play logs. Restore to this site only. Use a separate passphrase of at least 12 characters and keep it safe.</p>
  <input id="tjSecret" type="password" autocomplete="new-password" placeholder="Backup passphrase" aria-label="Backup passphrase">
  <div class="airLine"><button id="tjExport">Export encrypted</button><button id="tjRead">Preview backup</button><input id="tjFile" type="file" hidden></div><p role="status" id="tjMessage"></p><button id="tjApply" hidden>Restore new entries</button></section></div>`;
  let report='',heading='';
  function render(){
    const months=[...new Set([selected,...all])].sort((a,b)=>b-a);
    const year=Math.floor(selected/12);
    const read=m=> (yearly?Array.from({length:12},(_,i)=>groups.get(Math.floor(m/12)*12+i)||[]).flat():groups.get(m)||[]).filter(e=>filter==='All hours'||phase(e)===filter);
    const rows=read(selected),prior=read(selected-(yearly?12:1)),p=portrait(rows,prior);
    const axis=Array.from({length:12},(_,i)=>year*12+i), heights=axis.map(m=>sum((groups.get(m)||[]).filter(e=>filter==='All hours'||phase(e)===filter)));
    const max=Math.max(1,...heights);
    heading=(yearly?String(year):label(selected))+' · '+filter;
    const comparison=prior.length?'Previous '+(yearly?'year':'month')+' · '+time(sum(prior)):'No plays recorded in the previous '+(yearly?'year':'month')+'.';
    report=toText(heading,p,rows)+'\n'+comparison+'\nBased on available history only. Partial periods can skew comparisons.';
    const top=p.top;
    const staples=p.ordered.filter(x=>x.days>=3&&x.a.filter(e=>e.earlySkip).length<x.a.length/2).map(x=>tracks.get(x.a[0].idTrack)).filter(Boolean).slice(0,20);
    const playable=p.ordered.map(x=>tracks.get(x.a[0].idTrack)).filter(Boolean).slice(0,20);
    $('tjReport').innerHTML='<div class="airCover"><small>TASTE JOURNAL / '+year+'</small><b>'+esc(top?top[0]:'Your sound')+'</b><span>'+esc(heading)+' · '+time(p.total)+'</span></div>'+
      '<div class="airLine"><select aria-label="Journal period" id="tjMonth">'+months.map(m=>'<option value="'+m+'" '+(m===selected?'selected':'')+'>'+label(m)+'</option>').join('')+'</select><button id="tjYear" aria-pressed="'+yearly+'">'+(yearly?'Show month':'Whole year')+'</button><select aria-label="Listening window" id="tjHour">'+['All hours','Morning','Afternoon','Evening','Late night'].map(v=>'<option '+(v===filter?'selected':'')+'>'+v+'</option>').join('')+'</select></div>'+
      '<div class="tj-chart">'+axis.map((m,i)=>'<button data-month="'+m+'" aria-pressed="'+(yearly||m===selected)+'" aria-label="'+label(m)+' · '+time(heights[i])+'" '+(m>now?'disabled':'')+'><i style="width:45%;border-radius:6px;background:linear-gradient(#ffb089,#bc82ed);height:'+Math.max(1,Math.round(72*heights[i]/max))+'px"></i>'+label(m).slice(0,3)+'</button>').join('')+'</div>'+
      '<div id="tjMachine"></div>'+
      (rows.length?'<p>'+p.days+' days · '+rows.length+' starts · '+p.artists+' artists. '+comparison+'<br>Tap a finding to see the plays behind it.</p>':'<p>No plays here yet. Choose another month or start listening.</p>')+
      '<div class="tj-grid">'+p.claims.map(([tag,title,reason],i)=>'<details data-claim="'+i+'"><summary><small>'+esc(tag)+'</small><strong>'+esc(title)+'</strong>'+esc(reason)+'</summary><div class="tj-proof"></div></details>').join('')+'</div>'+
      (playable.length?'<div class="airLine"><button id="tjPlay" class="airPlay">▶ Play my top '+playable.length+'</button><button id="tjPlaylist">Save playlist</button>'+(staples.length?'<button id="tjRepeat">Play repeat picks</button>':'')+'</div>':'')+
      '<details><summary>How your journal works</summary><p>Rebuilt when opened from this site’s available play history. Months and years use local start dates. Windows start at 5 am, noon, 5 pm and 10 pm. A play counts only the time heard. Top tracks rank by time. Current and incomplete periods can skew comparisons. Energy splits at 50%. Each comparison needs at least five known-length starts and three tracks per group. Differences under ten percentage points are labeled similar. These describe the selected plays only. Saved entries preserve the report as it looked that day.</p></details>';
    const baseReport=report;
    machine($('tjMachine'),{groups,selected,yearly,filter,tracks,player,esc,append:text=>{report=baseReport+text}});
    $('tjMonth').onchange=e=>{selected=+e.target.value;yearly=false;render()};
    $('tjYear').onclick=()=>{yearly=!yearly;render()};
    $('tjHour').onchange=e=>{filter=e.target.value;render()};
    root.querySelectorAll('[data-month]').forEach(b=>b.onclick=()=>{selected=+b.dataset.month;yearly=false;render()});
    root.querySelectorAll('[data-claim]').forEach(d=>d.ontoggle=()=>{
      const out=d.querySelector('.tj-proof');if(!d.open||out.childElementCount)return;
      const a=p.claims[d.dataset.claim][3];let i=0;
      function page(){
        out.querySelector('button')?.remove();
        out.insertAdjacentHTML('beforeend',a.slice(i,i+40).map(e=>'<p>'+esc(e.title)+' · '+esc(e.artist)+'<br>'+date(e)+' · '+time(e.listenedSeconds)+(e.earlySkip?' · skipped':e.duration>0&&e.listenedSeconds>=e.duration*.8?' · finished':'')+(!e.sound?.estimated&&Number.isFinite(e.sound?.energy)?' · '+pct(e.sound.energy)+' energy':'')+(!e.sound?.estimated&&Number.isFinite(e.sound?.bpm)?' · '+Math.round(e.sound.bpm)+' BPM':'')+'</p>').join(''));
        i+=40;
        if(i<a.length){const b=document.createElement('button');b.textContent='More plays';b.onclick=page;out.append(b)}
      }
      page();
    });
    if($('tjRepeat'))$('tjRepeat').onclick=()=>{player.play(staples,true);root.closest('dialog')?.close()};
    if(playable.length){
      $('tjPlay').onclick=()=>{player.play(playable,true);root.closest('dialog')?.close()};
      $('tjPlaylist').onclick=()=>{player.saveList('Journal · '+heading,playable);$('tjPlaylist').disabled=true;$('tjPlaylist').textContent='Saved ✓'};
    }
  }
  function entries(){
    const ids=Object.keys(book).sort((a,b)=>book[b].at-book[a].at);
    $('tjEntries').innerHTML=ids.map((id,i)=>'<details><summary>'+esc(new Date(book[id].at).toLocaleDateString())+' · '+esc(book[id].name)+'</summary><pre>'+esc(book[id].text)+'</pre><button data-drop="'+i+'">Delete entry</button></details>').join('');
    root.querySelectorAll('[data-drop]').forEach(b=>b.onclick=()=>{
      if(!confirm('Delete this saved entry? Automatic reports may be rebuilt on the next visit if enabled.'))return;
      const next={...book};delete next[ids[b.dataset.drop]];
      if(write(next))entries();
    });
  }
  function updateMonths(){
    const next={...book};
    for(const m of all){
      const rows=groups.get(m), name=label(m)+' · Auto';
      const old=Object.keys(next).find(id=>next[id].autoMonth===m);
      if(old&&next[old].starts>=rows.length&&next[old].seconds>=sum(rows))continue;
      if(old&&next[old].starts>rows.length)continue;
      const snapshot=portrait(rows,groups.get(m-1)||[]);
      next[old||crypto.randomUUID()]={autoMonth:m,starts:rows.length,seconds:sum(rows),at:Date.now(),name,text:toText(name,snapshot,rows)};
    }
    if(write(next))entries();
  }
  $('tjAuto').onchange=()=>{
    try{
      localStorage.setItem(local+':auto',$('tjAuto').checked?'yes':'no');
      if($('tjAuto').checked)updateMonths();
    }catch{player.toast('Automatic reports unavailable')}
  };
  try{if(localStorage.getItem(local+':auto')==='yes'){$('tjAuto').checked=true;updateMonths()}}catch{}
  const withNote=()=>report+'\n\nMy note\n'+$('tjNote').value.trim();
  $('tjText').onclick=()=>download(new Blob([withNote()],{type:'text/plain'}),'Afterhours-journal.txt');
  $('tjSave').onclick=()=>{
    if(write({...book,[crypto.randomUUID()]:{name:heading,text:withNote(),at:Date.now()}})){
      $('tjNote').value='';$('tjStatus').textContent='Saved to this browser.';entries();
    }
  };
  const message=s=>$('tjMessage').textContent=s;
  const valid=()=>{if($('tjSecret').value.length>=12)return true;message('Enter at least 12 characters.');return false};
  $('tjExport').onclick=async()=>{
    if(!Object.keys(book).length)return message('Save an entry first.');
    if(!valid())return;
    try{const file=await seal(book,$('tjSecret').value,site);download(file,'Afterhours-'+site+'.aht');message('Encrypted backup prepared.')}
    catch{message('Backup failed. Keep your saved entries.')}
  };
  $('tjRead').onclick=()=>{pending=null;$('tjApply').hidden=true;if(valid())$('tjFile').click()};
  $('tjFile').onchange=async()=>{
    const file=$('tjFile').files[0];if(!file)return;
    $('tjFile').value='';pending=null;$('tjApply').hidden=true;
    try{
      const imported=await unseal(file,$('tjSecret').value,site);
      const records=Object.entries(imported);
      if(!records.length||!records.every(([id,v])=>/^[a-f0-9-]{36}$/.test(id)&&Number.isFinite(v.at)&&typeof v.text==='string'&&typeof v.name==='string'))throw Error();
      pending=records.filter(([id])=>!Object.hasOwn(book,id));
      message(pending.length+' new entries · '+(records.length-pending.length)+' existing IDs skipped. Existing entries will stay unchanged.');
      $('tjApply').hidden=!pending.length;
    }catch{message('Could not open this backup. Check the file, site and passphrase.')}
  };
  $('tjApply').onclick=()=>{
    if(!pending)return;
    if(write({...Object.fromEntries(pending.map(([id,v])=>[id,{name:v.name,text:v.text,at:v.at}])),...book})){pending=null;entries();$('tjApply').hidden=true;message('Restore complete.')}
  };
  render();entries();
}
