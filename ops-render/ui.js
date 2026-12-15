'use strict';
const form=document.getElementById('form'),result=document.getElementById('result');
const catalogue=document.getElementById('catalogue'),search=document.getElementById('catalogue-search'),catalogueResults=document.getElementById('catalogue-results'),live=document.getElementById('live-progress');
const number=form.elements.number,prefill=Number(new URL(location.href).searchParams.get('request'));if(Number.isSafeInteger(prefill)&&prefill>0)number.value=String(prefill);
let missing=[];
function showMissing(){const q=search.value.trim().toLowerCase();catalogueResults.replaceChildren();for(const tr of missing.filter(x=>[x.title,x.artist,x.album,String(x.number)].join(' ').toLowerCase().includes(q))){const row=document.createElement('button');row.type='button';row.className='catalogue-row';row.disabled=!tr.eligible;row.textContent=tr.title+' — '+tr.artist+' • #'+tr.number+(tr.eligible?'':' • Needs exact recording metadata');row.addEventListener('click',()=>{number.value=String(tr.number);form.elements.license.checked=false;number.scrollIntoView({block:'center'});});catalogueResults.append(row);}}
search.addEventListener('input',showMissing);
const batch=document.getElementById('batch'),batchProgress=document.getElementById('batch-progress'),attempted=new Set();
batch.addEventListener('click',async()=>{
 if(!document.getElementById('batch-license').checked){batchProgress.textContent='Confirm authorization for this group first.';return;}
 if(!form.elements.key.value){batchProgress.textContent='Enter your importer access key first.';return;}
 const selected=missing.filter(x=>x.eligible&&!attempted.has(x.number)).slice(0,3);
 if(!selected.length){batchProgress.textContent='No unattempted, exact requests in this session. Reload the catalogue to verify what remains.';return;}
 const key=form.elements.key.value,authorization={Authorization:'Bearer '+key},buttons=form.querySelectorAll('button'),deadline=Date.now()+5*60*1000;const records=[];for(const b of buttons)b.disabled=true;
 try{for(const tr of selected){if(document.hidden||Date.now()>deadline){records.push('Stopped at the session budget.');break;}attempted.add(tr.number);batchProgress.textContent='Running #'+tr.number+' · '+tr.title+' ('+(records.length+1)+' / '+selected.length+')';startProgress(key);
  const r=await fetch('/v1/soulseek-pilot',{method:'POST',headers:{...authorization,'Content-Type':'application/json'},body:JSON.stringify({requestNumber:tr.number,licenseConfirmed:true,licenseBasis:'authorized_soulseek_download_and_private_storage',publish:true})});const d=await r.json();stopProgress();
  if(d.status==='published'){records.push('✓ '+tr.title+' · '+d.quality);missing=missing.filter(x=>x.number!==tr.number);}
  else{records.push('— '+tr.title+' · '+(d.error||'Not published'));if(r.status===401||r.status===503||r.status===409||/budget|capacity|GitHub|Concurrent update/i.test(d.error||''))break;}
  batchProgress.textContent=records.join('\n');}
 }catch{records.push('Connection interrupted; refresh catalogue before retrying.');}finally{stopProgress();for(const b of buttons)b.disabled=false;showMissing();batchProgress.textContent=records.join('\n')+'\nSession complete. Refresh the catalogue for verified totals.';}
});

let pollTimer=null,pollActive=false;
function startProgress(key){pollActive=true;async function tick(){if(!pollActive||document.hidden)return;try{const res=await fetch('/v1/status',{method:'POST',headers:{Authorization:'Bearer '+key}}),data=await res.json();if(!res.ok)return;const j=data.job;live.textContent=(data.busy?'⏳ ':'')+j.phase+(Number.isFinite(j.transferPercent)?' · '+j.transferPercent.toFixed(1)+'%':'')+(j.quality?' · '+j.quality:'');}catch{}if(pollActive&&!document.hidden)pollTimer=setTimeout(tick,3000);}pollTimer=setTimeout(tick,1000);}
function stopProgress(){pollActive=false;clearTimeout(pollTimer);}
const hex=b=>[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('');
form.addEventListener('submit',async e=>{
 e.preventDefault();const d=new FormData(form),buttons=form.querySelectorAll('button'),publish=e.submitter?.value==='publish',preflight=e.submitter?.value==='preflight',loadCatalogue=e.submitter?.value==='catalogue',pilot=e.submitter?.value==='soulseek',audio=d.get('audio'),local=audio instanceof File&&audio.size>0;for(const b of buttons)b.disabled=true;
 try{
  const authorization={Authorization:'Bearer '+d.get('key')};
  let r;
  if(loadCatalogue){result.textContent='Loading your private missing-track catalogue…';r=await fetch('/v1/catalogue',{method:'POST',headers:authorization});const data=await r.json();if(!r.ok)throw Error(data.error||'Could not load catalogue');missing=data.missing;catalogue.hidden=false;document.getElementById('catalogue-count').textContent=data.available+' / '+data.requested+' available · '+missing.length+' not linked';showMissing();result.textContent=data.soulseekConfigured?'Soulseek configured. Select an exact authorized track to download.':'Soulseek credentials not configured.';return;}
  else if(preflight){result.textContent='Verifying GitHub and testing Soulseek TCP reachability…';r=await fetch('/v1/preflight',{method:'POST',headers:authorization});}
  else if(pilot){startProgress(d.get('key'));result.textContent='Starting one authorized Soulseek transfer. Track progress in the status page.';r=await fetch('/v1/soulseek-pilot',{method:'POST',headers:{...authorization,'Content-Type':'application/json'},body:JSON.stringify({requestNumber:Number(d.get('number')),licenseConfirmed:d.get('license')==='on',licenseBasis:'authorized_soulseek_download_and_private_storage',publish:true})});}
  else if(local){
   if(audio.size>100*1024*1024)throw Error('The file exceeds the 100 MiB import limit.');
   if(!d.get('license'))throw Error('Confirm authorization for this recording.');
   result.textContent='Calculating source checksum…';
   const sha=hex(await crypto.subtle.digest('SHA-256',await audio.arrayBuffer()));
   result.textContent='Uploading your selected file for exact lossless verification…';
   r=await fetch('/v1/upload',{method:'POST',headers:{...authorization,'Content-Type':'application/octet-stream','X-Afterhours-Request-Number':String(Number(d.get('number'))),'X-Afterhours-SHA256':sha,'X-Afterhours-License':'authorized','X-Afterhours-Publish':String(publish)},body:audio});
  }else{
   if(!d.get('url')||!d.get('sha'))throw Error('Choose an authorized audio file, or provide a direct URL and its expected SHA-256.');
   result.textContent='Checking the authorized source…';
   r=await fetch('/v1/import',{method:'POST',headers:{...authorization,'Content-Type':'application/json'},body:JSON.stringify({requestNumber:Number(d.get('number')),sourceUrl:d.get('url'),expectedSha256:d.get('sha').trim(),licenseConfirmed:d.get('license')==='on',licenseBasis:'authorized_https_audio_download_and_private_storage',publish})});
  }
  result.textContent=JSON.stringify(await r.json(),null,2);
 }catch(e){result.textContent=e.message||'Connection interrupted. Retry safely; the catalogue detects already imported recordings.';}
 finally{stopProgress();for(const b of buttons)b.disabled=false;}
});
