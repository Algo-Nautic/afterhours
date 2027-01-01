'use strict';
(function (G) {
 const isInt = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
 const isInts = (a, min, max, lo, hi) => Array.isArray(a) && a.length >= min && a.length <= max && Array.from(a).every(v => isInt(v, lo, hi));
 const list = a => '[' + a.join(', ') + ']';
 const nested = a => list(a.map(list));
 const many = (n, word) => n + ' ' + word + (n === 1 ? '' : 's');
 // Trees are typed in level order: "5,3,8,-,4". "-" is a missing child; a missing child has no children of its own in the text.
 const readTree = text => {
  if (typeof text !== 'string') return null;
  const t = text.split(',').map(s => s.trim());
  if (!t.every(s => s === '-' || /^-?\d{1,3}$/.test(s)) || t[0] === '-') return null;
  const make = (s, depth) => ({ v: Number(s), depth, left: null, right: null });
  const all = [make(t[0], 0)]; let i = 1;
  for (let p = 0; p < all.length && i < t.length; p++) for (const side of ['left', 'right']) {
   if (i >= t.length) break;
   const s = t[i++]; if (s !== '-') { const child = make(s, all[p].depth + 1); all[p][side] = child; all.push(child); }
  }
  if (i < t.length) return null;
  all.forEach((n, k) => { n.id = 'n' + k; });
  return all;
 };
 const checkTree = text => { const all = readTree(text); return !all ? 'Write the tree level by level, like 5,3,8,-,4 (values -999 to 999, "-" for a missing child).' : all.length > 12 ? 'At most 12 nodes.' : all.some(n => n.depth > 4) ? 'At most 5 levels.' : ''; };
 // x follows the left-to-right (in-order) position, y the depth.
 const treeGraph = all => {
  const order = [], walk = n => { if (!n) return; walk(n.left); order.push(n); walk(n.right); };
  walk(all[0]);
  const nodes = all.map(n => ({ id: n.id, label: String(n.v), x: Math.round((order.indexOf(n) + 0.5) * 100 / all.length), y: 10 + n.depth * 20 }));
  const edges = all.flatMap(n => [n.left, n.right].filter(Boolean).map(c => ({ a: n.id, b: c.id })));
  return marks => ({ nodes, edges, marks: { ...marks } });
 };
 // Children spread under their parent: leaves take equal slots, a parent sits above the middle of its children.
 const spread = (roots, kids, y0, dy) => {
  let leaves = 0; const at = new Map();
  const walk = (n, depth) => { const c = kids(n), xs = c.map(k => walk(k, depth + 1)); const slot = c.length ? (xs[0] + xs[xs.length - 1]) / 2 : leaves++; at.set(n, { slot, y: y0 + depth * dy }); return slot; };
  roots.forEach(r => walk(r, 0));
  for (const p of at.values()) p.x = Math.round((p.slot + 0.5) * 100 / leaves);
  return at;
 };
 const checkInts = (a, min, max, lo, hi, what) => isInts(a, min, max, lo, hi) ? '' : what + ': ' + min + ' to ' + max + ' whole numbers, each from ' + lo + ' to ' + hi + '.';

 /* ---------- course order ---------- */
 const readPairs = text => {
  if (typeof text !== 'string') return null;
  if (!text.trim()) return [];
  const out = [];
  for (const part of text.split(',')) { const m = /^\s*(\d)\s*>\s*(\d)\s*$/.exec(part); if (!m) return null; out.push([Number(m[1]), Number(m[2])]); }
  return out;
 };
 const ring = n => Array.from({ length: n }, (_, i) => ({ id: 'c' + i, label: String(i), x: Math.round(50 + 40 * Math.sin(2 * Math.PI * i / n)), y: Math.round(50 - 40 * Math.cos(2 * Math.PI * i / n)) }));

 /* ---------- trie ---------- */
 const isWord = (w, max) => typeof w === 'string' && new RegExp('^[a-z]{1,' + max + '}$').test(w);
 const prefixesOf = words => [...new Set(words.flatMap(w => [...w].map((_, i) => w.slice(0, i + 1))))];

 /* ---------- groups ---------- */
 const checkTable = m => {
  if (!Array.isArray(m) || m.length < 1 || m.length > 7 || !m.every(r => isInts(r, m.length, m.length, 0, 1))) return 'Give a square table of 0 and 1, from 1×1 to 7×7.';
  for (let i = 0; i < m.length; i++) { if (m[i][i] !== 1) return 'Every machine is linked to itself: the diagonal must be 1.'; for (let j = 0; j < i; j++) if (m[i][j] !== m[j][i]) return 'Cables work both ways: the table must be symmetric.'; }
  return '';
 };

 const LESSONS = [
 { id: 'dsa-level-order', kind: 'dsa', topic: 'trees', title: 'Family photo, one generation at a time', level: 2, minutes: 15,
  lc: { n: 102, title: 'Binary Tree Level Order Traversal', slug: 'binary-tree-level-order-traversal' },
  problem: 'A family tree starts with one ancestor. Each person has at most a left child and a right child. The photographer wants one list per generation, oldest generation first, and left to right inside each list. Return the lists.',
  limits: ['1 to 12 people, at most 5 generations', 'Numbers from -999 to 999', 'Written level by level; "-" means no child there'],
  args: [{ id: 'tree', label: 'Family tree, level by level', type: 'string', value: '3,9,20,-,-,15,7', max: 60 }],
  examples: [{ args: ['3,9,20,-,-,15,7'], out: '[[3], [9, 20], [15, 7]]' }, { args: ['1,2,3,4,-,-,5'], out: '[[1], [2, 3], [4, 5]]' }, { args: ['8'], out: '[[8]]' }],
  check: tree => checkTree(tree),
  solve: tree => { const out = [], walk = n => { if (!n) return; (out[n.depth] ||= []).push(n.v); walk(n.left); walk(n.right); }; walk(readTree(tree)[0]); return nested(out); },
  pattern: 'Breadth-first search with a queue, one level per round',
  hints: ['In which order do you want to meet the people? Not one family line all the way down first.', 'Keep the people you have found but not yet handled in a waiting line. The first to join is the first to be served.', 'At the start of a round, the line holds exactly one generation. Count it, serve exactly that many, and add their children at the back.'],
  brute: { idea: 'Find the height. Then, for each depth, walk the whole tree again and collect the people at that depth.', time: 'O(n²)', space: 'O(n)' },
  best: { idea: 'Serve a queue in rounds. Each round handles the people already waiting, which is one full level.', steps: ['Put the root in the queue.', 'Read the queue size: that many nodes form the current level.', 'Remove them one by one, record each value, and add its children.', 'Repeat until the queue is empty.'], time: 'O(n)', space: 'O(n)', why: 'Each node enters and leaves the queue once. The queue can hold a whole level, which can be about half of all nodes.' },
  java: `import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.List;
import java.util.Queue;

class Solution {
 static class TreeNode {
  int val; TreeNode left, right;
  TreeNode(int val) { this.val = val; }
 }

 public List<List<Integer>> levelOrder(TreeNode root) {
  List<List<Integer>> levels = new ArrayList<>();
  if (root == null) return levels;
  Queue<TreeNode> queue = new ArrayDeque<>();
  queue.add(root);
  while (!queue.isEmpty()) {
   int size = queue.size();
   List<Integer> level = new ArrayList<>(size);
   for (int i = 0; i < size; i++) {
    TreeNode node = queue.remove();
    level.add(node.val);
    if (node.left != null) queue.add(node.left);
    if (node.right != null) queue.add(node.right);
   }
   levels.add(level);
  }
  return levels;
 }
}`,
  edges: ['An empty tree gives an empty list (not possible with these limits, but LeetCode allows it).', 'A single chain: every level has one node.', 'Gaps: a level can skip positions and still reads left to right.'],
  frames: tree => {
   const all = readTree(tree), draw = treeGraph(all), marks = {}, frames = [], out = [];
   let queue = [all[0]];
   const push = say => frames.push({ say, graph: draw(marks), rows: [{ label: 'queue (front on the left)', cells: queue.map(n => n.v) }], vars: { levels: nested(out) } });
   marks[all[0].id] = 'on';
   push('The queue starts with the root. Whoever joins first is served first, so nearer levels always come before deeper ones.');
   while (queue.length) {
    const size = queue.length; out.push([]);
    push('A new round. The queue holds ' + many(size, 'node') + ', all from one level. We freeze that count so that new children wait for the next round.');
    for (let i = 0; i < size; i++) {
     const node = queue.shift(), kids = [node.left, node.right].filter(Boolean);
     out[out.length - 1].push(node.v); marks[node.id] = 'done';
     for (const k of kids) { queue.push(k); marks[k.id] = 'on'; }
     push('Take ' + node.v + ' from the front and record it. ' + (kids.length ? 'Its children ' + kids.map(k => k.v).join(' and ') + ' join the back, behind this level.' : 'It has no children, so nothing joins.'));
    }
   }
   push('The queue is empty, so every node was served exactly once, level by level.');
   return frames;
  },
  quiz: [
   { id: 'dsa-level-order-q1', type: 'bug', q: 'This loop mixes levels together. What is wrong?', code: 'for (int i = 0; i < queue.size(); i++) {\n TreeNode n = queue.remove();\n level.add(n.val);\n if (n.left != null) queue.add(n.left);\n if (n.right != null) queue.add(n.right);\n}', options: ['remove() takes from the back', 'The queue size changes while the loop reads it', 'Children must be added right first'], answer: 1, why: 'The size must be saved before the loop. Otherwise children added during the round change the limit. remove() on a queue takes from the front, which is right.' },
   { id: 'dsa-level-order-q2', type: 'complexity', q: 'What is the largest the queue can get, for a full tree with n nodes?', options: ['O(log n)', 'O(1)', 'O(n)'], answer: 2, why: 'The last level of a full tree has about n/2 nodes, and all of them wait together. O(log n) is the height, which is the memory of a depth-first walk.' },
   { id: 'dsa-level-order-q3', type: 'output', q: 'The same code adds the right child before the left child. What does it return for the tree 1,2,3,4,5?', options: ['[[1], [3, 2], [5, 4]]', '[[1], [3, 2], [4, 5]]', '[[5, 4], [3, 2], [1]]'], answer: 0, why: 'Level two becomes 3 then 2. Node 3 has no children here, and 2 adds 5 before 4, so the last level is 5, 4.' }] },

 { id: 'dsa-valid-bst', kind: 'dsa', topic: 'trees', title: 'Is the filing tree in order?', level: 2, minutes: 15,
  lc: { n: 98, title: 'Validate Binary Search Tree', slug: 'validate-binary-search-tree' },
  problem: 'An archive files ticket numbers in a tree. The rule: for every ticket, all numbers anywhere in its left branch are smaller, and all numbers anywhere in its right branch are larger. Equal numbers are never allowed. A clerk may have misfiled some. Does the whole tree keep the rule?',
  limits: ['1 to 12 tickets, at most 5 levels', 'Numbers from -999 to 999', 'Written level by level; "-" means no child there'],
  args: [{ id: 'tree', label: 'Filing tree, level by level', type: 'string', value: '8,4,12,2,6,-,14', max: 60 }],
  examples: [{ args: ['8,4,12,2,6,-,14'], out: 'true' }, { args: ['5,1,7,-,-,3,8'], out: 'false' }, { args: ['2,2'], out: 'false' }],
  check: tree => checkTree(tree),
  solve: tree => { const values = [], walk = n => { if (!n) return; walk(n.left); values.push(n.v); walk(n.right); }; walk(readTree(tree)[0]); return String(values.every((v, i) => !i || values[i - 1] < v)); },
  pattern: 'Depth-first search that passes an allowed range down',
  hints: ['Comparing each node only with its two children is not enough. Find a tree where that check says yes and the answer is no.', 'Every ancestor limits what a node may hold, not only the parent.', 'Walk down with a low and a high limit. Going left, the parent becomes the new high. Going right, it becomes the new low.'],
  brute: { idea: 'For every node, scan its whole left branch and its whole right branch and compare each value.', time: 'O(n²)', space: 'O(n)' },
  best: { idea: 'Give every node an open range (low, high). The node must be inside it, and it narrows the range for its children.', steps: ['The root may hold any value.', 'Stop with false when a value is not strictly inside its range.', 'Left child: keep low, set high to the parent value.', 'Right child: set low to the parent value, keep high.'], time: 'O(n)', space: 'O(h), where h is the height', why: 'Each node is checked once with two comparisons. Only the recursion path is kept in memory.' },
  java: `class Solution {
 static class TreeNode {
  int val; TreeNode left, right;
  TreeNode(int val) { this.val = val; }
 }

 public boolean isValidBST(TreeNode root) {
  return fits(root, null, null);
 }

 private boolean fits(TreeNode node, Integer low, Integer high) {
  if (node == null) return true;
  if (low != null && node.val <= low) return false;
  if (high != null && node.val >= high) return false;
  return fits(node.left, low, node.val) && fits(node.right, node.val, high);
 }
}`,
  edges: ['A value deep down that is fine for its parent but breaks a grandparent.', 'Equal values are not allowed.', 'Values at Integer.MIN_VALUE or MAX_VALUE break int sentinels, so use null or long.'],
  frames: tree => {
   const all = readTree(tree), draw = treeGraph(all), marks = {}, seen = [], frames = [];
   const push = (say, vars) => frames.push({ say, graph: draw(marks), rows: [{ label: 'allowed range per visited node', cells: [...seen] }], vars });
   push('The root has no limits. Every step down adds one limit from the node we pass.', { low: '-∞', high: '∞' });
   const walk = (n, low, high) => {
    if (!n) return true;
    const lo = low === null ? '-∞' : String(low), hi = high === null ? '∞' : String(high), range = '(' + lo + ', ' + hi + ')';
    seen.push(n.v + ' in ' + range);
    if (low !== null && n.v <= low || high !== null && n.v >= high) {
     marks[n.id] = 'bad';
     push(n.v + ' is not strictly inside ' + range + '. Some ancestor set that limit, so the tree breaks the rule.', { low: lo, high: hi, valid: 'false' });
     return false;
    }
    marks[n.id] = 'on';
    push(n.v + ' fits in ' + range + '. Its left branch must stay below ' + n.v + ', its right branch above it.', { low: lo, high: hi });
    const ok = walk(n.left, low, n.v) && walk(n.right, n.v, high);
    if (ok) marks[n.id] = 'done';
    return ok;
   };
   if (walk(all[0], null, null)) push('Every node sat inside its range, so the whole tree keeps the rule.', { valid: 'true' });
   return frames;
  },
  quiz: [
   { id: 'dsa-valid-bst-q1', type: 'bug', q: 'This check returns true for some wrong trees. Why?', code: 'boolean ok(TreeNode n) {\n if (n == null) return true;\n if (n.left != null && n.left.val >= n.val) return false;\n if (n.right != null && n.right.val <= n.val) return false;\n return ok(n.left) && ok(n.right);\n}', options: ['It only compares neighbours, not all ancestors', 'It should use || between the two calls', 'It rejects equal values'], answer: 0, why: 'In 5,1,7,-,-,3,8 every parent and child pair looks fine, but 3 sits to the right of 5. Rejecting equal values is correct here.' },
   { id: 'dsa-valid-bst-q2', type: 'complete', q: 'Complete the call for the right child.', code: 'return fits(node.left, low, node.val) && fits(node.right, ____);', options: ['low, node.val', 'node.val, low', 'node.val, high'], answer: 2, why: 'On the right, the values must be above the node, so it becomes the new low. The old high still applies.' },
   { id: 'dsa-valid-bst-q3', type: 'choose', q: 'Which walk of a correct tree gives the numbers in strictly rising order?', options: ['Node, left, right', 'Left, node, right', 'Level by level'], answer: 1, why: 'Left, node, right visits everything smaller first, then the node, then everything larger. This gives a second way to check the rule.' }] },

 { id: 'dsa-kth-largest', kind: 'dsa', topic: 'heaps', title: 'The last prize on the podium', level: 2, minutes: 20,
  lc: { n: 215, title: 'Kth Largest Element in an Array', slug: 'kth-largest-element-in-an-array' },
  problem: 'A baking contest gives prizes to the k best scores. The scores arrive in no order. Find the score of the last prize winner: the k-th highest score. Two equal scores count as two places.',
  limits: ['1 to 12 scores', 'Each score from -99 to 99', 'k from 1 to 7, never more than the number of scores'],
  args: [{ id: 'nums', label: 'Scores', type: 'ints', value: [7, 2, 9, 4, 8, 1, 6], max: 12 }, { id: 'k', label: 'Number of prizes', type: 'int', value: 3 }],
  examples: [{ args: [[7, 2, 9, 4, 8, 1, 6], 3], out: '7' }, { args: [[5, 5, 3], 2], out: '5' }, { args: [[4], 1], out: '4' }],
  check: (nums, k) => checkInts(nums, 1, 12, -99, 99, 'Scores') || (isInt(k, 1, Math.min(7, nums.length)) ? '' : 'k must be from 1 to 7 and not more than the number of scores.'),
  solve: (nums, k) => String([...nums].sort((a, b) => b - a)[k - 1]),
  pattern: 'A min-heap that holds only the k largest so far',
  hints: ['Do you need all the scores in order, or only a few of them?', 'Keep only the k best seen so far. When a new score arrives, which one of those k might it push out?', 'The one to push out is the smallest of the k. Use a structure that always has its smallest item on top.'],
  brute: { idea: 'Sort all the scores and read position k from the top.', time: 'O(n log n)', space: 'O(1) to O(n)' },
  best: { idea: 'Keep a min-heap of size k. Its top is the weakest of the current k best. At the end that is the answer.', steps: ['Fill the heap with the first k scores; each new one sifts up.', 'For each later score, compare it with the top.', 'If it is larger, put it on top and sift it down. Otherwise skip it.', 'Return the top.'], time: 'O(n log k)', space: 'O(k)', why: 'Each of the n scores costs at most one walk up or down a heap of height log k.' },
  java: `import java.util.PriorityQueue;

class Solution {
 public int findKthLargest(int[] nums, int k) {
  PriorityQueue<Integer> best = new PriorityQueue<>();
  for (int x : nums) {
   if (best.size() < k) {
    best.add(x);
   } else if (x > best.peek()) {
    best.poll();
    best.add(x);
   }
  }
  return best.peek();
 }
}`,
  edges: ['k equals 1: the heap holds only the maximum.', 'k equals n: the answer is the minimum.', 'Repeated scores take separate places.'],
  frames: (nums, k) => {
   const heap = [], frames = [];
   const graph = on => {
    const nodes = heap.map((v, i) => { const d = Math.floor(Math.log2(i + 1)), slot = i + 1 - 2 ** d; return { id: 'h' + i, label: String(v), x: Math.round((slot + 0.5) * 100 / 2 ** d), y: 12 + d * 30 }; });
    return { nodes, edges: heap.slice(1).map((_, i) => ({ a: 'h' + Math.floor(i / 2), b: 'h' + (i + 1) })), marks: Object.fromEntries(on.map(i => ['h' + i, 'on'])) };
   };
   const push = (say, i, on = []) => frames.push({ say, rows: [{ label: 'scores', cells: [...nums], marks: i < nums.length && i >= 0 ? { [i]: 'on' } : {} }], ...(heap.length ? { graph: graph(on) } : {}), vars: { k, held: heap.length, ...(heap.length ? { smallestHeld: heap[0] } : {}) } });
   const swap = (a, b) => { [heap[a], heap[b]] = [heap[b], heap[a]]; };
   push('We keep at most ' + k + ' scores, the best so far. The smallest of them sits on top, because it is the first one to lose its place.', -1);
   nums.forEach((x, i) => {
    if (heap.length < k) {
     let c = heap.push(x) - 1;
     push('There is still room, so ' + x + ' goes into the next free spot at the bottom.', i, [c]);
     while (c > 0) {
      const p = Math.floor((c - 1) / 2); if (heap[p] <= heap[c]) break;
      swap(p, c); push('Sift up: ' + x + ' is smaller than its parent ' + heap[c] + ', so they swap. A parent must not be larger than its child.', i, [p, c]); c = p;
     }
    } else if (x > heap[0]) {
     const out = heap[0]; heap[0] = x;
     push(x + ' beats the weakest held score ' + out + '. So ' + out + ' cannot be in the best ' + k + ', and ' + x + ' takes the top.', i, [0]);
     let p = 0;
     while (2 * p + 1 < heap.length) {
      let c = 2 * p + 1; if (c + 1 < heap.length && heap[c + 1] < heap[c]) c++;
      if (heap[p] <= heap[c]) break;
      swap(p, c); push('Sift down: swap with the smaller child ' + heap[p] + ', so that the smallest comes back to the top.', i, [p, c]); p = c;
     }
    } else push(x + ' is not larger than ' + heap[0] + ', the weakest held score. There are already ' + k + ' scores at least as good, so skip it.', i, [0]);
   });
   push('All scores are seen. The top, ' + heap[0] + ', is the smallest of the ' + k + ' largest, so it is the answer.', nums.length, [0]);
   return frames;
  },
  quiz: [
   { id: 'dsa-kth-largest-q1', type: 'choose', q: 'Why a min-heap and not a max-heap for the k best?', options: ['A min-heap is faster to build', 'The item to throw away is the smallest, so it should be on top', 'A max-heap cannot hold equal values'], answer: 1, why: 'Every new score is compared with the weakest of the k. A max-heap shows the strongest, which we never remove.' },
   { id: 'dsa-kth-largest-q2', type: 'complexity', q: 'n scores, and a heap that never holds more than k. What is the running time?', options: ['O(n log n)', 'O(k log n)', 'O(n log k)'], answer: 2, why: 'There are n scores and each heap step costs O(log k). O(n log n) would be the cost of sorting or of a heap with all n.' },
   { id: 'dsa-kth-largest-q3', type: 'output', q: 'What does this print?', code: 'PriorityQueue<Integer> q = new PriorityQueue<>();\nfor (int x : new int[] {4, 1, 6, 3}) {\n q.add(x);\n if (q.size() > 2) q.poll();\n}\nSystem.out.println(q.peek());', options: ['4', '6', '3'], answer: 0, why: 'poll removes the smallest, so the queue ends with 4 and 6. peek shows the smaller one, 4.' }] },

 { id: 'dsa-count-islands', kind: 'dsa', topic: 'graphs', title: 'Counting islands from the air', level: 2, minutes: 15,
  lc: { n: 200, title: 'Number of Islands', slug: 'number-of-islands' },
  problem: 'A drone photo is split into squares. 1 means land and 0 means water. Squares of land that share a side belong to the same island. Corners that only touch do not count. How many islands are in the photo?',
  limits: ['1 to 7 rows and 1 to 7 columns', 'Every square is 0 or 1'],
  args: [{ id: 'map', label: 'Photo (1 land, 0 water)', type: 'matrix', value: [[1, 1, 0, 0], [0, 1, 0, 1], [0, 0, 0, 1], [1, 0, 1, 1]], max: 7 }],
  examples: [{ args: [[[1, 1, 0, 0], [0, 1, 0, 1], [0, 0, 0, 1], [1, 0, 1, 1]]], out: '3' }, { args: [[[1, 0], [0, 1]]], out: '2' }, { args: [[[0, 0, 0]]], out: '0' }],
  check: map => Array.isArray(map) && map.length >= 1 && map.length <= 7 && Array.isArray(map[0]) && map[0].length >= 1 && map[0].length <= 7 && map.every(r => isInts(r, map[0].length, map[0].length, 0, 1)) ? '' : 'Give 1 to 7 rows of equal length (1 to 7), using only 0 and 1.',
  solve: map => {
   const h = map.length, w = map[0].length, label = map.map((r, i) => r.map((v, j) => v ? i * w + j : -1));
   for (let again = true; again;) { again = false; for (let i = 0; i < h; i++) for (let j = 0; j < w; j++) for (const [a, b] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]]) if (label[i][j] >= 0 && label[a]?.[b] >= 0 && label[a][b] < label[i][j]) { label[i][j] = label[a][b]; again = true; } }
   return String(new Set(label.flat().filter(v => v >= 0)).size);
  },
  pattern: 'Flood fill: one search per connected group of cells',
  hints: ['If you stand on one square of land, which other squares are surely the same island?', 'Scan the photo. When you find land you have not seen, that is a new island. What must you do before you go on scanning?', 'Spread from that square to every connected land square and mark them all, so that none is counted again.'],
  brute: { idea: 'Give every land square its own number. Pass over the grid again and again, copying the smaller number to neighbours, until nothing changes. Count the numbers left.', time: 'O((rows·cols)²)', space: 'O(rows·cols)' },
  best: { idea: 'Each unvisited land cell starts one new island. A search from it marks the whole island.', steps: ['Scan the cells row by row.', 'On unvisited land, add one to the count.', 'Search its four neighbours, then theirs, marking each land cell.', 'Continue the scan.'], time: 'O(rows·cols)', space: 'O(rows·cols)', why: 'The scan reads every cell once and the searches enter every land cell once. In the worst case the stack holds almost all cells.' },
  java: `import java.util.ArrayDeque;
import java.util.Deque;

class Solution {
 public int numIslands(char[][] grid) {
  int rows = grid.length, cols = grid[0].length, count = 0;
  int[][] steps = {{1, 0}, {-1, 0}, {0, 1}, {0, -1}};
  Deque<int[]> queue = new ArrayDeque<>();
  for (int r = 0; r < rows; r++) {
   for (int c = 0; c < cols; c++) {
    if (grid[r][c] != '1') continue;
    count++;
    grid[r][c] = '0';
    queue.add(new int[] {r, c});
    while (!queue.isEmpty()) {
     int[] cell = queue.remove();
     for (int[] s : steps) {
      int y = cell[0] + s[0], x = cell[1] + s[1];
      if (y >= 0 && y < rows && x >= 0 && x < cols && grid[y][x] == '1') {
       grid[y][x] = '0';
       queue.add(new int[] {y, x});
      }
     }
    }
   }
  }
  return count;
 }
}`,
  edges: ['All water gives 0.', 'All land gives 1.', 'Land that touches only at corners is separate.', 'The Java code changes the input grid; copy it if the caller needs it.'],
  frames: map => {
   const h = map.length, w = map[0].length, marks = {}, seen = new Set(), frames = []; let count = 0;
   const push = say => frames.push({ say, grid: { cells: map.map(r => [...r]), marks: { ...marks } }, vars: { islands: count } });
   push('Scan row by row. Only land that no earlier search reached can start a new island.');
   for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) {
    if (!map[r][c] || seen.has(r + ',' + c)) continue;
    count++; seen.add(r + ',' + c);
    let wave = [[r, c]]; marks[r + ',' + c] = 'on';
    push('Row ' + (r + 1) + ', column ' + (c + 1) + ' is unvisited land, so it is island ' + count + '. Now we mark all of it, so that it is counted only once.');
    while (wave.length) {
     const next = [];
     for (const [y, x] of wave) for (const [a, b] of [[y + 1, x], [y - 1, x], [y, x + 1], [y, x - 1]]) if (map[a]?.[b] === 1 && !seen.has(a + ',' + b)) { seen.add(a + ',' + b); next.push([a, b]); }
     for (const [y, x] of wave) marks[y + ',' + x] = 'done';
     for (const [y, x] of next) marks[y + ',' + x] = 'on';
     if (next.length) push('The search spreads by sides to ' + many(next.length, 'more square') + '. They touch island ' + count + ', so they add nothing to the count.');
     wave = next;
    }
   }
   push('The scan is over. ' + (count === 1 ? '1 search' : count + ' searches') + ' started, so the answer is ' + count + '.');
   return frames;
  },
  quiz: [
   { id: 'dsa-count-islands-q1', type: 'bug', q: 'In a queue-based fill, a cell is marked only when it is removed from the queue. What happens?', options: ['The island count becomes too high', 'The same cell can be added to the queue many times', 'Some land is never visited'], answer: 1, why: 'Until it is removed, other neighbours still see it as unvisited and add it again. The count stays right, but time and memory grow. Mark when you add.' },
   { id: 'dsa-count-islands-q2', type: 'output', q: 'How many islands does a 3 by 3 board have when land and water alternate and the corners are land?', options: ['5', '1', '4'], answer: 0, why: 'The five land squares touch only at corners, and corners do not connect.' },
   { id: 'dsa-count-islands-q3', type: 'complexity', q: 'The grid has R rows and C columns, all land. What is the time of the full algorithm?', options: ['O((R·C)²)', 'O(R + C)', 'O(R·C)'], answer: 2, why: 'There is one search, and it enters each cell once. The scan then skips visited cells in constant time each, so it is not squared.' }] },

 { id: 'dsa-course-order', kind: 'dsa', topic: 'graphs', title: 'Can the renovation ever finish?', level: 2, minutes: 20,
  lc: { n: 207, title: 'Course Schedule', slug: 'course-schedule' },
  problem: 'A house renovation has n jobs, numbered from 0. Some rules say that one job must be finished before another can start. "0>1" means job 0 before job 1. Can all jobs be finished?',
  limits: ['1 to 8 jobs', 'Up to 16 rules, none written twice', 'Rules look like 0>1, 1>2 (may be empty)'],
  args: [{ id: 'n', label: 'Number of jobs', type: 'int', value: 5 }, { id: 'rules', label: 'Rules (before>after)', type: 'string', value: '0>1, 0>2, 1>3, 2>3, 3>4', max: 100 }],
  examples: [{ args: [5, '0>1, 0>2, 1>3, 2>3, 3>4'], out: 'true' }, { args: [4, '0>1, 1>2, 2>1, 2>3'], out: 'false' }, { args: [2, ''], out: 'true' }],
  check: (n, rules) => {
   if (!isInt(n, 1, 8)) return 'Use 1 to 8 jobs.';
   const pairs = readPairs(rules);
   if (!pairs) return 'Write rules like 0>1, 1>2.';
   if (pairs.length > 16) return 'At most 16 rules.';
   if (pairs.some(([a, b]) => a >= n || b >= n)) return 'Jobs are numbered from 0 to ' + (n - 1) + '.';
   return new Set(pairs.map(String)).size === pairs.length ? '' : 'Do not write a rule twice.';
  },
  solve: (n, rules) => {
   const pairs = readPairs(rules), state = Array(n).fill(0);
   const loops = i => { if (state[i]) return state[i] === 1; state[i] = 1; const bad = pairs.some(([a, b]) => a === i && loops(b)); state[i] = 2; return bad; };
   return String(!state.some((_, i) => loops(i)));
  },
  pattern: 'Topological order using in-degrees (Kahn)',
  hints: ['Which jobs could you start on the very first day?', 'Count, for each job, how many unfinished jobs it still waits for. What changes when you finish one?', 'Keep a queue of jobs that wait for nothing. Finish one, lower the counts of the jobs after it, and add any that reach zero. Did you finish all n?'],
  brute: { idea: 'Repeat n times: search all jobs for one whose earlier jobs are all done, checking every rule each time.', time: 'O(n·(n + m)) or worse', space: 'O(n)' },
  best: { idea: 'Take jobs with in-degree 0, remove their outgoing edges, and repeat. All jobs get taken only when there is no cycle.', steps: ['Build the adjacency list and count in-degrees.', 'Queue every job with in-degree 0.', 'Take one, count it, and lower the in-degree of each next job.', 'Queue a job when its in-degree reaches 0.', 'Answer true only if the count equals n.'], time: 'O(n + m), with m rules', space: 'O(n + m)', why: 'Each job enters the queue at most once and each rule is looked at once.' },
  java: `import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.List;
import java.util.Queue;

class Solution {
 public boolean canFinish(int numCourses, int[][] prerequisites) {
  List<List<Integer>> next = new ArrayList<>();
  for (int i = 0; i < numCourses; i++) next.add(new ArrayList<>());
  int[] waiting = new int[numCourses];
  for (int[] p : prerequisites) {
   next.get(p[1]).add(p[0]);
   waiting[p[0]]++;
  }
  Queue<Integer> ready = new ArrayDeque<>();
  for (int i = 0; i < numCourses; i++) {
   if (waiting[i] == 0) ready.add(i);
  }
  int done = 0;
  while (!ready.isEmpty()) {
   int course = ready.remove();
   done++;
   for (int after : next.get(course)) {
    if (--waiting[after] == 0) ready.add(after);
   }
  }
  return done == numCourses;
 }
}`,
  edges: ['No rules: always possible.', 'A job that must come before itself is a cycle.', 'Separate groups of jobs: one cycle anywhere makes the answer false.', 'On LeetCode the pair [a, b] means b comes before a.'],
  frames: (n, rules) => {
   const pairs = readPairs(rules), base = ring(n), marks = {}, waiting = Array(n).fill(0), gone = new Set(), frames = []; let done = 0;
   pairs.forEach(([, b]) => waiting[b]++);
   const queue = waiting.map((w, i) => w ? -1 : i).filter(i => i >= 0);
   const push = (say, cur) => frames.push({ say, graph: { nodes: base, edges: pairs.map(([a, b]) => ({ a: 'c' + a, b: 'c' + b, dir: true, ...(a === cur ? { state: 'on' } : gone.has(a) ? { state: 'dim' } : {}) })), marks: { ...marks } }, rows: [{ label: 'jobs each one still waits for', cells: [...waiting] }, { label: 'ready queue', cells: [...queue] }], vars: { finished: done, jobs: n } });
   push('For each job, count the rules that point to it. A job with count 0 waits for nothing.', -1);
   queue.forEach(i => { marks['c' + i] = 'on'; });
   push(queue.length ? 'Jobs ' + queue.join(', ') + ' wait for nothing, so they can start now.' : 'Every job waits for another one. Nothing can ever start.', -1);
   while (queue.length) {
    const job = queue.shift(), freed = []; done++; gone.add(job); marks['c' + job] = 'done';
    for (const [a, b] of pairs) if (a === job && --waiting[b] === 0) { queue.push(b); freed.push(b); marks['c' + b] = 'on'; }
    push('Finish job ' + job + ' and lower the count of every job after it. ' + (freed.length ? 'Now ready: ' + freed.join(', ') + ', because nothing else holds them back.' : 'No new job reaches 0 yet.'), job);
   }
   if (done < n) waiting.forEach((w, i) => { if (w) marks['c' + i] = 'bad'; });
   push(done === n ? 'All ' + n + ' jobs were finished, so the rules contain no loop. The answer is true.' : 'Only ' + done + ' of ' + n + ' finished. The rest wait on each other in a loop, so the answer is false.', -1);
   return frames;
  },
  quiz: [
   { id: 'dsa-course-order-q1', type: 'choose', q: 'The queue is empty, but only 3 of 5 jobs are finished. What is true?', options: ['The two jobs have no rules at all', 'There is a cycle among the rules', 'The queue should have started with every job'], answer: 1, why: 'Every unfinished job still waits for an unfinished job, and following those waits must repeat a job. A job with no rules would have started in the queue.' },
   { id: 'dsa-course-order-q2', type: 'complete', q: 'Complete the line so that a job is queued exactly once, at the right moment.', code: 'for (int after : next.get(course)) {\n if (____) ready.add(after);\n}', options: ['--waiting[after] == 0', 'waiting[after]-- == 0', '--waiting[after] >= 0'], answer: 0, why: '--x gives the new value, so it is 0 when the last rule is removed. x-- gives the old value and would never queue the job.' },
   { id: 'dsa-course-order-q3', type: 'complexity', q: 'n jobs and m rules, stored as an adjacency list. What is the running time?', options: ['O(n·m)', 'O(n²)', 'O(n + m)'], answer: 2, why: 'Each job is handled once and each rule once. O(n·m) would mean scanning all rules again for every job.' }] },

 { id: 'dsa-subsets', kind: 'dsa', topic: 'backtracking', title: 'Every possible pizza order', level: 2, minutes: 15,
  lc: { n: 78, title: 'Subsets', slug: 'subsets' },
  problem: 'A pizza shop has a few toppings, each with its own number. A pizza can have any of them, all of them, or none. Each topping appears at most once on a pizza. List every different pizza.',
  limits: ['1 to 3 toppings', 'Different numbers from -10 to 10', 'LeetCode allows up to 10'],
  args: [{ id: 'nums', label: 'Toppings', type: 'ints', value: [1, 2, 3], max: 3 }],
  examples: [{ args: [[1, 2, 3]], out: '[[], [1], [1, 2], [1, 2, 3], [1, 3], [2], [2, 3], [3]]' }, { args: [[4, 9]], out: '[[], [4], [4, 9], [9]]' }, { args: [[7]], out: '[[], [7]]' }],
  check: nums => checkInts(nums, 1, 3, -10, 10, 'Toppings') || (new Set(nums).size === nums.length ? '' : 'Toppings must be different.'),
  solve: nums => {
   const out = [];
   for (let mask = 0; mask < 1 << nums.length; mask++) out.push(nums.map((_, i) => i).filter(i => mask >> i & 1));
   out.sort((a, b) => { for (let i = 0; i < a.length && i < b.length; i++) if (a[i] !== b[i]) return a[i] - b[i]; return a.length - b.length; });
   return nested(out.map(s => s.map(i => nums[i])));
  },
  pattern: 'Backtracking: choose, explore, undo',
  hints: ['How many pizzas are there with one topping to choose from? With two? What does each new topping do to the count?', 'Build one pizza step by step. To avoid repeats, only add toppings that come after the last one you added.', 'Record the pizza as it is. Then for each later topping: add it, call yourself, and take it off again.'],
  brute: { idea: 'Count from 0 to 2ⁿ - 1. Bit i of the number says whether topping i is on the pizza.', time: 'O(n·2ⁿ)', space: 'O(1) besides the output' },
  best: { idea: 'Walk a tree of choices with one shared list. Every node of the tree is one answer.', steps: ['Save a copy of the current list.', 'For each index from start: add that item.', 'Recurse with the next index as start.', 'Remove the item before trying the next one.'], time: 'O(n·2ⁿ)', space: 'O(n) besides the output', why: 'There are 2ⁿ subsets and copying one costs up to n. The shared list and the recursion are at most n deep. Counting bits is just as fast; the walk is the one that also works when choices must be cut early.' },
  java: `import java.util.ArrayList;
import java.util.List;

class Solution {
 public List<List<Integer>> subsets(int[] nums) {
  List<List<Integer>> out = new ArrayList<>();
  build(nums, 0, new ArrayList<>(), out);
  return out;
 }

 private void build(int[] nums, int start, List<Integer> current, List<List<Integer>> out) {
  out.add(new ArrayList<>(current));
  for (int i = start; i < nums.length; i++) {
   current.add(nums[i]);
   build(nums, i + 1, current, out);
   current.remove(current.size() - 1);
  }
 }
}`,
  edges: ['The empty pizza is always one of the answers.', 'Negative numbers change nothing.', 'Store a copy: the shared list keeps changing.'],
  frames: nums => {
   const make = (start, items) => ({ items, kids: nums.map((v, i) => i).filter(i => i >= start).map(i => make(i + 1, [...items, nums[i]])) });
   const root = make(0, []), at = spread([root], n => n.kids, 10, 26), all = [...at.keys()], name = n => '{' + n.items.join(',') + '}';
   const key = n => 's' + all.indexOf(n), marks = {}, seen = [root], out = [], frames = [];
   const push = (say, cur) => frames.push({ say, graph: { nodes: seen.map(n => ({ id: key(n), label: name(n), x: at.get(n).x, y: at.get(n).y })), edges: seen.flatMap(n => n.kids.filter(k => seen.includes(k)).map(k => ({ a: key(n), b: key(k), dir: true }))), marks: { ...marks } }, rows: [{ label: 'current list', cells: [...cur] }], vars: { saved: out.length } });
   const walk = n => {
    out.push(n.items); marks[key(n)] = 'on';
    push('Save a copy of ' + name(n) + '. Every stop on the walk is a valid pizza, so we save before adding more.', n.items);
    for (const k of n.kids) {
     const added = k.items[k.items.length - 1];
     marks[key(n)] = 'done'; seen.push(k); walk(k);
     marks[key(k)] = 'dim'; marks[key(n)] = 'on';
     push('Undo: remove ' + added + ' and return to ' + name(n) + '. The shared list must look as before, or the next choice would carry ' + added + ' with it.', n.items);
    }
   };
   walk(root);
   push('The walk is back at the start with ' + out.length + ' saved pizzas: 2 to the power of ' + nums.length + ', one yes or no per topping.', []);
   return frames;
  },
  quiz: [
   { id: 'dsa-subsets-q1', type: 'bug', q: 'The result holds the right number of lists, but all of them are empty. Why?', code: 'out.add(current);\nfor (int i = start; i < nums.length; i++) {\n current.add(nums[i]);\n build(nums, i + 1, current, out);\n current.remove(current.size() - 1);\n}', options: ['remove deletes the wrong item', 'The loop should start at 0', 'out keeps the same list object, which ends up empty'], answer: 2, why: 'Every entry points to one shared list, and all additions are undone by the end. Add new ArrayList<>(current) instead.' },
   { id: 'dsa-subsets-q2', type: 'output', q: 'How many subsets do 6 different items have?', options: ['64', '36', '720'], answer: 0, why: 'Each item is in or out, so 2 to the power of 6. 720 counts orderings of 6 items, not subsets.' },
   { id: 'dsa-subsets-q3', type: 'choose', q: 'Why does the recursive call pass i + 1 and not start + 1?', options: ['So that the list stays sorted by value', 'So that only items after the one just taken can be added', 'So that the empty subset is saved once'], answer: 1, why: 'With start + 1, later branches could pick items again or in another order, giving repeats. The input does not need to be sorted.' }] },

 { id: 'dsa-jump-reach', kind: 'dsa', topic: 'greedy', title: 'Stepping stones with springs', level: 2, minutes: 12,
  lc: { n: 55, title: 'Jump Game', slug: 'jump-game' },
  problem: 'A frog sits on the first stone of a straight line. Each stone has a spring with a number: the farthest the frog can jump forward from that stone. It may jump any shorter distance too. Can the frog reach the last stone?',
  limits: ['1 to 14 stones', 'Each number from 0 to 14'],
  args: [{ id: 'nums', label: 'Spring strength per stone', type: 'ints', value: [2, 2, 0, 1, 0], max: 14 }],
  examples: [{ args: [[2, 2, 0, 1, 0]], out: 'true' }, { args: [[3, 0, 1, 0, 2, 0]], out: 'false' }, { args: [[0]], out: 'true' }],
  check: nums => checkInts(nums, 1, 14, 0, 14, 'Stones'),
  solve: nums => { const can = nums.map(() => false); can[nums.length - 1] = true; for (let i = nums.length - 2; i >= 0; i--) for (let j = 1; j <= nums[i] && i + j < nums.length; j++) if (can[i + j]) can[i] = true; return String(can[0]); },
  pattern: 'Greedy: keep the farthest stone reachable so far',
  hints: ['If the frog can reach stone 5, what can you say about stones 1 to 4?', 'You do not need to choose the jumps. You only need to know how far the frog could get.', 'Walk the stones and keep the farthest reachable index. If you arrive at a stone beyond it, stop.'],
  brute: { idea: 'Try every jump length from every stone by recursion.', time: 'O(2ⁿ)', space: 'O(n)' },
  best: { idea: 'The reachable stones always form one unbroken stretch from the start. Track only its far end.', steps: ['Set reach to 0.', 'For each index i: if i > reach, answer false.', 'Otherwise set reach to the larger of reach and i + nums[i].', 'If the loop ends, answer true.'], time: 'O(n)', space: 'O(1)', why: 'One pass with one number. Which jumps got there never matters.' },
  java: `class Solution {
 public boolean canJump(int[] nums) {
  int reach = 0;
  for (int i = 0; i < nums.length; i++) {
   if (i > reach) return false;
   reach = Math.max(reach, i + nums[i]);
  }
  return true;
 }
}`,
  edges: ['One stone: the frog is already there.', 'A 0 is harmless when an earlier jump passes over it.', 'A 0 on the first of several stones means false.'],
  frames: nums => {
   const n = nums.length, frames = []; let reach = 0;
   const push = (say, i) => {
    const marks = {}; for (let j = 0; j < n; j++) if (j < i) marks[j] = 'done'; else if (j > reach) marks[j] = 'dim';
    if (i >= 0 && i < n) marks[i] = i > reach ? 'bad' : 'on';
    frames.push({ say, rows: [{ label: 'springs', cells: [...nums], marks, ptr: { reach: Math.min(reach, n - 1), ...(i >= 0 && i < n ? { i } : {}) }, window: [0, Math.min(reach, n - 1)] }], vars: { reach } });
   };
   push('We only track the farthest stone the frog can reach. Every stone before it is reachable too, because shorter jumps are allowed.', -1);
   for (let i = 0; i < n; i++) {
    if (i > reach) { push('Stone ' + i + ' is past reach ' + reach + '. No earlier stone can get the frog here, so the answer is false.', i); return frames; }
    const far = i + nums[i], grew = far > reach; reach = Math.max(reach, far);
    push('From stone ' + i + ' the frog can get to ' + far + '. ' + (grew ? 'That is new ground, so reach grows.' : 'That adds nothing beyond reach ' + reach + '.'), i);
   }
   push('Every stone up to the last one was within reach, so the answer is true.', n);
   return frames;
  },
  quiz: [
   { id: 'dsa-jump-reach-q1', type: 'output', q: 'What is the answer for the stones 3, 2, 1, 0, 4?', options: ['true', 'false'], answer: 1, why: 'Every route ends on the 0 at index 3. Reach stops at 3 and the last stone is at 4.' },
   { id: 'dsa-jump-reach-q2', type: 'bug', q: 'This version always jumps as far as it can. Which input breaks it?', code: 'int i = 0;\nwhile (i < nums.length - 1 && nums[i] > 0) i += nums[i];\nreturn i >= nums.length - 1;', options: ['[2, 3, 0, 0]', '[1, 1, 1, 1]', '[4, 0, 0, 0]'], answer: 0, why: 'It jumps from 0 to 2 and gets stuck on a 0. A shorter jump to index 1 gives 3 more steps and reaches the end.' },
   { id: 'dsa-jump-reach-q3', type: 'complete', q: 'Complete the update.', code: 'if (i > reach) return false;\nreach = ____;', options: ['reach + nums[i]', 'Math.max(reach, nums[i])', 'Math.max(reach, i + nums[i])'], answer: 2, why: 'A jump starts at i, so it ends at i + nums[i]. Adding to reach would chain jumps from a place the frog did not jump from.' }] },

 { id: 'dsa-coin-change', kind: 'dsa', topic: 'dp', title: 'Fewest tokens for the arcade', level: 2, minutes: 20,
  lc: { n: 322, title: 'Coin Change', slug: 'coin-change' },
  problem: 'An arcade sells tokens in a few fixed values. You have as many tokens of each value as you like. A game costs exactly some amount, and no change is given. What is the smallest number of tokens that pays it exactly? Answer -1 if it cannot be paid.',
  limits: ['1 to 4 token values, each from 1 to 20, all different', 'Amount from 0 to 13'],
  args: [{ id: 'coins', label: 'Token values', type: 'ints', value: [1, 3, 4], max: 4 }, { id: 'amount', label: 'Price', type: 'int', value: 6 }],
  examples: [{ args: [[1, 3, 4], 6], out: '2' }, { args: [[2], 3], out: '-1' }, { args: [[5], 0], out: '0' }],
  check: (coins, amount) => checkInts(coins, 1, 4, 1, 20, 'Token values') || (new Set(coins).size !== coins.length ? 'Token values must be different.' : isInt(amount, 0, 13) ? '' : 'The price must be from 0 to 13.'),
  solve: (coins, amount) => { let sums = [0]; const seen = new Set(sums); for (let used = 0; sums.length; used++) { if (sums.includes(amount)) return String(used); sums = [...new Set(sums.flatMap(s => coins.map(c => s + c)))].filter(s => s <= amount && !seen.has(s)); sums.forEach(s => seen.add(s)); } return '-1'; },
  pattern: 'Bottom-up dynamic programming over amounts',
  hints: ['Taking the largest token first can go wrong. Try values 1, 3, 4 and a price of 6.', 'Think about the last token you pay. What smaller price was left before it?', 'best[a] is one more than the smallest best[a - c] over all token values c. Fill it from 0 upwards.'],
  brute: { idea: 'Try every token as the next one, recursively, and keep the shortest way.', time: 'O(cᵃ) for c values and price a', space: 'O(a)' },
  best: { idea: 'Solve every price from 0 up to the target once, using the smaller answers.', steps: ['best[0] = 0, everything else unreachable.', 'For each price a, try every value c that is not above a.', 'If a - c is reachable, best[a] can be best[a - c] + 1.', 'Return best[amount], or -1 if unreachable.'], time: 'O(a·c)', space: 'O(a)', why: 'There are a prices and each tries c values. Each price is solved only once.' },
  java: `import java.util.Arrays;

class Solution {
 public int coinChange(int[] coins, int amount) {
  int none = amount + 1;
  int[] best = new int[amount + 1];
  Arrays.fill(best, none);
  best[0] = 0;
  for (int a = 1; a <= amount; a++) {
   for (int c : coins) {
    if (c <= a) best[a] = Math.min(best[a], best[a - c] + 1);
   }
  }
  return best[amount] == none ? -1 : best[amount];
 }
}`,
  edges: ['Price 0 needs 0 tokens.', 'Values that cannot make the price give -1.', 'A value larger than the price is skipped.', 'Do not use Integer.MAX_VALUE as "none": adding 1 overflows.'],
  frames: (coins, amount) => {
   const best = [0, ...Array(amount).fill(Infinity)], frames = [], show = v => v === Infinity ? '∞' : v;
   const push = (say, marks) => frames.push({ say, rows: [{ label: 'price', cells: best.map((_, i) => i) }, { label: 'fewest tokens', cells: best.map(show), marks }], vars: { tokens: coins.join(', ') } });
   push('Price 0 needs no tokens. All other prices start as ∞, which means no way found yet.', { 0: 'done' });
   for (let a = 1; a <= amount; a++) {
    let from = -1; const tries = [];
    for (const c of coins) if (c <= a) { tries.push(c + ' after ' + (a - c)); if (best[a - c] + 1 < best[a]) { best[a] = best[a - c] + 1; from = a - c; } }
    const marks = { [a]: 'on' }; if (from >= 0) marks[from] = 'good';
    push(from >= 0 ? 'Price ' + a + ': the best last token is ' + (a - from) + ', on top of price ' + from + '. So it needs ' + best[a] + '.' : 'Price ' + a + ': ' + (tries.length ? 'every smaller price it could build on is unreachable' : 'every token is too large') + ', so it stays ∞.', marks);
   }
   push(best[amount] === Infinity ? 'The target price is still ∞, so the answer is -1.' : 'Each price used only smaller, finished answers. The answer for ' + amount + ' is ' + best[amount] + '.', { [amount]: best[amount] === Infinity ? 'bad' : 'good' });
   return frames;
  },
  quiz: [
   { id: 'dsa-coin-change-q1', type: 'choose', q: 'For which values does "always take the largest token" give a wrong answer at price 6?', options: ['1, 2, 5', '1, 3, 4', '1, 5, 10'], answer: 1, why: 'Greedy takes 4, 1, 1, which is three tokens. Two tokens of 3 are enough. For the other two sets greedy is right at 6.' },
   { id: 'dsa-coin-change-q2', type: 'complexity', q: 'What are the time and space for price a and c token values?', options: ['O(a·c) time, O(a) space', 'O(cᵃ) time, O(a) space', 'O(a·c) time, O(a·c) space'], answer: 0, why: 'One row of size a, and c tries per cell. O(cᵃ) is the recursion without remembering answers.' },
   { id: 'dsa-coin-change-q3', type: 'bug', q: 'With price 3 and the single value 2, best[3] ends up as a large negative number. Why?', code: 'Arrays.fill(best, Integer.MAX_VALUE);\nbest[0] = 0;\nfor (int a = 1; a <= amount; a++)\n for (int c : coins)\n  if (c <= a) best[a] = Math.min(best[a], best[a - c] + 1);', options: ['Math.min picks the wrong side', 'best[0] should be 1', 'MAX_VALUE + 1 overflows to a negative number'], answer: 2, why: 'An unreachable cell plus 1 wraps around and then wins the minimum. Use amount + 1 as the "none" value.' }] },

 { id: 'dsa-edit-distance', kind: 'dsa', topic: 'dp', title: 'Fixing a typo in the fewest keystrokes', level: 3, minutes: 30,
  lc: { n: 72, title: 'Edit Distance', slug: 'edit-distance' },
  problem: 'A sign painter wrote one word but the customer ordered another. In one stroke the painter can add a letter anywhere, remove a letter, or paint one letter over with a different one. What is the smallest number of strokes that turns the first word into the second?',
  limits: ['Each word has 0 to 7 small letters a to z', 'LeetCode allows up to 500'],
  args: [{ id: 'from', label: 'Word painted', type: 'string', value: 'plan', max: 7 }, { id: 'to', label: 'Word ordered', type: 'string', value: 'lane', max: 7 }],
  examples: [{ args: ['plan', 'lane'], out: '2' }, { args: ['kitten', 'sitting'], out: '3' }, { args: ['', 'abc'], out: '3' }],
  check: (from, to) => [from, to].every(w => typeof w === 'string' && /^[a-z]{0,7}$/.test(w)) ? '' : 'Use 0 to 7 small letters a to z in each word.',
  solve: (from, to) => { const memo = new Map(), go = (i, j) => { if (i === from.length) return to.length - j; if (j === to.length) return from.length - i; const key = i + ',' + j; if (!memo.has(key)) memo.set(key, from[i] === to[j] ? go(i + 1, j + 1) : 1 + Math.min(go(i + 1, j), go(i, j + 1), go(i + 1, j + 1))); return memo.get(key); }; return String(go(0, 0)); },
  pattern: 'Two-dimensional dynamic programming over pairs of prefixes',
  hints: ['Look only at the last letters of both words. If they are equal, what is left to solve?', 'If they differ, there are three possible last strokes: add, remove, or paint over. Each leaves a smaller pair of word beginnings.', 'Make a table: d[i][j] is the cost from the first i letters to the first j letters. It needs the cells above, to the left, and diagonal.'],
  brute: { idea: 'Recurse on the last letters and try all three strokes each time, without remembering results.', time: 'O(3^(m+n))', space: 'O(m + n)' },
  best: { idea: 'Fill a table over all pairs of beginnings of the two words.', steps: ['Row 0 is 0, 1, 2, …: only adding. Column 0: only removing.', 'If the letters match, copy the diagonal.', 'Otherwise take 1 + the smallest of above (remove), left (add) and diagonal (paint over).', 'The bottom right cell is the answer.'], time: 'O(m·n)', space: 'O(m·n), or O(n) with two rows', why: 'There are (m+1)·(n+1) cells and each takes constant work.' },
  java: `class Solution {
 public int minDistance(String word1, String word2) {
  int m = word1.length(), n = word2.length();
  int[][] d = new int[m + 1][n + 1];
  for (int i = 0; i <= m; i++) d[i][0] = i;
  for (int j = 0; j <= n; j++) d[0][j] = j;
  for (int i = 1; i <= m; i++) {
   for (int j = 1; j <= n; j++) {
    if (word1.charAt(i - 1) == word2.charAt(j - 1)) {
     d[i][j] = d[i - 1][j - 1];
    } else {
     d[i][j] = 1 + Math.min(d[i - 1][j - 1], Math.min(d[i - 1][j], d[i][j - 1]));
    }
   }
  }
  return d[m][n];
 }
}`,
  edges: ['An empty word costs the length of the other word.', 'Equal words cost 0.', 'Same letters in a shifted order can be cheaper with one removal and one addition than with many paint-overs.'],
  frames: (from, to) => {
   const m = from.length, n = to.length, frames = [];
   const d = Array.from({ length: m + 1 }, (_, i) => Array.from({ length: n + 1 }, (_, j) => i === 0 ? j : j === 0 ? i : ''));
   const push = (say, marks) => frames.push({ say, grid: { cells: d.map(r => [...r]), marks, rows: ['', ...from], cols: ['', ...to] }, vars: { from: from || '(empty)', to: to || '(empty)' } });
   push('A cell is the cost of turning the letters up to its row into the letters up to its column. The edges need only adding or only removing.', {});
   for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) {
    const a = from[i - 1], b = to[j - 1], diag = d[i - 1][j - 1], up = d[i - 1][j], left = d[i][j - 1], marks = { [i + ',' + j]: 'on', [(i - 1) + ',' + (j - 1)]: 'done', [(i - 1) + ',' + j]: 'done', [i + ',' + (j - 1)]: 'done' };
    let say;
    if (a === b) { d[i][j] = diag; marks[(i - 1) + ',' + (j - 1)] = 'good'; say = 'Both end in "' + a + '". It needs no stroke, so copy the diagonal: ' + diag + '.'; }
    else {
     const low = Math.min(diag, up, left), [key, how] = diag === low ? [(i - 1) + ',' + (j - 1), 'paint "' + a + '" over as "' + b + '"'] : up === low ? [(i - 1) + ',' + j, 'remove "' + a + '"'] : [i + ',' + (j - 1), 'add "' + b + '"'];
     d[i][j] = low + 1; marks[key] = 'good'; say = '"' + a + '" and "' + b + '" differ. The smallest neighbour is ' + low + ', so ' + how + ': ' + (low + 1) + '.';
    }
    push(say, marks);
   }
   push('The bottom right cell covers both whole words, so the answer is ' + d[m][n] + '.', { [m + ',' + n]: 'good' });
   return frames;
  },
  quiz: [
   { id: 'dsa-edit-distance-q1', type: 'choose', q: 'Which neighbour of d[i][j] stands for removing the last letter of the first word?', options: ['d[i][j-1]', 'd[i-1][j-1]', 'd[i-1][j]'], answer: 2, why: 'After removing it, i-1 letters must still become the same j letters. d[i][j-1] is the case where a letter is added at the end.' },
   { id: 'dsa-edit-distance-q2', type: 'output', q: 'How many strokes turn "abc" into "cab"?', options: ['2', '3', '1'], answer: 0, why: 'Add "c" at the front and remove it from the end. Painting over all three letters costs 3 and is not the cheapest.' },
   { id: 'dsa-edit-distance-q3', type: 'complexity', q: 'You keep only the previous row and the current row. What changes?', options: ['Time becomes O(m + n)', 'Space becomes O(n), time stays O(m·n)', 'The answer is no longer exact'], answer: 1, why: 'Each cell still needs to be computed, but it only reads the row above and the cell to the left.' }] },

 { id: 'dsa-prefix-tree', kind: 'dsa', topic: 'tries', title: 'A contact list that answers as you type', level: 2, minutes: 20,
  lc: { n: 208, title: 'Implement Trie (Prefix Tree)', slug: 'implement-trie-prefix-tree' },
  problem: 'Build a phone contact list. It must save names, say whether an exact name was saved, and say whether any saved name starts with some letters. Here all names are saved first, then the questions come. "ann" asks for the exact name. "ann*" asks for any name that starts with "ann". Answer each question with true or false.',
  limits: ['1 to 6 names, each 1 to 6 small letters, 15 letters in total', '1 to 5 questions, each up to 7 small letters, with an optional * at the end'],
  args: [{ id: 'names', label: 'Names to save', type: 'strings', value: ['cat', 'car', 'dog'], max: 6 }, { id: 'asks', label: 'Questions', type: 'strings', value: ['car', 'ca', 'ca*', 'cow'], max: 5 }],
  examples: [{ args: [['cat', 'car', 'dog'], ['car', 'ca', 'ca*', 'cow']], out: '[true, false, true, false]' }, { args: [['anna', 'ann'], ['ann', 'an*', 'annab*']], out: '[true, true, false]' }, { args: [['a'], ['a', 'aa']], out: '[true, false]' }],
  check: (names, asks) => {
   if (!Array.isArray(names) || names.length < 1 || names.length > 6 || !names.every(w => isWord(w, 6))) return 'Give 1 to 6 names of 1 to 6 small letters.';
   if (names.join('').length > 15) return 'At most 15 letters in all names together.';
   return Array.isArray(asks) && asks.length >= 1 && asks.length <= 5 && asks.every(q => typeof q === 'string' && /^[a-z]{1,7}\*?$/.test(q)) ? '' : 'Give 1 to 5 questions: small letters, maybe with * at the end.';
  },
  solve: (names, asks) => list(asks.map(q => q.endsWith('*') ? names.some(w => w.startsWith(q.slice(0, -1))) : names.includes(q))),
  pattern: 'Trie: one node per shared prefix, with an end-of-word flag',
  hints: ['Many names begin with the same letters. Can those letters be stored only once?', 'Let each letter be a step from one point to the next. Names with the same beginning share the same steps.', 'Each node holds up to 26 children and a flag "a name ends here". An exact question needs the flag; a "starts with" question only needs the path.'],
  brute: { idea: 'Keep the names in a list and compare every question with every name.', time: 'O(N·L) per question', space: 'O(N·L)' },
  best: { idea: 'A tree of letters. Walking it takes one step per letter of the question, no matter how many names are stored.', steps: ['Insert: follow or create a child per letter, then set the flag on the last node.', 'Search: follow the letters; fail on a missing child.', 'Exact search needs the flag on the last node.', 'Starts-with only needs the walk to succeed.'], time: 'O(L) per operation, L = word length', space: 'O(total letters × 26)', why: 'Each letter is one array lookup. In the worst case no letters are shared and every letter has its own node.' },
  java: `class Trie {
 private static final class Node {
  final Node[] next = new Node[26];
  boolean isWord;
 }

 private final Node root = new Node();

 public void insert(String word) {
  Node node = root;
  for (char c : word.toCharArray()) {
   if (node.next[c - 'a'] == null) node.next[c - 'a'] = new Node();
   node = node.next[c - 'a'];
  }
  node.isWord = true;
 }

 public boolean search(String word) {
  Node node = walk(word);
  return node != null && node.isWord;
 }

 public boolean startsWith(String prefix) {
  return walk(prefix) != null;
 }

 private Node walk(String s) {
  Node node = root;
  for (int i = 0; i < s.length() && node != null; i++) {
   node = node.next[s.charAt(i) - 'a'];
  }
  return node;
 }
}`,
  edges: ['A name that is the start of another name.', 'A saved beginning is not a saved name.', 'The same name saved twice changes nothing.', 'A question longer than every name.'],
  frames: (names, asks) => {
   const all = prefixesOf(names), kids = p => all.filter(q => q.length === p.length + 1 && q.startsWith(p)).sort(), at = spread([''], kids, 6, 15);
   const key = p => p ? 't-' + p : 't', built = new Set(['']), ends = new Set(), frames = [], answers = [];
   const push = (say, marks, vars) => frames.push({ say, graph: { nodes: [...built].map(p => ({ id: key(p), label: (p ? p[p.length - 1] : '∅') + (ends.has(p) ? '•' : ''), x: at.get(p).x, y: at.get(p).y })), edges: [...built].filter(Boolean).map(p => ({ a: key(p.slice(0, -1)), b: key(p) })), marks }, vars });
   const path = (p, state) => Object.fromEntries(Array.from({ length: p.length + 1 }, (_, i) => [key(p.slice(0, i)), state]));
   push('The tree starts with an empty root. Each edge down adds one letter. A dot will mean that a name ends here.', {}, { saving: '-' });
   for (const w of names) {
    let have = 0; while (have < w.length && built.has(w.slice(0, have + 1))) have++;
    if (have) push('"' + w + '" begins with "' + w.slice(0, have) + '", which is already in the tree. Reuse those nodes: this is where the space is saved.', path(w.slice(0, have), 'on'), { saving: w });
    for (let i = have + 1; i <= w.length; i++) { built.add(w.slice(0, i)); push('No child "' + w[i - 1] + '" here yet, so make one.', path(w.slice(0, i), 'on'), { saving: w }); }
    ends.add(w);
    push('Put a dot on the last node of "' + w + '". Without it we could not tell a saved name from the start of a longer one.', path(w, 'done'), { saving: w });
   }
   for (const q of asks) {
    const pre = q.endsWith('*'), w = pre ? q.slice(0, -1) : q;
    let have = 0; while (have < w.length && built.has(w.slice(0, have + 1))) have++;
    const found = have === w.length, yes = found && (pre || ends.has(w)), marks = path(w.slice(0, have), yes ? 'good' : 'on');
    if (!yes) marks[key(w.slice(0, have))] = 'bad';
    answers.push(yes);
    push('"' + q + '": ' + (!found ? 'no child "' + w[have] + '" after ' + (have ? '"' + w.slice(0, have) + '"' : 'the root') + ', so no saved name goes this way: false.' : pre ? 'the whole path exists, so some name starts like this: true.' : yes ? 'the path exists and ends on a dot: true.' : 'the path exists but has no dot, so it is only the start of a name: false.'), marks, { asking: q, answers: list(answers) });
   }
   push('Each question cost only one step per letter, however many names are saved.', {}, { answers: list(answers) });
   return frames;
  },
  quiz: [
   { id: 'dsa-prefix-tree-q1', type: 'bug', q: 'search("ca") returns true after only "cat" was inserted. Which mistake explains it?', options: ['search returns node != null and ignores the word flag', 'insert forgets to create a node for the last letter', 'startsWith checks the flag'], answer: 0, why: 'The path c, a exists because of "cat". Only the flag says that a word ends there. A flag check in startsWith would cause false answers, not true ones.' },
   { id: 'dsa-prefix-tree-q2', type: 'complexity', q: 'The tree holds N words. What does search cost for a word of length L?', options: ['O(N·L)', 'O(L)', 'O(L log N)'], answer: 1, why: 'One child lookup per letter. The number of stored words does not change the walk.' },
   { id: 'dsa-prefix-tree-q3', type: 'tradeoff', q: 'What is the main cost of using an array of 26 children per node, compared with a map?', options: ['Slower lookups', 'It cannot store shared beginnings', 'More memory for empty slots'], answer: 2, why: 'Most slots stay null. A map saves memory on sparse nodes but adds hashing work to each step.' }] },

 { id: 'dsa-connected-groups', kind: 'dsa', topic: 'union-find', title: 'How many networks in the office?', level: 2, minutes: 20,
  lc: { n: 547, title: 'Number of Provinces', slug: 'number-of-provinces' },
  problem: 'An office has some computers. A table says which pairs are joined by a cable: a 1 in row i, column j means that computers i and j are joined. Computers that can reach each other through any chain of cables form one network. How many networks are there?',
  limits: ['1 to 7 computers', 'A square table of 0 and 1, the same both ways, with 1 on the diagonal'],
  args: [{ id: 'links', label: 'Cable table', type: 'matrix', value: [[1, 0, 1, 0, 0], [0, 1, 0, 1, 0], [1, 0, 1, 1, 0], [0, 1, 1, 1, 1], [0, 0, 0, 1, 1]], max: 7 }],
  examples: [{ args: [[[1, 0, 1, 0, 0], [0, 1, 0, 1, 0], [1, 0, 1, 1, 0], [0, 1, 1, 1, 1], [0, 0, 0, 1, 1]]], out: '1' }, { args: [[[1, 1, 0], [1, 1, 0], [0, 0, 1]]], out: '2' }, { args: [[[1]]], out: '1' }],
  check: links => checkTable(links),
  solve: links => { const seen = new Set(); let count = 0; const visit = i => { seen.add(i); links[i].forEach((v, j) => { if (v && !seen.has(j)) visit(j); }); }; links.forEach((_, i) => { if (!seen.has(i)) { count++; visit(i); } }); return String(count); },
  pattern: 'Union-Find with path compression and union by size',
  hints: ['At the start, how many networks are there if you ignore all cables?', 'Each cable either joins two networks into one, or changes nothing. How can you tell which?', 'Give every network one leader. Each computer points towards its leader. A cable between two different leaders links one to the other and lowers the count.'],
  brute: { idea: 'Give each computer its own label. For every cable, relabel every computer of one group with the other label.', time: 'O(n³)', space: 'O(n)' },
  best: { idea: 'Keep a forest. Each tree is one network, and its root is the leader. Merge trees when a cable joins two roots.', steps: ['Start with n trees of one node each.', 'For each cable, find both roots, shortening the paths on the way.', 'If the roots differ, hang the smaller tree under the larger and subtract one from the count.', 'Return the count.'], time: 'O(n²·α(n))', space: 'O(n)', why: 'The table has n² cells to read, and each find is almost constant (α grows extremely slowly). A depth-first search is O(n²) too; Union-Find also works when cables arrive one at a time.' },
  java: `class Solution {
 public int findCircleNum(int[][] isConnected) {
  int n = isConnected.length, groups = n;
  int[] parent = new int[n], size = new int[n];
  for (int i = 0; i < n; i++) {
   parent[i] = i;
   size[i] = 1;
  }
  for (int i = 0; i < n; i++) {
   for (int j = i + 1; j < n; j++) {
    if (isConnected[i][j] == 0) continue;
    int a = find(parent, i), b = find(parent, j);
    if (a == b) continue;
    if (size[a] < size[b]) { int t = a; a = b; b = t; }
    parent[b] = a;
    size[a] += size[b];
    groups--;
   }
  }
  return groups;
 }

 private int find(int[] parent, int x) {
  while (parent[x] != x) {
   parent[x] = parent[parent[x]];
   x = parent[x];
  }
  return x;
 }
}`,
  edges: ['One computer is one network.', 'No cables: the answer is n.', 'A cable inside a network changes nothing.', 'Each cable appears twice in the table; reading half is enough.'],
  frames: links => {
   const n = links.length, parent = links.map((_, i) => i), size = links.map(() => 1), frames = []; let groups = n, idle = [];
   const push = (say, marks = {}) => {
    const kids = p => parent.map((q, i) => q === p && i !== p ? i : -1).filter(i => i >= 0), at = spread(parent.map((p, i) => p === i ? i : -1).filter(i => i >= 0), kids, 12, 28);
    frames.push({ say, graph: { nodes: parent.map((_, i) => ({ id: 'p' + i, label: String(i), x: at.get(i).x, y: at.get(i).y })), edges: parent.map((p, i) => ({ a: 'p' + i, b: 'p' + p, dir: true })).filter(e => e.a !== e.b), marks }, rows: [{ label: 'parent of each computer', cells: [...parent] }], vars: { networks: groups } });
   };
   const flush = () => { if (idle.length) push('Cables ' + idle.join(', ') + ' join computers that already share a leader, so the count does not move.'); idle = []; };
   // Full path compression here, so that the shortcut is easy to see; the Java code halves the path, which has the same effect over time.
   const find = x => {
    let root = x; const chain = [];
    while (parent[root] !== root) { chain.push(root); root = parent[root]; }
    const moved = chain.filter(i => parent[i] !== root);
    if (moved.length) { flush(); moved.forEach(i => { parent[i] = root; }); push('Path compression: on the way to leader ' + root + ', point ' + moved.join(', ') + ' straight at it. The next find is shorter.', { ...Object.fromEntries(moved.map(i => ['p' + i, 'on'])), ['p' + root]: 'good' }); }
    return root;
   };
   push('Every computer starts as its own leader, so there are ' + many(n, 'network') + '. An arrow will point towards the leader.');
   for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    if (!links[i][j]) continue;
    let a = find(i), b = find(j);
    if (a === b) { idle.push(i + '-' + j); continue; }
    flush();
    if (size[a] < size[b]) [a, b] = [b, a];
    parent[b] = a; size[a] += size[b]; groups--;
    push('Cable ' + i + '-' + j + ' joins two leaders. Hang ' + b + ' under ' + a + ', the larger tree, so that paths stay short.', { ['p' + a]: 'good', ['p' + b]: 'on' });
   }
   flush();
   push('All cables are read. Each tree left is one network, so the answer is ' + groups + '.', Object.fromEntries(parent.map((p, i) => [p, i]).filter(([p, i]) => p === i).map(([, i]) => ['p' + i, 'good'])));
   return frames;
  },
  quiz: [
   { id: 'dsa-connected-groups-q1', type: 'bug', q: 'This union gives wrong groups. Why?', code: 'void union(int x, int y) {\n parent[y] = x;\n}', options: ['It should set parent[x] = y', 'It links nodes, not their roots, so y can lose its old group', 'It forgets to set the size of y'], answer: 1, why: 'If y already had a parent, that link is overwritten and y leaves its old group. Link find(y) under find(x). Swapping x and y has the same flaw.' },
   { id: 'dsa-connected-groups-q2', type: 'output', q: 'Start with 5 separate items. Apply union(0,1), union(1,2), union(0,2), union(3,4). How many groups remain?', options: ['1', '3', '2'], answer: 2, why: 'union(0,2) joins items already together, so it changes nothing. The groups are {0,1,2} and {3,4}.' },
   { id: 'dsa-connected-groups-q3', type: 'choose', q: 'When is Union-Find clearly better than a depth-first search?', options: ['Cables are added one by one and you need the count after each', 'You need the shortest route between two computers', 'Cables are often removed'], answer: 0, why: 'Union-Find updates in almost constant time per new cable. It cannot give shortest routes and does not support removal.' }] },

 { id: 'dsa-largest-bar-area', kind: 'dsa', topic: 'advanced', title: 'The biggest banner on the skyline', level: 3, minutes: 30,
  lc: { n: 84, title: 'Largest Rectangle in Histogram', slug: 'largest-rectangle-in-histogram' },
  problem: 'A row of buildings stands side by side, each one unit wide, with different heights. You want to hang one rectangular banner flat against them, straight, with its bottom on the ground. No part of it may stick out above a building. What is the largest area the banner can have?',
  limits: ['1 to 12 buildings', 'Heights from 0 to 20'],
  args: [{ id: 'heights', label: 'Building heights', type: 'ints', value: [3, 1, 5, 6, 4, 2], max: 12 }],
  examples: [{ args: [[3, 1, 5, 6, 4, 2]], out: '12' }, { args: [[2, 2, 2]], out: '6' }, { args: [[0]], out: '0' }],
  check: heights => checkInts(heights, 1, 12, 0, 20, 'Heights'),
  solve: heights => { let best = 0; for (let i = 0; i < heights.length; i++) for (let j = i, low = heights[i]; j < heights.length; j++) { low = Math.min(low, heights[j]); best = Math.max(best, low * (j - i + 1)); } return String(best); },
  pattern: 'Monotonic stack of rising bar heights',
  hints: ['The best banner is exactly as high as one of the buildings under it. Which one?', 'For each building, how far can a banner of its height stretch left and right? It stops at the first lower building on each side.', 'Keep the positions of buildings with rising heights on a stack. A lower building ends the stretch of every taller one: pop them and measure.'],
  brute: { idea: 'Try every left and right end, keeping the lowest height between them.', time: 'O(n²)', space: 'O(1)' },
  best: { idea: 'When a bar is popped, we know both of its limits: the lower bar that popped it, and the bar below it on the stack.', steps: ['Scan left to right, with one extra bar of height 0 at the end.', 'While the top bar is at least as high as the current one, pop it.', 'Its width runs from just after the new top to just before the current index.', 'Update the best area, then push the current index.'], time: 'O(n)', space: 'O(n)', why: 'Each index is pushed once and popped at most once, so the inner loop totals n steps.' },
  java: `import java.util.ArrayDeque;
import java.util.Deque;

class Solution {
 public int largestRectangleArea(int[] heights) {
  int n = heights.length, best = 0;
  Deque<Integer> stack = new ArrayDeque<>();
  for (int i = 0; i <= n; i++) {
   int h = i == n ? 0 : heights[i];
   while (!stack.isEmpty() && heights[stack.peek()] >= h) {
    int height = heights[stack.pop()];
    int width = stack.isEmpty() ? i : i - stack.peek() - 1;
    best = Math.max(best, height * width);
   }
   stack.push(i);
  }
  return best;
 }
}`,
  edges: ['All heights equal: the banner covers everything.', 'Rising heights: nothing is popped until the extra 0 at the end.', 'A height of 0 splits the row.', 'The width after popping the last item is i, not 1.'],
  frames: heights => {
   const n = heights.length, stack = [], frames = []; let best = 0;
   const push = (say, i, marks, win) => frames.push({ say, rows: [{ label: 'heights', cells: [...heights], marks, ...(i >= 0 ? { ptr: { i } } : {}), ...(win ? { window: win } : {}) }, { label: 'stack: positions (bottom left)', cells: [...stack] }, { label: 'their heights', cells: stack.map(k => heights[k]) }], vars: { best } });
   const held = extra => ({ ...Object.fromEntries(stack.map(k => [k, 'done'])), ...extra });
   push('The stack holds buildings whose banner can still grow to the right. Their heights rise from bottom to top.', -1, {});
   for (let i = 0; i <= n; i++) {
    const h = i === n ? 0 : heights[i];
    while (stack.length && heights[stack[stack.length - 1]] >= h) {
     const top = stack.pop(), left = stack.length ? stack[stack.length - 1] + 1 : 0, width = i - left, area = heights[top] * width; best = Math.max(best, area);
     push((i === n ? 'The row ends' : 'Height ' + h + ' is not above ' + heights[top]) + ', so the banner of building ' + top + ' stops here: ' + heights[top] + ' high × ' + width + ' wide = ' + area + '.', i, held({ [top]: 'good' }), [left, i - 1]);
    }
    if (i < n) { stack.push(i); push('Push building ' + i + '. Everything below it on the stack is lower, so its banner can reach left only to just after the one below.', i, held({ [i]: 'on' })); }
   }
   push('Every building had its widest banner measured once. The largest area is ' + best + '.', -1, {});
   return frames;
  },
  quiz: [
   { id: 'dsa-largest-bar-area-q1', type: 'complete', q: 'Complete the width after popping a bar at position i.', code: 'int height = heights[stack.pop()];\nint width = stack.isEmpty() ? ____ : i - stack.peek() - 1;', options: ['1', 'i + 1', 'i'], answer: 2, why: 'An empty stack means no lower bar on the left, so the banner covers positions 0 to i-1. That is i buildings.' },
   { id: 'dsa-largest-bar-area-q2', type: 'complexity', q: 'There is a while loop inside the for loop. What is the total time?', options: ['O(n)', 'O(n²)', 'O(n log n)'], answer: 0, why: 'Count the pushes and pops, not the loops. Each index is pushed once and popped at most once.' },
   { id: 'dsa-largest-bar-area-q3', type: 'bug', q: 'The loop runs only while i < n. For which input is the answer 0 instead of 6?', code: 'for (int i = 0; i < n; i++) {\n while (!stack.isEmpty() && heights[stack.peek()] >= heights[i]) { /* pop and measure */ }\n stack.push(i);\n}\nreturn best;', options: ['[3, 2, 1]', '[1, 2, 3, 4]', '[6, 0]'], answer: 1, why: 'Rising bars are never popped, so nothing is measured. [1, 2, 3, 4] should give 6. A final bar of height 0 empties the stack.' }] }
 ];

 if (typeof module !== 'undefined' && module.exports) module.exports = { LESSONS };
 if (typeof window !== 'undefined') (G.AfterhoursFlowLessons ||= []).push(...LESSONS);
})(typeof window === 'undefined' ? globalThis : window);
