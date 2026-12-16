'use strict';
const assert = require('node:assert');
const F = require('../flow.js');

// lyrics → themes, keywords, mood; Hindi and Devanagari words map to themes
const sad = F.lyricProfile('[00:01.00] I cry alone tonight in the rain\nTears in the rain, broken heart, goodbye\nI cry alone tonight in the rain\nmidnight rain, lonely and cold', 200);
assert(sad.themes.rain > 0 && sad.themes.night > 0, 'rain/night themes');
assert(sad.valence < .45, 'sad lyrics read as low valence');
assert(sad.keywords.includes('rain'));
const hindi = F.lyricProfile('dil ki baat hai yeh raat, tera pyaar meri raat\nयाद आती है रात रात भर, दिल से दिल तक\nbarish mein tera intezaar', 180);
assert(hindi.themes.love > 0 && hindi.themes.night > 0 && hindi.themes.memory > 0);
assert.strictEqual(F.lyricProfile('la la', 100), null, 'too short → null');

assert.strictEqual(F.camelotStep('8A', '8A'), 1);
assert.strictEqual(F.camelotStep('8A', '9A'), .85);
assert(F.tempoFit(120, 60) > .99, 'half/double tempo fits');

// scoring: a thematic + harmonic neighbour beats an unrelated song; recent songs are held back
const mk = (key, o = {}) => ({ key, artist: o.artist || key, tags: o.tags || [], writers: [], st: o.st || {}, ...o });
const c = mk('c', { e: { v: .5, c: 1, src: 'sound' }, val: { v: .3, c: 1 }, bpm: 120, cam: '8A', lyr: sad });
const near = mk('near', { e: { v: .52, c: 1, src: 'sound' }, val: { v: .32, c: 1 }, bpm: 121, cam: '9A', lyr: F.lyricProfile('rain on my window, crying tonight\nthe rain and the midnight cold\nlonely rain again tonight', 200) });
const far = mk('far', { e: { v: .95, c: 1, src: 'sound' }, val: { v: .9, c: 1 }, bpm: 90, cam: '3B', lyr: F.lyricProfile('money money cash hustle grind boss\nwe dance all summer on the beach party\nget the money party all summer', 200) });
const hot = mk('hot', { e: { v: .78, c: 1, src: 'sound' }, val: { v: .4, c: 1 }, bpm: 124, cam: '8A' });
const ctx = { now: Date.now(), recent: new Map(), trans: new Map(), learn: {} };
const r = F.rank(c, [far, near, hot], 'flow', ctx);
assert.strictEqual(r[0].x.key, 'near', 'stay-in-it picks the close one');
assert(F.rank(c, [near, hot], 'lift', ctx)[0].x.key === 'hot', 'lift picks higher energy');
const rr = F.rank(c, [far, near], 'flow', { ...ctx, recent: new Map([['near', 1]]) });
assert.strictEqual(rr[0].x.key, 'far', 'just-played song is held back');
const ds = F.doors(c, [far, near, hot], ctx);
assert(ds.length >= 2 && new Set(ds.map(d => d.x.key)).size === ds.length, 'doors are distinct');
assert(ds[0].why.length, 'reasons are given');

// history: transitions you made before count
const t2 = F.rank(c, [mk('a'), mk('b')], 'flow', { ...ctx, trans: new Map([['c>b', 4]]) });
assert.strictEqual(t2[0].x.key, 'b');
assert(/after this/.test(F.components(c, mk('b'), 'flow', { ...ctx, trans: new Map([['c>b', 4]]) }).memory.why));

// learning moves weights toward what was chosen
const L = F.learnFrom({}, { comp: { theme: { v: 1 } } }, [{ comp: { theme: { v: .1 } } }]);
assert(L.theme > 1);

const th = F.readThought('missing home on a rainy night');
assert(th.themes.home && th.themes.rain && th.themes.night);
console.log('flow tests passed');
