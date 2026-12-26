'use strict';
// vault-stream-sw.js: progressive pieces from the page become correct byte ranges, including mid-part and cross-part ranges,
// and an old page that answers with one whole buffer still works.
const assert=require('assert'),fs=require('fs'),path=require('path');
(async()=>{
  const parts=[300000,200000],total=500000,data=new Uint8Array(total);for(let i=0;i<total;i++)data[i]=(i*13)&255;
  const L={};let legacy=false;
  class MC{constructor(){const a={},b={};a.postMessage=d=>setTimeout(()=>b.onmessage?.({data:d}));b.postMessage=d=>setTimeout(()=>a.onmessage?.({data:d}));a.close=b.close=()=>{};this.port1=a;this.port2=b}}
  let knows=true;const client={id:'c1',postMessage:(m,[port]=[])=>{if(m.type==='vault-stream-log')return;if(m.type==='vault-stream-lost'){port.postMessage(knows?{ok:true,bytes:total,parts,mime:'audio/flac'}:{ok:false});return}const off=parts.slice(0,m.index).reduce((a,b)=>a+b,0),seg=data.slice(off,off+parts[m.index]);
    if(legacy||!m.progressive){port.postMessage({ok:true,buffer:seg.buffer});return}
    let o=0;const step=()=>{if(o>=seg.length){port.postMessage({ok:true,done:true,bytes:seg.length});return}const p=seg.slice(o,o+40000);o+=p.length;port.postMessage({ok:true,piece:p.buffer});setTimeout(step,1)};step()}};
  const self={addEventListener:(t,f)=>{L[t]=f},registration:{scope:'https://x.test/a/'},location:{origin:'https://x.test'},clients:{get:async()=>client,matchAll:async()=>[client],claim:async()=>{}},skipWaiting:async()=>{}};
  new Function('self','MessageChannel',fs.readFileSync(path.join(__dirname,'..','vault-stream-sw.js'),'utf8'))(self,MC);
  const id='0123456789abcdef0123456789abcdef0123';
  await new Promise(r=>L.message({data:{type:'vault-stream-open',id,bytes:total,parts,mime:'audio/flac'},source:{id:'c1'},ports:[{postMessage:r}]}));
  const get=async range=>{let resp;L.fetch({request:{url:'https://x.test/a/__vault_audio__/'+id,method:'GET',headers:{get:()=>range}},respondWith:p=>{resp=p}});const r=await resp;return {status:r.status,body:new Uint8Array(await r.arrayBuffer())}};
  for(const [range,s,e] of [[null,0,total-1],['bytes=0-1',0,1],['bytes=123457-',123457,total-1],['bytes=299990-300015',299990,300015],['bytes=-100',total-100,total-1],['bytes=350000-350099',350000,350099]]){
    const r=await get(range);assert.deepStrictEqual(Buffer.from(r.body),Buffer.from(data.slice(s,e+1)),'range '+range);assert.strictEqual(r.status,range?206:200)}
  legacy=true;const r=await get('bytes=1000-2000');assert.deepStrictEqual(Buffer.from(r.body),Buffer.from(data.slice(1000,2001)),'legacy page');
  // The browser restarted the worker in the middle of a song: it asks the page and carries on at the same byte.
  const boot=()=>new Function('self','MessageChannel',fs.readFileSync(path.join(__dirname,'..','vault-stream-sw.js'),'utf8'))(self,MC);legacy=false;
  boot();const again=await get('bytes=123457-');assert.strictEqual(again.status,206,'restarted worker');assert.deepStrictEqual(Buffer.from(again.body),Buffer.from(data.slice(123457)));
  boot();knows=false;assert.strictEqual((await get('bytes=0-')).status,404,'a stream the page has closed stays closed');
  console.log('stream-sw: ok');
})().catch(e=>{console.error(e);process.exit(1)});
