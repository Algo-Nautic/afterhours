'use strict';
// Skipping past a song must stop its download (all segments), keep the target's, and let it be fetched again later.
const assert=require('assert'),fs=require('fs'),path=require('path'),{webcrypto}=require('crypto');
const wait=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  const subtle=webcrypto.subtle,enc=new TextEncoder(),b64=b=>Buffer.from(b).toString('base64');
  const salt=webcrypto.getRandomValues(new Uint8Array(16)),mat=await subtle.importKey('raw',enc.encode('pw'),'PBKDF2',false,['deriveKey']);
  const key=await subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt,iterations:600000},mat,{name:'AES-GCM',length:256},false,['encrypt']);
  const seal=async(data,aad)=>{const iv=webcrypto.getRandomValues(new Uint8Array(12));return {iv:b64(iv),ct:new Uint8Array(await subtle.encrypt({name:'AES-GCM',iv,additionalData:enc.encode(aad)},key,data))}};
  const files={},tracks=[];
  for(const n of [1,2,3]){const parts=[];for(let i=0;i<4;i++){const s=await seal(new Uint8Array(3000).fill(n*10+i),'t'+n+':'+i),f=String(n).repeat(32)+'-'+i+'.bin';files[f]=s.ct;parts.push({file:f,iv:s.iv,bytes:3000})}tracks.push({id:'t'+n,parts,bytes:12000})}
  const m=await seal(enc.encode(JSON.stringify({tracks})),'afterhours-manifest-v1');
  files['vault-index.json']=enc.encode(JSON.stringify({version:1,kdf:'PBKDF2-SHA256',iterations:600000,salt:b64(salt),iv:m.iv,ciphertext:b64(m.ct)}));
  const started={},aborted=[];
  // Slow network: three pieces, 15 ms apart; honours abort like fetch does.
  const slow=(f,signal)=>new Response(new ReadableStream({async start(c){let off=false;signal?.addEventListener('abort',()=>{off=true;aborted.push(f);c.error(new DOMException('x','AbortError'))});
    for(let k=0;k<3&&!off;k++){await wait(15);if(off)return;const d=files[f],s=Math.ceil(d.length/3);c.enqueue(d.slice(k*s,(k+1)*s))}if(!off)c.close()}}));
  const g={location:{href:'https://x.io/a/',origin:'https://x.io'},crypto:webcrypto,TextEncoder,TextDecoder,URL,Response,Blob,DOMException,atob,setTimeout,clearTimeout,localStorage:{getItem:()=>null,setItem(){}},
    fetch:async(u,o)=>{const f=decodeURIComponent(String(u).split('/contents/')[1].split('?')[0]);started[f]=(started[f]||0)+1;return f==='vault-index.json'?new Response(files[f]):slow(f,o?.signal)},navigator:{},window:{}};
  const store=new Map();g.caches={open:async()=>({match:async k=>store.has(k)?new Response(store.get(k)):undefined,put:async(k,r)=>store.set(k,new Uint8Array(await r.arrayBuffer())),delete:async k=>store.delete(k)}),delete:async()=>true};
  g.self=g;new Function(...Object.keys(g),fs.readFileSync(path.join(__dirname,'..','vault.js'),'utf8'))(...Object.values(g));const V=g.window.AfterhoursVault;
  let bad=0;process.on('unhandledRejection',()=>bad++);
  const [a,b,c]=await V.unlock('vault-index.json','pw','tok'),count=n=>Object.keys(started).filter(f=>f[0]===String(n)).length;
  const ha=V.holdBlob(a),hb=V.holdBlob(b).then(()=>'ok',e=>e.name);await wait(20);
  assert(count(2)>=1);V.focus(c,a);const hc=V.holdBlob(c);
  assert.strictEqual(await hb,'AbortError','skipped song stops at once');const n2=count(2);
  assert(aborted.some(f=>f[0]==='2'),'its network request is cancelled');
  // Straight back to the skipped song: a fresh download, not the cancelled one.
  await Promise.all([ha,hc]);assert.strictEqual(count(2),n2,'no further segments of the skipped song');
  assert(!aborted.some(f=>f[0]!=='2'),'target and current song untouched');assert.strictEqual((await hc).size,12000);
  V.focus(b);assert(V.heldNow(c),'a finished song stays in memory');
  const first=V.holdBlob(b).catch(e=>e.name);await wait(5);V.focus(c);const again=V.holdBlob(b);
  assert.strictEqual(await first,'AbortError');const buf=new Uint8Array(await (await again).arrayBuffer());
  assert.strictEqual(buf.length,12000);assert.strictEqual(buf[0],20);assert.strictEqual(buf[11999],23);
  await wait(30);assert.strictEqual(bad,0,'no unhandled rejections');
  console.log('skip-downloads.test ok');
})().catch(e=>{console.error(e);process.exit(1)});
