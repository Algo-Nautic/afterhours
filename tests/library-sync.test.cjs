// Favourites and playlists across devices: nothing added is lost, deletions travel, a wiped device never deletes.
const assert = require('assert'), { refOf, stamp, merge, prune, part, live, SHARDS } = require('../library-sync.js');
const P = (id, name, refs) => ({ id, name, refs }), names = e => Object.keys(e).filter(k => live(e[k])).sort();
// one device, against a pretend server
const server = () => ({ v: null }), device = () => ({ fav: new Set(), pl: [], e: null, b: {} });
let clock = 1000; const tick = () => (clock += 10);
function sync(d, s) {
  const st = stamp(d.e, d.fav, d.pl, tick(), !d.e); d.e = st.entries; const m = merge(d.e, s.v, d.b);
  d.e = m.value; if (m.push || !s.v) s.v = JSON.parse(JSON.stringify(m.value)); d.b = JSON.parse(JSON.stringify(m.value));
  d.fav = new Set(names(d.e).filter(k => k[0] === 'f').map(k => k.slice(2))); d.pl = names(d.e).filter(k => k[0] === 'p').map(k => P(k.slice(2), d.e[k].n, [...d.e[k].r])); return m;
}
{ const s = server(), a = device(), b = device(); a.fav.add('vault-1'); a.pl.push(P('x', 'Mix', ['vault-1', 'vault-2'])); b.fav.add('vault-9');
  sync(a, s); sync(b, s); sync(a, s); assert.deepStrictEqual([...a.fav].sort(), ['vault-1', 'vault-9'], 'first sync joins both'); assert.deepStrictEqual(a.fav, b.fav); assert.deepStrictEqual(b.pl[0].refs, ['vault-1', 'vault-2']);
  a.fav.delete('vault-9'); sync(a, s); sync(b, s); assert.deepStrictEqual([...b.fav], ['vault-1'], 'taking a favourite back travels');
  // both edit the same playlist while apart
  a.pl[0].refs.push('vault-3'); a.pl[0].refs.splice(0, 1); b.pl[0].refs.push('vault-4'); b.pl[0].name = 'Mix 2'; sync(a, s); sync(b, s); sync(a, s);
  assert.deepStrictEqual(b.pl[0].refs, ['vault-2', 'vault-3', 'vault-4']); assert.deepStrictEqual(a.pl, b.pl, 'both devices agree'); assert.strictEqual(a.pl[0].name, 'Mix 2');
  assert.ok(!sync(a, s).push && !sync(b, s).pull, 'and then stay quiet');
  // a phone whose storage was cleared completely
  const wiped = device(); sync(wiped, s); assert.deepStrictEqual(wiped.pl, a.pl, 'comes back whole'); assert.deepStrictEqual(wiped.fav, a.fav);
  a.pl = []; sync(a, s); sync(b, s); assert.strictEqual(b.pl.length, 0, 'deleting a playlist travels'); assert.deepStrictEqual(s.v['p:x'].r.length, 3, 'its songs are kept for a while');
  const old = device(); old.pl.push(P('x', 'Mix', ['vault-1'])); old.fav.add('vault-9'); sync(old, s); assert.strictEqual(old.pl.length, 0, 'a device that was away does not bring deleted things back'); assert.ok(!old.fav.has('vault-9')); }
{ const s = server(), a = device(); for (let i = 0; i < 8; i++) a.fav.add('vault-' + i); sync(a, s); a.fav.clear(); const r = stamp(a.e, a.fav, a.pl, tick()); assert.ok(r.lost && !r.changed, 'everything gone at once is lost storage'); sync(a, s); assert.strictEqual(a.fav.size, 8, 'and is restored'); }
{ const s = server(), a = device(); a.fav.add('vault-1'); sync(a, s); a.fav.clear(); sync(a, s); assert.strictEqual(a.fav.size, 0, 'removing the only favourite is respected'); }
{ // a playlist the app imports by itself never overwrites the version you edited
  const s = server(), a = device(), b = device(); a.pl.push(P('import-1', 'Road', ['request-1', 'request-2'])); sync(a, s); a.pl[0].refs = ['request-2']; sync(a, s);
  b.fav.add('vault-5'); sync(b, server()); b.pl.push(P('import-1', 'Road', ['request-1', 'request-2'])); sync(b, s); assert.deepStrictEqual(b.pl.find(p => p.id === 'import-1').refs, ['request-2']); }
assert.strictEqual(refOf('vault-ab'), 'vault-ab'); assert.strictEqual(refOf('metadata-1', { title: 'A', artist: 'B' }), 'm:["A","B",""]'); assert.strictEqual(refOf('local-1', { title: 'A' }), null, 'files that exist only here are not sent');
{ const e = { a: { x: 1, at: 1e12, n: 'n', r: ['v'] }, b: { on: 1, at: 1e12 } }; prune(e, 1e12 + 31 * 864e5); assert.deepStrictEqual(e.a.r, []); prune(e, 1e12 + 401 * 864e5); assert.ok(!e.a && e.b); }
{ const e = Object.fromEntries(Array.from({ length: 400 }, (_, i) => ['f:vault-' + i, { on: 1, at: 1 }])), n = Array.from({ length: SHARDS }, (_, i) => Object.keys(part(e, i)).length); assert.strictEqual(n.reduce((a, b) => a + b), 400); assert.ok(Math.min(...n) > 50, 'evenly split'); }
{ // 2,000 favourites and 40 playlists of 100 songs fit the Worker's 60,000 characters per document
  const c = require('crypto'), lib = Array.from({ length: 5000 }, () => 'vault-' + c.randomUUID()), e = {}; for (let i = 0; i < 2000; i++) e['f:' + lib[i]] = { on: 1, at: Date.now() }; for (let i = 0; i < 40; i++) e['p:' + c.randomUUID()] = { n: 'List ' + i, at: Date.now(), r: lib.slice(i * 100, i * 100 + 100) };
  // Keys are spread by chance: with four documents one in several libraries went over. Six leave room.
  for (let i = 0; i < SHARDS; i++) { const size = require('zlib').deflateRawSync(JSON.stringify({ v: 1, data: part(e, i) })).length * 4 / 3; assert.ok(size < 60000, 'document ' + i + ' is ' + size); } }
// 300 random histories on three devices always end in agreement, with every addition that nobody removed
let seed = 7; const rnd = n => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) % n;
for (let run = 0; run < 300; run++) { const s = server(), d = [device(), device(), device()], removed = new Set(), added = new Set();
  for (let i = 0; i < 40; i++) { const x = d[rnd(3)], id = 'vault-' + rnd(12), p = x.pl.find(p => p.id === 'q'); const op = rnd(5);
    if (op === 0) { x.fav.has(id) ? x.fav.delete(id) : x.fav.add(id); } else if (op === 1) { if (p) { if (!p.refs.includes(id)) p.refs.push(id); } else x.pl.push(P('q', 'Q', [id])); added.add(id); } else if (op === 2 && p?.refs.includes(id)) { p.refs = p.refs.filter(r => r !== id); removed.add(id); } else sync(x, s); }
  for (let k = 0; k < 3; k++) d.forEach(x => sync(x, s)); assert.deepStrictEqual(d[0].pl, d[1].pl); assert.deepStrictEqual(d[1].pl, d[2].pl); assert.deepStrictEqual([...d[0].fav].sort(), [...d[2].fav].sort());
  for (const id of added) if (!removed.has(id)) assert.ok(d[0].pl[0].refs.includes(id), 'lost ' + id + ' in run ' + run); }
console.log('library-sync ok');
