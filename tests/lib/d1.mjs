// D1 in memory, on the real SQL engine in Node. D1 takes ?1, ?2; that engine takes plain ? in order.
import {DatabaseSync} from 'node:sqlite';
export function d1(){
 const db=new DatabaseSync(':memory:'),plain=(q,b)=>{const a=[];return [/\?\d/.test(q)?q.replace(/\?(\d+)/g,(_,n)=>{a.push(b[n-1]);return '?'}):(a.push(...b),q),a]};
 const prepare=(q,a=[])=>({bind:(...b)=>prepare(...plain(q,b)),first:async()=>db.prepare(q).get(...a)||null,all:async()=>({results:db.prepare(q).all(...a)}),run:async()=>({meta:{changes:Number(db.prepare(q).run(...a).changes)}})});
 return {db,DB:{prepare:q=>prepare(q),batch:l=>Promise.all(l.map(s=>s.run()))}};
}
