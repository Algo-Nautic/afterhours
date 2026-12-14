'use strict';
(() => {
const NAME='afterhours-device-credentials', STORE='device', ITEM='remembered-v1';
const encode=new TextEncoder(),decode=new TextDecoder(),aad=()=>encode.encode(location.origin+'|afterhours-device-v1');
function open(){return new Promise((resolve,reject)=>{const req=indexedDB.open(NAME,1);req.onupgradeneeded=()=>req.result.createObjectStore(STORE);req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)})}
async function access(mode,fn){
 const db=await open();
 try{return await new Promise((resolve,reject)=>{
  const tx=db.transaction(STORE,mode),req=fn(tx.objectStore(STORE));let result;
  req.onsuccess=()=>{result=req.result};req.onerror=()=>reject(req.error);
  tx.oncomplete=()=>resolve(result);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);
 })}finally{db.close()}
}
async function save(password,token){
 if(typeof password!=='string'||!password||typeof token!=='string')throw Error('Invalid credentials');
 const key=await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt']);
 const iv=crypto.getRandomValues(new Uint8Array(12));
 const ciphertext=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:aad()},key,encode.encode(JSON.stringify({password,token})));
 await access('readwrite',s=>s.put({version:1,key,iv,ciphertext},ITEM));
 // Confirm that key cloning and decryption work on this browser before claiming success.
 const restored=await load();if(!restored||restored.password!==password||restored.token!==token){await forget();throw Error('Device credential storage could not be verified')}
}
async function load(){
 const r=await access('readonly',s=>s.get(ITEM));if(!r)return null;
 if(r.version!==1||!r.key||!r.iv||!r.ciphertext)throw Error('Invalid remembered device record');
 const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:r.iv,additionalData:aad()},r.key,r.ciphertext);
 const value=JSON.parse(decode.decode(plain));if(typeof value.password!=='string'||typeof value.token!=='string')throw Error('Invalid credential payload');return value;
}
async function forget(){await access('readwrite',s=>s.delete(ITEM))}
window.AfterhoursDevice=Object.freeze({save,load,forget});
})();
