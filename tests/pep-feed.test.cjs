'use strict';
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), { order, learn } = require('../pep-feed.js'), { decide } = require('../reel.js'), swipe = (dy, v, h) => decide(dy, dy, v, h), { PEP } = require('../pep-videos.js'), { FEEL } = require('../drive-talks.js');
assert(PEP.length >= 700); assert.equal(new Set(PEP.map(v => v.id)).size, PEP.length, 'no video twice');
for (const v of PEP) { assert(/^[\w-]{11}$/.test(v.id)); assert(FEEL[v.mood] && v.title && v.by, v.id); assert(!/suicid|overdose/i.test(v.title), v.title); }
for (const m of Object.keys(FEEL)) assert(PEP.filter(v => v.mood === m && !v.long).length >= 20, m);
// the order of the feed
let n = 0; const rnd = () => (n = (n * 9301 + 49297) % 233280) / 233280, base = { seen: [], liked: [], bad: [], taste: {} }, l = order(PEP, base, rnd);
assert.equal(l.length, PEP.length); assert(l.slice(0, 200).every((v, i, a) => !i || v.by !== a[i - 1].by), 'never the same maker twice in a row');
const seen = l.slice(0, 50).map(v => v.id), again = order(PEP, { ...base, seen }, rnd); assert(again.slice(0, 300).every(v => !seen.includes(v.id)), 'what you saw comes last'); assert.equal(again.length, PEP.length, 'but it comes');
assert(!order(PEP, { ...base, bad: [l[0].id] }, rnd).some(v => v.id === l[0].id), 'one that does not play is left out');
let taste = {}; const fav = PEP.find(v => v.by === 'Jocko Podcast'); for (let i = 0; i < 20; i++) taste = learn(taste, fav, 3); assert.equal(taste.by['Jocko Podcast'], 8, 'no taste takes over');
const count = t => order(PEP, { ...base, taste: t }, rnd).slice(0, 60).filter(v => v.by === 'Jocko Podcast').length; assert(count(taste) > count({}), 'what you like comes sooner'); assert(count(taste) <= 30);
assert.deepEqual(order([], base), []);
// fingers
assert.equal(swipe(-10, -3, 600), 0, 'a tap is not a swipe'); assert.equal(swipe(-60, -1, 600), 1, 'a flick'); assert.equal(swipe(60, 1, 600), -1); assert.equal(swipe(-60, 0, 600), 0, 'a short slow pull goes back'); assert.equal(swipe(-200, 0, 600), 1, 'a long one goes on'); assert.equal(swipe(-60, 1, 600), 0, 'pulled back at the end');
// only YouTube's private player may be framed, and no foreign script may run
const csp = /Content-Security-Policy" content="([^"]+)/.exec(fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8'))[1]; assert(csp.includes("frame-src https://www.youtube-nocookie.com;")); assert(csp.includes("script-src 'self';"));
console.log('pep feed ok');
