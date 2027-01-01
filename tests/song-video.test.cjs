const assert = require('node:assert/strict');
const { plain, kinds, clip, pick, ask } = require('../song-video.js');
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
console.log('song video: same recording only, Apple addresses only');
