// YouTube inhale: link parsing, metadata guess, route → register → queue → publish (mocked), and the
// real ffmpeg/ffprobe checks against a fake yt-dlp that writes a synthetic AAC file. No network.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {createServer} from '../ops-render/server.mjs';
import {youtubeId,guessMeta,inhaleYouTube,YT_BASIS} from '../ops-render/youtube.mjs';
import {qualityFor} from '../ops-lite/publisher.mjs';

// --- link parsing
for(const u of ['https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=10','https://youtu.be/dQw4w9WgXcQ?si=abc','https://music.youtube.com/watch?v=dQw4w9WgXcQ&list=RD','https://youtube.com/shorts/dQw4w9WgXcQ','https://m.youtube.com/watch?v=dQw4w9WgXcQ'])assert.equal(youtubeId(u),'dQw4w9WgXcQ',u);
for(const u of ['https://evil.example/watch?v=dQw4w9WgXcQ','https://www.youtube.com/playlist?list=PL1','not a url','https://youtube.com.evil.example/watch?v=dQw4w9WgXcQ','https://www.youtube.com/watch?v=short'])assert.throws(()=>youtubeId(u),/not valid/,u);
// --- metadata guess
let g=guessMeta({id:'dQw4w9WgXcQ',title:'Rick Astley - Never Gonna Give You Up (Official Music Video)',channel:'Rick Astley',duration:212.4});
assert.deepEqual([g.title,g.artist,g.album,g.duration],['Never Gonna Give You Up','Rick Astley','YouTube',212]);
g=guessMeta({id:'dQw4w9WgXcQ',title:'whatever',track:'Song',artist:'Band, Guest',album:'LP',channel:'Band - Topic',duration:100});
assert.deepEqual([g.title,g.artist,g.album],['Song','Band','LP']);
g=guessMeta({id:'dQw4w9WgXcQ',title:'Midnight Drive [Lyrics]',uploader:'SomeArtistVEVO',duration:100});
assert.deepEqual([g.title,g.artist],['Midnight Drive','SomeArtist']);
// --- publisher accepts YouTube AAC only when tagged as YouTube
assert.deepEqual(qualityFor({codec:'aac',source:'youtube'}),{quality:'YT AAC',mime:'audio/mp4'});
assert.equal(qualityFor({codec:'aac'}),null);

