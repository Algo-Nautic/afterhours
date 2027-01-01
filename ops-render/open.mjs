// What every open source (Internet Archive, Jamendo, Audius) shares: finding songs, choosing a copy, fetching it safely.
// A source gives: name, find(text, getter, rows) and, if it can ask for artist and title apart, findSong({title,artist}, getter).
// Both answer like Soulseek peers do ({username, files:[{filename, size, length, bitRate, title, artist, album, ref}]}), so the
// same rules group, choose and match them. url(ref) is where a file starts, allowed(URL) where it may lead, listen(ref) an
// address the player may play from right away, while the song is still being stored.
import {createWriteStream} from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import https from 'node:https';
import dns from 'node:dns/promises';
import {isIP} from 'node:net';
import {createHash,randomBytes} from 'node:crypto';
import {pipeline} from 'node:stream/promises';
import {Readable,Transform} from 'node:stream';
import {validateAudio,publicIPv4} from './core.mjs';
import {groupSources,findGroup,eligibleCandidates,queriesFor,acceptAny,plainWords} from './pilot.mjs';
const EVERYONE=new Set(['any_licensed_peer']),MAX=200*1024*1024;
const check=(v,m)=>{if(!v)throw Error(m);};
export const words=s=>plainWords(String(s||'').normalize('NFKD').toLowerCase()).split(/[^\p{L}\p{N}\p{M}]+/u).filter(Boolean);
// A name as one part of a path: no slashes, and no “ - ”, which would read as “artist - title”.
export const slash=s=>String(s||'').replace(/[\\/]+/g,' ').replace(/\s+-\s+/g,': ').replace(/\s+/g,' ').trim();
export const asPath=(tag,{artist,album,title},ext)=>[tag,artist||'Unknown artist',album||'Single',title+'.'+ext].join('\\');
export const httpsHost=u=>u.protocol==='https:'&&(!u.port||u.port==='443')&&!u.username&&!u.password&&!isIP(u.hostname.replace(/^\[|\]$/g,''));
const json=name=>async url=>{
 const r=await fetch(url,{headers:{Accept:'application/json'},signal:AbortSignal.timeout(20000)});check(r.ok,name+' did not answer');
 try{return await r.json();}catch{throw Error(name+' did not answer');}
};
// For files that may lie on any server: the name is looked up once, has to be public, and that address is the one used.
export async function publicFetch(url,{signal}={}){
 const u=new URL(url),found=await dns.lookup(u.hostname,{family:4,all:true});
 check(found.length&&found.every(x=>publicIPv4(x.address)),'Source resolves to non-public or unsupported address');
 const address=found[0].address;
 const res=await new Promise((resolve,reject)=>https.get(u,{signal,servername:u.hostname,headers:{Accept:'audio/*, application/octet-stream'},lookup:(_h,o,cb)=>o?.all?cb(null,[{address,family:4}]):cb(null,address,4)},resolve).on('error',reject));
 return {status:res.statusCode,ok:res.statusCode>=200&&res.statusCode<300,headers:new Headers(Object.entries(res.headers).filter(([,v])=>typeof v==='string')),body:Readable.toWeb(res)};
}
export function openSource({name,enabled=()=>true,find,findSong,url,listen=url,allowed,request:fetcher=fetch}){
 const getJSON=json(name),refOf=(x,f)=>x.username+'|'+f.filename+'|'+f.size;
 // Redirects are followed one by one, and only to servers this source may use.
 async function download(source,file,{stage=()=>{},request=fetcher}={}){
  let at=new URL(url(source.ref)),r;const signal=AbortSignal.timeout(480000);
  for(let hop=0;;hop++){
   check(allowed(at)&&hop<6,name+' sent the download elsewhere');
   r=await request(at,{redirect:'manual',signal});
   if(r.status>=300&&r.status<400&&r.headers.get('location')){await r.body?.cancel().catch(()=>{});at=new URL(r.headers.get('location'),at);continue;}
   break;
  }
  check(r.ok&&r.body,name+' did not send the file');
  // Only the Archive tells the exact size and checksum beforehand; elsewhere the server's own length has to be reached.
  const total=source.ref.exact?source.size:Number(r.headers.get('content-length'))||0;
  let bytes=0,shown=0;const sha1=createHash('sha1'),sha256=createHash('sha256');
  await pipeline(Readable.fromWeb(r.body),new Transform({transform(b,_e,done){
   bytes+=b.length;if(bytes>MAX)return done(Error('Source exceeds file size cap'));sha1.update(b);sha256.update(b);
   if(total&&Date.now()-shown>1000){shown=Date.now();stage('downloading from '+name,{transferPercent:Math.min(100,100*bytes/total)});}done(null,b);
  }}),createWriteStream(file,{flags:'wx',mode:0o600}));
  check(bytes>0&&(!total||bytes===total)&&(!source.ref.sha1||sha1.digest('hex')===source.ref.sha1),name+' file arrived damaged');
  return {bytes,sha256:sha256.digest('hex')};
 }
 // The songs that contain every typed word in their title, artist or album. The file's place travels with its source.
 function groupsOf(items,text){
  const typed=words(text),refs=new Map();
  const hits=items.map(x=>({...x,files:x.files.filter(f=>{const has=new Set(words([f.title,f.artist,f.album].join(' ')));return typed.every(w=>has.has(w));})}));
  for(const x of hits)for(const f of x.files)refs.set(refOf(x,f),f.ref);
  return groupSources(hits,EVERYONE,60).map(g=>{
   const sources=g.sources.map(s=>({...s,ref:refs.get(refOf(s,s))})),light=sources.find(s=>/\.mp3$/i.test(s.filename))||(listen===url?sources.find(s=>!/\.(aiff?|wav)$/i.test(s.filename)):sources[0]),stream=light&&listen(light.ref);
   return {...g,origin:name,sources,...(stream?{stream}:{})};
  });
 }
 const search=async({text,getter=getJSON})=>words(text).length?groupsOf(await find(text,getter),text):[];
 async function candidatesFor(request,getter){
  // The title alone would match anything here, so the artist always has to be named.
  const asks=findSong?[()=>findSong(request,getter)]:queriesFor(request.title,request.artist).slice(0,-1).map(text=>()=>find(text,getter,8));
  for(const ask of asks){
   const items=await ask(),refs=new Map(items.flatMap(x=>x.files.map(f=>[refOf(x,f),f.ref])));
   const found=eligibleCandidates(request,items,EVERYONE).filter(x=>x.timed).map(x=>({...x,ref:refs.get(refOf(x,x))}));
   if(found.length)return found;
  }
  return [];
 }
 async function fetchFirst({candidates,tmp,stage,accept,request}){
  let last;
  for(const best of candidates.filter(x=>x.ref).slice(0,4)){
   const file=path.join(tmp,randomBytes(6).toString('hex')+path.extname(best.filename));
   try{stage('downloading from '+name,{transferPercent:0});const h=await download(best,file,{stage,request});stage('checking the recording');return await accept(file,h,best);}
   catch(e){last=e;await fs.unlink(file).catch(()=>{});}
  }
  throw last||Error(name+' does not have this song');
 }
 // An exact catalogue request that Soulseek could not fill.
 async function song({request,tmp,stage,getter=getJSON,request_:fetcher}){
  stage('searching '+name);
  return fetchFirst({candidates:await candidatesFor(request,getter),tmp,stage,request:fetcher,accept:async(file,h,best)=>{
   const candidate=await validateAudio(file,request,h.sha256,{allowAlternateRelease:true,anyFormat:true,pathHint:best.filename});return {file:candidate.file||file,bytes:candidate.bytes||h.bytes,sha:h.sha256,candidate};}});
 }
 // One song as it was listed, or named by a catalogue.
 async function grab({item,sources,tried,tmp,stage,getter=getJSON,request}){
  let candidates=sources||[];
  if(!candidates.length){
   stage('searching '+name);candidates=item.text?findGroup(await search({text:item.text,getter}),item)?.sources||[]:[];
   if(!candidates.length)candidates=await candidatesFor({title:item.title,artist:item.artist,versions:[{title:item.title,artist:item.artist,album:item.album,duration:item.duration}]},getter);
  }
  return fetchFirst({candidates,tmp,stage,request,accept:(file,h)=>acceptAny(file,h,item,tried)});
 }
 return {name,enabled,search,song,grab,download};
}
