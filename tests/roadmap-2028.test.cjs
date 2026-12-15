const assert=require('node:assert/strict');
const {plan,resample,camelotStep}=require('../vibepad.js');
const {estimate}=require('../foresight.js');
const {parse,score}=require('../ask.js');
const {computeStats}=require('../dna.js');
// Vibe Pad
assert.equal(resample([{x:0,y:0},{x:1,y:0}],3)[1].x,.5);
assert.equal(camelotStep('8A','9A'),1);assert.equal(camelotStep('8A','8B'),1);assert.equal(camelotStep('x','8A'),null);
const c=[{id:'a',e:.1,v:.1},{id:'b',e:.9,v:.9},{id:'c',e:.5,v:.5}];
assert.deepEqual(plan([{x:0,y:0},{x:1,y:1}],3,c).map(r=>r.id),['a','c','b']);
assert.equal(new Set(plan([{x:.5,y:.5}],10,c).map(r=>r.id)).size,3,'never repeats a track');
assert.equal(plan([{x:0,y:0},{x:1,y:1}],5,[]).length,0);
// Foresight
const low=estimate(null,{n:0});assert.equal(low.level,'low');assert.equal(low.p,.5);
const bad=estimate({value:-.6,confidence:.9},{n:12,completions:2});assert(bad.p<.3&&bad.level==='high');
assert(estimate({value:.6,confidence:.9},{n:12,completions:11}).p>.8);
// Ask
assert.deepEqual([parse('sleep in 20').type,parse('sleep in 20').arg],['sleep','20']);
assert.equal(parse('What did I play last night?').arg,'last night');
assert.equal(parse('play daft punk').type,'playQ');assert.equal(parse('calmer').type,'energy');
assert.equal(parse('random words').type,'search');assert(score('daft','Daft Punk')>score('punk','Daft Punk'));assert.equal(score('zzz','Daft Punk'),0);
// Taste DNA: honest thresholds
const s0=computeStats([],()=>null);assert.equal(s0.plays,0);assert.equal(s0.completion,null);assert.equal(s0.nightOwl,null);
const ev=Array.from({length:10},(_,i)=>({startedAt:i,localHour:i<6?23:12,artist:i%2?'A':'B',listenedSeconds:180,duration:200}));
const s1=computeStats(ev,()=>({energy:.6,valence:.4,camelot:'8A'}));assert.equal(s1.completion,1);assert.equal(s1.nightOwl,.6);assert.equal(s1.topKey,'8A');
assert.equal(computeStats(ev,()=>({energy:.6,estimated:true})).energy,null,'estimated features never counted');
console.log('Roadmap 2028 module tests passed');
