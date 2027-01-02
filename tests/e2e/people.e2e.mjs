// One passphrase per person, in real Chromium against the real people Worker code on a real SQL engine.
// Usage: node tests/e2e/people.e2e.mjs
import {webcrypto as C,randomBytes} from 'node:crypto';
import {buildVault,startRig,launch,open,PASS,TOKEN,sleep} from './rig.mjs';
import worker from '../../stats-worker/people.js';import {d1} from '../lib/d1.mjs';
const OWNER='ab'.repeat(32),vault=buildVault({long:3,short:0,longSeconds:20,statsSync:{secret:OWNER,endpoint:'https://sync.workers.dev/v1/listening'}}),rig=await startRig({root:process.env.APP||undefined,vault,net:{ttfb:30,mbps:200}}),{db,DB}=d1(),fails=[];let n=0;
const ok=(v,m)=>{n++;if(!v){fails.push(m);console.log('FAIL '+m)}},e=new TextEncoder(),b64=b=>Buffer.from(b).toString('base64');
// The owner's sealed token, as scripts make it.
const salt=randomBytes(16),iv=randomBytes(12),k=await C.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt,iterations:600000},await C.subtle.importKey('raw',e.encode(PASS),'PBKDF2',false,['deriveKey']),{name:'AES-GCM',length:256},false,['encrypt']);
const sealed=JSON.stringify({version:1,kdf:'PBKDF2-SHA256',iterations:600000,salt:b64(salt),iv:b64(iv),ciphertext:b64(await C.subtle.encrypt({name:'AES-GCM',iv,additionalData:e.encode('afterhours-sealed-token-v1')},k,e.encode(JSON.stringify({token:TOKEN}))))});
const SAM='apple river stone candle maple tiger',calls=[];
async function browser(){const b=await launch(rig),hosts=[];
 await b.ctx.route('**/access-seal.json',r=>r.fulfill({contentType:'application/json',body:sealed}));
 await b.ctx.route(u=>u.hostname==='sync.workers.dev',r=>{hosts.push('owner sync');return r.abort()});
 await b.ctx.route(u=>u.hostname==='afterhours-people.brain-store.workers.dev',async r=>{const q=r.request();calls.push({url:q.url(),body:q.postData()||''});
  const a=await worker.fetch(new Request(q.url(),{method:q.method(),headers:Object.fromEntries(Object.entries(q.headers()).filter(([h])=>['authorization','content-type','x-afterhours-confirm'].includes(h))),...(q.postData()?{body:q.postData()}:{})}),{DB});
  return r.fulfill({status:a.status,headers:{...Object.fromEntries(a.headers),'access-control-allow-origin':'*'},body:a.status===204?'':await a.text()})});
 return {...b,hosts};}
