'use strict';
const assert = require('node:assert'), { step } = require('../audio-focus.js'), free = { owner: null, back: null };
const take = (s, o, e = {}) => { const n = step(s, { type: 'take', owner: o, music: false, outside: false, ...e }); return n; };
// music was on: it waits, and goes on when the video gives the sound back
let s = take(free, 'flow', { music: true }); assert(s.pause && s.back === 'music'); assert.strictEqual(step(s, { type: 'give', owner: 'flow' }).resume, 'music');
// a song you paused yourself stays paused
s = take(free, 'flow'); assert(!s.pause); assert.strictEqual(step(s, { type: 'give', owner: 'flow' }).resume, null);
// taking again (the next video) does not forget, nor invent, what was playing
s = take(take(free, 'flow', { music: true }), 'flow'); assert.strictEqual(s.back, 'music'); s = take(take(free, 'flow'), 'flow'); assert.strictEqual(s.back, null);
// another owner: the first is told to be quiet, the music still waits
s = take(take(free, 'pep', { music: true }), 'flow'); assert.strictEqual(s.quiet, 'pep'); assert.strictEqual(s.back, 'music');
// you start a song during a video: the video is quiet and nothing is started later
s = step(take(free, 'flow', { music: true }), { type: 'other' }); assert.deepStrictEqual([s.owner, s.back, s.quiet], [null, null, 'flow']); assert(!step(s, { type: 'give', owner: 'flow' }).resume);
// only the owner can give, and giving can be told not to start anything
assert.strictEqual(step(take(free, 'flow', { music: true }), { type: 'give', owner: 'pep' }).owner, 'flow'); assert.strictEqual(step(take(free, 'flow', { music: true }), { type: 'give', owner: 'flow', resume: false }).resume, null);
// a podcast that was on comes back as itself
assert.strictEqual(step(take(free, 'flow', { outside: true }), { type: 'give', owner: 'flow' }).resume, 'outside');
console.log('audio focus ok');
