// Music on the Internet Archive that is shared openly. No account, no key.
// Only the live-concert archive (etree), netlabels and items under a Creative Commons licence are used. The
// “public domain” mark is left out: anyone can put it on any upload. Stream-only and restricted items are left out too.
import {openSource,words,slash,asPath} from './open.mjs';
const OPEN='mediatype:audio AND (collection:(etree OR netlabels) OR licenseurl:*creativecommons.org\\/licenses*) AND NOT collection:stream_only AND NOT access-restricted-item:true';
const HOME='https://archive.org',ID=/^[A-Za-z0-9][\w.-]{0,100}$/;
const list=v=>v===undefined||v===null?[]:Array.isArray(v)?v:[v],first=v=>String(list(v)[0]??'');
const seconds=v=>{const p=String(v||'').split(':').map(Number);return p.every(Number.isFinite)?p.reduce((n,x)=>n*60+x,0):0;};
export const openItem=m=>{const c=list(m?.collection);return !c.includes('stream_only')&&String(m?.['access-restricted-item'])!=='true'&&(c.includes('etree')||c.includes('netlabels')||/creativecommons\.org\/licenses\//i.test(first(m?.licenseurl)));};
// One item's songs, written the way a peer's shared files are.
export function itemFiles(d){
 const m=d?.metadata;if(d?.is_dark||!ID.test(m?.identifier||'')||!openItem(m))return null;
 const byName=new Map((d.files||[]).map(f=>[f.name,f])),files=[];
 for(const f of d.files||[]){
  if(typeof f.name!=='string'||String(f.private)==='true'||!/\.(flac|mp3|ogg|wav|m4a|aiff?|opus)$/i.test(f.name))continue;
  // The Archive's own copies in other formats take their names from the file they were made from.
  const from=byName.get(f.original)||{},title=slash(first(f.title||from.title))||slash(f.name.split('/').at(-1).replace(/\.\w+$/,'').replace(/_/g,' ')),length=seconds(f.length||from.length);
  if(/_(?:64kb|vbr)\.mp3$|_sample\./i.test(f.name)&&f.source==='derivative'&&files.some(x=>x.title===title))continue;
  const artist=slash(first(f.creator||f.artist||from.creator||from.artist||m.creator)),album=slash(first(f.album||from.album||m.title)),ext=/\.(\w+)$/.exec(f.name)[1].toLowerCase();
  files.push({title,artist,album,filename:asPath('ia',{artist,album,title},ext),size:Number(f.size),length,bitRate:ext==='mp3'?Number(f.bitrate)||0:0,ref:{id:m.identifier,name:f.name,sha1:String(f.sha1||'').toLowerCase(),exact:true}});
 }
 return {username:'ia:'+m.identifier,hasFreeUploadSlot:true,files};
}
async function find(text,getter,rows=15){
 const typed=words(text);if(!typed.length)return [];
 const url=HOME+'/advancedsearch.php?'+new URLSearchParams([['q','('+typed.map(w=>'"'+w+'"').join(' AND ')+') AND '+OPEN],['fl[]','identifier'],['sort[]','downloads desc'],['rows',String(rows)],['output','json']]);
 const ids=((await getter(url))?.response?.docs||[]).map(x=>x.identifier).filter(x=>ID.test(x||'')),items=[],queue=[...ids];
 await Promise.all(Array.from({length:5},async()=>{while(queue.length){const x=itemFiles(await getter(HOME+'/metadata/'+queue.shift()).catch(()=>null));if(x)items.push(x);}}));
 return items;
}
export function archiveURL(ref){if(!ID.test(ref?.id||'')||!ref.name)throw Error('Internet Archive file is not valid');return HOME+'/download/'+ref.id+'/'+String(ref.name).split('/').map(encodeURIComponent).join('/');}
export const archiveHost=u=>u.protocol==='https:'&&!u.port&&!u.username&&(u.hostname==='archive.org'||u.hostname.endsWith('.archive.org'));
export const archive=openSource({name:'Internet Archive',find,url:archiveURL,allowed:archiveHost});