const type=(p,w)=>p.evaluate(w=>{vaultPassword.value=w;vaultGitHubToken.value='';vaultForm.requestSubmit()},w),library=p=>p.waitForFunction(()=>typeof tracks!=='undefined'&&tracks.some(t=>t.vault)&&window.AfterhoursPeople,null,{timeout:20000});
const start=async(b,w)=>{const p=await b.ctx.newPage();p.setDefaultTimeout(15000);await p.goto(rig.url);await p.waitForSelector('#vaultDialog[open]');if(w){await type(p,w);await library(p)}return p};
const person=p=>p.evaluate(()=>localStorage['afterhours:person']),favs=p=>p.evaluate(()=>JSON.parse(localStorage['afterhours:favorites']||'[]').length);
const one=await browser(),two=await browser();
try{
 const p=await start(one,PASS);ok(await person(p)==='owner','the owner comes in as before');
 await p.evaluate(()=>{localStorage['afterhours:importer-key-v1']='"synthetic-importer"';localStorage['afterhours:favorites']=JSON.stringify([tracks.find(t=>t.vault).id])});
 await p.evaluate(()=>{document.getElementById('settings').showModal()});await p.waitForSelector('.qt-part[data-name=Library]');await p.evaluate(()=>{document.querySelector('.qt-part[data-name=Library]').open=true});
 await p.fill('#peopleOwner','wrong one');await p.click('#peopleSettings button:text-is("Show people")');await p.waitForFunction(()=>/Wrong passphrase/.test(peopleStatus.textContent));
 await p.fill('#peopleOwner',PASS);await p.click('#peopleSettings button:text-is("Show people")');await p.waitForSelector('#peopleName');
 ok((await p.inputValue('#peoplePass')).split(' ').length===6,'a passphrase is proposed');
 await p.fill('#peopleName','Sam');await p.fill('#peoplePass','short one');await p.click('#peopleSettings button:text-is("Add")');await p.waitForFunction(()=>/five random words/.test(peopleStatus.textContent));
 await p.fill('#peopleName','Sam');await p.fill('#peoplePass',SAM);await p.click('#peopleSettings button:text-is("Add")');await p.waitForSelector('.people-row code');ok(await p.locator('.people-row code').innerText()===SAM,'the passphrase is shown to pass on');
 if(process.env.SHOTS)for(const [w,h] of [[1280,860],[390,844]]){await p.setViewportSize({width:w,height:h});await p.locator('#peopleSettings').scrollIntoViewIfNeeded();await sleep(300);await p.screenshot({path:`${process.env.SHOTS}/people-${w}.png`})}await p.setViewportSize({width:1280,height:860});
 ok(!calls.some(c=>[SAM,PASS,TOKEN,OWNER,'synthetic-importer'].some(x=>c.body.includes(x)||decodeURIComponent(c.url).includes(x))),'no passphrase, token or key reaches the service readable');

 const q=await start(two);await type(q,'nobody has this one at all');await q.waitForFunction(()=>/Wrong passphrase/.test(vaultStatus.textContent));
 await type(q,' Apple-River stone CANDLE maple tiger ');await library(q);const pid=await person(q);ok(/^[0-9a-f]{16}$/.test(pid),'a friend comes in with only a passphrase');
 ok(await q.evaluate(()=>tracks.filter(t=>t.vault).length)===3,'and has the whole library');ok(await favs(q)===0,'but not the owner’s favourites');
 ok(await q.evaluate(()=>JSON.parse(localStorage['afterhours:importer-key-v1']))==='synthetic-importer','the importer is connected');ok(await q.evaluate(()=>AfterhoursStock.status().choice)===0,'no songs are fetched by themselves');
 await q.waitForFunction(()=>/Sam/.test(experienceGreeting.textContent)&&profile.textContent==='S').catch(()=>{});ok(await q.evaluate(()=>/Sam/.test(experienceGreeting.textContent)&&!/Jai/.test(experienceGreeting.textContent)&&profile.textContent==='S'),'greeted by their own name');
 ok(await q.evaluate(o=>AfterhoursVault.getStatsSync().secret!==o,OWNER),'with a sync key of their own');
 await q.evaluate(()=>{const t=tracks.find(t=>t.vault);playTrack(t)});await q.waitForFunction(()=>!audio.paused&&audio.currentTime>0);
 await q.evaluate(()=>AfterhoursStats.changed());let rows=0;for(let i=0;i<40&&!rows;i++){await q.evaluate(()=>AfterhoursStats.sync());await sleep(250);rows=db.prepare('SELECT COUNT(*) n FROM device_stats_'+pid).get().n}ok(rows===1,'their listening is kept in their own table');
 ok(!two.hosts.length,'nothing of theirs goes to the owner’s sync');
 await q.reload();await library(q);ok(await person(q)===pid,'the device remembers them');

 // The same browser, another person.
 const mine=await favs(p);await p.evaluate(()=>{document.getElementById('settings').close();vaultDialog.showModal()});await Promise.all([p.waitForEvent('load'),type(p,SAM)]);await library(p);
 ok(mine===1&&await person(p)===pid&&await favs(p)===0,'a friend on the owner’s browser does not see the owner’s favourites');ok(await p.evaluate(()=>!localStorage['afterhours:library-sync-v1']?.includes('vault-')),'nor what was synced');
 await p.evaluate(()=>{vaultDialog.showModal()});await Promise.all([p.waitForEvent('load'),type(p,PASS)]);await library(p);ok(await person(p)==='owner'&&await favs(p)===1,'and the owner finds everything back');ok(await p.evaluate(o=>AfterhoursVault.getStatsSync().secret===o,OWNER),'with their own sync');

 await p.evaluate(()=>{document.getElementById('settings').showModal()});await p.waitForSelector('.qt-part[data-name=Library]');await p.evaluate(()=>{document.querySelector('.qt-part[data-name=Library]').open=true});await p.fill('#peopleOwner',PASS);await p.click('#peopleSettings button:text-is("Show people")');
 await p.click('.people-row button:text-is("Remove")');ok(db.prepare('SELECT COUNT(*) n FROM people').get().n===1,'one tap does not remove');await p.click('.people-row button:text-is("Remove, with their history")');await p.waitForFunction(()=>!document.querySelector('.people-row'));
 await Promise.all([q.waitForEvent('load'),q.evaluate(()=>void AfterhoursPeople.check())]);await q.waitForSelector('#vaultDialog[open]');ok(await q.evaluate(()=>!tracks.some(t=>t.vault)),'somebody removed is out');
 await type(q,SAM);await q.waitForFunction(()=>/Wrong passphrase/.test(vaultStatus.textContent));ok(true,'and cannot come back');
}catch(x){fails.push(x.message);console.log('FAIL '+x.stack)}finally{await one.close();await two.close();rig.stop()}
console.log(fails.length?fails.length+' of '+n+' failed':n+' people checks passed');process.exit(fails.length?1:0);
