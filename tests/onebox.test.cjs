'use strict';
const assert = require('node:assert'), fs = require('node:fs'), path = require('node:path');
const { route } = require('../onebox.js'), { parse } = require('../ask.js');
// The real mood words, taken from oracle.js, which only runs in a page.
const src = fs.readFileSync(path.join(__dirname, '../oracle.js'), 'utf8');
const TITLES = ['Next to Me', 'Love Story', 'Play Dead', 'Rain', 'Levitating', 'Stop This Train'];
const block = src.slice(src.indexOf(' const LEX ='), src.indexOf(' /* ---------------- scoring'));
assert(block.length > 1000, 'oracle.js moved: update this test');
const P = (e, v, d, b, bpm) => ({ e, v, d, b, bpm }), clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), mean = a => a.reduce((x, y) => x + y, 0) / a.length;
const pre = /const P = /.test(block) ? '' : 'const P = _P;';
const mood = new Function('_P', 'clamp', 'mean', 'norm', 'library', 'camelotOf', 'NOTES', 'F', pre + block + ';return parse')(P, clamp, mean, s => String(s).toLowerCase(), () => [{ artist: 'Dua Lipa' }], () => '8A', 'C C# D D# E F F# G G# A A# B'.split(' '), () => ({ bpm: 110, energy: .5 }));
const go = s => { const p = parse(s), low = s.toLowerCase(), arg = /^(playQ|queueQ)$/.test(p.type) && p.arg.toLowerCase();
 const r = route(s, { p, title: TITLES.some(t => t.toLowerCase().includes(low)), match: !!arg && TITLES.some(t => t.toLowerCase().includes(arg)), mood: mood(s) })[0];
 return r ? r.kind + (r.enter ? '!' : '') : 'songs'; };
// '!' = the return key runs it. Without it the row is only offered, and return searches as before.
const table = {
 'levitating': 'songs', 'dua lipa': 'songs', 'love story': 'songs', 'party in the usa': 'songs', 'bohemian rhapsody': 'songs', 'rain': 'songs', 'the dark side of the moon': 'songs', 'next to me': 'songs', 'stop this train': 'songs', 'a': 'songs',
 'next': 'do', 'stop': 'do', 'pause': 'do', 'play': 'do', 'back': 'do', 'shuffle': 'do', 'faster': 'do', 'similar': 'do', 'dj khaled': 'do',
 'like this': 'do!', 'love this': 'do!', 'more like this': 'do!', 'clear queue': 'do!', 'shuffle queue': 'do!', 'sleep in 20': 'do!', 'cancel sleep': 'do!', 'more energy': 'do!', 'wind down': 'do!',
 'play levitating': 'do!', 'queue levitating': 'do!', 'play dead': 'do', 'play something nobody has': 'songs', 'what did i play yesterday': 'do!', 'top artists this month': 'do!',
 'late night drive': 'mood', 'levitating by dua lipa': 'songs', 'songs for a rainy evening': 'mood', 'happy': 'mood', 'music to study': 'mood', '120 bpm': 'mood', 'high energy': 'mood', 'something mellow': 'mood',
 'what should i hear next?': 'brain', 'recommend an album': 'brain', 'who sings levitating?': 'brain'
};
const wrong = Object.entries(table).map(([q, want]) => [q, want, go(q)]).filter(x => x[1] !== x[2]);
assert.deepStrictEqual(wrong, []);
assert(Object.keys(table).length >= 40);
console.log(`one box: ${Object.keys(table).length} queries go where they should`);
