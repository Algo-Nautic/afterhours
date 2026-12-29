'use strict';
// Taste control: undo history for taste feedback, dismissible home picks, and honest recommendation-quality counts.
// Extension layer only: it wraps the public AfterhoursTasteAdapter and filters ChatGPT's rendered picks via an observer.
(function(root){
 const DAY=86400000,HKEY='afterhours:taste-history-v1',DKEY='afterhours:taste-dismiss-v1',QKEY='afterhours:taste-quality-v1',MAX_HISTORY=100,DISMISS_DAYS=7,ACCEPT_WINDOW=DAY;
 const dayKey=ts=>{const d=new Date(ts);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
 const emptyDay=()=>({imp:0,acc:0,comp:0,skip:0,dis:0});
 // Pure: counts -> rates for a trailing window.
 function summarize(store,now,days){
  const out={days,impressions:0,accepted:0,completed:0,skipped:0,dismissed:0,acceptRate:null,completionRate:null,dismissRate:null,note:''};
  const from=now-days*DAY;
  for(const [k,v] of Object.entries(store?.days||{})){const [y,m,d]=k.split('-').map(Number),ts=new Date(y,m-1,d).getTime();if(!(ts>=from-DAY+1)||ts>now)continue;out.impressions+=v.imp||0;out.accepted+=v.acc||0;out.completed+=v.comp||0;out.skipped+=v.skip||0;out.dismissed+=v.dis||0}
  if(out.impressions)out.acceptRate=out.accepted/out.impressions,out.dismissRate=out.dismissed/out.impressions;
  if(out.completed+out.skipped)out.completionRate=out.completed/(out.completed+out.skipped);
  if(!out.impressions)out.note='No picks have been shown in this period yet.';
  else if(out.impressions<20)out.note='Only '+out.impressions+' pick'+(out.impressions===1?'':'s')+' shown, too few to trust these percentages yet.';
  else if(out.completed+out.skipped<5)out.note='Fewer than 5 accepted picks have finished, so the completion rate is rough.';
  return out;
 }
 const pruneStore=(s,now)=>{for(const k of Object.keys(s.days))if(now-new Date(k+'T00:00:00').getTime()>60*DAY)delete s.days[k];for(const k of Object.keys(s.pending))if(now-s.pending[k].t>2*DAY)delete s.pending[k];return s};
 // Pure: advance pending impressions using journal events. Returns true if anything changed.
 function reconcile(store,events,now){
  let changed=false;const bump=(ts,f)=>{const d=dayKey(ts);(store.days[d]=store.days[d]||emptyDay())[f]++;changed=true};
  for(const [pk,p] of Object.entries(store.pending)){
   if(!p.ev){
    const hit=(events||[]).filter(e=>e&&e.trackKey===p.k&&e.startedAt>=p.t&&e.startedAt<=p.t+ACCEPT_WINDOW).sort((a,b)=>a.startedAt-b.startedAt)[0];
    if(hit){p.ev=hit.id;bump(hit.startedAt,'acc')}
    else if(now-p.t>ACCEPT_WINDOW){delete store.pending[pk];changed=true;continue}
   }
   if(p.ev&&!p.done){
    const e=(events||[]).find(x=>x&&x.id===p.ev);
    if(e&&e.endedAt){p.done=1;if(e.completed)bump(e.endedAt,'comp');else if(e.earlySkip)bump(e.endedAt,'skip');changed=true}
   }
   if(p.done&&now-p.t>ACCEPT_WINDOW){delete store.pending[pk];changed=true}
  }
  return changed;
 }
 if(typeof module!=='undefined'&&module.exports){module.exports={summarize,reconcile,dayKey};return;}

 const $x=id=>document.getElementById(id),adapter=()=>root.AfterhoursTasteAdapter;
 const read=(k,fb)=>{try{const v=JSON.parse(localStorage.getItem(k));return v??fb}catch{return fb}};
 const write=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v));return true}catch{return false}};
 const el=(tag,text,cls)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e};
 const journal=()=>adapter()?.journal?.()||{};
 const keyOf=t=>adapter()?.key?.(t)||t?.id;
 const pct=r=>r==null?'n/a':Math.round(r*100)+'%';

 // ---------- history ----------
 let originalFeedback=null,lastButtonClick=0;
 const loadHistory=()=>{const h=read(HKEY,[]);return Array.isArray(h)?h:[]};
 function describe(key){
  const a=adapter();let t=null;try{t=a?.library?.().find(x=>keyOf(x)===key)}catch{}
  const j=journal().tracks?.[key]||{};return {title:t?.title||j.title||'Unknown track',artist:t?.artist||j.artist||''};
 }
 const valueOf=key=>journal().tasteFeedback?.[key]?.value||'clear';
 const LABEL={more:'More like this',less:'Less like this',hide:'Hidden from mixes',clear:'No preference'};
 function record(key,to){
  const from=valueOf(key);if(from===to)return null;
  const d=describe(key),e={id:Date.now().toString(36)+Math.random().toString(36).slice(2,6),key,title:d.title,artist:d.artist,from,to,at:Date.now()};
  const h=loadHistory();h.unshift(e);write(HKEY,h.slice(0,MAX_HISTORY));return e;
 }
 function wrapAdapter(){
  const a=adapter();if(!a||a.feedback?.__tasteWrapped)return !!a?.feedback?.__tasteWrapped;
  if(typeof a.feedback!=='function')return false;
  originalFeedback=a.feedback;
  const wrapped=function(id,value){
   const valid=typeof id==='string'&&['more','less','hide','clear'].includes(value);
   const e=valid?record(id,value):null;
   const r=originalFeedback.apply(this,arguments);
   if(e&&Date.now()-lastButtonClick<400)showToast(LABEL[e.to]+' saved',()=>undo(e.id));
   renderSheet();return r;
  };
  wrapped.__tasteWrapped=true;a.feedback=wrapped;return true;
 }
 function undo(id){
  const h=loadHistory(),e=id?h.find(x=>x.id===id):h.find(x=>!x.undone);
  if(!e||e.undone)return null;
  const fn=originalFeedback||adapter()?.feedback;if(typeof fn!=='function')return null;
  fn.call(adapter(),e.key,e.from);e.undone=Date.now();write(HKEY,h);
  root.AfterhoursExperience?.render?.();root.AfterhoursExperience?.now?.();
  renderSheet();showToast('Restored: '+LABEL[e.from]);return e;
 }
 const history=()=>loadHistory();

 // ---------- dismiss ----------
 const loadDismiss=()=>{const d=read(DKEY,{});return d&&typeof d==='object'&&!Array.isArray(d)?d:{}};
 function activeDismiss(){const d=loadDismiss(),now=Date.now();let c=false;for(const k of Object.keys(d))if(!(d[k].until>now)){delete d[k];c=true}if(c)write(DKEY,d);return d}
 const dismissed=()=>Object.entries(activeDismiss()).map(([key,v])=>({key,...v}));
 function dismiss(key,title,artist){
  const d=activeDismiss();d[key]={title:title||'',artist:artist||'',at:Date.now(),until:Date.now()+DISMISS_DAYS*DAY};write(DKEY,d);
  const q=loadQuality();const dk=dayKey(Date.now());(q.days[dk]=q.days[dk]||emptyDay()).dis++;write(QKEY,q);
  applyPicks();root.AfterhoursExperience?.render?.();renderSheet();
  showToast('Hidden for 7 days: '+(title||'pick'),()=>restore(key));
 }
 function restore(key){const d=activeDismiss();if(d[key]){delete d[key];write(DKEY,d)}
  const l=$x('experienceSuggestions');if(l)for(const b of l.querySelectorAll('.experience-pick[data-pick]'))if(b.dataset.pick===key){b.style.display='';delete b.dataset.tasteHidden}
  applyPicks();root.AfterhoursExperience?.render?.();renderSheet()}
 function applyPicks(){
  const list=$x('experienceSuggestions');if(!list)return;const d=activeDismiss();
  for(const b of list.querySelectorAll('.experience-pick[data-pick]')){
   const k=b.dataset.pick,hidden=!!d[k];
   if(hidden){if(b.dataset.tasteHidden!=='1'){b.dataset.tasteHidden='1';b.style.display='none'}continue}
   if(b.dataset.tasteHidden==='1'){b.style.display='';delete b.dataset.tasteHidden}
   if(!b.querySelector('.taste-dismiss')){
    const x=el('span',null,'taste-dismiss');x.setAttribute('role','button');x.tabIndex=0;x.setAttribute('aria-label','Not now: hide this pick for 7 days');x.title='Hide this pick for 7 days';
    x.append(el('span','Not now'),el('span','✕'));b.append(x);
   }
  }
  noteImpressions();
 }
 function pickInfo(b){return {key:b.dataset.pick,title:b.querySelector('strong')?.textContent||'',artist:b.querySelector('.experience-pick-copy span')?.textContent||''}}

 // ---------- quality ----------
 const loadQuality=()=>{const q=read(QKEY,null);return q&&typeof q==='object'?{days:q.days||{},pending:q.pending||{}}:{days:{},pending:{}}};
 function noteImpressions(){
  const list=$x('experienceSuggestions');if(!list||document.visibilityState!=='visible')return;
  const picks=[...list.querySelectorAll('.experience-pick[data-pick]')].filter(b=>b.dataset.tasteHidden!=='1'&&b.offsetParent!==null);const first=$x('pile');if(first?.dataset.pick&&first.offsetParent!==null)picks.push(first); // the top of the pile is a pick too
  if(!picks.length)return;const q=loadQuality(),now=Date.now();let c=false;
  for(const b of picks){const k=b.dataset.pick;
   const live=Object.values(q.pending).some(p=>p.k===k&&now-p.t<ACCEPT_WINDOW);if(live)continue;
   q.pending[k+'@'+now]={k,t:now};const dk=dayKey(now);(q.days[dk]=q.days[dk]||emptyDay()).imp++;c=true}
  if(c)write(QKEY,q);
 }
 function tick(){
  const q=pruneStore(loadQuality(),Date.now());
  reconcile(q,journal().events,Date.now());write(QKEY,q);
 }
 const quality=()=>{tick();const q=loadQuality(),now=Date.now();return {d7:summarize(q,now,7),d30:summarize(q,now,30),method:'A pick counts as accepted if that track is played within 24 hours of the pick being shown; completed means 80% heard, skipped means switched away early.'}};

 // ---------- toast ----------
 let toastEl=null,toastTimer=0;
 function showToast(text,onUndo){
  if(!toastEl){toastEl=el('div',null,'taste-toast');toastEl.setAttribute('role','status');document.body.append(toastEl)}
  toastEl.replaceChildren(el('span',text));
  if(onUndo){const b=el('button','Undo');b.type='button';b.onclick=()=>{clearTimeout(toastTimer);toastEl.style.display='none';onUndo()};toastEl.append(b)}
  toastEl.style.display='flex';clearTimeout(toastTimer);toastTimer=setTimeout(()=>{toastEl.style.display='none'},6000);
 }

 // ---------- sheet ----------
 let dialog=null;
 function ensureDialog(){
  if(dialog)return dialog;dialog=document.createElement('dialog');dialog.className='taste-history-dialog';dialog.setAttribute('aria-labelledby','tasteHistoryTitle');
  dialog.innerHTML='<div class="th-shell"><div class="th-head"><h2 id="tasteHistoryTitle">Taste history</h2><button type="button" class="th-close" aria-label="Close taste history">✕</button></div><section id="thQuality"></section><section id="thDismissed"></section><section id="thList"></section></div>';
  dialog.querySelector('.th-close').onclick=()=>dialog.close();dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close()});
  document.body.append(dialog);return dialog;
 }
 function qualityBlock(){
  const wrap=el('div');wrap.append(el('h3','How well Afterhours knows you'));
  const q=quality();
  const tbl=el('table','th-table');tbl.innerHTML='<thead><tr><th></th><th>7 days</th><th>30 days</th></tr></thead>';const tb=el('tbody');
  const row=(label,f)=>{const tr=el('tr');tr.append(el('th',label),el('td',f(q.d7)),el('td',f(q.d30)));tb.append(tr)};
  row('Picks shown',s=>String(s.impressions));
  row('Played (acceptance)',s=>s.impressions?pct(s.acceptRate)+' ('+s.accepted+')':'n/a');
  row('Finished when played',s=>s.completed+s.skipped?pct(s.completionRate)+' ('+s.completed+' of '+(s.completed+s.skipped)+')':'n/a');
  row('Dismissed (not now)',s=>s.impressions?pct(s.dismissRate)+' ('+s.dismissed+')':'n/a');
  tbl.append(tb);wrap.append(tbl);
  const notes=[...new Set([q.d7.note,q.d30.note].filter(Boolean))];
  for(const n of notes)wrap.append(el('p',n,'th-note'));
  wrap.append(el('p',q.method+' Counts stay on this device.','th-note'));return wrap;
 }
 function renderSheet(){
  if(!dialog||!dialog.open)return;
  dialog.querySelector('#thQuality').replaceChildren(qualityBlock());
  const dsec=dialog.querySelector('#thDismissed'),dm=dismissed();dsec.replaceChildren();
  if(dm.length){dsec.append(el('h3','Hidden picks (7 days)'));for(const d of dm){const r=el('div',null,'th-row');const c=el('div',null,'th-copy');c.append(el('strong',d.title||d.key),el('span','Back '+new Date(d.until).toLocaleDateString()));const b=el('button','Show again');b.type='button';b.onclick=()=>restore(d.key);r.append(c,b);dsec.append(r)}}
  const l=dialog.querySelector('#thList');l.replaceChildren(el('h3','Feedback changes'));const h=loadHistory();
  if(!h.length)l.append(el('p','No taste changes yet. When you use More, Less, Hide or Reset, they appear here with an Undo.','th-note'));
  for(const e of h){
   const r=el('div',null,'th-row');const c=el('div',null,'th-copy');c.append(el('strong',e.title),el('span',(e.artist?e.artist+' · ':'')+LABEL[e.from]+' → '+LABEL[e.to]+' · '+new Date(e.at).toLocaleString([],{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})));
   const b=el('button',e.undone?'Undone':'Undo');b.type='button';b.disabled=!!e.undone;b.onclick=()=>undo(e.id);r.append(c,b);l.append(r);
  }
 }
 function open(){wrapAdapter();ensureDialog();renderSheet();if(!dialog.open)dialog.showModal()}

 // ---------- entry points & styles ----------
 function injectStyles(){
  if($x('tasteHistoryStyle'))return;const s=document.createElement('style');s.id='tasteHistoryStyle';
  s.textContent='.experience-pick{position:relative}.taste-dismiss{position:absolute;top:5px;right:6px;display:inline-flex;gap:4px;align-items:center;padding:2px 7px;border-radius:999px;font-size:10px;line-height:1.4;color:#9da9a0;background:#111713cc;border:1px solid #313b32;cursor:pointer;opacity:.8}.taste-dismiss:hover,.taste-dismiss:focus-visible{opacity:1;color:#f3f5ec;border-color:#c3ef87;outline:none}@media(max-width:720px){.taste-dismiss span:first-child{display:none}.taste-dismiss{padding:3px 8px}}'+
  '.taste-history-open{margin-top:8px;padding:7px 11px;border-radius:10px;border:1px solid #455b43;background:#263226;color:#d3f4ae;font-weight:600;font-size:12px;cursor:pointer}.taste-history-open:hover{border-color:#c3ef87}'+
  '.taste-toast{position:fixed;left:50%;bottom:calc(90px + env(safe-area-inset-bottom));transform:translateX(-50%);z-index:2147483000;display:none;align-items:center;gap:12px;max-width:calc(100vw - 32px);padding:10px 14px;border-radius:12px;background:#202720;border:1px solid #455b43;color:#f3f5ec;font-size:13px;box-shadow:0 8px 28px #0008}.taste-toast button{border:0;background:none;color:#c3ef87;font-weight:700;cursor:pointer;padding:2px 4px}'+
  '.taste-history-dialog{width:min(560px,calc(100vw - 24px));max-height:calc(100vh - 40px);padding:0;border:1px solid #313b32;border-radius:18px;background:#181d19;color:#f3f5ec}.taste-history-dialog::backdrop{background:#000a}.th-shell{padding:18px 18px 22px}.th-head{display:flex;justify-content:space-between;align-items:center}.th-head h2{margin:0;font-size:20px}.th-close{border:0;background:none;color:#9da9a0;font-size:18px;cursor:pointer}.th-shell h3{margin:18px 0 8px;font-size:13px;color:#c3ef87;text-transform:uppercase;letter-spacing:.06em}.th-table{width:100%;border-collapse:collapse;font-size:13px}.th-table th,.th-table td{padding:6px 4px;border-bottom:1px solid #313b32;text-align:right}.th-table th:first-child{text-align:left;color:#c2ccc0;font-weight:500}.th-table thead th{color:#9da9a0;font-size:11px}.th-note{margin:8px 0 0;color:#9da9a0;font-size:12px;line-height:1.45}.th-row{display:flex;gap:10px;align-items:center;justify-content:space-between;padding:9px 0;border-bottom:1px solid #313b32}.th-copy{min-width:0;display:flex;flex-direction:column;gap:2px}.th-copy strong{font-size:14px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.th-copy span{font-size:12px;color:#9da9a0}.th-row button{flex:none;padding:6px 12px;border-radius:9px;border:1px solid #455b43;background:#263226;color:#d3f4ae;cursor:pointer}.th-row button:disabled{opacity:.45;cursor:default}'+
  '.taste-history-dialog .th-shell{overflow:auto;max-height:calc(100vh - 42px)}';
  document.head.append(s);
 }
 function addEntries(){
  const fb=$x('experienceNowFeedback');
  if(fb&&!$x('tasteHistoryNow')){const b=el('button','Taste history','taste-history-open');b.id='tasteHistoryNow';b.type='button';b.onclick=open;fb.insertAdjacentElement('afterend',b)}
  const st=$x('settings');
  if(st&&!$x('tasteHistorySettings')){const row=el('div');row.id='tasteHistorySettings';const b=el('button','Taste history & recommendation quality','green');b.type='button';b.onclick=()=>{try{st.close()}catch{}open()};row.append(b);const anchor=$x('clearDemo');if(anchor)anchor.insertAdjacentElement('afterend',row);else st.append(row)}
 }
 let raf=0;
 function sync(){raf=0;wrapAdapter();addEntries();applyPicks()}
 const schedule=()=>{if(!raf)raf=requestAnimationFrame(sync)};
 function init(){
  injectStyles();sync();
  new MutationObserver(schedule).observe(document.body,{childList:true,subtree:true});
  document.addEventListener('click',e=>{if(e.target.closest?.('[data-exp-feedback]'))lastButtonClick=Date.now()},true);
  // Dismiss handler runs in the capture phase so ChatGPT's pick-click (play) never fires.
  const guard=e=>{const x=e.target.closest?.('.taste-dismiss');if(!x)return;if(e.type==='keydown'&&e.key!=='Enter'&&e.key!==' ')return;e.preventDefault();e.stopPropagation();if(e.type==='click'||e.type==='keydown'){const b=x.closest('.experience-pick');if(b){const i=pickInfo(b);dismiss(i.key,i.title,i.artist)}}};
  document.addEventListener('click',guard,true);document.addEventListener('keydown',guard,true);
  setInterval(()=>{if(document.visibilityState==='visible'){tick();noteImpressions()}},4000);
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')schedule()});
 }
 root.AfterhoursTaste={history,undo,dismissed,quality,open};
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})(typeof window==='undefined'?globalThis:window);
