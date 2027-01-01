// Jamendo: independent artists who publish under Creative Commons licences. Its API needs a free client ID
// (devportal.jamendo.com) in JAMENDO_CLIENT_ID; without one this source is off. Openverse lists the same songs without a key,
// but allows only ten searches a day. Only songs whose artist allows downloads in other apps are used.
import {openSource,slash,asPath,httpsHost} from './open.mjs';
import {findGroup} from './pilot.mjs';
const API='https://api.jamendo.com/v3.0/tracks/?',own=u=>httpsHost(u)&&u.hostname.endsWith('.jamendo.com'),client=()=>(process.env.JAMENDO_CLIENT_ID||'').trim();
export function jamendoSong(t){
 const id=/^https:\/\/[\w.-]+\.jamendo\.com\/download\/track\/(\d{1,12})\//.exec(t?.audiodownload||'')?.[1],length=Number(t?.duration),title=slash(t?.name);
 if(!id||t.audiodownload_allowed!==true||!title||!(length>0)||!/^https?:\/\/creativecommons\.org\/licenses\//.test(t.license_ccurl||''))return null;
 const names={title,artist:slash(t.artist_name),album:slash(t.album_name)};
 // Sizes are not listed; these only stand in until the file's server names the real one.
 let audio='';try{const u=new URL(t.audio);if(own(u))audio=u.href;}catch{}
 const file=(ext,format,rate)=>({...names,filename:asPath('jamendo',names,ext),size:Math.ceil(length*rate),length,ref:{id,format,audio}});
 return {username:'jamendo:'+id,hasFreeUploadSlot:true,files:[file('flac','flac',110000),file('mp3','mp32',28000)]};
}
async function ask(params,getter){
 const d=await getter(API+new URLSearchParams({client_id:client(),format:'json',limit:'50',type:'single albumtrack',audioformat:'mp32',audiodlformat:'flac',...params}));
 // Refusals come as an ordinary answer with a status inside.
 if(d?.headers?.status!=='success')throw Error('Jamendo did not accept the search');
 return (d.results||[]).map(jamendoSong).filter(Boolean);
}
// Popular songs of these styles, for the player's own picks. Each keeps its licence and its styles.
const STYLE=/^[a-z0-9]{2,24}$/;
export async function jamendoStyles(styles,{getter=async u=>{const r=await fetch(u,{headers:{Accept:'application/json'},signal:AbortSignal.timeout(20000)});if(!r.ok)throw Error('Jamendo did not answer');return r.json();}}={}){
 if(!client())throw Error('Jamendo is not set up');
 const lists=await Promise.allSettled(styles.filter(s=>STYLE.test(s)).slice(0,4).map(async style=>{
  const d=await getter(API+new URLSearchParams({client_id:client(),format:'json',limit:'100',type:'single albumtrack',audioformat:'mp32',audiodlformat:'mp32',include:'musicinfo',order:'popularity_month',tags:style}));
  if(d?.headers?.status!=='success')throw Error('Jamendo did not accept the search');
  return (d.results||[]).map((t,i)=>{const x=jamendoSong(t);if(!x)return null;const g=t.musicinfo?.tags||{},f=x.files.find(f=>f.ref.format==='mp32');
   return {title:f.title,artist:f.artist,album:f.album,duration:Math.round(f.length),licence:t.license_ccurl,rank:i+1,tags:[...new Set([style,...(g.genres||[]),...(g.vartags||[])].map(v=>String(v).slice(0,40)))].slice(0,12)};}).filter(Boolean);
 }));
 if(lists.length&&lists.every(l=>l.status==='rejected'))throw lists[0].reason;
 const seen=new Map();for(const l of lists)for(const x of l.value||[]){const k=(x.title+'|'+x.artist).toLowerCase(),had=seen.get(k);if(had)had.tags=[...new Set([...had.tags,...x.tags])];else seen.set(k,x);}
 return [...seen.values()];
}
export const jamendo=openSource({name:'Jamendo',enabled:()=>!!client(),find:(text,getter)=>ask({search:text},getter),findSong:({title,artist},getter)=>ask({search:artist+' '+title},getter),
 url:({id,format})=>'https://prod-1.storage.jamendo.com/download/track/'+id+'/'+format+'/',
 listen:ref=>ref.audio,allowed:own});
// A song the player picked by itself: the MP3, a third of the size of the FLAC. Only ever from here.
export async function jamendoPick({item,...o}){
 const sources=findGroup(await jamendo.search({text:item.artist+' '+item.title,getter:o.getter}),item)?.sources.filter(x=>x.ref?.format==='mp32')||[];
 if(!sources.length)throw Error('Jamendo does not have this song');
 return jamendo.grab({...o,item,sources});
}
