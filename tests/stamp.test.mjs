import assert from 'node:assert';import {stamp,preload} from '../scripts/stamp.mjs';
const files={'a.js':'one','b.css':'two'},read=f=>files[f],html='<link href="b.css?v=1"><script src="a.js"></script><script src="https://x.y/z.js"></script><link href="https://fonts/x.css?v=2">';
const first=stamp(html,read);assert.deepEqual(first.stale,['b.css','a.js']);assert.match(first.out,/a\.js\?v=[0-9a-f]{10}"/);assert.ok(first.out.includes('https://x.y/z.js"')&&first.out.includes('https://fonts/x.css?v=2'),'outside addresses stay');
assert.deepEqual(stamp(first.out,read),{out:first.out,stale:[]},'stable');files['a.js']='one!';assert.deepEqual(stamp(first.out,read).stale,['a.js'],'only the changed file');assert.throws(()=>stamp('<script src="gone.js"></script>',()=>{throw Error('missing')}));
// Every script is named in the head, in order, so a first visit loads them side by side.
{const page='<head><title>x</title></head><body><script src="a.js?v=1"></script><script type="module" src="m.js?v=2"></script>',out=preload(page);
 assert.equal(out,page.replace('</head>','<!--preload--><link rel="preload" as="script" href="a.js?v=1"><link rel="modulepreload" href="m.js?v=2"><!--/preload--></head>'));assert.equal(preload(out),out,'stable');
 const real=(await import('node:fs')).readFileSync(new URL('../index.html',import.meta.url),'utf8'),named=real.slice(0,real.indexOf('</head>')),scripts=[...real.matchAll(/<script[^>]* src="([^"]+)"/g)].map(m=>m[1]);
 assert.ok(scripts.length>100);assert.deepEqual(scripts.filter(f=>!named.includes('href="'+f+'"')),[],'preloaded');assert.ok(named.indexOf('Content-Security-Policy')<named.indexOf('<!--preload-->'),'after the policy')}
console.log('stamp ok');
