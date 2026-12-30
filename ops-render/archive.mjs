// The second source: music on the Internet Archive that is shared openly. No account, no key.
// Only the live-concert archive (etree), netlabels and items under a Creative Commons licence are used. The
// “public domain” mark is left out: anyone can put it on any upload. Stream-only and restricted items are left out too.
import {createWriteStream} from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash,randomBytes} from 'node:crypto';
import {pipeline} from 'node:stream/promises';
import {Readable,Transform} from 'node:stream';
import {validateAudio} from './core.mjs';
import {groupSources,findGroup,eligibleCandidates,queriesFor,acceptAny,plainWords} from './pilot.mjs';
const OPEN='mediatype:audio AND (collection:(etree OR netlabels) OR licenseurl:*creativecommons.org\\/licenses*) AND NOT collection:stream_only AND NOT access-restricted-item:true';
const HOME='https://archive.org',ID=/^[A-Za-z0-9][\w.-]{0,100}$/,EVERYONE=new Set(['any_licensed_peer']),MAX=200*1024*1024;
const check=(v,m)=>{if(!v)throw Error(m);};
const list=v=>v===undefined||v===null?[]:Array.isArray(v)?v:[v],first=v=>String(list(v)[0]??'');
const words=s=>plainWords(String(s||'').normalize('NFKD').toLowerCase()).split(/[^\p{L}\p{N}\p{M}]+/u).filter(Boolean);
const seconds=v=>{const p=String(v||'').split(':').map(Number);return p.every(Number.isFinite)?p.reduce((n,x)=>n*60+x,0):0;};
async function getJSON(url){
 const r=await fetch(url,{headers:{Accept:'application/json'},signal:AbortSignal.timeout(20000)});check(r.ok,'Internet Archive did not answer');
 try{return await r.json();}catch{throw Error('Internet Archive did not answer');}
}
export const openItem=m=>{const c=list(m?.collection);return !c.includes('stream_only')&&String(m?.['access-restricted-item'])!=='true'&&(c.includes('etree')||c.includes('netlabels')||/creativecommons\.org\/licenses\//i.test(first(m?.licenseurl)));};
// One item's songs, written the way a peer's shared files are, so the same rules group, choose and match them.
export function itemFiles(d){
 const m=d?.metadata;if(d?.is_dark||!ID.test(m?.identifier||'')||!openItem(m))return null;
 const slash=s=>String(s||'').replace(/[\\/]+/g,' ').replace(/\s+-\s+/g,': ').replace(/\s+/g,' ').trim(),byName=new Map((d.files||[]).map(f=>[f.name,f])),files=[];
 for(const f of d.files||[]){
  if(typeof f.name!=='string'||String(f.private)==='true'||!/\.(flac|mp3|ogg|wav|m4a|aiff?|opus)$/i.test(f.name))continue;
  // The Archive's own copies in other formats take their names from the file they were made from.
  const from=byName.get(f.original)||{},title=slash(first(f.title||from.title))||slash(f.name.split('/').at(-1).replace(/\.\w+$/,'').replace(/_/g,' ')),length=seconds(f.length||from.length);
  if(/_(?:64kb|vbr)\.mp3$|_sample\./i.test(f.name)&&f.source==='derivative'&&files.some(x=>x.title===title))continue;
  const artist=slash(first(f.creator||f.artist||from.creator||from.artist||m.creator)),album=slash(first(f.album||from.album||m.title)),ext=/\.\w+$/.exec(f.name)[0].toLowerCase();
  files.push({title,artist,album,filename:['ia',artist||'Unknown artist',album||'Single',title+ext].join('\\'),size:Number(f.size),length,bitRate:/mp3$/i.test(ext)?Number(f.bitrate)||0:0,ref:{id:m.identifier,name:f.name,sha1:String(f.sha1||'').toLowerCase()}});
 }
 return {username:'ia:'+m.identifier,hasFreeUploadSlot:true,files};
}
async function findItems(text,getter,rows=15){
 const typed=words(text);if(!typed.length)return [];
 const url=HOME+'/advancedsearch.php?'+new URLSearchParams([['q','('+typed.map(w=>'"'+w+'"').join(' AND ')+') AND '+OPEN],['fl[]','identifier'],['sort[]','downloads desc'],['rows',String(rows)],['output','json']]);
 const ids=((await getter(url))?.response?.docs||[]).map(x=>x.identifier).filter(x=>ID.test(x||'')),items=[],queue=[...ids];
 await Promise.all(Array.from({length:5},async()=>{while(queue.length){const x=itemFiles(await getter(HOME+'/metadata/'+queue.shift()).catch(()=>null));if(x)items.push(x);}}));
 return items;
}
// The songs that contain every typed word in their title, artist or album. The file's place on the Archive travels with its source.
function groupsOf(items,text){
 const typed=words(text),refs=new Map();
 const hits=items.map(x=>({...x,files:x.files.filter(f=>{const has=new Set(words([f.title,f.artist,f.album].join(' ')));return typed.every(w=>has.has(w));})}));
 for(const x of hits)for(const f of x.files)refs.set(x.username+'|'+f.filename+'|'+f.size,f.ref);
 return groupSources(hits,EVERYONE,60).map(g=>({...g,origin:'Internet Archive',sources:g.sources.map(s=>({...s,ref:refs.get(s.username+'|'+s.filename+'|'+s.size)}))}));
}
export const searchArchive=async({text,getter=getJSON})=>groupsOf(await findItems(text,getter),text);
export function archiveURL(ref){check(ID.test(ref?.id||'')&&ref.name,'Internet Archive file is not valid');return HOME+'/download/'+ref.id+'/'+String(ref.name).split('/').map(encodeURIComponent).join('/');}
// Redirects are followed only to the Archive's own servers.
export const archiveHost=u=>u.protocol==='https:'&&!u.port&&!u.username&&(u.hostname==='archive.org'||u.hostname.endsWith('.archive.org'));
export async function downloadArchive(source,file,{stage=()=>{},request=fetch}={}){
 let url=new URL(archiveURL(source.ref)),r;
 for(let hop=0;;hop++){
  check(archiveHost(url)&&hop<6,'Internet Archive sent the download elsewhere');
  r=await request(url,{redirect:'manual',signal:AbortSignal.timeout(480000)});
  if(r.status>=300&&r.status<400&&r.headers.get('location')){await r.body?.cancel().catch(()=>{});url=new URL(r.headers.get('location'),url);continue;}
  break;
 }
 check(r.ok&&r.body,'Internet Archive did not send the file');
 let bytes=0,shown=0;const sha1=createHash('sha1'),sha256=createHash('sha256');
 await pipeline(Readable.fromWeb(r.body),new Transform({transform(b,_e,done){
  bytes+=b.length;if(bytes>MAX)return done(Error('Source exceeds file size cap'));sha1.update(b);sha256.update(b);
  if(Date.now()-shown>1000){shown=Date.now();stage('downloading from the Internet Archive',{transferPercent:Math.min(100,100*bytes/source.size)});}done(null,b);
 }}),createWriteStream(file,{flags:'wx',mode:0o600}));
 check(bytes===source.size&&(!source.ref.sha1||sha1.digest('hex')===source.ref.sha1),'Internet Archive file arrived damaged');
 return {bytes,sha256:sha256.digest('hex')};
}
async function fetchFirst({candidates,tmp,stage,accept,request}){
 let last;
 for(const best of candidates.filter(x=>x.ref).slice(0,4)){
  const file=path.join(tmp,randomBytes(6).toString('hex')+path.extname(best.ref.name));
  try{stage('downloading from the Internet Archive',{transferPercent:0});const h=await downloadArchive(best,file,{stage,request});stage('checking the recording');return await accept(file,h,best);}
  catch(e){last=e;await fs.unlink(file).catch(()=>{});}
 }
 throw last||Error('Internet Archive does not have this song');
}
const asked=item=>({title:item.title,artist:item.artist,versions:[{title:item.title,artist:item.artist,album:item.album,duration:item.duration}]});
async function candidatesFor(request,getter){
 // The title alone would match anything here, so the artist always has to be named.
 for(const text of queriesFor(request.title,request.artist).slice(0,-1)){
  const items=await findItems(text,getter,8),refs=new Map(items.flatMap(x=>x.files.map(f=>[x.username+'|'+f.filename+'|'+f.size,f.ref])));
  const found=eligibleCandidates(request,items,EVERYONE).filter(x=>x.timed).map(x=>({...x,ref:refs.get(x.username+'|'+x.filename+'|'+x.size)}));
  if(found.length)return found;
 }
 return [];
}
// An exact catalogue request that Soulseek could not fill.
export async function archiveRequest({request,tmp,stage,getter=getJSON,request_:fetcher}){
 stage('searching the Internet Archive');
 return fetchFirst({candidates:await candidatesFor(request,getter),tmp,stage,request:fetcher,accept:async(file,h,best)=>{
  const candidate=await validateAudio(file,request,h.sha256,{allowAlternateRelease:true,anyFormat:true,pathHint:best.filename});return {file:candidate.file||file,bytes:candidate.bytes||h.bytes,sha:h.sha256,candidate};}});
}
// One song as it was listed, or named by a catalogue.
export async function archiveGrab({item,sources,tmp,stage,getter=getJSON,request}){
 let candidates=sources||[];
 if(!candidates.length){stage('searching the Internet Archive');candidates=item.text?findGroup(await searchArchive({text:item.text,getter}),item)?.sources||[]:[];if(!candidates.length)candidates=await candidatesFor(asked(item),getter);}
 return fetchFirst({candidates,tmp,stage,request,accept:(file,h)=>acceptAny(file,h,item)});
}
