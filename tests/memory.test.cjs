const assert=require('node:assert/strict'),m=require('../memory.js');
const now=Date.UTC(2026,11,15,12),day=86400000;
const e=(id,track,offset,seconds,extra={})=>({id,trackKey:track,title:track,artist:track==='a'?'Artist A':'Artist B',startedAt:now-offset,updatedAt:now-offset+1000,endedAt:now-offset+seconds*1000,listenedSeconds:seconds,quality:'FLAC',localHour:12,...extra});
const events=[e('old','a',8*day,120),e('x','a',100000,60,{loadMs:900,completed:true,device:'one'}),e('x','a',100000,70,{loadMs:900,completed:true,device:'one',updatedAt:now}),e('y','b',200000,30,{loadMs:2500,earlySkip:true,device:'two'}),e('z','b',400000,30,{quality:'MP3 320',loadMs:500,device:'one'})];
const lib=[{id:'a',vault:{features:{tags:['pop'],writers:[{name:'Writer'}]}}},{id:'b'}];
const r=m.report(events,{now,days:7,library:lib});assert.equal(r.starts,3);assert.equal(r.seconds,130);assert.equal(r.unique,2);assert.equal(r.previousSeconds,120);assert.equal(r.flac,100);assert.equal(r.complete,1);assert.equal(r.skips,1);assert.equal(r.p50,900);assert.equal(r.p90,2500);assert.equal(r.newTracks,1);assert.equal(r.genres[0][0],'pop');assert.equal(r.sessions.length,2);assert.deepEqual(m.capsule(events,lib).map(t=>t.id),['a','b']);assert.equal(m.report([],{now}).starts,0);assert.equal(m.report([],{now}).p90,null);
console.log('Memory analytics tests passed');
