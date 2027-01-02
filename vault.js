'use strict';
(() => {
const IOS=typeof navigator!=='undefined'&&(/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1));
const from64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0)), enc=new TextEncoder(), dec=new TextDecoder();
let key=null, ctrKey=null, catalogue=[], base=null, privateToken=null, vaultSalt=null, playlists=[], requests=[], statsSync=null, personSync=null, usage=null, catalogueRepo='afterhours-media';
// The 50 private song repos: afterhours-stream, afterhours-stream-2 to -48, afterhours-media and afterhours-media-2.
const allowedRepos=new Set(['afterhours-media','afterhours-media-2','afterhours-stream',...Array.from({length:47},(_,i)=>'afterhours-stream-'+(i+2))]);
async function privateFetch(file,token,signal,repo='afterhours-media',extra=null){if(!allowedRepos.has(repo))throw Error('Unapproved private repository.');const mediaApi='https://api.github.com/repos/Algo-Nautic/'+repo+'/contents/';if(!/^(vault-index\.json|[a-f0-9]{32}-\d+\.bin)$/.test(file))throw Error('Invalid private media path.');return fetch(mediaApi+encodeURIComponent(file)+'?ref=main',{headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github.raw+json',...(extra?.etag?{'If-None-Match':extra.etag}:{})},cache:'no-store',signal,...(extra?.low?{priority:'low'}:{})});}
async function decrypt(k,iv,bytes,aad){return crypto.subtle.decrypt({name:'AES-GCM',iv:from64(iv),additionalData:enc.encode(aad)},k,bytes)}
function trusted(u){return u.origin===location.origin || (u.origin==='https://raw.githubusercontent.com'&& u.pathname.startsWith('/Algo-Nautic/afterhours-media/'));}
// The last library index, still encrypted, so a remembered device opens at once (and offline) and refreshes behind it.
const IX_KEY=()=>new URL('__cipher__/library-index',location.href).href;let indexTag=null,fromCache=false;
async function indexSave(v,repo,etag){try{const c=await cc();await c?.put(IX_KEY(),new Response(JSON.stringify({v,repo,etag}),{headers:{'Content-Type':'application/json'}}))}catch{}}
async function indexLoad(){try{const r=await (await cc())?.match(IX_KEY());const x=r&&await r.json();return x?.v?.ciphertext&&allowedRepos.has(x.repo)?x:null}catch{return null}}
async function forgetIndex(){try{await (await cc())?.delete(IX_KEY())}catch{}}
// password: the vault passphrase, or the 32 key bytes from a person's pass (people.js). sync: that person's own sync key.
async function unlock(indexUrl,password,token=null,{cached=false,sync=null}={}){
  if(cached&&token){const x=await indexLoad();if(x)try{return await openIndex(new URL(indexUrl,location.href),x.v,x.repo,password,token,x.etag,true,sync)}catch{}}
  const u=new URL(indexUrl,location.href);
  if(!trusted(u))throw Error('Vault source must be Afterhours GitHub Pages or its designated GitHub media repository.');
  let r,chosen='afterhours-media';if(token){const extended=await privateFetch('vault-index.json',token,undefined,'afterhours-stream');if(extended.ok){r=extended;chosen='afterhours-stream'}else{await extended.body?.cancel();r=await privateFetch('vault-index.json',token)}}else r=await fetch(u,{cache:'no-store'});if(!r.ok)throw Error(token?'Private GitHub library access denied. Use a read-only token limited to afterhours-media.':'Encrypted library not available.');
  const v=await r.json(),etag=r.headers?.get?.('etag')||null,items=await openIndex(u,v,chosen,password,token,etag,false,sync);
  if(token)indexSave(v,chosen,etag);return items;
}
const vaultBits=async(password,salt)=>crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:from64(salt),iterations:600000},await crypto.subtle.importKey('raw',enc.encode(password),'PBKDF2',false,['deriveBits']),256);
async function openIndex(u,v,chosen,password,token,etag,stale,sync=null){
  if(!trusted(u))throw Error('Vault source must be Afterhours GitHub Pages or its designated GitHub media repository.');
  if(v.version!==1||v.kdf!=='PBKDF2-SHA256'||v.iterations!==600000)throw Error('Unknown vault format.');
  // One PBKDF2 run, two non-extractable views of the same key: AES-GCM (verify + decrypt) and AES-CTR (the keystream
  // GCM uses internally), so a segment can be decrypted progressively while it downloads and verified once complete.
  const bits=password instanceof Uint8Array?password.slice().buffer:await vaultBits(password,v.salt);
  const k=await crypto.subtle.importKey('raw',bits,{name:'AES-GCM'},false,['decrypt']);let ck=null;try{ck=await crypto.subtle.importKey('raw',bits,{name:'AES-CTR'},false,['decrypt'])}catch{}new Uint8Array(bits).fill(0);
  const plain=await decrypt(k,v.iv,from64(v.ciphertext),'afterhours-manifest-v1');
  const parsed=JSON.parse(dec.decode(plain));if(!Array.isArray(parsed.tracks))throw Error('Invalid vault manifest.');
  key=k;ctrKey=ck;base=u;personSync=sync;privateToken=token;vaultSalt=v.salt;catalogueRepo=chosen;catalogue=parsed.tracks;playlists=Array.isArray(parsed.playlists)?parsed.playlists:[];requests=Array.isArray(parsed.requests)?parsed.requests:[];statsSync=personSync||parsed.statsSync||null;usage=parsed.renderImportUsage||null;indexTag=etag;fromCache=stale;return catalogue;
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
let lruTimer=0;
// Several tabs share this cache: merge with what other tabs wrote instead of overwriting it.
const gone=new Set();
function lruSave(){clearTimeout(lruTimer);lruTimer=setTimeout(()=>{try{const other=JSON.parse(localStorage.getItem(CC_LRU)||'{}')||{},l=lru();for(const [f,e] of Object.entries(other))if(!l[f]&&!gone.has(f))l[f]=e;gone.clear();localStorage.setItem(CC_LRU,JSON.stringify(l))}catch{}},400)}
// Real counters for the diagnostics page. prefetchWasted = fetched ahead, then cancelled or evicted without being played.
const stat={hits:0,misses:0,netBytes:0,netMs:0,prefetched:0,prefetchUsed:0,prefetchWasted:0,retries:0,corrupt:0,evicted:0,requests:0,shared:0,failures:0};
async function ccGet(file){const l=lru();if(!l[file])return null;try{const c=await cc();const r=c&&await c.match(ccKey(file));if(!r){delete l[file];lruSave();return null}const d=await r.arrayBuffer(),e=l[file];if(e){e.at=Date.now();e.n=(e.n||0)+1;if(e.pf){stat.prefetchUsed+=e.bytes||0;delete e.pf}lruSave()}return d}catch{return null}}
// Eviction order: least recently used first, with up to ~5 days of extra life for segments that are played often.
// Offline downloads (pin) and the playing/next songs (shield) are never evicted.
const shield=new Set(),worth=e=>e.at+Math.min(20,e.n||0)*6*3600e3;
async function evict(target,keep){const l=lru(),c=await cc();let total=0;for(const e of Object.values(l))total+=e.bytes||0;
 for(const [f,e] of Object.entries(l).sort((a,b)=>worth(a[1])-worth(b[1]))){if(total<=target)break;if(f===keep||e.pin||shield.has(f.replace(/\.h$/,'')))continue;total-=e.bytes||0;if(e.pf)stat.prefetchWasted+=e.bytes||0;stat.evicted++;delete l[f];gone.add(f);c?.delete(ccKey(f)).catch(()=>{})}
 lruSave();return total}
const limit=()=>CC_MAX+Object.values(lru()).reduce((n,e)=>n+(e.pin?e.bytes||0:0),0);
async function ccPut(file,data,pf=false){const c=await cc();if(!c)return false;const l=lru(),old=l[file];
 l[file]={at:Date.now(),bytes:data.byteLength,n:old?.n||0,...(old?.pin||pins.has(file)?{pin:1}:{}),...(pf?{pf:1}:{})};gone.delete(file);
 const put=()=>c.put(ccKey(file),new Response(data.slice(0),{headers:{'Content-Type':'application/octet-stream'}}));
 try{let total=0;for(const e of Object.values(l))total+=e.bytes||0;const max=limit();if(total>max)await evict(max*.85,file);lruSave();
  try{await put()}catch(e){if(e?.name!=='QuotaExceededError')throw e;await evict(total*.6,file);await put()}   // device storage is full: make room once
  return true}catch{delete lru()[file];gone.add(file);lruSave();return false}}
async function ccDrop(file){delete lru()[file];gone.add(file);lruSave();try{(await cc())?.delete(ccKey(file))}catch{}}
// Offline downloads: files listed here stay until they are removed by hand.
const pins=new Set();
function pinFiles(files,on){for(const f of files){on?pins.add(f):pins.delete(f);const e=lru()[f];if(e){if(on)e.pin=1;else delete e.pin}}lruSave()}
// Give space back for these files. Kept (pinned) files and the playing and next songs stay.
async function drop(files){let n=0;const l=lru();for(const f of files.flatMap(f=>[f,f+'.h'])){const e=l[f];if(!e||e.pin||shield.has(f.replace(/\.h$/,'')))continue;n+=e.bytes||0;await ccDrop(f)}return n}
function protect(list){shield.clear();for(const t of list)for(const p of t?.parts||[])shield.add(p.file)}
// Startup check: forget records whose data the browser removed, and delete data no record points to.
async function reconcile(){try{const c=await cc();if(!c)return;const have=new Set((await c.keys()).map(r=>r.url.split('/__cipher__/')[1])),l=lru();let n=0;
 for(const f of Object.keys(l))if(!have.has(f)){delete l[f];gone.add(f);n++}
 const other=JSON.parse(localStorage.getItem(CC_LRU)||'{}')||{};for(const f of have)if(f!=='library-index'&&!l[f]&&!other[f]&&!jobs.has(f)){await c.delete(ccKey(f));n++}
 if(n)lruSave();return n}catch{}}
function isCached(t,i=0){const p=t?.parts?.[i];return !!(p&&lru()[p.file])}
async function clearCache(keepOffline=false){
 if(keepOffline){const l=lru();for(const [f,e] of Object.entries(l))if(!e.pin)await ccDrop(f);return}
 pins.clear();ccLru={};clearTimeout(lruTimer);try{localStorage.setItem(CC_LRU,'{}')}catch{}ccOpen=null;try{await caches.delete(CC_NAME)}catch{}}
function cached(t){const ps=t?.parts||[],l=lru();let n=0,bytes=0;for(const p of ps)if(l[p.file]){n++;bytes+=l[p.file].bytes||0}return {parts:n,of:ps.length,bytes,full:!!ps.length&&n===ps.length}}
function stats(){const v=Object.values(lru());let bytes=0,pinned=0;for(const e of v){bytes+=e.bytes||0;if(e.pin)pinned+=e.bytes||0}return {...stat,entries:v.length,bytes,pinned,max:CC_MAX,held:done.size,active:[...jobs].map(([file,j])=>({file,got:j.got,background:!!j.bg}))}}
const inflight=new Map(),jobs=new Map();
// One network fetch per segment, shared by playback, prefetch and warm-up; result lands in the on-device cache.
// The body is read as a stream into one buffer, so a player can decrypt and play the bytes that have already arrived.
const RETRIES=4,STALL=15000,OFFLINE_WAIT=45000,isOffline=()=>typeof navigator!=='undefined'&&(globalThis.AfterhoursNetwork?.offline() ?? navigator.onLine === false);
const puts=new Map(); // file -> being written to the device
function startJob(p,url,bg=false){
  let st=jobs.get(p.file);if(st){stat.shared++;if(!bg)st.bg=false;return st}
  st={buf:new Uint8Array(p.bytes+16),got:0,finished:false,error:null,ping:new Set(),bg};stat.requests++;
  const notify=()=>{for(const f of [...st.ping])f()};
  let ac=null,wake=null;
  st.cancel=()=>{st.cancelled=true;if(jobs.get(p.file)===st){jobs.delete(p.file);inflight.delete(p.file)}if(bg)stat.prefetchWasted+=st.got;ac?.abort();wake?.()};
  // One attempt. A dropped connection is retried with growing pauses, and the bytes that already arrived are kept: the
  // API ignores Range requests, so a retry skips over them. A download that stops moving counts as a drop.
  async function pull(){
    ac=new AbortController();let stall=0,seen=0;const from=st.got,t0=performance.now(),bump=()=>{clearTimeout(stall);stall=setTimeout(()=>ac.abort(),STALL)};bump();
    try{const res=privateToken?await privateFetch(p.file,privateToken,ac.signal,p.repo||'afterhours-media',{low:bg}):await fetch(url,{cache:'no-store',signal:ac.signal});
      if(!res.ok){await res.body?.cancel();throw Object.assign(Error('Encrypted track unavailable.'),{final:!(res.status>=500||res.status===429)})}
      if(res.body?.getReader){const rd=res.body.getReader();for(;;){const {done,value}=await rd.read();if(done)break;bump();
        const skip=Math.min(value.length,Math.max(0,from-seen));seen+=value.length;if(skip===value.length)continue;const v=skip?value.subarray(skip):value;
        if(st.got+v.length>st.buf.length){const b=new Uint8Array(Math.max(st.buf.length*2,st.got+v.length));b.set(st.buf.subarray(0,st.got));st.buf=b}
        st.buf.set(v,st.got);st.got+=v.length;notify()}}
      else{const d=new Uint8Array(await res.arrayBuffer());st.buf=d;st.got=d.length}
      if(p.bytes&&st.got<p.bytes+16)throw Error('Encrypted track incomplete.');
      stat.netMs+=performance.now()-t0;stat.netBytes+=st.got-from;
    }finally{clearTimeout(stall)}
  }
  const pause=n=>new Promise(r=>{let timer=0;const end=()=>{clearTimeout(timer);if(typeof removeEventListener==='function')removeEventListener('online',end);wake=null;r()};wake=end;
    if(isOffline()){addEventListener('online',end);timer=setTimeout(end,OFFLINE_WAIT)}else timer=setTimeout(end,Math.min(6000,400*2**n)*(.75+Math.random()/2))});
  st.done=(async()=>{for(let n=0;;n++){try{await pull();break}catch(e){
      if(st.cancelled)throw new DOMException('Cancelled','AbortError');
      if(e.final||n>=RETRIES||(st.bg&&n>=1)){stat.failures++;throw ac?.signal.aborted?Error('Download stalled. Check your connection.'):e}
      stat.retries++;await pause(n);if(st.cancelled)throw new DOMException('Cancelled','AbortError')}}
    const d=st.got===st.buf.length?st.buf.buffer:st.buf.slice(0,st.got).buffer,ahead=bg&&st.bg;if(bg){stat.prefetched+=st.got;if(!ahead)stat.prefetchUsed+=st.got}
    const put=ccPut(p.file,d,ahead);puts.set(p.file,put);put.finally(()=>{if(puts.get(p.file)===put)puts.delete(p.file)});ccDrop(p.file+'.h');return d})();
  st.done.then(()=>{st.finished=true},e=>{st.finished=true;st.error=e}).finally(()=>{if(jobs.get(p.file)===st){jobs.delete(p.file);inflight.delete(p.file)}notify()});
  jobs.set(p.file,st);inflight.set(p.file,st.done);return st;
}
function fetchCipher(p,url,signal,bg=false){
  const job=startJob(p,url,bg).done;
  if(!signal)return job;
  return new Promise((resolve,reject)=>{if(signal.aborted)return reject(new DOMException('Cancelled','AbortError'));const stop=()=>reject(new DOMException('Cancelled','AbortError'));signal.addEventListener('abort',stop,{once:true});job.then(resolve,reject).finally(()=>signal.removeEventListener('abort',stop))});
}
async function prefetch(t,i=0,{background=false}={}){
  if(!key||!base||!t||!catalogue.some(x=>x.id===t.id)||!Array.isArray(t.parts)||!Number.isSafeInteger(i)||i<0||i>=t.parts.length)return false;
  const p=t.parts[i];
  if(!p||!/^[a-f0-9]{32}-\d+\.bin$/.test(p.file)||!Number.isSafeInteger(p.bytes)||p.bytes<=0||p.bytes>PF_BYTES)return false;
  if(lru()[p.file]||prefetched.has(p.file))return true;
  const url=new URL(p.file,base);if(!trusted(url))return false;
  try{const data=await fetchCipher(p,url,null,background),put=puts.get(p.file);if(await cc())return put&&!await put?undefined:true; // undefined: arrived, but the device would not keep it
    // No Cache Storage (e.g. private browsing): keep it in the small in-memory prefetch instead.
    prefetchSweep();let total=data.byteLength;for(const e of prefetched.values())total+=e.data.byteLength;
    while(prefetched.size&&(prefetched.size>=PF_MAX||total>PF_BYTES)){const [f,e]=prefetched.entries().next().value;total-=e.data.byteLength;prefetched.delete(f)}
    prefetched.set(p.file,{data,at:Date.now()});return true}catch(e){return e?.name==='AbortError'?null:false} // null: called off, not failed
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
  if(cipher)stat.hits++;else stat.misses++;
  if(!cipher)cipher=await fetchCipher(p,url,signal);
  let result;try{result=await decrypt(k,p.iv,cipher,t.id+':'+i)}catch(e){if(!local)throw e;stat.corrupt++;await ccDrop(p.file);result=await decrypt(k,p.iv,await fetchCipher(p,url,signal),t.id+':'+i)}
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
  const head=await ccGet(p.file+'.h');aborted();if(head)stat.hits++;else stat.misses++;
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
    ac.abort();if(got<HEAD)return false;stat.netBytes+=got;stat.prefetched+=got;await ccPut(p.file+'.h',buf.buffer,true);return true}catch{ac.abort();return false}
}
function hasHead(t,i=0){const p=t?.parts?.[i];return !!(p&&(lru()[p.file]||lru()[p.file+'.h']))}
function readPart(t,i){
 if(!t||!Array.isArray(t.parts)||!Number.isSafeInteger(i)||i<0||i>=t.parts.length)return Promise.reject(Error('Invalid vault segment.'));
 return readChunk(t,i);
}
// Apple's player guesses positions inside a plain FLAC, so what you hear can be many seconds away from the clock after any
// seek or reload. flac-index.js adds an exact index (same audio bytes, nothing re-encoded); other browsers don't need it.
async function buildBlob(t,signal){
 const parts=[],F=window.AfterhoursFlac,scan=IOS&&F?.isFlac(t.mime)?F.scanner():null;
 for(const i of t.parts.keys()){const d=await readChunk(t,i,signal);parts.push(d);scan?.push(new Uint8Array(d))}
 let exact=null;if(scan)try{exact=F.wrap(parts,scan.done())}catch{}
 return exact||new Blob(parts,{type:t.mime||'application/octet-stream'});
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
// Prefetch that is no longer wanted (queue changed): stop background downloads not listed in `keep`. Playback is untouched.
function cancelPrefetch(keep){const files=new Set();for(const t of keep)for(const p of t?.parts||[])files.add(p.file);let n=0;for(const [f,st] of [...jobs])if(st.bg&&!files.has(f)){st.cancel();n++}return n}
async function audioBlob(t,signal){
 const p=held.get(t?.id);
 if(p){try{const b=await p;if(signal?.aborted)throw new DOMException('Cancelled','AbortError');return b}catch(e){if(e?.name==='AbortError')throw e}}
 return buildBlob(t,signal);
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
 // Browsers restart the service worker whenever they like, and it then forgets this stream: tell it again.
 if(d.type==='vault-stream-lost'&&port){port.postMessage(s&&s.id===d.id&&e.source===navigator.serviceWorker.controller?{ok:true,...streamInfo(s.track)}:{ok:false});return}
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
const streamInfo=t=>({bytes:t.bytes,parts:t.parts.map(p=>p.bytes),mime:t.mime});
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
 const acknowledged=await new Promise(resolve=>{const channel=new MessageChannel(),timer=setTimeout(()=>{channel.port1.close();resolve(false)},1500);channel.port1.onmessage=e=>{clearTimeout(timer);channel.port1.close();resolve(e.data?.ok===true)};controller.postMessage({type:'vault-stream-open',id,...streamInfo(t)},[channel.port2])});
 if(!acknowledged||stream!==s){if(stream===s)closeStream();return null}
 return new URL('__vault_audio__/'+id,location.href).href;
}
async function refresh(){if(!privateToken||!key)return null;let chosen=catalogueRepo;const k0=key;let r=await privateFetch('vault-index.json',privateToken,undefined,'afterhours-stream',{etag:catalogueRepo==='afterhours-stream'?indexTag:null});if(r.status===304){fromCache=false;return null}if(r.ok){chosen='afterhours-stream'}else if(catalogueRepo==='afterhours-media'){await r.body?.cancel();r=await privateFetch('vault-index.json',privateToken,undefined,'afterhours-media')}if(!r.ok)throw Object.assign(Error('Private library refresh failed'),{status:r.status});const v=await r.json(),etag=r.headers?.get?.('etag')||null;if(v.salt!==vaultSalt||v.version!==1||v.iterations!==600000)throw Error('Vault key changed; unlock again.');const parsed=JSON.parse(dec.decode(await decrypt(key,v.iv,from64(v.ciphertext),'afterhours-manifest-v1')));if(!Array.isArray(parsed.tracks))throw Error('Invalid catalogue');if(key!==k0)return null;indexTag=etag;fromCache=false;indexSave(v,chosen,etag);catalogueRepo=chosen;catalogue=parsed.tracks;playlists=Array.isArray(parsed.playlists)?parsed.playlists:[];requests=Array.isArray(parsed.requests)?parsed.requests:[];statsSync=personSync||parsed.statsSync||null;usage=parsed.renderImportUsage||null;return catalogue;}
function lock(){closeStream();focus();held.clear();done.clear();prefetched.clear();key=null;ctrKey=null;base=null;catalogue=[];privateToken=null;vaultSalt=null;playlists=[];requests=[];statsSync=null;personSync=null;usage=null;window.AfterhoursStats?.disconnect()}
function getPlaylists(){return playlists}
function getRequests(){return requests}
// How much of the month's upload allowance the importer has used: {month, rawBytesReserved, maxRawBytes}, or null.
function getUsage(){return usage}
function getCatalogueRepo(){return catalogueRepo}
function getStatsSync(){return statsSync}
function isStale(){return fromCache}
// The key bytes for a new pass: only for whoever types the passphrase again, and only if it is the one that opened this library.
async function keyFor(password){
 if(!key||!vaultSalt||personSync)throw Error('Unlock your library first.');const raw=new Uint8Array(await vaultBits(password,vaultSalt)),iv=crypto.getRandomValues(new Uint8Array(12));
 const probe=await crypto.subtle.encrypt({name:'AES-GCM',iv},await crypto.subtle.importKey('raw',raw,{name:'AES-GCM'},false,['encrypt']),enc.encode('probe'));
 try{await crypto.subtle.decrypt({name:'AES-GCM',iv},key,probe)}catch{throw Error('Wrong passphrase.')}return raw;
}
if(typeof document!=='undefined')setTimeout(reconcile,8000);
window.AfterhoursVault=Object.freeze({unlock,drop,audioBlob,holdBlob,focus,heldNow,openStream,closeStream,prepareStreaming,lock,refresh,getPlaylists,getRequests,getUsage,getCatalogueRepo,getStatsSync,readPart,prefetch,warm,warmHead,hasHead,isCached,clearCache,cached,stats,protect,pinFiles,cancelPrefetch,forgetIndex,isStale,reconcile,keyFor});
})();
