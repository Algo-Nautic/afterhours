import test from 'node:test';
import assert from 'node:assert/strict';
import {portrait,chapters,seal,unseal} from '../taste-journal.mjs';
const e={artist:'A',idTrack:'1',title:'T',startedAt:new Date(2026,0,1,23).getTime(),localHour:23,duration:100,listenedSeconds:90};
const events=[e,{...e,startedAt:e.startedAt+86400000},{...e,startedAt:e.startedAt+3600000,artist:'B',idTrack:'2',listenedSeconds:5,earlySkip:true}];
test('groups local months, ignores future and zero starts',()=>{
 const now=new Date(2026,2,1).getTime();
 const groups=chapters([...events,{...e,listenedSeconds:0},{...e,startedAt:now+1}],now);
 assert.equal(groups.size,1);assert.equal(groups.get(2026*12).length,3);
});
test('portrait separates days, listening seconds, skips and incomplete coverage',()=>{
 const p=portrait(events,[e]);
 assert.equal(p.total,185);assert.equal(p.days,2);assert.equal(p.top[0],'A');
 assert.equal(p.claims.find(x=>x[0]==='Follow-through')[1],'67% finished');
 assert.equal(p.claims.find(x=>x[0]==='Biggest gain')[3].length,3);
 assert.equal(p.claims.find(x=>x[0]==='On different days')[1],'T');
 assert.equal(portrait([]).claims.length,0);
});
test('journal backup round-trips only on the correct site with its password',async()=>{
 const sample={entry:'example'}, file=await seal(sample,'test-password-12','one');
 assert.deepEqual(await unseal(file,'test-password-12','one'),sample);
 await assert.rejects(unseal(file,'test-password-12','two'));
 await assert.rejects(unseal(file,'other-password-15','one'));
});

test('finish patterns require five starts across three tracks on each side',()=>{
 const list=Array.from({length:10},(_,i)=>({...e,idTrack:String(i),listenedSeconds:i<5?90:15,sound:{energy:i<5?.2:.8}}));
 const pattern=a=>portrait(a).claims.find(c=>c[0]==='Finish pattern');
 assert.equal(pattern(list)[1],'Lower energy leads');
 assert.equal(pattern(list.slice(1)),undefined);
 assert.equal(pattern(list.map(x=>({...x,idTrack:'only'}))),undefined);
});

import {compareTaste,timeMixes} from '../taste-journal.mjs';
test('share overlap is scale independent, ignores missing credits and folds case',()=>{
 const a=[e,{...e,artist:'B',listenedSeconds:30}];
 const b=a.map(row=>({...row,artist:row.artist.toLowerCase(),listenedSeconds:row.listenedSeconds*5}));
 assert.equal(compareTaste(a,[...b,{...e,artist:''}]).overlap,1);
 assert.equal(compareTaste(a,[e]).overlap,.75);
 assert.equal(compareTaste([e],[{...e,artist:'C'}]).overlap,0);
 assert.equal(compareTaste([],[e]),null);
 assert.equal(compareTaste([e],[{...e,artist:'  '}]),null);
});
test('time mixes separate periods and exclude unavailable and skip-only picks',()=>{
 const tracks=new Map(['1','2','3','4'].map(id=>[id,{id}]));
 const play=idTrack=>({...e,idTrack});
 const left=[e,play('2'),play('2'),play('gone')],right=[e,play('3'),{...play('4'),earlySkip:true}];
 const lists=timeMixes(left,right,tracks);
 assert.deepEqual(lists.map(list=>list.map(t=>t.id)),[['2'],['1'],['3']]);
 assert.equal(left.length,4);
});
