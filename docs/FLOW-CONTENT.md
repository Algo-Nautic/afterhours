# Flow: how content is written

Flow content is plain data plus small pure functions. Every file in `flow/` is a classic script that works in the browser and in Node:

```js
'use strict';
(function (G) {
 const LESSONS = [ /* … */ ];
 if (typeof module !== 'undefined' && module.exports) module.exports = { LESSONS };
 if (typeof window !== 'undefined') (G.AfterhoursFlowLessons ||= []).push(...LESSONS);
})(typeof window === 'undefined' ? globalThis : window);
```

Functions in a lesson are pure and deterministic: no DOM, no clock, no `Math.random`, no network. Text is plain text (the screen escapes it), in simple English, short: one idea per sentence. Everything is original wording; never copy a problem statement, article or diagram.

## Quiz (both kinds of lesson)

`{ id, type, q, code?, options: [..], answer: index, why }` with `type` one of `output`, `bottleneck`, `choose`, `complexity`, `bug`, `complete`, `tradeoff`.
Numbers: `{ id, type: 'estimate', q, answer: 1200, factor: 2, unit: 'requests per second', why }` (right when within that factor).
Own words: `{ id, type: 'explain', q, model: 'a good answer', why }` (you judge yourself).
`id` is unique everywhere: lesson id + `-q1`. Two to four per lesson, of different types. Wrong options are mistakes people really make. The right option is not always the longest or the first. `why` explains the right answer and the most tempting wrong one.

## DSA lesson

```js
{ id: 'dsa-pair-sum-sorted', kind: 'dsa', topic: 'two-pointers', title, level: 1 | 2 | 3, minutes,
  lc: { n: 167, title: 'Two Sum II - Input Array Is Sorted', slug: 'two-sum-ii-input-array-is-sorted' },
  problem: 'an original statement with its own small story. It must not name or hint at the pattern.',
  limits: ['2 to 30,000 numbers', …],
  args: [{ id: 'nums', label: 'Sorted numbers', type: 'ints' | 'int' | 'string' | 'strings' | 'matrix', value: [1, 3, 4, 7] , max: 12 }, …],
  examples: [{ args: [[1, 3, 4, 7], 10], out: '[1, 3]' }, …],   // two or three, one of them an edge case
  check(...args) -> '' | 'why this input is not allowed',
  solve(...args) -> string,      // the true answer, written the way a person would type it
  pattern: 'Two pointers from both ends',
  hints: ['a nudge', 'a stronger nudge', 'nearly the idea'],
  brute: { idea, time: 'O(n²)', space: 'O(1)' },
  best: { idea, steps: ['…'], time, space, why: 'why the time and space are so' },
  java: 'class Solution { … }',  // complete, compiles, the optimised approach
  edges: ['…'],
  frames(...args) -> Frame[],    // the optimised approach, step by step, at most 60
  quiz: [ … ] }
```

Topics: `arrays`, `two-pointers`, `sliding-window`, `binary-search`, `linked-lists`, `stacks-queues`, `trees`, `heaps`, `graphs`, `backtracking`, `greedy`, `dp`, `tries`, `union-find`, `advanced`.

Problem, title, limits and examples are shown before an attempt: they must not give the pattern away. Everything else stays locked until you have tried.

### Frame

```js
{ say: 'what happens now, and why (one or two short sentences)',
  rows: [{ label: 'nums', cells: [1, 3, 4], marks: { 0: 'on', 2: 'done' }, ptr: { L: 0, R: 2 }, window: [0, 2] }],
  grid: { cells: [[0, 1], [1, 2]], marks: { '0,1': 'on' }, rows: ['', 'a'], cols: ['', 'b'] },
  graph: { nodes: [{ id: 'a', label: '3', x: 50, y: 10 }], edges: [{ a: 'a', b: 'b', label: '4', dir: true, state: 'on' }], marks: { a: 'on' } },
  vars: { sum: 7, best: 3 } }
```

Use one or more of `rows`, `grid`, `graph`. States: `on` (being looked at), `done` (finished or chosen), `dim` (ruled out), `good` (part of the answer), `bad` (clash). `x` and `y` go from 0 to 100 (y downwards); nodes need about 14 between centres, at most 16 nodes. Trees, tries, linked lists and recursion trees are graphs. Keep positions the same from frame to frame, so that what changes moves and the rest stands still. At most 14 cells in a row, 9 by 9 in a grid.

## System design lesson

```js
{ id: 'sd-load-balancing', kind: 'design', track: 'hld' | 'case' | 'lld', topic: 'load-balancing', title, level: 1 | 2 | 3, minutes,
  lab: 'hld-load-balancing',     // the matching lesson in lld-lab, or ''
  idea: 'the whole lesson in one or two sentences',
  ask: 'a question to answer before touching the simulation',
  points: [{ h: 'two to four words', p: 'one to three short sentences' }],   // three to five
  sim: { try: 'what to do first',
         controls: [{ id: 'rps', label: 'Traffic', type: 'range', min: 100, max: 10000, step: 100, value: 1000, unit: 'req/s' },
                    { id: 'cache', label: 'Redis cache', type: 'toggle', value: false },
                    { id: 'mode', label: 'Routing', type: 'choice', options: [['rr', 'Round robin'], ['lc', 'Least connections']], value: 'rr' }],
         live: false,            // true: run() is called again with a rising tick, about every 700 ms, from 0 after each change
         run(c, tick) -> View },
  tradeoffs: [{ choose: 'Write-through', gain: '…', cost: '…' }],            // two or three
  fixes: [{ when: 'the database is the bottleneck', then: '…' }],            // two or three
  quiz: [ … ] }
```

### View

```js
{ nodes: [{ id: 'lb', kind: 'client' | 'lb' | 'server' | 'cache' | 'db' | 'queue' | 'worker' | 'cdn' | 'service' | 'class', label: 'Server 1', sub: '820 req/s', x, y,
            load: 0.82, state: 'ok' | 'hot' | 'down' | 'new', fields: ['only for class'] }],
  edges: [{ a: 'lb', b: 's1', label: '', flow: 0.5, state: 'ok' | 'hot' | 'down', dir: true }],
  rows: [ /* as in a Frame, optional: partitions, seats, log entries */ ],
  metrics: [{ label: 'p95 latency', value: '140 ms', state: 'ok' | 'hot' | 'down' }],   // two to four
  why: 'why this happens at these settings, in one to three sentences',
  cost: 'the trade-off you are making at these settings',
  fix: 'what to change, or why it is fine' }
```

`why`, `cost` and `fix` must change with the state: a visitor who moves a control has to read the reason for what just changed. At most 12 nodes, about 18 apart across and 20 down. Numbers come from a simple model that is written down in a comment; the screen labels them as simulated. Every control must change the view.
