// Real browser rendering of the existing sleeves module; no media source or network needed.
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
const browser = await chromium.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE ? {executablePath:process.env.CHROMIUM_EXECUTABLE}:{}),args:['--no-sandbox']});
try {
 const page = await browser.newPage({viewport:{width:400,height:760}});
 const errors=[]; page.on('pageerror',e=>errors.push(e.message));
 await page.setContent('<style>.art{position:relative;display:block;width:230px;height:230px} #other .art{width:260px;height:260px}</style><div id="nowArt"></div><div id="other"></div>');
 await page.evaluate(()=>{
   window.current={id:'one',title:'Synthetic example',artist:'Test'};
   window.audio=new EventTarget(); Object.assign(window.audio,{paused:true,ended:false,currentTime:1});
   window.AfterhoursSonic={isReal:()=>true,features:()=>({bpm:120,energy:0.9,brightness:.4,danceability:.7,valence:.5,mode:'major'}),sonicKey:t=>t.id,hue:()=>100,on:()=>{},live:()=>false};
   window.AfterhoursStage={mode:()=>document.documentElement.classList.contains('calm')?'calm':'vivid'};
 });
 for(const f of ['sleeve-motion.js','sleeves.js']) await page.addScriptTag({path:fileURLToPath(new URL('../../'+f,import.meta.url))});
 await page.evaluate(()=>{
   document.querySelector('#nowArt').innerHTML=window.art(current);
   document.querySelector('#other').innerHTML=window.art({id:'two',title:'Other album',artist:'Test'});
 });
 await page.waitForFunction(()=>document.querySelector('#nowArt img.sl.in')&&document.querySelector('#other img.sl.in'));
 const transform=()=>page.locator('#nowArt img.sl').first().evaluate(el=>el.style.transform);
 await page.evaluate(()=>{audio.paused=false;audio.dispatchEvent(new Event('play'));});
 await page.waitForFunction(()=>document.querySelector('#nowArt img.sl').style.transform.startsWith('scale('));
 assert.equal(await page.locator('#other img.sl').first().evaluate(el=>el.style.transform),'');
 await page.emulateMedia({reducedMotion:'reduce'});
 await page.waitForFunction(()=>!document.querySelector('#nowArt img.sl').style.transform);
 await page.emulateMedia({reducedMotion:'no-preference'});
 await page.waitForFunction(()=>document.querySelector('#nowArt img.sl').style.transform.startsWith('scale('));
 await page.evaluate(()=>document.documentElement.classList.add('calm'));
 await page.waitForFunction(()=>!document.querySelector('#nowArt img.sl').style.transform);
 await page.evaluate(()=>document.documentElement.classList.remove('calm'));
 await page.waitForFunction(()=>document.querySelector('#nowArt img.sl').style.transform.startsWith('scale('));
 await page.evaluate(()=>{audio.paused=true;audio.dispatchEvent(new Event('pause'));});
 assert.equal(await transform(),'');
 assert.deepEqual(errors,[]);
 console.log('living sleeves: mobile active artwork, unrelated art static, reduced motion, Calm, pause passed');
} finally { await browser.close(); }
