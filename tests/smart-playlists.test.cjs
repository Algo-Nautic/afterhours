'use strict';
const assert = require('node:assert'); globalThis.window = undefined;
require('../library-audit.js'); const { syncRules } = globalThis.AfterhoursLibraryAudit, { matchRules } = require('../taste-rules.js'), { plan } = require('../offline-lists.js');
const lib = 'abcd'.split('').map(x => ({ id: 'vault-' + x, title: x, artist: x, quality: 'FLAC', vault: {} }));
const world = (rule, playlists = []) => { const rules = { r: rule }, c = { playlists, rules, library: lib, journal: { tracks: {} }, key: t => t.id, favorite: () => false, matchRules, setRule: (id, v) => { rules[id] = v; } }; return { c, run: x => syncRules({ ...c, ...x }), pl: () => playlists.find(p => p.id === 'sync-r') }; };
const rule = { name: 'Fresh', quality: 'all', played: 'unheard', limit: 25 };
// two devices with the same rule build the same playlist, without any opt-in on the second
const one = world({ ...rule, live: true }), two = world({ ...rule, live: true }); one.run(); two.run();
assert.deepStrictEqual(one.pl(), two.pl()); assert.strictEqual(one.pl().ids.length, 4); assert.strictEqual(one.pl().autoSync, 'r');
assert.deepStrictEqual(one.run(), { updated: [], created: [], released: [], removed: [], skipped: [] }, 'nothing to do the second time');
one.c.journal.tracks['vault-a'] = { count: 1 }; one.run(); assert.strictEqual(one.pl().ids.length, 3, 'a played song leaves by itself');
// a locked library must not replace the list with demo songs, or empty it
one.run({ library: [{ id: 'demo-1', title: 'x', artist: 'y', quality: 'MP3' }] }); one.run({ library: [] }); assert.strictEqual(one.pl().ids.length, 3);
// all songs heard: really empty is allowed
const none = world({ ...rule, live: true }); none.run(); for (const t of lib) none.c.journal.tracks[t.id] = { count: 1 }; none.run(); assert.deepStrictEqual(none.pl().ids, []);
// off keeps an ordinary playlist; removed goes away; a deleted rule leaves the songs
two.c.rules.r.live = 'kept'; two.run(); assert.strictEqual(two.pl().autoSync, undefined); assert.strictEqual(two.pl().ids.length, 4);
one.c.rules.r.live = 0; one.run(); assert.strictEqual(one.pl(), undefined);
none.c.rules.r = { deleted: true }; none.run(); assert(none.pl() && !none.pl().autoSync);
// a rule that was never a playlist stays only a rule; one switched on in the old way moves over
const plain = world(rule); plain.run(); assert.strictEqual(plain.pl(), undefined);
const old = world(rule, [{ id: 'sync-r', name: '⟳ Fresh', ids: ['vault-a'], autoSync: 'r' }]); old.run(); assert.strictEqual(old.c.rules.r.live, true); assert.strictEqual(old.pl().ids.length, 4);
// an ordinary playlist is never touched
const mine = { id: 'mine', name: 'Mine', ids: ['vault-a'] }, w = world({ ...rule, live: true }, [mine]); w.run(); assert.deepStrictEqual(mine, { id: 'mine', name: 'Mine', ids: ['vault-a'] });
// offline: follows the list, spares songs kept by hand, forgets deleted lists
const P = [{ id: 'p', ids: ['a', 'b'] }, { id: 'q', ids: ['b', 'c'] }];
assert.deepStrictEqual(plan({ kept: ['p'], auto: [], playlists: P, have: ['a', 'z'] }), { kept: ['p'], add: ['b'], drop: [], auto: ['b'] });
assert.deepStrictEqual(plan({ kept: ['q'], auto: ['x', 'b'], playlists: P, have: ['x', 'b', 'c', 'z'] }), { kept: ['q'], add: [], drop: ['x'], auto: ['b'] });
assert.deepStrictEqual(plan({ kept: ['gone'], auto: ['b'], playlists: P, have: ['b', 'z'] }), { kept: [], add: [], drop: ['b'], auto: [] });
console.log('smart playlists ok');
