// Does the listener hear what the clock says? iPhone checks for unwanted rewinds, in iOS Simulator Safari or on an iPhone.
// Use a new PORT for every run: each run makes a new test vault, and the phone remembers the old one per address.
// ONLY=text runs the checks whose name contains it.
// SOAK=120 listens for two hours instead. Usage: node tests/e2e/continuity.ios.mjs [app-folder], open the printed address and tap the button once.
// The screen is not really locked: "hidden" is simulated, because iOS stops the audio analyser in a real background page.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {buildVault,REPO,PASS,TOKEN} from './rig.mjs';
const ROOT=path.resolve(process.argv[2]||REPO),HERE=path.dirname(fileURLToPath(import.meta.url)),PORT=+process.env.PORT||8861,MBPS=+process.env.MBPS||30;
const cmds=[],vault=buildVault({long:0,short:0,coded:6});
const checks=()=>{const H=Heard,{sleep,until,say}=H,T=i=>tracks.find(t=>t.title==='Coded '+i),A=()=>audio;
 let hid=false;Object.defineProperty(document,'hidden',{configurable:true,get:()=>hid});Object.defineProperty(document,'visibilityState',{configurable:true,get:()=>hid?'hidden':'visible'});
 const hide=on=>{hid=on;document.dispatchEvent(new Event('visibilitychange'))},streamed=()=>/__vault_audio__/.test(audio.currentSrc);
 const go=async i=>{const x=T(i);playTrack(x);await until(()=>current?.id===x.id&&!audio.paused&&audio.currentTime>.1)};
 const exact=async(m='')=>{const e=await H.error(audio);if(!(Math.abs(e)<.4)) /* the analyser reads up to 0.3 s ahead of the speaker */throw Error(m+' heard '+e.toFixed(2)+' s away from the clock at '+audio.currentTime.toFixed(1));return e.toFixed(2)+' s'};
 const whole=r=>{const c=H.continuity(r);if(c.repeated>.25)throw Error('repeated '+c.repeated+' s of audio at '+c.at+' ['+c.raw+']');if(c.gapMs>1200)throw Error('silent for '+c.gapMs+' ms');return JSON.stringify(c)};
 const all={
  'plain play is in step (checks the ruler)':async()=>{await go(0);return exact()},
  'going to the background keeps the place':async()=>{await sleep(2500);H.start(audio);await sleep(400);hide(true);await until(()=>!streamed());await sleep(1500);const r=H.stop();hide(false);return whole(r)+' '+await exact()},
  'the same on five more songs, at different moments':async()=>{const out=[];for(const [i,w] of [[1,300],[2,900],[3,1700],[4,2600],[5,3900]]){await go(i);await sleep(w);H.start(audio);await sleep(300);hide(true);await until(()=>!streamed());await sleep(900);const r=H.stop();hide(false);out.push(whole(r))}await AfterhoursVault.clearCache();return out.join(' ')},
  'seek right after a cold start':async()=>{await go(1);const s=streamed();audio.currentTime=80;return (s?'':'NOT STREAMED ')+await exact()},
  'and then the background does not jump':async()=>{H.start(audio);await sleep(500);hide(true);await sleep(3000);const r=H.stop();hide(false);return whole(r)+' '+await exact()},
  'locked while a seek waits':async()=>{await go(3);audio.currentTime=90;await sleep(150);hide(true);await sleep(3500);const e=await exact();hide(false);if(audio.currentTime<90||audio.currentTime>97)throw Error('clock at '+audio.currentTime);return e},
  'two quick seeks end on the second':async()=>{await go(2);audio.currentTime=70;await sleep(120);audio.currentTime=40;const e=await exact();if(Math.abs(audio.currentTime-41)>3)throw Error('clock at '+audio.currentTime);return e},
  'song cued at a saved place, then played':async()=>{await playTrack(T(5),false);await until(()=>audio.readyState>=1);audio.currentTime=75;await sleep(300);audio.play();return exact()},
  'late seeks on cold songs never skip to the next song':async()=>{settings.autoNext=true;try{for(let k=0;k<5;k++){await AfterhoursVault.clearCache();const i=k%5+1,x=T(i);await go(i);audio.currentTime=70+k*8;await exact();if(current?.id!==x.id)throw Error('skipped to '+current?.title);if(Math.abs(audio.currentTime-71-k*8)>3)throw Error('clock at '+audio.currentTime)}}finally{settings.autoNext=false}},
  'the rest of the song cannot be downloaded for 25 s: it waits and goes on, no skip':async()=>{settings.autoNext=true;try{await AfterhoursVault.clearCache();AfterhoursVault.focus();await fetch('/__block?ms=25000');await go(3);const id=current.id;await sleep(27000);if(current?.id!==id)throw Error('skipped to '+current?.title);await until(()=>!audio.paused&&!/__vault_audio__/.test(audio.currentSrc)&&!AfterhoursBackground.state().waiting,20000);await sleep(1500);const at=audio.currentTime;if(at<17||at>26)throw Error('clock at '+at);return at.toFixed(1)+' s · '+await exact()}finally{settings.autoNext=false}},
  'stream lost: recovery keeps the place':async()=>{await go(4);await sleep(1200);const t=audio.currentTime;const id=audio.currentSrc.split('/').pop();navigator.serviceWorker.controller.postMessage({type:'vault-stream-close',id});audio.currentTime=t+45;const e=await exact();if(Math.abs(audio.currentTime-t-46.5)>4)throw Error('clock at '+audio.currentTime);return e}};
 addEventListener('load',async()=>{const b=document.createElement('button');b.textContent='Start checks';b.style.cssText='position:fixed;inset:20% 10%;z-index:2147483647;font-size:32px;background:#c3ef87;color:#111';
  await until(()=>vaultDialog.open||tracks.some(t=>t.vault));if(vaultDialog.open){vaultPassword.value='%PASS%';vaultGitHubToken.value='%TOKEN%';vaultForm.requestSubmit()}await until(()=>tracks.some(t=>t.vault));document.body.append(b);say('ready');
  b.onclick=async()=>{b.remove();H.attach(audio);settings.autoNext=false;let bad=0;if('%REPL%'){say('repl');Object.assign(window,{T,go,hide,streamed,exact,whole,until,sleep});for(;;){const c=await (await fetch('/__cmd')).text();if(c)try{const v=await (0,eval)('(async()=>{'+c+'})()');await say('» '+(typeof v==='string'?v:JSON.stringify(v)))}catch(e){await say('» ERR '+e.message)}else await sleep(300)}}
  const SOAK=+'%SOAK%'||0;if(SOAK){ // long listening: first half untouched, then with interruptions
   settings.autoNext=true;tracks=tracks.filter(t=>!t.demo)/* sample songs carry no time code */;view='all';render();const t0=performance.now(),end=t0+SOAK*6e4,c={checks:0,repeats:0,off:0,stuck:0,gapMax:0,songs:0};let song=null,rep=t0;await go(0);
   while(performance.now()<end){const calm=performance.now()<t0+SOAK*3e4,id=current?.id;if(id!==song){song=id;c.songs++}
    H.start(audio);await sleep(calm?20000:9000);const r=H.stop();c.checks++;
    if(current?.id===id&&!audio.paused){const q=H.continuity(r);c.gapMax=Math.max(c.gapMax,q.gapMs);if(q.repeated>.25){c.repeats++;await say('REPEAT '+JSON.stringify(q)+' ['+q.raw+']\n'+AfterhoursPlaylog.text(40))}
     const e=await H.error(audio).catch(()=>null);if(e===null&&current?.id===id){c.stuck++;await say('STUCK\n'+AfterhoursPlaylog.text(40))}else if(e!==null&&Math.abs(e)>.5&&current?.id===id){c.off++;await say('OFF '+e+'\n'+AfterhoursPlaylog.text(40))}}
    if(!calm){const k=Math.random();try{if(k<.2){hide(true);await sleep(4000);hide(false)}else if(k<.45&&audio.duration)audio.currentTime=5+Math.random()*(audio.duration-30);else if(k<.6)next();else if(k<.75){audio.pause();await sleep(1500);await audio.play()}else if(k<.85){await AfterhoursVault.clearCache();next()}else if(k<.93)previous();await sleep(600)}catch(e){await say('ACTION '+e.message)}}
    if(performance.now()-rep>3e5){rep=performance.now();await say('soak '+Math.round((rep-t0)/6e4)+' min '+JSON.stringify(c)+' alarms '+AfterhoursPlaylog.rewinds().filter(x=>x.page===AfterhoursPlaylog.player&&!/^(page|__checks)/.test(x.seek?.by||'')).length)}}
   audio.pause();await say('soak done '+JSON.stringify(c));await say(c.repeats+c.off+c.stuck?(c.repeats+c.off+c.stuck)+' failed':'all iPhone soak checks passed');return}
  all['the app itself noticed no unwanted rewind']=async()=>{const n=(window.AfterhoursPlaylog?.rewinds()||[]).filter(x=>x.page===AfterhoursPlaylog.player&&!/^(page|__checks)/.test(x.seek?.by||''));if(n.length)throw Error('reported: '+JSON.stringify(n.map(({events,...x})=>x)))/* those are seeks made by this script */};
  for(const [n,f] of Object.entries(all).filter(([n])=>n.includes('%ONLY%'))){hide(false);try{await say('ok   '+n+' · '+(await f()||''))}catch(e){bad++;await say('FAIL '+n+' · '+e.message+' · '+JSON.stringify(window.AfterhoursBackground?.state())+' now '+current?.title+' loading '+loadingTrack?.title+'\n'+(window.AfterhoursPlaylog?.text(45)||''))}}await say(bad?bad+' failed':'all iPhone continuity checks passed')}})};
