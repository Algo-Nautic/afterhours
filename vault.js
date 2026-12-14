'use strict';
(() => {
const from64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0)), enc=new TextEncoder(), dec=new TextDecoder();
let key=null, catalogue=[], base=null;
async function decrypt(k,iv,bytes,aad){return crypto.subtle.decrypt({name:'AES-GCM',iv:from64(iv),additionalData:enc.encode(aad)},k,bytes)}
function trusted(u){return u.origin===location.origin || (u.origin==='https://raw.githubusercontent.com'&& u.pathname.startsWith('/Algo-Nautic/afterhours-media/'));}
async function unlock(indexUrl,password){
  const u=new URL(indexUrl,location.href);
  if(!trusted(u))throw Error('Vault source must be Afterhours GitHub Pages or its designated GitHub media repository.');
  const r=await fetch(u,{cache:'no-store'});if(!r.ok)throw Error('Encrypted library not available.');
  const v=await r.json();
  if(v.version!==1||v.kdf!=='PBKDF2-SHA256'||v.iterations!==600000)throw Error('Unknown vault format.');
  const material=await crypto.subtle.importKey('raw',enc.encode(password),'PBKDF2',false,['deriveKey']);
  const k=await crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt:from64(v.salt),iterations:v.iterations},material,{name:'AES-GCM',length:256},false,['decrypt']);
  const plain=await decrypt(k,v.iv,from64(v.ciphertext),'afterhours-manifest-v1');
  const parsed=JSON.parse(dec.decode(plain));if(!Array.isArray(parsed.tracks))throw Error('Invalid vault manifest.');
  key=k;base=u;catalogue=parsed.tracks;return catalogue;
}
async function audioBlob(t,signal){
  if(!key||!base||!catalogue.some(x=>x.id===t.id))throw Error('Unlock encrypted library first.');
  const k=key,u=base,chunks=[];
  for(const [i,p] of t.parts.entries()){
    if(!/^[a-f0-9]{32}-\d+\.bin$/.test(p.file))throw Error('Invalid vault segment.');
    if(signal?.aborted)throw new DOMException('Cancelled','AbortError');
    const url=new URL(p.file,u);if(!trusted(url))throw Error('Untrusted segment source.');
    const res=await fetch(url,{cache:'no-store',signal});if(!res.ok)throw Error('Encrypted track unavailable.');
    chunks.push(await decrypt(k,p.iv,await res.arrayBuffer(),t.id+':'+i));
    if(signal?.aborted)throw new DOMException('Cancelled','AbortError');
  }
  return new Blob(chunks,{type:t.mime||'application/octet-stream'});
}
function lock(){key=null;base=null;catalogue=[]}
window.AfterhoursVault=Object.freeze({unlock,audioBlob,lock});
})();
