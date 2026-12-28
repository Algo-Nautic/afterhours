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
      (rows.length?'<p>'+p.days+' days · '+rows.length+' starts · '+p.artists+' artists. '+comparison+'<br>Tap a finding to see the plays behind it.</p>':'<p>No plays here yet. Choose another month or start listening.</p>')+
      '<div class="tj-grid">'+p.claims.map(([tag,title,reason],i)=>'<details data-claim="'+i+'"><summary><small>'+esc(tag)+'</small><strong>'+esc(title)+'</strong>'+esc(reason)+'</summary><div class="tj-proof"></div></details>').join('')+'</div>'+
      (playable.length?'<div class="airLine"><button id="tjPlay" class="airPlay">▶ Play my top '+playable.length+'</button><button id="tjPlaylist">Save playlist</button>'+(staples.length?'<button id="tjRepeat">Play repeat picks</button>':'')+'</div>':'')+
      '<details><summary>How your journal works</summary><p>Rebuilt when opened from this site’s available play history. Months and years use local start dates. Windows start at 5 am, noon, 5 pm and 10 pm. A play counts only the time heard. Top tracks rank by time. Current and incomplete periods can skew comparisons. Energy splits at 50%. Each comparison needs at least five known-length starts and three tracks per group. Differences under ten percentage points are labeled similar. These describe the selected plays only. Saved entries preserve the report as it looked that day.</p></details>';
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
