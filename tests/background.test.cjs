// Background playback on iOS: a streamed vault track switches to the in-memory copy when the app is hidden.
const assert = require('assert'), fs = require('fs'), vm = require('vm');
const src = fs.readFileSync(__dirname + '/../background.js', 'utf8');
function env() {
  const L = {}, on = (k, f) => (L[k] = L[k] || []).push(f), fire = (k, e) => (L[k] || []).slice().forEach(f => f(e));
  const audio = { src: 'https://x/__vault_audio__/abc', currentSrc: '', currentTime: 42, paused: false, ended: false, playbackRate: 1, duration: 200, played: 0,
    addEventListener: (k, f) => on('a:' + k, f), removeEventListener: (k, f) => { L['a:' + k] = (L['a:' + k] || []).filter(x => x !== f); },
    load() { this._t = 0; }, play() { this.played++; return Promise.resolve(); } };
  class HTMLMediaElement { get currentTime() { return this._t; } set currentTime(v) { this._t = v; } }
  { const t0 = audio.currentTime; delete audio.currentTime; Object.setPrototypeOf(audio, HTMLMediaElement.prototype); audio.currentTime = t0; }
  const doc = { hidden: false, getElementById: () => audio, addEventListener: (k, f) => on('d:' + k, f) };
  const held = [];
  const t = { id: 't1', vault: { id: 't1', parts: [] } };
  const ctx = { HTMLMediaElement, document: doc, navigator: { userAgent: 'iPhone', platform: 'iPhone', maxTouchPoints: 5, audioSession: { type: 'auto' } },
    URL: { createObjectURL: () => 'blob:1', revokeObjectURL() {} }, setTimeout: (f, n) => { if (n !== 30000) f(); }, clearTimeout() {}, addEventListener: (k, f) => on('w:' + k, f),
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
  // A seek on a streamed song that isn't in memory yet waits, silently, and then lands on the second that was asked for.
  const mk = () => { const e = env(); e.doc.documentElement = { classList: { add() {}, remove() {} } }; let done; e.ctx.AfterhoursVault.holdBlob = () => new Promise((r, x) => { done = r; e.fail = x; }); e.ready = () => { done({ size: 1 }); return new Promise(r => setImmediate(r)); }; e.audio.muted = false; e.ctx.setTimeout = () => 0; return e; };
  { const e = mk(); e.audio.currentTime = 80; e.fire('a:seeking'); assert.ok(e.audio.muted, 'the wrong part of the song is never heard'); assert.strictEqual(e.audio.currentTime, 80);
    e.audio.currentTime = 95; e.fire('a:seeking'); assert.ok(e.ctx.AfterhoursBackground.state().waiting); await e.ready(); assert.strictEqual(e.audio.src, 'blob:1'); assert.strictEqual(e.audio.muted, false); e.fire('a:loadedmetadata'); assert.strictEqual(e.audio.currentTime, 95, 'the latest seek wins'); }
  { const e = mk(); e.audio.muted = true; e.audio.currentTime = 80; e.fire('a:seeking'); await e.ready(); assert.strictEqual(e.audio.muted, true, 'your own mute stays'); }
  { const e = mk(); e.audio.currentTime = 80; e.fire('a:seeking'); e.fail(Error('offline')); await new Promise(r => setImmediate(r)); assert.strictEqual(e.audio.muted, false, 'a failed download does not leave the player muted'); assert.ok(!e.ctx.AfterhoursBackground.state().waiting); }
  { const e = mk(); e.audio.currentTime = 0; e.fire('a:seeking'); assert.ok(!e.ctx.AfterhoursBackground.state().waiting, 'restarting a song needs no wait'); }
  { const e = mk(); e.audio.currentTime = 80; e.fire('a:seeking'); e.audio.src = 'blob:other'; e.fire('a:loadstart'); assert.strictEqual(e.audio.muted, false, 'another song ends the wait'); await e.ready(); assert.strictEqual(e.audio.src, 'blob:other'); }
  { const e = mk(); e.audio.currentTime = 80; e.fire('a:seeking'); let stopped = 0; e.audio.ended = e.audio.paused = true; const ev = { target: e.audio, stopImmediatePropagation() { stopped++; } }; e.fire('w:pause', ev); e.fire('w:ended', ev);
    assert.strictEqual(stopped, 2, 'a guessed position past the end does not end the song'); e.audio.ended = false; await e.ready(); e.fire('a:loadedmetadata'); assert.strictEqual(e.audio.played, 1, 'and it plays on'); assert.strictEqual(e.audio.currentTime, 80);
    e.audio.ended = true; e.fire('w:ended', ev); assert.strictEqual(stopped, 2, 'a real ending is left alone'); }
  // iOS reports a normal ending when the rest of a streamed song cannot be downloaded.
  const cut = at => { const e = mk(); e.ctx.current.duration = 200; e.audio.currentTime = at; e.audio.ended = e.audio.paused = true; e.stopped = 0; const ev = { target: e.audio, stopImmediatePropagation() { e.stopped++; } }; e.fire('w:pause', ev); e.fire('w:ended', ev); return e; };
  { const e = cut(17); assert.strictEqual(e.stopped, 2, 'a cut song has not ended'); e.audio.ended = false; await e.ready(); e.fire('a:loadedmetadata'); assert.strictEqual(e.audio.currentTime, 17, 'goes on where it was cut'); assert.strictEqual(e.audio.played, 1); assert.strictEqual(e.audio.muted, false); }
  { const e = cut(198.5); assert.strictEqual(e.stopped, 0, 'a real ending moves on'); assert.ok(!e.ctx.AfterhoursBackground.state().waiting); }
  { const e = mk(), timers = []; e.ctx.setTimeout = f => timers.push(f); let skipped = 0; Object.assign(e.ctx, { next: () => skipped++, toast() {}, dispatchEvent() {}, Event: class {}, settings: { autoNext: true } }); e.ctx.current.duration = 200; e.audio.currentTime = 17; e.audio.ended = e.audio.paused = true; e.fire('w:ended', { target: e.audio, stopImmediatePropagation() {} });
    e.fail(Error('502')); await new Promise(r => setImmediate(r)); assert.ok(e.ctx.AfterhoursBackground.state().waiting, 'one failure is not the end'); assert.strictEqual(skipped, 0); timers[1](); assert.strictEqual(skipped, 1, 'after a minute the music moves on'); assert.strictEqual(e.audio.muted, false); }
  // Or iOS never reports an ending and just waits on the broken stream, for ever, although the song is in memory by now.
  const stall = (ready, change) => { const e = mk(), timers = []; let now = 0; e.ctx.Date = { now: () => now }; e.ctx.setTimeout = (f, ms) => { timers.push({ f, at: now + ms }); return timers.length; }; e.ctx.AfterhoursVault.heldNow = () => (now >= ready ? { size: 1 } : null);
    e.ctx.current.duration = 200; e.audio.currentTime = 17; e.audio.readyState = 2; e.fire('a:waiting'); e.run = to => { while (true) { const i = timers.findIndex(x => x.at <= to); if (i < 0) break; const [x] = timers.splice(i, 1); now = Math.max(now, x.at); change?.(e, now); x.f(); } now = to; }; return e; };
  { const e = stall(6000); e.run(5000); assert.ok(e.audio.src.includes('__vault_audio__'), 'the stream gets its chance'); e.run(8000); assert.strictEqual(e.audio.src, 'blob:1', 'a stuck stream is left for the copy in memory'); e.fire('a:loadedmetadata'); assert.strictEqual(e.audio.currentTime, 17); assert.strictEqual(e.audio.played, 1); }
  { const e = stall(3000, (e, now) => { if (now > 1000) e.audio.readyState = 4; }); e.run(9000); assert.ok(e.audio.src.includes('__vault_audio__'), 'a stream that goes on is left alone'); }
  { const e = stall(3000, e => { e.audio.paused = true; }); e.run(9000); assert.ok(e.audio.src.includes('__vault_audio__'), 'a pause is respected'); }
  { const e = stall(1e9); e.run(19000); assert.ok(!e.ctx.AfterhoursBackground.state().waiting); e.run(21500); assert.ok(e.ctx.AfterhoursBackground.state().waiting, 'after 20 s it is treated as cut off, so it cannot wait for ever'); }
  // A seek must not reach the stream: Apple's parser then searches it for ever, long after the player has moved on.
  { const e = mk(); e.audio.readyState = 4; e.audio.currentTime = 80; assert.strictEqual(e.audio._t, 42, 'the stream is not asked to seek'); assert.strictEqual(e.audio.currentTime, 80, 'the clock shows the place you asked for'); assert.ok(e.audio.muted);
    e.audio.currentTime = 95; assert.strictEqual(e.audio._t, 42); await e.ready(); assert.strictEqual(e.audio.src, 'blob:1'); e.fire('a:loadedmetadata'); assert.strictEqual(e.audio._t, 95); assert.strictEqual(e.audio.played, 1); assert.strictEqual(e.audio.muted, false);
    e.audio.currentTime = 20; assert.strictEqual(e.audio._t, 20, 'in memory a seek is direct'); }
  { const e = mk(); let said = 0; e.ctx.toast = () => said++; e.audio.readyState = 4; e.audio.currentTime = 80; e.fail(Error('offline')); await new Promise(r => setImmediate(r)); assert.strictEqual(e.audio.currentTime, 42, 'if the song cannot be fetched, it plays on where it was'); assert.strictEqual(said, 1, 'and says so'); assert.strictEqual(e.audio.muted, false); }
  { const e = mk(), told = []; e.ctx.AfterhoursPlaylog = { asked: v => told.push(v) }; e.audio.readyState = 4; e.audio.currentTime = 80; e.audio.currentTime = 40; e.fail(Error('offline')); await new Promise(r => setImmediate(r)); assert.deepStrictEqual(told, [80, 40, 42], 'the rewind alarm hears of every wanted move, also the way back'); }
  { const e = mk(); e.audio.readyState = 4; e.audio.fastSeek?.(70); assert.strictEqual(e.audio.currentTime, 70, 'the lock-screen slider takes the same way'); assert.strictEqual(e.audio._t, 42); }
  console.log('background.test ok');
})().catch(e => { console.error(e); process.exit(1); });
