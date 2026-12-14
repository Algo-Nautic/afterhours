'use strict';
// Virtual audio ranges. No token, key, decrypted cache or persistent storage is held here.
const sessions=new Map();
self.addEventListener('install',e=>e.waitUntil(self.skipWaiting()));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('message',e=>{
 const d=e.data||{};
 if(d.type==='vault-stream-open'&&e.source?.id&&/^[a-f0-9-]{36}$/.test(d.id)&&Number.isSafeInteger(d.bytes)&&d.bytes>0&&Array.isArray(d.parts)&&d.parts.every(n=>Number.isSafeInteger(n)&&n>0)&&d.parts.reduce((a,b)=>a+b,0)===d.bytes){
  sessions.set(d.id,{client:e.source.id,bytes:d.bytes,parts:d.parts,mime:d.mime||'application/octet-stream'});e.ports[0]?.postMessage({ok:true});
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
self.addEventListener('fetch',e=>{
 const url=new URL(e.request.url),prefix=new URL('__vault_audio__/',self.registration.scope).pathname;
 if(url.origin!==self.location.origin||!url.pathname.startsWith(prefix))return;
 e.respondWith((async()=>{
  const id=url.pathname.slice(prefix.length),s=sessions.get(id);if(!s)return new Response('Vault stream expired',{status:404});
  const r=getRange(e.request.headers.get('Range'),s.bytes);
  if(!r)return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+s.bytes}});
  const headers={'Content-Type':s.mime,'Content-Length':String(r.end-r.start+1),'Accept-Ranges':'bytes','Cache-Control':'no-store, private'};
  if(r.partial)headers['Content-Range']='bytes '+r.start+'-'+r.end+'/'+s.bytes;
  if(e.request.method==='HEAD')return new Response(null,{status:r.partial?206:200,headers});
  if(e.request.method!=='GET')return new Response(null,{status:405});
  let i=0,offset=0,cancelled=false;
  while(i<s.parts.length&&offset+s.parts[i]<=r.start){offset+=s.parts[i];i++}
  const stream=new ReadableStream({
   async pull(controller){
    if(cancelled||i>=s.parts.length||offset>r.end){controller.close();return}
    try{
     const length=s.parts[i],buf=await chunk(s,id,i);
     if(cancelled)return;
     const start=Math.max(0,r.start-offset),end=Math.min(length,r.end-offset+1);
     controller.enqueue(new Uint8Array(buf,start,end-start));offset+=length;i++;
     if(offset>r.end||i>=s.parts.length)controller.close();
    }catch(err){if(!cancelled)controller.error(err)}
   },
   cancel(){cancelled=true}
  });
  return new Response(stream,{status:r.partial?206:200,headers});
 })());
});
