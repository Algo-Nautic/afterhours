// Copy every encrypted song file from the private GitHub repos to this Mac, and check each one.
//   node scripts/vault-backup.mjs [folder]           copy what is missing (stop and run again at any time)
//   node scripts/vault-backup.mjs [folder] --check   re-read every saved file and compare it with GitHub
// Nothing is decrypted, no passphrase is needed, and nothing on GitHub or in the backup is ever deleted.
// GitHub names each file by the SHA-1 of its content, so a file that matches its name is a perfect copy.
import fs from 'node:fs/promises';import path from 'node:path';import os from 'node:os';import {execFileSync} from 'node:child_process';import {fileURLToPath} from 'node:url';
import {gitBlobHash,OVERFLOW} from '../ops-lite/publisher.mjs';
export const REPOS=['afterhours-stream','afterhours-media',...OVERFLOW],KEEP=/^([a-f0-9]{32}-\d+\.bin|vault-index\.json|lite-progress\.json)$/;
const exists=f=>fs.stat(f).catch(()=>null);
async function save(file,data){await fs.mkdir(path.dirname(file),{recursive:true,mode:0o700});const tmp=file+'.part';await fs.writeFile(tmp,data,{mode:0o600});await fs.rename(tmp,file)}
// api(path, raw) -> parsed JSON, or a Buffer when raw. Throws on any failure.
export async function backup({api,dir,repos=REPOS,check=false,workers=3,log=()=>{}}){
 const out={repos:0,files:0,bytes:0,copied:0,copiedBytes:0,bad:[],failed:[],absent:[]},jobs=[];
 for(const repo of repos){let t;try{t=await api(`${repo}/git/trees/main?recursive=1`)}catch(e){if(e.status!==404||repos.indexOf(repo)<2)throw e;out.absent.push(repo);continue} // not created yet, or this login cannot see it
  if(t.truncated)throw Error(repo+': file list is incomplete');out.repos++;
  for(const e of t.tree)if(e.type==='blob'&&KEEP.test(e.path))jobs.push({repo,name:e.path,sha:e.sha,size:e.size})}
 out.files=jobs.length;out.bytes=jobs.reduce((n,j)=>n+j.size,0);log(`${out.files} files, ${(out.bytes/1e9).toFixed(2)} GB in ${out.repos} repos`);
 let next=0,done=0,stop=null;
 const one=async j=>{const file=path.join(dir,j.repo,j.name),there=await exists(file),song=j.name.endsWith('.bin');
  // Song files never change, so size is enough on a normal run. The song list does change: always compare it.
  if(there&&there.size===j.size&&(song&&!check||gitBlobHash(await fs.readFile(file))===j.sha))return;
  if(check){out.bad.push(j.repo+'/'+j.name);return}
  const data=await api(`${j.repo}/git/blobs/${j.sha}`,true);if(data.length!==j.size||gitBlobHash(data)!==j.sha)throw Error('download did not match');
  if(there&&!song)await fs.rename(file,file+'.'+new Date().toISOString().replace(/[:.]/g,'-')); // keep older song lists
  await save(file,data);out.copied++;out.copiedBytes+=data.length};
 await Promise.all(Array.from({length:workers},async()=>{while(next<jobs.length&&!stop){const j=jobs[next++];try{await one(j)}catch(e){if(e.fatal){stop=e;break}out.failed.push(j.repo+'/'+j.name+': '+e.message)}if(++done%200===0)log(`${done}/${jobs.length}`)}}));
 if(stop)throw stop;return out}
export function githubApi(owner,token,{reserve=1000}={}){return async function get(p,raw,attempt=0){
 try{const r=await fetch(`https://api.github.com/repos/${owner}/${p}`,{headers:{Authorization:'Bearer '+token,Accept:raw?'application/vnd.github.raw+json':'application/vnd.github+json'},signal:AbortSignal.timeout(120000),redirect:'error'});
  // The app uses the same hourly allowance, so leave it some.
  const left=Number(r.headers.get('x-ratelimit-remaining')??Infinity);if(r.status===403||r.status===429||left<reserve){await r.body?.cancel();throw Object.assign(Error('GitHub\'s hourly allowance is nearly used. Run the same command again in an hour; it carries on from here.'),{fatal:true})}
  if(!r.ok){await r.body?.cancel();throw Object.assign(Error('GitHub answered '+r.status),{final:r.status<500,status:r.status})}
  return raw?Buffer.from(await r.arrayBuffer()):await r.json()}catch(e){if(e.fatal||e.final||attempt>=3)throw e;await new Promise(f=>setTimeout(f,1000*2**attempt));return get(p,raw,attempt+1)}}}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const args=process.argv.slice(2),dir=path.resolve(args.find(a=>!a.startsWith('--'))||path.join(os.homedir(),'Afterhours-Vault-Backup'));
 for(let d=dir;d!==path.dirname(d);d=path.dirname(d))if(await exists(path.join(d,'.git'))){console.error('Choose a folder outside any git repository, so songs are never committed by mistake.');process.exit(1)}
 const token=process.env.GH_TOKEN||execFileSync('gh',['auth','token','--user','Algo-Nautic'],{encoding:'utf8'}).trim();
 try{const r=await backup({api:githubApi('Algo-Nautic',token),dir,check:args.includes('--check'),log:console.log});
  console.log(JSON.stringify({folder:dir,files:r.files,GB:+(r.bytes/1e9).toFixed(2),copied:r.copied,copiedGB:+(r.copiedBytes/1e9).toFixed(2),missingOrDamaged:r.bad.length,failed:r.failed.length,reposNotFound:r.absent.length}));
  for(const x of [...r.bad,...r.failed].slice(0,10))console.log('  '+x);if(r.bad.length)console.log('Delete any damaged file above, then run again without --check to fetch a fresh copy.');process.exit(r.bad.length||r.failed.length?1:0)}catch(e){console.error(e.message);process.exit(1)}}
