'use strict';
const assert = require('node:assert'), fs = require('node:fs'), path = require('node:path'), { phase, target } = require('../player.js'), ROOT = path.join(__dirname, '..');
// one owner: no file outside the engine moves, starts, stops or loads the player
const ENGINE = new Set(['app.js', 'background.js', 'playback.js', 'player.js', 'playlog.js', 'outside.js', 'drive-watch.js']), who = String.raw`(?:\baudio|\ba|\baud\(\)|(?:getElementById|querySelector|\$[a-z]?)\(['\"]#?audio['\"]\))\??`;
const hands = new RegExp([String.raw`\.currentTime\s*(?:[-+*/]|\?\?)?=(?!=)`, String.raw`\.fastSeek\(`, who + String.raw`\.(?:play|pause|load)(?:\?\.)?\(\)`, who + String.raw`\.src\s*=(?!=)`].join('|'));
const found = fs.readdirSync(ROOT).filter(f => f.endsWith('.js') && !ENGINE.has(f)).flatMap(f => fs.readFileSync(path.join(ROOT, f), 'utf8').split('\n').map((l, i) => { const m = hands.exec(l.replace(/^\s*\/\/.*/, '')); return m && `${f}:${i + 1} ${l.slice(Math.max(0, m.index - 20), m.index + 50)}`; }).filter(Boolean));
assert.deepStrictEqual(found, [], 'ask AfterhoursPlayer instead of touching the audio element');
// drive-watch.js moves its own video, and of the song player only reads whether it plays and how loud it is.
const watch = fs.readFileSync(path.join(ROOT, 'drive-watch.js'), 'utf8'); assert(/vid = box\.querySelector\('video'\)/.test(watch) && !/\baudio\.(?:play|pause|load|src|currentTime|fastSeek)\b/.test(watch), 'drive-watch.js must not touch the song player');
// outside.js has an audio element of its own (podcasts, previews). It may move that one, and must ask for yours like everyone else.
const outside = fs.readFileSync(path.join(ROOT, 'outside.js'), 'utf8'); assert(/createElement\('audio'\)/.test(outside) && !/\bsongs\.(?:play|pause|load|src|currentTime|fastSeek)\b/.test(outside), 'outside.js must not touch the song player');
assert(hands.test('a.currentTime = 3') && hands.test('audio.currentTime-=2') && hands.test('aud()?.play()') && hands.test("$d('audio').pause()") && hands.test("document.getElementById('audio')?.pause()") && !hands.test('if (a.currentTime === 3)') && !hands.test('data.play()'));
// phases
const on = { id: 'x', paused: false, ended: false, seeking: false, ready: 4 };
for (const [s, want] of [[{}, 'idle'], [{ loading: 'x', paused: true }, 'loading'], [{ loading: 'x', wantPause: true }, 'paused'], [on, 'playing'], [{ ...on, ready: 2 }, 'buffering'], [{ ...on, seeking: true, ready: 1 }, 'seeking'], [{ ...on, paused: true }, 'paused'], [{ ...on, paused: true, ended: true }, 'ended']]) assert.strictEqual(phase(s), want);
// seeks
const s = { id: 'x', duration: 100 };
assert.strictEqual(target(50, s), 50); assert.strictEqual(target(-5, s), 0); assert.strictEqual(target(500, s), 100); assert.strictEqual(target(50, { id: 'x', duration: NaN }), 50);
assert.strictEqual(target(50, s, 'x'), 50); assert.strictEqual(target(50, s, 'y'), null, 'a place saved for another song is dropped');
for (const bad of [NaN, Infinity, undefined, null, '5']) assert.strictEqual(target(bad, s), null); assert.strictEqual(target(5, { id: null }), null);
console.log('player ok');
