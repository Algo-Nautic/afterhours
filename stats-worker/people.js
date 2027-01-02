// People: one passphrase each. This Worker is separate from the owner's own stats Worker and holds no data of the owner.
// • A pass is a small encrypted envelope, found by an id that only the passphrase gives. It is never listed without the owner's key.
// • Every person has their own sync key and their own three tables, so one person's key cannot read, change or delete another's rows.
// • The owner's key is claimed by the first call that lists people; only its hash is kept.
// Listening, events, synced documents and music facts are answered by worker.js itself, on that person's tables.
import stats from './worker.js';
const ORIGIN='https://algo-nautic.github.io',ORIGINS=[ORIGIN,'http://127.0.0.1:8766','http://localhost:8766'],MAX=20;
const HEX64=/^[0-9a-f]{64}$/,PID=/^[0-9a-f]{16}$/,IV=/^[A-Za-z0-9+/]{16}$/,B64=/^[A-Za-z0-9+/]+={0,2}$/;
const OWN=/\b(device_stats|play_events|device_state)\b/g;
const answer=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Access-Control-Allow-Origin':ORIGIN,'Access-Control-Allow-Methods':'GET,PUT,DELETE,OPTIONS','Access-Control-Allow-Headers':'Authorization,Content-Type,X-Afterhours-Confirm','Access-Control-Max-Age':'86400','Cache-Control':'no-store','Vary':'Origin','X-Content-Type-Options':'nosniff','Content-Type':'application/json'}});
const sha=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),b=>b.toString(16).padStart(2,'0')).join('');
const box=(b,max)=>b&&IV.test(b.iv)&&typeof b.ciphertext==='string'&&b.ciphertext.length>=24&&b.ciphertext.length<=max&&B64.test(b.ciphertext);
const clean=b=>JSON.stringify({iv:b.iv,ciphertext:b.ciphertext});
const DDL=['CREATE TABLE IF NOT EXISTS people (pid TEXT PRIMARY KEY, lookup TEXT NOT NULL UNIQUE, bearer TEXT NOT NULL UNIQUE, envelope TEXT NOT NULL, note TEXT NOT NULL, created_at INTEGER NOT NULL)',
 'CREATE TABLE IF NOT EXISTS people_admin (id INTEGER PRIMARY KEY CHECK(id=1), hash TEXT NOT NULL)',
 'CREATE TABLE IF NOT EXISTS metadata_cache (cache_key TEXT PRIMARY KEY, payload TEXT NOT NULL, expires INTEGER NOT NULL)',
 'CREATE TABLE IF NOT EXISTS metadata_rate (id INTEGER PRIMARY KEY, last_at INTEGER NOT NULL)'];
// The same tables as schema.sql, once per person.
const tables=p=>[`CREATE TABLE IF NOT EXISTS device_stats_${p} (device_id TEXT PRIMARY KEY, revision INTEGER NOT NULL, payload TEXT NOT NULL, updated_at INTEGER NOT NULL)`,
 `CREATE TABLE IF NOT EXISTS play_events_${p} (device_id TEXT NOT NULL, event_id TEXT NOT NULL, revision INTEGER NOT NULL, payload TEXT NOT NULL, updated_at INTEGER NOT NULL, PRIMARY KEY(device_id,event_id))`,
 `CREATE INDEX IF NOT EXISTS play_events_updated_${p} ON play_events_${p}(updated_at)`,
 `CREATE TABLE IF NOT EXISTS device_state_${p} (device_id TEXT PRIMARY KEY, revision INTEGER NOT NULL, payload TEXT NOT NULL, updated_at INTEGER NOT NULL)`];
const own=(DB,pid)=>({prepare:q=>DB.prepare(q.replace(OWN,'$1_'+pid)),batch:l=>DB.batch(l)});
const ddl=(DB,l)=>DB.batch(l.map(q=>DB.prepare(q)));

