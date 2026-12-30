const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), vm = require('node:vm');
const { validate, describe } = require('../watch-bridge.js');
const src = fs.readFileSync(require.resolve('../watch-bridge.js'), 'utf8');
const state = {epoch:'abc', session:1, locked:false, phase:'playing', track:{title:'demo'}, duration:30, queueRevision:1, queue:[{index:0},{index:1}]};
test('accept only current playback session and valid command', () => {
  const command = {epoch:'abc', session:1, action:'pause'};
  assert.equal(validate(command,state),'');
  for(const [c,s] of [
    [{...command,epoch:'old'},state], [command,{...state,session:2}], [command,{...state,locked:true}],
    [{...command,action:'play'},state], [{...command,action:'deleteLibrary'},state],
    [{...command,action:'seek',at:NaN},state], [{...command,action:'seek',at:31},state],
    [{...command,action:'favorite',favorite:'yes'},state]
  ]) assert.notEqual(validate(c,s),'');
});
test('queue revision, duplicate occurrence and bounds', () => {
  const c = {epoch:'abc',session:1,action:'queueMoveUp',queueRevision:1,index:1};
  assert.equal(validate(c,state),'');
  for(const change of [{index:0},{index:2},{index:1.5},{queueRevision:0}])
    assert.notEqual(validate({...c,...change},state),'');
});
test('metadata whitelist excludes source/vault/token/history', () => {
  const out = describe({id:'secret-id', title:'x'.repeat(110), artist:'artist',art:7, vault:{token:'secret'},src:'private'},0,true);
  assert.equal(out.title.length,100); assert.equal(out.art,2);
  assert.deepEqual(Object.keys(out),['title','artist','art','index','available']);
});
test('ordinary web app is unaffected; native bridge delegates to player/queue only', () => {
  const context = {window:{}};
  vm.runInNewContext(src,context);
  assert.equal(context.window.AfterhoursWatch,undefined);
  const t={id:'id',title:'song',artist:'artist',art:1,src:'private',vault:{token:'secret'}}, calls=[];
  const favorites=new Set(), queue=['id','id']; let locked=false;
  const native = {
    window:{
      __afterhoursWatchHost:true,crypto:{randomUUID:()=> 'epoch'},
      AfterhoursPlayer:{state:()=>({session:2,phase:'playing',at:2,duration:10}),pause:()=>calls.push('pause'),seek:(at,o)=>{calls.push([at,o.only]);return true}},
      AfterhoursQueue:{removeAt:i=>queue.splice(i,1),move:(a,b)=>queue.splice(b,0,...queue.splice(a,1))}
    },
    document:{getElementById:()=>({open:locked})},queue,current:t,loadingTrack:null,
    trackBy:()=>t,can:()=>true,favorites,fav:x=>favorites.add(x.id)
  };
  vm.runInNewContext(src,native);
  const bridge=native.window.AfterhoursWatch, s=bridge.snapshot();
  assert.equal(s.queueCount,2);
  assert.equal(JSON.stringify(s).includes('secret'),false);
  assert.equal(JSON.stringify(s).includes('private'),false);
  const c={epoch:s.epoch,session:s.session,queueRevision:s.queueRevision};
  assert.equal(bridge.command({...c,action:'pause'}).ok,true);
  assert.deepEqual(calls,['pause']);
  assert.equal(bridge.command({...c,action:'seek',at:4}).ok,true);
  assert.deepEqual(calls[1],[4,'id']);
  assert.equal(bridge.command({...c,action:'favorite',favorite:true}).ok,true);
  assert.equal(bridge.command({...c,action:'queueRemove',index:1}).ok,true);
  assert.equal(queue.length,1);
  assert.equal(bridge.command({...c,action:'queueRemove',index:0}).ok,false);
  locked=true;
  assert.equal(bridge.snapshot().track,null);
  assert.equal(bridge.command({...c,action:'pause'}).ok,false);
});
