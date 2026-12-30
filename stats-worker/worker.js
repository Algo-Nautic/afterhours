const ORIGIN='https://algo-nautic.github.io';
const ALLOWED_ORIGINS=[ORIGIN,'http://127.0.0.1:8766','http://localhost:8766'];
const UA='AfterhoursPersonalMusic/1.0 (https://github.com/Algo-Nautic/afterhours)';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const B64=/^[A-Za-z0-9+/]+={0,2}$/;
const cors={'Access-Control-Allow-Origin':ORIGIN,'Access-Control-Allow-Methods':'GET,PUT,DELETE,OPTIONS','Access-Control-Allow-Headers':'Authorization,Content-Type,X-Afterhours-Confirm','Access-Control-Max-Age':'86400','Cache-Control':'no-store','Vary':'Origin','X-Content-Type-Options':'nosniff'};
const response=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{...cors,'Content-Type':'application/json'}});
async function eq(a,b){if(typeof a!=='string'||typeof b!=='string'||!a||!b)return false;const enc=new TextEncoder();const [x,y]=await Promise.all([crypto.subtle.digest('SHA-256',enc.encode(a)),crypto.subtle.digest('SHA-256',enc.encode(b))]);const ax=new Uint8Array(x),ay=new Uint8Array(y);let diff=0;for(let i=0;i<ax.length;i++)diff|=ax[i]^ay[i];return diff===0;}
export default {async fetch(request,env){
 const res=await route(request,env),origin=request.headers.get('Origin');
 if(!origin||origin===ORIGIN||!ALLOWED_ORIGINS.includes(origin))return res;
 const h=new Headers(res.headers);h.set('Access-Control-Allow-Origin',origin);return new Response(res.body,{status:res.status,headers:h});
}};
async function route(request,env){
 const url=new URL(request.url),origin=request.headers.get('Origin');if(origin&&!ALLOWED_ORIGINS.includes(origin))return response({error:'origin'},403);if(!['/v1/listening','/v1/events','/v1/discover','/v1/credits','/v1/writer','/v1/match','/v1/related','/v1/releases','/v1/tag','/v1/pipeline','/v1/state','/v1/device'].includes(url.pathname))return response({error:'not_found'},404);if(request.method==='OPTIONS')return new Response(null,{status:204,headers:cors});
 // Dev origins (localhost:8766) may read public metadata only. They must never write or delete
// listening history, events, device state or pipeline status, so local testing cannot
// pollute the owner's real synced data.
 if(origin&&origin!==ORIGIN&&request.method!=='GET'&&request.method!=='OPTIONS')return response({error:'dev_origin_read_only'},403);
 if(origin&&origin!==ORIGIN&&['/v1/listening','/v1/events','/v1/state','/v1/device','/v1/pipeline'].includes(url.pathname))return response({error:'dev_origin_metadata_only'},403);
 const auth=request.headers.get('Authorization');
 if(url.pathname==='/v1/pipeline'&&request.method==='PUT'){if(!env.PIPELINE_BEARER)return response({error:'pipeline_not_configured'},503);if(!await eq(auth,`Bearer ${env.PIPELINE_BEARER}`))return response({error:'unauthorized'},401);try{return await pipelinePut(request,env)}catch{return response({error:'database_unavailable'},503)}}
 if(!env.STATS_BEARER||!await eq(auth,`Bearer ${env.STATS_BEARER}`))return response({error:'unauthorized'},401);
 try{
  if(url.pathname==='/v1/pipeline')return request.method==='GET'?await pipelineGet(env):response({error:'method'},405);
  if(url.pathname==='/v1/state')return await stateRoute(request,env);
  if(url.pathname==='/v1/device')return await deviceDelete(request,env,url);
  if(url.pathname==='/v1/related')return await related(request,env,url);
  if(url.pathname==='/v1/releases')return await releases(request,env,url);
  if(url.pathname==='/v1/tag')return await tagSearch(request,env,url);
  if(url.pathname==='/v1/events')return await handleEvents(request,env,url);
  if(url.pathname!=='/v1/listening')return await metadata(request,env,url);
  if(request.method==='GET'){const {results}=await env.DB.prepare('SELECT device_id,revision,payload FROM device_stats ORDER BY updated_at DESC LIMIT 100').all();return response({devices:results.map(r=>({id:r.device_id,revision:r.revision,payload:JSON.parse(r.payload)}))});}
  if(request.method!=='PUT')return response({error:'method'},405);
  const text=await request.text();if(text.length>350000)return response({error:'too_large'},413);let d;try{d=JSON.parse(text)}catch{return response({error:'invalid_json'},400)}
  if(!UUID.test(d.id)||!Number.isSafeInteger(d.revision)||d.revision<0||d.payload?.v!==1||typeof d.payload.iv!=='string'||d.payload.iv.length!==16||!B64.test(d.payload.iv)||typeof d.payload.ciphertext!=='string'||d.payload.ciphertext.length<24||d.payload.ciphertext.length>340000||!B64.test(d.payload.ciphertext))return response({error:'invalid_payload'},400);
  await env.DB.prepare('INSERT INTO device_stats(device_id,revision,payload,updated_at) VALUES(?1,?2,?3,?4) ON CONFLICT(device_id) DO UPDATE SET revision=excluded.revision,payload=excluded.payload,updated_at=excluded.updated_at WHERE excluded.revision>device_stats.revision').bind(d.id,d.revision,JSON.stringify(d.payload),Date.now()).run();return response({ok:true});
 }catch{return response({error:'database_unavailable'},503)}
}

