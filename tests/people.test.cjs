// A pass opens only with its passphrase, and two people on one browser never meet in its storage.
const assert = require('node:assert'), P = require('../people.js');
(async () => {
 assert(P.WORDS.length >= 240 && new Set(P.WORDS).size === P.WORDS.length && P.WORDS.every(w => /^[a-z]{3,9}$/.test(w)));
 const s = P.suggest(); assert.equal(new Set(s.split(' ')).size, 6); assert.notEqual(s, P.suggest());
 assert.equal(P.tidy('  Apple-River  Stone\n'), 'apple river stone');
 const a = await P.derive('apple river', P.PASS_SALT), b = await P.derive('apple rivers', P.PASS_SALT), o = await P.derive('apple river', 'other'); assert.match(a.id, /^[0-9a-f]{64}$/); assert(a.id !== b.id && a.id !== o.id);
 const box = await P.seal(a.key, 'x', { v: 1 }); assert.deepEqual(await P.unseal(a.key, 'x', box), { v: 1 }); for (const [k, x] of [[b.key, 'x'], [o.key, 'x'], [a.key, 'y']]) await assert.rejects(P.unseal(k, x, box));
 const good = { v: 1, pid: '0123456789abcdef', name: 'Sam', token: 't', key: Buffer.alloc(32, 7).toString('base64'), importer: 'i', sync: { secret: 'a'.repeat(64), endpoint: 'https://p.test/v1/listening' } };
 assert.equal(P.passOf(good).key.length, 32); for (const bad of [{ v: 2 }, { pid: 'owner' }, { token: '' }, { key: 'AAAA' }, { sync: { secret: 'no', endpoint: 'x' } }, { sync: undefined }]) assert.throws(() => P.passOf({ ...good, ...bad }));
 const store = o => { const m = new Map(Object.entries(o)); return { get length() { return m.size; }, key: i => [...m.keys()][i], getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: k => m.delete(k), all: () => Object.fromEntries(m) }; };
 const S = store({ 'afterhours:favorites': '["a"]', 'afterhours:brain-token-v1': 'b', 'radar-banner-v1': '1', 'afterhours:cipher-lru-v1': '{}', 'afterhours:person': 'owner', other: 'z' });
 const kept = P.swap(S, 'owner', 'p1', undefined); assert.deepEqual(S.all(), { 'afterhours:cipher-lru-v1': '{}', 'afterhours:person': 'p1', other: 'z' }, 'nothing of the first person is left');
 S.setItem('afterhours:favorites', '["b"]'); const two = P.swap(S, 'p1', 'owner', kept); assert.deepEqual(two, { 'afterhours:favorites': '["b"]' });
 assert.deepEqual(S.all(), { 'afterhours:cipher-lru-v1': '{}', 'afterhours:person': 'owner', other: 'z', 'afterhours:favorites': '["a"]', 'afterhours:brain-token-v1': 'b', 'radar-banner-v1': '1' }, 'and all of it comes back');
 console.log('people ok');
})().catch(e => { console.error(e); process.exit(1); });
