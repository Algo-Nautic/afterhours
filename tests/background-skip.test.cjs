// Lock-screen next while hidden: the lock screen shows the next song as loading, the current song keeps playing,
// a second press moves one further, and the switch happens once that song is held in memory.
const assert = require('assert'), fs = require('fs'), vm = require('vm');
const src = fs.readFileSync(__dirname + '/../background.js', 'utf8');
(async () => {
  const L = {}, on = (k, f) => (L[k] = L[k] || []).push(f);
  const audio = { src: 'blob:x', currentSrc: 'blob:x', currentTime: 50, paused: false, duration: 200, playbackRate: 1,
    addEventListener: (k, f) => on('a:' + k, f), removeEventListener() {}, load() {}, play: () => Promise.resolve() };
  const doc = { hidden: true, getElementById: () => audio, addEventListener: (k, f) => on('d:' + k, f) };
  const handlers = {}, events = [], gates = {};
  const T = n => ({ id: 't' + n, title: 'Song ' + n, artist: 'A' + n, vault: { id: 't' + n } });
  const t1 = T(1), t2 = T(2), t3 = T(3), t4 = T(4);
  const ms = { metadata: { title: 'Song 1', artist: 'A1', artwork: [{ src: 'art' }] }, setActionHandler(a, h) { handlers[a] = h; } };
  const ctx = { document: doc, location: { href: 'https://x/' }, navigator: { userAgent: 'iPhone', platform: 'iPhone', maxTouchPoints: 5, mediaSession: ms },
    MediaMetadata: function (m) { Object.assign(this, m); },
    URL: Object.assign(function (p, b) { this.href = b + p; }, { createObjectURL: () => 'blob:1', revokeObjectURL() {} }),
    setTimeout: () => 0, clearTimeout() {}, addEventListener() {}, Math,
    current: t1, playRequest: 1, queue: ['t3'], settings: {}, tracks: [t1, t2, t3, t4], playSource: () => [t1, t2, t3, t4],
    playable: () => true, trackBy: id => [t1, t2, t3, t4].find(t => t.id === id), persist() { events.push('persist'); },
    playTrack(t) { events.push('play:' + t.id); }, next() { events.push('next'); }, previous() { events.push('previous'); },
    AfterhoursVault: { holdBlob: v => { events.push('hold:' + v.id); return new Promise(r => (gates[v.id] = r)); } } };
  ctx.window = ctx; vm.createContext(ctx); require('./lib/queue-door.cjs')(ctx); vm.runInContext(src, ctx);
  ctx.navigator.mediaSession.setActionHandler('nexttrack', () => ctx.next()); // set later by another module: still wrapped
  const p1 = handlers.nexttrack({}); await null;
  assert.deepStrictEqual(events, ['hold:t3'], 'queue first, current song untouched');
  assert.strictEqual(ms.metadata.title, 'Song 3'); assert.match(ms.metadata.artist, /loading/);
  assert.strictEqual(JSON.stringify(ms.metadata.artwork), '[{"src":"art"}]');
  const p2 = handlers.nexttrack({}); await null;
  assert.strictEqual(ms.metadata.title, 'Song 2', 'second press: the song after (list order after the queue)');
  gates.t3({}); await p1;
  assert.ok(!events.includes('play:t3'), 'skipped song never plays');
  gates.t2({}); await p2;
  assert.strictEqual(events.slice(-2).join(), 'persist,play:t2');
  assert.strictEqual(ctx.queue.length, 0, 'queue entries up to the target are used up');
  // previous while a next is loading: cancel and stay on the current song
  const p3 = handlers.nexttrack({}); await null;
  await handlers.previoustrack({});
  assert.strictEqual(ms.metadata.title, 'Song 1', 'restored');
  gates.t2({}); await p3;
  assert.strictEqual(events.at(-1), 'hold:t2', 'nothing played after cancel');
  doc.hidden = false; await handlers.nexttrack({});
  assert.strictEqual(events.at(-1), 'next', 'visible: plain next');
  console.log('background-skip.test ok');
})().catch(e => { console.error(e); process.exit(1); });
