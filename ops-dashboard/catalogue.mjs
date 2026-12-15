import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {webcrypto} from 'node:crypto';
import {execFileSync} from 'node:child_process';
const workspace=process.argv[2],work=path.join(workspace,'work'),tool=path.join(work,'afterhours-vault-tool');
const git=(repo,...args)=>execFileSync('git',['-C',path.join(work,repo),...args],{encoding:'utf8',maxBuffer:16*1024*1024,timeout:15000});
const ref='refs/remotes/origin/main', stream='afterhours-stream-sync', media='afterhours-media-sync';
const commit=git(stream,'rev-parse',ref).trim(), index=git(stream,'show',commit+':vault-index.json');
const box={window:{},location:{href:'https://example.invalid/',origin:'https://example.invalid'},crypto:webcrypto,TextEncoder,TextDecoder,Uint8Array,URL,Blob,atob,fetch:async()=>new Response(index)};
vm.runInNewContext(fs.readFileSync(new URL('../vault.js',import.meta.url),'utf8'),box);
const tracks=await box.window.AfterhoursVault.unlock('vault-index.json',fs.readFileSync(path.join(tool,'private-passphrase'),'utf8').trimEnd(),'local-only');
const tree={};
for(const [name,repo] of [['afterhours-stream',stream],['afterhours-media',media]]){
  const lines=git(repo,'ls-tree','-rl',ref).trim().split('\n');
  tree[name]=new Map(lines.map(line=>{const [meta,file]=line.split('\t');return [file,Number(meta.trim().split(/\s+/).at(-1))]}));
}
const published=tracks.map(t=>({number:t.requestNumber,quality:t.quality,bytes:t.bytes,ready:t.parts.length>0&&t.parts.reduce((n,p)=>n+p.bytes,0)===t.bytes&&t.parts.every(p=>Number.isSafeInteger(p.bytes)&&p.bytes>0&&tree[p.repo||'afterhours-media']?.get(p.file)===p.bytes+16)}));
console.log(JSON.stringify({commit,tracks:published}));