// --- route: preview, register, queue, publish
let state={tracks:[],requests:[{number:1,title:'Old',artist:'A',versions:[{title:'Old',artist:'A',album:'X',duration:100}]}],playlists:[]},head='h0',commits=0,inhaled=[],release;
const gate=new Promise(r=>release=r);
const meta={videoId:'dQw4w9WgXcQ',title:'Guess',artist:'Guesser',album:'YouTube',duration:212,channel:'c',videoTitle:'v',thumbnail:'t'};
const server=createServer({
 config:()=>({bearer:'k',owner:'o',stream:'s',media:'m',token:'t',readToken:'r',pass:'p',enabled:true,soulseekPeers:new Set(),allowed:new Set()}),
 makeApi:()=>({}),
 loadRemote:async()=>({manifest:structuredClone(state),head,key:Buffer.alloc(32)}),
 publishCatalogue:async(_a,remote,next)=>{assert.equal(remote.head,head);state=next;head='h'+(++commits);return {confirmed:true,commit:head};},
 publishTrack:async(_a,remote,c)=>{state={...state,tracks:[...state.tracks,{requestNumber:c.number,quality:c.quality}]};head='h'+(++commits);return {confirmed:true,commit:head,track:{quality:c.quality,bytes:10},uploadedTracks:state.tracks.length};},
 probeYouTube:async id=>{if(id==='blockedbloc')throw Error('YouTube blocked the cloud server (bot check). Try again later.');return {...meta,videoId:id};},
 inhaleYouTube:async({request,stage})=>{inhaled.push(request.number);stage('downloading from YouTube');await gate;return {file:'/dev/null',bytes:10,sha:'x',candidate:{number:request.number,quality:'YT AAC',row:{verification:{bytes:10}}}};},
 runSoulseekPilot:async()=>{throw Error('Soulseek must not be used for YouTube requests');}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port;
const post=(body,auth='Bearer k')=>fetch(url+'/v1/youtube',{method:'POST',headers:{Authorization:auth,'Content-Type':'application/json'},body:JSON.stringify(body)});
const link='https://youtu.be/dQw4w9WgXcQ',ok={url:link,title:'Never Gonna Give You Up',artist:'Rick Astley',album:'Whenever You Need Somebody',licenseConfirmed:true,licenseBasis:YT_BASIS};
assert.equal((await post({url:link,preview:true},'Bearer bad')).status,401);
let r=await post({url:link,preview:true});let j=await r.json();assert.equal(r.status,200);assert.equal(j.title,'Guess');assert.equal(j.licenseBasis,YT_BASIS);assert.equal(state.requests.length,1,'preview writes nothing');
r=await post({url:'https://youtu.be/blockedbloc',preview:true});assert.equal(r.status,422);assert.match((await r.json()).error,/bot check/);
assert.equal((await post({...ok,licenseConfirmed:false})).status,422);
assert.equal((await post({...ok,url:'https://evil.example/x'})).status,422);
r=await post(ok);j=await r.json();assert.equal(r.status,202);assert.equal(j.requestNumber,2);assert.equal(j.duration,212);
const reg=state.requests.find(x=>x.number===2);assert.equal(reg.youtube.videoId,'dQw4w9WgXcQ');assert.equal(reg.youtube.autoDownload,true);assert.equal(reg.versions[0].album,'Whenever You Need Somebody');assert.equal(reg.versions[0].duration,212);
assert.ok(state.playlists.find(p=>p.id==='afterhours-youtube').tracks.length===1);
await new Promise(r=>setTimeout(r,50));assert.deepEqual(inhaled,[2]);
r=await post(ok);assert.equal((await r.json()).requestNumber,2,'same video is not duplicated');
release();for(let i=0;i<50&&!state.tracks.length;i++)await new Promise(r=>setTimeout(r,20));
assert.deepEqual(state.tracks,[{requestNumber:2,quality:'YT AAC'}]);
r=await post(ok);assert.equal((await r.json()).status,'in_library');
server.close();

// --- real audio checks with a fake yt-dlp (writes a synthetic 20 s AAC tone where -o points)
const tmp=await fs.mkdtemp(path.join(os.tmpdir(),'ah-yt-test-')),bin=path.join(tmp,'fake-yt-dlp');
await fs.writeFile(bin,'#!/bin/sh\nout=""\nwhile [ $# -gt 0 ]; do if [ "$1" = "-o" ]; then out="$2"; fi; shift; done\nexec ffmpeg -nostdin -v error -f lavfi -i sine=frequency=440:duration=20 -c:a aac -b:a 128k -f mp4 "$out"\n',{mode:0o755});
const request={number:7,title:'Tone',artist:'Synth',versions:[{title:'Tone',artist:'Synth',album:'Tests',duration:20}],youtube:{videoId:'dQw4w9WgXcQ'}};
const stages=[];const out=await inhaleYouTube({request,tmp,stage:s=>stages.push(s),binary:bin});
assert.equal(out.candidate.quality,'YT AAC');assert.equal(out.candidate.row.verification.source,'youtube');assert.equal(out.candidate.row.verification.bytes,out.bytes);
assert.deepEqual(qualityFor(out.candidate.row.verification),{quality:'YT AAC',mime:'audio/mp4'});
const tags=JSON.parse(execFileSync('ffprobe',['-v','error','-show_entries','format_tags=title,artist,album','-of','json',out.file])).format.tags;
assert.deepEqual([tags.title,tags.artist,tags.album],['Tone','Synth','Tests']);
await assert.rejects(inhaleYouTube({request:{...request,versions:[{...request.versions[0],duration:200}]},tmp:await fs.mkdtemp(path.join(tmp,'b')),stage:()=>{},binary:bin}),/length differs/);
await fs.rm(tmp,{recursive:true,force:true});
console.log('render-youtube: ok');
// --- an Opus-only download is converted to AAC; yt-dlp errors are surfaced, not hidden
{
 const t2=await fs.mkdtemp(path.join(os.tmpdir(),'ah-yt-test2-')),opus=path.join(t2,'fake-opus'),bad=path.join(t2,'fake-bad');
 await fs.writeFile(opus,'#!/bin/sh\nout=""\nwhile [ $# -gt 0 ]; do if [ "$1" = "-o" ]; then out="$2"; fi; shift; done\nexec ffmpeg -nostdin -v error -f lavfi -i sine=frequency=330:duration=20 -c:a libopus -b:a 128k -f webm "$out"\n',{mode:0o755});
 await fs.writeFile(bad,'#!/bin/sh\necho "ERROR: [youtube] abc: Requested format is not available" >&2\nexit 1\n',{mode:0o755});
 const req={number:8,title:'Opus',artist:'Synth',versions:[{title:'Opus',artist:'Synth',album:'Tests',duration:20}],youtube:{videoId:'dQw4w9WgXcQ'}};
 const o=await inhaleYouTube({request:req,tmp:t2,stage:()=>{},binary:opus});assert.equal(o.candidate.row.verification.codec,'aac');
 const err=console.error;console.error=()=>{};
 try{await assert.rejects(inhaleYouTube({request:req,tmp:await fs.mkdtemp(path.join(t2,'c')),stage:()=>{},binary:bad}),/YouTube download failed: \[youtube\] abc: Requested format is not available/);
  await assert.rejects(inhaleYouTube({request:req,tmp:await fs.mkdtemp(path.join(t2,'d')),stage:()=>{},binary:path.join(t2,'missing')}),/not installed/);}
 finally{console.error=err;}
 await fs.rm(t2,{recursive:true,force:true});
 console.log('render-youtube: opus fallback + error surfacing ok');
}
