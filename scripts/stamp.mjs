// Gives every script and style in index.html a version made from its contents, so phones load exactly what changed.
// node scripts/stamp.mjs writes; --check only reports. Run it after changing a script or style.
import fs from 'node:fs';import path from 'node:path';import {createHash} from 'node:crypto';import {fileURLToPath,pathToFileURL} from 'node:url';
// The security policy in index.html is a <meta> tag, and Chrome then stops looking ahead for scripts: it fetched 120 of them one after
// another, 13 to 20 s on a first visit. So the head names them all, and they load side by side. They still run in the same order.
export function preload(html){const bare=html.replace(/<!--preload-->[\s\S]*?<!--\/preload-->/,''),all=[...bare.matchAll(/<script( type="module")? src="([^":]+\.js[^"]*)"/g)];
 return all.length?bare.replace('</head>',()=>'<!--preload-->'+all.map(([,module,src])=>`<link rel="${module?'modulepreload':'preload" as="script'}" href="${src}">`).join('')+'<!--/preload--></head>'):bare}
export function stamp(html,read){const stale=[];const out=html.replace(/((?:src|href)=")([^":?]+\.(?:js|css))(?:\?v=[^"]*)?(")/g,(all,a,file,z)=>{const now=a+file+'?v='+createHash('sha256').update(read(file)).digest('hex').slice(0,10)+z;if(now!==all)stale.push(file);return now}),done=preload(out);if(done!==out&&!stale.length)stale.push('preload list');return {out:done,stale}}
if(import.meta.url===pathToFileURL(process.argv[1]||'').href){const ROOT=path.dirname(path.dirname(fileURLToPath(import.meta.url))),page=path.join(ROOT,'index.html'),{out,stale}=stamp(fs.readFileSync(page,'utf8'),f=>fs.readFileSync(path.join(ROOT,f)));
 if(process.argv.includes('--check')){if(stale.length){console.log('changed without a new version: '+stale.join(', ')+'\nrun: node scripts/stamp.mjs');process.exit(1)}console.log('versions are current')}else{fs.writeFileSync(page,out);console.log(stale.length?'new versions: '+stale.join(', '):'nothing changed')}}
