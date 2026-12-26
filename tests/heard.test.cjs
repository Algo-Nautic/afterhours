// The ruler of the iPhone checks: it must catch real repeats, and must not take the click of a starting player for one.
const assert = require('assert'), fs = require('fs'), vm = require('vm'), ctx = { performance, setInterval, clearInterval }; ctx.window = ctx; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(__dirname + '/e2e/heard.js', 'utf8'), ctx); const { continuity } = ctx.Heard;
const play = (from, n, t0) => Array.from({ length: n }, (_, i) => [t0 + i * 44, from + i * .044 + Math.sin(i * 7) * .01, from + i * .044, false]), quiet = (n, t0) => Array.from({ length: n }, (_, i) => [t0 + i * 44, null, 0, false]);
assert.ok(continuity(play(10, 60, 0)).repeated < .05, 'plain play');
for (const back of [.3, .47, 2, 9]) { const c = continuity([...play(10, 40, 0), ...play(10 + 39 * .044 - back, 40, 1760)]); assert.ok(Math.abs(c.repeated - back) < .12, back + ' s repeated is measured as ' + c.repeated); }
{ const c = continuity([...play(10, 40, 0), ...play(10 + 39 * .044 - .4, 6, 1760), ...play(10 + 45 * .044, 40, 2024)]); assert.ok(c.repeated > .25, 'a short repeat between two right places is caught: ' + c.repeated); }
{ // as recorded on 26 December: 4.03 s, silence, two misreadings, 4.08 s
  const c = continuity([...play(2.3, 40, 0), ...quiet(2, 1760), [1848, 5.21, 4.1, false], [1893, 4.57, 4.1, false], ...play(2.3 + 40 * .044, 40, 1938)]); assert.ok(c.repeated < .1, 'misread clicks: ' + c.repeated); assert.ok(c.gapMs > 150, 'and they count as silence'); }
assert.ok(continuity([...play(10, 30, 0), ...quiet(40, 1320), ...play(11.4, 30, 3080)]).gapMs > 1700, 'a silence is measured');
console.log('heard ok');
