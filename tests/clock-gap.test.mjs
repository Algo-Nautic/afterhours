import assert from 'node:assert/strict';
import {longestClockGap} from './e2e/clock-gap.mjs';
const sample=(at,time,audible=true,src='a',tail=null)=>({at,track:'synthetic',players:[{src,time,audible},...(tail?[tail]:[])]});
const gap=samples=>longestClockGap(samples).ms;
// A delayed timer while audio progresses is not silence.
assert(gap([sample(0,1),sample(200,1.2),sample(220,1.22)])<1);
// An actual stall still fails the same 120 ms bound, even if callbacks were delayed.
assert(gap([sample(0,1),sample(180,1),sample(220,1.04)])>=179);
assert(gap([sample(0,1),sample(200,1.02)])>=179);
// Small clock quantisation does not turn into a false stall.
assert(gap([sample(0,1),sample(10,1),sample(20,1.02)])<1);
// A preparing tail at zero volume must not conceal a stalled main player.
const tail=(time,audible)=>({src:'tail',time,audible});
assert(gap([sample(0,1,true,'a',tail(1,false)),sample(200,1,true,'a',tail(1.2,false)),sample(220,1.02,true,'a',tail(1.22,false))])>=199);
// A sounding tail carries the handoff while the new source is starting.
assert(gap([sample(0,7.8,true,'a',tail(7.8,true)),sample(100,0,false,'b',tail(7.9,true)),sample(200,.1,true,'b',tail(8,true))])<1);
// A reset to zero is not mistaken for elapsed audio.
assert(gap([sample(0,7.9),sample(200,0,false,'b'),sample(220,.02,true,'b')])>=199);
console.log('gap clock: delayed callback, real stall, quantisation, silent tail, handoff and reset passed');
