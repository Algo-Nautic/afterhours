// The music video on the cover, in real Chromium, against a stand-in for Apple. Usage: [SHOTS=folder] node tests/e2e/song-video.e2e.mjs
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import {execFileSync} from 'node:child_process';
import {buildVault,startRig,launch,open,sleep} from './rig.mjs';
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'ah-mv-')),f=path.join(tmp,'v.webm');execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','testsrc=s=640x360:r=15:d=4','-c:v','libvpx','-b:v','400k',f]);const film=fs.readFileSync(f);
const vault=buildVault({long:4,short:0,longSeconds:60}),rig=await startRig({root:process.env.APP||undefined,vault,net:{ttfb:50,mbps:200}}),b=await launch(rig),fails=[];let n=0,asks=[];
const ok=(v,m)=>{n++;if(!v){fails.push(m);console.log('FAIL '+m)}};
try{
 await b.ctx.route('https://itunes.apple.com/**',r=>{const u=new URL(r.request().url());const mv=u.searchParams.get('entity')==='musicVideo';if(mv)asks.push(u.searchParams.get('term'));return r.fulfill({status:200,headers:{'Access-Control-Allow-Origin':'*','Content-Type':'application/json'},body:JSON.stringify({results:mv&&/Long 0[01]/.test(u.searchParams.get('term'))?[{kind:'music-video',trackName:u.searchParams.get('term').slice(-7),artistName:u.searchParams.get('term').slice(0,-8),previewUrl:'https://video-ssl.itunes.apple.com/clip.m4v',trackTimeMillis:60000}]:[]})})});
 await b.ctx.route('https://video-ssl.itunes.apple.com/**',r=>{const m=/bytes=(\d+)-(\d*)/.exec(r.request().headers().range||''),a=m?+m[1]:0,z=m&&m[2]?+m[2]:film.length-1;return r.fulfill({status:m?206:200,headers:{'Content-Type':'video/webm','Accept-Ranges':'bytes',...(m?{'Content-Range':`bytes ${a}-${z}/${film.length}`}:{})},body:film.subarray(a,z+1)})});
 const p=await open(b.ctx,rig);const st=()=>p.evaluate(()=>AfterhoursSongVideo.state()),until=(f,a,t=12000)=>p.waitForFunction(f,a,{timeout:t}).then(()=>true,()=>false),play=t=>p.evaluate(t=>{const x=T.byTitle(t);return T.start(x.id,()=>playTrack(x))},t);
 const shot=x=>process.env.SHOTS&&p.screenshot({path:path.join(process.env.SHOTS,x+'.png')});
 await p.setViewportSize({width:1360,height:860});await play('Long 00');
 ok(await until(()=>AfterhoursSongVideo.state().playing&&AfterhoursSongVideo.state().shown),'the video plays on the cover');await sleep(800);await shot('video-desktop');
 // laid out the same; measured without the pulse the beat gives the cover under it
 ok(await p.evaluate(()=>{const v=document.querySelector('.mv-clip'),a=document.querySelector('#nowArt>.art');return v.offsetWidth>200&&['offsetWidth','offsetHeight','offsetTop','offsetLeft'].every(k=>Math.abs(v[k]-a[k])<2)}),'it covers the cover exactly');
 ok(await p.evaluate(()=>document.querySelector('.mv-clip').muted&&!audio.paused),'it is silent and the song goes on');
 ok(await p.evaluate(()=>{const v=document.querySelector('.mv-clip');renderNow();return new Promise(r=>setTimeout(()=>r(document.querySelector('.mv-clip')===v&&!v.paused&&document.querySelectorAll('.mv-clip,.mv-switch').length===2),200))}),'drawing the player anew keeps the same video');
 await p.evaluate(()=>AfterhoursPlayer.pause());ok(await until(()=>!AfterhoursSongVideo.state().playing),'paused with the song');await p.evaluate(()=>AfterhoursPlayer.resume());ok(await until(()=>AfterhoursSongVideo.state().playing),'and goes on with it');
 await p.click('.mv-switch');ok(await p.evaluate(()=>!document.querySelector('.mv-clip')&&document.querySelector('.mv-switch').getAttribute('aria-pressed')==='false'),'the switch takes it away');
 const before=asks.length;await play('Long 01');await sleep(4000);ok(asks.length===before,'off, Apple is not asked');ok(await p.isVisible('.mv-switch'),'off, the switch stays');
 await p.click('.mv-switch');ok(await until(()=>AfterhoursSongVideo.state().playing),'on again, the next song has its video');
 await play('Long 02');ok(await p.evaluate(()=>!document.querySelector('.mv-clip')),'another song does not keep the old video');await until(()=>{try{return Object.keys(JSON.parse(localStorage['afterhours:song-video-v1'])).length===3}catch{return false}});ok(!(await st()).url&&!await p.evaluate(()=>!!document.querySelector('.mv-switch')),'no video: just the cover');
 const had=asks.length;await play('Long 00');ok(await until(()=>AfterhoursSongVideo.state().playing),'back to the first song');ok(asks.length===had,'an answer is remembered');
 // phone: nothing while Now Playing is shut, then on the rail
 await p.setViewportSize({width:390,height:844});await p.evaluate(()=>document.getElementById('closeRight')?.click());ok(await until(()=>!AfterhoursSongVideo.state().playing),'nothing runs while the cover is out of sight');
 await p.evaluate(()=>document.getElementById('mobileNow').click());ok(await until(()=>AfterhoursSongVideo.state().playing&&AfterhoursSongVideo.state().shown),'it plays in Now Playing on a phone');await sleep(1500);await shot('video-phone');
 ok(await p.evaluate(()=>{const v=document.querySelector('.mv-clip'),a=document.querySelector('#nowArt>.art');return v.offsetWidth>200&&['offsetWidth','offsetHeight','offsetTop','offsetLeft'].every(k=>Math.abs(v[k]-a[k])<2)}),'exactly on the cover there too');
 // a clip that cannot be shown gives the cover back
 await b.ctx.unroute('https://video-ssl.itunes.apple.com/**');await b.ctx.route('https://video-ssl.itunes.apple.com/**',r=>r.fulfill({status:404,body:''}));await play('Long 01');await sleep(9000);ok(await p.evaluate(()=>!document.querySelector('.mv-clip')&&!audio.paused),'a clip that is gone leaves the cover and the music');
 ok(!p.errors.length,'page errors: '+p.errors.join(' | '));
}catch(e){fails.push(String(e));console.log('FAIL '+String(e.stack||e).slice(0,600))}finally{await b.close();rig.stop();fs.rmSync(tmp,{recursive:true,force:true})}
console.log(fails.length?fails.length+' of '+n+' failed':n+' checks passed');process.exit(fails.length?1:0);
