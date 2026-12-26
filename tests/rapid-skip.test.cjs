'use strict';
// Tapping Next several times quickly (iPhone widget) must never empty the player or the Now Playing metadata,
// and every tap must move one song further. Runs the real playTrack/next/previous, widget sync and background.js together.
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const app = read('app.js').split('\n'), line = p => { const l = app.find(x => x.startsWith(p)); assert(l, p); return l; };
const appSrc = ['let loadingTrack=', 'function stopAudio', 'async function playTrack', 'function toggle', 'let histBack', 'function navigate', 'const blocked', 'function histTrack', 'function autoPicks', 'let queueAtPrev', 'function userQueued', 'function next', 'let shuffleNext', 'let shuffleLine', 'function previous'].map(line).join('\n');
const syncSrc = read('mobile.js').split('\n').find(l => l.includes('function syncMediaSession'));
const tick = async () => { for (let i = 0; i < 30; i++) await null; };

function make(hidden, ready = []) {
  const held = [...ready]; // like vault.js: a fetched song stays in memory
  const L = {}, handlers = {}, seen = [], gates = {}, played = [];
  let md = null, state = 'none', emptied = 0;
  const fire = k => (L[k] || []).forEach(f => f());
  const audio = { _src: 'blob:old', get src() { return this._src; }, set src(v) { this._src = v; this.paused = true; Promise.resolve().then(() => fire('loadstart')); }, get currentSrc() { return this._src; },
    currentTime: 50, paused: false, muted: false, loop: false, duration: 200, error: null,
    addEventListener: (k, f) => (L[k] = L[k] || []).push(f), removeEventListener() {}, load() {}, pause() { this.paused = true; },
    removeAttribute() { this._src = ''; emptied++; }, play() { this.paused = false; return Promise.resolve(); } };
  const ms = { get metadata() { return md; }, set metadata(v) { md = v; seen.push(v && v.title); }, get playbackState() { return state; }, set playbackState(v) { state = v; seen.push('state:' + v); }, setActionHandler(a, h) { handlers[a] = h; } };
  const T = n => ({ id: 't' + n, title: 'Song ' + n, artist: 'A', vault: { id: 't' + n } }), all = [1, 2, 3, 4, 5, 6].map(T);
  const fetchBlob = v => held.includes(v.id) ? Promise.resolve({ id: v.id }) : new Promise((res, rej) => (gates[v.id] = gates[v.id] || []).push({ res: () => res({ id: v.id }), rej }));
  const ctx = { document: { hidden, getElementById: () => audio, addEventListener() {} }, location: { href: 'https://x/' }, navigator: { userAgent: 'iPhone', platform: 'iPhone', mediaSession: ms },
    MediaMetadata: function (m) { Object.assign(this, m); }, URL: Object.assign(function (p, b) { this.href = b + p; }, { createObjectURL: b => b.id ? 'blob:' + b.id : 'blob:silence', revokeObjectURL() {} }),
    setTimeout: (f, n) => { if (n === 150) Promise.resolve().then(f); return 0; }, clearTimeout() {}, addEventListener() {}, dispatchEvent() {}, Event: function () {}, CustomEvent: function () {}, AbortController, performance, Math, audio, Blob, ArrayBuffer, DataView,
    playable: () => true, playSource: () => all, trackBy: id => all.find(t => t.id === id), persist() {}, save() {}, loadLyrics() {}, toast() {},
    AfterhoursVault: { holdBlob: fetchBlob, audioBlob: fetchBlob, openStream: async () => null, closeStream() {} } };
  ctx.window = ctx; ctx.all = all; vm.createContext(ctx);
  vm.runInContext(`let current=all[0],tracks=all,queue=[],settings={},recent=[],playRequest=1,pendingPlayTiming=null,vaultFetch=null,objectURL=null,mediaTrack=null;
${syncSrc}\nfunction renderNow(){syncMediaSession()}\nfunction render(){renderNow()}\n${appSrc}\nrenderNow();`, ctx);
  require('./lib/queue-door.cjs')(ctx);
  vm.runInContext(read('background.js'), ctx);
  return { ctx, audio, ms, handlers, seen, played, press: a => handlers[a]({}), cur: () => vm.runInContext('current&&current.id', ctx), loading: () => vm.runInContext('loadingTrack&&loadingTrack.id', ctx), emptied: () => emptied,
    open: async id => { held.push(id); (gates[id] || []).forEach(g => g.res()); await tick(); }, fail: async id => { (gates[id] || []).forEach(g => g.rej(Error('net'))); await tick(); } };
}
const alive = (s, m) => {
  assert.strictEqual(s.emptied(), 0, m + ': player never emptied');
  assert(!s.seen.includes(null) && !s.seen.includes('state:none') && !s.seen.includes('state:paused'), m + ': widget never cleared: ' + s.seen);
  assert.strictEqual(s.audio.paused, false, m + ': never goes silent-paused');
};
(async () => {
  for (const hidden of [true, false]) for (const spaced of [true, false]) {
    const m = `${hidden ? 'locked' : 'open'}, ${spaced ? 'spaced' : 'burst'}`, s = make(hidden); s.seen.length = 0;
    for (let i = 0; i < 4; i++) { s.press('nexttrack'); if (spaced) { await tick(); assert.strictEqual(s.ms.metadata.title, 'Song ' + (i + 2), m); assert.match(s.ms.metadata.artist, /loading/); } }
    await tick(); alive(s, m); assert(!s.audio.muted && s.audio.loop && s.audio.src === 'blob:silence', m + ': a looping silent clip plays (not a muted song: iOS suspends a muted page)');
    for (const id of ['t3', 't2', 't4']) await s.open(id); // skipped songs arriving late change nothing
    assert.notStrictEqual(s.cur(), 't2', m);
    await s.open('t5');
    assert.strictEqual(s.cur(), 't5', m); assert.strictEqual(s.audio.src, 'blob:t5', m); alive(s, m);
    assert.strictEqual(s.ms.metadata.title, 'Song 5'); assert.strictEqual(s.ms.metadata.artist, 'A', m + ': loading label gone');
    assert(!s.audio.muted && !s.audio.loop, m + ': audible again, no loop');
  }
  { // locked, first target already in memory, second tap lands before the switch has finished
    const s = make(true, ['t2']); s.seen.length = 0; s.press('nexttrack');
    for (let i = 0; i < 200 && s.loading() !== 't2'; i++) await null;
    assert.strictEqual(s.loading(), 't2'); s.press('nexttrack'); await tick();
    assert.strictEqual(s.ms.metadata.title, 'Song 3'); alive(s, 'mid-switch');
    await s.open('t3'); assert.strictEqual(s.cur(), 't3'); assert(!s.audio.muted); alive(s, 'mid-switch done');
  }
  { // open app: previous while loading steps back from the loading song
    const s = make(false); s.press('nexttrack'); s.press('nexttrack'); await tick(); s.press('previoustrack'); await tick();
    assert.strictEqual(s.loading(), 't2'); await s.open('t2'); assert.strictEqual(s.cur(), 't2');
  }
  { // a song that fails to load stops cleanly: not muted or looping for the next one
    const s = make(false); s.press('nexttrack'); await tick(); await s.fail('t2');
    assert.strictEqual(s.loading(), null); assert(!s.audio.muted && !s.audio.loop && s.audio.paused);
  }
  { // the user's own mute survives a skip
    const s = make(false); s.audio.muted = true; s.press('nexttrack'); await tick(); await s.open('t2'); assert(s.audio.muted && !s.audio.loop);
  }
  { // locked, a song ends on its own and the next one is not in memory yet: silence keeps the page awake (not muted, not paused)
    const s = make(true); s.audio.paused = true; s.audio.currentTime = 200; // 'ended'
    vm.runInContext('next()', s.ctx); await tick();
    assert.strictEqual(s.audio.src, 'blob:silence'); assert(!s.audio.muted && !s.audio.paused && s.audio.loop, 'silent clip playing');
    assert.strictEqual(s.ms.metadata.title, 'Song 2'); assert.notStrictEqual(s.ms.playbackState, 'none');
    await s.open('t2'); assert.strictEqual(s.cur(), 't2'); assert.strictEqual(s.audio.src, 'blob:t2'); assert(!s.audio.paused && !s.audio.loop && !s.audio.muted);
  }
  { // locked widget Next, then Previous before it loads: the old song comes back where it was
    const s = make(true); s.audio.currentTime = 1; s.press('nexttrack'); await tick();
    assert.strictEqual(s.audio.src, 'blob:silence');
    s.press('previoustrack'); await tick(); await s.open('t1');
    assert.strictEqual(s.cur(), 't1'); assert.strictEqual(s.audio.src, 'blob:t1'); assert(!s.audio.loop);
  }
  for (const hidden of [false, true]) { // Next, Previous, Next lands on the same song again (shuffle too), app open and locked
    const s = make(hidden, ['t1', 't2', 't3', 't4', 't5', 't6']); vm.runInContext('settings.shuffle=true', s.ctx);
    const seq = [];
    for (const a of ['nexttrack', 'nexttrack', 'previoustrack', 'previoustrack', 'nexttrack', 'nexttrack']) {
      s.audio.currentTime = 1; s.press(a); for (let i = 0; i < 400 && s.loading(); i++) await null; await tick(); seq.push(s.cur());
    }
    const m = (hidden ? 'locked' : 'open') + ' ' + seq;
    assert.strictEqual(seq[2], seq[0], m + ': prev returns to the song before'); assert.strictEqual(seq[3], 't1', m + ': prev again returns to the first song');
    assert.strictEqual(seq[4], seq[0], m + ': next replays the same forward song'); assert.strictEqual(seq[5], seq[1], m);
    // tapping another song starts a new branch: Next is fresh, Previous returns to where you were
    vm.runInContext(`playTrack(all.find(t=>t.id!=='${seq[5]}'))`, s.ctx); await tick(); s.audio.currentTime = 1; s.press('previoustrack'); for (let i = 0; i < 400 && s.loading(); i++) await null; await tick();
    assert.strictEqual(s.cur(), seq[5], m + ': prev after a tap goes back to the song before the tap');
  }
  for (const hidden of [false, true]) { // songs already queued wait while you step back; a song queued after Previous goes first
    const s = make(hidden, ['t1', 't2', 't3', 't4', 't5', 't6']); vm.runInContext("queue.push('t4','t5')", s.ctx);
    const go = async a => { s.audio.currentTime = 1; s.press(a); for (let i = 0; i < 400 && s.loading(); i++) await null; await tick(); return s.cur(); };
    const m = hidden ? 'locked' : 'open';
    assert.strictEqual(await go('nexttrack'), 't4', m); assert.strictEqual(await go('previoustrack'), 't1', m);
    assert.strictEqual(await go('nexttrack'), 't4', m + ': next returns to the song you stepped back from'); assert.strictEqual(await go('nexttrack'), 't5', m + ': then the queue continues');
    assert.strictEqual(await go('previoustrack'), 't4', m); vm.runInContext("queue.unshift('t6')", s.ctx);
    assert.strictEqual(await go('nexttrack'), 't6', m + ': a song queued after Previous plays first');
  }
  console.log('rapid-skip.test ok');
})().catch(e => { console.error(e); process.exit(1); });
