// Undo on queue actions works by song id, so songs that played in the meantime don't come back.
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const src = fs.readFileSync(path.join(__dirname, '..', 'connect.js'), 'utf8').split('\n');
const pick = p => src.find(l => l.trimStart().startsWith(p)) || assert.fail('missing ' + p);
const ctx = vm.createContext({ queue: [], current: null });
vm.runInContext(['const playingId', 'function unqueue', 'function requeue'].map(pick).join('\n') + '\nthis.unqueue = unqueue; this.requeue = requeue;', ctx);
require('./lib/queue-door.cjs')(ctx);
const run = (q, cur, f) => { ctx.queue.splice(0, ctx.queue.length, ...q); vm.runInContext('current = ' + JSON.stringify(cur ? { id: cur } : null), ctx); f(); return ctx.queue.slice(); };
// add-to-queue undo after the head played: removes only what was added
assert.deepStrictEqual(run(['b', 'x', 'y'], 'a', () => ctx.unqueue(['x', 'y'])), ['b']);
// a song queued twice: undo removes the copy that was added (the last one)
assert.deepStrictEqual(run(['x', 'b', 'x'], null, () => ctx.unqueue(['x'])), ['x', 'b']);
// remove-from-queue undo puts it back where it was
assert.deepStrictEqual(run(['a', 'c'], null, () => ctx.requeue([[1, 'b']])), ['a', 'b', 'c']);
// removed song that is now playing (or already queued) is not added again
assert.deepStrictEqual(run(['c'], 'b', () => ctx.requeue([[0, 'b'], [2, 'd']])), ['c', 'd']);
assert.deepStrictEqual(run(['b', 'c'], null, () => ctx.requeue([[0, 'b']])), ['b', 'c']);
console.log('queue-undo.test ok');
