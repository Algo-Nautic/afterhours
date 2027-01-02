'use strict';
// System design lessons: real-world exercises (track 'case') and low-level design (track 'lld'). Format: docs/FLOW-CONTENT.md.
(function (G) {
 const N = (id, kind, label, x, y, o) => ({ id, kind, label, x, y, ...o });
 const K = (id, label, x, y, fields, state) => ({ id, kind: 'class', label, x, y, fields, state: state || 'ok' });
 const E = (a, b, o) => ({ a, b, dir: true, ...o });
 const M = (label, value, state) => ({ label, value: String(value), state: state || 'ok' });
 const V = (nodes, edges, metrics, why, cost, fix, rows) => ({ nodes, edges, metrics, why, cost, fix, ...(rows ? { rows } : {}) });
 const range = (id, label, min, max, step, value, unit) => ({ id, label, type: 'range', min, max, step, value, unit: unit || '' });
 const toggle = (id, label, value) => ({ id, label, type: 'toggle', value });
 const choice = (id, label, options, value) => ({ id, label, type: 'choice', options, value });
 const P = (h, p) => ({ h, p }), TR = (choose, gain, cost) => ({ choose, gain, cost }), FX = (when, then) => ({ when, then });
 const Q = (type, q, options, answer, why, code) => ({ type, q, options, answer, why, ...(code ? { code } : {}) });
 const est = (q, answer, unit, why, factor = 2) => ({ type: 'estimate', q, answer, factor, unit, why });
 const explain = (q, model, why) => ({ type: 'explain', q, model, why });
 const num = n => n >= 1e12 ? +(n / 1e12).toFixed(1) + 'T' : n >= 1e9 ? +(n / 1e9).toFixed(1) + 'B' : n >= 1e6 ? +(n / 1e6).toFixed(1) + 'M' : n >= 1e3 ? +(n / 1e3).toFixed(1) + 'k' : String(+n.toFixed(1));
 const count = (n, one, many) => n + ' ' + (n === 1 ? one : many || one + 's');
 const row = (label, cells, marks) => ({ label, cells, marks: marks || {} });
 // Spreads the right answer over the positions. Code output options keep their written order.
 let asked = 0;
 const spread = q => { if (!q.options || q.type === 'output') return q; const n = q.options.length, by = (asked++ % n - q.answer + n) % n;
  return { ...q, options: q.options.map((_, i) => q.options[(i - by + n) % n]), answer: (q.answer + by) % n }; };
 const L = (id, track, title, level, minutes, lab, o) => ({ id, kind: 'design', track, topic: id.replace(/^(case|lld)-/, ''), title, level, minutes, lab, ...o,
  quiz: o.quiz.map((q, i) => ({ id: id + '-q' + (i + 1), ...spread(q) })) });

 const LESSONS = [];

 LESSONS.push(L('case-url-shortener', 'case', 'Design a URL shortener', 1, 7, 'hld-url-shortener', {
  idea: 'Writing a link is rare and reading it is constant. Pick a code long enough to never run out, then serve reads from a cache.',
  ask: 'With letters and digits, how long must a code be to last for years at 100 million new links a day?',
  points: [P('What it does', 'Turn a long address into a short code. Redirect anyone who opens the code. Links expire only if asked.'),
   P('Rough numbers', '100 million new links a day is about 1,200 writes a second. At 100 reads per write, that is about 120,000 reads a second.'),
   P('Core design', 'A stateless API, a key-value store from code to address, and a cache in front of it.'),
   P('The hard part', 'Codes must be unique without one slow lock. Hand each server a block of numbers and write them in base 62.')],
  sim: { try: 'Set code length to 5, then raise the years.',
   controls: [range('len', 'Code length', 5, 8, 1, 7, 'chars'), range('day', 'New links a day', 10, 500, 10, 100, 'million'), range('years', 'Keep links for', 1, 10, 1, 5, 'years'),
    range('hit', 'Cache hit rate', 0, 99, 1, 80, '%')],
   // Model: keys = 62^len; links = day*365*years; writes/s = day/86400; reads = 100x writes; database reads = the cache misses; one database group takes 20k reads/s.
   run(c) {
    const keys = 62 ** c.len, links = c.day * 1e6 * 365 * c.years, used = links / keys, w = c.day * 1e6 / 86400, reads = w * 100, miss = reads * (1 - c.hit / 100), load = miss / 20000;
    const full = used >= 1, tight = used > 0.1, hot = load > 1;
    return V([N('u', 'client', 'Readers', 15, 15, { sub: num(reads) + '/s' }), N('api', 'server', 'API', 50, 15, { sub: num(w) + ' writes/s' }),
     N('keys', 'service', 'Key ranges', 85, 15, { sub: num(keys) + ' codes', state: full ? 'down' : tight ? 'hot' : 'ok' }),
     N('cache', 'cache', 'Cache', 30, 55, { sub: c.hit + '% hits', state: c.hit ? 'ok' : 'down' }), N('db', 'db', 'Link store', 70, 55,
      { sub: num(miss) + ' reads/s', load: Math.min(1, load), state: hot ? 'hot' : 'ok' })],
     [E('u', 'api', { flow: 1 }), E('api', 'keys', { state: full ? 'down' : 'ok' }), E('api', 'cache', { flow: c.hit / 100 }), E('api', 'db', { flow: 1 - c.hit / 100, state: hot ? 'hot' : 'ok' })],
     [M('Key space used', used >= 1 ? 'over 100%' : (used * 100).toFixed(used < 0.001 ? 4 : 1) + '%', full ? 'down' : tight ? 'hot' : 'ok'), M('Links stored', num(links)),
      M('Database reads', num(miss) + '/s', hot ? 'hot' : 'ok')],
     (full ? `${c.len} characters give only ${num(keys)} codes, and you need ${num(links)}. The service runs out of codes.` : tight ?
      `${num(links)} links fill a large part of ${num(keys)} codes. A random code now often collides and must be retried.` : `${num(keys)} codes are plenty for ${num(links)} links.`) +
      (hot ? ` At ${c.hit}% hits the store gets ${num(miss)} reads a second, over its limit.` : ` The cache leaves ${num(miss)} reads a second for the store.`),
     c.len >= 8 ? 'Long codes never run out, but every link is longer to type and store.' :
      `Each extra character multiplies the codes by 62. At ${c.len} characters you keep links short and accept ${num(keys)} as the ceiling.`,
     full ? 'Add one character, or expire old links to free space.' : hot ? 'Raise the cache hit rate. Popular links are few, so a small cache covers most reads. Add read replicas for the rest.' : tight ?
      'Add a character before collisions and range waste start to hurt.' : 'Fine. Keep handing out number ranges so servers never fight over one counter.');
   } },
  tradeoffs: [TR('Counter ranges in base 62', 'No collisions and no lookup before writing.', 'Codes are guessable in order unless you scramble the number.'),
   TR('Random codes', 'Hard to guess and needs no coordinator.', 'Every insert needs a uniqueness check, with more retries as the space fills.'),
   TR('301 permanent redirect', 'Browsers cache it, so your servers see less traffic.', 'You lose click counts and cannot easily change the target. Use 302 to keep both.')],
  fixes: [FX('the store is the bottleneck', 'Cache hot codes and add read replicas.'), FX('one counter limits writes', 'Give each server a block of numbers, for example 10,000 at a time.'),
   FX('a link goes viral', 'Let the CDN or the edge cache answer that redirect.')],
  quiz: [est('100 million new links a day. About how many writes per second?', 1160, 'writes per second', 'A day has 86,400 seconds, and 100M / 86,400 is about 1,160.'),
   Q('choose', 'Many API servers must create unique codes fast. Which is best?', ['Lock one shared counter for each link', 'Lease a range of numbers to each server', 'Take the first 7 characters of the address'], 1,
    'A leased range needs coordination only once per block. Cutting the address gives many duplicates, and one locked counter is slow.'),
   Q('tradeoff', 'You want to count every click. Which redirect?', ['302, so the browser asks you again each time', '301, because it is faster', 'Either one counts the same'], 0,
    'A 301 may be cached by the browser, so later clicks never reach you.')] }));

 LESSONS.push(L('case-whatsapp', 'case', 'Design a chat app like WhatsApp', 2, 8, 'hld-chat', {
  idea: 'Send straight to a connected phone, store for a disconnected one, and let the server number the messages in each chat.',
  ask: 'Ana asks "Lunch?" and Ben replies "Yes". Can Cal see "Yes" first?',
  points: [P('What it does', 'One to one and group chats, delivery ticks, offline delivery, and order that makes sense.'),
   P('Rough numbers', '50 billion messages a day is about 600,000 a second. Each server holds hundreds of thousands of open connections.'),
   P('Core design', 'Phones keep a WebSocket to a gateway. A lookup says which gateway holds each user. An inbox store keeps unsent messages.'),
   P('The hard part', 'Order and duplicates. Number messages per chat on the server and drop repeats by message id.')],
  sim: { try: 'Keep Cal online and compare the three ways to order.', live: true,
   controls: [toggle('online', 'Cal is online', true), choice('order', 'Order by', [['arrival', 'Arrival'], ['clock', 'Phone clocks'], ['seq', 'Chat number']], 'arrival'), toggle('resend', 'Ana loses the ack', false),
    toggle('dedupe', 'Drop repeated ids', true)],
   // Model: Ana sends at tick 1, Ben replies at tick 3. Online, "Lunch?" takes a slow path (arrives tick 6), "Yes" a fast one (tick 4). Ben's clock is slow. A lost ack makes Ana resend at tick 5. Offline Cal reconnects at tick 9.
   run(c, tick) {
    const sent = [{ t: 1, text: 'Lunch?', seq: 1, clock: 60, at: 6 }, { t: 3, text: 'Yes', seq: 2, clock: 10, at: 4 }];
    if (c.resend && !c.dedupe) sent.push({ t: 5, text: 'Lunch?', seq: 3, clock: 60, at: 7 });
    const log = sent.filter(m => m.t <= tick);
    let got = log.filter(m => c.online ? m.at <= tick : tick >= 9);
    got = [...got].sort(c.order === 'seq' ? (a, b) => a.seq - b.seq : c.order === 'clock' ? (a, b) => a.clock - b.clock : c.online ? (a, b) => a.at - b.at : (a, b) => a.t - b.t);
    // By chat number the phone holds message 2 back until message 1 is there.
    if (c.order === 'seq' && got.length && got[0].seq !== 1) got = [];
    const seen = got.map(m => m.text), wrong = seen.indexOf('Yes') >= 0 && (seen.indexOf('Lunch?') < 0 || seen.indexOf('Yes') < seen.indexOf('Lunch?')), dup = seen.filter(s => s === 'Lunch?').length > 1,
     waiting = c.online ? 0 : tick >= 9 ? 0 : log.length;
    const marks = {}; got.forEach((m, i) => { marks[i] = wrong && m.text === 'Yes' ? 'bad' : dup && m.seq === 3 ? 'bad' : 'good'; });
    const why = c.order === 'clock' ? "Ben's phone clock is slow, so sorting by phone time puts the reply before the question." : c.order === 'seq' ?
     'The server numbered each message in this chat, so Cal sorts by number even if the network reorders them.' : c.online ?
     '"Yes" took a faster path than "Lunch?". Showing messages as they arrive puts the reply first for a while or for good.' :
     'Cal is offline, so the server stores messages and sends them later in the order it received them.';
    return V([N('a', 'client', 'Ana', 15, 15), N('b', 'client', 'Ben', 50, 15), N('gw', 'server', 'Chat server', 50, 50, { sub: 'numbers msgs' }),
     N('in', 'db', 'Inbox', 85, 50, { sub: waiting + ' waiting', state: waiting ? 'hot' : 'ok' }), N('c', 'client', 'Cal', 50, 85, { state: c.online || tick >= 9 ? 'ok' : 'down' })],
     [E('a', 'gw', { flow: tick === 1 || c.resend && tick === 5 ? 1 : 0 }), E('b', 'gw', { flow: tick === 3 ? 1 : 0 }), E('gw', 'in', { state: c.online ? 'ok' : 'hot' }),
      E('gw', 'c', { state: c.online || tick >= 9 ? 'ok' : 'down' }), E('in', 'c', { flow: !c.online && tick === 9 ? 1 : 0 })],
     [M('Cal reads', seen.length ? seen.join(', ') : 'nothing yet', wrong ? 'hot' : 'ok'), M('Order', wrong ? 'reply first' : 'makes sense', wrong ? 'hot' : 'ok'),
      M('Duplicates', dup ? 'yes' : 'none', dup ? 'down' : 'ok')],
     why + (c.resend ? c.dedupe ? ' Ana resent after losing the ack, and the server dropped the repeat by its id.' : ' Ana resent after losing the ack, and with no id check "Lunch?" appears twice.' : ''),
     c.order === 'seq' ? 'One chat must be numbered in one place, so a chat is pinned to one partition.' : c.dedupe ? 'Storing seen ids costs memory. It makes resending safe.' :
      'Skipping the id check saves a lookup and lets duplicates through.',
     wrong ? 'Order by a server sequence number per chat.' : dup ? 'Give each message a client id and ignore ids already stored.' : c.online ?
      'Fine now. Keep the number and the id check, since networks will reorder and retry.' : 'Fine. Delete from the inbox only after the phone confirms receipt.',
     [row('Server log', log.map(m => m.text)), row('Cal sees', seen, marks)]);
   } },
  tradeoffs: [TR('WebSocket connections', 'The server can push at once with little overhead.', 'Servers are stateful, so you need a user-to-server lookup and reconnect handling.'),
   TR('Fan out a group message to each inbox', 'Each phone reads only its own inbox.', 'A 500 member group turns one send into 500 writes.'),
   TR('Per chat order only', 'Partitions scale independently.', 'There is no single order across different chats, which users rarely need.')],
  fixes: [FX('one server drops and everyone reconnects at once', 'Reconnect with random backoff.'), FX('messages show out of order', 'Sort by the per chat sequence number and wait briefly to fill gaps.'),
   FX('users see doubles', 'Make sends idempotent with a client message id.')],
  quiz: [est('50 billion messages a day. About how many per second on average?', 580000, 'messages per second', '50e9 / 86,400 is about 580,000. Peak is higher.'),
   Q('choose', 'What should decide message order in a chat?', ['The sender phone clock', 'A sequence number given by the server per chat', 'The time each phone receives it'], 1,
    'Phone clocks drift and networks reorder. One numbering point per chat gives everyone the same order.'),
   explain('The recipient is offline for a day. What happens to a message?',
    'The server stores it in the recipient inbox. On reconnect the phone pulls from its last seen number. The server deletes it after an ack, and may send a push notification meanwhile.',
    'Delivery must not depend on both phones being connected.')] }));

 LESSONS.push(L('case-instagram', 'case', 'Design a photo feed like Instagram', 2, 8, 'hld-instagram', {
  idea: 'Copying a post into every follower feed makes reads fast and celebrity posts very expensive. Mix push and pull.',
  ask: 'Someone with 100 million followers posts. Should you write 100 million feed entries?',
  points: [P('What it does', 'Post photos, follow people, and open a feed of recent posts quickly.'),
   P('Rough numbers', 'Feeds are read far more often than posts are written. The feed should load in well under 200 ms.'),
   P('Core design', 'Photos in object storage behind a CDN. Post data in a database. Feed lists of post ids in a cache.'),
   P('The hard part', 'Fan-out. Push on write for normal accounts, pull on read for very large ones.')],
  sim: { try: 'Pick 100 million followers with fan-out on write.',
   controls: [choice('fol', 'Author followers', [['200', '200'], ['10000', '10k'], ['1000000', '1M'], ['100000000', '100M']], '200'),
    choice('mode', 'Feed built', [['push', 'On write'], ['pull', 'On read'], ['mix', 'Hybrid']], 'push'), range('follows', 'Reader follows', 100, 2000, 100, 500, 'people'),
    range('workers', 'Fan-out workers', 1, 20, 1, 5)],
   // Model: one worker writes 50k feed entries/s. Push read = 10 ms. Pull read = 10 ms + 0.2 ms per followed account. Hybrid pushes under 100k followers and pulls bigger ones (about 5 per reader, 1 ms each).
   run(c) {
    const f = +c.fol, big = f >= 100000, push = c.mode === 'push' || c.mode === 'mix' && !big, writes = push ? f : 1, lag = writes / (c.workers * 50000), read = c.mode === 'pull' ? 10 + c.follows * 0.2 :
     c.mode === 'mix' ? 15 : 10;
    const slow = lag > 10, heavy = read > 100;
    return V([N('a', 'client', 'Author', 15, 12), N('post', 'service', 'Post service', 50, 12), N('db', 'db', 'Posts', 85, 12),
     N('q', 'queue', 'Fan-out', 30, 45, { sub: num(writes) + ' writes', state: slow ? 'hot' : 'ok' }), N('feed', 'cache', 'Feed lists', 70, 45, { sub: push ? 'precomputed' : 'built on read' }),
      N('r', 'client', 'Reader', 70, 82, { sub: read.toFixed(0) + ' ms' })],
     [E('a', 'post'), E('post', 'db'), E('post', 'q', { flow: push ? 1 : 0, state: slow ? 'hot' : 'ok' }), E('q', 'feed', { flow: push ? 1 : 0 }), E('feed', 'r'),
      E('db', 'r', { flow: push ? 0 : 1, state: heavy ? 'hot' : 'ok', label: push ? '' : 'pull' })],
     [M('Writes per post', writes === 1 ? '1 write' : num(writes) + ' writes', slow ? 'hot' : 'ok'), M('Post reaches all', !push ? 'at read time' : lag < 1 ? 'under 1 s' : lag < 120 ? lag.toFixed(0) + ' s' :
      (lag / 60).toFixed(0) + ' min', slow ? 'hot' : 'ok'), M('Feed load', read.toFixed(0) + ' ms', heavy ? 'hot' : 'ok')],
     c.mode === 'pull' ? `Nothing is copied when posting. Each feed open gathers posts from ${num(c.follows)} accounts and sorts them.` : push ?
      `One post becomes ${num(f)} feed writes, done by ${c.workers} workers. Reads just fetch a ready list.` :
      `This author has ${num(f)} followers, so the post is not copied. Readers pull it and merge it with their ready list.`,
     c.mode === 'pull' ? 'Posting is cheap and storage is small. Every read pays, and reads are the common case.' : push ? big ? 'Reads are fast, but one celebrity post floods the queue and delays everyone else.' :
      'Extra storage and writes, including for followers who never open the app.' : 'Two code paths and a merge at read time, in return for bounded writes.',
     slow ? 'Stop pushing for huge accounts and pull their posts at read time. More workers only shorten the delay.' : heavy ? 'Precompute feeds, so a read does not visit every followed account.' : c.mode === 'mix' ?
      'Fine. This keeps both writes and reads bounded.' : 'Fine at this size. Watch what happens as followers or follows grow.');
   } },
  tradeoffs: [TR('Fan-out on write', 'Feed reads are one fast lookup.', 'Write cost grows with follower count.'), TR('Fan-out on read', 'Posting costs one write.', 'Every feed open gathers and ranks many lists.'),
   TR('Hybrid', 'Bounds the worst case on both sides.', 'More moving parts and a threshold to tune.')],
  fixes: [FX('the fan-out queue lags', 'Pull posts from very large accounts instead.'), FX('feed memory is too large', 'Keep only post ids, cap each list, and skip inactive users.'),
   FX('photos load slowly', 'Serve resized images from a CDN.')],
  quiz: [est('A 10 million follower account posts. Workers write 200,000 entries a second. How many seconds to finish?', 50, 'seconds', '10,000,000 / 200,000 = 50 seconds, and other posts wait behind it.'),
   Q('bottleneck', 'Feeds are built on read and each user follows 2,000 accounts. What hurts first?', ['Writing posts', 'Gathering and merging posts at each feed open', 'Storing photos'], 1,
    'Reads are frequent and each now touches thousands of lists. Posting stays one write.'),
   Q('tradeoff', 'Why cache post ids in a feed list instead of whole posts?', ['Edits and deletes happen in one place and memory stays small', 'Ids load photos faster', 'A database cannot store posts'], 0,
    'Copies of whole posts would have to be updated everywhere.')] }));

 LESSONS.push(L('case-youtube', 'case', 'Design video sharing like YouTube', 2, 8, 'hld-youtube', {
  idea: 'Turn each upload into several small-chunk qualities in parallel, then let a CDN carry almost all the viewing.',
  ask: 'What costs more: encoding a video once, or sending it to a million viewers?',
  points: [P('What it does', 'Upload a video, process it, and play it smoothly on fast and slow networks.'),
   P('Rough numbers', 'A 1080p stream is about 5 Mbps. 100,000 viewers at once need about 500 Gbps.'),
   P('Core design', 'Upload to object storage, queue a job, transcode chunks with workers, publish a manifest, serve from a CDN.'),
   P('The hard part', 'Split work so encoding is quick, and keep bytes off your origin.')],
  sim: { try: 'Lower the CDN share with many viewers.',
   controls: [choice('q', 'Qualities', [['1', 'Original only'], ['3', '3 levels'], ['6', '6 levels']], '3'), range('workers', 'Transcode workers', 1, 60, 1, 10),
    range('viewers', 'Viewers at once', 10, 500, 10, 100, 'thousand'), range('cdn', 'Served by CDN', 0, 99, 1, 90, '%')],
   // Model: a 10 minute video in 60 chunks. Encoding all chunks for one level takes 5 worker-minutes per level; original only needs 0.5. Average stream 5 Mbps for original, 3 with levels. Origin limit 100 Gbps.
   run(c) {
    const q = +c.q, work = q === 1 ? 0.5 : q * 5, used = Math.min(c.workers, q === 1 ? 1 : 60 * q), mins = work / used, mbps = q === 1 ? 5 : 3, total = c.viewers * mbps, origin = total * (1 - c.cdn / 100),
     hot = origin > 100, slow = mins > 2;
    return V([N('up', 'client', 'Uploader', 15, 12), N('raw', 'db', 'Raw store', 50, 12), N('job', 'queue', 'Chunk queue', 85, 12),
     N('w', 'worker', 'Transcoders', 80, 46, { sub: c.workers + ' workers', state: slow ? 'hot' : 'ok' }), N('out', 'db', 'Origin', 45, 46,
      { sub: num(origin) + ' Gbps', load: Math.min(1, origin / 100), state: hot ? 'hot' : 'ok' }), N('cdn', 'cdn', 'CDN edges', 45, 80, { sub: c.cdn + '%' }),
      N('v', 'client', 'Viewers', 80, 80, { sub: c.viewers + 'k', state: q === 1 ? 'hot' : 'ok' })],
     [E('up', 'raw'), E('raw', 'job'), E('job', 'w'), E('w', 'out'), E('out', 'cdn', { flow: 1 - c.cdn / 100, state: hot ? 'hot' : 'ok' }), E('cdn', 'v', { flow: c.cdn / 100 })],
     [M('Ready after', mins < 1 ? (mins * 60).toFixed(0) + ' s' : mins.toFixed(1) + ' min', slow ? 'hot' : 'ok'), M('Origin egress', num(origin) + ' Gbps', hot ? 'hot' : 'ok'),
      M('Slow networks', q === 1 ? 'buffering' : q === 3 ? 'can adapt' : 'adapt smoothly', q === 1 ? 'hot' : 'ok')],
     (q === 1 ? 'There is only the original quality, so a weak connection cannot switch down and keeps buffering.' :
      `${q} levels in small chunks let the player switch quality as the network changes. ${c.workers} workers encode chunks side by side.`) +
      (hot ? ` Only ${c.cdn}% comes from the CDN, so the origin must send ${num(origin)} Gbps.` : ` The origin sends ${num(origin)} Gbps.`),
     q === 6 ? 'Six levels fit more devices and use more encoding time and storage.' : q === 3 ? 'Three levels save compute. Some viewers get a worse fit.' :
      'No encoding bill, but viewers pay with stalls and wasted data.',
     hot ? 'Push more traffic to CDN edges and add an origin shield cache.' : q === 1 ? 'Encode lower levels so the player can adapt.' : slow ?
      'Add workers. Chunks are independent. You can also publish a low level first.' : 'Fine. Rare old videos can be encoded to fewer levels to save money.');
   } },
  tradeoffs: [TR('More quality levels', 'Smooth playback on more networks and screens.', 'More compute and storage per video.'),
   TR('Short chunks', 'Fast start, quick quality switching and more parallel encoding.', 'More files and requests.'),
   TR('Encode popular videos better later', 'Saves bandwidth where it matters.', 'Extra pipeline and a second encoding cost.')],
  fixes: [FX('uploads wait a long time', 'Autoscale workers on queue depth.'), FX('the origin is overloaded', 'Raise CDN hit rate and shield the origin.'),
   FX('a worker dies mid job', 'Return that chunk to the queue. Writing the same output twice must be safe.')],
  quiz: [est('200,000 viewers watch at 4 Mbps. About how many Gbps leave the system?', 800, 'Gbps', '200,000 x 4 Mbps = 800,000 Mbps = 800 Gbps.'),
   Q('choose', 'What lets a player change quality during playback?', ['One large file per video', 'Chunks at several bitrates listed in a manifest', 'A faster database'], 1,
    'The player picks the level of each next chunk from the manifest.'),
   Q('bottleneck', 'A new video gets 2 million views in an hour and the CDN share is 40%. What fails first?', ['Origin bandwidth', 'Upload queue', 'Video metadata writes'], 0,
    'Most bytes still come from the origin. The video is uploaded and encoded only once.')] }));

 LESSONS.push(L('case-ticketmaster', 'case', 'Design ticket booking for big shows', 3, 8, 'hld-ticketmaster', {
  idea: 'Two buyers will click the same seat. The database must let exactly one win, without blocking everyone else during payment.',
  ask: 'Both buyers read "free" and then both write. Who owns the seat?',
  points: [P('What it does', 'Browse seats, pick some, pay, and never sell a seat twice.'),
   P('Rough numbers', 'A big sale sends hundreds of thousands of people at a few thousand seats in minutes.'),
   P('Core design', 'Cache the seat map for browsing. Do the booking in a strongly consistent database. Put a waiting room in front.'),
   P('The hard part', 'Payment takes minutes. Hold the seat with an expiry and never keep a database lock that long.')],
  sim: { try: 'Start with no protection and watch buyers A and B.', live: true,
   controls: [choice('m', 'Protection', [['none', 'Read, write'], ['lock', 'Row lock'], ['ver', 'Version'], ['hold', 'Timed hold']], 'none'), toggle('pays', 'Buyer A pays', true),
    range('crowd', 'Buyers on this seat', 2, 500, 2, 2)],
   // Model: A acts at tick 1, B at tick 2. Payment takes until tick 7. A lock or hold by a buyer who leaves ends at tick 9. Version check reserves at tick 3.
   run(c, t) {
    let owner = 'free', a = 'waiting', b = 'waiting', charged = 0, waiting = 0, mark = '';
    if (c.m === 'none') { if (t >= 1) a = 'saw free'; if (t >= 2) b = 'saw free'; if (t >= 3 && c.pays) { a = 'paid'; owner = 'A'; charged++; } else if (t >= 3) a = 'left';
     if (t >= 4) { b = 'paid'; charged++; owner = 'B'; mark = c.pays ? 'bad' : 'good'; } }
    if (c.m === 'lock') { const end = c.pays ? 7 : 9; if (t >= 1) { a = 'has lock'; owner = 'locked A'; } if (t >= 2 && t < end) { b = 'blocked'; waiting = c.crowd - 1; } if (t >= end) { a = c.pays ? 'paid' :
     'timed out'; owner = c.pays ? 'A' : 'B'; b = c.pays ? 'sold out' : 'paid'; charged = 1; mark = 'good'; } }
    if (c.m === 'ver') { if (t >= 1) a = 'read v1'; if (t >= 2) b = 'read v1'; if (t >= 3) { a = 'wrote v2'; owner = 'A v2'; mark = 'on'; } if (t >= 4) b = '0 rows';
     if (t >= 7) { a = c.pays ? 'paid' : 'left'; charged = c.pays ? 1 : 0; mark = c.pays ? 'good' : 'bad'; owner = c.pays ? 'A' : 'stuck A'; } }
    if (c.m === 'hold') { if (t >= 1) { a = 'holds it'; owner = 'held A'; mark = 'on'; } if (t >= 2) b = 'told held';
     if (c.pays && t >= 7) { a = 'paid'; owner = 'A'; charged = 1; mark = 'good'; b = 'sold out'; } if (!c.pays && t >= 9) { a = 'expired'; owner = 'free'; mark = ''; } if (!c.pays && t >= 10) { b = 'holds it';
     owner = 'held B'; mark = 'on'; } if (!c.pays && t >= 12) { b = 'paid'; owner = 'B'; charged = 1; mark = 'good'; } }
    const dbl = charged > 1, stuck = owner === 'stuck A';
    const why = { none: c.pays ? 'Both read "free" before either wrote. Each write succeeds, so two people pay for one seat.' : 'A left before paying, so B got the seat. It was luck, because nothing stops two payers.',
     lock: c.pays ? 'SELECT ... FOR UPDATE makes B wait on the row until A commits. B then sees it is sold.' : 'A walked away while holding the row lock. Everyone waits until the transaction times out.',
     ver: 'The update says "where version is 1". A changes it to 2, so B matches no rows and must pick again.' + (c.pays ? '' : ' A then left, and nothing frees the reservation.'),
     hold: c.pays ? 'One atomic write marks the seat held with an expiry. B is refused at once and no lock stays open.' : 'A never paid. The hold expired by itself, and then B could take the seat.' }[c.m];
    return V([N('a', 'client', 'Buyer A', 20, 12, { sub: a }), N('b', 'client', 'Buyer B', 80, 12, { sub: b, state: dbl ? 'hot' : 'ok' }), N('api', 'server', 'Booking API', 50, 45),
     N('db', 'db', 'Seat table', 50, 80, { sub: 'seat 3: ' + owner, state: dbl || stuck ? 'hot' : 'ok' })],
     [E('a', 'api', { state: 'ok' }), E('b', 'api', { state: b === 'blocked' ? 'hot' : 'ok' }), E('api', 'db', { state: waiting > 50 ? 'hot' : 'ok' })],
     [M('Charged', count(charged, 'buyer'), dbl ? 'down' : 'ok'), M('Seat 3', owner === 'A' || owner === 'B' ? 'sold to ' + owner : owner, dbl || stuck ? 'hot' : 'ok'),
      M('Blocked connections', count(waiting, 'request'), waiting > 50 ? 'down' : waiting ? 'hot' : 'ok')],
     why,
     c.m === 'lock' ? `With ${c.crowd} buyers on the seat, ${c.crowd - 1} requests can each tie up a database connection.` : c.m === 'ver' ?
      `No waiting, but up to ${c.crowd - 1} buyers do work that fails and must retry.` : c.m === 'hold' ? `Refusals are instant for the other ${c.crowd - 1} buyers. A seat can look taken for a while and then return.` :
      `It is the fastest path for ${c.crowd} buyers, and it is wrong.`,
     dbl ? 'Make the check and the write one atomic step.' : stuck ? 'Give every reservation an expiry time.' : c.m === 'lock' ? 'Keep lock transactions short. Use a timed hold around payment instead.' : c.m === 'none' ?
      'Add a hold, a lock or a version check before a real payer races you.' : 'Fine. At confirm time, check again that the hold is still yours.',
     [row('Seats', ['1', '2', '3', '4', '5', '6'], mark ? { 2: mark } : {})]);
   } },
  tradeoffs: [TR('Pessimistic row lock', 'Simple and always correct inside one short transaction.', 'Waiters hold connections, and deadlocks are possible with many seats.'),
   TR('Optimistic version check', 'No locks held while reading.', 'Many retries when everyone wants the same seats.'),
   TR('Timed hold', 'Survives long payments and abandoned carts.', 'Needs expiry handling and a final ownership check.')],
  fixes: [FX('a sale spike floods the database', 'Admit buyers through a virtual waiting room.'), FX('the seat map is read heavily', 'Serve it from a cache that may be a little stale.'),
   FX('a payment lands after the hold expired', 'Refund or reassign. Never overwrite the new owner.')],
  quiz: [Q('bug', 'What is wrong with this booking code?', ['The seat id should be a string', 'Two threads can both pass the check before either saves', 'save() must be called first'], 1,
   'Check then act is not atomic. Use a conditional update such as UPDATE ... WHERE owner IS NULL and check the row count.',
   'Seat s = repo.find(seatId);\nif (s.owner == null) {\n  s.owner = userId;\n  repo.save(s);\n}'),
   Q('choose', 'Payment takes up to 5 minutes. How do you keep the seat?', ['Keep a row lock open for 5 minutes', 'Mark it held with an expiry time', 'Hope nobody else clicks'], 1,
    'A hold is data, not an open transaction, and it frees itself. A long lock exhausts connections.'),
   Q('tradeoff', 'When does optimistic locking work poorly?', ['When conflicts are rare', 'When thousands race for the same row', 'When rows are small'], 1,
    'Most writes then fail and retry. It is best when conflicts are rare.')] }));

 LESSONS.push(L('case-uber', 'case', 'Design ride matching like Uber', 3, 8, 'hld-uber', {
  idea: 'Index drivers by map cell. The cell size and the update rate decide how much work finding a driver takes.',
  ask: 'Would you rather search many tiny cells or a few huge ones?',
  points: [P('What it does', 'Drivers report location. A rider asks and gets a nearby free driver.'),
   P('Rough numbers', '100,000 drivers reporting every 4 seconds is 25,000 writes a second.'),
   P('Core design', 'Keep latest positions in memory, keyed by cell such as geohash or a hex grid. Keep trips in a database.'),
   P('The hard part', 'Writes never stop and search must be quick. Tune cell size and update interval, and assign each driver only once.')],
  sim: { try: 'Switch cells between 0.5 km and 8 km.',
   controls: [choice('cell', 'Cell width', [['0.5', '0.5 km'], ['2', '2 km'], ['8', '8 km']], '2'), range('sec', 'Location every', 1, 30, 1, 4, 's'), range('drivers', 'Drivers in city', 5, 200, 5, 50, 'thousand')],
   // Model: city of 1000 km2, downtown 5 times denser than average. Search radius 2 km covers (ceil(4/cell)+1)^2 square cells. Drivers move 8 m/s; one index node takes 20k writes/s.
   run(c) {
    const w = +c.cell, d = c.drivers * 1000, cells = (Math.ceil(4 / w) + 1) ** 2, per = d / 1000 * w * w, hotCell = per * 5, scan = Math.round(cells * per), ups = d / c.sec, moves = d * 0.008 / w, stale = 8 * c.sec;
    const many = cells > 40, fat = hotCell > 2000, writeHot = ups > 20000, old = stale > 80;
    return V([N('drv', 'client', 'Drivers', 15, 15, { sub: num(ups) + '/s' }), N('loc', 'service', 'Location svc', 50, 15, { state: writeHot ? 'hot' : 'ok' }),
     N('idx', 'cache', 'Cell index', 50, 50, { sub: w + ' km cells', state: fat || writeHot ? 'hot' : 'ok' }), N('m', 'service', 'Matching', 85, 50, { sub: cells + ' cells', state: many || fat ? 'hot' : 'ok' }),
     N('r', 'client', 'Rider', 85, 15), N('t', 'db', 'Trips', 85, 85)],
     [E('drv', 'loc', { state: writeHot ? 'hot' : 'ok' }), E('loc', 'idx', { label: num(moves) + ' moves/s' }), E('r', 'm'), E('m', 'idx', { state: fat || many ? 'hot' : 'ok' }), E('m', 't')],
     [M('Location writes', num(ups) + '/s', writeHot ? 'hot' : 'ok'), M('Drivers checked', num(scan), scan > 1500 ? 'hot' : 'ok'), M('Busiest cell', num(hotCell), fat ? 'hot' : 'ok'),
      M('Position error', stale + ' m', old ? 'hot' : 'ok')],
     `A 2 km search touches ${cells} cells of ${w} km and reads about ${num(scan)} drivers. Reports every ${c.sec} s make ${num(ups)} writes a second, and a position is up to ${stale} m old.`,
     w < 1 ? `Small cells avoid crowding, but searches visit more of them and drivers change cell ${num(moves)} times a second.` : w > 4 ?
      'Big cells mean few lookups, but each returns many far away drivers and downtown cells get crowded.' : 'Medium cells balance lookups against crowding. Dense areas may still need smaller ones.',
     fat ? 'Split dense cells into smaller ones, as a quadtree or finer hex level does.' : writeHot ? 'Shard the index by area, or report less often when the car is still.' : old ?
      'Report more often, at least while a driver is near a pickup.' : many ? 'Use larger cells so a search needs fewer lookups.' : 'Fine. Reserve a driver atomically so two riders cannot get the same car.');
   } },
  tradeoffs: [TR('Small cells', 'Few wasted candidates in dense areas.', 'More cells per search and more cell changes.'),
   TR('Frequent updates', 'Accurate pickup and arrival times.', 'More writes, mobile data and battery use.'),
   TR('Keep positions only in memory', 'Very fast overwrites.', 'A restart loses them until the next report, which is usually acceptable.')],
  fixes: [FX('one downtown cell is hot', 'Subdivide it and spread its shards.'), FX('location writes overwhelm a node', 'Partition by region and batch updates.'),
   FX('two riders get one driver', 'Claim the driver with a compare-and-set before offering the trip.')],
  quiz: [est('60,000 drivers report every 3 seconds. How many writes per second?', 20000, 'writes per second', '60,000 / 3 = 20,000.'),
   Q('choose', 'How do you find drivers near a rider quickly?', ['Compute distance to every driver', 'Look up the rider cell and its neighbours', 'Sort drivers by name'], 1,
    'A spatial index limits the work to nearby cells. Neighbours matter because the rider may stand at an edge.'),
   Q('tradeoff', 'What does halving the update interval cost?', ['Twice the location writes', 'Bigger cells', 'Fewer drivers checked'], 0,
    'Writes equal drivers divided by interval. In return, positions are fresher.')] }));

 LESSONS.push(L('case-scheduler', 'case', 'Design a distributed job scheduler', 3, 8, 'hld-job-scheduler', {
  idea: 'Workers lease jobs instead of taking them forever. A dead worker loses the lease, so jobs run at least once and must be safe to repeat.',
  ask: 'A worker sends the email and dies before saying "done". What happens next?',
  points: [P('What it does', 'Run jobs at a set time or repeatedly, and do not lose any when machines fail.'),
   P('Rough numbers', 'Millions of jobs a day is tens to hundreds a second, with sharp peaks on the hour.'),
   P('Core design', 'A job table indexed by run time, a dispatcher that queues due jobs, and workers that lease them.'),
   P('The hard part', 'You cannot tell a dead worker from a slow one. Use leases, heartbeats and idempotent jobs.')],
  sim: { try: 'Turn on the crash and watch who sends the email.', live: true,
   controls: [toggle('crash', 'Worker A crashes', false), choice('lease', 'Lease length', [['2', 'Short'], ['5', 'Medium'], ['7', 'Long']], '5'), toggle('beat', 'Heartbeats', true),
    toggle('idem', 'Job is idempotent', false)],
   // Model: A leases at tick 1, sends the email at tick 3, finishes at tick 5. A crash is at tick 4. Heartbeats renew the lease every tick. When the lease expires B takes over and needs 4 ticks.
   run(c, t) {
    const len = +c.lease, aDone = !c.crash, lastBeat = c.beat ? 3 : 1, exp = lastBeat + len, steal = c.crash ? exp : !c.beat && exp < 5 ? exp : 0, bRuns = steal && t >= steal, bDone = steal && t >= steal + 4;
    const aSent = t >= 3, mails = (aSent ? 1 : 0) + (steal && t >= steal + 2 && !c.idem ? 1 : 0), done = aDone && t >= 5 || bDone;
    const a = c.crash && t >= 4 ? 'dead' : aDone && t >= 5 ? 'finished' : t >= 1 ? 'running' : 'idle', b = bDone ? 'finished' : bRuns ? 'running' : 'idle';
    const dbl = mails > 1, gap = c.crash && t >= 4 && t < exp;
    return V([N('db', 'db', 'Job table', 15, 15, { sub: done ? 'done' : t >= 1 ? 'leased' : 'due' }), N('d', 'service', 'Dispatcher', 50, 15), N('q', 'queue', 'Ready queue', 85, 15),
     N('a', 'worker', 'Worker A', 30, 55, { sub: a, state: a === 'dead' ? 'down' : 'ok' }), N('b', 'worker', 'Worker B', 70, 55, { sub: b, state: bRuns ? 'new' : 'ok' }),
     N('m', 'service', 'Email API', 50, 88, { sub: mails + ' sent', state: dbl ? 'hot' : 'ok' })],
     [E('db', 'd'), E('d', 'q'), E('q', 'a', { state: a === 'dead' ? 'down' : 'ok' }), E('q', 'b', { flow: bRuns ? 1 : 0 }), E('a', 'm', { flow: aSent && t < 4 ? 1 : 0 }), E('b', 'm', { flow: bRuns ? 1 : 0 })],
     [M('Emails received', count(mails, 'email'), dbl ? 'hot' : 'ok'), M('Job', done ? 'done' : gap ? 'stalled' : 'in progress', gap ? 'hot' : 'ok'),
      M('Takeover at', steal ? 'tick ' + steal : 'not needed', steal && steal > 8 ? 'hot' : 'ok')],
     c.crash ? `A died after sending and before marking done. The lease ends at tick ${exp}, then B runs the whole job again.` +
      (c.idem ? ' The email API saw the same job key and did not send twice.' : ' Nothing recognises the repeat, so the email goes out twice.') : steal ?
      'Without heartbeats the short lease ended while A was still working, so B started the same job.' + (c.idem ? ' The job key blocked the second email.' : ' The user got two emails.') : c.beat ?
      'A renews its lease while working, then marks the job done. Nobody else touches it.' : 'The lease is longer than the job, so A finished in time even without heartbeats.',
     len === 2 ? 'A short lease recovers fast but can fire while a worker is only slow.' : len === 7 ? 'A long lease rarely fires early, but a dead worker stalls the job longer.' :
      'A medium lease balances recovery time against false takeovers.',
     dbl ? 'Send a job id as an idempotency key, or record the effect and check it first.' : gap ? 'Wait for expiry, or shorten the lease and keep heartbeats.' : !c.beat && !steal ?
      'Add heartbeats, so long jobs do not depend on guessing the lease.' : 'Fine. You get at-least-once execution, and repeats are harmless only if the job is idempotent.');
   } },
  tradeoffs: [TR('At-least-once', 'No job is lost when a worker dies.', 'Jobs may run twice.'), TR('At-most-once', 'Never repeats an effect.', 'A crash silently skips the job.'),
   TR('Short lease with heartbeat', 'Quick recovery for long jobs.', 'More writes, and a long pause can still cause a second run.')],
  fixes: [FX('jobs run twice', 'Make them idempotent with a stable run id.'), FX('everything is due at midnight', 'Add random jitter and scale workers on queue depth.'),
   FX('one job always fails', 'Retry with backoff, then move it to a dead letter queue.')],
  quiz: [Q('choose', 'A worker may crash mid job. What gets the job finished?', ['Delete the job when it is taken', 'A lease that expires unless renewed', 'One worker with a bigger machine'], 1,
   'Expiry hands the job to another worker. Deleting on take loses it when the worker dies.'),
   Q('bug', 'Why can this job be lost?', ['The job is removed before the work succeeds', 'The loop never sleeps', 'run() should be static'], 0, 'A crash inside run() leaves no record. Acknowledge only after success.',
    'Job j = queue.poll();\nstore.delete(j.id);\nj.run();'),
   explain('Why is exactly-once execution so hard here?',
    'A worker can do the effect and die before recording it. The scheduler cannot know which happened, so it retries. Exactly-once effects come from at-least-once delivery plus idempotency.',
    'The gap between doing and recording cannot be closed across two systems without their cooperation.')] }));

 LESSONS.push(L('case-payments', 'case', 'Design a payment system', 3, 9, 'hld-payments', {
  idea: 'A lost reply does not mean a failed charge. Retry with the same idempotency key, and reconcile with the bank.',
  ask: 'Your request to charge times out. Was the card charged?',
  points: [P('What it does', 'Charge a customer once, record it, and always know the true status.'),
   P('Rough numbers', '1 million payments a day is only about 12 a second. Correctness matters more than speed.'),
   P('Core design', 'API, a ledger that only appends, a payment provider, and a job that compares both sides.'),
   P('The hard part', 'The network can lose the reply after money moved. Save a pending record first, use one key per payment, and verify.')],
  sim: { try: 'Lose the reply with the idempotency key off.', live: true,
   controls: [choice('fail', 'Network', [['ok', 'Works'], ['reply', 'Reply lost'], ['req', 'Request lost']], 'ok'), toggle('key', 'Idempotency key', true), toggle('retry', 'Client retries', true),
    toggle('recon', 'Reconciliation', false)],
   // Model: send at tick 1, bank answers at tick 2, retry at tick 5 after a timeout, reconciliation at tick 10 compares the bank list with the ledger.
   run(c, t) {
    const lostR = c.fail === 'reply', lostQ = c.fail === 'req'; let bank = 0, ledger = 'none';
    if (t >= 1) ledger = 'PENDING';
    if (t >= 2 && !lostQ) { bank = 1; if (!lostR) ledger = 'PAID'; }
    if (t >= 5 && c.retry && c.fail !== 'ok') { bank = lostQ ? 1 : c.key ? 1 : 2; ledger = 'PAID'; }
    let fixed = '';
    if (t >= 10 && c.recon) { if (bank === 2) { bank = 1; fixed = 'refunded extra'; } else if (bank === 1 && ledger === 'PENDING') { ledger = 'PAID'; fixed = 'marked paid'; } else if (!bank &&
     ledger === 'PENDING') { ledger = 'FAILED'; fixed = 'marked failed'; } else fixed = 'all match'; }
    const dbl = bank > 1, unknown = t >= 3 && ledger === 'PENDING';
    return V([N('c', 'client', 'Customer', 15, 20), N('api', 'server', 'Payment API', 50, 20, { sub: c.key ? 'checks key' : 'no key' }),
     N('bank', 'service', 'Bank', 85, 20, { sub: bank + ' charge' + (bank === 1 ? '' : 's'), state: dbl ? 'hot' : 'ok' }), N('l', 'db', 'Ledger', 50, 60, { sub: ledger, state: unknown ? 'hot' : 'ok' }),
     N('r', 'worker', 'Reconciler', 85, 60, { sub: fixed || (c.recon ? 'waiting' : 'off'), state: c.recon ? 'ok' : 'down' })],
     [E('c', 'api', { flow: t === 1 || c.retry && c.fail !== 'ok' && t === 5 ? 1 : 0 }), E('api', 'bank', { state: lostQ && t < 5 ? 'down' : lostR && t >= 2 && t < 5 ? 'hot' : 'ok', label: lostQ && t >= 1 && t < 5 ?
      'lost' : lostR && t >= 2 && t < 5 ? 'no reply' : '' }), E('api', 'l'), E('r', 'l', { state: c.recon ? 'ok' : 'down' }), E('r', 'bank', { state: c.recon ? 'ok' : 'down' })],
     [M('Times charged', count(bank, 'time'), dbl ? 'down' : 'ok'), M('Ledger', ledger, unknown ? 'hot' : 'ok'), M('Books match', bank > 1 ? 'no' : (bank === 1) === (ledger === 'PAID') ? 'yes' : 'no', bank > 1 ||
      (bank === 1) !== (ledger === 'PAID') ? 'hot' : 'ok')],
     (c.fail === 'ok' ? 'The charge and its reply both arrive, so the ledger moves from PENDING to PAID.' : lostQ ? c.retry ? 'The request never reached the bank, so the retry makes the only charge.' :
      'The request never reached the bank, and nobody retried. The ledger stays PENDING.' : c.retry ? c.key ? 'The bank charged but the reply was lost. The retry carries the same key, so the first result is returned.' :
      'The bank charged but the reply was lost. The retry looks new, so the customer is charged again.' : 'The bank charged but the reply was lost. Nobody retried, so your ledger does not know.') +
      (fixed && fixed !== 'all match' ? ' Reconciliation then ' + fixed + '.' : ''),
     c.key ? 'The key and result must be stored durably, and the same key with a different amount must be rejected.' : 'No key storage to run, but every retry risks a second charge.',
     bank > 1 ? 'Use one idempotency key for all retries, and refund the extra charge.' : unknown ? c.recon ? 'Wait for reconciliation, or ask the bank for the status now.' :
      'Never guess. Query the provider, or run reconciliation.' : c.key ? c.recon ? 'Fine. The key prevents repeats and reconciliation catches the rest.' :
      'Good now. Still reconcile, because bugs and late events happen.' : 'It worked this time. Add a key before the network fails.');
   } },
  tradeoffs: [TR('Idempotency key', 'Retries are safe.', 'A key store and rules for reused keys.'), TR('Append only ledger', 'Full history, and mistakes are fixed by new entries.', 'Balances must be derived or cached.'),
   TR('Reconciliation job', 'Finds mismatches no request path can.', 'Problems are found later, not at once.')],
  fixes: [FX('a provider call times out', 'Keep the payment pending and check status before deciding.'), FX('webhooks arrive twice or out of order', 'Deduplicate by event id and allow only legal state changes.'),
   FX('the database and the event stream disagree', 'Write events to an outbox table in the same transaction.')],
  quiz: [Q('choose', 'The charge call timed out. What is safe?', ['Mark it failed', 'Retry with a new key', 'Retry or query using the same key'], 2,
   'A timeout means unknown. A new key can charge twice, and marking failed can hide a real charge.'),
   Q('bug', 'What breaks idempotency here?', ['A new key is made on every attempt', 'There are too few attempts', 'The amount is a long'], 0, 'Create the key once, outside the loop, and reuse it.',
    'for (int i = 0; i < 3; i++) {\n  String key = UUID.randomUUID().toString();\n  if (bank.charge(key, cents)) break;\n}'),
   explain('Why is reconciliation still needed with idempotency keys?',
    'Clients may stop retrying, events may be lost and code has bugs. Comparing the provider records with the ledger finds and repairs these differences.',
    'Keys stop repeats. They do not discover unknown outcomes.')] }));

 LESSONS.push(L('case-notifications', 'case', 'Design a notification service', 2, 7, 'hld-notification', {
  idea: 'Queue every message, retry with backoff when a provider fails, and keep urgent messages in their own queue.',
  ask: 'A marketing blast is queued. Where does a login code go?',
  points: [P('What it does', 'Send push, SMS and email reliably, following user preferences.'),
   P('Rough numbers', 'Normal traffic is modest. A campaign can add millions of messages in minutes.'),
   P('Core design', 'API, queues per priority and channel, workers, and outside providers.'),
   P('The hard part', 'Providers fail and throttle. Retry gently, deduplicate, and never let bulk mail delay a code.')],
  sim: { try: 'Turn on the outage, then compare retry styles.', live: true,
   controls: [toggle('out', 'Provider outage', false), choice('retry', 'Retries', [['none', 'None'], ['now', 'Immediate'], ['back', 'Backoff']], 'back'), toggle('prio', 'Priority queues', false),
    range('burst', 'Campaign size', 0, 100, 10, 60, 'thousand')],
   // Model: provider sends 20k messages per tick. 1k login codes arrive each tick for 10 ticks; the campaign arrives at tick 1. Outage is ticks 2 to 6. Immediate retries send 5x and halve capacity at ticks 7 and 8.
   run(c, tick) {
    let otp = 0, bulk = 0, sent = 0, lost = 0, calls = 0, otpLate = 0;
    const end = Math.min(tick, 16);
    for (let t = 1; t <= end; t++) {
     if (t <= 10) otp += 1000; if (t === 1) bulk += c.burst * 1000;
     const down = c.out && t >= 2 && t <= 6; let cap = c.out && c.retry === 'now' && (t === 7 || t === 8) ? 10000 : 20000; calls = 0;
     if (down) { const tried = Math.min(cap, otp + bulk); calls = c.retry === 'now' ? tried * 5 : c.retry === 'back' ? Math.min(1000, tried) : tried;
      if (c.retry === 'none') { const o = c.prio ? Math.min(otp, cap) : Math.min(otp, Math.max(0, cap - bulk)), b = Math.min(bulk, cap - o); otp -= o; bulk -= b; lost += o + b; } }
     else { const o = c.prio ? Math.min(otp, cap) : Math.min(otp, Math.max(0, cap - bulk)), b = Math.min(bulk, cap - o); otp -= o; bulk -= b; sent += o + b; calls = o + b; }
     if (otp > 0) otpLate++;
    }
    const storm = c.out && c.retry === 'now', waiting = otp + bulk, down = c.out && tick >= 2 && tick <= 6;
    return V([N('app', 'client', 'Apps', 15, 15), N('api', 'server', 'Notify API', 50, 15), N('hi', 'queue', c.prio ? 'Urgent queue' : 'One queue', 30, 50,
     { sub: num(c.prio ? otp : waiting), state: otp > 0 ? 'hot' : 'ok' }), N('lo', 'queue', 'Bulk queue', 70, 50, { sub: c.prio ? num(bulk) : 'unused', state: c.prio && bulk > 20000 ? 'hot' : 'ok' }),
     N('w', 'worker', 'Senders', 30, 85), N('p', 'service', 'Provider', 70, 85, { sub: num(calls) + ' calls', state: down ? 'down' : storm && (tick === 7 || tick === 8) ? 'hot' : 'ok' })],
     [E('app', 'api'), E('api', 'hi'), E('api', 'lo', { flow: c.prio ? 1 : 0 }), E('hi', 'w'), E('lo', 'w', { flow: c.prio ? 0.5 : 0 }), E('w', 'p', { state: down ? 'down' : storm && calls > 20000 ? 'hot' : 'ok' })],
     [M('Delivered', num(sent) + ' msgs'), M('Lost', num(lost) + ' msgs', lost ? 'down' : 'ok'), M('Waiting', num(waiting) + ' msgs', waiting > 20000 ? 'hot' : 'ok'),
      M('Codes delayed', count(otpLate, 'tick'), otpLate > 1 ? 'hot' : 'ok')],
     (c.out ? c.retry === 'none' ? 'The provider is down for a while. With no retries, every message tried then is gone.' : storm ?
      'Immediate retries hammer a dead provider, and the flood on recovery gets you throttled.' : 'Messages wait in the queue. Backoff sends only a few probes until the provider returns.' :
      'The provider is healthy, so the queue just drains at its sending rate.') + (c.prio ? ' Login codes skip ahead of the campaign.' : c.burst >= 20 ? ' Login codes sit behind the campaign in the same queue.' :
      ' The campaign is small, so codes barely wait.'),
     c.prio ? 'Separate queues need their own workers and limits, and bulk mail finishes a bit later.' : 'One queue is simple, but urgent and bulk messages share the same delay.',
     lost ? 'Keep failed messages and retry them with backoff and jitter.' : storm ? 'Back off exponentially and add a circuit breaker or a second provider.' : !c.prio && c.burst >= 20 ?
      'Give login codes their own queue and reserved capacity.' : c.out ? 'Fine. Add a backup provider if this wait is too long.' : 'Fine. Deduplicate by message id, because retries can send twice.');
   } },
  tradeoffs: [TR('Exponential backoff with jitter', 'Protects a struggling provider.', 'Delivery resumes a little later.'),
   TR('Failover provider', 'Keeps sending during an outage.', 'Two integrations and possible duplicates at the switch.'), TR('Priority queues', 'Urgent messages stay fast.', 'More queues to size and watch.')],
  fixes: [FX('a provider is down', 'Open a circuit breaker and route to a backup.'), FX('users get the same alert twice', 'Deduplicate with a notification id.'),
   FX('a message keeps failing', 'Move it to a dead letter queue after a retry limit.')],
  quiz: [Q('bug', 'Why does this make an outage worse?', ['It retries at once with no limit or delay', 'It should not use a provider object', 'send() must return a String'], 0,
   'Every worker spins against the failing provider. Add a retry limit and growing, random delays.', 'while (!provider.send(msg)) {\n  // try again\n}'),
   Q('bottleneck', '5 million campaign emails share one queue with login codes. What do users notice?', ['Codes arrive very late', 'Campaign text is cut off', 'The API rejects logins'], 0,
    'Codes wait behind the bulk backlog. Separate queues fix it.'),
   est('Senders handle 5,000 messages a second. How many minutes to send 3 million?', 10, 'minutes', '3,000,000 / 5,000 = 600 seconds, which is 10 minutes.')] }));

 LESSONS.push(L('case-music-streaming', 'case', 'Design music streaming', 2, 7, '', {
  idea: 'A song should start at once. Fetch a small first chunk from a nearby edge and fetch the next song before it is needed.',
  ask: 'What do you wait for between pressing play and hearing sound?',
  points: [P('What it does', 'Search songs, play them instantly, and keep playing without gaps.'),
   P('Rough numbers', 'At 160 kbps a 4 minute song is under 5 MB. A few popular songs get most plays.'),
   P('Core design', 'Audio files in object storage, served by a CDN. A metadata service returns what to fetch.'),
   P('The hard part', 'Start time and stalls. Use small chunks, edge caching and prefetch without wasting data.')],
  sim: { try: 'Use the weak network, then change quality.',
   controls: [choice('net', 'Network', [['20000', 'Fast'], ['2000', 'Average'], ['150', 'Weak']], '2000'), choice('rate', 'Quality', [['96', '96 kbps'], ['160', '160 kbps'], ['320', '320 kbps']], '160'),
    range('chunk', 'First chunk', 1, 10, 1, 4, 's of audio'), range('hit', 'CDN hit rate', 0, 100, 5, 90, '%'), toggle('pre', 'Prefetch next', false)],
   // Model: round trip 40 ms at an edge, 300 ms on a miss. Start = round trip + first chunk size / bandwidth. A prefetched next song starts in 20 ms. Stalls happen when bandwidth is below the bitrate.
   run(c) {
    const bw = +c.net, rate = +c.rate, h = c.hit / 100, dl = c.chunk * rate / bw * 1000, start = h * 40 + (1 - h) * 300 + dl, next = c.pre ? 20 : start, stall = bw < rate, kb = c.chunk * rate / 8, slow = start > 500;
    return V([N('app', 'client', 'Player', 15, 50, { sub: c.pre ? 'next cached' : 'on demand', state: stall ? 'hot' : 'ok' }), N('meta', 'service', 'Catalog', 50, 15),
     N('cdn', 'cdn', 'CDN edge', 50, 50, { sub: c.hit + '% hits', state: c.hit < 50 ? 'hot' : 'ok' }), N('obj', 'db', 'Audio store', 85, 50, { sub: (100 - c.hit) + '% misses', state: c.hit < 50 ? 'hot' : 'ok' })],
     [E('app', 'meta', { label: 'song id' }), E('app', 'cdn', { state: stall ? 'hot' : 'ok' }), E('cdn', 'obj', { flow: 1 - h, state: c.hit < 50 ? 'hot' : 'ok' })],
     [M('First play', start.toFixed(0) + ' ms', slow ? 'hot' : 'ok'), M('Next song', next.toFixed(0) + ' ms', next > 500 ? 'hot' : 'ok'), M('Playback', stall ? 'stalls' : 'smooth', stall ? 'down' : 'ok'),
      M('Prefetch data', c.pre ? kb.toFixed(0) + ' KB' : 'none')],
     `The first ${c.chunk} s is ${kb.toFixed(0)} KB, taking ${dl.toFixed(0)} ms to download, plus the trip to the edge or origin.` +
      (stall ? ` The network is slower than ${rate} kbps, so audio runs out while playing.` : c.pre ? ' The next song is already on the phone.' : ''),
     c.pre ? `If the listener skips elsewhere, ${kb.toFixed(0)} KB was downloaded for nothing.` : c.chunk > 5 ? 'A big first chunk protects against dips and delays the start.' :
      'A small first chunk starts sooner with less buffer against network dips.',
     stall ? 'Drop to a lower bitrate automatically. No cache can fix a pipe that is too narrow.' : slow ? c.hit < 80 ? 'Warm popular songs at the edge to raise the hit rate.' :
      'Use a smaller first chunk or lower quality for the start.' : !c.pre ? 'Prefetch the start of the next queued song for a gapless change.' : 'Fine. Prefetch less on mobile data.');
   } },
  tradeoffs: [TR('Prefetch the next song', 'Near instant, gapless changes.', 'Wasted data and battery on skips.'), TR('Small first chunk', 'Faster start.', 'Less buffer before a network dip.'),
   TR('Higher bitrate', 'Better sound.', 'More bandwidth and more stalls on weak networks.')],
  fixes: [FX('songs start slowly', 'Cache popular audio at the edge.'), FX('playback stalls', 'Adapt the bitrate to measured bandwidth.'), FX('a new album floods the origin', 'Preload it to the CDN before release.')],
  quiz: [est('A 4 minute song at 160 kbps. About how many MB?', 4.8, 'MB', '160 kbps x 240 s = 38,400 kilobits, which is 4,800 KB.', 1.5),
   Q('choose', 'Most plays are of a small set of songs. Where should they live?', ['Only in the origin', 'In CDN edge caches', 'In the metadata database'], 1, 'Popular immutable files cache very well near listeners.'),
   Q('tradeoff', 'Why not prefetch the whole queue?', ['Skips would waste data and storage', 'CDNs forbid it', 'Audio cannot be cached'], 0,
    'Plans change. Fetching the start of the next one or two songs gets most of the gain.')] }));

 // ---------- Low-level design ----------
 const SOLID = {
  srp: { say: 'Single responsibility', change: 'The invoice email text changes.',
   before: [K('inv', 'Invoice', 50, 20, ['total()', 'save()', 'email()'], 'hot')], be: [], touched: 1, why: 'One class holds maths, storage and email, so an email change edits the class that computes money.',
   after: [K('inv', 'Invoice', 17, 20, ['total()']), K('repo', 'InvoiceRepo', 50, 20, ['save()']), K('mail', 'Mailer', 83, 20, ['email()'], 'hot')], ae: [],
    why2: 'Each class has one reason to change. Only Mailer is edited, and the money code is untouched.' },
  ocp: { say: 'Open closed', change: 'Add a triangle shape.',
   before: [K('calc', 'AreaCalc', 50, 20, ['if circle', 'if square', '+ if triangle'], 'hot')], be: [], touched: 1, why: 'Every new shape means editing tested code and its growing if chain.',
   after: [K('calc', 'AreaCalc', 50, 15, ['sum(shapes)']), K('s', 'Shape', 50, 45, ['area()']), K('c', 'Circle', 17, 80, ['area()']), K('q', 'Square', 50, 80, ['area()']), K('t', 'Triangle', 83, 80, ['area()'], 'new')],
    ae: [E('calc', 's'), E('c', 's'), E('q', 's'), E('t', 's')], why2: 'Triangle is a new class. No existing class is edited.' },
  lsp: { say: 'Liskov substitution', change: 'Code calls fly() on every bird.',
   before: [K('b', 'Bird', 50, 20, ['fly()']), K('p', 'Penguin', 50, 70, ['fly() throws'], 'hot')], be: [E('p', 'b')], touched: 1,
    why: 'Penguin claims to be a Bird but breaks its promise, so callers crash or add type checks.',
   after: [K('b', 'Bird', 50, 12, ['eat()']), K('f', 'FlyingBird', 25, 48, ['fly()']), K('p', 'Penguin', 75, 48, ['swim()'], 'new'), K('s', 'Sparrow', 25, 84, ['fly()'])], ae: [E('f', 'b'), E('p', 'b'), E('s', 'f')],
    why2: 'Only birds that can fly promise fly(). Any subtype now works where its parent is expected.' },
  isp: { say: 'Interface segregation', change: 'Add a print-only device.',
   before: [K('m', 'Machine', 50, 20, ['print()', 'scan()', 'fax()']), K('p', 'BasicPrinter', 50, 70, ['print()', 'scan() throws', 'fax() throws'], 'hot')], be: [E('p', 'm')], touched: 2,
    why: 'A simple device is forced to implement methods it cannot do.',
   after: [K('pr', 'Printer', 17, 20, ['print()']), K('sc', 'Scanner', 50, 20, ['scan()']), K('fx', 'Fax', 83, 20, ['fax()']), K('p', 'BasicPrinter', 17, 70, ['print()'], 'new')], ae: [E('p', 'pr')],
    why2: 'Small interfaces let a class take only what it can really do.' },
  dip: { say: 'Dependency inversion', change: 'Swap MySQL for MongoDB.',
   before: [K('svc', 'OrderService', 50, 20, ['db: MySql'], 'hot'), K('my', 'MySql', 50, 70, ['insert()'], 'hot')], be: [E('svc', 'my')], touched: 2,
    why: 'The business class builds on one database class, so swapping the database edits business code.',
   after: [K('svc', 'OrderService', 50, 12, ['repo']), K('i', 'OrderRepo', 50, 48, ['save()']), K('my', 'MySqlRepo', 25, 84, ['save()']), K('mo', 'MongoRepo', 75, 84, ['save()'], 'new')],
    ae: [E('svc', 'i'), E('my', 'i'), E('mo', 'i')], why2: 'The service depends on an interface. The new database is a new class, passed in from outside.' } };
 LESSONS.push(L('lld-solid', 'lld', 'SOLID: what does a change touch?', 1, 7, 'solid-srp', {
  idea: 'Each SOLID principle limits how far one change spreads.',
  ask: 'When a new rule arrives, how many working classes must you open?',
  points: [P('Single and open', 'Give a class one reason to change. Add behaviour with new code rather than editing tested code.'),
   P('Safe subtypes', 'A subclass must work anywhere its parent works, without surprises.'), P('Small interfaces', 'Do not force a class to implement methods it does not need.'),
   P('Depend on abstractions', 'Business code uses an interface. The concrete class is passed in.')],
  sim: { try: 'Pick a principle, then apply it.',
   controls: [choice('p', 'Principle', [['srp', 'S'], ['ocp', 'O'], ['lsp', 'L'], ['isp', 'I'], ['dip', 'D']], 'srp'), toggle('on', 'Apply it', false)],
   // Model: fixed class diagrams before and after; red classes are what the change has to edit or what is broken.
   run(c) {
    const s = SOLID[c.p];
    return V(c.on ? s.after : s.before, c.on ? s.ae : s.be, [M('Principle', s.say), M('Change', s.change), M('Problem spots', c.on ? 'none' : count(s.touched, 'class', 'classes'), c.on ? 'ok' : 'hot')],
     c.on ? s.why2 : s.why, c.on ? 'More types to name and read. Worth it where change really happens.' : 'Fewer files today, and each change risks unrelated behaviour.', c.on ?
      'Fine. Do not split further without a real reason.' : `Apply ${s.say.toLowerCase()} and compare what stays untouched.`);
   } },
  tradeoffs: [TR('Apply a principle early', 'Later changes are local and easier to test.', 'Extra interfaces that may never be needed.'),
   TR('Wait for the second case', 'Simple code until variation is real.', 'A refactor when it arrives.')],
  fixes: [FX('one class changes for many reasons', 'Split it by responsibility.'), FX('a subclass throws "not supported"', 'Rework the hierarchy or use a smaller interface.'),
   FX('tests need a real database', 'Inject an interface and pass a fake.')],
  quiz: [Q('bug', 'Which principle does this break?', ['Liskov substitution', 'Single responsibility', 'Interface segregation'], 0,
   'A caller holding a Rectangle expects width and height to change separately. Square breaks that.',
   'class Square extends Rectangle {\n  void setWidth(int w) { width = w; height = w; }\n  void setHeight(int h) { width = h; height = h; }\n}'),
   Q('choose', 'A report class must support a new export format often. What helps?', ['Add another else branch each time', 'An Exporter interface with one class per format', 'Copy the report class'], 1,
    'New formats become new classes, which is open closed. Copies drift apart.'),
   explain('What does dependency inversion give a test?', 'The class takes an interface, so a test passes an in-memory fake and needs no database or network.', 'The concrete choice is made outside the class.')] }));

 LESSONS.push(L('lld-patterns', 'lld', 'If-else against Strategy', 1, 6, 'pattern-strategy', {
  idea: 'When one step has many interchangeable rules, give each rule its own class behind one interface.',
  ask: 'Checkout has five discount rules in one method. What does the sixth one risk?',
  points: [P('The smell', 'A growing if chain on a type, often repeated in several places.'), P('The pattern', 'Strategy: an interface, one class per rule, and a caller that only uses the interface.'),
   P('Choosing one', 'Something still picks the rule, usually a map or a factory at the edge.'), P('When not to', 'Two tiny stable branches are clearer as an if.')],
  sim: { try: 'Add the new rule in both styles.',
   controls: [choice('s', 'Style', [['if', 'If-else'], ['st', 'Strategy']], 'if'), range('n', 'Existing rules', 2, 6, 1, 3), toggle('add', 'New rule arrives', false)],
   // Model: if-else keeps all branches in Checkout; Strategy has one class per rule, shown as at most two examples plus the new one.
   run(c) {
    const total = c.n + (c.add ? 1 : 0), st = c.s === 'st';
    const nodes = st ? [K('co', 'Checkout', 50, 12, ['rule', 'price()']), K('i', 'Discount', 50, 45, ['apply()']), K('a', 'Student', 17, 80, ['apply()']),
     K('b', c.n > 2 ? '+' + (c.n - 1) + ' more' : 'Festival', 50, 80, ['apply()']), ...(c.add ? [K('x', 'NewRule', 83, 80, ['apply()'], 'new')] : [])]
     : [K('co', 'Checkout', 50, 45, ['price(type)', c.n + ' branches', ...(c.add ? ['+ new branch'] : [])], c.add ? 'hot' : 'ok')];
    return V(nodes, st ? [E('co', 'i'), E('a', 'i'), E('b', 'i'), ...(c.add ? [E('x', 'i')] : [])] : [],
     [M('Rules', count(total, 'rule')), M('Old classes edited', c.add && !st ? '1 class' : 'none', c.add && !st ? 'hot' : 'ok'), M('Classes', st ? count(total + 2, 'type') : '1 class'),
      M('Rules to retest', c.add ? count(st ? 1 : total, 'rule') : 'none', c.add && !st ? 'hot' : 'ok')],
     st ? c.add ? 'The new rule is one new class. Checkout does not change, so old rules need no retest.' : `Checkout calls apply() and does not know which of the ${c.n} rules it holds.` : c.add ?
      `You edited the method that holds all ${c.n} old rules, so each of them can break.` : `All ${c.n} rules live in one method. It is easy to read while small.`,
     st ? `${total + 2} types instead of one, and you need a place that picks the rule.` : c.n >= 4 ? `${total} branches share variables and grow hard to test alone.` :
      'One short method. Little cost while the rules are few and stable.',
     st ? 'Fine. Pick the strategy from a map keyed by type.' : c.add || c.n >= 4 ? 'Move each branch into its own Discount class.' : 'Fine for now. Refactor when rules keep arriving.');
   } },
  tradeoffs: [TR('If-else', 'Everything is visible in one place.', 'Every new rule edits shared code.'),
   TR('Strategy', 'Rules are added and tested alone, and can change at run time.', 'More classes and one more jump to follow.'),
   TR('Map of lambdas', 'Strategy with very little code in Java.', 'Harder to grow once a rule needs state or several methods.')],
  fixes: [FX('the same switch appears in many methods', 'Replace it with one polymorphic type.'), FX('strategies are one line each', 'Use lambdas or an enum with behaviour.'),
   FX('rules must stack', 'Use a list of rules or the Decorator pattern.')],
  quiz: [Q('choose', 'Which situation fits Strategy best?', ['A route planner that can use car, walk or bike logic', 'A single null check', 'A class that must have one instance'], 0,
   'The same task has several swappable algorithms. One instance is Singleton.'),
   Q('output', 'What does this print?', ['100', '90', '10'], 1, 'The strategy held by c takes 10 off 100.', 'IntUnaryOperator tenOff = p -> p - 10;\nIntUnaryOperator c = tenOff;\nSystem.out.println(c.applyAsInt(100));'),
   explain('How is Strategy different from State?',
    'They look alike. A Strategy is chosen from outside and rules do not know each other. State objects represent the current state and usually switch to the next state themselves.',
    'Intent differs, not structure.')] }));

 LESSONS.push(L('lld-uml', 'lld', 'Composition against aggregation', 1, 5, 'model-uml-class', {
  idea: 'Composition means the part dies with the whole. Aggregation means the whole only refers to parts that live on.',
  ask: 'You delete a playlist. Are its songs deleted?',
  points: [P('Composition', 'A filled diamond. The whole owns the parts, such as an order and its lines.'), P('Aggregation', 'A hollow diamond. The whole groups parts that exist on their own.'),
   P('Association', 'A plain line. Two objects know each other, with no ownership.'), P('Why it matters', 'It decides who creates, who deletes and who may share an object.')],
  sim: { try: 'Delete the whole with each relation.',
   controls: [choice('rel', 'Relation', [['comp', 'Composition'], ['agg', 'Aggregation']], 'comp'), toggle('del', 'Delete the whole', false), toggle('share', 'Second owner', false)],
   // Model: Order owns OrderLines (composition); Playlist refers to Songs (aggregation). A second owner is legal only for aggregation.
   run(c) {
    const comp = c.rel === 'comp', w = comp ? 'Order' : 'Playlist', p = comp ? 'OrderLine' : 'Song', alive = c.del && comp ? 0 : 2, bad = comp && c.share;
    const dead = c.del ? 'down' : 'ok';
    return V([K('w', w, c.share ? 25 : 50, 18, [comp ? 'lines' : 'songs', c.del ? 'deleted' : 'alive'], dead), ...(c.share ? [K('w2', w + ' 2', 75, 18, [comp ? 'same lines?' : 'songs'], bad ? 'hot' : 'ok')] : []),
     K('a', p + ' A', 25, 70, [comp ? 'qty' : 'title'], comp ? dead : 'ok'), K('b', p + ' B', 75, 70, [comp ? 'qty' : 'title'], comp ? dead : 'ok')],
     [E('w', 'a', { label: comp ? 'owns' : 'has', state: dead }), E('w', 'b', { state: dead }), ...(c.share ? [E('w2', 'a', { state: bad ? 'hot' : 'ok' })] : [])],
     [M('Diamond', comp ? 'filled' : 'hollow'), M('Parts alive', count(alive, 'part')), M('Sharing', c.share ? bad ? 'not allowed' : 'allowed' : 'not used', bad ? 'hot' : 'ok')],
     (comp ? c.del ? 'The order owned its lines, so deleting it removes them too.' : 'An order creates its own lines. A line has no meaning alone.' : c.del ?
      'Only the playlist and its references are gone. The songs live on.' : 'A playlist points to songs that were made elsewhere.') +
      (c.share ? comp ? ' A second order must not share a line, because one delete would break the other.' : ' Two playlists can safely share a song.' : ''),
     comp ? 'Simple cleanup and no sharing. To reuse a part you must copy it.' : 'Parts can be shared, but someone else must decide when to delete them.',
     bad ? 'Copy the line for the second order.' : comp ? 'Fine. Keep lines private and create them through the order.' : 'Fine. In a database this is usually a join table.');
   } },
  tradeoffs: [TR('Composition', 'Clear ownership and safe cleanup.', 'Parts cannot be shared.'), TR('Aggregation', 'Parts are reused by many wholes.', 'Their lifetime needs a separate rule.')],
  fixes: [FX('deleting a parent leaves orphan rows', 'Model it as composition and cascade the delete.'), FX('a delete removes shared data', 'Switch to aggregation and delete only the link.')],
  quiz: [Q('choose', 'A house and its rooms is usually which relation?', ['Composition', 'Aggregation', 'Inheritance'], 0, 'A room cannot exist without its house. A room is not a kind of house.'),
   Q('choose', 'A team and its players is usually which relation?', ['Composition', 'Aggregation', 'Inheritance'], 1, 'Players exist before and after the team.'),
   Q('bug', 'The order must own its lines. What leaks ownership?', ['The list is final', 'The getter returns the internal list itself', 'The class has no subclass'], 1,
    'Callers can change or share the list. Return List.copyOf(lines).', 'class Order {\n  private final List<Line> lines = new ArrayList<>();\n  List<Line> getLines() { return lines; }\n}')] }));

 LESSONS.push(L('lld-concurrency', 'lld', 'Race on a shared counter', 2, 8, 'conc-race-conditions', {
  idea: 'count++ is three steps: read, add, write. Threads that interleave lose updates unless the three act as one.',
  ask: 'Two threads each run count++ once. Can the result be 1?',
  points: [P('The race', 'Both threads read the same value, then both write it plus one.'), P('synchronized', 'One thread at a time holds the lock for all three steps.'),
   P('Atomic', 'compareAndSet writes only if the value is unchanged, and retries if not.'), P('volatile is not enough', 'It makes writes visible to other threads. It does not make count++ atomic.')],
  sim: { try: 'Run with no lock, then switch the method.', live: true,
   controls: [choice('m', 'Method', [['none', 'No lock'], ['sync', 'synchronized'], ['atom', 'AtomicInteger']], 'none'), range('n', 'Threads', 2, 4, 1, 2), range('r', 'Increments each', 1, 3, 1, 1)],
   // Model: with no lock every thread reads on odd ticks and writes on even ticks. With a lock or CAS one increment lands per tick; CAS losers retry.
   run(c, t) {
    const want = c.n * c.r, done = c.m === 'none' ? Math.min(c.r, Math.floor(t / 2)) : Math.min(want, t), finished = c.m === 'none' ? t >= 2 * c.r : t >= want;
    const left = Array.from({ length: c.n }, () => c.r); let retries = 0;
    if (c.m !== 'none') for (let i = 0; i < done; i++) { const k = i % c.n; left[k]--; if (c.m === 'atom') retries += left.filter((v, j) => j !== k && v > 0).length; }
    const who = done % c.n, lost = c.m === 'none' ? done * (c.n - 1) : 0;
    const rows = left.map((v, i) => { const st = c.m === 'none' ? finished ? 'done' : t % 2 ? 'read ' + done : t ? 'wrote ' + done : 'ready' : !v ? 'done' : t === 0 ? 'ready' : i === who ? c.m === 'sync' ? 'has lock' :
     'CAS next' : c.m === 'sync' ? 'blocked' : 'retrying'; return row('T' + (i + 1), [st], { 0: c.m === 'none' && !finished && t ? 'bad' : st === 'done' ? 'done' : 'on' }); });
    return V([K('ctr', 'Counter', 50, 25, ['count = ' + done, c.m === 'sync' ? 'one lock' : c.m === 'atom' ? 'CAS loop' : 'count++'], lost ? 'hot' : 'ok'), K('th', c.n + ' threads', 50, 75, ['increment()'])],
     [E('th', 'ctr', { state: lost ? 'hot' : 'ok' })],
     [M('Count', done + ' of ' + want, lost ? 'hot' : 'ok'), M('Lost updates', count(lost, 'update'), lost ? 'down' : 'ok'), M('Retries', count(retries, 'retry', 'retries'), retries > 3 ? 'hot' : 'ok')],
     c.m === 'none' ? `All ${c.n} threads read the same value before any of them writes, so each round adds 1 instead of ${c.n}.` : c.m === 'sync' ?
      `The lock lets one thread do read, add and write while ${c.n - 1} wait, so nothing is lost.` : `Each thread tries compareAndSet. One wins, and the ${c.n - 1} others may see a changed value and retry.`,
     c.m === 'none' ? 'No waiting, and the answer is wrong and can differ from run to run.' : c.m === 'sync' ? 'Blocked threads make progress one at a time, with lock overhead.' :
      'No blocking, but heavy contention wastes CPU on retries.',
     c.m === 'none' ? 'Use AtomicInteger for one counter, or a lock for several fields.' : c.m === 'sync' ? 'Fine. Keep the locked block small.' : c.n > 2 ? 'Fine. Under very high contention use LongAdder.' :
      'Fine. This is the usual choice for a single counter.', rows);
   } },
  tradeoffs: [TR('synchronized', 'Protects any block and several fields together.', 'Threads block, and careless lock order can deadlock.'),
   TR('AtomicInteger', 'Lock free for one value.', 'Cannot keep two values consistent by itself.'), TR('LongAdder', 'Scales well for busy counters.', 'Reading the sum is not a single atomic snapshot.')],
  fixes: [FX('a check followed by an update races', 'Make both one atomic step.'), FX('a counter is very hot', 'Use LongAdder.'), FX('two locks are needed', 'Always take them in the same order.')],
  quiz: [Q('bug', 'Is this counter thread safe?', ['No, volatile does not make ++ atomic', 'Yes, volatile locks the field', 'Yes, int updates are atomic'], 0,
   'volatile gives visibility only. The read, add and write can still interleave.', 'private volatile int count;\nvoid hit() { count++; }'),
   Q('output', 'Two threads each call inc() 1,000 times on an AtomicInteger, then are joined. What prints?', ['Any value up to 2000', '2000', '1000'], 1, 'Each incrementAndGet is atomic, and join waits for both.',
    'Runnable r = () -> { for (int i = 0; i < 1000; i++) n.incrementAndGet(); };\nThread a = new Thread(r), b = new Thread(r);\na.start(); b.start(); a.join(); b.join();\nSystem.out.println(n.get());'),
   Q('choose', 'You must move money between two balances safely. Which tool?', ['volatile on both', 'Two AtomicIntegers', 'A lock around both updates'], 2,
    'Both changes must appear together. Separate atomics allow a half finished state to be seen.')] }));

 LESSONS.push(L('lld-parking-lot', 'lld', 'Design a parking lot', 2, 8, 'problem-parking-lot', {
  idea: 'Model floors, spots and vehicles, and keep the rule for choosing a spot behind an interface so it can change.',
  ask: 'A bike arrives and a truck spot is nearest. Should it take it?',
  points: [P('Requirements', 'Several floors, three spot sizes, tickets on entry and fees on exit.'), P('Core classes', 'ParkingLot, Floor, Spot, Vehicle, Ticket and a spot finding strategy.'),
   P('Key choice', 'Spot allocation changes often, so make it a strategy.'), P('Watch out', 'Two gates must not give away the same spot. Claim it atomically.')],
  sim: { try: 'Send 12 vehicles with first fit, then best fit. Free spots show L, M or S.',
   controls: [range('floors', 'Floors', 1, 3, 1, 1), choice('s', 'Allocation', [['first', 'First fit'], ['best', 'Best fit'], ['spread', 'Spread floors']], 'first'), range('n', 'Vehicles arriving', 1, 24, 1, 8)],
   // Model: each floor has 2 large, 4 medium, 2 small spots in entrance order. Vehicles repeat a fixed mix. A vehicle fits its size or larger.
   run(c) {
    const size = [3, 3, 2, 2, 2, 2, 1, 1], mix = [2, 1, 2, 2, 3, 1, 2, 3], name = { 1: 'bike', 2: 'car', 3: 'trk' };
    const lot = Array.from({ length: c.floors }, () => Array(8).fill('')), marks = Array.from({ length: c.floors }, () => ({}));
    let turned = 0, trucks = 0, parked = 0, oversize = 0;
    for (let i = 0; i < c.n; i++) {
     const v = mix[i % 8]; let free = []; lot.forEach((f, a) => f.forEach((x, b) => { if (!x && size[b] >= v) free.push([a, b]); }));
     if (c.s !== 'first') { const used = a => lot[a].filter(Boolean).length; free.sort((p, q) => size[p[1]] - size[q[1]] || (c.s === 'spread' ? used(p[0]) - used(q[0]) : 0) || p[0] - q[0] || p[1] - q[1]); }
     if (!free.length) { turned++; if (v === 3) trucks++; continue; }
     const [a, b] = free[0]; lot[a][b] = name[v]; marks[a][b] = size[b] > v ? 'bad' : 'done'; if (size[b] > v) oversize++; parked++;
    }
    const strat = { first: 'FirstFit', best: 'BestFit', spread: 'SpreadFit' }[c.s];
    return V([K('lot', 'ParkingLot', 50, 15, ['floors: ' + c.floors, 'park(v)']), K('st', 'SpotStrategy', 17, 55, ['find(v)']), K('fl', 'Floor', 50, 55, ['spots: 8']), K('tk', 'Ticket', 83, 55, ['spot', 'inTime']),
     K('im', strat, 17, 88, ['find(v)'], 'new'), K('sp', 'Spot', 50, 88, ['size', 'free'])],
     [E('lot', 'st'), E('lot', 'fl'), E('lot', 'tk'), E('im', 'st'), E('fl', 'sp')],
     [M('Parked', count(parked, 'vehicle')), M('Turned away', count(turned, 'vehicle'), turned ? 'hot' : 'ok'), M('Trucks refused', count(trucks, 'truck'), trucks ? 'down' : 'ok'),
      M('In bigger spot', count(oversize, 'vehicle'), oversize ? 'hot' : 'ok')],
     (c.s === 'first' ? 'First fit takes the first spot near the entrance that is big enough, so small vehicles use large spots.' : c.s === 'best' ?
      'Best fit takes the smallest spot that fits, which saves large spots for trucks.' : 'Spread picks the smallest fitting size on the emptiest floor, which shares traffic between floors.') +
      ` ${parked} of ${c.n} parked.`,
     c.s === 'first' ? 'Very simple and fast, but it wastes scarce large spots.' : c.s === 'best' ? 'Fewer refusals. Floor 1 fills first and the search looks at more spots.' : c.floors > 1 ?
      'Less crowding per floor, but drivers may travel further.' : 'With one floor, spreading behaves like best fit.',
     trucks && c.s === 'first' ? 'Switch the strategy to best fit. No other class changes.' : turned ? 'The lot lacks spots of that size. Add floors or show "full" at the gate.' : oversize ?
      'Fine for now, but watch the large spots.' : 'Fine. Keep free spots in a set per size for fast lookup.',
     lot.map((f, i) => ({ label: 'F' + (i + 1), cells: f.map((x, b) => x || (size[b] === 3 ? 'L' : size[b] === 2 ? 'M' : 'S')), marks: marks[i] })));
   } },
  tradeoffs: [TR('First fit', 'Easy and quick.', 'Poor use of large spots.'), TR('Best fit', 'Keeps big spots for big vehicles.', 'More bookkeeping, such as a free list per size.'),
   TR('Strategy interface', 'New allocation rules without touching the lot.', 'One more layer for a small system.')],
  fixes: [FX('two gates assign one spot', 'Take the spot from a concurrent queue or lock the allocation.'), FX('fees differ by vehicle or time', 'Add a fee strategy.'),
   FX('finding a spot scans everything', 'Keep free spots grouped by size.')],
  quiz: [Q('choose', 'Where should the "which spot" rule live?', ['Inside Vehicle', 'In a strategy used by ParkingLot', 'Inside Ticket'], 1, 'The rule changes on its own. A vehicle only knows its size.'),
   Q('bug', 'Two entry gates call this. What can happen?', ['Both get the same spot', 'The loop never ends', 'Nothing, it is safe'], 0,
    'Finding and taking are separate steps. Synchronize them or use a thread safe queue of free spots.', 'Spot s = spots.stream().filter(Spot::isFree).findFirst().orElse(null);\nif (s != null) s.occupy(v);'),
   explain('Should Car extend Vehicle, or is an enum enough?', 'If types differ only by size, an enum field is enough. Use subclasses when they behave differently, for example special charging or pricing rules.',
    'Avoid a hierarchy with nothing in it.')] }));

 LESSONS.push(L('lld-elevator', 'lld', 'Design an elevator system', 3, 8, 'problem-elevator', {
  idea: 'Each car is a small state machine with a queue of floors. The dispatch rule decides how far it travels.',
  ask: 'Calls come for floors 4, 1, 5, 2. Should the car follow that order?',
  points: [P('Requirements', 'Several cars, hall and car buttons, and no one waiting forever.'), P('Core classes', 'Controller, Elevator, Request, Direction and a dispatch strategy.'),
   P('SCAN idea', 'Keep going one way, serving calls on the path, then turn around.'), P('Extend it', 'Doors, capacity and emergency mode become states and rules.')],
  sim: { try: 'Compare arrival order with SCAN using one car.', live: true,
   controls: [choice('d', 'Dispatch', [['fcfs', 'FCFS'], ['scan', 'SCAN']], 'fcfs'), range('cars', 'Cars', 1, 3, 1, 1), choice('p', 'Calls', [['mix', '4, 1, 5, 2'], ['down', '5, 4, 2, 1']], 'mix')],
   // Model: floors 0 to 7, one floor per tick, stops take no time. Cars start at floors 0, 7 and 3. Each call goes to the car with the lowest distance plus 3 per queued call. SCAN goes up first, then down.
   run(c, t) {
    const calls = c.p === 'mix' ? [4, 1, 5, 2] : [5, 4, 2, 1], start = [0, 7, 3].slice(0, c.cars), q = start.map(() => []);
    for (const f of calls) { let best = 0; const score = i => Math.abs(start[i] - f) + q[i].length * 3; for (let i = 1; i < c.cars; i++) if (score(i) < score(best)) best = i; q[best].push(f); }
    const plan = q.map((list, i) => c.d === 'fcfs' ? list : [...list.filter(f => f >= start[i]).sort((a, b) => a - b), ...list.filter(f => f < start[i]).sort((a, b) => b - a)]);
    let moved = 0, served = 0, total = 0, finish = 0;
    const cars = plan.map((stops, i) => {
     const path = [start[i]], at = []; let pos = start[i];
     for (const f of stops) { while (pos !== f) { pos += Math.sign(f - pos); path.push(pos); } at.push([f, path.length - 1]); }
     const now = Math.min(t, path.length - 1); moved += path.length - 1; finish = Math.max(finish, path.length - 1); const got = at.filter(a => a[1] <= t).map(a => a[0]); served += got.length;
      total += at.reduce((s, a) => s + a[1], 0);
     return { pos: path[now], got, stops, dir: now === path.length - 1 ? 'idle' : path[now + 1] > path[now] ? 'up' : 'down' };
    });
    const rows = cars.map((car, i) => { const cells = ['0', '1', '2', '3', '4', '5', '6', '7'], marks = {}; for (const f of car.stops) marks[f] = car.got.includes(f) ? 'done' : 'on'; cells[car.pos] = 'E';
     marks[car.pos] = 'good'; return row('Car ' + (i + 1), cells, marks); });
    const avg = total / calls.length;
    return V([K('ctl', 'Controller', 50, 15, ['request(f)']), K('st', c.d === 'fcfs' ? 'Fcfs' : 'Scan', 83, 55, ['next(car)'], 'new'),
     ...cars.map((car, i) => K('e' + i, 'Car ' + (i + 1), c.cars === 1 ? 30 : [17, 50, 83][i], 88, ['floor ' + car.pos, car.dir]))],
     [E('ctl', 'st'), ...cars.map((_, i) => E('ctl', 'e' + i))],
     [M('Served', served + ' of 4'), M('Floors travelled', count(moved, 'floor'), moved > 10 ? 'hot' : 'ok'), M('Average wait', avg.toFixed(1) + ' ticks', avg > 7 ? 'hot' : 'ok'), M('All done by', 'tick ' + finish)],
     (c.d === 'fcfs' ? c.p === 'mix' ? 'First come, first served follows the call order, so the car keeps turning back and passes floors that are waiting.' :
      'These calls happen to be in a downward order, so following them costs one long trip up and then a sweep down.' : 'SCAN sorts the stops along the direction of travel, so the car sweeps once and then turns.') +
      (c.cars > 1 ? ` The ${c.cars} cars share the calls.` : ''),
     c.cars > 1 ? `More cars cut waiting and cost money and shaft space. The controller must pick a car for each call.` : c.d === 'fcfs' ? 'Fair in order and trivial to write, but it wastes travel.' :
      'Less travel, though a call just behind the car waits for the return sweep.',
     c.d === 'fcfs' && c.p === 'mix' ? 'Use SCAN or LOOK and keep two sorted sets of stops.' : c.cars === 1 && avg > 4 ? 'Add a car if this wait is too long.' :
      'Fine. Put the rule behind a strategy so peak hours can use another.', rows);
   } },
  tradeoffs: [TR('FCFS', 'Simple and no call is overtaken.', 'Long zigzag travel under load.'), TR('SCAN or LOOK', 'Less travel and bounded waiting.', 'Order of service differs from order of calls.'),
   TR('Nearest call first', 'Short next trip.', 'Far floors can starve.')],
  fixes: [FX('far floors wait forever', 'Use a sweeping rule or raise priority with waiting time.'), FX('all cars answer one call', 'Let one controller assign each call.'),
   FX('morning rush from the lobby', 'Send idle cars back to the lobby.')],
  quiz: [Q('choose', 'Which structure suits the upward stops of one car?', ['A stack', 'A sorted set', 'A list in arrival order'], 1, 'TreeSet gives the next floor above quickly and ignores duplicates.'),
   Q('bottleneck', 'One car, calls alternate between top and bottom, served in arrival order. What is wasted?', ['Travel between the two ends', 'Memory for requests', 'Door motor time only'], 0,
    'The car crosses the whole building for each call.'),
   explain('Which states would an Elevator have?', 'Idle, moving up, moving down, doors open and out of service. Each state allows only some actions, for example doors cannot open while moving.',
    'Explicit states prevent illegal actions.')] }));

 LESSONS.push(L('lld-splitwise', 'lld', 'Design expense splitting', 2, 7, 'problem-splitwise', {
  idea: 'Store each expense with who paid and who owes. From net balances you can settle with far fewer payments.',
  ask: 'Ana owes Ben and Ben owes Cal the same amount. How many payments are needed?',
  points: [P('Requirements', 'Groups, expenses, equal or exact splits, balances and settling up.'), P('Core classes', 'User, Group, Expense, Split and a balance sheet.'),
   P('Net balance', 'What you paid minus your share. All balances add to zero.'), P('Simplify', 'Match the biggest debtor with the biggest creditor until all are zero.')],
  sim: { try: 'Turn on simplify and count the payments.',
   controls: [range('dinner', 'Ana pays dinner', 40, 400, 40, 120), range('hotel', 'Ben pays hotel', 0, 800, 40, 200), choice('taxi', 'Who pays the taxi', [['2', 'Cal'], ['3', 'Dee']], '2'),
    toggle('simple', 'Simplify debts', false)],
   // Model: dinner and hotel split equally among 4; a taxi of 40 is split between Cal and Dee. Direct = net debt per pair. Simplified = largest debtor pays largest creditor.
   run(c) {
    const who = ['Ana', 'Ben', 'Cal', 'Dee'], payer = +c.taxi, net = [0, 0, 0, 0], owe = who.map(() => [0, 0, 0, 0]);
    const add = (p, amt, users) => users.forEach(u => { const s = amt / users.length; net[p] += s; net[u] -= s; if (u !== p) owe[u][p] += s; });
    add(0, c.dinner, [0, 1, 2, 3]); if (c.hotel) add(1, c.hotel, [0, 1, 2, 3]); add(payer, 40, [2, 3]);
    const pays = [];
    if (c.simple) { const b = [...net]; for (let i = 0; i < 3; i++) { const cr = b.indexOf(Math.max(...b)), db = b.indexOf(Math.min(...b)), amt = Math.min(b[cr], -b[db]); if (amt <= 0) break; pays.push([db, cr, amt]);
     b[cr] -= amt; b[db] += amt; } }
    else for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) { const d = owe[i][j] - owe[j][i]; if (d) pays.push(d > 0 ? [i, j, d] : [j, i, -d]); }
    const pos = [[20, 20], [80, 20], [20, 75], [80, 75]], sign = n => (n > 0 ? '+' : '') + n;
    return V(who.map((n, i) => K('u' + i, n, pos[i][0], pos[i][1], ['net ' + sign(net[i])], net[i] < 0 ? 'hot' : 'ok')), pays.map(p => E('u' + p[0], 'u' + p[1], { label: String(p[2]) })),
     [M('Payments', count(pays.length, 'payment'), pays.length > 3 ? 'hot' : 'ok'), M('Money moved', pays.reduce((s, p) => s + p[2], 0) + ' total'),
      M('Sum of nets', net.reduce((a, b) => a + b, 0) ? 'not zero' : 'zero')],
     c.simple ? `Only net balances matter, so ${pays.length} payments settle the group.` : `Each person repays each payer directly. Opposite debts between two people cancel, leaving ${pays.length} payments.`,
     c.simple ? 'Fewer transfers, but you may pay someone you never shared a bill with.' : 'Every debt is easy to trace to a bill, at the price of more transfers.',
     c.simple ? 'Fine. Keep the expenses as the record and derive the payments.' : pays.length > 3 ? 'Simplify debts to need at most three transfers for four people.' : 'Fine here. Simplifying helps as the group grows.',
     [row('Bills', ['Dinner ' + c.dinner, 'Hotel ' + c.hotel, who[payer] + ' taxi 40'])]);
   } },
  tradeoffs: [TR('Direct debts', 'Easy to explain.', 'Many small transfers.'), TR('Simplified debts', 'For n people, never more than n minus 1 transfers.', 'Creates payments between people with no shared bill.'),
   TR('Store balances as well as expenses', 'Fast reads.', 'They must be updated in the same transaction.')],
  fixes: [FX('rounding leaves one cent over', 'Use integer cents and give the remainder to chosen members.'), FX('new split types keep arriving', 'Make Split a strategy.'),
   FX('an expense is edited', 'Recompute from expenses, or apply a reversing entry.')],
  quiz: [Q('choose', 'Which type should hold money in Java?', ['double', 'float', 'long cents or BigDecimal'], 2, 'Binary fractions cannot store 0.1 exactly, so errors build up.'),
   Q('output', 'What does this print?', ['33 33 33', '34 33 33', '34 34 34'], 1, '100 / 3 is 33 with 1 left over, given to the first person.',
    'int total = 100, n = 3;\nfor (int i = 0; i < n; i++)\n  System.out.print(total / n + (i < total % n ? 1 : 0) + " ");'),
   explain('How would you simplify debts?',
    'Compute each net balance, keep creditors and debtors in two max heaps, and repeatedly settle the largest of each. It needs at most n minus 1 payments, though the true minimum is hard to find in general.',
    'The greedy method is good, not always optimal.')] }));

 LESSONS.push(L('lld-movie-booking', 'lld', 'Design movie booking', 3, 8, 'problem-movie-booking', {
  idea: 'A seat belongs to one show. Hold it with an expiry, and confirm only if the hold is still yours.',
  ask: 'Payment succeeds after your hold expired and someone else took the seat. Now what?',
  points: [P('Requirements', 'Cities, cinemas, shows, a seat map and bookings of several seats.'), P('Core classes', 'Movie, Show, ShowSeat, SeatHold, Booking and Payment.'),
   P('Key modelling', 'Status belongs to ShowSeat, not Seat, since one seat serves many shows.'), P('Concurrency', 'Hold all chosen seats in one atomic step, or none.')],
  sim: { try: 'Make payment slower than the hold.', live: true,
   controls: [choice('ttl', 'Hold lasts', [['3', '3 min'], ['6', '6 min'], ['9', '9 min']], '6'), range('pay', 'A pays after', 1, 12, 1, 4, 'min'), toggle('check', 'Check on confirm', true)],
   // Model: one tick is a minute. A holds seats 3 and 4 at tick 1 and pays after the chosen time. B takes any freed seats one minute after expiry and pays at once.
   run(c, t) {
    const ttl = +c.ttl, paid = 1 + c.pay, exp = 1 + ttl, late = paid > exp, bAt = exp + 1;
    let state = 'free', by = '', a = 'choosing', b = 'waiting', sold = 0;
    if (t >= 1) { state = 'held'; by = 'A'; a = 'holding'; }
    if (late && t >= exp) { state = 'free'; by = ''; a = 'paying late'; }
    if (late && t >= bAt) { state = 'booked'; by = 'B'; b = 'booked'; sold = 1; }
    if (t >= paid) { if (!late) { state = 'booked'; by = 'A'; a = 'booked'; b = 'sold out'; sold = 1; } else if (c.check) a = 'refunded';
     else { a = 'booked'; sold = t >= bAt ? 2 : 1; if (t < bAt) by = 'A'; state = 'booked'; if (t < bAt) b = 'waiting'; } }
    if (late && !c.check && paid < bAt && t >= bAt) { sold = 1; by = 'A'; b = 'sold out'; a = 'booked'; }
    const dbl = sold > 1, mark = dbl ? 'bad' : state === 'booked' ? 'done' : state === 'held' ? 'on' : '';
    const why = !late ? `A paid in ${c.pay} minutes, inside the ${ttl} minute hold, so the booking is confirmed.` : c.check ? `A paid after the ${ttl} minute hold ended. Confirm saw the hold was gone and refunded A.` :
     paid < bAt ? 'A paid just after expiry and nobody had taken the seats yet. With no check it worked by luck.' :
     `The hold ended, B booked the seats, and A's late payment was accepted without a check. The seats are sold twice.`;
    return V([K('u', 'Show', 17, 18, ['time', 'seats']), K('h', 'SeatHold', 50, 18, ['user: ' + (by || '-'), 'expiresAt'], late && t >= exp ? 'down' : t >= 1 ? 'new' : 'ok'),
     K('bk', 'Booking', 83, 18, ['status', 'confirm()'], dbl ? 'hot' : 'ok'), K('a', 'User A', 25, 70, [a]), K('b', 'User B', 75, 70, [b])],
     [E('u', 'h'), E('h', 'bk'), E('a', 'h'), E('b', 'h', { state: dbl ? 'hot' : 'ok' })],
     [M('Seats 3 and 4', state + (by ? ' ' + by : ''), dbl ? 'down' : 'ok'), M('Bookings', count(sold, 'booking'), dbl ? 'down' : 'ok'),
      M('Hold left', t < 1 ? ttl + ' min' : Math.max(0, exp - t) + ' min', late && t >= exp ? 'hot' : 'ok')],
     why,
     ttl === 3 ? 'A short hold frees seats fast but cuts off slow payers.' : ttl === 9 ? 'A long hold is kind to payers and keeps seats unsellable when people walk away.' :
      'A middle hold balances slow payments against idle seats.',
     dbl ? 'Confirm with one conditional update: only if the hold is still owned by this user and not expired.' : late ? c.check ? 'Fine and safe. Show a countdown so users pay in time.' :
      'Add the ownership check before the next user arrives.' : 'Fine. Still check on confirm, because payments can be slow.',
     [row('Row C', ['1', '2', '3', '4', '5', '6'], mark ? { 2: mark, 3: mark } : {})]);
   } },
  tradeoffs: [TR('Short hold', 'Seats return quickly.', 'More failed payments.'), TR('Hold in a cache with TTL', 'Expiry is automatic and fast.', 'The database must still enforce the final booking.'),
   TR('Hold in the database', 'One source of truth.', 'Expired holds need a time check or a cleanup job.')],
  fixes: [FX('two users hold overlapping seats', 'Lock or conditionally update all seats in one transaction, in a fixed order.'), FX('expired holds still look taken', 'Treat a hold as free when expiresAt is past.'),
   FX('late payments arrive', 'Refund automatically.')],
  quiz: [Q('choose', 'Where does "booked" status belong?', ['On Seat', 'On ShowSeat', 'On Movie'], 1, 'The same physical seat is free for one show and booked for another.'),
   Q('bug', 'What is missing here?', ['A check that the hold is still valid and owned', 'A loop over cities', 'A static keyword'], 0, 'Payment can finish after expiry, when another user owns the seats.',
    'void onPaymentSuccess(Hold h) {\n  seats.markBooked(h.seatIds, h.userId);\n}'),
   explain('How do you hold three seats so that it is all or nothing?', 'In one transaction, update the three rows where each is free or expired, and check that exactly three rows changed. Otherwise roll back.',
    'Partial holds confuse users and block seats.')] }));

 LESSONS.push(L('lld-vending-machine', 'lld', 'Design a vending machine', 1, 6, 'problem-vending-machine', {
  idea: 'The same button means different things at different moments. Model those moments as states.',
  ask: 'What should "select" do before any money goes in?',
  points: [P('Requirements', 'Take coins, choose an item, give it with change, allow cancel.'), P('States', 'Idle, HasMoney, Dispensing and SoldOut.'),
   P('State pattern', 'One class per state handles each action, so illegal actions have one clear answer.'), P('Edge cases', 'Too little money, no stock, no change, and cancel.')],
  sim: { try: 'Insert less than the price and press select.', live: true,
   controls: [range('money', 'Coins inserted', 0, 50, 5, 20), choice('price', 'Item price', [['15', '15'], ['25', '25'], ['40', '40']], '25'), choice('act', 'Then press', [['sel', 'Select'], ['can', 'Cancel']], 'sel'),
    toggle('stock', 'Item in stock', true)],
   // Model: tick 1 inserts the coins, tick 3 presses the button, dispensing takes until tick 5, then the machine is idle again.
   run(c, t) {
    const price = +c.price, has = c.money > 0, enough = c.money >= price, sel = c.act === 'sel', sells = c.stock && has && sel && enough;
    let s = c.stock ? 'idle' : 'out', back = 0, got = 'nothing';
    if (c.stock && has && t >= 1) s = 'money';
    if (!c.stock && t >= 1) back = c.money;
    if (c.stock && has && t >= 3) { if (!sel) { s = 'idle'; back = c.money; } else if (enough) s = t >= 5 ? 'idle' : 'disp'; }
    if (sells && t >= 5) { got = 'item'; back = c.money - price; }
    const S = (id, label, x, y, field) => K(id, label, x, y, [field], s === id ? 'hot' : 'ok');
    const why = !c.stock ? 'The machine is sold out, so it returns coins at once and ignores the buttons.' : !has ? 'No money went in, so the machine stays idle and select or cancel does nothing.' : !sel ?
     `Cancel returns all ${c.money} and goes back to idle.` : enough ? `${c.money} covers the price of ${price}, so it dispenses and returns ${c.money - price}.` :
     `${c.money} is less than ${price}. It stays in HasMoney and asks for ${price - c.money} more.`;
    return V([S('idle', 'Idle', 17, 20, 'insert()'), S('money', 'HasMoney', 50, 20, 'select()'), S('disp', 'Dispensing', 83, 20, 'dispense()'), S('out', 'SoldOut', 17, 75, 'refund()'),
     K('m', 'Machine', 50, 75, ['state', 'balance'])],
     [E('idle', 'money', { label: 'coin' }), E('money', 'disp', { label: 'paid', state: sells ? 'ok' : 'down' }), E('disp', 'out'), E('m', s, { state: 'hot' })],
     [M('State', { idle: 'Idle', money: 'HasMoney', disp: 'Dispensing', out: 'SoldOut' }[s], 'ok'), M('Change given', back + ' coins'), M('You got', got, sel && t >= 3 && !sells ? 'hot' : 'ok')],
     why, 'One class per state is more code than a few flags, and it stops flags from disagreeing.',
     !c.stock ? 'Restock to move back to Idle.' : sel && has && !enough ? 'Insert more coins, or cancel for a refund.' : 'Fine. Also refuse a sale when exact change cannot be made.');
   } },
  tradeoffs: [TR('State pattern', 'Each state is explicit and easy to extend.', 'More classes.'), TR('Enum with a switch', 'Compact for a few states.', 'Every action grows a switch that must stay in step.'),
   TR('Boolean flags', 'Quick to start.', 'Allows impossible combinations.')],
  fixes: [FX('coins are accepted while dispensing', 'Reject them in the Dispensing state.'), FX('there is no change', 'Check change before dispensing, else refund.'),
   FX('two actions arrive at once', 'Synchronize the machine methods.')],
  quiz: [Q('choose', 'Which pattern gives each machine mode its own behaviour?', ['State', 'Singleton', 'Observer'], 0, 'State moves per mode behaviour into classes. Observer is for notifying listeners.'),
   Q('bug', 'What is wrong?', ['Money is not checked before dispensing', 'The method should be private', 'stock must be a boolean'], 0, 'With too little money the item is still given. Check balance >= price first.',
    'void select() {\n  if (stock > 0) {\n    stock--;\n    dispense();\n  }\n}'),
   Q('complete', 'After a cancel in HasMoney, the machine should refund and go to which state?', ['Dispensing', 'SoldOut', 'Idle'], 2, 'Nothing was sold, so it waits for the next customer.')] }));

 if (typeof module !== 'undefined' && module.exports) module.exports = { LESSONS };
 if (typeof window !== 'undefined') (G.AfterhoursFlowLessons ||= []).push(...LESSONS);
})(typeof window === 'undefined' ? globalThis : window);
