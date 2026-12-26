// The unwanted-rewind alarm: catches jumps nobody asked for, stays quiet for the ones you make.
const {test}=require('node:test'),assert=require('node:assert'),{detector}=require('../playlog.js');
const at=(pos,t,x={})=>({track:'a',pos,t,playing:true,rate:1,duration:200,session:1,source:'stream',...x});
const run=(...s)=>{const d=detector();let r=null;for(const x of s){if(x.to!==undefined)d.seek(x);else r=d.see(x)||r}return r};
test('steady play is quiet',()=>assert.equal(run(at(10,0),at(10.25,250),at(10.2,260)),null));
test('a jump back on its own is reported with where it should have been',()=>{const r=run(at(50,0),at(46,250));assert.equal(r.back,4);assert.equal(r.expected,50.25);assert.equal(r.seek,null)});
test('a jump back made by the app itself is reported, and names the code',()=>{const r=run(at(50,0),{to:44,user:false,by:'resume.js:103'},at(44,250));assert.equal(r.seek.by,'resume.js:103')});
test('your seek, repeat, another song and starting again are fine',()=>{
 assert.equal(run(at(50,0),{to:20,user:true},at(20,250)),null);assert.equal(run(at(199.5,0),{to:0,user:false},at(.1,300)),null);
 assert.equal(run(at(50,0),at(0,300,{track:'b'})),null);assert.equal(run(at(50,0),at(0,300,{session:2,user:true})),null)});
test('your seek, finished by the app in the copy in memory, is still yours',()=>assert.equal(run(at(50,0),{to:20,user:true},{to:20,user:false},at(20,900,{source:'memory'})),null));
test('one wanted seek does not excuse a later jump',()=>assert.equal(run(at(50,0),{to:20,user:true},at(20,250),at(21,1250),at(12,1500)).back,9));
test('moving to the copy in memory at the same place is quiet, a few seconds early is not',()=>{
 assert.equal(run(at(50,0),{to:50.1,user:false},at(50.1,250,{source:'memory'})),null);assert.equal(run(at(50,0),{to:47,user:false},at(47,250,{source:'memory'})).sameSource,false)});
