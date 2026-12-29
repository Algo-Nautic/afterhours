// A Moment belongs to this origin. Resolve titles from the unlocked library at display time.
window.quickMoments = (root, api) => {
  const key = 'ah:quick-moments:1';
  const {audio} = api;
  const clock = t => Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0');
  const same = (a,b) => a.id === b.id && a.time === b.time && a.label === b.label;
  let pending, removed, limit = 20;
  root.innerHTML = `<div class="qp-row"><div class="qp-info"><b data-song></b><small data-hint></small></div>
    <button type="button" data-save class="qp-primary">Save</button></div>
    <input data-label aria-label="Optional moment label" placeholder="Optional label · e.g. Bass drop" maxlength="64" autocomplete="off">
    <p class="qp-note">Saving keeps the song ID, time and label unencrypted in this browser on this site.</p>
    <div class="qp-row"><div class="qp-info" role="status"></div><button type="button" data-undo>Undo</button></div>
    <div data-moments></div>`;
  const get = name => root.querySelector('[data-'+name+']');
  const song = get('song'), hint = get('hint'), save = get('save'), label = get('label');
  const undo = get('undo'), list = get('moments'), status = root.querySelector('[role=status]');
  const read = () => {
    try {
      const rows = JSON.parse(localStorage.getItem(key) ?? '[]');
      if (Array.isArray(rows) && rows.every(r => r && ['string','number'].includes(typeof r.id) &&
          Number.isFinite(r.time) && r.time >= 0 && typeof r.label === 'string')) return rows;
    } catch {}
    status.textContent = 'Saved moments unavailable. Check browser storage.';
    return null;
  };
  function write(rows,message){
    try {
      if(rows.length) localStorage.setItem(key,JSON.stringify(rows));
      else localStorage.removeItem(key);
    } catch { status.textContent='Could not save changes. Check browser storage.'; return false; }
    status.textContent=message;
    return true;
  }
  function now(){
    const t=api.current();
    if(t?.id == null || !audio.readyState || audio.ended || !Number.isFinite(audio.currentTime) ||
       window.AfterhoursBackground?.state?.().silent) return null;
    return {id:t.id, time:Math.max(0,Math.floor(audio.currentTime)), title:t.title};
  }
  function tick(){
    const spot=pending || now();
    song.textContent=spot?.title || 'Play a song to save a moment';
    hint.textContent=pending?'Time held while you label it':spot?'Save this exact spot':'Your saved moments are below';
    save.disabled=!spot;
    save.textContent=spot?'Save '+clock(spot.time):'Save';
  }
  function draw(){
    undo.style.display=removed?'':'none';
    const rows=read();
    list.replaceChildren();
    if(!rows)return;
    const tracks=new Map(api.tracks().map(t=>[t.id,t]));
    const heading=document.createElement('h3');
    heading.textContent=rows.length?'Saved moments · '+rows.length:'No moments yet';
    list.append(heading);
    for(const row of rows.slice(0,limit)){
      const t=tracks.get(row.id), line=document.createElement('div');
      line.className='qp-row';
      line.innerHTML='<button type="button"></button><div class="qp-info"><b></b><small></small></div><button type="button">Delete</button>';
      const [play,del]=line.querySelectorAll('button');
      const title=t?.title || 'Track unavailable';
      line.querySelector('b').textContent=row.label || title;
      line.querySelector('small').textContent=[row.label || !t ? title : '',t?.artist].filter(Boolean).join(' · ');
      play.textContent='▶ '+clock(row.time);
      play.setAttribute('aria-label','Play '+title+' at '+clock(row.time));
      play.disabled=!t;
      play.onclick=()=>api.play(t,row.time);
      del.setAttribute('aria-label','Delete '+(row.label||title)+' at '+clock(row.time));
      del.onclick=()=>{
        const latest=read();
        if(!latest)return;
        const index=latest.findIndex(x=>same(x,row));
        if(index<0)return draw();
        latest.splice(index,1);
        if(write(latest,'Moment removed.')){removed={row,index};draw();undo.focus({preventScroll:true})}
      };
      list.append(line);
    }
    if(rows.length>limit){
      const more=document.createElement('button');
      more.type='button';more.textContent='Show more';
      more.onclick=()=>{limit+=20;draw()};
      list.append(more);
    }
  }
  undo.onclick=()=>{
    const rows=read();
    if(!removed||!rows)return;
    if(!rows.some(x=>same(x,removed.row)))rows.splice(removed.index,0,removed.row);
    if(write(rows,'Moment restored.')){removed=null;draw()}
  };
  label.oninput=()=>{pending=label.value.trim()?pending||now():null;tick()};
  label.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();save.click()}};
  save.onclick=()=>{
    const spot=pending||now(),rows=read();
    if(!spot||!rows)return;
    const entry={id:spot.id,time:spot.time,label:label.value.trim()};
    if(rows.some(x=>same(x,entry))){status.textContent='Already saved.';return}
    if(write([entry,...rows],'Saved at '+clock(entry.time)+'.')){
      label.value='';pending=null;tick();draw();
    }
  };
  const sync=e=>{if(e.key===key||e.key===null)draw()};
  const events=['timeupdate','loadedmetadata','emptied','ended','seeked'];
  events.forEach(name=>audio.addEventListener(name,tick));
  window.addEventListener('storage',sync);
  tick();draw();
  return ()=>{
    events.forEach(name=>audio.removeEventListener(name,tick));
    window.removeEventListener('storage',sync);
  };
};