const validPayload=p=>p?.v===1&&typeof p.iv==='string'&&p.iv.length===16&&B64.test(p.iv)&&typeof p.ciphertext==='string'&&p.ciphertext.length>=24&&p.ciphertext.length<=340000&&B64.test(p.ciphertext);
async function handleEvents(request,env,url){
 if(request.method==='GET'){
  const before=Number(url.searchParams.get('before')||Date.now()+1),limit=Math.min(100,Math.max(1,Number(url.searchParams.get('limit'))||50)),device=url.searchParams.get('device'),event=url.searchParams.get('event');
  if(!Number.isSafeInteger(before)||!Number.isSafeInteger(limit)||((device!==null||event!==null)&&(!UUID.test(device||'')||!UUID.test(event||''))))return response({error:'invalid_cursor'},400);
  // Composite cursor prevents records with the same batch timestamp from being skipped.
  const prefix='SELECT device_id,event_id,revision,payload,updated_at FROM play_events WHERE ';
  const order=' ORDER BY updated_at DESC,device_id DESC,event_id DESC LIMIT ?';
  const query=device?env.DB.prepare(prefix+'(updated_at < ? OR (updated_at = ? AND (device_id < ? OR (device_id = ? AND event_id < ?))))'+order).bind(before,before,device,device,event,limit):env.DB.prepare(prefix+'updated_at < ?'+order).bind(before,limit);
  const {results}=await query.all(),last=results.at(-1);
  return response({events:results.map(r=>({device:r.device_id,id:r.event_id,revision:r.revision,payload:JSON.parse(r.payload),updatedAt:r.updated_at})),next:last?.updated_at||null,cursor:last?{before:last.updated_at,device:last.device_id,event:last.event_id}:null});
 }
 if(request.method!=='PUT')return response({error:'method'},405);const body=await request.text();if(body.length>350000)return response({error:'too_large'},413);let d;try{d=JSON.parse(body)}catch{return response({error:'invalid_json'},400)}if(!UUID.test(d.device)||!Array.isArray(d.events)||d.events.length>25||!d.events.every(e=>UUID.test(e.id)&&Number.isSafeInteger(e.revision)&&e.revision>0&&validPayload(e.payload)))return response({error:'invalid_events'},400);if(d.events.length)await env.DB.batch(d.events.map(e=>env.DB.prepare('INSERT INTO play_events(device_id,event_id,revision,payload,updated_at) VALUES(?1,?2,?3,?4,?5) ON CONFLICT(device_id,event_id) DO UPDATE SET revision=excluded.revision,payload=excluded.payload,updated_at=excluded.updated_at WHERE excluded.revision>play_events.revision').bind(d.device,e.id,e.revision,JSON.stringify(e.payload),Date.now())));return response({ok:true,count:d.events.length});
}
const escapeLucene=s=>s.replace(/[+\-!(){}\[\]^"~*?:\\/]/g,'\\$&');
const mbArtist=r=>(r['artist-credit']||[]).map(a=>`${a.name||a.artist?.name||''}${a.joinphrase||''}`).join('').trim();
async function metadata(request,env,url){if(request.method!=='GET')return response({error:'method'},405);let q,remote,kind=url.pathname.split('/').pop();if(kind==='credits'){q=url.searchParams.get('recording')||'';if(!UUID.test(q))return response({error:'invalid_recording'},400);remote=new URL(`https://musicbrainz.org/ws/2/recording/${q}`);remote.searchParams.set('inc','work-rels+work-level-rels+artist-rels+tags');}else if(kind==='match'){const title=(url.searchParams.get('title')||'').trim(),artist=(url.searchParams.get('artist')||'').trim();if(!title||!artist||title.length>200||artist.length>100)return response({error:'invalid_query'},400);q=title+'|'+artist;remote=new URL('https://musicbrainz.org/ws/2/recording/');remote.searchParams.set('query',`recording:"${escapeLucene(title)}" AND artist:"${escapeLucene(artist)}"`);remote.searchParams.set('limit','20');}else{const title=kind==='discover'?(url.searchParams.get('title')||'').trim():'';q=(title||url.searchParams.get(kind==='discover'?'artist':'name')||'').trim();if(!q||q.length>100)return response({error:'invalid_query'},400);remote=new URL(`https://musicbrainz.org/ws/2/${kind==='discover'?'recording':'work'}/`);remote.searchParams.set('query',`${title?'recording':'artist'}:"${escapeLucene(q)}"`);if(title)kind='discover-title';remote.searchParams.set('limit',title?'50':'30');}remote.searchParams.set('fmt','json');const cacheKey='v3:'+kind+':'+q.toLowerCase();const cached=await env.DB.prepare('SELECT payload FROM metadata_cache WHERE cache_key=? AND expires > ?').bind(cacheKey,Date.now()).first();if(cached)return response(JSON.parse(cached.payload));if(!await waitGate(env))return response({error:'try_again'},429);const res=await mbGet(remote.href);if(!res.ok)return response({error:'metadata_unavailable'},503);const data=await res.json();let out;if(kind==='discover'||kind==='discover-title'||kind==='match'){const recordings=(data.recordings||[]).map(r=>({id:r.id,title:r.title,artist:mbArtist(r),duration:r.length?Math.round(r.length/1000):null,releaseCount:(r.releases||[]).length,releases:(r.releases||[]).slice(0,kind==='match'?20:4).map(x=>({title:x.title,date:x.date||null,id:x.id})),tags:(r.tags||[]).slice(0,6).map(x=>x.name),date:r['first-release-date']||null})).filter(x=>x.id&&x.title&&x.artist);out={recordings,source:'MusicBrainz'};}else if(kind==='writer'){out={works:(data.works||[]).map(w=>({id:w.id,title:w.title,type:w.type||null,language:w.language||null})),source:'MusicBrainz'};}else{const writers=[];for(const rel of data.relations||[]){if(!rel.work)continue;for(const ar of rel.work.relations||[]){if(ar.artist&&['composer','lyricist','writer','librettist','arranger'].includes(ar.type))writers.push({name:ar.artist.name,role:ar.type,id:ar.artist.id});}}out={writers:[...new Map(writers.map(w=>[w.id+':'+w.role,w])).values()],tags:(data.tags||[]).slice(0,12).map(x=>x.name),source:'MusicBrainz'};}await env.DB.prepare('INSERT OR REPLACE INTO metadata_cache(cache_key,payload,expires) VALUES(?,?,?)').bind(cacheKey,JSON.stringify(out),Date.now()+7*86400000).run();return response(out);}

const mbGate=async env=>(await env.DB.prepare('INSERT INTO metadata_rate(id,last_at) VALUES(1,?1) ON CONFLICT(id) DO UPDATE SET last_at=excluded.last_at WHERE metadata_rate.last_at < excluded.last_at-1100').bind(Date.now()).run()).meta.changes>0;
// MusicBrainz answers 503 when it throttles a source IP; Workers share egress IPs,
// so retry once after a short pause before reporting the directory unavailable.
// The 1.1 s MusicBrainz gate is shared by the app and the owner's background
// enrichment job. Instead of failing instantly when another caller holds the slot,
// wait for the next slot (up to ~3.5 s) so interactive searches are served fairly.
const waitGate=async env=>{for(let i=0;i<4;i++){if(await mbGate(env))return true;if(i<3)await new Promise(r=>setTimeout(r,1150))}return false};
const mbGet=async href=>{const go=()=>fetch(href,{headers:{'User-Agent':UA,'Accept':'application/json'}});let r=await go();if(r.status===503||r.status===429){await r.body?.cancel();await new Promise(x=>setTimeout(x,1500));r=await go()}return r};
const cacheGet=async(env,key)=>{const c=await env.DB.prepare('SELECT payload FROM metadata_cache WHERE cache_key=? AND expires > ?').bind(key,Date.now()).first();return c?JSON.parse(c.payload):null};
const cachePut=(env,key,out)=>env.DB.prepare('INSERT OR REPLACE INTO metadata_cache(cache_key,payload,expires) VALUES(?,?,?)').bind(key,JSON.stringify(out),Date.now()+7*86400000).run();
// Shared artist resolver for related() and releases(): exact-name match, else a >=90 search score. Returns a pick, null, or an error Response.
async function findArtist(env,name){
 if(!await waitGate(env))return response({error:'try_again'},429);
 const s=new URL('https://musicbrainz.org/ws/2/artist/');s.searchParams.set('query',`artist:"${escapeLucene(name)}"`);s.searchParams.set('limit','5');s.searchParams.set('fmt','json');
 const r1=await mbGet(s.href);if(!r1.ok)return response({error:'metadata_unavailable'},503);
 const found=(await r1.json()).artists||[],lower=name.toLowerCase();
 return found.find(a=>a.id&&String(a.name||'').toLowerCase()===lower)||found.find(a=>a.id&&Number(a.score)>=90)||null;
}
async function releases(request,env,url){
 if(request.method!=='GET')return response({error:'method'},405);
 const name=(url.searchParams.get('artist')||'').trim();if(!name||name.length>100)return response({error:'invalid_query'},400);
 const key='v1:releases:'+name.toLowerCase(),hit=await cacheGet(env,key);if(hit)return response(hit);
 const pick=await findArtist(env,name);if(pick instanceof Response)return pick;
 const DAY1=86400000,put=out=>env.DB.prepare('INSERT OR REPLACE INTO metadata_cache(cache_key,payload,expires) VALUES(?,?,?)').bind(key,JSON.stringify(out),Date.now()+DAY1).run();
 if(!pick){const out={artist:null,releases:[],source:'MusicBrainz'};await put(out);return response(out);}
 if(!await waitGate(env))return response({error:'try_again'},429);
 const u=new URL('https://musicbrainz.org/ws/2/release-group');u.searchParams.set('artist',pick.id);u.searchParams.set('type','album|single|ep');u.searchParams.set('limit','50');u.searchParams.set('fmt','json');
 const r=await mbGet(u.href);if(!r.ok)return response({error:'metadata_unavailable'},503);
 const groups=(await r.json())['release-groups']||[],list=[];
 for(const g of groups){const date=g['first-release-date'];if(g.id&&g.title&&date)list.push({id:g.id,title:g.title,type:g['primary-type']||null,date});}
 list.sort((a,b)=>a.date<b.date?1:a.date>b.date?-1:0);
 const out={artist:{id:pick.id,name:pick.name},releases:list,source:'MusicBrainz'};await put(out);return response(out);
}
// Artists that the same people play in one sitting (ListenBrainz, the same foundation as MusicBrainz). It gets the public artist id only.
// null means it did not answer: the caller then keeps the answer for an hour instead of a week.
async function similarArtists(id){
 try{
  const u=new URL('https://labs.api.listenbrainz.org/similar-artists/json');u.searchParams.set('artist_mbids',id);u.searchParams.set('algorithm','session_based_days_7500_session_300_contribution_5_threshold_10_limit_100_filter_True_skip_30');
  const r=await fetch(u.href,{headers:{'User-Agent':UA,'Accept':'application/json'},signal:AbortSignal.timeout(6000)});if(!r.ok)return null;const rows=await r.json();if(!Array.isArray(rows))return null;
  const list=rows.filter(x=>x&&typeof x.name==='string'&&x.name&&UUID.test(x.artist_mbid)&&x.artist_mbid!==id&&Number(x.score)>0).sort((a,b)=>b.score-a.score).slice(0,30),top=list[0]?.score||1;
  return list.map(x=>({id:x.artist_mbid,name:x.name,match:Math.round(1000*x.score/top)/1000}));
 }catch{return null}
}
async function related(request,env,url){
 if(request.method!=='GET')return response({error:'method'},405);
 const name=(url.searchParams.get('artist')||'').trim();if(!name||name.length>100)return response({error:'invalid_query'},400);
 const key='v2:related:'+name.toLowerCase(),hit=await cacheGet(env,key);if(hit)return response(hit);
 const found=await findArtist(env,name);if(found instanceof Response)return found;const pick=found;
 if(!pick){const out={artist:null,related:[],similar:[],source:'MusicBrainz'};await cachePut(env,key,out);return response(out);}
 if(!await waitGate(env))return response({error:'try_again'},429);
 const l=new URL(`https://musicbrainz.org/ws/2/artist/${pick.id}`);l.searchParams.set('inc','artist-rels+tags+genres');l.searchParams.set('fmt','json');
 const r2=await mbGet(l.href);if(!r2.ok)return response({error:'metadata_unavailable'},503);
 const d=await r2.json(),seen=new Set(),rel=[],similar=await similarArtists(pick.id);
 for(const x of d.relations||[]){if(!x.artist?.id||!x.artist.name||x.artist.id===d.id)continue;const type=String(x.type||'related');const fwd=x.direction!=='backward';const attrs=(x.attributes||[]).slice(0,3).join(', ');const label=type==='member of band'?(fwd?'member of':'has member'):type==='is person'?(fwd?'is person behind':'performs as'):type;const k=x.artist.id+':'+type+':'+(fwd?'f':'b');if(seen.has(k))continue;seen.add(k);rel.push({id:x.artist.id,name:x.artist.name,type,relation:attrs?`${label} (${attrs})`:label});if(rel.length>=25)break;}
 const tags=[...(d.tags||[]),...(d.genres||[])].sort((a,b)=>(b.count||0)-(a.count||0)).map(t=>t.name).filter((t,i,a)=>t&&a.indexOf(t)===i).slice(0,12);
 const out={artist:{id:d.id||pick.id,name:d.name||pick.name,tags},related:rel,similar:similar||[],source:'MusicBrainz'};
 if(similar)await cachePut(env,key,out);else await env.DB.prepare('INSERT OR REPLACE INTO metadata_cache(cache_key,payload,expires) VALUES(?,?,?)').bind(key,JSON.stringify(out),Date.now()+3600000).run();
 return response(out);
}
async function tagSearch(request,env,url){
 if(request.method!=='GET')return response({error:'method'},405);
 const tag=(url.searchParams.get('tag')||'').trim();if(!tag||tag.length>60)return response({error:'invalid_query'},400);
 const key='v2:tag:'+tag.toLowerCase(),hit=await cacheGet(env,key);if(hit)return response(hit);
 if(!await waitGate(env))return response({error:'try_again'},429);
 const u=new URL('https://musicbrainz.org/ws/2/recording/');u.searchParams.set('query',`tag:"${escapeLucene(tag)}"`);u.searchParams.set('limit','50');u.searchParams.set('fmt','json');
 const res=await mbGet(u.href);if(!res.ok)return response({error:'metadata_unavailable'},503);const data=await res.json();
 const recordings=(data.recordings||[]).map(r=>({id:r.id,title:r.title,artist:mbArtist(r),duration:r.length?Math.round(r.length/1000):null,releaseCount:(r.releases||[]).length,releases:(r.releases||[]).slice(0,4).map(x=>({title:x.title,date:x.date||null,id:x.id})),tags:(r.tags||[]).slice(0,6).map(x=>x.name),date:r['first-release-date']||null})).filter(x=>x.id&&x.title&&x.artist);
 const out={recordings,source:'MusicBrainz'};await cachePut(env,key,out);return response(out);
}
const PIPE_DDL='CREATE TABLE IF NOT EXISTS pipeline_status (id INTEGER PRIMARY KEY CHECK(id=1), payload TEXT NOT NULL, updated_at INTEGER NOT NULL)';
async function pipelinePut(request,env){
 const text=await request.text();if(text.length>25000)return response({error:'too_large'},413);let d;try{d=JSON.parse(text)}catch{return response({error:'invalid_json'},400)}
 if(!d||typeof d!=='object'||d.v!==1||typeof d.iv!=='string'||d.iv.length!==16||!B64.test(d.iv)||typeof d.ciphertext!=='string'||d.ciphertext.length<24||d.ciphertext.length>20000||!B64.test(d.ciphertext))return response({error:'invalid_payload'},400);
 await env.DB.prepare(PIPE_DDL).run();
 await env.DB.prepare('INSERT INTO pipeline_status(id,payload,updated_at) VALUES(1,?1,?2) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload,updated_at=excluded.updated_at').bind(JSON.stringify({v:1,iv:d.iv,ciphertext:d.ciphertext}),Date.now()).run();
 return response({ok:true});
}
async function pipelineGet(env){
 await env.DB.prepare(PIPE_DDL).run();
 const row=await env.DB.prepare('SELECT payload,updated_at FROM pipeline_status WHERE id=1').first();
 return row?response({payload:JSON.parse(row.payload),updatedAt:row.updated_at}):response({payload:null});
}

// Encrypted cross-device continuity state (one row per device; opaque to the server) and owner-initiated device deletion.
const STATE_DDL='CREATE TABLE IF NOT EXISTS device_state (device_id TEXT PRIMARY KEY, revision INTEGER NOT NULL, payload TEXT NOT NULL, updated_at INTEGER NOT NULL)';
async function stateRoute(request,env){
 await env.DB.prepare(STATE_DDL).run();
 if(request.method==='GET'){const ids=new URL(request.url).searchParams.getAll('id').slice(0,8);if(ids.length){if(!ids.every(i=>UUID.test(i)))return response({error:'invalid_id'},400);const {results}=await env.DB.prepare('SELECT device_id,revision,payload,updated_at FROM device_state WHERE device_id IN ('+ids.map((_,i)=>'?'+(i+1)).join(',')+')').bind(...ids).all();return response({devices:results.map(r=>({id:r.device_id,revision:r.revision,payload:JSON.parse(r.payload),updatedAt:r.updated_at}))});}const {results}=await env.DB.prepare('SELECT device_id,revision,payload,updated_at FROM device_state ORDER BY updated_at DESC LIMIT 20').all();return response({devices:results.map(r=>({id:r.device_id,revision:r.revision,payload:JSON.parse(r.payload),updatedAt:r.updated_at}))});}
 if(request.method!=='PUT')return response({error:'method'},405);
 const text=await request.text();if(text.length>70000)return response({error:'too_large'},413);let d;try{d=JSON.parse(text)}catch{return response({error:'invalid_json'},400)}
 if(!d||typeof d!=='object'||!UUID.test(d.id)||!Number.isSafeInteger(d.revision)||d.revision<0||d.payload?.v!==1||typeof d.payload.iv!=='string'||d.payload.iv.length!==16||!B64.test(d.payload.iv)||typeof d.payload.ciphertext!=='string'||d.payload.ciphertext.length<24||d.payload.ciphertext.length>60000||!B64.test(d.payload.ciphertext))return response({error:'invalid_payload'},400);
 const r=await env.DB.prepare('INSERT INTO device_state(device_id,revision,payload,updated_at) VALUES(?1,?2,?3,?4) ON CONFLICT(device_id) DO UPDATE SET revision=excluded.revision,payload=excluded.payload,updated_at=excluded.updated_at WHERE excluded.revision>device_state.revision').bind(d.id,d.revision,JSON.stringify({v:1,iv:d.payload.iv,ciphertext:d.payload.ciphertext}),Date.now()).run();
 return response({ok:true,stored:r.meta.changes>0});
}
// Deletes one device's synced rows. The bearer is shared by the owner's devices, so an explicit confirmation header and an exact UUID are required; no wildcard or bulk form exists.
async function deviceDelete(request,env,url){
 if(request.method!=='DELETE')return response({error:'method'},405);
 if(request.headers.get('X-Afterhours-Confirm')!=='delete-device')return response({error:'confirmation_required'},400);
 const id=url.searchParams.get('id')||'';if(!UUID.test(id)||[...url.searchParams.keys()].some(k=>k!=='id'))return response({error:'invalid_id'},400);
 await env.DB.prepare(STATE_DDL).run();
 const [a,b,c]=await env.DB.batch([env.DB.prepare('DELETE FROM device_stats WHERE device_id=?1').bind(id),env.DB.prepare('DELETE FROM play_events WHERE device_id=?1').bind(id),env.DB.prepare('DELETE FROM device_state WHERE device_id=?1').bind(id)]);
 return response({ok:true,deleted:{device_stats:a.meta.changes,play_events:b.meta.changes,device_state:c.meta.changes}});
}