async function people(request,env,url,key){
 await ddl(env.DB,DDL);
 const mine=await sha('admin:'+key);
 if(request.method==='GET')await env.DB.prepare('INSERT INTO people_admin(id,hash) VALUES(1,?1) ON CONFLICT(id) DO NOTHING').bind(mine).run();
 const admin=await env.DB.prepare('SELECT hash FROM people_admin WHERE id=1').first();
 if(!admin||admin.hash!==mine)return answer({error:'unauthorized'},401);
 if(request.method==='GET'){const {results}=await env.DB.prepare('SELECT pid,note,created_at FROM people ORDER BY created_at').all();return answer({people:results.map(r=>({pid:r.pid,note:JSON.parse(r.note),createdAt:r.created_at}))});}
 if(request.method==='DELETE'){
  const pid=url.searchParams.get('pid')||'';if(!PID.test(pid))return answer({error:'invalid_id'},400);
  if(request.headers.get('X-Afterhours-Confirm')!=='delete-person')return answer({error:'confirmation_required'},400);
  await env.DB.batch([env.DB.prepare('DELETE FROM people WHERE pid=?1').bind(pid),...['device_stats_','play_events_','device_state_'].map(t=>env.DB.prepare('DROP TABLE IF EXISTS '+t+pid))]);return answer({ok:true});
 }
 if(request.method!=='PUT')return answer({error:'method'},405);
 const text=await request.text();if(text.length>20000)return answer({error:'too_large'},413);let d;try{d=JSON.parse(text)}catch{return answer({error:'invalid_json'},400)}
 if(!d||!PID.test(d.pid)||!HEX64.test(d.lookup)||!HEX64.test(d.bearer)||!box(d.envelope,8000)||!box(d.note,4000))return answer({error:'invalid_person'},400);
 const known=await env.DB.prepare('SELECT pid FROM people WHERE pid=?1').bind(d.pid).first();
 if(!known&&(await env.DB.prepare('SELECT COUNT(*) AS n FROM people').first()).n>=MAX)return answer({error:'too_many_people'},409);
 if(await env.DB.prepare('SELECT pid FROM people WHERE (lookup=?1 OR bearer=?2) AND pid<>?3').bind(d.lookup,d.bearer,d.pid).first())return answer({error:'passphrase_in_use'},409);
 await ddl(env.DB,tables(d.pid));
 await env.DB.prepare('INSERT INTO people(pid,lookup,bearer,envelope,note,created_at) VALUES(?1,?2,?3,?4,?5,?6) ON CONFLICT(pid) DO UPDATE SET lookup=excluded.lookup,bearer=excluded.bearer,envelope=excluded.envelope,note=excluded.note').bind(d.pid,d.lookup,d.bearer,clean(d.envelope),clean(d.note),Date.now()).run();
 return answer({ok:true});
}
async function route(request,env){
 const url=new URL(request.url),origin=request.headers.get('Origin');if(origin&&!ORIGINS.includes(origin))return answer({error:'origin'},403);
 if(request.method==='OPTIONS')return stats.fetch(new Request(url.origin+'/v1/state',{method:'OPTIONS',headers:origin?{Origin:origin}:{}}),env);
 const key=/^Bearer ([0-9a-f]{64})$/.exec(request.headers.get('Authorization')||'')?.[1];
 try{
  if(url.pathname==='/v1/pass'){
   if(request.method!=='GET')return answer({error:'method'},405);const id=url.searchParams.get('id')||'';if(!HEX64.test(id))return answer({error:'invalid_id'},400);
   await ddl(env.DB,DDL.slice(0,1));const row=await env.DB.prepare('SELECT envelope FROM people WHERE lookup=?1').bind(await sha('lookup:'+id)).first();
   return row?answer({envelope:JSON.parse(row.envelope)}):answer({error:'not_found'},404);
  }
  if(!key)return answer({error:'unauthorized'},401);
  if(url.pathname==='/v1/people')return await people(request,env,url,key);
  const who=await env.DB.prepare('SELECT pid FROM people WHERE bearer=?1').bind(await sha('bearer:'+key)).first();
  if(!who||!PID.test(who.pid))return answer({error:'unauthorized'},401);
  return await stats.fetch(request,{DB:own(env.DB,who.pid),STATS_BEARER:key});
 }catch{return answer({error:'database_unavailable'},503)}
}
export default {async fetch(request,env){
 const res=await route(request,env),origin=request.headers.get('Origin');if(!origin||origin===ORIGIN||!ORIGINS.includes(origin))return res;
 const h=new Headers(res.headers);h.set('Access-Control-Allow-Origin',origin);return new Response(res.body,{status:res.status,headers:h});
}};
