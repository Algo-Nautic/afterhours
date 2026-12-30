'use strict';
// queue.js: the only door to “Up next”. Everything that changes the queue asks here, so every change can be undone, broken
// entries never get in, and one test can prove the rules. tests/queue.test.cjs fails if another file changes the queue itself.
(function (G) {
 const without = (l, ids) => { const o = l.slice(); for (const id of ids) { const i = o.indexOf(id); if (i >= 0) o.splice(i, 1); } return o; }; // one for each: you may have queued it too
 // An automatic pick was put at the end, so the last one is taken away: the same song further up is yours and keeps its place.
 const withoutLast = (l, ids) => without(l.slice().reverse(), ids).reverse();
 // Pure: a list with undo. Changes made in the same moment are one step. Whatever happened by itself since (a song was played,
 // the DJ added one) happened to the older lists too, so undo takes back only what you did.
 function book(max = 20) {
  let steps = [], open = false;
  return {
   before(list) { if (open) return false; open = true; steps.push({ list: list.slice(), same: true }); return true; },
   settle(list) { open = false; const s = steps.at(-1); if (s && s.same && s.list.length === list.length && s.list.every((x, i) => x === list[i])) steps.pop(); if (steps.length > max) steps.shift(); },
   also(f) { for (const s of steps) { s.list = f(s.list); s.same = false; } },
   back() { return steps.pop()?.list ?? null; },
   get size() { return steps.length; }
  };
 }
 const clean = l => (Array.isArray(l) ? l : [l]).filter(x => typeof x === 'string' && x);
 const move = (l, from, to) => { const o = l.slice(); if (from < 0 || from >= o.length) return o; o.splice(Math.max(0, Math.min(o.length - 1, to)), 0, ...o.splice(from, 1)); return o; };
 if (typeof module !== 'undefined' && module.exports) module.exports = { book, clean, move, without, withoutLast };
 if (typeof window === 'undefined') return;
 const B = book(); let due = false, yours = new Set(); // songs in a list you set as a whole: yours, also when Flow had lined one of them up before
 const tell = () => dispatchEvent(new CustomEvent('afterhours:queue', { detail: { length: queue.length, undo: B.size } }));
 function write(l) { queue.splice(0, queue.length, ...l); persist(); }
 // An automatic refill (DJ, Flow) is not something you did, so it is not a step.
 function auto(f) { B.also(f); write(clean(f(queue.slice()))); tell(); }
 function change(l) { B.before(queue); write(clean(l)); if (!due) { due = true; queueMicrotask(() => { due = false; B.settle(queue); renderQueue(); tell(); }); } }
 G.AfterhoursQueue = Object.freeze({
  set: l => { yours = new Set(clean(l)); change(l); }, yours: id => yours.has(id), add: l => change([...queue, ...clean(l)]), feed: l => { for (const id of clean(l)) yours.delete(id); auto(q => [...q, ...clean(l)]); }, unfeed: ids => auto(q => withoutLast(q, clean([...ids]))),
  lead: id => auto(q => [id, ...without(q, [id])]), forget: ids => { const s = new Set(ids); auto(q => q.filter(id => !s.has(id))); }, first: l => change([...clean(l), ...queue]),
  insert: (i, l) => change([...queue.slice(0, i), ...clean(l), ...queue.slice(i)]), removeAt: (i, n = 1) => change(queue.filter((_, k) => k < i || k >= i + n)),
  move: (from, to) => change(move(queue, from, to)),
  // The player took these: no step to undo, and an undo later does not bring them back.
  take(i, n = 1) { const ids = queue.slice(i, i + n); B.also(q => without(q, ids)); write(queue.filter((_, k) => k < i || k >= i + n)); tell(); },
  undo() { const l = B.back(); if (!l) return false; write(l); renderQueue(); tell(); return true; }, get canUndo() { return B.size > 0; }
 });
})(typeof window === 'undefined' ? globalThis : window);
