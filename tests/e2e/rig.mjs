// Test rig: the real app in real Chromium, against an in-memory encrypted vault served by a stand-in for the GitHub API.
// Audio is synthetic (ffmpeg noise + tones). No real library, account or network is touched.
import http from 'node:http';
import https from 'node:https';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {encrypt,vaultKey,sealManifest} from '../../ops-lite/publisher.mjs';
export const REPO=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const MiB=1048576,sleep=ms=>new Promise(r=>setTimeout(r,ms));
export const PASS='synthetic-test-passphrase',TOKEN='github_pat_synthetic_test_only';

export function buildVault({long=14,short=6,longSeconds=60,shortSeconds=8,filler=0,coded=0,codedSeconds=120,edit=null,statsSync=null,sung=0,shaped=0,voiced=0,voicedSeconds=60}={}){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'ah-rig-')),files=new Map(),tracks=[];
 const header={version:1,kdf:'PBKDF2-SHA256',iterations:600000,salt:randomBytes(16).toString('base64')},key=vaultKey(PASS,header);
 // Coded songs say what second you are hearing: the pitch is 1000 + 20*t Hz. The noise under it changes loudness a lot, so
 // the FLAC bitrate varies like real music (a steady bitrate hides players that guess a position from the file size).
 const add=(title,seconds,i,code)=>{
  const f=path.join(dir,i+'.flac');if(code)execFileSync('ffmpeg',['-v','error','-f','lavfi','-i',`aevalsrc='0.35*sin(2*PI*(1000*t+10*t*t))':d=${seconds}:s=44100`,'-f','lavfi','-i',`anoisesrc=d=${seconds}:c=white:a=0.5:r=44100:seed=${i+1}`,'-filter_complex',`[1]volume='if(lt(t,${seconds*.3}),0.0005,if(lt(t,${seconds*.6}),0.4,0.02))':eval=frame[n];[0][n]amix=2:normalize=0,aformat=channel_layouts=stereo`,'-sample_fmt','s16',f]);
  else execFileSync('ffmpeg',['-v','error','-f','lavfi','-i',`anoisesrc=d=${seconds}:c=pink:a=0.2:seed=${i+1}:r=44100`,'-f','lavfi','-i',`sine=f=${220+i*20}:d=${seconds}:r=44100`,'-filter_complex','[0][1]amix=2,aformat=channel_layouts=stereo','-sample_fmt','s16',f]);
  const b=fs.readFileSync(f),id=randomBytes(16).toString('hex'),parts=[];let o=0,n=0;
  while(o<b.length){const s=Math.min(n?4*MiB:512*1024,b.length-o),{iv,data}=encrypt(key,b.subarray(o,o+s),id+':'+n),file=id+'-'+n+'.bin';files.set(file,data);parts.push({file,iv,bytes:s,repo:'afterhours-stream'});o+=s;n++;}
  tracks.push({id,title,artist:'Artist '+(i%5),album:'Album '+(i%4),duration:seconds,quality:'FLAC',mime:'audio/flac',bytes:b.length,parts});
 };
 // Shaped songs: quiet for the first half, loud for the second.
 for(let i=0;i<shaped;i++){const f=path.join(dir,'w'+i+'.flac');execFileSync('ffmpeg',['-v','error','-f','lavfi','-i',`sine=f=${330+i*40}:d=${longSeconds}:r=44100`,'-af',`volume='if(lt(t,${longSeconds/2}),0.2,6)':eval=frame`,f]);
  const b=fs.readFileSync(f),id=randomBytes(16).toString('hex'),{iv,data}=encrypt(key,b,id+':0'),file=id+'-0.bin';files.set(file,data);tracks.push({id,title:'Shaped '+i,artist:'Shaper',album:'Shaped',duration:longSeconds,quality:'FLAC',mime:'audio/flac',bytes:b.length,parts:[{file,iv,bytes:b.length,repo:'afterhours-stream'}]});}
 for(let i=0;i<long;i++)add('Long '+String(i).padStart(2,'0'),longSeconds,i);
 for(let i=0;i<short;i++)add('Short '+String(i).padStart(2,'0'),shortSeconds,long+i);
 for(let i=0;i<coded;i++)add('Coded '+i,codedSeconds,long+short+i,true);
 // Sung songs: a "voice" of 440 Hz in the middle, 620 Hz on the left, 930 Hz on the right.
 for(let i=0;i<sung;i++){const f=path.join(dir,'s'+i+'.flac');execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','aevalsrc=.25*sin(2*PI*440*t)+.2*sin(2*PI*620*t)|.25*sin(2*PI*440*t)+.2*sin(2*PI*930*t):d=30:s=44100','-sample_fmt','s16',f]);
  const b=fs.readFileSync(f),id=randomBytes(16).toString('hex'),{iv,data}=encrypt(key,b,id+':0'),file=id+'-0.bin';files.set(file,data);tracks.push({id,title:'Sung '+i,artist:'Singer',album:'Sung',duration:30,quality:'FLAC',mime:'audio/flac',bytes:b.length,parts:[{file,iv,bytes:b.length,repo:'afterhours-stream'}]});}
 // Voiced songs, on a Mac: a spoken voice in the middle, wide echoes of it, and a band whose drums and bass are in the middle too.
 // truth: the voice and the band on their own, to measure what a vocal remover leaves of each.
 const truth={};if(voiced){execFileSync('say',['-v','Samantha','-o',path.join(dir,'say.aiff'),'Walking by the river when the summer sun was high. Sing it back to me tonight, sing it back to me. I remember every word you said, every light along the shore.']);
  const pcm=(f,...a)=>{execFileSync('ffmpeg',['-v','error','-y',...a,'-t',String(voicedSeconds),'-ar','44100','-ac','2','-c:a','pcm_f32le',f])},v=path.join(dir,'v.wav'),b=path.join(dir,'b.wav');
  pcm(v,'-stream_loop','30','-i',path.join(dir,'say.aiff'),'-af','aresample=44100,pan=stereo|c0=c0|c1=c0,volume=1.2');
  const beat=x=>`mod(t\\,${x})`,band=(f,g)=>`.16*sin(2*PI*55*t)+.3*sin(2*PI*50*t+6*exp(-30*${beat(.5)}))*exp(-9*${beat(.5)})+.25*(random(0)-.5)*exp(-18*mod(t+.25\\,.5))+.07*sin(2*PI*${f}*t)+.05*sin(2*PI*${g}*t)`;
  pcm(b,'-f','lavfi','-i',`aevalsrc=exprs=${band(220,330)}|${band(277,440)}:s=44100`);const raw=f=>{const d=execFileSync('ffmpeg',['-v','error','-i',f,'-f','f32le','-'],{maxBuffer:1e9});return new Float32Array(d.buffer.slice(d.byteOffset,d.byteOffset+d.length))};truth.voice=raw(v);truth.band=raw(b);
  for(let i=0;i<voiced;i++){const f=path.join(dir,'m'+i+'.flac');execFileSync('ffmpeg',['-v','error','-i',v,'-i',b,'-filter_complex','[0][1]amix=2:normalize=0','-metadata','n='+i,'-sample_fmt','s16',f]);const d=fs.readFileSync(f),id=randomBytes(16).toString('hex'),{iv,data}=encrypt(key,d,id+':0'),file=id+'-0.bin';files.set(file,data);tracks.push({id,title:'Voiced '+i,artist:'Speaker',album:'Voiced',duration:voicedSeconds,quality:'FLAC',mime:'audio/flac',bytes:d.length,parts:[{file,iv,bytes:d.length,repo:'afterhours-stream'}]})}}
 for(let i=0;i<filler;i++){const id=randomBytes(16).toString('hex');tracks.push({id,title:'Filler '+i,artist:'Artist '+(i%400),album:'Album '+(i%900),duration:200,quality:'FLAC',mime:'audio/flac',bytes:100,parts:[{file:id+'-0.bin',iv:'AAAAAAAAAAAAAAAA',bytes:100,repo:'afterhours-stream'}]});}
 if(edit)tracks.forEach(edit);
 files.set('vault-index.json',sealManifest(header,key,{tracks,requests:[],playlists:[],...(statsSync?{statsSync}:{})}));fs.rmSync(dir,{recursive:true});
 return {files,tracks,truth};
}
// How much of the voice and of the band of a Voiced song is still in a WAV copy of it, in dB (0: all of it).
export function remains(vault,b,a=2,z=56){
 const o=new Int16Array(b.buffer.slice(b.byteOffset+44,b.byteOffset+b.length)),{voice:v,band:m}=vault.truth,B=8192;
 let vk=0,vv=0,bk=0,bb=0;for(let q=88200*a;q+B<=88200*z;q+=B){let x=0,y=0,c=0,ox=0,oy=0;for(let i=q;i<q+B;i++){const w=o[i]/32767;x+=v[i]*v[i];y+=m[i]*m[i];c+=v[i]*m[i];ox+=w*v[i];oy+=w*m[i]}const D=x*y-c*c;if(D<1e-6)continue;vk+=((ox*y-oy*c)/D)**2*x;vv+=x;bk+=((oy*x-ox*c)/D)**2*y;bb+=y}
 const d=x=>+(10*Math.log10(x)).toFixed(1);return {voice:d(vk/vv),band:d(bk/bb),seconds:o.length/88200}}
