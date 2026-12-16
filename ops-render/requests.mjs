// Catalogue registration validates the explicit discovery authorization; never downloads or accepts credentials.
const canonical=s=>String(s||'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
const uuid=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
export function registerDiscovery(manifest,r){
 if(!r||r.licenseConfirmed!==true||r.licenseBasis!=='user_authorized_soulseek_download_and_private_cloud_storage'||!uuid.test(r.recordingId)||!uuid.test(r.releaseId)||![r.title,r.artist,r.album].every(x=>typeof x==='string'&&x.trim().length>0&&x.length<=299)||!Number.isSafeInteger(r.duration)||r.duration<15||r.duration>7200)throw Error('A valid, explicitly authorized recording and release are required');
 const id=r.recordingId+':'+r.releaseId;
 const existing=manifest.requests.find(x=>x.discovery?.id===id||canonical(x.title)===canonical(r.title)&&canonical(x.artist)===canonical(r.artist)&&(x.versions||[]).some(v=>canonical(v.album)===canonical(r.album)&&Math.abs(Number(v.duration)-r.duration)<=2));
 if(existing)return {manifest,number:Number(existing.number),existing:true};
 const number=Math.max(0,...manifest.requests.map(x=>Number(x.number)||0))+1;
 const request={number,title:r.title.trim(),artist:r.artist.trim(),versions:[{title:r.title.trim(),artist:r.artist.trim(),album:r.album.trim(),duration:r.duration}],discovery:{id,recordingId:r.recordingId,releaseId:r.releaseId,licenseBasis:r.licenseBasis,authorizedAt:Number.isFinite(r.updatedAt)?r.updatedAt:Date.now()}};
 const playlists=manifest.playlists.map(p=>({...p,tracks:[...(p.tracks||[])]}));let p=playlists.find(x=>x.id==='afterhours-discovery');if(!p){p={id:'afterhours-discovery',name:'Discovery Requests',tracks:[]};playlists.push(p);}
 if(!p.tracks.some(x=>canonical(x.title)===canonical(request.title)&&canonical(x.artist)===canonical(request.artist)&&canonical(x.album)===canonical(r.album)))p.tracks.push({position:p.tracks.length+1,title:request.title,artist:request.artist,album:r.album.trim(),duration:r.duration});
 return {manifest:{...manifest,requests:[...manifest.requests,request],playlists},number,existing:false};
}
// A YouTube video the owner pasted and confirmed. The tags are the owner's confirmed title/artist/album.
const ytId=/^[A-Za-z0-9_-]{11}$/;
export function registerYouTube(manifest,r){
 if(!r||r.licenseConfirmed!==true||r.licenseBasis!=='user_authorized_youtube_audio_and_private_storage'||!ytId.test(r.videoId)||![r.title,r.artist,r.album].every(x=>typeof x==='string'&&x.trim().length>0&&x.length<=299)||!Number.isSafeInteger(r.duration)||r.duration<15||r.duration>7200)throw Error('A valid, explicitly authorized YouTube video is required');
 const existing=manifest.requests.find(x=>x.youtube?.videoId===r.videoId);
 if(existing)return {manifest,number:Number(existing.number),existing:true};
 const number=Math.max(0,...manifest.requests.map(x=>Number(x.number)||0))+1,title=r.title.trim(),artist=r.artist.trim(),album=r.album.trim();
 const request={number,title,artist,versions:[{title,artist,album,duration:r.duration}],youtube:{videoId:r.videoId,licenseBasis:r.licenseBasis,authorizedAt:Number.isFinite(r.updatedAt)?r.updatedAt:Date.now(),autoDownload:true}};
 const playlists=manifest.playlists.map(p=>({...p,tracks:[...(p.tracks||[])]}));let p=playlists.find(x=>x.id==='afterhours-youtube');if(!p){p={id:'afterhours-youtube',name:'Inhaled from YouTube',tracks:[]};playlists.push(p);}
 p.tracks.push({position:p.tracks.length+1,title,artist,album,duration:r.duration});
 return {manifest:{...manifest,requests:[...manifest.requests,request],playlists},number,existing:false};
}
