import assert from 'node:assert';import {stamp} from '../scripts/stamp.mjs';
const files={'a.js':'one','b.css':'two'},read=f=>files[f],html='<link href="b.css?v=1"><script src="a.js"></script><script src="https://x.y/z.js"></script><link href="https://fonts/x.css?v=2">';
const first=stamp(html,read);assert.deepEqual(first.stale,['b.css','a.js']);assert.match(first.out,/a\.js\?v=[0-9a-f]{10}"/);assert.ok(first.out.includes('https://x.y/z.js"')&&first.out.includes('https://fonts/x.css?v=2'),'outside addresses stay');
assert.deepEqual(stamp(first.out,read),{out:first.out,stale:[]},'stable');files['a.js']='one!';assert.deepEqual(stamp(first.out,read).stale,['a.js'],'only the changed file');assert.throws(()=>stamp('<script src="gone.js"></script>',()=>{throw Error('missing')}));
console.log('stamp ok');