const shim=`{const f=window.fetch;window.fetch=(u,o)=>{const s=String(u?.url||u);return f(s.startsWith('https://api.github.com/')?'/__api/'+s.slice(23):u,o)}}`;
const types={'.js':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json','.wav':'audio/wav','.png':'image/png','.webmanifest':'application/manifest+json'};
let blocked=0;http.createServer((q,r)=>{const p=new URL(q.url,'http://x').pathname;
 if(p==='/__log'){let b='';q.on('data',d=>b+=d).on('end',()=>{console.log(b);r.end();if(/^\d+ failed|^all iPhone/.test(b))setTimeout(()=>process.exit(/^all/.test(b)?0:1),200)});return}
 if(p==='/__cmd'){if(q.method==='POST'){let b='';q.on('data',d=>b+=d).on('end',()=>{cmds.push(b);r.end()});return}return r.end(cmds.shift()||'')} // REPL=1: curl --data-binary 'return audio.currentTime' …/__cmd
 if(p==='/__block'){blocked=Date.now()+ +(new URL(q.url,'http://x').searchParams.get('ms'));return r.end()} // every piece but the first fails for a while
 if(p.startsWith('/__api/')){if(Date.now()<blocked&&/-[1-9]\d*\.bin$/.test(p)){r.writeHead(502);return r.end()}const b=p.includes('/afterhours-stream/')&&vault.files.get(p.split('/').pop());return setTimeout(async()=>{if(!b){r.writeHead(404);return r.end()}r.writeHead(200,{'Content-Length':b.length});for(let o=0;o<b.length&&!r.destroyed;o+=65536){r.write(b.subarray(o,o+65536));await new Promise(x=>setTimeout(x,65536*8/MBPS/1000))}r.end()},300)}
 if(p==='/__shim.js'||p==='/__checks.js'){r.writeHead(200,{'Content-Type':'text/javascript','Cache-Control':'no-store'});return r.end(p==='/__shim.js'?shim:'('+String(checks).replace('%PASS%',PASS).replace('%TOKEN%',TOKEN).replace('%ONLY%',process.env.ONLY||'').replace('%SOAK%',process.env.SOAK||'').replace('%REPL%',process.env.REPL||'')+')()')}
 const f=p==='/__heard.js'?path.join(HERE,'heard.js'):path.join(ROOT,p==='/'?'index.html':decodeURIComponent(p));if(p!=='/__heard.js'&&!f.startsWith(ROOT)||!fs.existsSync(f)){r.writeHead(404);return r.end()}
 let b=fs.readFileSync(f);if(p==='/')b=String(b).replace('<head>','<head><script src="__shim.js"></script>').replace('</body>',()=>'<script src="__heard.js"></script><script src="__checks.js"></script></body>'); // files, not inline: the page's security policy stays on
 const h={'Content-Type':types[path.extname(f)]||'application/octet-stream','Cache-Control':'no-store','Accept-Ranges':'bytes'},g=p!=='/'&&/^bytes=(\d+)-(\d*)$/.exec(q.headers.range||''); // iOS only plays media from servers that answer ranges, as GitHub Pages does
 if(g&&+g[1]<b.length){const to=Math.min(g[2]?+g[2]:b.length-1,b.length-1);r.writeHead(206,{...h,'Content-Range':`bytes ${g[1]}-${to}/${b.length}`});return r.end(q.method==='HEAD'?undefined:b.subarray(+g[1],to+1))}
 r.writeHead(200,h);r.end(q.method==='HEAD'?undefined:b)}).listen(PORT,'127.0.0.1',()=>console.log('open http://127.0.0.1:'+PORT+'/'));
