// "Inhale" a YouTube link: the owner pastes a video, confirms what it is, and its audio track is
// saved privately as AAC in the encrypted vault. Owner-initiated only; one video, no playlists,
// no cookies, proxies or bot-check workarounds. If YouTube refuses the server, the job fails honestly.
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import fs from 'node:fs/promises';
import path from 'node:path';
import {hashFile} from '../ops-lite/publisher.mjs';

const exec=promisify(execFile);
const check=(v,m)=>{if(!v)throw Error(m);};
const ID=/^[A-Za-z0-9_-]{11}$/;
const HOSTS=new Set(['youtube.com','www.youtube.com','m.youtube.com','music.youtube.com','youtu.be','www.youtu.be']);
export const YT_BASIS='user_authorized_youtube_audio_and_private_storage';
const MAX_BYTES=100*1024*1024;

// Accepts watch, youtu.be, shorts, live, embed and music.youtube.com links. Returns the 11-char video id.
export function youtubeId(value){
 let u;try{u=new URL(String(value||'').trim());}catch{throw Error('YouTube link is not valid');}
 check((u.protocol==='https:'||u.protocol==='http:')&&HOSTS.has(u.hostname.toLowerCase()),'YouTube link is not valid');
 let id=null;
 if(u.hostname.toLowerCase().endsWith('youtu.be'))id=u.pathname.split('/')[1];
 else if(u.pathname==='/watch')id=u.searchParams.get('v');
 else{const m=u.pathname.match(/^\/(?:shorts|live|embed|v)\/([^/?#]+)/);id=m?.[1];}
 check(ID.test(id||''),'YouTube link is not valid');
 return id;
}
const watchURL=id=>'https://www.youtube.com/watch?v='+id;
const clip=(s,n=200)=>String(s||'').replace(/\s+/g,' ').trim().slice(0,n);
// Strip the usual upload noise so the guess is close to the real song name.
const tidy=s=>clip(String(s||'').replace(/\s*[\[(](?:official\s*(?:music\s*)?(?:video|audio|visuali[sz]er|lyric(?:s)?\s*video)|lyrics?|audio|hd|hq|4k|mv|m\/v|video\s*oficial)[\])]/ig,'').replace(/\s*\|\s*.*$/,''));

// Best guess at title/artist/album from yt-dlp's JSON. YouTube Music uploads carry real track tags.
export function guessMeta(info){
 const channel=clip(String(info.channel||info.uploader||'').replace(/\s*-\s*Topic$/i,'').replace(/VEVO$/i,''));
 let title=clip(info.track),artist=clip(String(info.artist||info.creator||'').split(/,\s*/)[0]);
 if(!title){const t=tidy(info.title),m=t.match(/^(.+?)\s+[-–—]\s+(.+)$/);if(m){artist=artist||clip(m[1]);title=clip(m[2]);}else title=t;}
 if(!artist)artist=channel;
 return {videoId:info.id,title:title||'Untitled',artist:artist||'Unknown artist',album:clip(info.album)||'YouTube',duration:Math.round(Number(info.duration)||0),channel,videoTitle:clip(info.title),thumbnail:'https://i.ytimg.com/vi/'+info.id+'/hqdefault.jpg'};
}
const ytdlpArgs=['--no-playlist','--no-warnings','--no-progress','--ignore-config','--no-cache-dir','--js-runtimes','node','--socket-timeout','20'];
function ytError(e){
 const s=String(e?.stderr||e?.message||'');
 if(/sign in to confirm|not a bot/i.test(s))return Error('YouTube blocked the cloud server (bot check). Try again later.');
 if(/private video|members-only|age|confirm your age/i.test(s))return Error('YouTube video is private, members-only or age-restricted');
 if(/unavailable|removed|not available|does not exist/i.test(s))return Error('YouTube video is unavailable');
 if(/max-filesize|File is larger/i.test(s))return Error('YouTube audio exceeds the size cap');
 return Error('YouTube download failed');
}
export async function probeYouTube(id,{binary='yt-dlp'}={}){
 check(ID.test(id),'YouTube link is not valid');
 let out;try{out=(await exec(binary,[...ytdlpArgs,'-J','--',watchURL(id)],{timeout:60000,maxBuffer:16*1024*1024})).stdout;}catch(e){throw ytError(e);}
 const info=JSON.parse(out);check(info.id===id,'YouTube video is unavailable');
 check(!info.is_live,'YouTube live streams cannot be inhaled');
 const d=Number(info.duration);check(Number.isFinite(d)&&d>=15&&d<=7200,'YouTube video must be between 15 seconds and 2 hours');
 return guessMeta(info);
}

// Download the AAC audio track (YouTube itag 140, ~128 kbps), remux it to a clean faststart .m4a
// carrying the confirmed tags, fully decode it, and return a publisher candidate.
export async function inhaleYouTube({request,tmp,stage,binary='yt-dlp'}){
 const yt=request.youtube;check(yt&&ID.test(yt.videoId),'Recording must be in the approved exact-request catalogue');
 const v=request.versions[0],raw=path.join(tmp,'yt-source.m4a'),file=path.join(tmp,'yt-audio.m4a');
 stage('downloading from YouTube');
 try{await exec(binary,[...ytdlpArgs,'-f','140/bestaudio[ext=m4a][acodec^=mp4a]','--max-filesize',String(MAX_BYTES),'-o',raw,'--',watchURL(yt.videoId)],{timeout:300000,maxBuffer:4*1024*1024});}catch(e){throw ytError(e);}
 const st=await fs.stat(raw).catch(()=>null);check(st&&st.size>0&&st.size<=MAX_BYTES,'YouTube download failed');
 stage('checking YouTube audio');
 await exec('ffmpeg',['-nostdin','-v','error','-i',raw,'-map','0:a:0','-c','copy','-map_metadata','-1','-metadata','title='+v.title,'-metadata','artist='+v.artist,'-metadata','album='+v.album,'-movflags','+faststart','-f','mp4',file],{timeout:90000,maxBuffer:1024*1024});
 await fs.unlink(raw).catch(()=>{});
 const {stdout}=await exec('ffprobe',['-v','error','-show_entries','format=duration,bit_rate:stream=codec_name,codec_type,bit_rate','-of','json',file],{timeout:15000,maxBuffer:1024*1024});
 const p=JSON.parse(stdout),streams=(p.streams||[]).filter(x=>x.codec_type==='audio');check(streams.length===1&&streams[0].codec_name==='aac','YouTube audio was not AAC');
 const duration=Number(p.format?.duration);check(Number.isFinite(duration)&&Math.abs(duration-Number(v.duration))<=3,'YouTube audio length differs from the video');
 await exec('ffmpeg',['-nostdin','-threads','1','-v','error','-xerror','-i',file,'-map','0:a:0','-f','null','-'],{timeout:90000,maxBuffer:1024*1024});
 const h=await hashFile(file);
 const verification={codec:'aac',source:'youtube',videoId:yt.videoId,audio_bitrate:Number(streams[0].bit_rate||p.format?.bit_rate||0),duration,title:v.title,artist:v.artist,album:v.album,valid:true,...h};
 const candidate={number:Number(request.number),quality:'YT AAC',mime:'audio/mp4',row:{status:'verified_local',verification,catalogue_match:{title:v.title,artist:v.artist,album:v.album,duration:Number(v.duration),matchType:'youtube'}}};
 return {file,bytes:h.bytes,sha:h.sha256,candidate};
}
