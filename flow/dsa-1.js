'use strict';
(function (G) {
 // Shared helpers: input checks, answer formatting, row and quiz builders.
 const int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
 const list = (a, min, max, lo, hi) => {
  if (!Array.isArray(a)) return 'Give a list of whole numbers.';
  if (a.length < min || a.length > max) return `Use ${min} to ${max} numbers.`;
  return Array.from(a).every(v => int(v, lo, hi)) ? '' : `Every number must be whole, from ${lo} to ${hi}.`;
 };
 const word = (s, min, max, re, msg) => typeof s !== 'string' ? 'Give a text.' : s.length < min || s.length > max ? `Use ${min} to ${max} characters.` : re.test(s) ? '' : msg;
 const out = a => `[${a.join(', ')}]`;
 const span = (a, b, state) => { const m = {}; for (let i = a; i <= b; i++) m[i] = state; return m; };
 const row = (label, cells, extra) => ({ label, cells: [...cells], ...extra });
 const Q = (id, type, q, options, answer, why, code) => ({ id, type, q, ...(code ? { code } : {}), options, answer, why });
 const pairs = (a, t) => { const found = []; for (let i = 0; i < a.length; i++) for (let j = i + 1; j < a.length; j++) if (a[i] + a[j] === t) found.push([i, j]); return found; };

 const pairSum = {
  id: 'dsa-pair-sum', kind: 'dsa', topic: 'arrays', title: 'The Exact Gift Card', level: 1, minutes: 10,
  lc: { n: 1, title: 'Two Sum', slug: 'two-sum' },
  problem: 'You hold a gift card and want to spend all of it on exactly two different items. The shelf lists prices in order of display; some may be negative because they are trade-in credits. Exactly one pair of items adds up to the card value. Return the two shelf positions, counting from 0, smaller position first.',
  limits: ['2 to 12 prices here (up to 10,000 on LeetCode)', 'each price from -1,000 to 1,000', 'exactly one pair works', 'one item cannot be used twice'],
  args: [{ id: 'nums', label: 'Prices', type: 'ints', value: [8, 2, 11, 5, 7], max: 12 }, { id: 'target', label: 'Card value', type: 'int', value: 12 }],
  examples: [{ args: [[2, 11, 7, 15], 9], out: '[0, 2]' }, { args: [[3, 3], 6], out: '[0, 1]' }, { args: [[-4, 9, 1, 4], 0], out: '[0, 3]' }],
  check(nums, target) {
   const bad = list(nums, 2, 12, -1000, 1000); if (bad) return bad;
   if (!int(target, -2000, 2000)) return 'The card value must be a whole number from -2000 to 2000.';
   return pairs(nums, target).length === 1 ? '' : 'Exactly one pair of prices must add up to the card value.';
  },
  solve(nums, target) { return out(pairs(nums, target)[0]); },
  pattern: 'Hash map of values already seen',
  hints: ['For one price, you know exactly what the other price has to be.', 'Scanning the whole shelf again for that partner is the slow part. What could you remember as you walk?', 'Keep a map from price to position. Before adding the current price, ask the map for target minus that price.'],
  brute: { idea: 'Try every pair of positions and stop at the one that adds up.', time: 'O(n²)', space: 'O(1)' },
  best: { idea: 'Walk the shelf once. For each price, look up the partner it needs among the prices already passed.', steps: ['Start with an empty map from value to index.', 'At index i, compute need = target - nums[i].', 'If need is in the map, return its index and i.', 'Otherwise store nums[i] with index i and move on.'], time: 'O(n)', space: 'O(n)', why: 'Each item does one lookup and one insert, both constant on average. The map can hold almost every item.' },
  java: `import java.util.HashMap;
import java.util.Map;

class Solution {
 public int[] twoSum(int[] nums, int target) {
  Map<Integer, Integer> seen = new HashMap<>();
  for (int i = 0; i < nums.length; i++) {
   Integer j = seen.get(target - nums[i]);
   if (j != null) return new int[] { j, i };
   seen.put(nums[i], i);
  }
  throw new IllegalArgumentException("no pair");
 }
}`,
  edges: ['The two prices are equal, as in [3, 3] with 6.', 'Half the target appears only once: it must not pair with itself.', 'Negative prices and a target of 0.', 'The pair is the first and last items.'],
  frames(nums, target) {
   const F = [], seen = new Map(), kept = [];
   const draw = (say, i, marks, vars, hit) => F.push({ say, rows: [row('prices', nums, { marks, ptr: i < 0 ? {} : { i } }), row('remembered', kept, { marks: hit === undefined ? {} : { [hit]: 'good' } })], vars });
   draw('Nothing is remembered yet. Each price will ask whether its partner has already walked past.', -1, {}, { target });
   for (let i = 0; i < nums.length; i++) {
    const need = target - nums[i];
    if (seen.has(need)) {
     const j = seen.get(need);
     draw(`${nums[i]} needs ${need}, and ${need} was remembered at position ${j}. Positions ${j} and ${i} are the answer.`, i, { [j]: 'good', [i]: 'good' }, { target, need, answer: out([j, i]) }, kept.indexOf(need));
     break;
    }
    draw(`${nums[i]} needs ${need}. It is not remembered, so keep ${nums[i]} in case a later price needs it.`, i, { [i]: 'on' }, { target, need });
    if (!seen.has(nums[i])) kept.push(nums[i]);
    seen.set(nums[i], i);
   }
   return F;
  },
  quiz: [
   Q('dsa-pair-sum-q1', 'bug', 'What goes wrong with this loop for nums = [3, 2, 4] and target = 6?', ['It misses the pair', 'It returns [0, 0]', 'It throws a NullPointerException', 'Nothing, it returns [1, 2]'], 1,
    'The current value is stored before the lookup, so 3 finds itself as its own partner. Looking up first and storing after avoids this. The pair [1, 2] is never reached.',
    `for (int i = 0; i < nums.length; i++) {
 seen.put(nums[i], i);
 Integer j = seen.get(target - nums[i]);
 if (j != null) return new int[] { j, i };
}`),
   Q('dsa-pair-sum-q2', 'tradeoff', 'Sorting a copy and walking in from both ends also solves it. What is the honest comparison with the map?', ['Sorting is faster and uses less memory', 'Sorting costs O(n log n) time and must keep the original positions; the map is O(n) time with O(n) memory', 'They have the same time, and sorting cannot work with negative numbers', 'The map is O(n log n) because each lookup is a search'], 1,
    'Sorting loses the positions unless you carry them along, and it costs O(n log n). A hash lookup is constant on average, so the map is not O(n log n).'),
   Q('dsa-pair-sum-q3', 'complexity', 'What is the worst-case extra space of the one-pass map solution?', ['O(n)', 'O(1)', 'O(log n)', 'O(n²)'], 0,
    'If the pair ends at the last item, every earlier value is in the map. It is not O(1): the memory grows with the input.')
  ]
 };

 const longestRun = {
  id: 'dsa-longest-run', kind: 'dsa', topic: 'arrays', title: 'Tickets From One Roll', level: 2, minutes: 15,
  lc: { n: 128, title: 'Longest Consecutive Sequence', slug: 'longest-consecutive-sequence' },
  problem: 'After a fair, a volunteer has a shoebox of ticket stubs in no particular order, some of them photocopied. She wants to brag about the biggest set of numbers with no gaps, such as 7, 8, 9, 10. The stubs can be picked from anywhere in the box. Return how many different numbers that biggest set has. The organiser insists the method must stay fast even for a very full box.',
  limits: ['0 to 12 stubs here (up to 100,000 on LeetCode)', 'each number from -1,000 to 1,000', 'numbers can repeat; a repeat does not make the set longer', 'aim for time that grows in step with the number of stubs'],
  args: [{ id: 'nums', label: 'Ticket numbers', type: 'ints', value: [10, 4, 20, 3, 5, 11, 4], max: 12 }],
  examples: [{ args: [[100, 4, 200, 1, 3, 2]], out: '4' }, { args: [[0, 3, 7, 2, 5, 8, 4, 6, 0, 1]], out: '9' }, { args: [[]], out: '0' }],
  check(nums) { return list(nums, 0, 12, -1000, 1000); },
  solve(nums) { let best = 0, len = 0, prev = null; for (const v of [...new Set(nums)].sort((a, b) => a - b)) { len = prev === v - 1 ? len + 1 : 1; prev = v; best = Math.max(best, len); } return String(best); },
  pattern: 'Hash set, counting only from the start of each run',
  hints: ['Order in the box does not matter, only which numbers exist.', 'If you can ask "is this number in the box?" instantly, you can count upwards. But from which numbers is it worth counting?', 'Put everything in a set. Count upwards only from a value v where v - 1 is not in the set.'],
  brute: { idea: 'Sort the numbers and scan for the longest stretch, ignoring repeats.', time: 'O(n log n)', space: 'O(n)' },
  best: { idea: 'Put the numbers in a set, then count upwards only from numbers that have no smaller neighbour.', steps: ['Add every number to a set.', 'For each value v in the set, skip it if v - 1 is also there.', 'Otherwise count v, v + 1, v + 2 while they exist.', 'Keep the largest count.'], time: 'O(n)', space: 'O(n)', why: 'Each value is visited once by the outer loop and at most once by the inner walk, because only one start owns each run.' },
  java: `import java.util.HashSet;
import java.util.Set;

class Solution {
 public int longestConsecutive(int[] nums) {
  Set<Integer> set = new HashSet<>();
  for (int v : nums) set.add(v);
  int best = 0;
  for (int v : set) {
   if (set.contains(v - 1)) continue;
   int end = v;
   while (set.contains(end + 1)) end++;
   best = Math.max(best, end - v + 1);
  }
  return best;
 }
}`,
  edges: ['An empty box gives 0.', 'All stubs show the same number: the answer is 1.', 'Negative numbers and a run that crosses 0.', 'Loop over the set, not the array, or many repeats of a start can cost O(n²).'],
  frames(nums) {
   const set = [...new Set(nums)], F = []; let best = 0;
   const draw = (say, marks, ptr, vars) => F.push({ say, rows: [row('set', set, { marks, ptr })], vars });
   draw(`Put the stubs in a set. Repeats disappear, and asking whether a number exists is now instant.`, {}, {}, { stubs: nums.length, distinct: set.length, best });
   set.forEach((v, i) => {
    if (set.includes(v - 1)) return draw(`${v - 1} exists, so ${v} is not a start. Skip it: its run is counted from further down.`, { [i]: 'dim' }, { v: i }, { best });
    const marks = { [i]: 'on' }; let end = v;
    draw(`${v - 1} is missing, so ${v} starts a run. Only starts are worth counting from.`, { ...marks }, { v: i }, { length: 1, best });
    while (set.includes(end + 1)) { end++; marks[set.indexOf(end)] = 'done'; draw(`${end} exists, so the run from ${v} grows.`, { ...marks }, { v: i, end: set.indexOf(end) }, { length: end - v + 1, best }); }
    best = Math.max(best, end - v + 1);
   });
   draw(set.length ? `Every start has been counted once. The longest run has ${best} numbers.` : 'The box is empty, so there is no run and the answer is 0.', {}, {}, { best });
   return F;
  },
  quiz: [
   Q('dsa-longest-run-q1', 'complexity', 'There is a while loop inside a for loop. Why is the total still O(n) on average?', ['The set is sorted, so the while loop is short', 'The while loop runs only from run starts, so each value is stepped over at most once in total', 'The while loop runs at most a constant number of times', 'It is not: the total is O(n²)'], 1,
    'The guard means each run is walked once, from its smallest value. A single walk can be long, so it is not constant, but all walks together cover at most n values. A HashSet is not sorted.'),
   Q('dsa-longest-run-q2', 'complete', 'Which line makes the counting start only where a run begins?', ['if (set.contains(v + 1)) continue;', 'if (!set.contains(v - 1)) continue;', 'if (set.contains(v - 1)) continue;', 'if (v > 0) continue;'], 2,
    'A value with a smaller neighbour is in the middle of a run, so skip it. Testing v + 1 would keep only the ends of runs, and counting upwards from an end gives 1.',
    `for (int v : set) {
 // which line goes here?
 int end = v;
 while (set.contains(end + 1)) end++;
 best = Math.max(best, end - v + 1);
}`),
   Q('dsa-longest-run-q3', 'output', 'What is the answer for [5, 5, 6, 1, 7, 7]?', ['5', '2', '4', '3'], 3,
    'The different numbers are 1, 5, 6 and 7, and the run 5, 6, 7 has 3. Counting the repeats as part of the run would wrongly give 5.')
  ]
 };

 const sortedPair = {
  id: 'dsa-pair-sum-sorted', kind: 'dsa', topic: 'two-pointers', title: 'Two Crates on the Scale', level: 1, minutes: 10,
  lc: { n: 167, title: 'Two Sum II - Input Array Is Sorted', slug: 'two-sum-ii-input-array-is-sorted' },
  problem: 'A warehouse lines up crates from lightest to heaviest. A lift must carry exactly two crates whose weights add up to a given figure. Exactly one such pair exists. Return their places in the line, counting from 1, lighter place first. The clerk has a tiny notepad, so the extra memory used must not grow with the number of crates.',
  limits: ['2 to 12 weights here (up to 30,000 on LeetCode)', 'weights from -1,000 to 1,000, never decreasing along the line', 'exactly one pair works', 'constant extra memory'],
  args: [{ id: 'nums', label: 'Weights, lightest first', type: 'ints', value: [1, 3, 4, 6, 8, 11], max: 12 }, { id: 'target', label: 'Required total', type: 'int', value: 10 }],
  examples: [{ args: [[2, 7, 11, 15], 9], out: '[1, 2]' }, { args: [[1, 3, 4, 6, 8, 11], 10], out: '[3, 4]' }, { args: [[-1, 0], -1], out: '[1, 2]' }],
  check(nums, target) {
   const bad = list(nums, 2, 12, -1000, 1000); if (bad) return bad;
   if (nums.some((v, i) => i && v < nums[i - 1])) return 'The weights must never decrease.';
   if (!int(target, -2000, 2000)) return 'The total must be a whole number from -2000 to 2000.';
   return pairs(nums, target).length === 1 ? '' : 'Exactly one pair of weights must add up to the total.';
  },
  solve(nums, target) { const [i, j] = pairs(nums, target)[0]; return out([i + 1, j + 1]); },
  pattern: 'Two pointers from both ends',
  hints: ['The line is already ordered. What does that tell you when a pair is too heavy?', 'Start with the lightest and the heaviest crate. One comparison can rule out a whole crate.', 'If the sum is too small, move the left end right. If it is too big, move the right end left.'],
  brute: { idea: 'Try every pair of crates.', time: 'O(n²)', space: 'O(1)' },
  best: { idea: 'Hold one crate at each end and move the end that can fix the sum.', steps: ['Set L to the first place and R to the last.', 'Add the two weights.', 'Too small: L moves right. Too big: R moves left.', 'Equal: return L + 1 and R + 1.'], time: 'O(n)', space: 'O(1)', why: 'Every step discards one crate for good, so there are at most n - 1 steps, and only two indexes are stored.' },
  java: `class Solution {
 public int[] twoSum(int[] numbers, int target) {
  int left = 0, right = numbers.length - 1;
  while (left < right) {
   int sum = numbers[left] + numbers[right];
   if (sum == target) return new int[] { left + 1, right + 1 };
   if (sum < target) left++;
   else right--;
  }
  throw new IllegalArgumentException("no pair");
 }
}`,
  edges: ['The answer is the two ends: found on the first step.', 'The two weights are equal and next to each other.', 'Negative weights: the moves still work because only the order matters.', 'The answer counts from 1, not 0.'],
  frames(nums, target) {
   const F = []; let l = 0, r = nums.length - 1;
   const dim = () => ({ ...span(0, l - 1, 'dim'), ...span(r + 1, nums.length - 1, 'dim') });
   const draw = (say, marks, vars) => F.push({ say, rows: [row('weights', nums, { marks: { ...dim(), ...marks }, ptr: { L: l, R: r } })], vars });
   draw('Start with the lightest and the heaviest. Because the line is ordered, each comparison can throw one of them away.', {}, { target });
   while (l < r) {
    const sum = nums[l] + nums[r];
    if (sum === target) { draw(`${nums[l]} + ${nums[r]} = ${target}. Counting from 1, the places are ${l + 1} and ${r + 1}.`, { [l]: 'good', [r]: 'good' }, { target, sum, answer: out([l + 1, r + 1]) }); break; }
    if (sum < target) { draw(`${sum} is too small. ${nums[l]} failed even with the heaviest crate left, so move L right.`, { [l]: 'on', [r]: 'on' }, { target, sum }); l++; }
    else { draw(`${sum} is too big. ${nums[r]} is too heavy even with the lightest crate left, so move R left.`, { [l]: 'on', [r]: 'on' }, { target, sum }); r--; }
   }
   return F;
  },
  quiz: [
   Q('dsa-pair-sum-sorted-q1', 'choose', 'The sum of the two ends is smaller than the target. Why is it safe to drop the left value for good?', ['It is the smallest value, and small values are never in the answer', 'Even with the largest remaining partner it falls short, so no remaining partner can work', 'The right pointer has already tried every value', 'It is not safe; it must be checked again later'], 1,
    'The right value is the biggest partner still possible. If that is not enough, nothing is. Small values can certainly be in the answer, just not this one.'),
   Q('dsa-pair-sum-sorted-q2', 'output', 'For weights [2, 3, 5, 9] and total 8, how many sums are computed, counting the winning one?', ['2', '6', '3', '4'], 2,
    '2 + 9 = 11 is too big, 2 + 5 = 7 is too small, 3 + 5 = 8 wins. That is three sums. Six is the number of pairs brute force might try.'),
   Q('dsa-pair-sum-sorted-q3', 'bug', 'This version sometimes returns the same crate twice. What is the fix?', ['Use left < right as the loop condition', 'Move both pointers after every sum', 'Start right at numbers.length', 'Compare with target using <='], 0,
    'With left <= right the two indexes can meet, and one crate counts twice. Moving both pointers would skip valid pairs.',
    `while (left <= right) {
 int sum = numbers[left] + numbers[right];
 if (sum == target) return new int[] { left + 1, right + 1 };
 if (sum < target) left++;
 else right--;
}`)
  ]
 };

 const mostWater = {
  id: 'dsa-most-water', kind: 'dsa', topic: 'two-pointers', title: 'The Widest Rain Trough', level: 2, minutes: 15,
  lc: { n: 11, title: 'Container With Most Water', slug: 'container-with-most-water' },
  problem: 'A gardener has a row of fence posts, one metre apart, each of its own height. She will stretch a waterproof sheet between any two of them to collect rain; the posts in between do not get in the way. Water can rise only to the top of the shorter chosen post. Return the largest side-view area of water she can hold.',
  limits: ['2 to 14 posts here (up to 100,000 on LeetCode)', 'heights from 0 to 50', 'area = distance between the two posts × height of the shorter one', 'posts cannot be moved'],
  args: [{ id: 'height', label: 'Post heights', type: 'ints', value: [2, 7, 4, 3, 6, 1], max: 14 }],
  examples: [{ args: [[1, 8, 6, 2, 5, 4, 8, 3, 7]], out: '49' }, { args: [[4, 3, 2, 1, 4]], out: '16' }, { args: [[1, 1]], out: '1' }],
  check(height) { return list(height, 2, 14, 0, 50); },
  solve(h) { let best = 0; for (let i = 0; i < h.length; i++) for (let j = i + 1; j < h.length; j++) best = Math.max(best, (j - i) * Math.min(h[i], h[j])); return String(best); },
  pattern: 'Two pointers, always moving the shorter wall',
  hints: ['Width and the shorter post decide everything. Which pair has the most width?', 'Starting from the widest pair, every other pair is narrower. What would have to improve to make up for that?', 'Move only the shorter post inward. Keeping it can never give a larger area with a smaller width.'],
  brute: { idea: 'Measure the area for every pair of posts.', time: 'O(n²)', space: 'O(1)' },
  best: { idea: 'Begin with the outermost posts, record the area, and give up the shorter post each time.', steps: ['Set L to the first post and R to the last.', 'Area is (R - L) × the smaller height.', 'Keep the best area.', 'Move the pointer at the shorter post inward.'], time: 'O(n)', space: 'O(1)', why: 'Each step retires one post. That post is limited by its own height, and every remaining partner is closer, so nothing better is lost.' },
  java: `class Solution {
 public int maxArea(int[] height) {
  int left = 0, right = height.length - 1, best = 0;
  while (left < right) {
   best = Math.max(best, (right - left) * Math.min(height[left], height[right]));
   if (height[left] < height[right]) left++;
   else right--;
  }
  return best;
 }
}`,
  edges: ['Only two posts: one possible area.', 'A post of height 0 holds nothing with any partner.', 'Both ends equal: moving either one is correct.', 'The best pair is not the two tallest posts.'],
  frames(h) {
   const F = []; let l = 0, r = h.length - 1, best = 0, pick = [l, r];
   const draw = (say, marks, vars) => F.push({ say, rows: [row('heights', h, { marks: { ...span(0, l - 1, 'dim'), ...span(r + 1, h.length - 1, 'dim'), ...marks }, ptr: { L: l, R: r }, window: [l, r] })], vars });
   draw('Start with the outermost posts. That is the widest trough, so any other must win on height.', {}, { best });
   while (l < r) {
    const area = (r - l) * Math.min(h[l], h[r]);
    if (area > best) { best = area; pick = [l, r]; }
    const left = h[l] < h[r], s = left ? l : r;
    draw(`${r - l} wide × ${Math.min(h[l], h[r])} high = ${area}. Move ${left ? 'L' : 'R'}: post ${h[s]} limits the water, and closer partners cannot lift that limit.`, { [l]: 'on', [r]: 'on' }, { area, best });
    if (left) l++; else r--;
   }
   F.push({ say: `The pointers have met. The largest area was ${best}.`, rows: [row('heights', h, { marks: best ? { [pick[0]]: 'good', [pick[1]]: 'good' } : {}, ptr: { L: l, R: r } })], vars: { best } });
   return F;
  },
  quiz: [
   Q('dsa-most-water-q1', 'choose', 'The left post is shorter than the right one. Why not move the right pointer instead?', ['The right post is taller, so it will be needed as the answer', 'Any narrower trough that keeps the left post is no higher than it, so it cannot beat the current area', 'Moving right would make the loop never end', 'Moving right is equally safe'], 1,
    'Keeping the short post caps the height while the width shrinks. The tall post is not certain to be in the answer; it is simply not yet ruled out.'),
   Q('dsa-most-water-q2', 'output', 'What is the answer for heights [1, 2, 4, 3]?', ['3', '6', '4', '8'], 2,
    'Posts 2 and 3 (heights 2 and 3) give 2 × 2 = 4, and heights 4 and 3 give 1 × 3 = 3. Taking the two tallest gives 3, which is the tempting mistake.'),
   Q('dsa-most-water-q3', 'complexity', 'What are the time and extra space of the two-end method?', ['O(n log n) time, O(1) space', 'O(n) time, O(n) space', 'O(n²) time, O(1) space', 'O(n) time, O(1) space'], 3,
    'One post is retired per step, and only a few numbers are stored. No sorting happens, so there is no log factor.')
  ]
 };

 const show = c => c === ' ' ? '␣' : c;
 const longestUnique = {
  id: 'dsa-longest-unique', kind: 'dsa', topic: 'sliding-window', title: 'The Playlist Without Repeats', level: 2, minutes: 15,
  lc: { n: 3, title: 'Longest Substring Without Repeating Characters', slug: 'longest-substring-without-repeating-characters' },
  problem: 'A radio log records one character for every song played, in order. The same character means the same song. The host wants the longest unbroken stretch of the evening in which no song was heard twice. Return the number of songs in that stretch.',
  limits: ['0 to 12 characters here (up to 50,000 on LeetCode)', 'letters, digits, spaces and punctuation', 'the stretch must be unbroken: you may not skip songs', 'upper and lower case are different songs'],
  args: [{ id: 's', label: 'Radio log', type: 'string', value: 'pwwkexw', max: 12 }],
  examples: [{ args: ['abcabcbb'], out: '3' }, { args: ['abba'], out: '2' }, { args: [''], out: '0' }],
  check(s) { return word(s, 0, 12, /^[ -~]*$/, 'Use plain letters, digits, spaces and punctuation.'); },
  solve(s) { let best = 0; for (let i = 0; i < s.length; i++) for (let j = i + 1; j <= s.length; j++) if (new Set(s.slice(i, j)).size === j - i) best = Math.max(best, j - i); return String(best); },
  pattern: 'Sliding window with a set of characters inside',
  hints: ['If a stretch has no repeat, every shorter stretch inside it has none either.', 'When the next song is already in your stretch, you do not have to start over. What is the least you can drop?', 'Keep a left and right edge. Before taking in a repeated character, move the left edge until the old copy is gone.'],
  brute: { idea: 'Start at every position and extend until a character repeats.', time: 'O(n²)', space: 'O(n)' },
  best: { idea: 'Keep one stretch with no repeats. Grow it on the right and trim it on the left when needed.', steps: ['Start with an empty window and an empty set.', 'For each new character, remove from the left while the set already has it.', 'Add the new character.', 'Record the window length if it is the longest.'], time: 'O(n)', space: 'O(min(n, alphabet))', why: 'Each character enters the window once and leaves at most once. The set never holds two copies, so it is no bigger than the alphabet.' },
  java: `import java.util.HashSet;
import java.util.Set;

class Solution {
 public int lengthOfLongestSubstring(String s) {
  Set<Character> inside = new HashSet<>();
  int left = 0, best = 0;
  for (int right = 0; right < s.length(); right++) {
   char c = s.charAt(right);
   while (inside.contains(c)) inside.remove(s.charAt(left++));
   inside.add(c);
   best = Math.max(best, right - left + 1);
  }
  return best;
 }
}`,
  edges: ['An empty log gives 0.', 'One song repeated all evening gives 1.', '"abba": the left edge must never move backwards.', 'Spaces and punctuation are songs too.'],
  frames(s) {
   const F = [], cells = [...s].map(show), inside = new Set(); let l = 0, best = 0, at = [0, -1];
   const draw = (say, r, marks) => F.push({ say, rows: [row('log', cells, { marks, ptr: r < 0 ? {} : { L: l, R: r }, ...(r >= l ? { window: [l, r] } : {}) })], vars: { inside: [...inside].map(show).join(' ') || 'empty', length: inside.size, best } });
   draw('The window is the current stretch with no repeats. It starts empty.', -1, {});
   for (let r = 0; r < s.length; r++) {
    const c = s[r];
    while (inside.has(c)) {
     draw(`'${show(c)}' is already inside the window. Drop '${show(s[l])}' from the left until the old copy is gone.`, r, { [r]: 'bad', [s.indexOf(c, l)]: 'bad' });
     inside.delete(s[l]); l++;
    }
    inside.add(c);
    if (inside.size > best) { best = inside.size; at = [l, r]; }
    draw(`'${show(c)}' is new to the window, so R takes it in. The stretch is now ${r - l + 1} long.`, r, { [r]: 'on' });
   }
   F.push({ say: s.length ? `Every character has been taken in once. The longest stretch had ${best}.` : 'The log is empty, so the longest stretch is 0.', rows: [row('log', cells, { marks: span(at[0], at[1], 'good') })], vars: { best } });
   return F;
  },
  quiz: [
   Q('dsa-longest-unique-q1', 'bug', 'This uses the last position of each character. What does it return for "abba"?', ['2', '1', '4', '3'], 3,
    'At the final a, its last position is 0, so left jumps back from 2 to 1 and the length becomes 3. The fix is left = Math.max(left, last.get(c) + 1). The right answer is 2.',
    `for (int right = 0; right < s.length(); right++) {
 char c = s.charAt(right);
 if (last.containsKey(c)) left = last.get(c) + 1;
 last.put(c, right);
 best = Math.max(best, right - left + 1);
}`),
   Q('dsa-longest-unique-q2', 'complexity', 'The while loop sits inside the for loop. What is the total time?', ['O(n²), because of the nested loops', 'O(n), because each character is removed at most once over the whole run', 'O(n log n), because of the set', 'O(n × alphabet²)'], 1,
    'The left edge only moves forward, so all the removals together are at most n. Nested loops do not mean O(n²) when the inner work is shared.'),
   Q('dsa-longest-unique-q3', 'complete', 'Which statement belongs in the blank?', ['if (inside.contains(c)) inside.remove(c);', 'while (inside.contains(c)) inside.remove(s.charAt(left++));', 'while (inside.contains(c)) left++;', 'if (inside.contains(c)) { inside.clear(); left = right; }'], 1,
    'Removing from the left until the old copy leaves keeps the set equal to the window. Clearing everything throws away songs that could still be part of a longer stretch.',
    `char c = s.charAt(right);
// blank
inside.add(c);
best = Math.max(best, right - left + 1);`)
  ]
 };

 const rotated = {
  id: 'dsa-rotated-search', kind: 'dsa', topic: 'binary-search', title: 'The Shifted Shelf', level: 2, minutes: 20,
  lc: { n: 33, title: 'Search in Rotated Sorted Array', slug: 'search-in-rotated-sorted-array' },
  problem: 'A librarian keeps call numbers in increasing order. Overnight someone lifted a block of books from the front and put it, still in order, at the back. Perhaps they lifted nothing at all. Find the position of one call number, counting from 0, or return -1 if it is not on the shelf. The librarian has time to read only a handful of spines, even on a very long shelf.',
  limits: ['1 to 12 numbers here (up to 5,000 on LeetCode)', 'all numbers different, from -1,000 to 1,000', 'increasing order, possibly with a front block moved to the back', 'the time must grow much more slowly than the shelf'],
  args: [{ id: 'nums', label: 'Shelf', type: 'ints', value: [12, 15, 18, 2, 5, 6, 8], max: 12 }, { id: 'target', label: 'Wanted number', type: 'int', value: 5 }],
  examples: [{ args: [[4, 5, 6, 7, 0, 1, 2], 0], out: '4' }, { args: [[4, 5, 6, 7, 0, 1, 2], 3], out: '-1' }, { args: [[1], 1], out: '0' }],
  check(nums, target) {
   const bad = list(nums, 1, 12, -1000, 1000); if (bad) return bad;
   if (new Set(nums).size !== nums.length) return 'The numbers must all be different.';
   if (nums.filter((v, i) => v > nums[(i + 1) % nums.length]).length > 1) return 'The shelf must be increasing order with at most one block moved to the back.';
   return int(target, -1000, 1000) ? '' : 'The wanted number must be a whole number from -1000 to 1000.';
  },
  solve(nums, target) { return String(nums.indexOf(target)); },
  pattern: 'Binary search, using whichever half is in order',
  hints: ['Reading every spine is too slow. The shelf is still almost in order.', 'Cut the shelf in the middle. What can you say about the two halves?', 'At least one half is fully in order. Check whether the number lies between its ends; keep that half if so, and the other half if not.'],
  brute: { idea: 'Read every spine from left to right.', time: 'O(n)', space: 'O(1)' },
  best: { idea: 'At each middle, find the half that is in order and test whether the number falls inside its range.', steps: ['Set lo and hi to the ends.', 'If nums[mid] is the number, stop.', 'If nums[lo] ≤ nums[mid], the left half is in order; otherwise the right half is.', 'Keep the ordered half only if the number lies within its ends; otherwise keep the other.'], time: 'O(log n)', space: 'O(1)', why: 'Every comparison round throws away at least half of what is left, and only three indexes are stored.' },
  java: `class Solution {
 public int search(int[] nums, int target) {
  int lo = 0, hi = nums.length - 1;
  while (lo <= hi) {
   int mid = lo + (hi - lo) / 2;
   if (nums[mid] == target) return mid;
   if (nums[lo] <= nums[mid]) {
    if (nums[lo] <= target && target < nums[mid]) hi = mid - 1;
    else lo = mid + 1;
   } else {
    if (nums[mid] < target && target <= nums[hi]) lo = mid + 1;
    else hi = mid - 1;
   }
  }
  return -1;
 }
}`,
  edges: ['The shelf was not shifted at all.', 'Two books left: lo equals mid, so the test needs ≤.', 'The number is at one end of the ordered half.', 'The number is missing: the range empties and the answer is -1.'],
  frames(nums, target) {
   const F = []; let lo = 0, hi = nums.length - 1;
   const draw = (say, mid, marks, vars) => F.push({ say, rows: [row('shelf', nums, { marks: { ...span(0, lo - 1, 'dim'), ...span(hi + 1, nums.length - 1, 'dim'), ...marks }, ptr: mid < 0 ? { lo, hi } : { lo, mid, hi } })], vars: { target, ...vars } });
   draw('The whole shelf is still possible. Each look at the middle must throw away half of it.', -1, {}, {});
   while (lo <= hi) {
    const mid = lo + ((hi - lo) >> 1), v = nums[mid];
    if (v === target) { draw(`The middle is ${v}, the number we want. Its position is ${mid}.`, mid, { [mid]: 'good' }, { answer: mid }); return F; }
    const left = nums[lo] <= v, inside = left ? nums[lo] <= target && target < v : v < target && target <= nums[hi];
    const a = left ? nums[lo] : v, b = left ? v : nums[hi], right = left === inside ? false : true;
    draw(`${a} to ${b} reads upwards, so the ${left ? 'left' : 'right'} half is in order. ${target} is ${inside ? '' : 'not '}in its range, so move ${right ? 'lo' : 'hi'} past the middle.`, mid, { [mid]: 'on' }, { ordered: left ? 'left' : 'right' });
    if (right) lo = mid + 1; else hi = mid - 1;
   }
   F.push({ say: `Nothing is left to check, so ${target} is not on the shelf. Return -1.`, rows: [row('shelf', nums, { marks: span(0, nums.length - 1, 'dim') })], vars: { target, answer: -1 } });
   return F;
  },
  quiz: [
   Q('dsa-rotated-search-q1', 'bug', 'One character differs from a correct solution. Which input breaks it?', ['nums = [3, 1], target = 1', 'nums = [1, 2, 3], target = 2', 'nums = [5], target = 5', 'nums = [1, 3], target = 1'], 0,
    'For [3, 1], lo and mid are both 0. With <, the code treats the right half as the ordered one, finds 1 is not in (3, 1] and drops it. The other inputs hit the target at mid or still take a correct branch.',
    `if (nums[mid] == target) return mid;
if (nums[lo] < nums[mid]) {   // left half in order
 if (nums[lo] <= target && target < nums[mid]) hi = mid - 1;
 else lo = mid + 1;
} else {
 if (nums[mid] < target && target <= nums[hi]) lo = mid + 1;
 else hi = mid - 1;
}`),
   Q('dsa-rotated-search-q2', 'output', 'On [6, 7, 1, 2, 3, 4, 5] looking for 7, which positions are read as mid, in order?', ['3, 5, 6', '3, 1', '3, 2, 1', '0, 1'], 1,
    'mid 3 holds 2. The right half 2 to 5 is in order and does not contain 7, so go left. Then mid 1 holds 7. A left-to-right read of positions 0 and 1 is not what happens.'),
   Q('dsa-rotated-search-q3', 'tradeoff', 'If call numbers could repeat, what happens to the O(log n) guarantee?', ['Nothing changes', 'It becomes O(log n) only for even lengths', 'It is lost in the worst case: when nums[lo], nums[mid] and nums[hi] are equal, you can only shrink by one', 'The problem becomes impossible to solve'], 2,
    'Equal values at both ends and the middle hide which half is in order, as in [1, 1, 1, 0, 1]. Shrinking the ends still finds the answer, but it can take O(n).')
  ]
 };

 const reverseList = {
  id: 'dsa-reverse-list', kind: 'dsa', topic: 'linked-lists', title: 'Turn the Treasure Trail Around', level: 1, minutes: 10,
  lc: { n: 206, title: 'Reverse Linked List', slug: 'reverse-linked-list' },
  problem: 'A treasure hunt is a trail of clue cards. Each card has a number and an arrow to the next card, and you are handed only the first one. For the return walk, the organiser wants the arrows changed so the trail runs from the old last card back to the old first. Reuse the same cards. The result is shown as the card numbers in their new order.',
  limits: ['0 to 6 cards here (up to 5,000 on LeetCode)', 'numbers from -100 to 100', 'change the arrows, do not make new cards', 'an empty trail stays empty'],
  args: [{ id: 'values', label: 'Card numbers, first to last', type: 'ints', value: [4, 8, 15, 16], max: 6 }],
  examples: [{ args: [[1, 2, 3, 4, 5]], out: '[5, 4, 3, 2, 1]' }, { args: [[1, 2]], out: '[2, 1]' }, { args: [[]], out: '[]' }],
  check(values) { return list(values, 0, 6, -100, 100); },
  solve(values) { return out([...values].reverse()); },
  pattern: 'Reverse the links in place with three references',
  hints: ['Only the arrows need to change, not the numbers.', 'If you turn a card’s arrow backwards, how will you still reach the rest of the trail?', 'Keep prev, curr and next. Save next, point curr back to prev, then step both forward.'],
  brute: { idea: 'Copy the numbers into a list, then write them back onto the cards from last to first. It changes values, not arrows.', time: 'O(n)', space: 'O(n)' },
  best: { idea: 'Walk the trail once and flip one arrow at a time, saving the way forward before each flip.', steps: ['Start with prev = null and curr = head.', 'Save next = curr.next.', 'Set curr.next = prev.', 'Move prev to curr and curr to next.', 'When curr is null, prev is the new head.'], time: 'O(n)', space: 'O(1)', why: 'Each card is handled once, and only three references are kept however long the trail is.' },
  java: `class Solution {
 static class ListNode {
  int val;
  ListNode next;
  ListNode(int val) { this.val = val; }
 }

 public ListNode reverseList(ListNode head) {
  ListNode prev = null, curr = head;
  while (curr != null) {
   ListNode next = curr.next;
   curr.next = prev;
   prev = curr;
   curr = next;
  }
  return prev;
 }
}`,
  edges: ['An empty trail: return null.', 'One card: its arrow already points to nothing.', 'The old first card must end up pointing to null, or the trail loops.', 'Return prev, not curr: curr is null at the end.'],
  frames(values) {
   const F = [], n = values.length, x = i => Math.round(5 + i * 90 / (n + 1));
   // Node 0 is the null before the head, node n + 1 the null after the tail.
   const nodes = [{ id: 'z', label: '∅', x: x(0), y: 50 }, ...values.map((v, i) => ({ id: 'n' + i, label: String(v), x: x(i + 1), y: 50 })), { id: 'e', label: '∅', x: x(n + 1), y: 50 }];
   const id = i => i < 0 ? 'z' : i >= n ? 'e' : 'n' + i, name = i => i < 0 || i >= n ? 'null' : String(values[i]);
   const draw = (say, prev, curr, next, flipped, on) => {
    const edges = values.map((v, i) => ({ a: id(i), b: id(i < flipped ? i - 1 : i + 1), dir: true, ...(i === on ? { state: 'on' } : i < flipped ? { state: 'done' } : {}) }));
    const marks = {}; for (let i = 0; i < flipped; i++) marks[id(i)] = 'done'; if (curr < n) marks[id(curr)] = 'on'; if (prev >= 0) marks[id(prev)] = 'good';
    F.push({ say, graph: { nodes: nodes.map(a => ({ ...a })), edges, marks }, vars: { prev: name(prev), curr: name(curr), next: next === null ? '?' : name(next) } });
   };
   draw(n ? 'prev is null and curr is the first card. The old first card will become the last, so it must point to null.' : 'There are no cards, so curr starts as null and there are no arrows to turn.', -1, 0, null, 0, -1);
   for (let i = 0; i < n; i++) {
    draw(`Save next = ${name(i + 1)} first. Once the arrow turns, this is the only way to reach the rest.`, i - 1, i, i + 1, i, -1);
    draw(`Turn the arrow of ${name(i)} back to ${name(i - 1)}, the part already reversed.`, i - 1, i, i + 1, i + 1, i);
    draw(`Step forward: prev takes ${name(i)} and curr takes the saved ${name(i + 1)}.`, i, i + 1, i + 1, i + 1, -1);
   }
   draw(n ? `curr is null, so every arrow has turned. prev (${name(n - 1)}) is the new first card.` : 'The trail is empty: curr is null at once, so return prev, which is null.', n - 1, n, null, n, -1);
   return F;
  },
  quiz: [
   Q('dsa-reverse-list-q1', 'bug', 'What is wrong with this loop?', ['It loses the rest of the trail: curr.next is overwritten before it is saved', 'prev should start at head', 'The loop condition should be curr.next != null', 'Nothing is wrong'], 0,
    'After curr.next = prev, reading curr.next gives the card behind, not ahead. Save it first. Starting prev at head would make the first card point to itself.',
    `while (curr != null) {
 curr.next = prev;
 prev = curr;
 curr = curr.next;
}`),
   Q('dsa-reverse-list-q2', 'output', 'Trail 1 → 2 → 3. After exactly two full turns of the correct loop, what do prev and curr point to?', ['prev = 1, curr = 2', 'prev = 3, curr = null', 'prev = 2, curr = 3', 'prev = 2, curr = 1'], 2,
    'Each turn moves both forward by one card. After two turns, cards 1 and 2 are reversed and curr waits at 3. curr = 1 would mean following the new arrow.'),
   Q('dsa-reverse-list-q3', 'tradeoff', 'A recursive reversal is also O(n) time. What does it cost compared with the loop?', ['Nothing, they are identical', 'O(n) call stack, which can overflow on a very long trail', 'O(n²) time from returning up the stack', 'It must allocate a new card per call'], 1,
    'Each pending call keeps a frame, so memory grows with the length. Returning is constant work per card, so the time stays O(n).')
  ]
 };

 const listCycle = {
  id: 'dsa-list-cycle', kind: 'dsa', topic: 'linked-lists', title: 'Is the Tour Going in Circles?', level: 1, minutes: 12,
  lc: { n: 141, title: 'Linked List Cycle', slug: 'linked-list-cycle' },
  problem: 'A museum audio guide tells you only which room to visit next. A bug may have made some room send visitors back to an earlier one, so the tour never ends. Starting at the first room, decide whether the tour goes round for ever. You may not write on the walls, and your memory must not grow with the number of rooms. Here, "loops to" says which room position the last room points back to, or -1 for a proper ending.',
  limits: ['0 to 8 rooms here (up to 10,000 on LeetCode)', 'room numbers from -100 to 100, and they may repeat', 'loops to: -1, or a position from 0 to rooms - 1', 'your code sees only the first room and each next link'],
  args: [{ id: 'values', label: 'Room numbers', type: 'ints', value: [3, 9, 1, 7, 5, 2], max: 8 }, { id: 'pos', label: 'Loops to (-1 for none)', type: 'int', value: 2 }],
  examples: [{ args: [[3, 2, 0, -4], 1], out: 'true' }, { args: [[1, 2], 0], out: 'true' }, { args: [[1], -1], out: 'false' }],
  check(values, pos) {
   const bad = list(values, 0, 8, -100, 100); if (bad) return bad;
   return int(pos, -1, values.length - 1) ? '' : 'Loops to must be -1 or a position in the list.';
  },
  solve(values, pos) { const seen = new Set(); let i = 0; while (i >= 0 && i < values.length) { if (seen.has(i)) return 'true'; seen.add(i); i = i === values.length - 1 ? pos : i + 1; } return 'false'; },
  pattern: 'Slow and fast pointers',
  hints: ['Remembering every room would work, but uses memory. Could two walkers help?', 'Send two walkers at different speeds. What happens to them on a circular corridor?', 'Move one by 1 and one by 2. If the fast one reaches the end there is no loop; if they land on the same room there is.'],
  brute: { idea: 'Keep a set of visited rooms and stop when you see one again.', time: 'O(n)', space: 'O(n)' },
  best: { idea: 'A slow walker moves one room and a fast walker two. They can only meet again inside a loop.', steps: ['Start both at the first room.', 'While fast and fast.next exist, move slow by one and fast by two.', 'If slow and fast are the same node, there is a loop.', 'If the loop condition fails, the tour ends.'], time: 'O(n)', space: 'O(1)', why: 'Inside a loop the gap closes by one room per turn, so they meet within one lap. Only two references are stored.' },
  java: `class Solution {
 static class ListNode {
  int val;
  ListNode next;
  ListNode(int val) { this.val = val; }
 }

 public boolean hasCycle(ListNode head) {
  ListNode slow = head, fast = head;
  while (fast != null && fast.next != null) {
   slow = slow.next;
   fast = fast.next.next;
   if (slow == fast) return true;
  }
  return false;
 }
}`,
  edges: ['No rooms at all: no loop.', 'One room that sends you to itself.', 'Repeated room numbers: compare the nodes, never the numbers.', 'A long straight corridor before the loop starts.'],
  frames(values, pos) {
   const n = values.length, F = [];
   if (!n) return [{ say: 'There is no first room, so there is nothing to walk.', rows: [row('rooms', [])], vars: { answer: 'false' } }, { say: 'A tour with no rooms cannot go in circles. Return false.', rows: [row('rooms', [])], vars: { answer: 'false' } }];
   // Rooms before the loop sit on a top line; rooms in the loop sit on a ring, starting at its top.
   const at = i => {
    if (pos < 0) return { x: 8 + (i % 4) * 28, y: i < 4 ? 30 : 70 };
    if (i < pos) return { x: 6 + i * 14, y: 10 };
    const c = n - pos, t = 2 * Math.PI * (i - pos) / c - Math.PI / 2;
    return c === 1 ? { x: Math.min(90, 6 + pos * 14), y: 45 } : { x: Math.round(50 + 38 * Math.cos(t)), y: Math.round(63 + 30 * Math.sin(t)) };
   };
   const nodes = values.map((v, i) => ({ id: 'n' + i, label: String(v), ...at(i) })), next = i => i < 0 ? -1 : i === n - 1 ? pos : i + 1;
   const edges = values.map((v, i) => next(i) < 0 ? null : { a: 'n' + i, b: 'n' + next(i), dir: true }).filter(Boolean);
   const name = i => i < 0 ? 'null' : `room ${values[i]} at position ${i}`;
   const draw = (say, s, f, answer) => {
    const marks = {}; if (s === f) { if (s >= 0) marks['n' + s] = answer ? 'good' : 'on'; } else { marks['n' + s] = 'on'; if (f >= 0) marks['n' + f] = 'good'; }
    F.push({ say, graph: { nodes: nodes.map(a => ({ ...a })), edges: edges.map(e => ({ ...e })), marks }, vars: { slow: name(s), fast: name(f), ...(answer === undefined ? {} : { answer: String(answer) }) } });
   };
   let s = 0, f = 0;
   draw('Slow and fast both start in the first room. Fast will move twice as far each turn.', s, f);
   while (f >= 0 && next(f) >= 0) {
    s = next(s); f = next(next(f));
    if (s === f) { draw('They are in the same room again. A faster walker can only come back to a slower one by going round a loop.', s, f, true); return F; }
    draw(f < 0 ? 'Slow moves one room. Fast moves two and walks out of the end.' : 'Slow moves one room and fast moves two. Inside a loop this closes the gap between them by one each turn.', s, f);
   }
   draw('Fast found the end of the tour. A loop would have no end, so the answer is false.', s, f, false);
   return F;
  },
  quiz: [
   Q('dsa-list-cycle-q1', 'choose', 'Once both walkers are inside a loop, why can the fast one not jump over the slow one for ever?', ['The loop length is always even', 'The gap between them shrinks by exactly 1 each turn, so it must reach 0', 'The fast walker slows down inside a loop', 'They only meet at the first room of the loop'], 1,
    'Fast gains one room per turn, so every gap value is visited down to 0. The meeting room need not be where the loop starts.'),
   Q('dsa-list-cycle-q2', 'bug', 'What can this loop condition cause on a straight tour with an odd number of rooms?', ['An infinite loop', 'It always returns true', 'A NullPointerException when fast.next is null', 'Nothing is wrong'], 2,
    'When fast is on the last room, fast.next.next dereferences null. The condition needs fast != null && fast.next != null. A straight tour cannot loop for ever.',
    `while (fast != null) {
 slow = slow.next;
 fast = fast.next.next;
 if (slow == fast) return true;
}`),
   Q('dsa-list-cycle-q3', 'complexity', 'What are the time and extra space of slow and fast walkers?', ['O(n) time, O(1) space', 'O(n) time, O(n) space', 'O(n²) time, O(1) space', 'O(log n) time, O(1) space'], 0,
    'Slow takes at most about n steps before the meeting or the end. The O(n) space answer belongs to the visited-set method.')
  ]
 };

 const OPEN = '([{', CLOSE = ')]}';
 const brackets = {
  id: 'dsa-brackets', kind: 'dsa', topic: 'stacks-queues', title: 'Lids Back on the Boxes', level: 1, minutes: 10,
  lc: { n: 20, title: 'Valid Parentheses', slug: 'valid-parentheses' },
  problem: 'A packing robot records its moves. An opening sign (, [ or { means it opened a round, square or curly box. The matching sign ), ] or } means it closed a box of that shape. A box put inside another must be closed before the outer one, and a lid fits only its own shape. Decide whether the record ends with every box properly closed.',
  limits: ['1 to 14 signs here (up to 10,000 on LeetCode)', 'only the six signs ( ) [ ] { }', 'every lid must match the shape it closes', 'no box may be left open'],
  args: [{ id: 's', label: 'Record', type: 'string', value: '{[()()]}', max: 14 }],
  examples: [{ args: ['()[]{}'], out: 'true' }, { args: ['([)]'], out: 'false' }, { args: ['('], out: 'false' }],
  check(s) { return word(s, 1, 14, /^[()[\]{}]+$/, 'Use only ( ) [ ] { }.'); },
  solve(s) { let t = s, p; do { p = t; t = t.replace(/\(\)|\[\]|\{\}/g, ''); } while (t !== p); return String(t === ''); },
  pattern: 'Stack of open brackets',
  hints: ['When a lid arrives, which open box must it belong to?', 'It must be the box opened most recently and not yet closed. What structure gives you the newest item first?', 'Push every opener. On a closer, pop and check the shapes match. At the end nothing may remain.'],
  brute: { idea: 'Keep deleting adjacent matching pairs until nothing changes. The record is good if it becomes empty.', time: 'O(n²)', space: 'O(n)' },
  best: { idea: 'Keep the open boxes in a pile. Each lid must fit the box on top.', steps: ['Push each opening sign.', 'On a closing sign, fail if the pile is empty.', 'Pop the top and fail if the shapes differ.', 'At the end, succeed only if the pile is empty.'], time: 'O(n)', space: 'O(n)', why: 'Each sign is pushed or popped once. A record made only of openers keeps all of them.' },
  java: `import java.util.ArrayDeque;
import java.util.Deque;

class Solution {
 public boolean isValid(String s) {
  Deque<Character> open = new ArrayDeque<>();
  for (char c : s.toCharArray()) {
   if (c == '(') open.push(')');
   else if (c == '[') open.push(']');
   else if (c == '{') open.push('}');
   else if (open.isEmpty() || open.pop() != c) return false;
  }
  return open.isEmpty();
 }
}`,
  edges: ['A closing sign comes first.', 'Openers left over at the end.', 'Right counts but wrong order: ([)].', 'An odd length can never be valid.'],
  frames(s) {
   const F = [], stack = [], cells = [...s];
   const draw = (say, i, marks, vars) => F.push({ say, rows: [row('record', cells, { marks, ptr: i < 0 ? {} : { i } }), row('open boxes (top at right)', stack, { marks: stack.length ? { [stack.length - 1]: 'on' } : {} })], vars: { open: stack.length, ...vars } });
   draw('Open boxes are piled up. The newest one must be closed first.', -1, {});
   for (let i = 0; i < s.length; i++) {
    const c = s[i], k = CLOSE.indexOf(c);
    if (k < 0) { stack.push(c); draw(`${c} opens a box. Put it on top, because it must close before anything under it.`, i, { [i]: 'on' }); continue; }
    const top = stack.at(-1);
    if (top !== OPEN[k]) { draw(top ? `${c} cannot close ${top}, the newest open box. The record is wrong: false.` : `${c} arrives but no box is open. The record is wrong: false.`, i, { [i]: 'bad' }, { answer: 'false' }); return F; }
    stack.pop(); draw(`${c} fits the ${top} on top. Remove it, and the box underneath is newest again.`, i, { [i]: 'done' });
   }
   draw(stack.length ? `The record ended with ${stack.length} ${stack.length === 1 ? 'box' : 'boxes'} still open, so the answer is false.` : 'The record ended with nothing open, so the answer is true.', -1, {}, { answer: String(!stack.length) });
   return F;
  },
  quiz: [
   Q('dsa-brackets-q1', 'bug', 'Which input makes this code give the wrong answer?', ['"()"', '"(("', '"([)]"', '")("'], 1,
    'The code returns true at the end without checking for boxes still open. "([)]" and ")(" are caught inside the loop.',
    `for (char c : s.toCharArray()) {
 if (c == '(') open.push(')');
 else if (c == '[') open.push(']');
 else if (c == '{') open.push('}');
 else if (open.isEmpty() || open.pop() != c) return false;
}
return true;`),
   Q('dsa-brackets-q2', 'choose', 'Why is counting each kind of sign not enough?', ['Counting is too slow', 'Counts ignore order and nesting, so ([)] looks balanced', 'Counts cannot tell an opener from a closer', 'Counting works; it only uses more memory'], 1,
    '([)] has one of each sign, yet the square box is still open when the round one closes. Counting is fast and small, but it answers a different question.'),
   Q('dsa-brackets-q3', 'output', 'After reading "{[()" how many boxes are still open?', ['0', '4', '1', '2'], 3,
    'The () pair opens and closes, leaving { and [. Counting all signs read gives 4, which ignores the lid.')
  ]
 };

 const warmer = {
  id: 'dsa-warmer-days', kind: 'dsa', topic: 'stacks-queues', title: 'Waiting for a Warmer Day', level: 2, minutes: 18,
  lc: { n: 739, title: 'Daily Temperatures', slug: 'daily-temperatures' },
  problem: 'A beekeeper has a forecast with one temperature per day. She opens a hive only on a warmer day than the one on which she noted a problem. For every day in the forecast, say how many days she must wait until a strictly warmer one. Write 0 if no warmer day comes.',
  limits: ['1 to 12 days here (up to 100,000 on LeetCode)', 'temperatures from 30 to 100', 'an equal temperature does not count', 'one answer per day, in order'],
  args: [{ id: 'temps', label: 'Temperatures', type: 'ints', value: [71, 69, 68, 70, 74, 66, 72], max: 12 }],
  examples: [{ args: [[73, 74, 75, 71, 69, 72, 76, 73]], out: '[1, 1, 4, 2, 1, 1, 0, 0]' }, { args: [[30, 40, 50, 60]], out: '[1, 1, 1, 0]' }, { args: [[50, 50, 50]], out: '[0, 0, 0]' }],
  check(temps) { return list(temps, 1, 12, 30, 100); },
  solve(temps) { return out(temps.map((t, i) => { for (let j = i + 1; j < temps.length; j++) if (temps[j] > t) return j - i; return 0; })); },
  pattern: 'Monotonic stack of days still waiting',
  hints: ['Looking ahead from every day repeats work. Think about what a warm day does for the days before it.', 'Keep the days that have no answer yet. Which of them would a new temperature settle first?', 'Keep unanswered days in a stack. Their temperatures never rise towards the top. A warmer day pops all the cooler ones and gives them their answer.'],
  brute: { idea: 'For each day, scan forward until a warmer one appears.', time: 'O(n²)', space: 'O(1) besides the answer' },
  best: { idea: 'Read the days once. Each new day answers every waiting day that is cooler than it.', steps: ['Keep a stack of day indexes with no answer yet.', 'While today is warmer than the day on top, pop it and record today minus that day.', 'Push today.', 'Days left on the stack keep 0.'], time: 'O(n)', space: 'O(n)', why: 'Every day is pushed once and popped at most once. A forecast that only gets colder keeps them all.' },
  java: `import java.util.ArrayDeque;
import java.util.Deque;

class Solution {
 public int[] dailyTemperatures(int[] temperatures) {
  int[] wait = new int[temperatures.length];
  Deque<Integer> waiting = new ArrayDeque<>();
  for (int day = 0; day < temperatures.length; day++) {
   while (!waiting.isEmpty() && temperatures[day] > temperatures[waiting.peek()]) {
    int earlier = waiting.pop();
    wait[earlier] = day - earlier;
   }
   waiting.push(day);
  }
  return wait;
 }
}`,
  edges: ['One day: the answer is [0].', 'All temperatures equal: all zeros.', 'A steadily falling forecast: the stack holds every day.', 'One very warm day at the end settles everything.'],
  frames(temps) {
   const F = [], n = temps.length, wait = temps.map(() => 0), stack = [], done = {};
   const draw = (say, day, marks) => F.push({ say, rows: [row('temps', temps, { marks: { ...done, ...marks }, ptr: day < 0 ? {} : { day } }), row('wait', wait, { marks: { ...done } }), row('waiting days (top at right)', stack.map(i => `d${i}:${temps[i]}`), { marks: stack.length ? { [stack.length - 1]: 'on' } : {} })], vars: { waiting: stack.length } });
   draw('Every wait starts at 0. Days without an answer will queue on a stack, coolest on top.', -1, {});
   for (let i = 0; i < n; i++) {
    while (stack.length && temps[i] > temps[stack.at(-1)]) {
     const j = stack.pop(); wait[j] = i - j; done[j] = 'done';
     draw(`${temps[i]} is warmer than ${temps[j]} on day ${j}, and it is the first such day. Pop it: it waited ${i - j}.`, i, { [i]: 'on', [j]: 'good' });
    }
    stack.push(i);
    draw(`Day ${i} (${temps[i]}) joins the stack. ${stack.length > 1 ? 'Nothing below is cooler, so the order holds.' : 'It is the only day waiting.'}`, i, { [i]: 'on' });
   }
   draw('The forecast is over. Days still on the stack never saw a warmer one, so they keep 0.', -1, {});
   return F;
  },
  quiz: [
   Q('dsa-warmer-days-q1', 'complexity', 'What is the total time of the stack solution, despite the inner while loop?', ['O(n²)', 'O(n log n)', 'O(n)', 'O(n × range of temperatures)'], 2,
    'Each day is pushed once and popped at most once, so the inner loop runs at most n times in total. It looks like O(n²) only if every iteration could pop n days.'),
   Q('dsa-warmer-days-q2', 'bug', 'The while condition uses >= instead of >. Which forecast shows the mistake?', ['[60, 60]', '[60, 70]', '[70, 60]', '[50]'], 0,
    'With >=, the second 60 pops the first and records a wait of 1, but it is not strictly warmer. The other forecasts have no equal pair, so they are unaffected.',
    `while (!waiting.isEmpty()
  && temperatures[day] >= temperatures[waiting.peek()]) {
 int earlier = waiting.pop();
 wait[earlier] = day - earlier;
}`),
   Q('dsa-warmer-days-q3', 'choose', 'Why store day indexes on the stack rather than temperatures?', ['Indexes are smaller than temperatures', 'The index gives both the temperature and the distance to the warmer day', 'A stack cannot hold repeated temperatures', 'It keeps the stack sorted by index, which replaces the comparison'], 1,
    'The answer is a number of days, so you need to know where each waiting day is. Stacks hold repeats without trouble, and the temperatures must still be compared.')
  ]
 };

 const LESSONS = [pairSum, longestRun, sortedPair, mostWater, longestUnique, rotated, reverseList, listCycle, brackets, warmer];
 if (typeof module !== 'undefined' && module.exports) module.exports = { LESSONS };
 if (typeof window !== 'undefined') (G.AfterhoursFlowLessons ||= []).push(...LESSONS);
})(typeof window === 'undefined' ? globalThis : window);
