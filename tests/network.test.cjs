const assert = require('node:assert'), { network } = require('../network.js');
const rig = () => { const e = { says: true, up: false, told: [], asks: 0, hold: null }; e.n = network({ says: () => e.says, reach: async () => { e.asks++; if (e.hold) await e.hold; if (!e.up) throw Error('no'); }, tell: t => e.told.push(t), later: () => 0 }); return e; };
(async () => {
  { const e = rig(); assert.equal(e.n.offline(), true, 'believed until tested'); await e.n.check(); assert.equal(e.n.offline(), true); assert.deepEqual(e.told, [], 'nothing changed, nothing said'); }
  { const e = rig(); e.up = true; await e.n.check(); assert.equal(e.n.offline(), false, 'a wrong "offline" is overruled'); await e.n.check(); assert.deepEqual(e.told, ['online'], 'said once');
    e.up = false; await e.n.check(); assert.equal(e.n.offline(), true); assert.deepEqual(e.told, ['online', 'offline'], 'a real loss is noticed'); }
  { const e = rig(); e.says = false; await e.n.check(); assert.equal(e.asks, 0, 'online costs nothing'); assert.equal(e.n.offline(), false); }
  { const e = rig(); let go; e.up = true; e.hold = new Promise(r => go = r); const a = e.n.check(); e.n.check(); assert.equal(e.asks, 1, 'one question at a time'); e.up = false; const b = e.n.changed(); e.hold = null; go(); await Promise.all([a, b]); assert.equal(e.n.offline(), true, 'an answer from before the change does not count'); }
  console.log('network tests passed');
})().catch(e => { console.error(e); process.exit(1); });
