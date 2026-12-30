const assert=require('node:assert/strict');
const P=require('../personal-search.js');
const now=new Date(2026,11,30,12), when=(y,m,d,h=12)=>new Date(y,m-1,d,h).getTime();
let p=P.parseIntent('Play Hindi songs from my college days with late-night vibes',now);
assert.equal(p.history,true);assert.equal(p.personalPeriod,true);assert.equal(p.range,null);assert.equal(p.language,'hindi');assert.equal(p.timing,'late night');
assert.equal(P.parseIntent('play some chill music',now),null);
assert.equal(P.isPrivateDraft('play Hindi songs from my'),true);
assert.equal(P.isPrivateDraft('ordinary title'),false);
assert.equal(P.parseIntent('what did i play yesterday',now),null);
assert.equal(P.parseIntent('Play a song by Example Artist',now),null);
assert.equal(P.parseIntent('songs I played in March 2025',now).range.from,'2025-03-01');
assert.equal(P.parseIntent('replay June 2024',now).range.to,'2024-06-30');
assert.equal(P.parseIntent('replay 2024-02-29',now).range.to,'2024-02-29');
assert.equal(P.parseIntent('replay 2025-02-29',now).invalid,true);
assert.equal(P.parseIntent('replay from 2022 to 2024',now).range.to,'2024-12-31');
assert.equal(P.parseIntent('queue songs from last month',now).range.from,'2026-11-01');
assert.equal(P.parseIntent('queue songs from last week',now).range.to,'2026-12-29');
assert.equal(P.parseIntent('songs released in 2020',now).releaseYear,2020);
assert.equal(P.parseIntent('songs released in 2020',now).history,false);
assert.equal(P.rangeOf('2025-02-30'),null);assert.equal(P.rangeOf('2025-02-01','2024-02-01'),null);
assert.equal(P.rangeOf('2025-01-01').end,when(2025,1,2,0));
const tracks=[{id:'a',title:'One',artist:'A',vault:{requestNumber:1,features:{language:'hi',tags:['jazz'],releaseYear:2024}}},
 {id:'b',title:'Two',artist:'B',language:'Hindi',genre:'rock',year:2024},
 {id:'c',title:'तीन',artist:'A'}, // language cannot be inferred from script
 {id:'d',title:'Four',artist:'C',language:'English',genre:'jazz'},
 {id:'missing',missing:true,language:'Hindi'},
 {id:'e',title:'Five',artist:'B',language:'Hindi'}];
const e=(id,trackKey,startedAt,listenedSeconds,updatedAt=1,localHour)=>({id,trackKey,startedAt,listenedSeconds,updatedAt,localHour});
const events=[
 e('same','req-1',when(2024,1,1,23),20,1,23),e('same','req-1',when(2024,1,1,23),180,2,23),
 e('b','b',when(2024,1,2,3),60,1,3),e('day','req-1',when(2024,1,3,11),200,1,11),
 e('c','c',when(2024,1,2,1),80,1,1),e('d','d',when(2024,1,2,1),100,1,1),
 e('missing','missing',when(2024,1,2,1),50,1,1),e('future','e',when(2027,1,1),100,1,1),
 e('outside','e',when(2023,1,1),100,1,1),e('silent','e',when(2024,1,2,23),0,1,23)
];
const options={library:tracks,events,now:now.getTime(),isPlayable:t=>!t.missing,range:P.rangeOf('2024-01-01','2024-12-31')};
let result=P.select(p,options);
assert.deepEqual(result.rows.map(t=>t.track.id),['a','b']);
assert.equal(result.unavailable,1);assert.equal(result.unverified,1);assert.equal(result.plays,5);
assert.equal(result.seconds,470);
assert.equal(P.select(p,{...options,range:null}).needRange,true);
p=P.parseIntent('play Hindi songs with upbeat vibes',now);
result=P.select(p,{...options,features:t=>t.id==='a'?{energy:.75,estimated:false}:t.id==='b'?{energy:.8,estimated:true}:null});
assert.deepEqual(result.rows.map(t=>t.track.id),['a']);
p=P.parseIntent('play jazz songs released in 2024',now);
assert.deepEqual(P.select(p,options).rows.map(t=>t.track.id),['a']);
p=P.parseIntent('queue 1 Hindi song released in 2024',now);
assert.equal(P.select(p,options).matched,2);assert.equal(P.select(p,options).rows.length,1);
p=P.parseIntent('replay from 2024',now);
assert.deepEqual(P.select(p,{...options,order:'chronological'}).rows.map(x=>x.track.id),['a','c','d','b']);
assert.equal(P.select(p,{...options,events:[]}).rows.length,0);
assert.deepEqual(P.languageOf(tracks[2]),[]);
assert.equal(P.cleanEvents(events,now.getTime()).find(x=>x.id==='same').listenedSeconds,180);
console.log('Private natural language and time machine tests passed');
