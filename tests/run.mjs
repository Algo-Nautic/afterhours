// One command for every automatic check: node tests/run.mjs [syntax|unit|e2e|address|hands|outside|video|drive|feed|radar|people|karaoke|chaos|looks|inject|ui ...]   (no argument = all)
// Syntax and unit suites run side by side; the browser suites run after them, one at a time, because they time real playback.
import {spawn} from 'node:child_process';import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import {fileURLToPath} from 'node:url';
const HERE=path.dirname(fileURLToPath(import.meta.url)),ROOT=path.dirname(HERE),want=process.argv.slice(2),on=n=>!want.length||want.includes(n);
const run=(name,args)=>new Promise(r=>{const t=Date.now(),p=spawn(process.execPath,args,{cwd:ROOT});let out='';p.stdout.on('data',d=>out+=d);p.stderr.on('data',d=>out+=d);p.on('close',code=>r({name,ok:code===0,out,s:((Date.now()-t)/1000).toFixed(1)}))});
const failed=[];const show=(r,quiet)=>{if(!r.ok)failed.push(r.name);if(!r.ok||!quiet)console.log((r.ok?'ok   ':'FAIL ')+r.name+' ('+r.s+' s)');if(!r.ok)console.log((l=>[...l.slice(0,-40).filter((x,i)=>/^FAIL/.test(x)||/^FAIL/.test(l[i-1])),...l.slice(-40)])(r.out.split('\n')).map(l=>'     '+l).join('\n'))};
const pool=async(jobs,n)=>{const q=[...jobs];await Promise.all(Array.from({length:n},async()=>{while(q.length)show(await run(...q.shift()),true)}));return jobs.length};
const cpus=Math.max(2,Math.min(6,os.cpus().length>>1));
if(on('syntax')){const n=await pool([...fs.readdirSync(ROOT),...fs.readdirSync(path.join(ROOT,'flow')).map(f=>'flow/'+f)].filter(f=>f.endsWith('.js')).map(f=>['syntax '+f,['--check',f]]),cpus);
 // every script and style named by index.html must exist and carry a version, or phones keep the old copy
 const html=fs.readFileSync(path.join(ROOT,'index.html'),'utf8'),refs=[...html.matchAll(/(?:src|href)="([^":]+\.(?:js|css))(\?v=[^"]+)?"/g)],bad=refs.filter(m=>!fs.existsSync(path.join(ROOT,m[1]))||!m[2]).map(m=>m[1]);show({name:'index.html references'+(bad.length?': '+bad.join(', '):''),ok:!bad.length,out:'',s:0},true);show(await run('versions in index.html',['scripts/stamp.mjs','--check']),true);console.log(n+' scripts checked, '+refs.length+' references')}
if(on('unit')){const n=await pool(fs.readdirSync(HERE).filter(f=>/\.test\.[cm]js$/.test(f)).sort().map(f=>[f,[path.join('tests',f)]]),cpus);console.log(n+' unit suites run')}
if(on('e2e')){const r=await run('browser playback checks',['tests/e2e/playback.e2e.mjs']);show(r);if(r.ok)console.log('     '+r.out.trim().split('\n').pop())}
if(on('address'))show(await run('every screen has an address, and a first visit is quick',['tests/e2e/address.e2e.mjs']));
if(on('hands'))show(await run('rail, crate, shelves, spines and dial under the finger',['tests/e2e/hands.e2e.mjs']));
if(on('outside')){const r=await run('podcasts, previews and album import',['tests/e2e/outside.e2e.mjs']);show(r)}
if(on('video'))show(await run('the music video on the cover',['tests/e2e/song-video.e2e.mjs']));
if(on('drive'))show(await run('Drive: words, missions, walk-out, letters, videos',['tests/e2e/drive.e2e.mjs']));
if(on('flow'))show(await run('Flow: feed, sound, lessons, progress, sources',['tests/e2e/flow.e2e.mjs']));
if(on('feed'))show(await run('The video feed: swipes, sound, refusals, every screen size',['tests/e2e/feed.e2e.mjs']));
if(on('reel'))show(await run('The swipe of both feeds: real touches, quick flicks, a slow phone, wheels',['tests/e2e/reel.e2e.mjs']));
if(on('radar'))show(await run('discovery follows your taste',['tests/e2e/radar.e2e.mjs']));
if(on('people'))show(await run('a passphrase per person: shared songs, separate lives',['tests/e2e/people.e2e.mjs']));
if(on('karaoke'))show(await run('karaoke, live and on the iPhone path',['tests/e2e/karaoke.e2e.mjs']));
if(on('chaos')){const r=await run('random commands and failures',['tests/e2e/chaos.e2e.mjs']);show(r);if(r.ok)console.log(r.out.trim().split('\n').map(l=>'     '+l).join('\n'))}
if(on('looks')){const r=await run('screens look as saved',['tests/e2e/looks.e2e.mjs']);show(r)}
if(on('inject'))show(await run('hostile names on every screen',['tests/e2e/inject.e2e.mjs']));
if(on('ui')){show(await run('screen audit, 15 screens on 5 sizes',['tests/e2e/ui-audit.mjs']));show(await run('living sleeve motion and accessibility',['tests/e2e/sleeve-motion.e2e.mjs']));}
console.log(failed.length?failed.length+' failed: '+failed.join(', '):'all checks passed');process.exit(failed.length?1:0);
