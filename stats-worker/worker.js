const ORIGIN='https://algo-nautic.github.io';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const B64=/^[A-Za-z0-9+/]+={0,2}$/;
const cors={'Access-Control-Allow-Origin':ORIGIN,'Access-Control-Allow-Methods':'GET,PUT,OPTIONS','Access-Control-Allow-Headers':'Authorization,Content-Type','Access-Control-Max-Age':'86400','Cache-Control':'no-store','Vary':'Origin','X-Content-Type-Options':'nosniff'};
const response=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{...cors,'Content-Type':'application/json'}});
async function eq(a,b){if(typeof a!=='string'||typeof b!=='string'||!a||!b)return false;const enc=new TextEncoder();const [x,y]=await Promise.all([crypto.subtle.digest('SHA-256',enc.encode(a)),crypto.subtle.digest('SHA-256',enc.encode(b))]);const ax=new Uint8Array(x),ay=new Uint8Array(y);let diff=0;for(let i=0;i<ax.length;i++)diff|=ax[i]^ay[i];return diff===0;}
export default {async fetch(request,env){
 const url=new URL(request.url),origin=request.headers.get('Origin');if(origin&&origin!==ORIGIN)return response({error:'origin'},403);if(url.pathname!=='/v1/listening')return response({error:'not_found'},404);if(request.method==='OPTIONS')return new Response(null,{status:204,headers:cors});
 const auth=request.headers.get('Authorization');if(!env.STATS_BEARER||!await eq(auth,`Bearer ${env.STATS_BEARER}`))return response({error:'unauthorized'},401);
 try{
  if(request.method==='GET'){const {results}=await env.DB.prepare('SELECT device_id,revision,payload FROM device_stats ORDER BY updated_at DESC LIMIT 100').all();return response({devices:results.map(r=>({id:r.device_id,revision:r.revision,payload:JSON.parse(r.payload)}))});}
  if(request.method!=='PUT')return response({error:'method'},405);
  const text=await request.text();if(text.length>350000)return response({error:'too_large'},413);let d;try{d=JSON.parse(text)}catch{return response({error:'invalid_json'},400)}
  if(!UUID.test(d.id)||!Number.isSafeInteger(d.revision)||d.revision<0||d.payload?.v!==1||typeof d.payload.iv!=='string'||d.payload.iv.length!==16||!B64.test(d.payload.iv)||typeof d.payload.ciphertext!=='string'||d.payload.ciphertext.length<24||d.payload.ciphertext.length>340000||!B64.test(d.payload.ciphertext))return response({error:'invalid_payload'},400);
  await env.DB.prepare('INSERT INTO device_stats(device_id,revision,payload,updated_at) VALUES(?1,?2,?3,?4) ON CONFLICT(device_id) DO UPDATE SET revision=excluded.revision,payload=excluded.payload,updated_at=excluded.updated_at WHERE excluded.revision>device_stats.revision').bind(d.id,d.revision,JSON.stringify(d.payload),Date.now()).run();return response({ok:true});
 }catch{return response({error:'database_unavailable'},503)}
}};
