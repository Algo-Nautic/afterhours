// Search by lyrics: the importer's answer, its private route, and matching against the lyrics on this device. Mocks only.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {bestLine,parseLyricHits,searchLyrics} from '../ops-render/lyrics.mjs';
import {createServer} from '../ops-render/server.mjs';
const L=createRequire(import.meta.url)('../lyrics.js');
const hit=(name,artist,lyrics,o={})=>({name,ar:[].concat(artist).map(name=>({name})),al:{name:'Al',picUrl:'http://p2.music.126.net/x/1.jpg'},dt:200400,lyrics,...o});
const q='blue paper boats are sailing home',real=['first line here','<b>blue paper boats</b>','<b>are sailing home</b> tonight\r'];
assert.deepEqual(bestLine(q,real),{line:'blue paper boats / are sailing home tonight',found:1});
assert.deepEqual(bestLine(q,null),{line:'',found:0});
const rows=parseLyricHits(q,{result:{songs:[hit('Boats (Remix)',['Ann','DJ'],real),hit('Boats','Ann',real),hit('Boats (Karaoke Version)','Sing',real),hit('Other','Bob',['<b>blue</b> sky']),hit('Boats','Someone Else',real,{al:{name:'B',picUrl:'https://evil.test/a.jpg'},dt:0}),{name:null},hit('',[],real)]}});
assert.deepEqual(rows.map(x=>[x.title,x.artist,x.duration]),[['Boats','Ann',200],['Boats','Someone Else',null]],'one row a song, its plain title, no karaoke and nothing that only shares a word');
assert.equal(rows[0].art,'https://p2.music.126.net/x/1.jpg?param=200y200');assert.equal(rows[1].art,'','covers only from the source itself');
for(const bad of [null,{},{result:{}},{result:{songs:'x'}}])assert.deepEqual(parseLyricHits(q,bad),[]);

let urls=[],fetchFn=async(u,o)=>{urls.push(u);assert(!/auth|cookie/i.test(JSON.stringify(o.headers)));return {ok:true,json:async()=>({code:200,result:{songs:[hit('Boats','Ann',real)]}})}};
assert.equal((await searchLyrics(q,{fetchFn})).length,1);await searchLyrics(q.toUpperCase(),{fetchFn});
assert.equal(urls.length,1,'the same words are asked once');assert.deepEqual([...urls[0].searchParams.keys()],['type','limit','s'],'only the words are sent');
await assert.rejects(searchLyrics('another few words',{fetchFn:async()=>({ok:true,json:async()=>({code:-460})})}),/refused/);

// The route: private, needs a few words, and works without a Soulseek login.
let asked=[],fail=false;const server=createServer({config:()=>({bearer:'k',allowed:new Set(),soulseekPeers:new Set()}),runSoulseekPilot:async()=>{throw Error('no')},searchLyrics:async t=>{asked.push(t);if(fail)throw Error('secret detail');return rows}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const post=async(text,auth='Bearer k')=>{const r=await fetch('http://127.0.0.1:'+server.address().port+'/v1/lyrics',{method:'POST',headers:{Authorization:auth,Origin:'https://algo-nautic.github.io'},body:JSON.stringify({text})});return {status:r.status,cors:r.headers.get('access-control-allow-origin'),...await r.json()}};
assert.equal((await post(q,'Bearer no')).status,401);for(const bad of ['blue','a b',7,''])assert.equal((await post(bad)).status,422);assert.deepEqual(asked,[]);
const r=await post('Blue paper, boats!');assert.deepEqual([r.status,r.items.length,r.cors,asked],[200,2,'https://algo-nautic.github.io',['Blue paper boats']]);
fail=true;const down=await post(q);assert.equal(down.status,503);assert(!JSON.stringify(down).includes('secret'));server.close();

// On this device: other spellings and scripts match, the order of the words counts, and unrelated songs do not.
const at=(text,...lines)=>L.matchWords(text,L.indexLines(lines));
assert.equal(at('paper boats','Blue paper boats','are sailing home').line,'Blue paper boats');
assert.equal(at('boats are sailing','Blue paper boats','are sailing home').line,'Blue paper boats / are sailing home');
assert.equal(at('blue paper boats are sailng home','Blue paper boats','are sailing home').found>=.8,true,'one wrong word');
assert.equal(at('blue paper bo','Blue paper boats').found,1,'the last word may be half typed');
assert(at('neeli naav','नीली नाव चली'),'Hindi lyrics in English letters');assert(at('नीली नाव','नीली नाव चली'));
for(const no of ['boats paper blue','blue sky today','boats'])assert.equal(at(no,'Blue paper boats','are sailing home'),null,no);
assert.equal(at('blue boats','Blue sky','x','y','z','boats'),null,'far apart is not a line');
console.log('lyrics-search ok');
