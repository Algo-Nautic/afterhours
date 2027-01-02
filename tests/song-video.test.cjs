const assert = require('node:assert/strict');
const { people, plain, kinds, clip, pick, other, ask, bars, steady, fit } = require('../song-video.js');
const U = n => `https://video-ssl.itunes.apple.com/itunes-assets/${n}.m4v`, v = (trackName, artistName, n, s = 200) => ({ kind: 'music-video', trackName, artistName, previewUrl: U(n), trackTimeMillis: s * 1000 });
assert.equal(plain('Kesariya (From "Brahmastra")'), 'Kesariya'); assert.equal(plain('Creep - Remastered 2009'), 'Creep'); assert.equal(plain('(Intro)'), '(Intro)');
assert.equal(kinds('Live Forever'), ''); assert.equal(kinds('Creep (Live)'), 'live'); assert.equal(kinds('Kesariya (Dance Mix)'), 'mix');
// the same recording first; then another version by the same artist; never another artist
const found = [v('Kesariya (Dance Mix)', 'Pritam & Arijit Singh', 'mix'), v('Kesariya', 'Pritam, Arijit Singh & Amitabh Bhattacharya', 'short', 170), v('Kesariya', 'Pritam, Arijit Singh', 'long', 261)];
assert.equal(pick(found, { title: 'Kesariya (From "Brahmastra")', artist: 'Arijit Singh', duration: 268 }), U('long'));
assert.equal(pick(found, { title: 'Kesariya (Dance Mix)', artist: 'Pritam', duration: 196 }), U('mix'));
assert.equal(pick([v('Creep', 'TLC', 'tlc'), v('Creep (Live)', 'Radiohead', 'live')], { title: 'Creep', artist: 'Radiohead' }), U('live'));
assert.equal(pick([v('Creep', 'TLC', 'tlc')], { title: 'Creep', artist: 'Radiohead' }), ''); assert.equal(pick([v('Kesariya', 'Arijit Singh', 'k')], { title: 'Kesariya (Slowed + Reverb)', artist: 'Arijit Singh' }), U('k'));
{ const all = [v('Stranger', 'Diljit Dosanjh', 's'), v('Lover', 'Taylor Swift', 't')], t = { title: 'Lover', artist: 'Diljit Dosanjh' }; assert.equal(pick(all, t), ''); assert.deepEqual(other(all, t), { url: U('s'), of: 'Stranger' }); assert.equal(other(all, { title: 'x', artist: 'Nobody' }), null); assert.equal(other(null, t), null); assert.equal(other([v('A', 'Pritam & Arijit Singh', 'a')], { title: 'B', artist: 'Arijit Singh' }).of, 'A'); }
assert.equal(pick([v('Get Lucky', 'Pharrell Williams', 'x')], { title: 'Get Lucky (feat. Pharrell Williams)', artist: 'Daft Punk' }), U('x'));
// answers without a clip, and addresses that are not Apple's
assert.equal(pick([{ kind: 'music-video', trackName: 'A', artistName: 'B' }], { title: 'A', artist: 'B' }), '');
for (const bad of ['http://video-ssl.itunes.apple.com/a', 'https://itunes.apple.com.evil.test/a', 'https://evilitunes.apple.com.test/', 'https://u:p@video-ssl.itunes.apple.com/a', 'javascript:1', '', null]) assert.equal(clip(bad), '', String(bad));
assert.equal(pick(null, { title: 'A', artist: 'B' }), ''); assert.equal(pick([], null), '');
const q = new URL(ask({ title: 'Blinding Lights (Official)', artist: 'The Weeknd, Other' }, 'in')); assert.equal(q.searchParams.get('term'), 'The Weeknd Blinding Lights'); assert.equal(q.searchParams.get('entity'), 'musicVideo');
// black bars in the picture: black, sharp and the same on both sides, never a dark scene; the film grows just enough for where it is shown
const P = (a, n, b) => [...Array(a).fill(2), ...Array(n).fill(120), ...Array(b).fill(2)];
assert.equal(bars(P(8, 84, 8)), .08); assert.equal(bars(P(8, 83, 9)), .09); assert.equal(bars(P(8, 92, 0)), 0); assert.equal(bars(P(8, 80, 12)), 0); assert.equal(bars(P(30, 40, 30)), 0); assert.equal(bars(Array(50).fill(2)), 0); assert.equal(bars([]), 0);
assert.equal(bars([...Array(50).keys()].concat([...Array(50).keys()].reverse())), 0, 'a scene that fades to dark');
assert.equal(steady([0, .1, 0, .08, .1, .08, .1]), .1); assert.equal(steady([.19, .08, .08, .08]), .08, 'once is not enough'); assert.equal(steady([.1, .1]), 0); assert.equal(steady([.13, .13, .13, ...Array(20).fill(.1)]), .1, 'a few dark pictures do not widen it'); assert.equal(steady([]), 0);
{ const near = (a, b) => assert(Math.abs(a - b) < .01, a + ' ' + b), a = fit(390, 844, 1920, 1080, 0, 0); near(a.w, 390); near(a.h, 219.375); const b = fit(390, 844, 1920, 1080, 0, .1); near(b.w, 390); near(b.seen.h, 175.5); const c = fit(1920, 1080, 1920, 1080, .1, 0); near(c.seen.w, 1536); near(c.h, 1080); }
assert.deepEqual(people('Pritam, Arijit Singh & X'), ['Pritam, Arijit Singh & X', 'Pritam', 'Arijit Singh']); assert.deepEqual(people('Coldplay'), ['Coldplay']); assert.deepEqual(people(null), []);
console.log('song video: same recording only, Apple addresses only');
