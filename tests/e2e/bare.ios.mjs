// Control for continuity.ios.mjs: the same measuring tool on a page without any Afterhours code. If the sound falls behind the
// clock here too, the player of iOS or the tool does it, not the app. Usage: PORT=8911 [SECS=70] [QUIET=minutes first] [REPEATS=minutes: look for repeated sound instead] node tests/e2e/bare.ios.mjs,
// open the address in a freshly started Safari and tap once. Silent, like every other check.
import fs from 'node:fs';import http from 'node:http';import os from 'node:os';import path from 'node:path';import {execFileSync} from 'node:child_process';import {fileURLToPath} from 'node:url';import {createRequire} from 'node:module';
const HE=fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)),'heard.js')),PORT=+process.env.PORT||8911,SECS=+process.env.SECS||70,f=path.join(os.tmpdir(),'bare-tone-'+process.pid+'.flac');
execFileSync('ffmpeg',['-y','-v','error','-f','lavfi','-i',"aevalsrc='0.35*sin(2*PI*(1000*t+10*t*t))':d=120:s=44100",'-af','aformat=channel_layouts=stereo','-sample_fmt','s16',f]);
// wrapped the way the app does it, so that only the page differs
const F=createRequire(import.meta.url)('../../flac-index.js'),raw=fs.readFileSync(f),scan=F.scanner();fs.unlinkSync(f);scan.push(new Uint8Array(raw));const tone=Buffer.from(await F.wrap([raw],scan.done()).arrayBuffer());
const script=`const H=Heard;let blob;fetch('/tone.mp4').then(r=>r.arrayBuffer()).then(x=>{blob=new Blob([x],{type:'audio/mp4'});b.textContent='Start checks'});
b.onclick=async()=>{if(!blob)return;b.remove();try{H.attach(a);a.src=URL.createObjectURL(blob);await a.play();await H.sleep(1500);await H.say('state '+[a.currentTime.toFixed(2),a.paused,a.duration,H.read()].join(' '));
 const look=performance.now()+${+process.env.REPEATS||0}*6e4;let c={checks:0,repeats:0,off:0,gapMax:0};while(performance.now()<look){if(a.currentTime>95)a.currentTime=1;H.start(a);await H.sleep(9000);const q=H.continuity(H.stop()),e=await H.error(a).catch(()=>null);c.checks++;c.gapMax=Math.max(c.gapMax,q.gapMs);if(q.repeated>.25){c.repeats++;await H.say('REPEAT '+JSON.stringify(q))}if(e!==null&&Math.abs(e)>.5){c.off++;await H.say('OFF '+e.toFixed(3))}if(c.checks%10===0)await H.say('watch '+JSON.stringify(c))
  if(Math.random()<.5){a.currentTime=5+Math.random()*80;await H.sleep(600)}}
 if(c.checks)return H.say('done '+JSON.stringify(c));
 for(const quiet=performance.now()+${+process.env.QUIET||0}*6e4;performance.now()<quiet;){await H.sleep(20000);if(a.currentTime>95)a.currentTime=1}/* the lag of AH-B14 came after an hour */
 await H.say('quiet part over '+(await H.error(a)).toFixed(2));
 const end=performance.now()+${SECS}*1e3,n={seek:0,pause:0,none:0},off={seek:0,pause:0,none:0},list=[];
 while(performance.now()<end){const k=Math.random();let w='none';if(k<.45){w='seek';a.currentTime=5+Math.random()*80}else if(k<.85){w='pause';a.pause();await H.sleep(800);await a.play()}else if(a.currentTime>90)a.currentTime=5;
  await H.sleep(500);const e=await H.error(a).catch(()=>null);n[w]++;if(e!==null&&Math.abs(e)>.5)await H.say('OFF '+e.toFixed(3)+' after '+w+' '+JSON.stringify(H.context()));list.push(w[0]+(e===null?'?':e.toFixed(2)));if(e===null||Math.abs(e)>.5)off[w]++;await H.sleep(700)}
 a.pause();await H.say('done '+JSON.stringify({n,off})+' '+list.join(' '))}catch(e){await H.say('done ERROR '+e.message)}}`;
const page='<!doctype html><meta name=viewport content="width=device-width"><audio id=a playsinline></audio><button id=b style="position:fixed;inset:20% 10%;font-size:32px">Loading</button><script src=/heard.js></script><script src=/run.js></script>';
http.createServer((q,r)=>{const send=(t,b)=>{r.setHeader('Content-Type',t);r.end(b)};
 if(q.url==='/__log'){let s='';q.on('data',d=>s+=d).on('end',()=>{console.log(s);r.end();if(s.startsWith('done'))setTimeout(()=>process.exit(),200)})}
 else if(q.url==='/heard.js')send('text/javascript',HE);else if(q.url==='/run.js')send('text/javascript',script);else if(q.url==='/tone.mp4')send('audio/mp4',tone);else if(q.url==='/')send('text/html',page);else{r.writeHead(404);r.end()}
}).listen(PORT,'127.0.0.1',()=>console.log('open http://127.0.0.1:'+PORT+'/'));
