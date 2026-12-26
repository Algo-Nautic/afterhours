'use strict';
const assert = require('node:assert'), { tint } = require('../look.js');
const fill = (...parts) => parts.flatMap(([n, r, g, b, a = 255]) => Array.from({ length: n }, () => [r, g, b, a]).flat()), near = (h, want) => assert(Math.abs(((h - want) % 360 + 540) % 360 - 180) < 12, h + ' is not near ' + want);
near(tint(fill([256, 200, 30, 30])).h, 0); near(tint(fill([256, 30, 60, 200])).h, 229);
let t = tint(fill([230, 8, 8, 8], [26, 220, 40, 40])); near(t.h, 0); assert(t.s > 10, 'a red title on black is red');
near(tint(fill([120, 220, 40, 60], [120, 220, 60, 40])).h, 0);            // both sides of zero: still red, never cyan
assert.strictEqual(tint(fill([256, 128, 128, 128])).s, 0); assert.strictEqual(tint([]).s, 0); assert.strictEqual(tint(fill([50, 255, 0, 0, 0])).s, 0);
for (let i = 0; i < 200; i++) { const r = tint(Array.from({ length: 256 }, () => Math.floor(Math.random() * 256))); assert(r.h >= 0 && r.h < 360 && r.s >= 0 && r.s <= 46); }
// text stays readable on the lightest part of the player, whatever the cover: at least 4.5 to 1 for white-ish text
const lum = (h, s, l) => { const f = n => { const k = (n + h / 30) % 12, c = l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)); return c <= .03928 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; }; return .2126 * f(0) + .7152 * f(8) + .0722 * f(4); };
const L = +/tint-s\) (\d+)%\) 0,/.exec(require('node:fs').readFileSync(require('node:path').join(__dirname, '../look.css'), 'utf8'))[1] / 100;
for (let h = 0; h < 360; h += 5) for (const s of [0, .2, .46]) { const c = .52 / (lum(h, s, L) + .05); assert(c >= 4.5, 'secondary text at hue ' + h + ': ' + c.toFixed(2)); }
console.log('look ok');
