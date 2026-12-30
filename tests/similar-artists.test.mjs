// The Worker's /v1/related: similar artists next to the links, kept a week, or an hour when the source did not answer.
import assert from 'node:assert';import fs from 'node:fs';
const worker=(await import('data:text/javascript;base64,'+fs.readFileSync(new URL('../stats-worker/worker.js',import.meta.url)).toString('base64'))).default;
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0'),J=(d,s=200)=>new Response(JSON.stringify(d),{status:s});
const run=async similar=>{const cache=new Map(),asked=[];
 globalThis.fetch=async(u,o)=>{u=new URL(u);asked.push(u);assert(!o.headers.Authorization,'no secret leaves');if(u.hostname==='labs.api.listenbrainz.org')return similar();if(u.pathname==='/ws/2/artist/')return J({artists:[{id:id(1),name:'Seed',score:100}]});return J({id:id(1),name:'Seed',relations:[],tags:[]})};
 const DB={prepare:q=>({bind:(...a)=>({first:async()=>cache.get(a[0])||null,run:async()=>{if(q.includes('metadata_cache'))cache.set(a[0],{payload:a[1],expires:a[2]});return {meta:{changes:1}}}})})};
 const get=()=>worker.fetch(new Request('https://w.test/v1/related?artist=Seed',{headers:{Authorization:'Bearer t'}}),{DB,STATS_BEARER:'t'}).then(r=>r.json());
 return {first:await get(),again:await get(),asked,ttl:[...cache.values()][0].expires-Date.now()}};
const good=await run(()=>J([{artist_mbid:id(3),name:'Less',score:50},{artist_mbid:id(2),name:'Most',score:200},{artist_mbid:id(1),name:'Seed',score:900},{artist_mbid:'x',name:'Bad id',score:9},{artist_mbid:id(4),score:9}]));
assert.deepStrictEqual(good.first.similar,[{id:id(2),name:'Most',match:1},{id:id(3),name:'Less',match:.25}]);assert.deepStrictEqual(good.again,good.first);assert.strictEqual(good.asked.length,3,'the second answer comes from the cache');assert(good.ttl>6*864e5);
const lb=good.asked.find(u=>u.hostname.startsWith('labs'));assert.deepStrictEqual([...lb.searchParams.keys()],['artist_mbids','algorithm'],'only the public id is sent');
for(const bad of [()=>J({},500),()=>new Response('<html>'),()=>{throw Error('down')},()=>J({no:1})]){const x=await run(bad);assert.deepStrictEqual(x.first.similar,[]);assert.strictEqual(x.first.artist.name,'Seed');assert(x.ttl<=36e5)}
console.log('similar artists ok');
