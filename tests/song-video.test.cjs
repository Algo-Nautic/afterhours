const assert = require('node:assert/strict');
const { plain, kinds, clip, pick, ask, bars, steady, zoom } = require('../song-video.js');
const U = n => `https://video-ssl.itunes.apple.com/itunes-assets/${n}.m4v`, v = (trackName, artistName, n, s = 200) => ({ kind: 'music-video', trackName, artistName, previewUrl: U(n), trackTimeMillis: s * 1000 });
assert.equal(plain('Kesariya (From "Brahmastra")'), 'Kesariya'); assert.equal(plain('Creep - Remastered 2009'), 'Creep'); assert.equal(plain('(Intro)'), '(Intro)');
assert.equal(kinds('Live Forever'), ''); assert.equal(kinds('Creep (Live)'), 'live'); assert.equal(kinds('Kesariya (Dance Mix)'), 'mix');
// the same recording, not a remix, a cover or a live version
const found = [v('Kesariya (Dance Mix)', 'Pritam & Arijit Singh', 'mix'), v('Kesariya', 'Pritam, Arijit Singh & Amitabh Bhattacharya', 'short', 170), v('Kesariya', 'Pritam, Arijit Singh', 'long', 261)];
assert.equal(pick(found, { title: 'Kesariya (From "Brahmastra")', artist: 'Arijit Singh', duration: 268 }), U('long'));
assert.equal(pick(found, { title: 'Kesariya (Dance Mix)', artist: 'Pritam', duration: 196 }), U('mix'));
assert.equal(pick([v('Creep', 'TLC', 'tlc'), v('Creep (Live)', 'Radiohead', 'live')], { title: 'Creep', artist: 'Radiohead' }), '');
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
assert.equal(steady([0, .1, 0, .08, .1, .08, .1]), .1); assert.equal(steady([.19, .08, .08, .08]), .08, 'once is not enough'); assert.equal(steady([.1, .1]), 0); assert.equal(steady([]), 0);
assert.equal(zoom(390, 844, 1920, 1080, 0, 0), 1); assert(Math.abs(zoom(390, 844, 1920, 1080, 0, .1) - 1.25) < 1e-9); assert.equal(zoom(390, 844, 1920, 1080, .1, 0), 1, 'bars at the sides are outside already'); assert(Math.abs(zoom(1920, 1080, 1920, 1080, .1, 0) - 1.25) < 1e-9); assert.equal(zoom(0, 0, 0, 0, 0, 0), 1);
console.log('song video: same recording only, Apple addresses only');
