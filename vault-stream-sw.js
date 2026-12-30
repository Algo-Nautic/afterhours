'use strict';
// Virtual audio ranges. No token, key, decrypted cache or persistent storage is held here.
const sessions=new Map();
self.addEventListener('install',e=>e.waitUntil(self.skipWaiting()));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
const valid=d=>/^[a-f0-9-]{36}$/.test(d.id)&&Number.isSafeInteger(d.bytes)&&d.bytes>0&&Array.isArray(d.parts)&&d.parts.every(n=>Number.isSafeInteger(n)&&n>0)&&d.parts.reduce((a,b)=>a+b,0)===d.bytes;
const remember=(d,client)=>{const s={client,bytes:d.bytes,parts:d.parts,mime:d.mime||'application/octet-stream'};sessions.set(d.id,s);return s};
// The browser stops and restarts this worker at will, which empties `sessions` while a song is still playing. Ask the page
// that is playing for the stream's details again, instead of answering 404 and making the player reload the song.
async function recover(id,clientId){
 if(!/^[a-f0-9-]{36}$/.test(id))return null;
 const known=clientId&&await self.clients.get(clientId),pages=known?[known]:await self.clients.matchAll({type:'window'});
 const ask=client=>new Promise(resolve=>{const c=new MessageChannel(),end=v=>{clearTimeout(timer);c.port1.close();resolve(v)},timer=setTimeout(()=>end(null),3000);
  c.port1.onmessage=e=>{const d={...e.data,id};end(d.ok&&valid(d)?remember(d,client.id):null)};client.postMessage({type:'vault-stream-lost',id},[c.port2])});
 return (await Promise.all(pages.map(ask))).find(Boolean)||null;
}
self.addEventListener('message',e=>{
 const d=e.data||{};
 if(d.type==='vault-stream-open'&&e.source?.id&&valid(d)){
  remember(d,e.source.id);e.ports[0]?.postMessage({ok:true});
 }else if(d.type==='vault-stream-close'&&sessions.get(d.id)?.client===e.source?.id)sessions.delete(d.id);
});
function getRange(header,size){
 if(!header)return {start:0,end:size-1,partial:false};
 const m=/^bytes=(\d*)-(\d*)$/.exec(header);
 if(!m||(!m[1]&&!m[2]))return null;
 let start,end;
 if(!m[1]){const n=Number(m[2]);if(!Number.isSafeInteger(n)||n<=0)return null;start=Math.max(0,size-n);end=size-1}
 else{start=Number(m[1]);end=m[2]?Math.min(Number(m[2]),size-1):size-1}
 if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<0||start>=size||end<start)return null;
 return {start,end,partial:true};
}
async function chunk(session,id,i){
 const client=await self.clients.get(session.client);if(!client)throw Error('Vault page unavailable.');
 return new Promise((resolve,reject)=>{
  const c=new MessageChannel(),timer=setTimeout(()=>{c.port1.close();reject(Error('Audio segment timed out'))},60000);
  c.port1.onmessage=e=>{clearTimeout(timer);c.port1.close();if(e.data?.ok&&e.data.buffer instanceof ArrayBuffer&&e.data.buffer.byteLength===session.parts[i])resolve(e.data.buffer);else reject(Error('Audio segment unavailable'))};
  client.postMessage({type:'vault-stream-chunk',id,index:i},[c.port2]);
 });
}
// Progressive segment: the page sends decrypted pieces as they arrive, so playback starts after the first few KB.
function chunkProgressive(session,id,i,onPiece){
 return self.clients.get(session.client).then(client=>{if(!client)throw Error('Vault page unavailable.');
  return new Promise((resolve,reject)=>{
   const c=new MessageChannel();let got=0,timer=0;const arm=()=>{clearTimeout(timer);timer=setTimeout(()=>{c.port1.close();reject(Error('Audio segment timed out'))},60000)};arm();
   c.port1.onmessage=e=>{const m=e.data||{};arm();
    if(m.ok&&m.piece instanceof ArrayBuffer){got+=m.piece.byteLength;if(got>session.parts[i]){clearTimeout(timer);c.port1.close();reject(Error('Audio segment too long'));return}onPiece(m.piece);return}
    clearTimeout(timer);c.port1.close();
    if(m.ok&&m.buffer instanceof ArrayBuffer&&m.buffer.byteLength===session.parts[i]&&got===0){onPiece(m.buffer);resolve();return}
    if(m.ok&&m.done&&got===session.parts[i]){resolve();return}
    reject(Error('Audio segment unavailable'))};
   client.postMessage({type:'vault-stream-chunk',id,index:i,progressive:true},[c.port2]);
  })});
}
// App shell: always the network first, so an update is never hidden. The saved copy is used only when the network
// fails (or a page load gets no answer for 5 s), which lets the app open offline.
const SHELL='afterhours-shell-v1',ASSET=/\.(?:js|css|png|webmanifest|json)$/;
async function shell(req,url,event){
 const c=await caches.open(SHELL),nav=req.mode==='navigate',id=nav?new URL('./',self.registration.scope).href:url.href,head=req.method==='HEAD';
 const saved=async()=>head?c.match(id+'?head'):await c.match(id)||(nav?null:await c.match(id,{ignoreSearch:true}));
 // Keep the last working stylesheet until its replacement is safely cached.
 // Track the write even if the navigation timeout returns a cached page first.
 let done;
 event.waitUntil(new Promise(resolve=>{done=resolve}));
 const net=fetch(req);
 net.then(async res=>{
  if(!res.ok||res.type!=='basic')return;
  if(head)return c.put(id+'?head',new Response(null,{status:200,headers:res.headers}));
  const copy=res.clone();
  const previous=await c.keys(id,{ignoreSearch:true});
  await c.put(id,copy);
  for(const k of previous)if(k.url!==id&&!k.url.endsWith('?head'))await c.delete(k);
 }).then(done,done);
 if(!nav)return net.catch(async err=>{const hit=await saved();if(hit)return hit;throw err});
 let timer;const slow=new Promise(r=>{timer=setTimeout(async()=>r(await saved()),5000)});
 try{return await Promise.race([net,slow.then(hit=>hit||net)])}catch(err){const hit=await saved();if(hit)return hit;throw err}finally{clearTimeout(timer);net.catch(()=>{})}
}
self.addEventListener('fetch',e=>{
 const url=new URL(e.request.url),scope=new URL(self.registration.scope),prefix=new URL('__vault_audio__/',scope).pathname;
 if(url.origin!==self.location.origin)return;
 if(!url.pathname.startsWith(prefix)){
  const rel=url.pathname.slice(scope.pathname.length),own=url.pathname.startsWith(scope.pathname)&&!rel.startsWith('ops-');
  if(own&&(e.request.mode==='navigate'?rel===''||rel==='index.html':ASSET.test(rel))&&(e.request.method==='GET'||e.request.method==='HEAD'))e.respondWith(shell(e.request,url,e));
  return}
 e.respondWith((async()=>{
  const id=url.pathname.slice(prefix.length),known=sessions.get(id),s=known||await recover(id,e.clientId);if(!s)return new Response('Vault stream expired',{status:404});
  const r=getRange(e.request.headers.get('Range'),s.bytes);
  self.clients.get(s.client).then(c=>c?.postMessage({type:'vault-stream-log',id,range:r?r.start+'-'+r.end+'/'+s.bytes:'invalid',status:r?r.partial?206:200:416,recovered:!known}),()=>{}); // for the on-device playback log
  if(!r)return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+s.bytes}});
  const headers={'Content-Type':s.mime,'Content-Length':String(r.end-r.start+1),'Accept-Ranges':'bytes','Cache-Control':'no-store, private'};
  if(r.partial)headers['Content-Range']='bytes '+r.start+'-'+r.end+'/'+s.bytes;
  if(e.request.method==='HEAD')return new Response(null,{status:r.partial?206:200,headers});
  if(e.request.method!=='GET')return new Response(null,{status:405});
  let i=0,offset=0,cancelled=false,cur=null;
  while(i<s.parts.length&&offset+s.parts[i]<=r.start){offset+=s.parts[i];i++}
  const stream=new ReadableStream({
   async pull(controller){
    for(;;){
     if(cancelled)return;
     if(i>=s.parts.length||offset>r.end){controller.close();return}
     if(!cur){const c=cur={q:[],pos:0,done:false,err:null,wake:null};const ping=()=>{const w=c.wake;c.wake=null;w&&w()};
      chunkProgressive(s,id,i,piece=>{if(!cancelled){c.q.push(piece);ping()}}).then(()=>{c.done=true;ping()},err=>{c.err=err;ping()})}
     if(cur.q.length){
      const piece=cur.q.shift(),from=offset+cur.pos,to=from+piece.byteLength-1;cur.pos+=piece.byteLength;
      const a=Math.max(from,r.start),b=Math.min(to,r.end);
      if(b>=a)controller.enqueue(new Uint8Array(piece,a-from,b-a+1));
      if(to>=r.end){cancelled=true;controller.close();return}
      if(b>=a)return;continue}
     if(cur.err){controller.error(cur.err);return}
     if(cur.done){if(cur.pos!==s.parts[i]){controller.error(Error('Audio segment size mismatch'));return}offset+=s.parts[i];i++;cur=null;continue}
     await new Promise(res=>{cur.wake=res});
    }
   },
   cancel(){cancelled=true;if(cur){const w=cur.wake;cur.wake=null;w&&w()}}
  });
  return new Response(stream,{status:r.partial?206:200,headers});
 })());
});
