// Are the few outside parts still sound? node scripts/health.mjs   Reads only; needs the network for npm.
import {spawnSync} from 'node:child_process';import path from 'node:path';import {fileURLToPath} from 'node:url';
const dir=path.join(path.dirname(path.dirname(fileURLToPath(import.meta.url))),'tests','e2e'),npm=(...a)=>{const r=spawnSync('npm',a,{cwd:dir,encoding:'utf8'});try{return JSON.parse(r.stdout||'{}')}catch{return {error:{summary:r.stderr.slice(0,200)}}}};
let bad=0;for(const t of ['ffmpeg','openssl','git']){const ok=!spawnSync(t,[t==='ffmpeg'?'-version':t==='git'?'--version':'version']).error;console.log((ok?'ok      ':'MISSING ')+t);if(!ok)bad++}
const a=npm('audit','--json');if(!a.metadata){console.log('npm audit did not run: '+(a.error?.summary||'no answer'));bad++}else{const v=a.metadata.vulnerabilities;console.log('test tools: '+v.total+' known vulnerabilities, '+(v.high+v.critical)+' high');if(v.high+v.critical)bad++}
for(const [n,x] of Object.entries(npm('outdated','--json')))if(x?.latest)console.log('newer version: '+n+' '+x.current+' → '+x.latest);
console.log('The app itself has no packages. '+(bad?bad+' to look at':'Nothing to do'));process.exit(bad?1:0);
