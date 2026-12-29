import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {execFileSync} from 'node:child_process';
import {GitHub,ScopedVaultGitHub,loadRemote,selectCandidates,publishTrack,publishCatalogue,hashFile,decrypt,verifyPublishedTrack,OVERFLOW} from './publisher.mjs';

const read=async p=>JSON.parse(await fs.readFile(p,'utf8'));
const check=(v,m)=>{if(!v)throw Error(m)};
const args=process.argv.slice(2),get=name=>{const i=args.indexOf(name);return i<0?null:args[i+1];},apply=args.includes('--apply'),cleanup=args.includes('--cleanup');
const workspace=path.resolve(get('--workspace')||'.'),owner=get('--owner'),stream=get('--stream')||'afterhours-stream',media=get('--media')||'afterhours-media';
check(owner&&get('--workspace'),'Usage: run.mjs --workspace PATH --owner OWNER [--apply] [--cleanup]');
check(!cleanup||apply,'Cleanup requires explicitly enabled publication');
const ops=path.join(workspace,'work/afterhours-vault-tool'),outputs=path.join(workspace,'outputs');
if(apply){const marker=await read(path.join(ops,'lite-cutover.json'));check(process.env.AFTERHOURS_LITE_LOCK_HELD==='1'&&marker.enabled===true&&marker.host===os.hostname()&&marker.owner===owner&&marker.stream===stream&&marker.media===media,'Lite cutover not enabled for this specific single-writer host');}
const readScoped=async (name)=>process.env[name+'_FILE']?(await fs.readFile(process.env[name+'_FILE'],'utf8')).trim():process.env[name]||'';
const readToken=await readScoped('AFTERHOURS_GITHUB_READ_TOKEN'),writeToken=await readScoped('AFTERHOURS_GITHUB_PUBLISH_TOKEN');
if(readToken&&apply)check(writeToken,'Scoped publishing token missing');
const token=readToken?'':process.env.AFTERHOURS_GITHUB_TOKEN_FILE?(await fs.readFile(process.env.AFTERHOURS_GITHUB_TOKEN_FILE,'utf8')).trim():process.env.GH_TOKEN||process.env.GITHUB_TOKEN||execFileSync('gh',['auth','token'],{encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim();
const pass=(await fs.readFile(path.join(ops,'private-passphrase'),'utf8')).trimEnd();check(pass,'Private vault passphrase missing');
const api=readToken?new ScopedVaultGitHub({owner,stream,media,overflow:OVERFLOW,readToken,token:writeToken},apply):new GitHub(owner,token);
const progressPath=path.join(outputs,'slskd-progress.json'),progress=await read(progressPath),upgrades=await read(path.join(outputs,'afterhours-lossless-upgrades.json')).catch(()=>({tracks:{}})),audit=await read(path.join(outputs,'music-progress.json')),discovery=await read(path.join(outputs,'afterhours-discovery-imports.json')).catch(()=>({requests:{}}));
const knownAuthorized=new Set(Object.values(discovery.requests||{}).filter(r=>r.status==='authorized_import_queued').map(r=>Number(r.number)));
const aliases=await read(path.join(workspace,'work/slskd/catalogue-aliases.json')).catch(()=>({}));
const remote=await loadRemote(api,{stream,media,overflow:OVERFLOW,pass,write:apply});
const requests=new Map(remote.manifest.requests.map(r=>[Number(r.number),r]));
// Original list and explicitly approved additions only; never enqueue a speculative recommendation.
for(const r of audit.tracks||[]){const n=Number(r.number);if(!Number.isSafeInteger(n)||n<1||requests.has(n))continue;if(n>327&&(!knownAuthorized.has(n)||r.discovery?.licenseBasis!=='user_authorized_soulseek_download_and_private_cloud_storage'))continue;requests.set(n,{number:n,title:r.title,artist:r.artist,versions:r.catalogue_versions?.length?r.catalogue_versions:aliases[n]||[]});}
const updated={...remote.manifest,requests:[...requests.values()].sort((a,b)=>a.number-b.number)};
let candidates=selectCandidates(progress,upgrades,updated);
const root=path.join(workspace,'work/library-audit/private-library');
const safe=[];for(const candidate of candidates){try{const file=await fs.realpath(candidate.row.organized_path);const allowed=await fs.realpath(root);const stat=await fs.lstat(file);if(file.startsWith(allowed+path.sep)&&stat.isFile()&&file===path.resolve(candidate.row.organized_path)&&stat.size===Number(candidate.row.verification.bytes))safe.push({...candidate,file});}catch{}}
console.log(JSON.stringify({mode:apply?'publish':'read-only',verifiedRemoteTracks:remote.manifest.tracks.length,requested:requests.size,remoteCommit:remote.head,encryptedStreamBytes:remote.used,readyLocalCandidates:safe.length,capacityBytes:Math.floor(3.7*1024**3),qualityPolicy:'original FLAC / verified 320 kbps MP3, no transcoding',cloneRequired:false}));
if(!apply)process.exit(0);
const candidate=safe[0]||null;
const playlists=(await read(path.join(outputs,'amazon-playlists.json')).catch(()=>({playlists:remote.manifest.playlists}))).playlists;
const features=(await read(path.join(outputs,'afterhours-music-features.json')).catch(()=>({tracks:{}}))).tracks||{};
const progressBackup={version:1,tracks:Object.fromEntries(Object.entries(progress.tracks||{}).map(([n,r])=>[n,{status:r.status,...(r.verification?.valid&&r.verification?.sha256?{verifiedSha:r.verification.sha256}:{}),...(r.search_completed_at?{lastSearch:r.search_completed_at}:{})}]))};
const progressEntry=remote.trees[stream].get('lite-progress.json');let backupChanged=true;
if(progressEntry){try{const b=JSON.parse((await api.readBlob(stream,progressEntry.sha)).toString()),old=JSON.parse(decrypt(remote.key,Buffer.from(b.ciphertext,'base64'),b.iv,'afterhours-lite-progress-v1'));backupChanged=JSON.stringify(old.tracks)!==JSON.stringify(progressBackup.tracks)||!old.updatedAt;}catch{}}
if(backupChanged)progressBackup.updatedAt=new Date().toISOString();
const desired={...remote.manifest,requests:updated.requests,playlists,tracks:remote.manifest.tracks.map(t=>{const f=features[String(t.requestNumber)];return f&&!f.unmatched?{...t,features:f}:t;})};
const result=candidate?await publishTrack(api,remote,candidate,candidate.file,{requests:updated.requests,playlists},backupChanged?progressBackup:null,features):await publishCatalogue(api,remote,desired,backupChanged?progressBackup:null);
check(result.confirmed,'Remote commit not verified');
const status={state:'synced',updated_at:new Date().toISOString(),uploaded_tracks:result.uploadedTracks,remote_commit:result.commit,encrypted_bytes:remote.used+(result.track?result.track.bytes+16*result.track.parts.length:0),repository:owner+'/'+stream,mode:'lite'};
async function atomic(file,value){const tmp=file+'.lite-tmp';await fs.writeFile(tmp,JSON.stringify(value,null,2),{mode:0o600});await fs.rename(tmp,file);}
await atomic(path.join(outputs,'afterhours-stream-sync-status.json'),status);
const cacheManifest=result.manifest||remote.manifest;const cacheRaw=result.raw||remote.raw;await fs.writeFile(path.join(ops,'lite-index.json.tmp'),cacheRaw,{mode:0o600});await fs.rename(path.join(ops,'lite-index.json.tmp'),path.join(ops,'lite-index.json'));
await atomic(path.join(ops,'lite-catalogue-state.json'),{version:1,streamUsedBytes:status.encrypted_bytes,tracks:cacheManifest.tracks.filter(t=>t.parts.some(p=>p.repo===stream))});
console.log(JSON.stringify({published:result.track?1:0,quality:result.track?.quality||null,total:result.uploadedTracks,commit:result.commit,sourceRetained:true}));
// Optional cleanup only for this exact source after the published decrypted hash was verified.
if(cleanup){
 let cleanupRow=candidate?.row,cleanupTrack=result.track,cleanupNumber=candidate?.number;
 if(!cleanupTrack){
  const current=await loadRemote(api,{stream,media,overflow:OVERFLOW,pass});const published=new Map(current.manifest.tracks.map(t=>[Number(t.requestNumber),t]));
  for(const rows of [upgrades.tracks||{},progress.tracks||{}]){for(const [n,row] of Object.entries(rows)){const t=published.get(Number(n));if(row.status!=='verified_local'||!row.verification?.valid||!t||t.sha256!==row.verification.sha256||t.bytes!==Number(row.verification.bytes))continue;
    const roots=[root,path.join(workspace,'work/slskd/downloads')];let exists=false;for(const file of [row.organized_path,row.verification.path]){if(typeof file!=='string')continue;try{const real=await fs.realpath(file);if(real===path.resolve(file)&&roots.some(r=>real.startsWith(r+path.sep))&&(await fs.stat(real)).size===t.bytes){exists=true;break}}catch{}}
    if(exists){await verifyPublishedTrack(api,current,t);cleanupRow=row;cleanupTrack=t;cleanupNumber=Number(n);break;}}
   if(cleanupTrack)break;}
 }
 if(cleanupTrack&&cleanupRow){
 const ledgerPath=path.join(outputs,'afterhours-cleanup-ledger.json'),ledger=await read(ledgerPath).catch(()=>({version:1,verified:{},deleted:[],totalFreed:0})),roots=[await fs.realpath(root),await fs.realpath(path.join(workspace,'work/slskd/downloads')).catch(()=>null)].filter(Boolean);let cleaned=0,bytesFreed=0;
 const paths=[cleanupRow.organized_path,cleanupRow.verification.path].filter(p=>typeof p==='string');
 for(const file of new Set(paths.map(p=>path.resolve(p)))){try{const real=await fs.realpath(file),stat=await fs.lstat(file);if(real!==file||!stat.isFile()||stat.isSymbolicLink()||!roots.some(r=>real.startsWith(r+path.sep)))continue;const source=await hashFile(file);if(source.sha256!==cleanupTrack.sha256||source.bytes!==cleanupTrack.bytes)continue;check(await api.head(stream)===result.commit,'Remote commit changed; retain source');await fs.unlink(file);ledger.deleted.push({requestNumber:cleanupNumber,file:path.relative(workspace,file),sourceSha:source.sha256,cloudSha:cleanupTrack.sha256,cloudQuality:cleanupTrack.quality,bytes:source.bytes,verifiedAt:new Date().toISOString(),remoteCommit:result.commit});ledger.totalFreed=(ledger.totalFreed||0)+source.bytes;cleaned++;bytesFreed+=source.bytes;await atomic(ledgerPath,ledger);}catch(e){console.warn('Unverified or inaccessible source retained; cleanup deferred');}}
 console.log(JSON.stringify({cleaned,bytesFreed}));
 }
}
