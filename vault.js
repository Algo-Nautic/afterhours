'use strict';
(() => {
const from64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0)), enc=new TextEncoder(), dec=new TextDecoder();
let key=null, catalogue=[], base=null, privateToken=null, vaultSalt=null, playlists=[], requests=[], statsSync=null, catalogueRepo='afterhours-media';
const allowedRepos=new Set(['afterhours-media','afterhours-stream','afterhours-stream-2','afterhours-media-2']);
async function privateFetch(file,token,signal,repo='afterhours-media'){if(!allowedRepos.has(repo))throw Error('Unapproved private repository.');const mediaApi='https://api.github.com/repos/Algo-Nautic/'+repo+'/contents/';if(!/^(vault-index\.json|[a-f0-9]{32}-\d+\.bin)$/.test(file))throw Error('Invalid private media path.');return fetch(mediaApi+encodeURIComponent(file)+'?ref=main',{headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github.raw+json'},cache:'no-store',signal});}
async function decrypt(k,iv,bytes,aad){return crypto.subtle.decrypt({name:'AES-GCM',iv:from64(iv),additionalData:enc.encode(aad)},k,bytes)}
function trusted(u){return u.origin===location.origin || (u.origin==='https://raw.githubusercontent.com'&& u.pathname.startsWith('/Algo-Nautic/afterhours-media/'));}
async function unlock(indexUrl,password,token=null){
  const u=new URL(indexUrl,location.href);
  if(!trusted(u))throw Error('Vault source must be Afterhours GitHub Pages or its designated GitHub media repository.');
  let r,chosen='afterhours-media';if(token){const extended=await privateFetch('vault-index.json',token,undefined,'afterhours-stream');if(extended.ok){r=extended;chosen='afterhours-stream'}else{await extended.body?.cancel();r=await privateFetch('vault-index.json',token)}}else r=await fetch(u,{cache:'no-store'});if(!r.ok)throw Error(token?'Private GitHub library access denied. Use a read-only token limited to afterhours-media.':'Encrypted library not available.');
  const v=await r.json();
  if(v.version!==1||v.kdf!=='PBKDF2-SHA256'||v.iterations!==600000)throw Error('Unknown vault format.');
  const material=await crypto.subtle.importKey('raw',enc.encode(password),'PBKDF2',false,['deriveKey']);
  const k=await crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt:from64(v.salt),iterations:v.iterations},material,{name:'AES-GCM',length:256},false,['decrypt']);
  const plain=await decrypt(k,v.iv,from64(v.ciphertext),'afterhours-manifest-v1');
  const parsed=JSON.parse(dec.decode(plain));if(!Array.isArray(parsed.tracks))throw Error('Invalid vault manifest.');
  key=k;base=u;privateToken=token;vaultSalt=v.salt;catalogueRepo=chosen;catalogue=parsed.tracks;playlists=Array.isArray(parsed.playlists)?parsed.playlists:[];requests=Array.isArray(parsed.requests)?parsed.requests:[];statsSync=parsed.statsSync||null;return catalogue;
}
// Bounded prefetch: ciphertext only (never decrypted), max 2 entries, 90 s TTL, 24 MB total.
const prefetched=new Map(),PF_MAX=2,PF_TTL=90000,PF_BYTES=24*1048576;
function prefetchSweep(){const now=Date.now();for(const [f,e] of prefetched)if(now-e.at>PF_TTL)prefetched.delete(f)}
function takePrefetch(file){prefetchSweep();const e=prefetched.get(file);if(!e)return null;prefetched.delete(file);return e.data}
// Instant start: a bounded on-device cache of *encrypted* segments (Cache Storage). Without the vault key the bytes
// are useless, so a replay or a warmed track starts from local disk instead of GitHub. Never holds decrypted audio.
const CC_NAME='afterhours-cipher-v1',CC_LRU='afterhours:cipher-lru-v1',CC_MAX=Math.max(64,Math.min(600,+localStorage.getItem('afterhours:cipher-mb')||400))*1048576;
const ccKey=f=>new URL('__cipher__/'+f,location.href).href;let ccOpen=null,ccLru=null;
function cc(){if(!ccOpen)ccOpen=('caches' in self?caches.open(CC_NAME):Promise.reject(Error('no cache'))).catch(()=>null);return ccOpen}
function lru(){if(!ccLru){try{ccLru=JSON.parse(localStorage.getItem(CC_LRU)||'{}')||{}}catch{ccLru={}}}return ccLru}
let lruTimer=0;function lruSave(){clearTimeout(lruTimer);lruTimer=setTimeout(()=>{try{localStorage.setItem(CC_LRU,JSON.stringify(ccLru||{}))}catch{}},400)}
async function ccGet(file){const l=lru();if(!l[file])return null;try{const c=await cc();const r=c&&await c.match(ccKey(file));if(!r){delete l[file];lruSave();return null}const d=await r.arrayBuffer();l[file].at=Date.now();lruSave();return d}catch{return null}}
async function ccPut(file,data){try{const c=await cc();if(!c)return;const l=lru();l[file]={at:Date.now(),bytes:data.byteLength};let total=0;for(const e of Object.values(l))total+=e.bytes||0;
 if(total>CC_MAX){for(const [f,e] of Object.entries(l).sort((a,b)=>a[1].at-b[1].at)){if(total<=CC_MAX*.85||f===file)continue;total-=e.bytes||0;delete l[f];c.delete(ccKey(f)).catch(()=>{})}}
 lruSave();await c.put(ccKey(file),new Response(data.slice(0),{headers:{'Content-Type':'application/octet-stream'}}))}catch{delete lru()[file];lruSave()}}
async function ccDrop(file){delete lru()[file];lruSave();try{(await cc())?.delete(ccKey(file))}catch{}}
function isCached(t,i=0){const p=t?.parts?.[i];return !!(p&&lru()[p.file])}
async function clearCache(){ccLru={};lruSave();ccOpen=null;try{await caches.delete(CC_NAME)}catch{}}
const inflight=new Map();
// One network fetch per segment, shared by playback, prefetch and warm-up; result lands in the on-device cache.
function fetchCipher(p,url,signal){
  let job=inflight.get(p.file);
  if(!job){job=(async()=>{const res=privateToken?await privateFetch(p.file,privateToken,undefined,p.repo||'afterhours-media'):await fetch(url,{cache:'no-store'});if(!res.ok){await res.body?.cancel();throw Error('Encrypted track unavailable.')}const d=await res.arrayBuffer();ccPut(p.file,d);return d})();inflight.set(p.file,job);job.finally(()=>inflight.delete(p.file)).catch(()=>{})}
  if(!signal)return job;
  return new Promise((resolve,reject)=>{if(signal.aborted)return reject(new DOMException('Cancelled','AbortError'));const stop=()=>reject(new DOMException('Cancelled','AbortError'));signal.addEventListener('abort',stop,{once:true});job.then(resolve,reject).finally(()=>signal.removeEventListener('abort',stop))});
}
async function prefetch(t,i=0){
  if(!key||!base||!t||!catalogue.some(x=>x.id===t.id)||!Array.isArray(t.parts)||!Number.isSafeInteger(i)||i<0||i>=t.parts.length)return false;
  const p=t.parts[i];
  if(!p||!/^[a-f0-9]{32}-\d+\.bin$/.test(p.file)||!Number.isSafeInteger(p.bytes)||p.bytes<=0||p.bytes>PF_BYTES)return false;
  if(lru()[p.file]||prefetched.has(p.file))return true;
  const url=new URL(p.file,base);if(!trusted(url))return false;
  try{const data=await fetchCipher(p,url);if(await cc())return true;
    // No Cache Storage (e.g. private browsing): keep it in the small in-memory prefetch instead.
    prefetchSweep();let total=data.byteLength;for(const e of prefetched.values())total+=e.data.byteLength;
    while(prefetched.size&&(prefetched.size>=PF_MAX||total>PF_BYTES)){const [f,e]=prefetched.entries().next().value;total-=e.data.byteLength;prefetched.delete(f)}
    prefetched.set(p.file,{data,at:Date.now()});return true}catch{return false}
}
// Warm the first segments of a track into the on-device cache so tapping it plays at once.
async function warm(t,parts=1){let ok=true;for(let i=0;i<Math.min(parts,t?.parts?.length||0)&&ok;i++)ok=await prefetch(t,i);return ok}
async function readChunk(t,i,signal){
  if(!key||!base||!catalogue.some(x=>x.id===t.id))throw Error('Unlock encrypted library first.');
  const k=key,p=t.parts[i],u=base;
  if(!p||!/^[a-f0-9]{32}-\d+\.bin$/.test(p.file))throw Error('Invalid vault segment.');
  if(signal?.aborted)throw new DOMException('Cancelled','AbortError');
  const url=new URL(p.file,u);if(!trusted(url))throw Error('Untrusted segment source.');
  let cipher=takePrefetch(p.file),local=false;
  if(!cipher){cipher=await ccGet(p.file);local=!!cipher}
  if(!cipher)cipher=await fetchCipher(p,url,signal);
  let result;try{result=await decrypt(k,p.iv,cipher,t.id+':'+i)}catch(e){if(!local)throw e;ccDrop(p.file);result=await decrypt(k,p.iv,await fetchCipher(p,url,signal),t.id+':'+i)}
  // Read ahead: start the following segment now so playback never waits at a segment boundary.
  if(i+1<t.parts.length&&!lru()[t.parts[i+1].file])prefetch(t,i+1);
  if(signal?.aborted)throw new DOMException('Cancelled','AbortError');
  return result;
}
function readPart(t,i){
 if(!t||!Array.isArray(t.parts)||!Number.isSafeInteger(i)||i<0||i>=t.parts.length)return Promise.reject(Error('Invalid vault segment.'));
 return readChunk(t,i);
}
async function audioBlob(t,signal){
 const parts=[];for(const i of t.parts.keys())parts.push(await readChunk(t,i,signal));return new Blob(parts,{type:t.mime||'application/octet-stream'});
}
let stream=null,workerReady=null;
function prepareStreaming(){
 if(!('serviceWorker' in navigator))return Promise.resolve(false);
 if(!workerReady)workerReady=(async()=>{try{
   await navigator.serviceWorker.register('vault-stream-sw.js',{scope:'./',updateViaCache:'none'});
   await navigator.serviceWorker.ready;
   if(!navigator.serviceWorker.controller)await new Promise(resolve=>{const done=()=>{clearTimeout(timer);navigator.serviceWorker.removeEventListener('controllerchange',done);resolve()};const timer=setTimeout(done,1800);navigator.serviceWorker.addEventListener('controllerchange',done,{once:true})});
   return !!navigator.serviceWorker.controller;
 }catch{return false}})();
 return workerReady;
}
if(typeof navigator!=='undefined'&&'serviceWorker' in navigator)navigator.serviceWorker.addEventListener('message',async e=>{
 const d=e.data||{},port=e.ports[0],s=stream;
 if(d.type!=='vault-stream-chunk'||!port)return;
 if(!s||s.id!==d.id||!Number.isInteger(d.index)||d.index<0||d.index>=s.track.parts.length||e.source!==navigator.serviceWorker.controller){port.postMessage({ok:false});return}
 try{
  let data=s.cache.get(d.index);
  if(!data){data=readChunk(s.track,d.index,s.abort.signal);s.cache.set(d.index,data);
   while(s.cache.size>3)s.cache.delete(s.cache.keys().next().value);
  }
  const buf=await data;if(stream!==s)throw Error('Stream replaced');
  const copy=buf.slice(0);port.postMessage({ok:true,buffer:copy},[copy]);
 }catch{port.postMessage({ok:false})}
});
function closeStream(){
 if(!stream)return;
 stream.abort.abort();stream.cache.clear();
 navigator.serviceWorker.controller?.postMessage({type:'vault-stream-close',id:stream.id});stream=null;
}
async function openStream(t){
 if(!Number.isSafeInteger(t.bytes)||!Array.isArray(t.parts)||!t.parts.every(p=>Number.isSafeInteger(p.bytes)&&p.bytes>0)||t.parts.reduce((n,p)=>n+p.bytes,0)!==t.bytes)return null;
 if(!await prepareStreaming())return null;closeStream();
 const controller=navigator.serviceWorker.controller;if(!controller)return null;
 const id=crypto.randomUUID(),s={id,track:t,abort:new AbortController(),cache:new Map()};stream=s;
 const acknowledged=await new Promise(resolve=>{const channel=new MessageChannel(),timer=setTimeout(()=>{channel.port1.close();resolve(false)},1500);channel.port1.onmessage=e=>{clearTimeout(timer);channel.port1.close();resolve(e.data?.ok===true)};controller.postMessage({type:'vault-stream-open',id,bytes:t.bytes,parts:t.parts.map(p=>p.bytes),mime:t.mime},[channel.port2])});
 if(!acknowledged||stream!==s){if(stream===s)closeStream();return null}
 return new URL('__vault_audio__/'+id,location.href).href;
}
async function refresh(){if(!privateToken||!key)return null;let chosen=catalogueRepo;let r=await privateFetch('vault-index.json',privateToken,undefined,'afterhours-stream');if(r.ok){chosen='afterhours-stream'}else if(catalogueRepo==='afterhours-media'){await r.body?.cancel();r=await privateFetch('vault-index.json',privateToken,undefined,'afterhours-media')}if(!r.ok)throw Error('Private library refresh failed');const v=await r.json();if(v.salt!==vaultSalt||v.version!==1||v.iterations!==600000)throw Error('Vault key changed; unlock again.');const parsed=JSON.parse(dec.decode(await decrypt(key,v.iv,from64(v.ciphertext),'afterhours-manifest-v1')));if(!Array.isArray(parsed.tracks))throw Error('Invalid catalogue');catalogueRepo=chosen;catalogue=parsed.tracks;playlists=Array.isArray(parsed.playlists)?parsed.playlists:[];requests=Array.isArray(parsed.requests)?parsed.requests:[];statsSync=parsed.statsSync||null;return catalogue;}
function lock(){closeStream();prefetched.clear();key=null;base=null;catalogue=[];privateToken=null;vaultSalt=null;playlists=[];requests=[];statsSync=null;window.AfterhoursStats?.disconnect()}
function getPlaylists(){return playlists}
function getRequests(){return requests}
function getCatalogueRepo(){return catalogueRepo}
function getStatsSync(){return statsSync}
window.AfterhoursVault=Object.freeze({unlock,audioBlob,openStream,closeStream,prepareStreaming,lock,refresh,getPlaylists,getRequests,getCatalogueRepo,getStatsSync,readPart,prefetch,warm,isCached,clearCache});
})();
