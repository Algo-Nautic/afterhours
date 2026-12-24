// Background playback on iOS: a streamed vault track switches to the in-memory copy when the app is hidden.
const assert = require('assert'), fs = require('fs'), vm = require('vm');
const src = fs.readFileSync(__dirname + '/../background.js', 'utf8');
function env() {
  const L = {}, on = (k, f) => (L[k] = L[k] || []).push(f), fire = k => (L[k] || []).slice().forEach(f => f());
  const audio = { src: 'https://x/__vault_audio__/abc', currentSrc: '', currentTime: 42, paused: false, ended: false, playbackRate: 1, duration: 200, played: 0,
    addEventListener: (k, f) => on('a:' + k, f), removeEventListener: (k, f) => { L['a:' + k] = (L['a:' + k] || []).filter(x => x !== f); },
    load() { this.currentTime = 0; }, play() { this.played++; return Promise.resolve(); } };
  const doc = { hidden: false, getElementById: () => audio, addEventListener: (k, f) => on('d:' + k, f) };
  const held = [];
  const t = { id: 't1', vault: { id: 't1', parts: [] } };
  const ctx = { document: doc, navigator: { userAgent: 'iPhone', platform: 'iPhone', maxTouchPoints: 5, audioSession: { type: 'auto' } },
    URL: { createObjectURL: () => 'blob:1', revokeObjectURL() {} }, setTimeout: (f, n) => { if (n !== 30000) f(); }, clearTimeout() {}, addEventListener() {},
    current: t, playRequest: 1, queue: [], settings: {}, tracks: [], list: () => [], playable: () => true, trackBy: () => null,
    AfterhoursVault: { holdBlob: v => { held.push(v.id); return Promise.resolve({ size: 1 }); }, closeStream() { ctx.closed = true; } } };
  ctx.window = ctx; vm.createContext(ctx); vm.runInContext(src, ctx);
  return { ctx, audio, doc, fire, held };
}
(async () => {
  const { ctx, audio, doc, fire, held } = env();
  assert.strictEqual(ctx.navigator.audioSession.type, 'playback');
  fire('a:playing'); await null;
  assert.deepStrictEqual(held, ['t1'], 'current track held after it starts');
  doc.hidden = true; fire('d:visibilitychange'); await new Promise(r => setImmediate(r));
  assert.strictEqual(audio.src, 'blob:1', 'switched to the in-memory copy');
  fire('a:loadedmetadata');
  assert.strictEqual(audio.currentTime, 42, 'same position');
  assert.strictEqual(audio.played, 1, 'kept playing');
  assert.ok(ctx.closed, 'stream closed');
  console.log('background.test ok');
})().catch(e => { console.error(e); process.exit(1); });
