'use strict';
// vault.js progressive playback: pieces decrypted with AES-CTR while the segment downloads equal the plaintext,
// the first piece arrives long before the download ends, a cached head plays with no network, and tampering errors.
const assert=require('assert'),fs=require('fs'),path=require('path'),{webcrypto}=require('crypto');
(async()=>{
  const subtle=webcrypto.subtle,enc=new TextEncoder(),b64=b=>Buffer.from(b).toString('base64');
  const salt=webcrypto.getRandomValues(new Uint8Array(16)),pw='test-pass';
  const mat=await subtle.importKey('raw',enc.encode(pw),'PBKDF2',false,['deriveKey']);
  const key=await subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt,iterations:600000},mat,{name:'AES-GCM',length:256},false,['encrypt']);
  const seal=async(data,aad)=>{const iv=webcrypto.getRandomValues(new Uint8Array(12));return {iv:b64(iv),ct:new Uint8Array(await subtle.encrypt({name:'AES-GCM',iv,additionalData:enc.encode(aad)},key,data))}};
  const id='t1',sizes=[2*1048576+37,700001],audio=sizes.map(n=>{const a=new Uint8Array(n);for(let j=0;j<n;j++)a[j]=(j*7+n)&255;return a}),files={},parts=[];
  for(let i=0;i<2;i++){const s=await seal(audio[i],id+':'+i),f='0123456789abcdef0123456789abcdef-'+i+'.bin';files[f]=s.ct;parts.push({file:f,iv:s.iv,bytes:audio[i].length})}
  const track={id,title:'x',parts,bytes:sizes[0]+sizes[1]};
  const m=await seal(enc.encode(JSON.stringify({tracks:[track]})),'afterhours-manifest-v1');
  files['vault-index.json']=enc.encode(JSON.stringify({version:1,kdf:'PBKDF2-SHA256',iterations:600000,salt:b64(salt),iv:m.iv,ciphertext:b64(m.ct)}));
  const hits={};const store=new Map(),ls=new Map();let delay=4;
  const slow=bytes=>new ReadableStream({async start(c){for(let o=0;o<bytes.length;o+=65536){await new Promise(r=>setTimeout(r,delay));c.enqueue(bytes.slice(o,o+65536))}c.close()}});
  const g={location:{href:'https://algo-nautic.github.io/afterhours/',origin:'https://algo-nautic.github.io'},crypto:webcrypto,TextEncoder,TextDecoder,URL,Response,Blob,DOMException,AbortController,atob,setTimeout,clearTimeout,
    localStorage:{getItem:k=>ls.has(k)?ls.get(k):null,setItem:(k,v)=>ls.set(k,String(v))},
    caches:{open:async()=>({match:async k=>store.has(k)?new Response(store.get(k)):undefined,put:async(k,r)=>store.set(k,new Uint8Array(await r.arrayBuffer())),delete:async k=>store.delete(k)}),delete:async()=>{store.clear();return true}},
    fetch:async(u,o)=>{const f=decodeURIComponent(String(u).split('/contents/')[1].split('?')[0]);hits[f]=(hits[f]||0)+1;if(!files[f])return new Response('',{status:404});return f.endsWith('.json')?new Response(files[f]):new Response(slow(files[f]))},
    navigator:{},window:{}};
  g.self=g;const src=fs.readFileSync(path.join(__dirname,'..','vault.js'),'utf8');
  let handler=null;
  g.MessageChannel=class{constructor(){const a={},b={};a.postMessage=d=>setTimeout(()=>b.onmessage?.({data:d}));b.postMessage=d=>setTimeout(()=>a.onmessage?.({data:d}));a.close=b.close=()=>{};this.port1=a;this.port2=b}};
  const controller={postMessage:(msg,ports)=>ports?.[0]?.postMessage({ok:true})};
  g.navigator.serviceWorker={addEventListener:(t,f)=>{if(t==='message')handler=f},controller,ready:Promise.resolve(),register:async()=>{}};
  new Function(...Object.keys(g),src)(...Object.values(g));const V2=g.window.AfterhoursVault;
  const t=(await V2.unlock('vault-index.json',pw,'tok'))[0];
  const sid=/__vault_audio__\/(.+)$/.exec(await V2.openStream(t))[1];
  // Drive the page's message handler the way the service worker does.
  const run=async index=>{const msgs=[];let first=null;const t0=Date.now();
    await new Promise(res=>{const port={postMessage:m=>{msgs.push(m);if(m.piece&&first===null)first=Date.now()-t0;if(m.done||m.ok===false||m.buffer)res()}};
      handler({data:{type:'vault-stream-chunk',id:sid,index,progressive:true},ports:[port],source:controller})});
    return {msgs,first,total:Date.now()-t0}};
  const r0=await run(0);
  const pieces=r0.msgs.filter(m=>m.piece);assert.ok(pieces.length>3,'segment arrives in several pieces');
  const got=Buffer.concat(pieces.map(m=>Buffer.from(m.piece)));assert.ok(got.equals(Buffer.from(audio[0])),'progressive plaintext matches');
  assert.ok(r0.msgs.at(-1).done&&r0.msgs.at(-1).bytes===sizes[0],'done with size');
  assert.ok(r0.first<r0.total/3,'first piece well before the end ('+r0.first+'ms of '+r0.total+'ms)');
  // Cached now: second run is a single whole piece.
  const r0b=await run(0);assert.strictEqual(r0b.msgs.filter(m=>m.piece).length,1);
  // Head warm for a big segment: clear the cache, warm head, play — first bytes come from disk before any network data.
  await V2.clearCache();for(const k of Object.keys(hits))delete hits[k];
  assert.strictEqual(await V2.warmHead(t,0),true);assert.ok(V2.hasHead(t,0)&&!V2.isCached(t,0),'head only');
  delay=60;const r1=await run(0);const g1=Buffer.concat(r1.msgs.filter(m=>m.piece).map(m=>Buffer.from(m.piece)));assert.ok(g1.equals(Buffer.from(audio[0])),'head + stream matches');
  assert.ok(r1.msgs[0].piece.byteLength===512*1024&&r1.first<40,'head piece is immediate ('+r1.first+'ms)');delay=4;
  // Tampered ciphertext: the stream must end in an error, not "done".
  await V2.clearCache();const f1=parts[1].file;files[f1]=files[f1].slice();files[f1][1000]^=1;
  const r2=await run(1);assert.strictEqual(r2.msgs.at(-1).ok,false,'tampered segment errors');assert.ok(!V2.isCached(t,1),'tampered segment not kept');
  console.log('progressive-stream: ok (first piece '+r0.first+'ms of '+r0.total+'ms)');
})().catch(e=>{console.error(e);process.exit(1)});
