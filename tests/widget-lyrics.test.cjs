// Lyrics on the lock screen: the widget's second line follows the synced lyric line, the artist before the first line.
const assert = require('assert'), fs = require('fs'), vm = require('vm');
const src = fs.readFileSync(__dirname + '/../widget-lyrics.js', 'utf8');
const L = {}, audio = { currentTime: 0, addEventListener: (k, f) => (L[k] = L[k] || []).push(f) };
const md = { title: 'Song', artist: 'Band', album: 'X', artwork: [] }, store = {};
const ctx = { navigator: { userAgent: 'iPhone', platform: 'iPhone', maxTouchPoints: 5, mediaSession: { metadata: md } },
  document: { readyState: 'complete', getElementById: id => (id === 'audio' ? audio : null) },
  localStorage: { getItem: k => store[k] ?? null, setItem: (k, v) => (store[k] = v) }, setTimeout() {},
  current: { id: 'a', title: 'Song', artist: 'Band' }, lyricLines: [{ time: 5, text: 'first line' }, { time: 10, text: 'second line' }] };
ctx.window = ctx; vm.createContext(ctx); vm.runInContext(src, ctx);
const tick = t => { audio.currentTime = t; L.timeupdate.forEach(f => f()); };
tick(1); assert.strictEqual(md.artist, 'Band');
tick(6); assert.strictEqual(md.artist, '♪ first line');
tick(12); assert.strictEqual(md.artist, '♪ second line');
ctx.window.AfterhoursSkip = { loading: () => true }; tick(6); assert.strictEqual(md.artist, '♪ second line', 'left alone while next loads');
ctx.window.AfterhoursSkip = null;
store['afterhours:widget-lyrics'] = '0'; tick(6); assert.strictEqual(md.artist, 'Band', 'off in Settings');
console.log('widget-lyrics.test ok');
