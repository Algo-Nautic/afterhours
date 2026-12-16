'use strict';
// vault.js on-device cipher cache: warmed / replayed segments decrypt with no network request, corrupt entries refetch.
const assert=require('assert'),fs=require('fs'),path=require('path'),{webcrypto}=require('crypto');
(async()=>{
  const subtle=webcrypto.subtle,enc=new TextEncoder(),b64=b=>Buffer.from(b).toString('base64');
  const salt=webcrypto.getRandomValues(new Uint8Array(16)),pw='test-pass';
  const mat=await subtle.importKey('raw',enc.encode(pw),'PBKDF2',false,['deriveKey']);
  const key=await subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt,iterations:600000},mat,{name:'AES-GCM',length:256},false,['encrypt']);
  const seal=async(data,aad)=>{const iv=webcrypto.getRandomValues(new Uint8Array(12));return {iv:b64(iv),ct:new Uint8Array(await subtle.encrypt({name:'AES-GCM',iv,additionalData:enc.encode(aad)},key,data))}};
  const id='t1',audio=[new Uint8Array(1000).fill(1),new Uint8Array(500).fill(2)],files={},parts=[];
  for(let i=0;i<2;i++){const s=await seal(audio[i],id+':'+i),f='0123456789abcdef0123456789abcdef-'+i+'.bin';files[f]=s.ct;parts.push({file:f,iv:s.iv,bytes:s.ct.byteLength})}
  const track={id,title:'x',parts,bytes:parts.reduce((n,p)=>n+p.bytes,0)};
  const m=await seal(enc.encode(JSON.stringify({tracks:[track]})),'afterhours-manifest-v1');
  files['vault-index.json']=enc.encode(JSON.stringify({version:1,kdf:'PBKDF2-SHA256',iterations:600000,salt:b64(salt),iv:m.iv,ciphertext:b64(m.ct)}));
  let netCalls=0;const hits={};const store=new Map(),ls=new Map();
  const g={location:{href:'https://algo-nautic.github.io/afterhours/',origin:'https://algo-nautic.github.io'},crypto:webcrypto,TextEncoder,TextDecoder,URL,Response,Blob,DOMException,atob,setTimeout,clearTimeout,
    localStorage:{getItem:k=>ls.has(k)?ls.get(k):null,setItem:(k,v)=>ls.set(k,String(v))},
    caches:{open:async()=>({match:async k=>store.has(k)?new Response(store.get(k)):undefined,put:async(k,r)=>store.set(k,new Uint8Array(await r.arrayBuffer())),delete:async k=>store.delete(k)}),delete:async()=>{store.clear();return true}},
    fetch:async u=>{netCalls++;const f=decodeURIComponent(String(u).split('/contents/')[1].split('?')[0]);hits[f]=(hits[f]||0)+1;return files[f]?new Response(files[f]):new Response('',{status:404})},
    navigator:{},window:{}};
  g.self=g;const src=fs.readFileSync(path.join(__dirname,'..','vault.js'),'utf8');
  new Function(...Object.keys(g),src)(...Object.values(g));const V=g.window.AfterhoursVault;
  const cat=await V.unlock('vault-index.json',pw,'tok');netCalls=0;const t=cat[0];
  assert.strictEqual(V.isCached(t,0),false);
  assert.strictEqual(await V.warm(t,1),true);await new Promise(r=>setTimeout(r,20));
  assert.strictEqual(V.isCached(t,0),true,'warmed segment is cached');
  const a=new Uint8Array(await V.readPart(t,0));
  assert.deepStrictEqual(a,audio[0]);assert.strictEqual(hits[t.parts[0].file],1,'cached segment plays with no network request');
  await new Promise(r=>setTimeout(r,20));assert.strictEqual(V.isCached(t,1),true,'next segment read ahead');
  // corrupt cached ciphertext → dropped and refetched, still plays
  store.set([...store.keys()].find(k=>k.endsWith('-1.bin')),new Uint8Array(500));
  const b=new Uint8Array(await V.readPart(t,1));assert.deepStrictEqual(b,audio[1]);
  for(const v of store.values())assert.ok(!v.every(x=>x===1)&&!v.every(x=>x===2),'only ciphertext is stored');
  await V.clearCache();assert.strictEqual(V.isCached(t,0),false);
  console.log('instant-cache: ok');
})().catch(e=>{console.error(e);process.exit(1)});
