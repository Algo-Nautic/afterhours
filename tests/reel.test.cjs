'use strict';
const assert = require('node:assert/strict'), { decide, spring, speedOf, wheel, resist } = require('../reel.js'), H = 800;
// where a strip goes when let go: place, what the finger moved, speed
assert.equal(decide(-10, -10, -3, H), 0, 'a tap is not a swipe'); assert.equal(decide(-60, -60, -1, H), 1, 'a flick'); assert.equal(decide(60, 60, 1, H), -1); assert.equal(decide(-60, -60, 0, H), 0); assert.equal(decide(-200, -200, 0, H), 1); assert.equal(decide(-60, -60, 1, H), 0, 'pulled back at the end');
assert.equal(decide(150, -100, -1, H), 1, 'caught while the last one was still coming in: the flick counts too'); assert.equal(decide(600, -60, -1, H), 0, 'caught far out: first to where it was going'); assert.equal(decide(300, -40, 0, H), 0, 'caught and held: it goes on');
assert.equal(decide(-142, -142, 0, 844), 1, 'an unhurried thumb'); assert.equal(decide(-90, -90, 0, 844), 0, 'a short pull lets go'); assert.equal(decide(40, -142, 0, 844), 1, 'also while the last one was still coming in');
// the spring: starts where and as fast as the finger left, never swings past, is there soon
for (const [y, v] of [[700, -2], [700, 0], [60, -4], [-700, 3.9], [20, 0], [-120, -1]]) { const s = spring(y, v, H); assert.equal(Math.round(s.at(0)), y); let over = 0; for (let t = 0; t <= s.end; t++) if (Math.sign(s.at(t)) === -Math.sign(y)) over = Math.max(over, Math.abs(s.at(t))); assert(over < .5, 'no bounce from ' + y + ' at ' + v + ': ' + over); assert(Math.abs(s.at(s.end)) <= .5 && s.end <= 620 && s.near <= 340 && s.near <= s.end, [y, v, s.near, s.end].join()); }
assert(Math.abs(spring(700, -2, H).speed(0) + 2) < 1e-9, 'it keeps the speed of the finger');
// the speed of a finger, also one seen only every 50 ms
assert.equal(speedOf([[0, 0], [50, -25], [100, -50], [150, -75]], 205), -.5); assert.equal(speedOf([[0, 0], [10, -20], [20, -40]], 200), 0, 'it rested first'); assert.equal(speedOf([[0, 0]], 5), 0); assert.equal(speedOf([[0, 0], [1, -500]], 2), -4, 'not faster than a finger');
assert(Math.abs(resist(-400, H)) < 200 && resist(-400, H) < 0);
// wheels: [delta] every 12 ms
const roll = (w, l, t, step = 12) => l.reduce((n, d, i) => n + w(d, t + i * step, false, false), 0), push = [2, 6, 14, 30, 52, 70, 74, 66, 55, 46, 38, 31, 26, 21, 17, 14, 11, 9, 7, 6, 5, 4, 3, 2, 2, 1, 1, 1];
let w = wheel(); assert.equal(roll(w, push, 1000), 1, 'one push and its roll is one turn'); assert.equal(roll(w, push, 1000 + push.length * 12), 1, 'a new push while the last still rolls counts'); assert.equal(roll(w, push.map(x => -x), 5000), -1);
w = wheel(); assert.equal(roll(w, [120, 120, 120], 0, 250), 3, 'a mouse: each notch'); w = wheel(); assert.equal(roll(w, [1, -1, 2, -1], 0), 0, 'a trembling finger'); w = wheel(); w(40, 0, true); assert.equal(roll(w, [30, 24, 18, 12, 6], 12), 0, 'the rest of a scroll inside a lesson turns nothing');
console.log('reel ok');
