// People Worker on a real SQL engine: a pass opens only with its id, and no person's key reaches another person's rows.
import assert from 'node:assert';import {d1} from './lib/d1.mjs';import {createHash} from 'node:crypto';import worker from '../stats-worker/people.js';
const {db,DB}=d1();
const sha=s=>createHash('sha256').update(s).digest('hex'),uuid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0'),box=t=>({iv:'AAAAAAAAAAAAAAAA',ciphertext:Buffer.from(t.padEnd(30,'.')).toString('base64')});
const call=async(method,path,key,body,headers={})=>{const r=await worker.fetch(new Request('https://p.test'+path,{method,headers:{...(key?{Authorization:'Bearer '+key}:{}),...headers},...(body?{body:JSON.stringify(body)}:{})}),{DB});return {status:r.status,...(await r.json().catch(()=>({})))}};
const A=sha('admin'),person=n=>({pid:sha('p'+n).slice(0,16),id:sha('id'+n),key:sha('k'+n)}),put=(p,k=A)=>call('PUT','/v1/people',k,{pid:p.pid,lookup:sha('lookup:'+p.id),bearer:sha('bearer:'+p.key),envelope:box('env'+p.pid),note:box('note')}),x=person(1),y=person(2);
assert.equal((await put(x)).status,401,'nobody adds people before the owner claims the key');
assert.deepEqual((await call('GET','/v1/people',A)).people,[]);assert.equal((await call('GET','/v1/people',sha('other'))).status,401,'only the first key is the owner');
for(const p of [x,y])assert.equal((await put(p)).status,200);assert.equal((await put(person(3),x.key)).status,401,'a person cannot add people');assert.equal((await call('GET','/v1/people',x.key)).status,401,'or list them');
assert.equal((await put({...person(3),id:x.id})).status,409,'a passphrase belongs to one person');
assert.deepEqual((await call('GET','/v1/pass?id='+x.id)).envelope,box('env'+x.pid));assert.equal((await call('GET','/v1/pass?id='+sha('no'))).status,404);assert.equal((await call('GET','/v1/pass')).status,400);
// The same device and event ids on purpose: a shared table would mix them.
const snap=t=>({id:uuid(1),revision:5,payload:{v:1,...box(t)}}),ev=t=>({device:uuid(1),events:[{id:uuid(2),revision:5,payload:{v:1,...box(t)}}]});
for(const [p,t] of [[x,'x'],[y,'y']]){assert.equal((await call('PUT','/v1/listening',p.key,snap(t))).status,200);assert.equal((await call('PUT','/v1/events',p.key,ev(t))).status,200);assert.equal((await call('PUT','/v1/state',p.key,snap(t))).status,200)}
const reads=async p=>[(await call('GET','/v1/listening',p.key)).devices,(await call('GET','/v1/events',p.key)).events,(await call('GET','/v1/state',p.key)).devices,(await call('GET','/v1/state?id='+uuid(1),p.key)).devices].map(l=>l.map(r=>r.payload.ciphertext));
assert.deepEqual(await reads(x),Array(4).fill([box('x').ciphertext]));assert.deepEqual(await reads(y),Array(4).fill([box('y').ciphertext]));
assert.equal((await call('DELETE','/v1/device?id='+uuid(1),x.key,null,{'X-Afterhours-Confirm':'delete-device'})).status,200);assert.deepEqual(await reads(x),[[],[],[],[]]);assert.deepEqual(await reads(y),Array(4).fill([box('y').ciphertext]),'deleting your device leaves the same device id of another person');
for(const k of [null,sha('no'),A])assert.equal((await call('GET','/v1/listening',k)).status,401);
assert.equal((await call('DELETE','/v1/people?pid='+x.pid,A)).status,400,'deleting a person needs the confirmation');assert.equal((await call('DELETE','/v1/people?pid='+x.pid,A,null,{'X-Afterhours-Confirm':'delete-person'})).status,200);
assert.equal((await call('GET','/v1/pass?id='+x.id)).status,404);assert.equal((await call('GET','/v1/listening',x.key)).status,401);assert.deepEqual(await reads(y),Array(4).fill([box('y').ciphertext]));
assert.equal((await call('GET','/v1/people',A,null,{Origin:'https://evil.test'})).status,403);assert(!db.prepare("SELECT name FROM sqlite_master WHERE name LIKE ?").all('%'+x.pid+'%').length,'nothing of a removed person stays');
console.log('people worker ok');
