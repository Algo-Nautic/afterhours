'use strict';
// Flow: system design lessons (HLD), part 1. Format and limits: docs/FLOW-CONTENT.md. All numbers are simulated by the small models written above each run().
(function (G) {
 const N = (id, kind, label, x, y, o = {}) => ({ id, kind, label, x, y, ...o }), E = (a, b, o = {}) => ({ a, b, dir: true, ...o });
 const M = (label, value, state = 'ok') => ({ label, value: String(value), state }), clamp = (v, a, b) => Math.min(b, Math.max(a, v));
 const num = v => String(Math.round(v)).replace(/\B(?=(\d{3})+(?!\d))/g, ','), pct = v => Math.round(v * 100) + '%', ms = v => v >= 1000 ? (v / 1000).toFixed(1) + ' s' : (v >= 10 ? Math.round(v) : +v.toFixed(1)) + ' ms';
 const heat = u => u >= 0.85 ? 'hot' : 'ok', wait = (base, u) => base / (1 - clamp(u, 0, 0.98)), load = u => clamp(u, 0, 1);
 const R = (id, label, min, max, step, value, unit = '') => ({ id, label, type: 'range', min, max, step, value, unit });
 const T = (id, label, value) => ({ id, label, type: 'toggle', value }), C = (id, label, value, options) => ({ id, label, type: 'choice', value, options });
 const P = (h, p) => ({ h, p }), TO = (choose, gain, cost) => ({ choose, gain, cost }), FX = (when, then) => ({ when, then });
 const Q = (id, type, q, options, answer, why) => ({ id, type, q, options, answer, why }), EST = (id, q, answer, factor, unit, why) => ({ id, type: 'estimate', q, answer, factor, unit, why });
 const OWN = (id, q, model, why) => ({ id, type: 'explain', q, model, why });
 const L = (id, topic, lab, title, level, minutes, rest) => ({ id, kind: 'design', track: 'hld', topic, lab, title, level, minutes, ...rest });
 const hash = n => { let h = (n + 0x9e3779b9) | 0; h = Math.imul(h ^ (h >>> 16), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); return (h ^ (h >>> 16)) >>> 0; };
 const XS = [14, 38, 62, 86];

 const LESSONS = [
  L('sd-load-balancing', 'load-balancing', 'hld-load-balancing', 'Load balancing: sharing work fairly', 1, 6, {
   idea: 'A load balancer spreads requests over many servers. How it chooses matters as soon as the servers are not equal.',
   ask: 'Three servers, one of them slow. Round robin gives each the same traffic. Which one fails first, and does adding servers fix it?',
   points: [P('Why balance', 'One server has a limit. Many servers behind one address raise the limit and survive a crash.'), P('Round robin',
     'Each server takes the next request in turn. It ignores how busy a server is.'),
    P('Least connections', 'The next request goes to the server with the fewest open requests. A slow server keeps requests longer, so it gets fewer.'), P('Health checks',
      'The balancer removes servers that fail checks. A slow server can still pass them.')],
   sim: { try: 'Keep the slow server on. Raise the traffic, then switch to least connections.',
    controls: [R('rps', 'Traffic', 200, 6000, 200, 1800, 'req/s'), R('servers', 'Servers', 1, 6, 1, 3), C('algo', 'Routing', 'rr', [['rr', 'Round robin'], ['lc', 'Least connections']]), T('slow', 'Server 1 is slow',
      true)],
    live: false,
    // A normal server does 1000 req/s in 20 ms, the slow one 300 req/s in 67 ms. Round robin splits equally; least connections splits by capacity. Latency = base / (1 - utilisation), capped. Above capacity, requests are
    // refused.
    run(c) {
     const n = c.servers, cap = Array.from({ length: n }, (_, i) => c.slow && i === 0 ? 300 : 1000), total = cap.reduce((a, b) => a + b, 0);
     const got = cap.map(k => c.algo === 'rr' ? c.rps / n : c.rps * k / total), u = got.map((g, i) => g / cap[i]);
     const failed = got.reduce((a, g, i) => a + Math.max(0, g - cap[i]), 0), worst = Math.max(...u), p = Math.max(...u.map((x, i) => wait(20000 / cap[i], x)));
     const nodes = [N('users', 'client', 'Users', 50, 6, { sub: num(c.rps) + ' req/s' }), N('lb', 'lb', 'Balancer', 50, 28, { sub: c.algo === 'rr' ? 'in turn' : 'least busy' }),
      ...cap.map((k, i) => N('s' + i, 'server', 'Server ' + (i + 1), n > 3 ? XS[i % 3] + 12 : (i + 0.5) * 100 / n, i < 3 ? 60 : 86, { sub: num(got[i]) + ' of ' + k, load: load(u[i]), state: heat(u[i]) }))];
     const over = u.filter(x => x > 1).length, slowHot = c.slow && c.algo === 'rr' && u[0] >= 0.85;
     return { nodes, edges: [E('users', 'lb', { flow: load(c.rps / 6000) }), ...cap.map((_, i) => E('lb', 's' + i, { flow: load(got[i] / 1000), state: heat(u[i]) }))],
      metrics: [M('worst latency', ms(p), heat(worst)), M('refused', num(failed) + ' req/s', failed > 0 ? 'down' : 'ok'), M('fleet use', pct(Math.min(1, c.rps / total)), heat(c.rps / total)), M('busiest server',
        pct(worst), heat(worst))],
      why: slowHot ? `Round robin sends ${num(got[0])} req/s to the slow server, which can do 300. The average looks fine (${pct(c.rps / total)} of the fleet) while one server drowns.`
       : over ? `${num(c.rps)} req/s is more than the ${num(total)} req/s that ${n} server${n > 1 ? 's' : ''} can do, so ${num(failed)} req/s are refused.`
       : worst >= 0.85 ? `The busiest server runs at ${pct(worst)}. Queues grow sharply near 100%, so latency is already ${ms(p)}.`
       : c.algo === 'lc' && c.slow ? `Least connections gives the slow server only ${num(got[0])} req/s, because its requests finish slowly and it looks busy.`
       : `Every server has spare capacity: the busiest runs at ${pct(worst)}.`,
      cost: c.algo === 'lc' ? `The balancer must track open requests per server. With several balancers each sees only its own, so teams often pick the better of two random servers.`
        : `Round robin needs almost no state, but it assumes ${n} equal servers and requests of equal cost.`,
      fix: slowHot ? 'Switch to least connections, give the slow server a lower weight, or replace it.' : failed > 0 || worst >= 0.85
        ? `Add servers: about ${Math.ceil(c.rps / 700) + (c.slow ? 1 : 0)} keeps them near 70%.` : n < 2 ? 'Add a second server: one server is a single point of failure.'
        : 'Fine as it is. Check that losing one server still leaves enough capacity.' };
    } },
   tradeoffs: [TO('Layer 4 balancing', 'Very fast: it forwards connections without reading them.', 'It cannot route by URL or header, and one long connection stays on one server.'), TO('Layer 7 balancing',
     'Routes each request by path, header or cookie, and can retry.', 'More CPU per request, and it must terminate TLS.'), TO('Sticky sessions', 'Session data can stay in server memory.',
     'Load becomes uneven and a crash loses those sessions.')],
   fixes: [FX('one server is hot while others are idle', 'use least connections or weights, and look for sticky sessions or long connections'), FX('all servers are hot', 'add servers behind the balancer'),
     FX('the balancer is the single point of failure', 'run two or more, with DNS or a floating address in front')],
   quiz: [Q('sd-load-balancing-q1', 'bottleneck', 'p99 latency is high. Average CPU is 40%. One of 10 servers is at 100%. Round robin is on. What is the most likely limit?', ['The fleet is too small',
     'One slow or overloaded server that still gets an equal share', 'The database', 'The balancer has too little memory'], 1,
     'Round robin ignores server speed. A small fleet would show high CPU everywhere, not on one server.'),
    EST('sd-load-balancing-q2', 'Peak traffic is 12,000 req/s. One server handles 800 req/s. You want servers at 60% at peak. How many servers?', 25, 1.15, 'servers',
      '800 × 0.6 = 480 req/s each, and 12,000 / 480 = 25. Using the full 800 gives 15 servers with no room for a failure or a spike.'),
    Q('sd-load-balancing-q3', 'choose', 'Clients keep WebSocket connections open for hours. Which fits best when new servers are added?', ['Round robin on requests', 'DNS with a long TTL',
      'Least connections, plus closing some connections gradually', 'Hashing on the time of day'], 2,
      'Old connections stay where they are. New ones should go to the emptiest server, and gradual reconnects even out the rest.')] }),

  L('sd-caching', 'caching', 'hld-caching', 'Caching: taking load off the database', 1, 8, {
   idea: 'A cache answers repeated reads from memory. The hard part is keeping it fresh and surviving the moment it is empty.',
   ask: 'Your database is fine with the cache on. The cache restarts. What does the database see in the next second?',
   points: [P('Hit rate', 'The share of reads answered by the cache. The database only sees the misses.'), P('TTL', 'Each entry expires after a set time. Longer means more hits and older data.'), P('Write policy',
     'Cache-aside deletes the entry on write. Write-through updates both. Write-back writes the cache first and the database later.'), P('Stampede',
     'When many keys are missing at once, many requests load the same data together. Let one load it while the others wait.')],
   sim: { try: 'Turn Redis on and watch the database. Then empty the cache.',
    controls: [T('cache', 'Redis cache', false), R('ttl', 'TTL', 5, 600, 5, 60, 's'), C('write', 'Write policy', 'aside', [['aside', 'Cache-aside'], ['through', 'Write-through'], ['back', 'Write-back']]), C('event',
      'Cache event', 'none', [['none', 'Normal'], ['flush', 'Emptied'], ['single', 'Emptied, 1 loader']])],
    live: false,
    // 8000 reads/s: 70% on 200 hot keys, 30% on 48,000 others. 500 writes/s. Hit rate of a group = rT / (1 + rT), r = reads per key per second, T = entry lifetime. Cache-aside also loses entries to writes (0.01/s per
    // key). The database does 3000 queries/s.
    run(c) {
     const reads = 8000, T = c.write === 'aside' ? 1 / (1 / c.ttl + 0.01) : c.ttl, h = x => x / (1 + x), empty = c.cache && c.event !== 'none', single = c.event === 'single';
     const hit = !c.cache || empty ? 0 : 0.7 * h(28 * T) + 0.3 * h(0.05 * T), missed = empty && single ? 2600 : reads * (1 - hit), writes = c.cache && c.write === 'back' ? 100 : 500;
     const q = missed + writes, u = q / 3000, dbms = wait(5, u), read = c.cache ? hit * 1 + (1 - hit) * (1 + dbms) : dbms, wms = !c.cache ? dbms : c.write === 'back' ? 1 : dbms + 1;
     const failed = Math.max(0, q - 3000);
     return { nodes: [N('app', 'service', 'App', 50, 10, { sub: '8,000 reads/s' }), N('redis', 'cache', 'Redis', 20, 48, { sub: !c.cache ? 'off' : empty ? 'empty' : pct(hit) + ' hits', state: !c.cache ? 'down' : empty
       ? 'new' : 'ok' }), N('db', 'db', 'Database', 70, 82, { sub: num(q) + ' of 3,000', load: load(u), state: heat(u) })],
      edges: [E('app', 'redis', { flow: c.cache ? 1 : 0, state: c.cache ? 'ok' : 'down' }), E('app', 'db', { flow: load(q / 8000), state: heat(u), label: num(q) + '/s' }), ...(c.cache && c.write === 'back' ? [E('redis',
        'db', { flow: 0.1, label: 'later' })] : [])],
      metrics: [M('hit rate', pct(hit), c.cache && hit < 0.8 ? 'hot' : 'ok'), M('database queries', num(q) + '/s', failed ? 'down' : heat(u)), M('read latency', ms(read), heat(u)), M('write latency', ms(wms), c.cache
        && c.write === 'back' ? 'ok' : heat(u))],
      why: !c.cache ? `Every one of the 8,000 reads goes to the database, which can do 3,000. ${num(failed)} queries per second fail or queue.`
       : empty ? (single ? `The cache is empty, but only one request loads each key. The database gets ${num(q)} queries/s instead of 8,500.`
         : `The cache is empty, so all 8,000 reads miss at once and hit the database together. This is a stampede.`)
       : c.write === 'aside' ? `With a ${c.ttl} s TTL, and writes deleting entries, ${pct(hit)} of reads hit. The database sees ${num(q)} queries/s.`
       : c.write === 'through' ? `Writes refresh the cache, so entries only leave by TTL (${c.ttl} s): ${pct(hit)} hits and ${num(q)} queries/s.`
         : `Writes land in Redis and reach the database in batches: 500 writes/s become about 100. Hits are ${pct(hit)}.`,
      cost: !c.cache ? 'No stale data and nothing extra to run, but the database carries every read.' : c.write === 'back' ? 'Fast writes, but writes not yet saved are lost if Redis dies.' : c.write === 'through'
        ? `Each write waits for the database and then the cache. Rarely read data fills memory too.` : `A write path that forgets to delete, or a race with a slow reader, can leave data stale for up to ${c.ttl} s.`,
      fix: !c.cache ? 'Turn on the cache, or add read replicas.' : empty && !single ? 'Allow one loader per key, warm the cache before sending traffic, and add random jitter to TTLs.' : failed
        ? 'The database is still over its limit: limit concurrent misses or warm the cache.' : hit < 0.85 ? 'Raise the TTL if users can accept older data.'
        : 'Healthy. Plan what happens if Redis is lost: the database alone cannot carry this load.' };
    } },
   tradeoffs: [TO('Write-through', 'The cache is fresh right after a write.', 'Slower writes, and memory holds data nobody may read.'), TO('Write-back', 'Very fast writes and fewer database writes.',
     'Data can be lost before it is saved.'), TO('A long TTL', 'Higher hit rate and less database load.', 'Stale data stays longer when an invalidation is missed.')],
   fixes: [FX('the database is the bottleneck on repeated reads', 'add cache-aside with a TTL and jitter'), FX('one hot key expires and causes a spike', 'let one request rebuild it and serve the old value meanwhile')],
   quiz: [EST('sd-caching-q1', 'The app does 20,000 reads per second with a 95% hit rate. How many reads per second reach the database?', 1000, 1.2, 'reads per second',
     '5% of 20,000 is 1,000. If the hit rate drops to 90%, the database load doubles.'),
    Q('sd-caching-q2', 'choose', 'A page view counter gets 50,000 increments per second. Losing a few seconds of counts is acceptable. Which write policy fits?', ['Write-back', 'Write-through',
      'Cache-aside with delete on write', 'No cache, one row update per view'], 0, 'Write-back merges many increments into one database write. Write-through still writes the database every time.'),
    Q('sd-caching-q3', 'bug', 'On update, the code deletes the cache key first, then writes the database. What can go wrong?', ['The delete is slower than the write',
      'A reader between the two steps reloads the old value into the cache', 'The database rejects the write', 'The TTL is reset to zero'], 1,
      'The reader misses, reads the old row and caches it. Write the database first, then delete; a TTL limits what is left of the race.')] }),

  L('sd-consistent-hashing', 'consistent-hashing', 'hld-consistent-hashing', 'Consistent hashing: moving fewer keys', 2, 7, {
   idea: 'Put servers and keys on a ring, and a key belongs to the next server clockwise. Adding or removing a server then moves only a small share of keys.',
   ask: 'You go from 4 cache servers to 5 using hash(key) mod N. Roughly what share of keys changes server?',
   points: [P('The mod trap', 'With hash mod N, changing N changes the answer for most keys.'), P('The ring', 'A key walks clockwise to the first server point. Only keys next to a changed server move.'),
     P('Virtual nodes', 'Each server takes many points on the ring. This evens out the shares.'), P('Not free', 'Moved keys still need to be copied, or they are cache misses. A hot key stays hot.')],
   sim: { try: 'Add a server with each method and compare the moved keys. Then raise the virtual nodes.',
    controls: [C('method', 'Placement', 'ring', [['ring', 'Hash ring'], ['mod', 'Hash mod N']]), R('servers', 'Starting servers', 3, 6, 1, 4), C('change', 'Change', 'add', [['none', 'None'], ['add', 'Add one'],
      ['remove', 'Remove one']]), C('vnodes', 'Points per server', '1', [['1', '1'], ['10', '10'], ['100', '100']])],
    live: false,
    // 3000 keys and server points get fixed integer hashes. Ring: a key belongs to the next point clockwise. Mod: hash % N. The drawing shows the order of points on the ring, not their exact distance; the row shows who
    // owns each 1/14 of the ring.
    run(c) {
     const names = 'ABCDEFG', before = [...names.slice(0, c.servers)], after = c.change === 'add' ? [...before, names[c.servers]] : c.change === 'remove' ? before.slice(0, -1) : before, v = +c.vnodes;
     const ring = s => s.flatMap(k => Array.from({ length: v }, (_, i) => ({ s: k, at: hash(names.indexOf(k) * 1009 + i * 7 + 11), i }))).sort((a, b) => a.at - b.at);
     const find = (r, h) => { let lo = 0, hi = r.length; while (lo < hi) { const m = (lo + hi) >> 1; if (r[m].at < h) lo = m + 1; else hi = m; } return r[lo % r.length].s; };
     const r0 = ring(before), r1 = ring(after), count = Object.fromEntries(after.map(s => [s, 0])); let movedRing = 0, movedMod = 0;
     for (let k = 0; k < 3000; k++) { const h = hash(k + 500000), a = find(r1, h), m = h % after.length; if (find(r0, h) !== a) movedRing++; if (h % before.length !== m) movedMod++; count[c.method === 'ring' ? a
       : after[m]]++; }
     const moved = (c.method === 'ring' ? movedRing : movedMod) / 3000, fair = 3000 / after.length, max = Math.max(...Object.values(count)), skew = max / fair;
     const per = Math.min(v, Math.floor(11 / after.length) || 1), pts = c.method === 'ring' ? r1.filter(p => p.i < per) : after.map(s => ({ s, i: 0 }));
     const nodes = pts.map((p, i) => { const a = 2 * Math.PI * i / pts.length, share = count[p.s] / 3000; return N(p.s + p.i, 'server', 'Node ' + p.s, Math.round(50 + 38 * Math.sin(a)),
       Math.round(50 - 40 * Math.cos(a)), { sub: pct(share), load: load(share * after.length / 2), state: c.change === 'add' && p.s === after.at(-1) ? 'new' : count[p.s] > fair * 1.3 ? 'hot' : 'ok' }); });
     const cells = Array.from({ length: 14 }, (_, i) => c.method === 'ring' ? find(r1, Math.floor((i + 0.5) / 14 * 4294967296)) : after[i % after.length]);
     return { nodes, edges: nodes.map((x, i) => E(x.id, nodes[(i + 1) % nodes.length].id)), rows: [{ label: c.method === 'ring' ? 'ring slices' : 'slot order', cells }],
      metrics: [M('keys moved (ring)', pct(movedRing / 3000), movedRing > 1500 ? 'hot' : 'ok'), M('keys moved (mod N)', pct(movedMod / 3000), movedMod > 1500 ? 'hot' : 'ok'), M('biggest share', pct(max / 3000),
        skew > 1.3 ? 'hot' : 'ok'), M('vs fair share', skew.toFixed(2) + '×', skew > 1.3 ? 'hot' : 'ok')],
      why: c.change === 'none' ? `Nothing changes, so no key moves. With ${v} point${v > 1 ? 's' : ''} per server the biggest server holds ${pct(max / 3000)}.`
       : c.method === 'mod' ? `Going from ${before.length} to ${after.length} servers changes hash mod N for ${pct(moved)} of keys, even keys on servers that did not change.`
       : c.change === 'add' ? `The new node ${after.at(-1)} takes only the keys just before its ${v} point${v > 1 ? 's' : ''}: ${pct(moved)} move, all to ${after.at(-1)}.`
         : `Only the keys of node ${before.at(-1)} move, to the next points clockwise: ${pct(moved)} of keys.`,
      cost: c.method === 'mod' ? 'Very simple and perfectly even, but every resize is close to a cache flush.' : v === 1
        ? `One point per server gives uneven arcs: the biggest server carries ${skew.toFixed(2)}× its fair share.` : `${after.length * v} points to store and search. Lookups are a binary search, so the cost is small.`,
      fix: c.method === 'mod' && c.change !== 'none' ? 'Use a hash ring, or a fixed number of slots that you assign to servers.' : skew > 1.3 ? 'Raise the points per server. Give bigger machines more points.'
        : 'Shares are fairly even. Watch for hot keys: hashing cannot split a single key.' };
    } },
   tradeoffs: [TO('Many virtual nodes', 'Even shares, and a lost server spreads its load over all others.', 'More memory and more ranges to copy.'), TO('Fixed slots (as in Redis Cluster)',
     'Moves are explicit and easy to control.', 'Someone or something must assign slots.'), TO('Hash mod N', 'No extra structure at all.', 'Resizing moves most keys.')],
   fixes: [FX('one node owns far more keys than others', 'add virtual nodes'), FX('one single key is very hot', 'replicate or split that key; hashing alone cannot help')],
   quiz: [EST('sd-consistent-hashing-q1', 'A ring has 9 equal servers and 90 million keys. You add a tenth. About how many keys move?', 9000000, 1.25, 'keys',
     'The new server should own one tenth: 9 million. With mod N, about 81 million would move.'),
    Q('sd-consistent-hashing-q2', 'tradeoff', 'Why give each server 100 or more points on the ring?', ['It makes lookups constant time', 'It fixes hot keys',
      'It evens out the shares, and a lost server is spread over many others', 'It removes the need to copy data'], 2, 'Many points average out uneven arcs. A single very popular key still maps to one place.'),
    OWN('sd-consistent-hashing-q3', 'With replication factor 3 on a ring, where do you put the copies of a key?',
      'On the next 3 distinct physical servers clockwise, skipping virtual points of a server already chosen, and ideally in different racks or zones.',
      'Taking the next 3 points is the usual mistake: two of them can be the same machine.')] }),

  L('sd-indexing', 'indexing', 'hld-indexing', 'Database indexes: read fast, pay on write', 1, 7, {
   idea: 'An index is a sorted copy of some columns that points to the rows. It turns a full scan into a short walk, but every write must update it.',
   ask: 'A query returns 20% of a large table. Will an index on that column make it faster?',
   points: [P('Full scan', 'Without a useful index the database reads every row.'), P('B-tree walk', 'An index finds a value in a few page reads, even in a huge table.'), P('Selectivity',
     'An index helps when it rules out most rows. For a large share of the table, scanning is cheaper.'), P('Write cost', 'Each insert updates the table and every index on it.')],
   sim: { try: 'Grow the table, then add the index. Then add extra indexes and raise the writes.',
    controls: [C('size', 'Table rows', '1000000', [['10000', '10 thousand'], ['1000000', '1 million'], ['100000000', '100 million']]), T('index', 'Index on queried column', false), C('query', 'Query', 'one', [['one',
      'One email'], ['many', 'Status: 20% of rows']]), R('extra', 'Other indexes', 0, 8, 1, 1), R('writes', 'Writes', 500, 5000, 500, 2000, 'rows/s')],
    live: false,
    // A scan takes 0.1 µs per row. A B-tree has about 300 keys per page; one lookup reads each level plus the row, 0.1 ms a page. Each index entry is 40 bytes. One write costs 1 + number of indexes page writes; the disk
    // does 30,000 a second.
    run(c) {
     const n = +c.size, idx = c.extra + (c.index ? 1 : 0), levels = Math.ceil(Math.log(n) / Math.log(300)), use = c.index && c.query === 'one';
     const examined = use ? 1 : n, u = c.writes * (1 + idx) / 30000, q = (use ? 0.1 * (levels + 1) : Math.max(0.2, n * 0.0001)) * (1 + Math.max(0, u - 0.7)), wms = wait(0.5 * (1 + idx / 2), u), mb = idx * n * 40 / 1e6;
     return { nodes: [N('q', 'client', 'Query', 20, 10, { sub: c.query === 'one' ? 'by email' : 'by status' }), N('w', 'client', 'Writes', 80, 10, { sub: num(c.writes) + '/s' }),
       N('idx', 'db', 'Index', 20, 48, { sub: c.index ? levels + ' levels' : 'none', state: c.index ? use ? 'new' : 'ok' : 'down' }), N('table', 'db', 'Table', 50, 82, { sub: num(n) + ' rows' }), N('other', 'db',
         'Other indexes', 80, 48, { sub: c.extra + ' to update', load: load(u), state: heat(u) })],
      edges: [E('q', use ? 'idx' : 'table', { flow: use ? 0.2 : 1, state: use || n < 1e6 ? 'ok' : 'hot' }), ...(use ? [E('idx', 'table', { flow: 0.2 })] : []), E('w', 'table', { flow: load(c.writes / 5000),
        state: heat(u) }), E('w', 'other', { flow: load(c.writes * c.extra / 40000), state: heat(u) }), ...(c.index ? [E('w', 'idx', { flow: load(c.writes / 5000), state: heat(u) })] : [])],
      metrics: [M('rows examined', num(examined) + (examined === 1 ? ' row' : ' rows'), examined > 100000 ? 'hot' : 'ok'), M('query time', ms(q), q > 100 ? 'hot' : 'ok'), M('write latency', ms(wms), heat(u)),
        M('index size', mb >= 1000 ? (mb / 1000).toFixed(1) + ' GB' : num(mb) + ' MB')],
      why: use ? `The index finds the email in ${levels} level${levels > 1 ? 's' : ''} and then reads one row. The table has ${num(n)} rows, but only 1 is examined.`
       : c.index ? `The index is there, but 20% of ${num(n)} rows match. Jumping to each row costs more than reading the table in order, so the planner scans.`
       : `There is no index on this column, so all ${num(n)} rows are read. The time grows in step with the table.`,
      cost: `Each row written updates ${1 + idx} structures. The disk is ${pct(Math.min(1, u))} busy with writes and indexes take ${num(mb)} MB.`,
      fix: u >= 0.85 ? 'Writes are the limit: drop indexes no query uses.' : !c.index && c.query === 'one' ? 'Add an index on email.' : c.query === 'many'
        ? 'For wide queries, narrow them with a second condition, use a covering index, or run them on a replica.' : 'Good: the query is served by the index. Check the plan with EXPLAIN after data grows.' };
    } },
   tradeoffs: [TO('One more index', 'A slow query becomes a short lookup.', 'Slower writes, more disk and more cache pressure.'), TO('Covering index', 'The query is answered from the index without reading the table.',
     'A wider index that costs more to keep.'), TO('Composite index', 'One index serves filter and sort together.', 'Column order matters: it only helps queries that use the leading columns.')],
   fixes: [FX('a selective query scans the whole table', 'add an index on the filtered column'), FX('writes are slow and many indexes are unused', 'remove the unused ones')],
   quiz: [Q('sd-indexing-q1', 'choose', 'Queries filter WHERE user_id = ? ORDER BY created_at DESC LIMIT 20. Which index fits best?', ['(created_at, user_id)', '(user_id, created_at)', 'Only (created_at)',
     'Only (user_id)'], 1, 'Equality column first, then the sort column: the 20 newest rows sit together. With (user_id) alone, every row of that user must be sorted.'),
    EST('sd-indexing-q2', 'A B-tree page holds 300 keys. About how many levels does an index on 1 billion rows need?', 4, 1.2, 'levels',
      '300³ is 27 million and 300⁴ is 8.1 billion, so 4 levels. The top levels are usually in memory.'),
    Q('sd-indexing-q3', 'bug', 'An index exists on email. The query WHERE LOWER(email) = ? is still slow. Why?', ['The index is too small', 'Indexes do not work on text',
      'The function on the column stops a plain index from being used', 'LIMIT is missing'], 2, 'The index is sorted by email, not by LOWER(email). Index the expression or store the value in lower case.')] }),

  L('sd-sharding', 'sharding', 'hld-sharding', 'Sharding: choosing the key', 2, 8, {
   idea: 'Sharding splits one table over many databases. The shard key decides whether load spreads evenly and whether a query touches one shard or all of them.',
   ask: 'You shard orders by order date. Which shard takes today’s writes?',
   points: [P('Why shard', 'When one primary cannot hold the data or the writes, split the rows.'), P('Shard key', 'A good key has many values, spreads load and appears in most queries.'), P('Hot shard',
     'One very large value or a growing range sends most work to one shard.'), P('Resharding', 'Use many logical buckets and move whole buckets, so you never rehash every row.')],
   sim: { try: 'Change the key and watch one shard heat up. Then change the shard count from 4.',
    controls: [R('shards', 'Shards (from 4)', 2, 8, 1, 4), C('key', 'Shard key', 'user', [['user', 'Hash of user id'], ['country', 'Country'], ['date', 'Order date range']]), C('move', 'Resharding', 'mod', [['mod',
      'Hash mod N'], ['buckets', '1,024 buckets']]), R('rps', 'Traffic', 2000, 20000, 1000, 8000, 'req/s')],
    live: false,
    // Each shard does 4000 req/s. User hash spreads evenly. By country, one country is 60% of traffic. By date range, the newest shard gets 85%. Moved rows when resizing from 4: counted for mod N, or |N - 4| / max(N, 4)
    // with buckets. Date ranges only add a new range when growing.
    run(c) {
     const n = c.shards, rest = (1 - (c.key === 'date' ? 0.85 : 0.6)) / (n - 1);
     const share = Array.from({ length: n }, (_, i) => c.key === 'user' ? 1 / n : c.key === 'country' ? (i === 0 ? 0.6 : rest) : (i === n - 1 ? 0.85 : rest));
     let m = 0; for (let i = 0; i < 840; i++) if (i % 4 !== i % n) m++;
     const moved = c.key === 'date' ? Math.max(0, 4 - n) / 4 : c.move === 'mod' ? m / 840 : Math.abs(n - 4) / Math.max(n, 4), u = share.map(s => s * c.rps / 4000), worst = Math.max(...u),
       hot = share.indexOf(Math.max(...share));
     return { nodes: [N('router', 'lb', 'Router', 50, 12, { sub: num(c.rps) + ' req/s' }), ...share.map((s, i) => N('s' + i, 'db', 'Shard ' + (i + 1), XS[i % 4], i < 4 ? 52 : 82, { sub: num(s * c.rps) + '/s',
       load: load(u[i]), state: u[i] >= 0.85 ? 'hot' : i >= 4 ? 'new' : 'ok' }))],
      edges: share.map((s, i) => E('router', 's' + i, { flow: load(s), state: heat(u[i]) })),
      metrics: [M('busiest shard, load', pct(worst), heat(worst)), M('load if even', pct(c.rps / n / 4000), heat(c.rps / n / 4000)), M('rows to move', pct(moved), moved > 0.5 ? 'hot' : 'ok'), M('shards per user query',
        c.key === 'user' ? '1 shard' : n + ' shards', c.key === 'user' ? 'ok' : 'hot')],
      why: c.key === 'country' ? `One country is 60% of traffic, so shard ${hot + 1} gets ${num(share[hot] * c.rps)} req/s however many shards you add.`
       : c.key === 'date' ? `New orders have the newest dates, so shard ${hot + 1} takes ${pct(share[hot])} of the work. The old shards sit idle.`
       : worst > 1 ? `The load is even, but ${num(c.rps / n)} req/s per shard is above the 4,000 a shard can do.` : `Hashing the user id spreads work evenly: each of ${n} shards takes ${num(c.rps / n)} req/s.`,
      cost: (c.key === 'user' ? 'One user’s data is on one shard, but reports over all users must ask every shard.' : `A query for one user does not know the shard, so it asks all ${n}.`) + (n !== 4
        ? ` Resizing from 4 to ${n} moves ${pct(moved)} of rows with ${c.key === 'date' ? 'date ranges' : c.move === 'mod' ? 'mod N' : 'buckets'}.` : ''),
      fix: c.key !== 'user' ? 'Shard by a high-cardinality id that queries use, such as user id.' : n !== 4 && c.move === 'mod' && moved > 0.4 ? 'Move to fixed logical buckets and relocate only some of them.'
        : worst >= 0.85 ? 'Add shards, and first check that caching or read replicas cannot take the load.' : 'Healthy. Keep the shard count flexible with logical buckets.' };
    } },
   tradeoffs: [TO('Hash sharding', 'Even spread of keys.', 'Range queries must ask every shard.'), TO('Range sharding', 'Range scans stay on few shards.', 'A growing key makes the newest range hot.'),
     TO('Not sharding yet', 'Joins and transactions stay simple.', 'One primary limits writes and storage.')],
   fixes: [FX('one shard is hot because of a few huge tenants', 'give them their own shards, or add a second part to the key'), FX('resharding moves too much', 'use many logical buckets mapped to physical shards')],
   quiz: [Q('sd-sharding-q1', 'choose', 'A chat app loads messages one conversation at a time, newest first. Which shard key fits?', ['Message timestamp', 'Sender id', 'A random number', 'Conversation id'], 3,
     'One conversation then lives on one shard, ordered by time. Timestamp makes the newest shard hot; sender id splits a conversation.'),
    EST('sd-sharding-q2', 'You expect 12 TB of data after growth. You want at most 1.5 TB per shard. How many shards?', 8, 1.2, 'shards',
      '12 / 1.5 = 8. In practice add headroom and count indexes, which can add a large share.'),
    Q('sd-sharding-q3', 'tradeoff', 'After sharding by user id, what becomes harder?', ['A transaction that changes two users on different shards', 'Reading one user’s profile', 'Adding a column to a row',
      'Caching one user'], 0, 'It now spans two databases, so it needs a saga or two-phase commit. Single-user work stays easy.')] }),

  L('sd-replication', 'replication', 'hld-replication', 'Replication: failover and stale reads', 2, 9, {
   idea: 'A primary takes writes and copies them to replicas. Copies add safety and read capacity, but they arrive late and failover is not instant.',
   ask: 'With asynchronous replication, the primary dies right after saying “saved”. Is the write safe?',
   points: [P('Primary and replicas', 'One node orders the writes. Replicas apply the same changes.'), P('Lag', 'A replica can be behind. A read from it may miss your own last write.'), P('Failover',
     'The failure must be detected, then one replica promoted and clients pointed to it.'), P('Sync choice', 'Waiting for one replica protects data and adds latency. Not waiting is fast and can lose writes.')],
   sim: { try: 'Kill the primary and watch the ticks. Then raise the lag and turn on read-your-writes.',
    controls: [C('kill', 'Failure', 'none', [['none', 'None'], ['primary', 'Kill primary'], ['replica', 'Kill a replica']]), R('lag', 'Replication lag', 0, 3000, 100, 500, 'ms'), C('sync', 'Commit', 'async', [['async',
      'Asynchronous'], ['semi', 'Wait for 1 replica']]), T('ryw', 'Read-your-writes', false)],
    live: true,
    // 200 writes/s, 3000 reads/s, two replicas of 2500 reads/s. A failure happens at tick 2, a replica is promoted at tick 6, the old primary returns as a replica at tick 9. Stale share of reads just after a write = lag
    // / (lag + 500). Async loses 200 × lag writes.
    run(c, tick) {
     const t = Math.min(tick, 12), dead = c.kill === 'primary' && t >= 2, promoted = dead && t >= 6, back = dead && t >= 9, repDead = c.kill === 'replica' && t >= 2;
     const outage = dead && !promoted, lost = dead && c.sync === 'async' ? Math.round(200 * c.lag / 1000) : 0, stale = c.ryw ? 0 : c.lag / (c.lag + 500);
     const extra = c.ryw ? 300 : 0, readers = promoted ? (back ? 2 : 1) : repDead ? 1 : 2, ru = (3000 - extra) / readers / 2500, pu = (200 + extra) / 1500 + (readers === 0 ? 1 : 0);
     const prim = promoted ? 'r1' : 'p', node = (id, x, y, name) => {
      const isPrim = id === prim && !outage, down = (id === 'p' && dead && !back) || (id === 'r2' && repDead);
      return N(id, 'db', isPrim ? 'Primary' : name, x, y, { sub: down ? 'down' : isPrim ? num(200 + extra) + ' req/s' : num((3000 - extra) / readers) + ' reads/s', load: down ? 0 : load(isPrim ? pu : ru), state: down
        ? 'down' : id === 'r1' && promoted ? 'new' : heat(isPrim ? pu : ru) }); };
     const copies = (promoted ? [back ? 'p' : null, 'r2'] : ['r1', repDead ? null : 'r2']).filter(x => x && x !== prim);
     return { nodes: [N('app', 'service', 'App', 50, 10, { sub: outage ? 'writes failing' : 'writes and reads' }), node('p', 50, 40, 'Old primary'), node('r1', 20, 76, 'Replica 1'), node('r2', 80, 76, 'Replica 2')],
      edges: [E('app', prim === 'p' ? 'p' : 'r1', { label: 'writes', flow: outage ? 0 : 0.5, state: outage ? 'down' : 'ok' }), ...(outage ? [] : copies.map(x => E(prim, x, { label: c.lag ? ms(c.lag) : '', flow: 0.3,
        state: c.lag > 1000 ? 'hot' : 'ok' })))],
      metrics: [M('writes', outage ? 'failing' : 'ok', outage ? 'down' : 'ok'), M('stale own reads', pct(stale), stale > 0.3 ? 'hot' : 'ok'), M('writes lost', num(lost) + ' writes', lost ? 'down' : 'ok'),
        M('commit latency', outage ? 'none' : c.sync === 'semi' ? '7 ms' : '5 ms', outage ? 'down' : 'ok')],
      why: outage ? (t < 4 ? 'The primary stopped. Nothing can be written until the failure is detected. Replicas still serve reads.'
        : 'Heartbeats were missed for long enough. The cluster is choosing Replica 1, and writes still fail.')
       : promoted ? (back ? `The old primary came back as a replica. It must discard or rejoin any writes the new primary never got${lost ? ` (${num(lost)} here)` : ''}.`
         : `Replica 1 is now primary. ${lost ? `About ${num(lost)} acknowledged writes had not reached it and are gone.` : 'No acknowledged write was lost.'}`)
       : repDead ? `One replica is down, so the other takes all ${num(3000 - extra)} reads per second, ${pct(ru)} of its limit. Writes are not affected.`
       : c.ryw ? `Users who just wrote read from the primary, so they always see their write even with ${ms(c.lag)} of lag.`
       : c.lag ? `Replicas are ${ms(c.lag)} behind, so about ${pct(stale)} of reads right after a write show old data.` : 'Replicas are fully caught up, so reads see the newest data right now.',
      cost: c.sync === 'semi' ? 'Each commit waits for one replica to receive it: about 2 ms more here. Receiving is not the same as applying, so reads can still be stale.'
        : `Commits are fast, but a crash loses what was not yet sent: about ${num(200 * c.lag / 1000)} writes at this lag.`,
      fix: outage ? 'Wait for promotion. Retry writes with backoff and an idempotency key. Fence the old primary.' : lost ? 'If losing writes is not acceptable, wait for at least one replica on commit.' : repDead
        ? 'Add a replica so that losing one leaves enough read capacity.' : stale > 0.3 ? 'Route a user’s reads to the primary for a short time after they write, and reduce the lag.'
        : 'Fine. Test failover on purpose, and alert on lag.' };
    } },
   tradeoffs: [TO('Asynchronous commit', 'Low write latency, and a slow replica does not block writes.', 'Recent writes can be lost on failover.'), TO('Wait for a replica',
     'Acknowledged writes survive one node failure.', 'Higher latency, and writes stall if no replica answers.'), TO('Fast failure detection', 'Shorter outage.',
     'A slow but living primary may be replaced, risking two primaries.')],
   fixes: [FX('users do not see their own edits', 'use read-your-writes routing or wait for the replica to reach the write position'), FX('two nodes think they are primary',
     'require a majority to elect and fence the old one')],
   quiz: [Q('sd-replication-q1', 'bottleneck', 'A user saves a profile, reloads and sees the old name. Writes succeed. What is the likely cause?', ['The write was rejected', 'The read went to a replica that is behind',
     'The primary is out of disk', 'The index is missing'], 1, 'The write is on the primary; the replica has not applied it yet. A missing index makes reads slow, not old.'),
    EST('sd-replication-q2', 'Asynchronous replication, 2,000 writes per second, 1.5 seconds of lag. The primary is lost. About how many writes are missing?', 3000, 1.2, 'writes',
      '2,000 × 1.5 = 3,000. These were already confirmed to clients.'),
    Q('sd-replication-q3', 'tradeoff', 'Do read replicas increase write capacity?', ['Yes, writes are split between them', 'Yes, if replication is asynchronous', 'No, every replica must apply every write',
      'Only with more than three'], 2, 'Replicas add read capacity and safety. To split writes you need sharding.')] }),

  L('sd-cap', 'cap', 'hld-cap', 'CAP: what to give up during a partition', 2, 7, {
   idea: 'When the network between copies is cut, a system must refuse some requests to stay consistent, or answer everywhere and let the copies differ.',
   ask: 'Two regions cannot reach each other. A user in the smaller region changes their data. Should the system accept it?',
   points: [P('Partition', 'Nodes are alive but cannot talk. It happens, so you cannot choose to avoid it.'), P('Consistency first', 'Only the side with a majority accepts writes. The other side returns errors.'),
     P('Availability first', 'Both sides accept writes. They must merge conflicts later.'), P('Without a partition', 'You still choose between waiting for other regions and answering fast.')],
   sim: { try: 'Cut the network, then switch between the two choices.',
    controls: [T('cut', 'Cut the network', false), C('mode', 'Choose', 'cp', [['cp', 'Consistency'], ['ap', 'Availability']]), R('share', 'Users in Region B', 10, 50, 5, 30, '%'), R('mins', 'Partition lasts', 1, 30, 1,
      10, 'min')],
    live: false,
    // 100 writes/s. Region A plus a small witness node form the majority. Consistency: a commit waits for one other voter, Region B or the witness, both 80 ms away; B is refused while cut. Availability: 5 ms local
    // commit; 2% of writes made during a cut clash with the other side.
    run(c) {
     const s = c.share / 100, cp = c.mode === 'cp', refused = c.cut && cp ? s : 0, conflicts = c.cut && !cp ? Math.round(100 * 60 * c.mins * s * 0.02) : 0, latency = cp ? 80 : 5;
     return { nodes: [N('ua', 'client', 'Users A', 18, 10, { sub: pct(1 - s) }), N('ub', 'client', 'Users B', 82, 10, { sub: pct(s) }), N('a', 'db', 'Region A', 18, 50, { sub: cp ? 'majority' : 'accepts writes' }),
       N('b', 'db', 'Region B', 82, 50, { sub: refused ? 'refuses writes' : 'accepts writes', state: refused ? 'down' : conflicts ? 'hot' : 'ok' }), N('w', 'service', 'Witness', 30, 84, { sub: 'one vote' })],
      edges: [E('ua', 'a', { flow: 1 - s }), E('ub', 'b', { flow: s, state: refused ? 'down' : 'ok' }), E('a', 'b', { label: c.cut ? 'cut' : 'synced', state: c.cut ? 'down' : 'ok', flow: c.cut ? 0 : 0.4 }), E('a', 'w',
        { flow: 0.2 })],
      metrics: [M('writes refused', pct(refused), refused ? 'down' : 'ok'), M('conflicts to merge', num(conflicts) + ' writes', conflicts ? 'hot' : 'ok'), M('write latency, A', ms(latency), latency > 50 ? 'hot' : 'ok')],
      why: !c.cut ? (cp ? 'The network is fine. Each write still waits about 80 ms for a second voter, so a majority always has it.'
        : 'The network is fine. Writes commit locally and reach the other region shortly after.')
       : cp ? `Region B cannot reach a majority, so it refuses writes for ${c.mins} min: ${pct(s)} of users get errors. Region A and the witness carry on.`
       : `Both regions keep accepting writes for ${c.mins} min. About ${num(conflicts)} writes changed data that the other side also changed.`,
      cost: cp ? (c.cut ? `About ${num(100 * 60 * c.mins * s)} writes are refused, but no data diverges.` : 'Slower writes all the time, in exchange for one agreed history.') : (c.cut
        ? 'Everyone can write, but a merge rule must pick winners. Last-write-wins silently drops changes.' : 'Fast writes, but a read in one region can be briefly old.'),
      fix: c.cut && cp ? 'Accept it for money and stock. Show a clear error, or queue the request in Region B and apply it later.' : conflicts
        ? 'Use mergeable data types, keep both versions, or give each user a home region.' : cp ? 'If 80 ms is too slow and the data can be merged, prefer availability.'
        : 'Decide the merge rule now, before the first partition.' };
    } },
   tradeoffs: [TO('Consistency during partitions', 'Never two conflicting truths.', 'The minority side cannot write.'), TO('Availability during partitions', 'Every reachable node still answers.',
     'Conflicts and stale reads that the application must handle.'), TO('Consistency across regions always', 'Reads after a write are correct everywhere.', 'Every write pays a long round trip.')],
   fixes: [FX('double selling is unacceptable', 'use a majority quorum and refuse on the minority side'), FX('the cart must never reject an add', 'accept writes on both sides and merge the item sets')],
   quiz: [Q('sd-cap-q1', 'choose', 'Which data should most likely refuse writes during a partition?', ['Last seen time', 'Likes on a post', 'Seat booking', 'Shopping cart items'], 2,
     'Two people must not get one seat. A like count or cart can be merged later.'),
    Q('sd-cap-q2', 'tradeoff', 'A team says: we chose CA, so we have no partitions to worry about. What is wrong?', ['Partitions can happen in any distributed system, so the real choice is what to do then',
      'CA is impossible because of disk failures', 'Nothing, a good network solves it', 'CA only means caching'], 0, 'You cannot opt out of network faults. During one you give up consistency or availability.'),
    OWN('sd-cap-q3', 'Explain why a system can be slow because it chose consistency, even when nothing is broken.',
      'To stay consistent a write must be confirmed by other copies before it is acknowledged. Across regions that round trip takes tens of milliseconds. This is the latency against consistency trade (PACELC).',
      'A good answer separates the partition case from the normal case.')] }),

  L('sd-queues', 'queues', 'hld-queues', 'Queues: partitions, consumers and lag', 2, 8, {
   idea: 'A log like Kafka splits a topic into partitions. In one consumer group each partition has one reader, so partitions limit how far you can scale out.',
   ask: 'A topic has 4 partitions. You run 8 consumers in one group. How many are working?',
   points: [P('Buffer', 'Producers write and move on. Consumers work at their own speed.'), P('Lag', 'Messages written but not yet processed. Growing lag means consumers are too slow.'), P('One owner',
     'Each partition goes to one consumer in the group. Extra consumers wait idle.'), P('Order', 'Order holds inside a partition only. Same key, same partition.')],
   sim: { try: 'Add consumers until the lag falls. Then go past the number of partitions.',
    controls: [R('rate', 'Produce rate', 200, 3000, 200, 1200, 'msg/s'), R('partitions', 'Partitions', 1, 8, 1, 4), R('consumers', 'Consumers', 1, 8, 1, 2), T('hot', 'One hot key', false)],
    live: true,
    // A consumer handles 400 msg/s. Partition i belongs to consumer i mod count. With a hot key, partition 1 gets half of all messages. Each tick is one second, starting with 2000 waiting messages; the story stops at 12
    // s.
    run(c, tick) {
     const P = c.partitions, K = c.consumers, t = Math.min(tick, 12), inn = Array.from({ length: P }, (_, i) => c.hot && P > 1 ? (i === 0 ? c.rate / 2 : c.rate / 2 / (P - 1)) : c.rate / P);
     const step = lag => { const total = Array(K).fill(0); lag.forEach((l, i) => total[i % K] += l + inn[i]); return lag.map((l, i) => { const w = l + inn[i], all = total[i % K]; return all ? w - Math.min(400,
       all) * w / all : 0; }); };
     let lag = Array(P).fill(2000 / P); for (let s = 0; s < t; s++) lag = step(lag);
     const next = step(lag), sum = a => a.reduce((x, y) => x + y, 0), total = sum(lag), growth = sum(next) - total, done = c.rate - growth;
     const want = Array(K).fill(0); inn.forEach((v, i) => want[i % K] += v); const idle = Math.max(0, K - P), worst = Math.max(...want) / 400;
     return { nodes: [N('prod', 'client', 'Producers', 22, 10, { sub: num(c.rate) + '/s' }), N('topic', 'queue', 'Topic', 72, 10, { sub: P + ' partitions', load: load(total / 10000), state: growth > 1 ? 'hot' : 'ok' }),
       ...want.map((w, i) => N('c' + i, 'worker', 'Consumer ' + (i + 1), XS[i % 4], i < 4 ? 50 : 82, { sub: i >= P ? 'idle' : 'needs ' + num(w) + '/s', load: load(w / 400), state: i >= P ? 'down' : w > 400 ? 'hot'
         : 'ok' }))],
      edges: [E('prod', 'topic', { flow: load(c.rate / 3000) }), ...want.slice(0, P).map((w, i) => E('topic', 'c' + i, { flow: load(w / 400), state: w > 400 ? 'hot' : 'ok' }))],
      rows: [{ label: 'lag per partition', cells: lag.map(Math.round), marks: Object.fromEntries(lag.map((l, i) => [i, next[i] > l + 1 ? 'bad' : l < 1 ? 'done' : 'on'])) }],
      metrics: [M('total lag', num(total) + ' msg', growth > 1 ? 'hot' : 'ok'), M('processed', num(done) + '/s', growth > 1 ? 'hot' : 'ok'), M('lag change', (growth > 0.5 ? '+' : '') + num(growth) + '/s', growth > 1
        ? 'hot' : 'ok'), M('idle consumers', idle + ' of ' + K, idle ? 'down' : 'ok')],
      why: c.hot && P > 1 && inn[0] > 400 ? `The hot key sends ${num(inn[0])} msg/s to partition 1. One consumer reads it at 400 msg/s, and no other consumer can help.`
       : idle ? `${K} consumers but ${P} partition${P > 1 ? 's' : ''}: ${idle} sit idle. The group can do at most ${num(P * 400)} msg/s for ${num(c.rate)} produced.`
       : worst > 1 ? `The busiest consumer must take ${num(worst * 400)} msg/s but does 400, so its partitions fall behind.`
       : total < 1 ? `Consumers keep up with ${num(c.rate)} msg/s and the backlog is gone.` : `Each consumer has spare capacity, so the backlog of ${num(total)} messages is being drained.`,
      cost: `${P} partitions allow up to ${P} working consumers and give order only within each one. More partitions mean more files, and adding them later changes which partition a key maps to.`,
      fix: c.hot && P > 1 && inn[0] > 400 ? 'Split the hot key into sub-keys if order allows, or make processing per message faster.' : c.rate > P * 400
        ? 'Add partitions, then consumers. Or make each consumer faster with batching.' : worst > 1 ? `Run about ${Math.min(P, Math.ceil(c.rate / 400))} consumers, up to the partition count.`
        : 'Fine. Alert on lag that keeps rising, and keep spare capacity to drain after an outage.' };
    } },
   tradeoffs: [TO('Many partitions', 'Room to add consumers.', 'More overhead and longer rebalances.'), TO('A key per entity', 'Events for one entity stay in order.', 'A very busy entity makes a hot partition.'),
     TO('At-least-once delivery', 'No message is lost when a consumer crashes.', 'Duplicates happen, so handlers must be idempotent.')],
   fixes: [FX('lag grows on all partitions', 'add consumers up to the partition count, or speed up the handler'), FX('lag grows on one partition', 'look for a hot key or a message that keeps failing')],
   quiz: [EST('sd-queues-q1', 'A backlog of 900,000 messages. Consumers can do 5,000 per second and 2,000 per second still arrive. How many seconds to drain?', 300, 1.2, 'seconds',
     'Only the spare 3,000 per second drains it: 900,000 / 3,000 = 300 s. Dividing by 5,000 forgets new messages.'),
    Q('sd-queues-q2', 'bottleneck', '12 consumers, 6 partitions, lag still rising. What is the fix?', ['Add 12 more consumers', 'Add partitions or make each consumer faster', 'Shorten message retention',
      'Use one consumer for all'], 1, 'Six consumers are already idle. More of them change nothing.'),
    Q('sd-queues-q3', 'bug', 'A consumer commits the offset before it processes the message. What happens if it crashes in between?', ['The message is processed twice', 'The partition is deleted',
      'The producer resends it', 'The message is skipped and effectively lost'], 3, 'The group believes it is done. Commit after processing and accept possible duplicates instead.')] }),

  L('sd-rate-limiting', 'rate-limiting', 'hld-rate-limiting', 'Rate limiting: bursts and window edges', 2, 7, {
   idea: 'A limiter protects a service from too many requests. The algorithm decides which bursts get through.',
   ask: 'The limit is 100 per minute in fixed windows. How many requests can pass within two seconds?',
   points: [P('Fixed window', 'Count per period and reset at the edge. Simple, but the edge lets double through.'), P('Sliding window', 'Blend the last window with this one. It smooths the edge and is approximate.'),
     P('Token bucket', 'Tokens refill at a steady rate. The bucket size is the burst you allow.'), P('Shared state', 'With many servers, the counter must be shared and updated atomically, often in Redis.')],
   sim: { try: 'Send the bursts at the window edge and compare the three algorithms.',
    controls: [C('algo', 'Algorithm', 'fixed', [['fixed', 'Fixed window'], ['sliding', 'Sliding window'], ['token', 'Token bucket']]), C('when', 'Two bursts', 'edge', [['edge', 'At the window edge'], ['apart',
      '10 s apart']]), R('limit', 'Limit per 10 s', 5, 20, 1, 10), R('burst', 'Requests per burst', 5, 40, 1, 15), R('bucket', 'Bucket size', 1, 20, 1, 10)],
    live: false,
    // Windows are 10 s. Edge: bursts at 9.9 s and 10.1 s. Apart: at 5 s and 15 s. Sliding counter = previous count × overlap + current. Token bucket starts full and refills limit / 10 tokens a second.
    run(c) {
     const gap = c.when === 'edge' ? 0.2 : 10, overlap = c.when === 'edge' ? 0.99 : 0.5, a = Math.min(c.burst, c.algo === 'token' ? c.bucket : c.limit);
     const left = Math.min(c.bucket, c.bucket - a + gap * c.limit / 10), b = Math.min(c.burst, c.algo === 'fixed' ? c.limit : c.algo === 'sliding' ? Math.max(0, Math.floor(c.limit - a * overlap + 1e-9))
       : Math.floor(left + 1e-9));
     const pass = a + b, refused = 2 * c.burst - pass, over = c.when === 'edge' && pass > c.limit * 1.2;
     return { nodes: [N('client', 'client', 'Client', 50, 8, { sub: '2 × ' + c.burst + ' requests' }), N('lim', 'lb', 'Limiter', 50, 40, { sub: c.algo === 'token' ? 'bucket of ' + c.bucket : c.limit + ' per 10 s',
       state: refused ? 'hot' : 'ok' }), N('api', 'server', 'API', 50, 76, { sub: pass + ' passed', load: load(pass / 40), state: over ? 'hot' : 'ok' })],
      edges: [E('client', 'lim', { flow: load(c.burst / 40) }), E('lim', 'api', { flow: load(pass / 40), state: over ? 'hot' : 'ok' })],
      rows: [{ label: 'passed per burst', cells: [a, b], marks: { 0: 'good', 1: b ? 'good' : 'bad' } }, { label: 'refused (429)', cells: [c.burst - a, c.burst - b], marks: { 0: c.burst > a ? 'bad' : 'dim',
        1: c.burst > b ? 'bad' : 'dim' } }],
      metrics: [M('passed', pass + ' requests', over ? 'hot' : 'ok'), M('refused', refused + ' requests', refused ? 'hot' : 'ok'), M('time between bursts', gap + ' s'), M('passed ÷ limit',
        (pass / c.limit).toFixed(1) + '×', over ? 'hot' : 'ok')],
      why: c.algo === 'fixed' ? (c.when === 'edge' ? `The counter resets between the bursts, so ${pass} requests pass in 0.2 s with a limit of ${c.limit} per 10 s.`
        : `The bursts fall in two windows 10 s apart, and each may pass ${c.limit}. Here ${a} and ${b} pass.`)
       : c.algo === 'sliding' ? `The limiter still counts ${pct(overlap)} of the last window’s ${a} requests, so only ${b} of the second burst pass.`
       : `The first burst spends ${a} token${a === 1 ? '' : 's'}. In ${gap} s the bucket refills ${Math.min(c.bucket, +(gap * c.limit / 10).toFixed(1))}, so ${b} of the second burst pass.`,
      cost: c.algo === 'fixed' ? 'One counter per client: very cheap, but up to twice the limit at an edge.' : c.algo === 'sliding'
        ? 'Two counters per client. It assumes the last window’s requests were spread evenly, so it is an estimate.' : `It allows bursts up to ${c.bucket} by design, and the long-run rate is ${c.limit / 10} per second.`,
      fix: over ? 'Use a sliding window or a token bucket with a smaller bucket.' : refused ? 'Refused clients should get 429 with Retry-After and back off with jitter.'
        : 'All requests fit the limit. Check that the API can take the largest burst you allow.' };
    } },
   tradeoffs: [TO('Token bucket', 'Allows short bursts and holds a steady average.', 'Two values to tune, and bursts still reach the service.'), TO('Fixed window', 'One counter, easy to explain.',
     'A double burst at the edge.'), TO('Limiter fails open', 'Users keep working when the limiter’s store is down.', 'No protection during that time.')],
   fixes: [FX('spikes at the start of each minute hurt the service', 'move away from fixed windows and ask clients to add jitter'), FX('servers disagree about the count',
     'keep the counter in one store and update it atomically')],
   quiz: [EST('sd-rate-limiting-q1', 'A token bucket holds 50 tokens and refills 10 per second. It starts full. A client sends as fast as it can. How many pass in the first 10 seconds?', 150, 1.1, 'requests',
     '50 stored plus 10 × 10 refilled is 150. Counting only the refill gives 100.'),
    Q('sd-rate-limiting-q2', 'bug', 'Each server does GET counter, checks it, then SET counter + 1 in Redis. What is wrong?', ['Redis cannot store counters', 'The counter never resets',
      'Two servers can read the same value and both allow', 'GET is too slow to use'], 2, 'Check and update must be one atomic step, such as INCR or a script.'),
    Q('sd-rate-limiting-q3', 'choose', 'An API should allow a short burst on page load but only 5 requests per second over time. Which fits?', ['Token bucket', 'Fixed window of one hour', 'No limit on GET',
      'A limit on open TCP ports'], 0, 'The bucket size gives the burst and the refill rate gives the long-run limit.')] }),

  L('sd-distributed-lock', 'distributed-locking', 'hld-distributed-locks', 'Distributed locks: leases and fencing', 3, 9, {
   idea: 'A lock across machines is a lease that expires. A paused holder can wake up still believing it owns the lock, so the resource itself must check.',
   ask: 'A worker holds a 10 second lease, freezes for 15 seconds, then writes. What stops it?',
   points: [P('Lease, not lock', 'A lock with no expiry stays forever if the holder dies.'), P('Pauses', 'Garbage collection, a busy host or a slow network can stop a holder longer than its lease.'), P('Fencing token',
     'Each grant gets a higher number. The storage rejects older numbers.'), P('Renewal', 'Heartbeats help long jobs. A frozen process cannot send them.')],
   sim: { try: 'Watch the ticks with a 15 s pause. Then turn on fencing.',
    controls: [R('pause', 'Worker 1 pause', 0, 20, 1, 15, 's'), R('lease', 'Lease', 5, 15, 1, 10, 's'), R('work', 'Job length', 2, 20, 1, 4, 's'), T('renew', 'Renew by heartbeat', false), T('fence', 'Fencing tokens',
      false)],
    live: true,
    // Each tick is 4 s. Worker 1 gets token 33 at 0 s, pauses at 1 s, and writes at pause + job. The lease ends at 1 + lease if the pause is longer (with renewal), or at the lease time if the job is not done (without).
    // Worker 2 then gets token 34 and writes 2 s later.
    run(c, tick) {
     const now = 4 * Math.min(tick, 12), F = c.pause + c.work, expiry = c.renew ? (c.pause > c.lease ? 1 + c.lease : Infinity) : (F > c.lease ? c.lease : Infinity);
     const overlap = expiry < F, w2 = (overlap ? expiry : F) + 2, late = overlap && F >= w2, lostLease = overlap && now >= expiry, wrote1 = now >= F, wrote2 = now >= w2, rejected = wrote1 && late && c.fence,
       corrupt = wrote1 && overlap && !rejected;
     const paused = c.pause > 0 && now >= 1 && now < 1 + c.pause, two = lostLease && now < F;
     const owner = lostLease || (!overlap && wrote1) ? (wrote2 ? 'free' : 'Worker 2') : 'Worker 1';
     const log = [{ at: 0, t: 'W1 gets 33' }, { at: F, t: late && c.fence ? '33 refused' : 'W1 writes' }, ...(overlap ? [{ at: expiry, t: 'W2 gets 34' }] : [{ at: F, t: 'W2 gets 34' }]), { at: w2,
       t: 'W2 writes' }].sort((a, b) => a.at - b.at).filter(e => e.at <= now);
     return { nodes: [N('lock', 'service', 'Lock service', 50, 10, { sub: 'owner: ' + owner }), N('w1', 'worker', 'Worker 1', 18, 46, { sub: paused ? 'frozen' : wrote1 ? 'finished' : 'working', state: paused ? 'down'
       : two ? 'hot' : 'ok' }), N('w2', 'worker', 'Worker 2', 82, 46, { sub: wrote2 ? 'finished' : owner === 'Worker 2' ? 'working' : 'waiting', state: two ? 'hot' : 'ok' }),
       N('store', 'db', 'Storage', 50, 82, { sub: rejected ? 'refused 33' : corrupt ? 'overwritten' : wrote2 ? 'token 34' : wrote1 ? 'token 33' : 'empty', state: corrupt ? 'down' : rejected ? 'new' : 'ok' })],
      edges: [E('lock', 'w1', { label: '33', state: lostLease ? 'down' : 'ok' }), ...(owner === 'Worker 2' || wrote2 ? [E('lock', 'w2', { label: '34' })] : []), ...(wrote1 ? [E('w1', 'store', { state: rejected ? 'down'
        : corrupt ? 'hot' : 'ok', flow: 0.6 })] : []), ...(wrote2 ? [E('w2', 'store', { flow: 0.6 })] : [])],
      rows: [{ label: 'what happened', cells: log.map(e => e.t) }],
      metrics: [M('time', now + ' s'), M('holders who think they own it', two ? '2 workers' : owner === 'free' ? 'none' : '1 worker', two ? 'down' : 'ok'), M('data', rejected ? 'safe' : corrupt ? 'at risk' : 'safe',
        corrupt ? 'down' : 'ok')],
      why: rejected ? `Worker 1 woke up and wrote with token 33. Storage had already seen 34, so it refused the old write.`
       : corrupt ? (late ? `Worker 1 wrote after Worker 2. Its lease ended at ${expiry} s but nothing checked, so newer data was overwritten.`
         : `Worker 1 wrote at ${F} s without the lease. Storage had not seen 34 yet${c.fence ? ', so even fencing let it through' : ''}. Worker 2 was already working on the old data.`)
       : two ? `The lease ran out at ${expiry} s and Worker 2 got the lock. Worker 1 ${paused ? 'is frozen and does not know' : 'still thinks it is the owner'}.`
       : paused ? `Worker 1 is frozen. The lease ${overlap ? `ends at ${expiry} s` : 'outlasts this pause'}.` : overlap ? `Worker 1 holds the lock, but its work ends at ${F} s and the lease ends at ${expiry} s.`
         : `Worker 1 finishes at ${F} s and releases the lock in time. Only one holder at a time.`,
      cost: (c.lease >= 12 ? `A ${c.lease} s lease survives longer pauses, but if a worker really dies the others wait up to ${c.lease} s.`
        : `A ${c.lease} s lease frees a dead worker’s lock quickly, but shorter pauses now break it.`) + (c.renew ? ' Renewal adds heartbeat traffic.' : ''),
      fix: overlap && !c.fence ? 'Add fencing tokens and make storage refuse older ones. A longer lease only makes the failure rarer.' : overlap
        ? 'Fencing protects the write once the new token is seen. For full safety use a conditional write on the data version.' : c.renew ? 'Safe here. Keep fencing anyway, because the next pause may be longer.'
        : 'Safe here, but only because this pause and job fit inside the lease.' };
    } },
   tradeoffs: [TO('Short lease', 'Quick recovery when a holder dies.', 'A pause or slow job loses the lock more often.'), TO('Consensus-based lock (etcd, ZooKeeper)',
     'Grants survive node failures and give ordered tokens.', 'More latency and another cluster to run.'), TO('A single Redis key with expiry', 'Fast and simple.',
     'A failover can grant the lock twice; fine for saving work, not for correctness.')],
   fixes: [FX('two workers write the same record', 'use fencing tokens or a version check at the storage'), FX('jobs often outlive the lease', 'renew by heartbeat and split long jobs')],
   quiz: [Q('sd-distributed-lock-q1', 'choose', 'What best stops a woken worker with an expired lease from writing?', ['A longer lease', 'The worker checking the clock just before writing',
     'Storage rejecting tokens older than the newest it has seen', 'A faster network'], 2, 'The worker can pause between its check and its write. Only the resource can decide at write time.'),
    Q('sd-distributed-lock-q2', 'bug', 'A worker releases a Redis lock with DEL lockKey. Its lease had already expired. What can happen?', ['Nothing, the key is gone',
      'It deletes the lock that another worker now holds', 'Redis returns the lock to it', 'All keys expire'], 1, 'Release only if the stored value is still your own id, checked and deleted in one atomic script.'),
    OWN('sd-distributed-lock-q3', 'When is a lock without fencing acceptable?',
      'When it only saves duplicate work, such as rebuilding a cache or sending a report once in most cases, and two holders cause waste but no wrong data.',
      'The key is to separate efficiency locks from correctness locks.')] }),

  L('sd-idempotency', 'idempotency', 'conc-idempotency', 'Idempotency: safe retries', 2, 7, {
   idea: 'A client cannot tell a lost request from a lost reply, so it retries. An idempotency key lets the server run the action once and repeat the same answer.',
   ask: 'A payment request times out. Is it safe to send it again?',
   points: [P('Unknown result', 'A timeout does not mean failure. The charge may have happened.'), P('One key per intent', 'The client makes a key once and sends it with every retry of that action.'),
     P('Store and replay', 'The server saves the key with the result and returns it for repeats.'), P('Make it atomic', 'Reserve the key with a unique constraint, or two concurrent retries both run.')],
   sim: { try: 'Lose a reply with no key and count the charges. Then add the key.',
    controls: [C('fail', 'What goes wrong', 'reply', [['reply', 'Reply is lost'], ['request', 'Request is lost'], ['slow', 'Server is slow']]), R('times', 'Failures in a row', 0, 3, 1, 1), R('retries',
      'Retries allowed', 0, 3, 1, 2), T('key', 'Idempotency key', false), T('atomic', 'Unique key constraint', true)],
    live: false,
    // Each failure makes one attempt time out, and the client retries while it may. Lost request: the server never sees it. Lost reply: the server charged. Slow: the retry arrives while the first is still running. A
    // charge is ₹500.
    run(c) {
     const tries = 1 + Math.min(c.times, c.retries), lost = Math.min(c.times, tries), arrived = c.fail === 'request' ? tries - lost : tries, known = tries > c.times;
     const guarded = c.key && (c.fail !== 'slow' || c.atomic), charges = guarded ? Math.min(1, arrived) : arrived, extra = Math.max(0, charges - 1);
     const cells = Array.from({ length: tries }, (_, i) => c.fail === 'request' && i < lost ? 'lost' : i === 0 || !guarded ? 'charge' : c.fail === 'request' && i === lost ? 'charge' : c.fail === 'slow' && i < lost
       ? 'wait' : 'replay');
     return { nodes: [N('app', 'client', 'Phone', 50, 8, { sub: tries + ' attempt' + (tries > 1 ? 's' : ''), state: known ? 'ok' : 'hot' }), N('api', 'service', 'Payment API', 50, 38, { sub: arrived + ' received' }),
       N('keys', 'db', 'Key table', 20, 70, { sub: c.key ? c.atomic ? 'unique key' : 'check, insert' : 'not used', state: c.key ? c.atomic || c.fail !== 'slow' ? 'ok' : 'hot' : 'down' }), N('bank', 'service', 'Bank',
       80, 70, { sub: charges + ' charge' + (charges === 1 ? '' : 's'), state: extra ? 'down' : 'ok' })],
      edges: [E('app', 'api', { flow: load(tries / 4), state: c.fail === 'request' && lost ? 'down' : c.fail !== 'request' && lost ? 'hot' : 'ok', label: lost ? lost + ' timeout' + (lost > 1 ? 's' : '') : '' }),
        E('api', 'keys', { flow: c.key ? 0.3 : 0, state: c.key ? 'ok' : 'down' }), E('api', 'bank', { flow: load(charges / 4), state: extra ? 'hot' : 'ok' })],
      rows: [{ label: 'attempts', cells, marks: Object.fromEntries(cells.map((v, i) => [i, v === 'lost' ? 'dim' : v === 'charge' ? (cells.indexOf('charge') === i ? 'good' : 'bad') : 'done'])) }],
      metrics: [M('times charged', charges + '×', extra ? 'down' : 'ok'), M('money taken', '₹' + num(500 * charges), extra ? 'down' : 'ok'), M('client knows result', known ? 'yes' : 'no', known ? 'ok' : 'hot')],
      why: extra ? (c.key ? `The retry arrived while the first call was running. Both checked for the key, saw nothing and charged: ${charges} charges.`
        : `The server cannot tell a retry from a new payment, so each request it received was charged: ${charges} times.`)
       : !arrived ? `${tries > 1 ? 'All ' + tries + ' requests were' : 'The only request was'} lost before the server. Nothing was charged and the client does not know that.`
       : !known ? `The charge happened once, but no reply reached the client after ${tries} attempt${tries > 1 ? 's' : ''}. It must not assume failure.`
       : c.times === 0 ? 'Nothing failed: one request, one charge, one reply.' : guarded && c.fail !== 'request' && tries > 1
         ? 'The key was already stored, so repeats got the saved result or were told to wait. One charge.' : 'No request that reached the server was repeated, so there is one charge.',
      cost: c.key ? 'One extra write per request, and keys must be kept long enough for late retries, often a day or more.' : 'No extra storage, but every retry is a new action.',
      fix: extra ? (c.key ? 'Insert the key first under a unique constraint; only the winner runs the charge.' : 'Send an idempotency key that stays the same across retries.') : !known
        ? 'Retry later with the same key, or ask for the payment status.' : c.key ? 'Safe. Also reject a reused key whose request body differs.' : 'Lucky, not safe: lose a reply and this charges twice.' };
    } },
   tradeoffs: [TO('Idempotency keys', 'Retries are safe for actions such as payments.', 'A store for keys, expiry rules and handling of in-progress requests.'), TO('No retries', 'No duplicates from your client.',
     'Every small network fault becomes a user-visible failure.'), TO('Natural idempotency (set a value)', 'Repeating has no extra effect and needs no key table.', 'Not every action can be written that way.')],
   fixes: [FX('users are sometimes charged twice', 'add a key per purchase with a unique constraint, and pass it to the payment provider'), FX('a queue delivers a message twice',
     'record processed message ids in the same transaction as the effect')],
   quiz: [Q('sd-idempotency-q1', 'choose', 'When should the client create the idempotency key?', ['A new one for every attempt', 'Once per user action, reused on every retry', 'The server creates it after charging',
     'One per user for life'], 1, 'A new key per attempt looks like a new payment. One key for life would block the second purchase.'),
    Q('sd-idempotency-q2', 'output', 'Which request is safe to repeat without a key?', ['Add ₹100 to the balance', 'Create a new order', 'Send a welcome email', 'Set the delivery address to a given value'], 3,
      'Setting the same value twice gives the same state. Adding or creating happens again each time.'),
    OWN('sd-idempotency-q3', 'The server charged the card, then crashed before saving the result under the key. How do you handle the retry?',
      'Keep the key in an in-progress state saved before the charge, pass the same key to the payment provider so it deduplicates too, and reconcile by asking the provider for the status before charging again.',
      'A database transaction cannot include an outside call, so the outside system must dedupe or be queried.')] }),

  L('sd-eventual-consistency', 'eventual-consistency', 'hld-consistency-models', 'Eventual consistency and quorums', 3, 8, {
   idea: 'A write reaches copies at different times. Choosing how many copies must confirm a write (W) and answer a read (R) decides whether reads can be old.',
   ask: 'With 3 copies, W = 1 and R = 1, can a read right after a confirmed write return the old value?',
   points: [P('Spreading', 'Copies get the update one after another. With no new writes they all agree in the end.'), P('Overlap', 'If R + W is more than N, every read set shares a copy with the write set.'),
     P('Newest wins', 'The reader compares versions and takes the newest one it sees.'), P('Not everything',
     'Quorum overlap alone does not give linearizability, for example with writes still in flight or failed partway.')],
   sim: { try: 'Start with W = 1 and R = 1 and watch the first ticks. Then make R + W larger than N.',
    controls: [R('n', 'Copies (N)', 3, 5, 1, 3), R('w', 'Write quorum (W)', 1, 5, 1, 1), R('r', 'Read quorum (R)', 1, 5, 1, 1), R('delay', 'Spread delay', 1, 2, 1, 2, 'ticks'), R('down', 'Copies down', 0, 2, 1, 0)],
    live: true,
    // Copy i receives version 2 at tick i × delay. The last copies are the ones that are down. The write is confirmed when W live copies have it. The read is the unlucky case: it asks the R live copies that get the
    // write last. W and R are capped at N.
    run(c, tick) {
     const t = Math.min(tick, 12), n = c.n, w = Math.min(c.w, n), r = Math.min(c.r, n), alive = n - c.down, has = i => i < alive && t >= i * c.delay;
     const count = Array.from({ length: n }, (_, i) => has(i)).filter(Boolean).length, canW = alive >= w, canR = alive >= r, acked = canW && count >= w;
     const read = canR ? Array.from({ length: r }, (_, i) => alive - 1 - i) : [], fresh = read.some(has), overlap = r + w > n;
     return { nodes: [N('client', 'client', 'Client', 22, 10, { sub: !canW ? 'write fails' : acked ? 'write confirmed' : 'writing' }), N('co', 'lb', 'Coordinator', 72, 10, { sub: 'W=' + w + ' R=' + r }),
       ...Array.from({ length: n }, (_, i) => N('c' + i, 'db', 'Copy ' + (i + 1), i < 3 ? 18 + 32 * i : 32 + 36 * (i - 3), i < 3 ? 52 : 84, { sub: i >= alive ? 'down' : has(i) ? 'v2' : 'v1', state: i >= alive ? 'down'
         : has(i) ? 'new' : 'ok' }))],
      edges: [E('client', 'co'), ...Array.from({ length: n }, (_, i) => E('co', 'c' + i, { label: read.includes(i) ? 'read' : '', state: i >= alive ? 'down' : 'ok', flow: has(i) ? 0.6 : 0.1 }))],
      metrics: [M('copies with v2', count + ' of ' + n), M('read returns', !canR ? 'error' : fresh ? 'v2 (new)' : 'v1 (old)', !canR ? 'down' : fresh ? 'ok' : 'hot'), M('R + W against N', (r + w) + (overlap ? ' > '
        : ' ≤ ') + n, overlap ? 'ok' : 'hot'), M('write', !canW ? 'failed' : acked ? 'confirmed' : 'waiting', !canW ? 'down' : acked ? 'ok' : 'hot')],
      why: !canW ? `Only ${alive} of ${n} copies are up but W is ${w}, so the write cannot be confirmed. Copies that did get it are not rolled back.`
       : !canR ? `R is ${r} and only ${alive} copies are up, so reads fail.`
       : !acked ? `The write has reached ${count} of the ${w} copies it needs. A read now may see either value.`
       : !fresh ? `The write is confirmed, yet the ${r} cop${r > 1 ? 'ies' : 'y'} asked still hold v1. R + W = ${r + w} is not more than ${n}, so the sets can miss each other.`
       : overlap ? `R + W = ${r + w} is more than ${n}, so at least one copy asked has the confirmed write.` : `All copies asked happen to have v2 by now. R + W = ${r + w} does not promise this earlier.`,
      cost: `A write waits for ${w} cop${w > 1 ? 'ies' : 'y'} and a read for ${r}. Writes survive ${n - w} copies down, reads ${n - r}.`,
      fix: !canW || !canR ? 'Lower that quorum or bring copies back. Lower quorums trade freshness for availability.' : !overlap
        ? `For fresh reads choose R + W above ${n}, for example ${Math.floor(n / 2) + 1} and ${Math.floor(n / 2) + 1}.` : w === n || r === n
        ? 'One slow or dead copy now blocks that operation. A majority for both is usually better.' : 'A good balance: fresh confirmed writes and room for a failed copy.' };
    } },
   tradeoffs: [TO('W = 1, R = 1', 'Fastest and stays available.', 'Reads can be old.'), TO('Majority for both', 'Confirmed writes are seen, and a minority of copies may fail.', 'Each request waits for more copies.'),
     TO('W = N, R = 1', 'Very cheap reads.', 'One dead copy stops all writes.')],
   fixes: [FX('users see old data after a confirmed write', 'raise R or W until R + W is more than N'), FX('copies stay different after an outage', 'use read repair and background comparison')],
   quiz: [Q('sd-eventual-consistency-q1', 'choose', 'N = 5. You want reads to see confirmed writes and to survive 2 copies down for both. What do you choose?', ['W = 5, R = 1', 'W = 2, R = 2', 'W = 3, R = 3',
     'W = 1, R = 5'], 2, '3 + 3 is more than 5 and each needs only 3 live copies. 2 + 2 does not overlap.'),
    EST('sd-eventual-consistency-q2', 'A write waits for 2 of 3 copies. Their reply times are 3 ms, 8 ms and 200 ms. About how long does the write wait?', 8, 1.3, 'ms',
      'It waits for the second fastest reply: 8 ms. The slow copy matters only when W is 3.'),
    Q('sd-eventual-consistency-q3', 'tradeoff', 'What does eventual consistency promise?', ['If writes stop, all copies converge to the same value', 'Every read returns the newest value',
      'Copies agree within one second', 'No write is ever lost'], 0, 'It gives no time bound and says nothing about which value a read sees meanwhile.')] }),

  L('sd-cdn', 'cdn', 'hld-cdn', 'CDN: content close to users', 1, 7, {
   idea: 'A CDN keeps copies at edge locations near users. It cuts distance and origin load, and you must plan how new versions replace old ones.',
   ask: 'You deploy a new app.js with the same file name. What do users get?',
   points: [P('Distance', 'A far server costs a long round trip on every request.'), P('Edge hits', 'A hit is answered nearby. A miss goes to the origin and is then kept.'), P('Purge',
     'You can ask the CDN to drop a file. Browser caches are not reached.'), P('Versioned names', 'A new name per version lets files be cached for a long time and never be stale.')],
   sim: { try: 'Turn the CDN on for a far user. Then ship a new version in each way.',
    controls: [C('where', 'User location', 'far', [['near', 'Near origin'], ['far', 'Other continent']]), T('cdn', 'Use a CDN', false), R('ttl', 'Cache TTL', 10, 3600, 10, 300, 's'), C('deploy', 'New version', 'none',
      [['none', 'No deploy'], ['same', 'Same file names'], ['purge', 'Same names + purge'], ['hash', 'New hashed names']]), R('rps', 'Requests', 500, 10000, 500, 4000, 'req/s')],
    live: false,
    // Round trip: origin 20 ms near or 250 ms far, edge 15 ms. Edge hit rate = x / (1 + x), x = requests × TTL / 20,000. A purge empties the edge; hashed names make 10% of requests miss just after a deploy. Origin does
    // 2000 req/s.
    run(c) {
     const far = c.where === 'far', rtt = far ? 250 : 20, x = c.rps * c.ttl / 20000, base = x / (1 + x);
     const hit = !c.cdn ? 0 : c.deploy === 'purge' ? 0 : c.deploy === 'hash' ? base * 0.9 : base, origin = c.rps * (1 - hit), u = origin / 2000;
     const serve = wait(5, u), latency = c.cdn ? 15 + (1 - hit) * (rtt + serve) : rtt + serve, stale = c.deploy === 'same';
     return { nodes: [N('user', 'client', 'Users', 14, 14, { sub: far ? 'far away' : 'nearby' }), N('edge', 'cdn', 'Edge', 40, 46, { sub: c.cdn ? pct(hit) + ' hits' : 'off', state: !c.cdn ? 'down' : c.deploy === 'purge'
       ? 'new' : stale ? 'hot' : 'ok' }), N('origin', 'server', 'Origin', 80, 80, { sub: num(origin) + ' req/s', load: load(u), state: heat(u) })],
      edges: c.cdn ? [E('user', 'edge', { label: '15 ms', flow: load(c.rps / 10000) }), E('edge', 'origin', { label: rtt + ' ms', flow: load(origin / c.rps), state: heat(u) })] : [E('user', 'origin',
        { label: rtt + ' ms', flow: load(c.rps / 10000), state: heat(u) })],
      metrics: [M('typical latency', ms(latency), latency > 150 ? 'hot' : 'ok'), M('origin load', num(origin) + '/s', origin > 2000 ? 'down' : heat(u)), M('edge hit rate', pct(hit), c.cdn && hit < 0.5 ? 'hot' : 'ok'),
        M('old files served', stale ? 'up to ' + c.ttl + ' s' : 'none', stale ? 'hot' : 'ok')],
      why: stale ? `The files changed but their names did not, so ${c.cdn ? 'the edge and browsers' : 'browsers'} keep serving the old copy until the ${c.ttl} s TTL ends.`
       : c.deploy === 'purge' ? (c.cdn ? `The purge emptied the edge, so for a moment all ${num(c.rps)} req/s go to the origin. Browsers may still hold old copies.`
         : 'There is no edge to purge, and a purge cannot reach browser caches. Old copies can remain.')
       : !c.cdn ? `Every request travels ${rtt} ms of round trip and lands on the origin, which takes ${num(origin)} req/s.`
       : c.deploy === 'hash' ? `Only files with new names miss, about a tenth here. The page asks for the new names, so no old code is mixed in.`
       : `${pct(hit)} of requests are served about 15 ms away. Only ${num(origin)} req/s reach the origin.`,
      cost: (c.cdn ? 'You pay for CDN traffic and must get cache headers right; a wrong header can cache private pages.' : 'No extra service, but far users are slow and the origin carries all traffic.') + (c.ttl >= 1800
        ? ' A long TTL makes mistakes last longer.' : ''),
      fix: stale || c.deploy === 'purge' ? 'Put a content hash in file names, cache them for long, and keep the HTML TTL short.' : u >= 0.85 ? 'The origin is at its limit: use a CDN, a longer TTL or a shield layer.'
        : !c.cdn && far ? 'Serve static files from a CDN.' : c.cdn && hit < 0.8 ? 'Raise the TTL and remove needless query strings and cookies from the cache key.' : 'Fine as it is.' };
    } },
   tradeoffs: [TO('Long TTL', 'High hit rate and low origin load.', 'Old content stays unless the name changes.'), TO('Purge on deploy', 'Keeps stable URLs.', 'A burst of misses, and browser copies stay.'),
     TO('Hashed file names', 'No purge and no mixed versions.', 'The build must rewrite references, and old files must stay for old pages.')],
   fixes: [FX('users see a half-updated site', 'version file names and publish assets before the HTML'), FX('the origin is flooded after a purge', 'purge only what changed and add a shield layer')],
   quiz: [EST('sd-cdn-q1', 'A site serves 30,000 requests per second with a 98% CDN hit rate. How many requests per second reach the origin?', 600, 1.2, 'requests per second',
     '2% of 30,000 is 600. A purge would send up to 30,000 for a moment.'),
    Q('sd-cdn-q2', 'choose', 'Which caching rule suits a file named app.9f3c1a.js?', ['no-store', 'Cache for a very long time as immutable', 'Cache for 5 seconds', 'Purge it every hour'], 1,
      'Its content never changes, because new content gets a new name.'),
    Q('sd-cdn-q3', 'bug', 'An account page is sent with Cache-Control: public, max-age=600. What is the risk?', ['The page loads slowly', 'The CDN refuses it', 'One user may be shown another user’s page',
      'The TLS certificate expires'], 2, 'Public allows shared caches to store it. Use private or no-store for personal pages.')] }),

  L('sd-sagas', 'distributed-transactions', 'hld-sagas', 'Sagas and two-phase commit', 3, 9, {
   idea: 'One business action can span several databases. Two-phase commit makes them decide together but can block; a saga commits each step and undoes with new actions.',
   ask: 'Payment succeeded, then stock reservation failed. The payment is already committed. What now?',
   points: [P('Two phases', 'A coordinator asks all to prepare, then tells all to commit or abort.'), P('Blocking', 'A prepared participant cannot decide alone. It holds locks until the coordinator returns.'), P('Saga',
     'A chain of local transactions. A failure runs compensations in reverse.'), P('Not isolated', 'Others can see a saga half done. Plan for states such as pending.')],
   sim: { try: 'Fail the shipping step in both modes. Then crash the coordinator.',
    controls: [C('mode', 'Protocol', 'saga', [['2pc', 'Two-phase commit'], ['saga', 'Saga']]), C('fail', 'What fails', 'none', [['none', 'Nothing'], ['pay', 'Payment'], ['stock', 'Stock'], ['ship', 'Shipping'],
      ['crash', 'Coordinator dies']]), R('down', 'Coordinator down for', 5, 60, 5, 20, 's'), R('rate', 'Orders', 10, 200, 10, 50, '/s')],
    live: false,
    // Steps run Payment, then Stock, then Shipping. The coordinator dies after Payment and Stock have done their part. Each order holds one stock lock while prepared, so blocked orders = orders per second × seconds
    // down.
    run(c) {
     const two = c.mode === '2pc', at = { pay: 0, stock: 1, ship: 2 }[c.fail], crash = c.fail === 'crash', stuck = c.rate * c.down;
     const names = ['Payment', 'Stock', 'Shipping'], ids = ['pay', 'stock', 'ship'];
     const status = names.map((_, i) => crash ? (two ? 'prepared' : i < 2 ? 'committed' : 'not started') : at === undefined ? 'committed' : two ? 'aborted' : i < at ? 'undone' : i === at ? 'failed' : 'not started');
     const undo = !two && at !== undefined ? at : 0;
     return { nodes: [N('co', 'service', two ? 'Coordinator' : 'Orchestrator', 50, 12, { sub: crash ? 'down ' + c.down + ' s' : at === undefined ? 'done' : two ? 'abort' : 'compensating', state: crash ? 'down' : 'ok' }),
       ...names.map((name, i) => N(ids[i], 'service', name, 18 + 32 * i, 62, { sub: status[i], state: status[i] === 'failed' ? 'down' : status[i] === 'prepared' && crash ? 'hot' : status[i] === 'undone' ? 'new'
         : 'ok' }))],
      edges: ids.map((id, i) => E('co', id, { state: crash ? 'down' : status[i] === 'failed' ? 'hot' : 'ok', label: status[i] === 'undone' ? 'undo' : '', flow: status[i] === 'not started' ? 0 : 0.5 })),
      rows: [{ label: 'log', cells: two ? ['prepare', ...(crash ? ['votes yes', '?'] : at === undefined ? ['votes yes', 'commit'] : ['a no vote', 'abort'])] : ['pay', 'stock', 'ship'].slice(0, crash ? 2
        : at === undefined ? 3 : at + 1).concat(['undo stock', 'refund'].slice(2 - undo)) }],
      metrics: [M('orders holding locks', (two && crash ? num(stuck) : 'no') + ' orders', two && crash ? 'down' : 'ok'), M('compensations', undo + ' run', undo ? 'hot' : 'ok'), M('outcome', crash ? 'unfinished'
        : at === undefined ? 'order placed' : 'order cancelled', crash ? 'hot' : 'ok')],
      why: crash ? (two ? `All voted yes and then the coordinator died. None may commit or abort alone, so for ${c.down} s about ${num(stuck)} orders hold their locks.`
         : `Payment and stock are committed and shipping has not started. The order stays pending for ${c.down} s, then the orchestrator reads its log and continues.`)
       : at === undefined ? `All three steps succeeded${two ? ': each prepared, then all committed' : ', each committing on its own'}.`
       : two ? `${names[at]} voted no, so the coordinator told everyone to abort. Nothing became visible.` : at === 0 ? 'The first step failed, so nothing was committed and nothing needs undoing.'
         : `${names[at]} failed after ${at} committed step${at > 1 ? 's' : ''}. The saga runs ${at} compensation${at > 1 ? 's' : ''} in reverse order.`,
      cost: two ? `Locks are held across network round trips, and at ${c.rate} orders/s a dead coordinator stalls them. Every participant must support prepare.`
        : 'Each step needs a compensating action, and others can see the half-done order. A refund is a new record, not an erased charge.',
      fix: two && crash ? 'Replicate the coordinator’s log with consensus, or use a saga across services.' : crash ? 'Save saga state durably and make every step idempotent, because it may run again.' : undo
        ? 'Make compensations idempotent and retry them until they succeed. Put hard-to-undo steps last.' : at !== undefined ? 'The order is cleanly cancelled. Tell the user why.'
        : 'Happy path. Now test each step failing.' };
    } },
   tradeoffs: [TO('Two-phase commit', 'All or nothing, with no half-done state visible to other transactions.', 'Blocking on coordinator failure and long-held locks.'), TO('Saga with an orchestrator',
     'The flow is in one place and easy to follow.', 'One more service that must be reliable.'), TO('Saga by events (choreography)', 'No central controller.', 'The flow is hidden across services and hard to debug.')],
   fixes: [FX('an event is lost after the database commit', 'write the event to an outbox table in the same transaction and publish from there'), FX('a compensation fails',
     'retry with backoff and alert a person if it still fails')],
   quiz: [Q('sd-sagas-q1', 'choose', 'Which step should come last in an order saga?', ['Reserving stock', 'Creating the pending order', 'Checking the address', 'Sending the parcel, which cannot be undone'], 3,
     'Put irreversible steps after everything that can still fail, so you never need to undo them.'),
    Q('sd-sagas-q2', 'bottleneck', 'Under two-phase commit, rows stay locked for minutes and queries pile up. What is the likely cause?', ['A missing index', 'The coordinator failed after participants prepared',
      'Too many replicas', 'The cache is cold'], 1, 'Prepared participants wait for the decision and keep their locks.'),
    OWN('sd-sagas-q3', 'Why is a compensation not the same as a rollback?',
      'The step already committed and others may have seen or acted on it. Compensation is a new action, such as a refund, that moves the business to an acceptable state; it can itself fail and must be retried.',
      'A rollback makes it as if nothing happened. A saga cannot promise that.')] }),

  L('sd-capacity-and-failure', 'capacity-estimation', 'hld-estimation', 'Capacity and failure: plan for the bad day', 2, 10, {
   idea: 'Turn daily users into requests per second, storage and servers. Then check what happens when a zone is lost and clients retry.',
   ask: 'Servers run at 60% across three zones. One zone is lost and clients retry three times at once. Does the system recover?',
   points: [P('Rough numbers', 'A day has about 100,000 seconds. Peak is often several times the average.'), P('Headroom', 'With three zones, losing one raises the load on the others by half.'), P('Retry storm',
     'Immediate retries multiply traffic exactly when capacity is lowest.'), P('Back off', 'Wait longer after each failure, add jitter, and cap how many retries the system allows.')],
   sim: { try: 'Lose a zone with immediate retries. Then try backoff and spare capacity.',
    controls: [C('dau', 'Daily users', '10000000', [['100000', '100 thousand'], ['1000000', '1 million'], ['10000000', '10 million'], ['100000000', '100 million']]), R('actions', 'Requests per user a day', 20, 200, 20,
      100), T('zone', 'Lose a zone', false), C('retry', 'Client retries', 'now', [['none', 'None'], ['now', '3, at once'], ['backoff', 'Backoff + budget']]), T('spare', 'Size for a lost zone', false)],
    live: false,
    // Average QPS = users × requests / 86,400; peak = 3 × average; 10% are writes of 1 KB, kept a year in 3 copies. A server does 1000 req/s, sized at 75% of peak, or 50% to survive a zone. Refused share f causes
    // retries f + f² + f³ at once, or at most 10% with a budget.
    run(c) {
     const avg = +c.dau * c.actions / 86400, peak = 3 * avg, target = c.spare ? 500 : 750, servers = 3 * Math.max(1, Math.ceil(peak / target / 3)), per = servers / 3, cap = (c.zone ? 2 : 3) * per * 1000;
     const grow = f => c.retry === 'now' ? 1 + f + f * f + f * f * f : c.retry === 'backoff' ? 1 + Math.min(0.1, f) : 1; let offered = peak;
     for (let i = 0; i < 40; i++) offered = peak * grow(Math.max(0, 1 - cap / offered));
     const u = offered / cap, failed = Math.max(0, 1 - cap / offered), tb = +c.dau * c.actions * 0.1 * 1000 * 365 * 3 / 1e12;
     const zone = i => N('z' + i, 'server', 'Zone ' + (i + 1), 18 + 32 * i, 56, { sub: c.zone && i === 2 ? 'lost' : num(per) + ' server' + (per > 1 ? 's' : ''), load: c.zone && i === 2 ? 0 : load(u), state: c.zone
       && i === 2 ? 'down' : heat(u) });
     return { nodes: [N('users', 'client', 'Users', 25, 8, { sub: num(offered) + ' req/s' }), N('lb', 'lb', 'Balancer', 70, 20), zone(0), zone(1), zone(2), N('db', 'db', 'Storage', 50, 88, { sub: tb >= 10
       ? num(tb) + ' TB a year' : tb.toFixed(1) + ' TB a year' })],
      edges: [E('users', 'lb', { flow: load(u), state: heat(u) }), ...[0, 1, 2].map(i => E('lb', 'z' + i, { flow: c.zone && i === 2 ? 0 : load(u), state: c.zone && i === 2 ? 'down' : heat(u) })), E('z1', 'db',
        { flow: 0.3 })],
      metrics: [M('peak QPS', num(peak)), M('servers', servers + ' total'), M('server use', pct(Math.min(1, u)), heat(u)), M('requests failing', pct(failed), failed ? 'down' : 'ok')],
      why: failed && c.retry === 'now' ? `Demand ${num(peak)} req/s is above the ${num(cap)} left. Instant retries push it to ${num(offered)} req/s, and ${pct(failed)} of attempts fail.`
       : failed ? `Only ${num(cap)} req/s of capacity for ${num(offered)} offered, so ${pct(failed)} of requests are refused${c.retry === 'backoff' ? '. The retry budget keeps extra traffic small' : ''}.`
       : c.zone ? `A zone is gone and the other ${2 * per} servers still cover ${num(peak)} req/s at ${pct(u)}.`
         : `${num(+c.dau)} users × ${c.actions} requests is about ${num(avg)} req/s on average and ${num(peak)} at peak, on ${servers} servers.`,
      cost: c.spare ? `${servers} servers, so that two zones alone can take the peak. A good part of this is idle on a normal day.`
        : `${servers} servers is cheaper, but there is less room when a zone fails or traffic jumps.`,
      fix: failed ? (c.retry === 'now' ? 'Use exponential backoff with jitter and a retry budget, and shed low-priority work.'
        : 'Add capacity: size for the zone you may lose, or autoscale and degrade optional features.') : c.zone ? 'The system survived. Check the database can lose a zone too.' : !c.spare
        ? 'Fine today. Now lose a zone and look again.' : 'Enough headroom. Test it by removing a zone on purpose.' };
    } },
   tradeoffs: [TO('Spare capacity for a lost zone', 'A zone failure is not visible to users.', 'Paying for idle servers every day.'), TO('Autoscaling only', 'Cheaper on quiet days.',
     'New servers take minutes, and quota or the database may not scale.'), TO('Load shedding', 'Important requests keep working under overload.', 'Some users are turned away on purpose.')],
   fixes: [FX('retries keep the system down after the fault is over', 'add backoff, jitter, a retry budget and circuit breakers'), FX('one zone’s loss overloads the rest',
     'run enough that the remaining zones can carry the peak')],
   quiz: [EST('sd-capacity-and-failure-q1', '10 million daily users each make 20 requests a day. What is the average number of requests per second?', 2300, 1.4, 'requests per second',
     '200 million / 86,400 is about 2,300. Peak may be 5,000 to 10,000, so do not size for the average.'),
    EST('sd-capacity-and-failure-q2', '5 million new photos a day, 2 MB each, 3 copies. About how many TB are added each day?', 30, 1.25, 'TB',
      '5 million × 2 MB = 10 TB, times 3 copies = 30 TB. Forgetting the copies is the common mistake.'),
    Q('sd-capacity-and-failure-q3', 'bug', 'A gateway, a service and a database client each retry 3 times. How many database calls can one user request cause?', ['9', '12', '64', '4'], 2,
      'Each layer makes up to 4 attempts: 4 × 4 × 4 = 64. Retry at one layer only.')] })
 ];
 if (typeof module !== 'undefined' && module.exports) module.exports = { LESSONS };
 if (typeof window !== 'undefined') (G.AfterhoursFlowLessons ||= []).push(...LESSONS);
})(typeof window === 'undefined' ? globalThis : window);
