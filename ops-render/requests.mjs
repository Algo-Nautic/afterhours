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