export async function startRig({root=REPO,vault,net={}}){
 const cond={ttfb:1100,mbps:40,offline:false,failNext:0,cutAfter:0,...net},log=[];
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'ah-cert-'));execFileSync('openssl',['req','-x509','-newkey','rsa:2048','-nodes','-days','2','-keyout',tmp+'/k','-out',tmp+'/c','-subj','/CN=api.github.com'],{stdio:'ignore'});
 const cors={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Max-Age':'600'};
 const api=https.createServer({key:fs.readFileSync(tmp+'/k'),cert:fs.readFileSync(tmp+'/c')},async(req,res)=>{
  if(req.method==='OPTIONS'){res.writeHead(204,cors);return res.end();}
  const u=new URL(req.url,'https://x'),file=u.pathname.split('/').pop(),body=u.pathname.includes('/afterhours-stream/')?vault.files.get(file):null,rec={file,at:Date.now(),sent:0,aborted:false};
  if(cond.offline){req.socket.destroy();return;}
  log.push(rec);res.setMaxListeners(0);res.on('close',()=>{rec.aborted=!res.writableFinished;});
  await sleep(cond.ttfb);
  if(cond.failNext>0){cond.failNext--;rec.failed=true;res.writeHead(502,cors);return res.end();}
  if(!body){res.writeHead(404,cors);return res.end();}
  res.writeHead(200,{...cors,'Content-Type':'application/octet-stream','Content-Length':body.length});
  const step=64*1024,t0=Date.now();
  for(let o=0;o<body.length&&!res.destroyed;o+=step){
   if(cond.offline||cond.cutAfter&&o>=cond.cutAfter){cond.cutAfter=0;res.destroy();return;}
   if(!res.write(body.subarray(o,o+step)))await new Promise(r=>{res.once('drain',r);res.once('close',r);});rec.sent=Math.min(body.length,o+step);
   const due=(o+step)*8/(cond.mbps*1e6)*1000-(Date.now()-t0);if(due>4)await sleep(due);
  }
  res.end();
 });
 const types={'.js':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json','.wasm':'application/wasm','.wav':'audio/wav','.png':'image/png','.webmanifest':'application/manifest+json'};
 const site=http.createServer((req,res)=>{let p=decodeURIComponent(new URL(req.url,'http://x').pathname);if(p==='/')p='/index.html';if(cond.siteDown){req.socket.destroy();return;}const f=path.join(root,p);if(!f.startsWith(root)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){res.writeHead(404);return res.end();}const d=fs.readFileSync(f),h={'Content-Type':types[path.extname(f)]||'application/octet-stream','Cache-Control':'no-cache','Accept-Ranges':'bytes'},m=/^bytes=(\d+)-(\d*)$/.exec(req.headers.range||''); // parts of a file, like GitHub Pages: without them the browser cannot seek
  const from=m?+m[1]:0,to=m&&m[2]?Math.min(+m[2],d.length-1):d.length-1;if(m&&from>=d.length){res.writeHead(416,{'Content-Range':'bytes */'+d.length});return res.end();}
  res.writeHead(m?206:200,{...h,'Content-Length':to-from+1,...(m?{'Content-Range':`bytes ${from}-${to}/${d.length}`}:{})});res.end(req.method==='HEAD'?undefined:d.subarray(from,to+1));});
 await new Promise(r=>api.listen(0,'127.0.0.1',r));await new Promise(r=>site.listen(0,'127.0.0.1',r));
 fs.rmSync(tmp,{recursive:true});
 return {cond,log,url:'http://localhost:'+site.address().port+'/',apiPort:api.address().port,stop(){api.closeAllConnections();site.closeAllConnections();api.close();site.close();}};
}
export async function launch(rig,{profile,context}={}){
 const {chromium}=await import('playwright');
 const args=['--host-resolver-rules=MAP api.github.com 127.0.0.1:'+rig.apiPort+', MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1','--ignore-certificate-errors','--autoplay-policy=no-user-gesture-required','--mute-audio'];
 // Use Playwright's own Chromium, or the newest one already installed.
 let executablePath=chromium.executablePath();
 // CHROMIUM=1248 picks an installed version: browsers change under us, and a fault can belong to one of them.
 if(process.env.CHROMIUM)executablePath=executablePath.replace(/chromium-\d+/,'chromium-'+process.env.CHROMIUM);
 if(!fs.existsSync(executablePath)){const base=path.resolve(executablePath.split(/chromium-\d+/)[0]),tail=executablePath.split(/chromium-\d+\//)[1];executablePath=fs.readdirSync(base).filter(d=>/^chromium-\d+$/.test(d)).sort((a,b)=>b.slice(9)-a.slice(9)).map(d=>path.join(base,d,tail)).find(f=>fs.existsSync(f));if(!executablePath)throw Error('Run: npx playwright install chromium');}
 const dir=profile||fs.mkdtempSync(path.join(os.tmpdir(),'ah-prof-'));
 const ctx=await chromium.launchPersistentContext(dir,{headless:true,executablePath,args,ignoreHTTPSErrors:true,viewport:{width:1280,height:860},...context});
 return {ctx,dir,async close(){await ctx.close();if(!profile)fs.rmSync(dir,{recursive:true,force:true});}};
}
export async function open(ctx,rig,{unlock=true}={}){
 const page=ctx.pages()[0]?.url()==='about:blank'?ctx.pages()[0]:await ctx.newPage();page.errors=[];page.on('pageerror',e=>page.errors.push(String(e.stack||e).split('\n').slice(0,3).join(' ')));
 const t0=Date.now(),open=new Set();page.on('request',r=>open.add(r));for(const e of ['requestfinished','requestfailed'])page.on(e,r=>open.delete(r));
 await page.goto(rig.url,{waitUntil:'load'}).catch(e=>{throw Error(String(e.message).split('\n')[0]+' still loading: '+[...open].map(r=>r.url().slice(-60)).join(', '))});
 if(unlock){await page.waitForSelector('#vaultDialog[open]');await page.evaluate(([p,t])=>{vaultPassword.value=p;vaultGitHubToken.value=t;vaultForm.requestSubmit()},[PASS,TOKEN]);}
 await page.waitForFunction(()=>tracks.some(t=>t.vault),null,{timeout:30000});page.libraryMs=Date.now()-t0;
 await page.evaluate(()=>{
  // Sound is "started" when the media clock really moves on the requested song.
  window.T={
   byTitle:s=>tracks.find(t=>t.title===s),
   async until(f,ms=20000){const t=performance.now();while(!f()){if(performance.now()-t>ms)throw Error('timed out: '+f);await new Promise(r=>setTimeout(r,2))}return performance.now()-t},
   async start(id,act){const t=performance.now();act();await T.until(()=>current?.id===id&&!audio.paused&&audio.readyState>=3&&audio.currentTime>0&&!audio.seeking);return performance.now()-t}};
  settings.autoNext=true;settings.volume=audio.volume=.5});
 return page;
}
export const stats=v=>{const s=v.slice().sort((a,b)=>a-b),q=p=>Math.round(s[Math.min(s.length-1,Math.ceil(p*s.length)-1)]);return {n:s.length,p50:q(.5),p95:q(.95),p99:q(.99),max:Math.round(s.at(-1))};};
export {sleep};
