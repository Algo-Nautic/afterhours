const assert = require('assert');
const { summarize, kindOf, median } = require('../insight.js');
assert.strictEqual(kindOf('pl:x'), 'pl'); assert.strictEqual(kindOf('requestAll'), 'library'); assert.strictEqual(kindOf('artist:A'), 'artist');
assert.strictEqual(median([3, 1, 2]), 2); assert.strictEqual(median([]), null);
const now = Date.UTC(2026, 11, 17, 12);
const ev = [
 { id: 1, startedAt: now - 1e5, listenedSeconds: 120, completed: true, ctx: { k: 'pl', n: 'Late drives' }, via: 'tap', dev: 'phone', bgSec: 60, seeks: 2 },
 { id: 2, startedAt: now - 2e5, listenedSeconds: 10, earlySkip: true, endPos: 10, ctx: { k: 'library' }, via: 'auto', dev: 'desktop', seeks: 0 },
 { id: 3, startedAt: now - 40 * 864e5, listenedSeconds: 999 } // outside 30 days
];
const s = summarize(ev, now);
assert.strictEqual(s.events, 2); assert.strictEqual(s.rich, 2);
assert.strictEqual(Math.round(s.minutes * 60), 130);
assert.strictEqual(s.topPlaylist[0], 'Late drives');
assert.strictEqual(s.skipAt, 10); assert.strictEqual(s.skipRate, 0.5);
assert.strictEqual(s.via.tap, 1); assert.strictEqual(Math.round(s.bgMin), 1); assert.strictEqual(s.seeks, 1);
// who picks best: rates only with enough plays, the number always shown, taps are yours
const { picks, picker, ENOUGH } = require('../insight.js'), T0 = 1e12, many = (by, n, done) => Array.from({ length: n }, (_, i) => ({ by, startedAt: T0 - 1000, completed: i < done, earlySkip: i >= done }));
const p = picks([...many('flow', 40, 30), ...many('shuffle', 25, 10), ...many('dj', ENOUGH - 1, ENOUGH - 1), ...many('unknown', 50, 50), { by: 'flow', startedAt: T0 - 100 * 864e5 }, { startedAt: T0 }], T0);
assert.deepStrictEqual(p.ranked.map(x => [x.by, x.plays, x.rate]), [['flow', 40, .75], ['shuffle', 25, .4]]); assert.deepStrictEqual(p.few.map(x => x.by), ['dj']);
assert.strictEqual(picker('tap', 'flow', true), 'you'); assert.strictEqual(picker('queue', 'dj', true), 'dj'); assert.strictEqual(picker('auto', null, true), 'shuffle'); assert.strictEqual(picker('queue', null, true), 'list'); assert.strictEqual(picker('auto', null, false), 'list');
console.log('insight ok');
