'use strict';
const assert = require('node:assert'), fs = require('node:fs'), path = require('node:path'), { book, clean, move, without } = require('../queue.js'), ROOT = path.join(__dirname, '..');
// one owner. sleeves.js has its own list of pictures to draw, also called queue; app.js creates the list.
const hands = /(?<![\w.$])(?:env\.)?(?:queue|Q(?:\(\))?)\??\.(?:splice|push|unshift|shift|pop|sort|reverse|fill)\(|(?<![\w.$])(?:queue|Q)\[[^\]]*\]\s*=(?![=>])|(?<![\w.$])queue(?:\.length)?\s*=(?![=>])/, found = [];
for (const f of fs.readdirSync(ROOT).filter(f => f.endsWith('.js') && !['queue.js', 'sleeves.js'].includes(f))) fs.readFileSync(path.join(ROOT, f), 'utf8').split('\n').forEach((l, i) => { const m = hands.exec(l.replace(/^\s*\/\/.*/, '')); if (m && !(/=$/.test(m[0]) && /\b(?:const|let)\s[^;]*$/.test(l.slice(0, m.index)))) found.push(`${f}:${i + 1} ${l.slice(Math.max(0, m.index - 30), m.index + 50)}`); });
assert.deepStrictEqual(found, [], 'ask AfterhoursQueue instead of changing the queue');
assert.deepStrictEqual(clean(['a', null, '', 5, 'b']), ['a', 'b']); assert.deepStrictEqual(clean('a'), ['a']); assert.deepStrictEqual(clean(undefined), []);
assert.deepStrictEqual(move(['a', 'b', 'c'], 0, 2), ['b', 'c', 'a']); assert.deepStrictEqual(move(['a', 'b', 'c'], 2, 0), ['c', 'a', 'b']); assert.deepStrictEqual(move(['a'], 5, 0), ['a']);
// random histories against a plain model: undo gives back exactly what was there, minus what was played since
let seed = 7; const rnd = n => (seed = seed * 1103515245 + 12345 & 0x7fffffff) % n;
for (let run = 0; run < 300; run++) {
 const b = book(5); let l = [], model = [];
 for (let k = 0; k < 40; k++) {
  const r = rnd(10);
  if (r < 5) { const was = l.slice(); b.before(l); l = r < 3 ? [...l, 's' + k] : r === 3 ? move(l, rnd(l.length + 1), rnd(l.length + 1)) : l.filter((_, i) => i !== rnd(l.length + 1)); b.settle(l); if (was.join() !== l.join()) { model.push(was); if (model.length > 5) model.shift(); } }
  else if (r < 7 && l.length) { const id = l[0]; l = l.slice(1); b.also(q => without(q, [id])); model = model.map(m => { const i = m.indexOf(id); return i < 0 ? m : m.filter((_, j) => j !== i); }); }
  else if (r === 7) { l = [...l, 'dj' + k]; b.also(q => [...q, 'dj' + k]); model = model.map(m => [...m, 'dj' + k]); }
  else if (r === 9) { const got = b.back(), want = model.pop() ?? null; assert.deepStrictEqual(got, want); if (got) l = got; }
  assert.strictEqual(b.size, model.length);
 }
}
// several edits in one moment are one step
const b = book(); b.before(['a']); b.before(['a', 'b']); b.settle(['a', 'b', 'c']); assert.deepStrictEqual(b.back(), ['a']); assert.strictEqual(b.back(), null);
assert.deepStrictEqual(without(['x', 'y', 'x'], ['x']), ['y', 'x'], 'your own copy stays');
console.log('queue ok');
