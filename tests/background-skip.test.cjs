// Lock-screen next while hidden: the current song keeps playing until the next track is held, then next() runs.
const assert = require('assert'), fs = require('fs'), vm = require('vm');
const src = fs.readFileSync(__dirname + '/../background.js', 'utf8');
(async () => {
  const L = {}, on = (k, f) => (L[k] = L[k] || []).push(f);
  const audio = { src: 'blob:x', currentSrc: 'blob:x', currentTime: 50, paused: false, duration: 200, playbackRate: 1,
    addEventListener: (k, f) => on('a:' + k, f), removeEventListener() {}, load() {}, play: () => Promise.resolve() };
  const doc = { hidden: true, getElementById: () => audio, addEventListener: (k, f) => on('d:' + k, f) };
  const handlers = {}, events = [];
  let release; const gate = new Promise(r => (release = r));
  const t1 = { id: 't1', vault: { id: 't1' } }, t2 = { id: 't2', vault: { id: 't2' } };
  const ctx = { document: doc, navigator: { userAgent: 'iPhone', platform: 'iPhone', maxTouchPoints: 5,
      mediaSession: { setActionHandler(a, h) { handlers[a] = h; } } },
    URL: { createObjectURL: () => 'blob:1', revokeObjectURL() {} }, setTimeout: () => 0, clearTimeout() {}, addEventListener() {},
    current: t1, playRequest: 1, queue: [], settings: {}, tracks: [t1, t2], playSource: () => [t1, t2], playable: () => true, trackBy: () => null,
    next() { events.push('next'); }, previous() { events.push('previous'); },
    AfterhoursVault: { holdBlob: v => { events.push('hold:' + v.id); return gate; } } };
  ctx.window = ctx; vm.createContext(ctx); vm.runInContext(src, ctx);
  // pocket.js style: another module sets the handler later; it is still wrapped.
  ctx.navigator.mediaSession.setActionHandler('nexttrack', () => ctx.next());
  const p = handlers.nexttrack({});
  await null;
  assert.deepStrictEqual(events, ['hold:t2'], 'loads next track first, current song untouched');
  handlers.nexttrack({}); await null;
  assert.deepStrictEqual(events, ['hold:t2'], 'second press while loading is ignored');
  release({}); await p;
  assert.deepStrictEqual(events, ['hold:t2', 'next'], 'then switches');
  doc.hidden = false; await handlers.nexttrack({});
  assert.deepStrictEqual(events.at(-1), 'next', 'visible: plain next');
  console.log('background-skip.test ok');
})().catch(e => { console.error(e); process.exit(1); });
