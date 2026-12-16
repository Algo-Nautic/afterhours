const assert=require('node:assert/strict'),B=require('../brain.js');
const T=[{id:'a',title:'Blue in Green',artist:'Miles Davis',album:'Kind of Blue',year:1959},{id:'b',title:'Teardrop',artist:'Massive Attack',album:'Mezzanine'},{id:'c',title:'So What',artist:'Miles Davis',album:'Kind of Blue'}];
const c=B.catalog(T,t=>t.id==='b'?{energy:.41,bpm:77.4,valence:.2}:null);
assert.deepEqual(c.refs,['a','b','c']);
assert.equal(c.text.split('\n')[1],'2|Teardrop|Massive Attack|Mezzanine||energy 0.41 77bpm mood 0.20');
assert.equal(c.text.split('\n')[0],'1|Blue in Green|Miles Davis|Kind of Blue|1959');
assert.equal(B.catalog([{id:'x',title:'A|B\nC',artist:'Z'}]).text,'1|A B C|Z');
// extract: fenced block, bare object, none
let r=B.extract('Here you go.\n```json\n{"play":[1,2],"queue":[3]}\n```');
assert.deepEqual(r.data,{play:[1,2],queue:[3]});assert.equal(r.prose,'Here you go.');
r=B.extract('Sure {"queue":[2]}');assert.deepEqual(r.data,{queue:[2]});assert.equal(r.prose,'Sure');
r=B.extract('Just words {not json}');assert.equal(r.data,null);
// plan: maps refs, drops unknown, dedupes, play wins over queue
const p=B.plan({play:[1,1,9],queue:[1,3],playlist:{name:'Late',tracks:[2,3,0]},discover:[{title:'Roads',artist:'Portishead',why:'x'},{title:'no artist'}]},c.refs);
assert.deepEqual(p.play,['a']);assert.deepEqual(p.queue,['c']);assert.deepEqual(p.playlist,{name:'Late',ids:['b','c']});
assert.equal(p.discover.length,1);assert.ok(p.dropped>=3);
assert.equal(B.plan({playlist:{name:'x',tracks:[42]}},c.refs).playlist,null);
// sse: complete events + remainder
const s=B.sse('data: {"choices":[{"delta":{"content":"Hi"}}]}\n\ndata: [DONE]\ndata: {"part');
assert.equal(s.events.length,1);assert.equal(s.rest,'data: {"part');
// pick: small libraries pass through; large ones favour the query and cap at limit
assert.equal(B.pick(T,{limit:10}).length,3);
const big=Array.from({length:1000},(_,i)=>({id:i,title:'Song '+i,artist:i===777?'Nils Frahm':'Artist '+(i%50),album:''}));
const pk=B.pick(big,{query:'nils frahm piano',limit:100});
assert.equal(pk.length,100);assert.equal(pk[0].id,777);
// md escapes HTML
assert.ok(!B.md('<img src=x onerror=1> **b**').includes('<img'));assert.ok(B.md('**b**').includes('<b>b</b>'));
console.log('Brain tests passed');
