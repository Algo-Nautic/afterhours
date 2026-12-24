'use strict';
(() => {
const from64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0)), enc=new TextEncoder(), dec=new TextDecoder();
let key=null, ctrKey=null, catalogue=[], base=null, privateToken=null, vaultSalt=null, playlists=[], requests=[], statsSync=null, catalogueRepo='afterhours-media';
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
  const material=await crypto.subtle.importKey('raw',enc.encode(password),'PBKDF2',false,['deriveBits']);
  // One PBKDF2 run, two non-extractable views of the same key: AES-GCM (verify + decrypt) and AES-CTR (the keystream
  // GCM uses internally), so a segment can be decrypted progressively while it downloads and verified once complete.
  const bits=await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:from64(v.salt),iterations:v.iterations},material,256);
  const k=await crypto.subtle.importKey('raw',bits,{name:'AES-GCM'},false,['decrypt']);let ck=null;try{ck=await crypto.subtle.importKey('raw',bits,{name:'AES-CTR'},false,['decrypt'])}catch{}new Uint8Array(bits).fill(0);
  const plain=await decrypt(k,v.iv,from64(v.ciphertext),'afterhours-manifest-v1');
  const parsed=JSON.parse(dec.decode(plain));if(!Array.isArray(parsed.tracks))throw Error('Invalid vault manifest.');
  key=k;ctrKey=ck;base=u;privateToken=token;vaultSalt=v.salt;catalogueRepo=chosen;catalogue=parsed.tracks;playlists=Array.isArray(parsed.playlists)?parsed.playlists:[];requests=Array.isArray(parsed.requests)?parsed.requests:[];statsSync=parsed.statsSync||null;return catalogue;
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
const inflight=new Map(),jobs=new Map();
// One network fetch per segment, shared by playback, prefetch and warm-up; result lands in the on-device cache.
// The body is read as a stream into one buffer, so a player can decrypt and play the bytes that have already arrived.
function startJob(p,url){
  let st=jobs.get(p.file);if(st)return st;
  st={buf:new Uint8Array(p.bytes+16),got:0,finished:false,error:null,ping:new Set()};
  const notify=()=>{for(const f of [...st.ping])f()};
  // A download that stops moving for 25 s fails (and is dropped from jobs) instead of leaving "loading…" forever.
  const ac=new AbortController();let stall=0;
  st.cancel=()=>{st.cancelled=true;if(jobs.get(p.file)===st){jobs.delete(p.file);inflight.delete(p.file)}ac.abort()};
  const bump=()=>{clearTimeout(stall);stall=setTimeout(()=>ac.abort(),25000)};bump();
  st.done=(async()=>{try{const res=privateToken?await privateFetch(p.file,privateToken,ac.signal,p.repo||'afterhours-media'):await fetch(url,{cache:'no-store',signal:ac.signal});if(!res.ok){await res.body?.cancel();throw Error('Encrypted track unavailable.')}
    if(res.body?.getReader){const rd=res.body.getReader();for(;;){const {done,value}=await rd.read();if(done)break;bump();
      if(st.got+value.length>st.buf.length){const b=new Uint8Array(Math.max(st.buf.length*2,st.got+value.length));b.set(st.buf.subarray(0,st.got));st.buf=b}
      st.buf.set(value,st.got);st.got+=value.length;notify()}}
    else{const d=new Uint8Array(await res.arrayBuffer());st.buf=d;st.got=d.length}
    const d=st.got===st.buf.length?st.buf.buffer:st.buf.slice(0,st.got).buffer;ccPut(p.file,d);ccDrop(p.file+'.h');return d}
    catch(e){if(st.cancelled)throw new DOMException('Cancelled','AbortError');if(ac.signal.aborted)throw Error('Download stalled. Check your connection.');throw e}finally{clearTimeout(stall)}})();
  st.done.then(()=>{st.finished=true},e=>{st.finished=true;st.error=e}).finally(()=>{if(jobs.get(p.file)===st){jobs.delete(p.file);inflight.delete(p.file)}notify()});
  jobs.set(p.file,st);inflight.set(p.file,st.done);return st;
}
function fetchCipher(p,url,signal){
  const job=startJob(p,url).done;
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
  if(signal?.aborted)throw new DOMException('Cancelled','AbortError'); // before reading ahead: a skipped song must not start another download
  // Read ahead: start the following segment now so playback never waits at a segment boundary.
  if(i+1<t.parts.length&&!lru()[t.parts[i+1].file])prefetch(t,i+1);
  if(signal?.aborted)throw new DOMException('Cancelled','AbortError');
  return result;
}
// Progressive read for the streaming player: emits decrypted pieces as soon as bytes exist (cached head, then the
// network stream), using AES-CTR over the GCM keystream. The whole segment is then GCM-verified; on a failed check the
// stream errors and the player falls back to the fully verified path.
const HEAD=512*1024,FIRST=16*1024,STEP=192*1024;
function ctrAt(iv,pos){const c=new Uint8Array(16);c.set(from64(iv).subarray(0,12));new DataView(c.buffer).setUint32(12,(2+pos/16)>>>0);return c}
async function ctrPlain(p,bytes,pos){return crypto.subtle.decrypt({name:'AES-CTR',counter:ctrAt(p.iv,pos),length:32},ctrKey,bytes)}
async function streamPart(t,i,signal,emit){
  if(!key||!base||!catalogue.some(x=>x.id===t.id))throw Error('Unlock encrypted library first.');
  const p=t.parts[i];if(!p||!/^[a-f0-9]{32}-\d+\.bin$/.test(p.file))throw Error('Invalid vault segment.');
  const url=new URL(p.file,base);if(!trusted(url))throw Error('Untrusted segment source.');
  const aborted=()=>{if(signal?.aborted)throw new DOMException('Cancelled','AbortError')};
  const ivOk=from64(p.iv).length===12;
  if(!ctrKey||!ivOk||prefetched.has(p.file)||lru()[p.file]){emit(await readChunk(t,i,signal));return}
  let pos=0;const plainLen=p.bytes;
  // Cached encrypted head: sound before the network has even answered.
  const head=await ccGet(p.file+'.h');aborted();
  const st=startJob(p,url);
  if(head&&head.byteLength>=16&&st.got<head.byteLength){const n=Math.min(head.byteLength-head.byteLength%16,plainLen);if(n>0){emit(await ctrPlain(p,head.slice(0,n),0));pos=n}}
  while(pos<plainLen){
    aborted();if(st.error)throw st.error;
    const end=st.finished?Math.min(plainLen,st.got-16):Math.min(plainLen,st.got);
    const aligned=st.finished?end:end-end%16;
    if(aligned>pos&&(st.finished||aligned-pos>=(pos===0?FIRST:STEP))){emit(await ctrPlain(p,st.buf.slice(pos,aligned),pos));pos=aligned;continue}
    if(st.finished){if(pos<end||end<0)throw Error('Encrypted track incomplete.');break}
    await new Promise(r=>{const f=()=>{st.ping.delete(f);signal?.removeEventListener('abort',f);r()};st.ping.add(f);signal?.addEventListener('abort',f,{once:true})});
  }
  const full=await st.done;aborted();
  try{await decrypt(key,p.iv,full,t.id+':'+i)}catch{ccDrop(p.file);throw Error('Encrypted segment failed its integrity check.')}
  if(i+1<t.parts.length&&!lru()[t.parts[i+1].file])prefetch(t,i+1);
}
// Head warm: keep only the first 512 KB of a big segment (still encrypted), enough for the first seconds of sound
// while the rest streams. Small segments are warmed whole.
async function warmHead(t,i=0){
  if(!key||!base||!t||!catalogue.some(x=>x.id===t.id)||!Array.isArray(t.parts)||!t.parts[i])return false;
  const p=t.parts[i];if(!/^[a-f0-9]{32}-\d+\.bin$/.test(p.file)||!Number.isSafeInteger(p.bytes))return false;
  if(p.bytes<=HEAD*2)return prefetch(t,i);
  if(lru()[p.file]||lru()[p.file+'.h']||jobs.has(p.file))return true;
  if(!await cc())return false;
  const url=new URL(p.file,base);if(!trusted(url))return false;const ac=new AbortController();
  try{const res=privateToken?await privateFetch(p.file,privateToken,ac.signal,p.repo||'afterhours-media'):await fetch(url,{cache:'no-store',signal:ac.signal});if(!res.ok||!res.body?.getReader){await res.body?.cancel();return false}
    const rd=res.body.getReader(),buf=new Uint8Array(HEAD);let got=0;
    while(got<HEAD){const {done,value}=await rd.read();if(done)break;const n=Math.min(value.length,HEAD-got);buf.set(value.subarray(0,n),got);got+=n}
    ac.abort();if(got<HEAD)return false;await ccPut(p.file+'.h',buf.buffer);return true}catch{ac.abort();return false}
}
function hasHead(t,i=0){const p=t?.parts?.[i];return !!(p&&(lru()[p.file]||lru()[p.file+'.h']))}
function readPart(t,i){
 if(!t||!Array.isArray(t.parts)||!Number.isSafeInteger(i)||i<0||i>=t.parts.length)return Promise.reject(Error('Invalid vault segment.'));
 return readChunk(t,i);
}
async function buildBlob(t,signal){
 const parts=[];for(const i of t.parts.keys())parts.push(await readChunk(t,i,signal));return new Blob(parts,{type:t.mime||'application/octet-stream'});
}
// iPhone background playback: the streaming path needs the service worker, which iOS suspends once the app is in the
// background or the screen is locked. Whole decrypted tracks are held in memory (current + next only) so the player can
// switch to a plain blob before that happens. Cleared on lock.
const held=new Map(),done=new Map(),builds=new Map(),HELD_MAX=2;
function holdBlob(t){
 if(!key||!t||!Array.isArray(t.parts))return Promise.resolve(null);
 let p=held.get(t.id);if(p){held.delete(t.id);held.set(t.id,p);return p}
 const ac=new AbortController();p=buildBlob(t,ac.signal);builds.set(p,{id:t.id,ac});const over=()=>builds.delete(p);p.then(over,over);held.set(t.id,p);p.then(b=>{if(held.get(t.id)===p)done.set(t.id,b)},()=>{if(held.get(t.id)===p)held.delete(t.id)});
 while(held.size>HELD_MAX){const k=held.keys().next().value;held.delete(k);done.delete(k)}
 return p;
}
// A held track that has finished decrypting, returned synchronously: lets a lock-screen skip or a song ending switch
// the player inside that same event (iOS is strictest about starting audio from a backgrounded page after awaits).
function heldNow(t){const b=done.get(t?.id);if(b&&held.has(t.id)){const p=held.get(t.id);held.delete(t.id);held.set(t.id,p);return b}return null}
// Skipping: stop every download that isn't for one of these tracks, so the song you land on gets the whole connection.
// Finished work stays (held songs in memory, segments already in the on-device cache).
function focus(...keep){
 const ids=new Set(),files=new Set();for(const t of keep)if(t){ids.add(t.id);for(const p of t.parts||[])files.add(p.file)}
 for(const [p,b] of [...builds])if(!ids.has(b.id)){builds.delete(p);if(held.get(b.id)===p)held.delete(b.id);b.ac.abort()}
 for(const [f,st] of [...jobs])if(!files.has(f))st.cancel();
}
async function audioBlob(t,signal){
 const p=held.get(t?.id);
 if(p){try{const b=await p;if(signal?.aborted)throw new DOMException('Cancelled','AbortError');return b}catch(e){if(e?.name==='AbortError')throw e}}
 return buildBlob(t,signal);
}
let stream=null,workerReady=null;
const IOS=typeof navigator!=='undefined'&&(/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1));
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
  if(d.progressive){let sent=0;await streamPart(s.track,d.index,s.abort.signal,buf=>{if(stream!==s)throw Error('Stream replaced');sent+=buf.byteLength;port.postMessage({ok:true,piece:buf},[buf])});
   if(stream!==s)throw Error('Stream replaced');port.postMessage({ok:true,done:true,bytes:sent});return}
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
 if(IOS&&typeof document!=='undefined'&&document.hidden)return null;
 if(!await prepareStreaming())return null;closeStream();
 const controller=navigator.serviceWorker.controller;if(!controller)return null;
 const id=crypto.randomUUID(),s={id,track:t,abort:new AbortController(),cache:new Map()};stream=s;
 const acknowledged=await new Promise(resolve=>{const channel=new MessageChannel(),timer=setTimeout(()=>{channel.port1.close();resolve(false)},1500);channel.port1.onmessage=e=>{clearTimeout(timer);channel.port1.close();resolve(e.data?.ok===true)};controller.postMessage({type:'vault-stream-open',id,bytes:t.bytes,parts:t.parts.map(p=>p.bytes),mime:t.mime},[channel.port2])});
 if(!acknowledged||stream!==s){if(stream===s)closeStream();return null}
 return new URL('__vault_audio__/'+id,location.href).href;
}
async function refresh(){if(!privateToken||!key)return null;let chosen=catalogueRepo;let r=await privateFetch('vault-index.json',privateToken,undefined,'afterhours-stream');if(r.ok){chosen='afterhours-stream'}else if(catalogueRepo==='afterhours-media'){await r.body?.cancel();r=await privateFetch('vault-index.json',privateToken,undefined,'afterhours-media')}if(!r.ok)throw Error('Private library refresh failed');const v=await r.json();if(v.salt!==vaultSalt||v.version!==1||v.iterations!==600000)throw Error('Vault key changed; unlock again.');const parsed=JSON.parse(dec.decode(await decrypt(key,v.iv,from64(v.ciphertext),'afterhours-manifest-v1')));if(!Array.isArray(parsed.tracks))throw Error('Invalid catalogue');catalogueRepo=chosen;catalogue=parsed.tracks;playlists=Array.isArray(parsed.playlists)?parsed.playlists:[];requests=Array.isArray(parsed.requests)?parsed.requests:[];statsSync=parsed.statsSync||null;return catalogue;}
function lock(){closeStream();focus();held.clear();done.clear();prefetched.clear();key=null;ctrKey=null;base=null;catalogue=[];privateToken=null;vaultSalt=null;playlists=[];requests=[];statsSync=null;window.AfterhoursStats?.disconnect()}
function getPlaylists(){return playlists}
function getRequests(){return requests}
function getCatalogueRepo(){return catalogueRepo}
function getStatsSync(){return statsSync}
window.AfterhoursVault=Object.freeze({unlock,audioBlob,holdBlob,focus,heldNow,openStream,closeStream,prepareStreaming,lock,refresh,getPlaylists,getRequests,getCatalogueRepo,getStatsSync,readPart,prefetch,warm,warmHead,hasHead,isCached,clearCache});
})();
