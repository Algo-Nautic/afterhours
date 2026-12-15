'use strict';
const form=document.getElementById('form'),result=document.getElementById('result');
const hex=b=>[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('');
form.addEventListener('submit',async e=>{
 e.preventDefault();const d=new FormData(form),buttons=form.querySelectorAll('button'),publish=e.submitter?.value==='publish',preflight=e.submitter?.value==='preflight',pilot=e.submitter?.value==='soulseek',audio=d.get('audio'),local=audio instanceof File&&audio.size>0;for(const b of buttons)b.disabled=true;
 try{
  const authorization={Authorization:'Bearer '+d.get('key')};
  let r;
  if(preflight){result.textContent='Verifying GitHub and testing Soulseek TCP reachability…';r=await fetch('/v1/preflight',{method:'POST',headers:authorization});}
  else if(pilot){result.textContent='Starting one authorized Soulseek transfer. Track progress in the status page.';r=await fetch('/v1/soulseek-pilot',{method:'POST',headers:{...authorization,'Content-Type':'application/json'},body:JSON.stringify({requestNumber:Number(d.get('number')),licenseConfirmed:d.get('license')==='on',licenseBasis:'authorized_soulseek_download_and_private_storage',publish:true})});}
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
 finally{for(const b of buttons)b.disabled=false;}
});
