const assert=require('node:assert/strict'),B=require('../brain.js');
const T=[{id:'a',title:'Blue in Green',artist:'Miles Davis',album:'Kind of Blue',year:1959},{id:'b',title:'Teardrop',artist:'Massive Attack',album:'Mezzanine'},{id:'c',title:'So What',artist:'Miles Davis',album:'Kind of Blue'}];
const c=B.catalog(T,t=>t.id==='b'?{energy:.41,bpm:77.4,valence:.2}:null);
assert.deepEqual(c.refs,['a','b','c']);
assert.equal(c.text.split('\n')[1],'2|Teardrop|Massive Attack||e.41 77bpm m.20');
assert.equal(c.text.split('\n')[0],'1|Blue in Green|Miles Davis|1959');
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
// intent → Oracle/DJ fields
const it=B.intent({target:{energy:1.4,valence:.3,bpm:300},minutes:45,arc:'cooldown',include:['miles davis','Nobody'],exclude:['Massive Attack'],favOnly:true,note:'Smoky late jazz, easing down.'},['Miles Davis','Massive Attack']);
assert.deepEqual(it.target,{energy:1,valence:.3,bpm:200});assert.equal(it.minutes,45);assert.equal(it.arc,'cooldown');
assert.deepEqual(it.include,['Miles Davis']);assert.deepEqual(it.exclude,['Massive Attack']);assert.equal(it.favOnly,true);
const base={raw:'x',chips:[{k:'energy',t:'energy ↑'}],target:{energy:.8},include:[],exclude:[],minutes:null,arc:null,recognized:true};
let m=B.merge(base,it);assert.equal(m.target.energy,.8,'rules win when not overriding');assert.equal(m.target.valence,.3);assert.equal(m.minutes,45);assert.ok(m.brain&&m.recognized&&m.hasDims);assert.equal(m.brainNote,'Smoky late jazz, easing down.');
m=B.merge(base,it,{override:true});assert.equal(m.target.energy,1,'steer overrides');
assert.equal(B.merge(base,B.intent({arc:'peak'},[])).peak,true);
assert.equal(B.plan({dj:'late night chill for 60 min'},[]).dj,'late night chill for 60 min');
// extract handles a bare nested intent object
assert.deepEqual(B.extract('{"target":{"energy":0.2},"note":"x"}').data,{target:{energy:.2},note:'x'});
console.log('Brain intent tests passed');
// visible(): hide leaked reasoning, keep the reply
assert.equal(B.visible('We need to pick... maybe <reply> draft.<reply>Here are **five** tracks.</reply>\n```json\n{"queue":[1]}\n```'),'Here are **five** tracks.');
assert.equal(B.visible('<think>hmm</think>Plain answer #12 here'),'Plain answer here');
assert.equal(B.visible('reasoning only so far',{final:false}),'');
assert.equal(B.visible('No tags at all.'),'No tags at all.');
console.log('Brain visible tests passed');
for (const t of ['Play something upbeat to get me moving','queue 5 songs that feel like a late-night drive','Queue 3 calm songs','put on some jazz','Could you play some chill music']) assert.ok(B.wantsMusic(t),t);
for (const t of ['Tell me the story behind the song that is playing right now.','Suggest 4 real songs I do not have yet that I would love','Who are my top artists lately?','what songs do I skip most','Make me a 30-minute focus playlist']) assert.ok(!B.wantsMusic(t),t);
console.log('Brain fallback intent tests passed');
const it2=B.intent({tracks:[2,2,9,1],note:'x'},['Miles Davis'],['a','b','c']);
assert.deepEqual(it2.tracks,['b','a'],'picked refs mapped, unknown dropped, deduped');
assert.deepEqual(B.merge({chips:[],target:{}},it2).brainTracks,['b','a']);
console.log('Brain track-pick tests passed');
