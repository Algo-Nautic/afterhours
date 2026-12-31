// Audius: artists upload their own music and decide per song whether it may be downloaded. Only songs with free downloads
// switched on are used; those that ask for a payment, a follow or a token are left out. No account, no key.
import {openSource,slash,asPath,httpsHost,publicFetch} from './open.mjs';
const HOME='https://api.audius.co/v1/tracks/',ID=/^[A-Za-z0-9]{1,20}$/;
export const freeTrack=t=>!!t&&t.is_downloadable===true&&t.access?.download===true&&!t.is_download_gated&&!t.is_stream_gated&&!t.download_conditions&&!t.stream_conditions&&!t.is_delete&&t.is_available!==false&&!t.is_unlisted;
export function audiusSong(t){
 const title=slash(t?.title),length=Number(t?.duration);if(!freeTrack(t)||!ID.test(t.id||'')||!title||!(length>0))return null;
 const names={title,artist:slash(t.user?.name),album:slash(t.album_backlink?.playlist_name)};
 // The artist's own file when it is kept, else the MP3 320 that Audius made of it.
 const own=t.is_original_available&&/\.(flac|wav|aiff?|mp3|m4a|ogg|opus)$/i.exec(t.orig_filename||'')?.[1].toLowerCase(),ext=own||'mp3';
 return {username:'audius:'+t.id,hasFreeUploadSlot:true,files:[{...names,filename:asPath('audius',names,ext),size:Math.ceil(length*40000),length,bitRate:own?0:320,ref:{id:t.id}}]};
}
const find=async(text,getter)=>((await getter(HOME+'search?'+new URLSearchParams({query:text,only_downloadable:'true',limit:'100'})))?.data||[]).map(audiusSong).filter(Boolean);
// What it streams is always an MP3 320, whatever the artist's file is. Its files lie on many people's servers, so any public one is allowed, but never an address inside a private network.
export const audius=openSource({name:'Audius',find,url:({id})=>HOME+id+'/download',listen:({id})=>HOME+id+'/stream',allowed:httpsHost,request:publicFetch});
