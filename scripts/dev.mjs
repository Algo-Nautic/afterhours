// The app on this computer only: node scripts/dev.mjs [port]. Default 8766, the address the sync Worker allows.
import http from 'node:http';import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';
const ROOT=path.dirname(path.dirname(fileURLToPath(import.meta.url))),PORT=+process.argv[2]||8766;
const type={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.json':'application/json','.webmanifest':'application/manifest+json','.png':'image/png','.wav':'audio/wav'};
http.createServer((q,s)=>{let f;try{f=path.normalize(path.join(ROOT,decodeURIComponent(new URL(q.url,'http://x').pathname)))}catch{s.writeHead(400);return s.end()}
 if(f===ROOT||f===ROOT+path.sep)f=path.join(ROOT,'index.html');if(!f.startsWith(ROOT+path.sep)||path.relative(ROOT,f).split(path.sep).some(x=>x.startsWith('.'))||!fs.existsSync(f)||!fs.statSync(f).isFile()){s.writeHead(404);return s.end('not found')}
 // Safari plays media only from servers that answer byte ranges
 const n=fs.statSync(f).size,m=/^bytes=(\d*)-(\d*)$/.exec(q.headers.range||''),h={'Content-Type':type[path.extname(f)]||'application/octet-stream','Cache-Control':'no-store','Accept-Ranges':'bytes'};let a=0,b=n-1;
 if(m&&(m[1]||m[2])){if(m[1]){a=+m[1];if(m[2])b=Math.min(b,+m[2])}else a=Math.max(0,n-m[2]);if(a>b){s.writeHead(416,{'Content-Range':'bytes */'+n});return s.end()}h['Content-Range']=`bytes ${a}-${b}/${n}`}
 h['Content-Length']=n?b-a+1:0;s.writeHead(h['Content-Range']?206:200,h);if(q.method==='HEAD'||!n)return s.end();fs.createReadStream(f,{start:a,end:b}).pipe(s)
}).listen(PORT,'127.0.0.1',()=>console.log('http://127.0.0.1:'+PORT+'/   (Ctrl+C stops it)'));
