// Jamendo: independent artists who publish under Creative Commons licences. Its API needs a free client ID
// (devportal.jamendo.com) in JAMENDO_CLIENT_ID; without one this source is off. Openverse lists the same songs without a key,
// but allows only ten searches a day. Only songs whose artist allows downloads in other apps are used.
import {openSource,slash,asPath,httpsHost} from './open.mjs';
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
export const jamendo=openSource({name:'Jamendo',enabled:()=>!!client(),find:(text,getter)=>ask({search:text},getter),findSong:({title,artist},getter)=>ask({search:artist+' '+title},getter),
 url:({id,format})=>'https://prod-1.storage.jamendo.com/download/track/'+id+'/'+format+'/',
 listen:ref=>ref.audio,allowed:own});
