// Opens the public site signed out in a clean browser and checks that the new version starts. No account, no private data.
import fs from 'node:fs';import path from 'node:path';import {chromium} from 'playwright';
let x=chromium.executablePath();if(!fs.existsSync(x)){const b=path.resolve(x.split(/chromium-\d+/)[0]),t=x.split(/chromium-\d+\//)[1];x=fs.readdirSync(b).filter(d=>/^chromium-\d+$/.test(d)).sort((a,c)=>c.slice(9)-a.slice(9)).map(d=>path.join(b,d,t)).find(f=>fs.existsSync(f));}
const b=await chromium.launch({executablePath:x,args:['--mute-audio','--autoplay-policy=no-user-gesture-required']}),c=await b.newContext(),p=await c.newPage(),errors=[];p.on('pageerror',e=>errors.push(String(e)));
await p.goto('https://algo-nautic.github.io/afterhours/');await p.waitForTimeout(3000);await p.reload();await p.waitForTimeout(2500);
const r=await p.evaluate(async()=>{document.querySelectorAll('dialog[open]').forEach(d=>d.close());playTrack(tracks.find(t=>t.demo));await new Promise(r=>setTimeout(r,2500));return {worker:navigator.serviceWorker.controller?.state,shell:(await (await caches.open('afterhours-shell-v1')).keys()).length,playing:!audio.paused&&audio.currentTime>0,ms:AfterhoursPlayback.session()?.ms}});
await c.setOffline(true);await p.reload();await p.waitForTimeout(1500);r.offlineLaunch=await p.evaluate(()=>typeof AfterhoursPlayback==='object'&&tracks.length>0);
console.log(JSON.stringify({...r,errors}));await b.close();process.exit(r.worker&&r.playing&&r.offlineLaunch&&!errors.length?0:1);
