// Library search ranking and the instant catalogue preview.
const fs = require('fs'), path = require('path'), assert = require('assert');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

// app.js: searchTracks
const app = read('app.js');
const src = app.slice(app.indexOf('const foldText='), app.indexOf('// While searching, draw'));
const searchTracks = new Function(src + ';return searchTracks')();
const T = (title, artist, album = 'X') => ({ title, artist, album });
const lib = [T('Acoustic Creep Medley', 'Someone'), T('Creep', 'Radiohead', 'Pablo Honey'), T('Halo', 'Beyoncé'), T('Creeping Death', 'Metallica'), T('केसरिया', 'Arijit Singh')];
const names = q => searchTracks(lib, q).map(t => t.title);
assert.deepStrictEqual(names('creep'), ['Creep', 'Creeping Death', 'Acoustic Creep Medley'], 'exact title, then prefix, then contains');
assert.deepStrictEqual(names('creep radiohead'), ['Creep'], 'title and artist together');
assert.deepStrictEqual(names('radiohead  creep'), ['Creep'], 'word order does not matter');
assert.deepStrictEqual(names('beyonce'), ['Halo'], 'accents ignored');
assert.deepStrictEqual(names('केसरिया'), ['केसरिया'], 'Devanagari');
assert.deepStrictEqual(names('zzz'), []);
assert.strictEqual(searchTracks(lib, '  '), lib, 'no query keeps the list');
lib[1].title = 'Karma Police';
assert.deepStrictEqual(names('karma'), ['Karma Police'], 'edited metadata is re-read');

// findall.js: cached answers, previews, one request per search
(async () => {
  const store = new Map(), noop = () => {};
  const el = () => ({ style: {}, dataset: {}, appendChild: noop, addEventListener: noop, remove: noop });
  global.window = { addEventListener: noop };
  global.document = { querySelector: () => null, createElement: el, head: el(), body: el(), addEventListener: noop };
  global.localStorage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  global.setInterval = noop;
  global.CustomEvent = class {};
  let calls = 0;
  const song = (trackName, artistName) => ({ wrapperType: 'track', kind: 'song', trackName, artistName, collectionName: 'A', collectionId: 1, artistId: artistName, trackTimeMillis: 200000 });
  global.fetch = async () => { calls++; return { ok: true, json: async () => ({ results: [song('Creep', 'Radiohead'), song('Halo', 'Beyoncé')] }) }; };
  const load = () => { delete global.window.AfterhoursFind; new Function(read('findall.js'))(); return global.window.AfterhoursFind; };
  let F = load();
  assert.deepStrictEqual(F._preview('creep'), [], 'nothing known yet');
  await Promise.all([F.search('radiohead'), F.search('radiohead')]);
  assert.strictEqual(calls, 1, 'the same search in flight is shared');
  assert.deepStrictEqual(F._preview('radio cre').map(s => s.title), ['Creep']);
  assert.deepStrictEqual(F._preview('beyonce').map(s => s.title), ['Halo']);
  await F.search('radiohead');
  assert.strictEqual(calls, 1, 'repeat search needs no network');
  await new Promise(r => setTimeout(r, 900));
  F = load(); await F.search('radiohead');
  assert.strictEqual(calls, 1, 'still cached after a reload');
  const old = JSON.parse(store.get('afterhours:find-cache-v1')); old[0][1].at -= 4 * 86400000; store.set('afterhours:find-cache-v1', JSON.stringify(old));
  F = load(); await F.search('radiohead');
  assert.strictEqual(calls, 2, 'expired answers are fetched again');
  // The artist a search names: exactly, begun, or misspelled. A song's name is not an artist.
  const by = (...l) => l.map(([t, a]) => T(t, a)), arijit = by(['Kesariya', 'Pritam, Arijit Singh & Amitabh Bhattacharya'], ['Dhun', 'Mithoon & Arijit Singh'], ['Darkhaast (feat. Arijit Singh, Sunidhi Chauhan)', 'Mithoon'], ['Zaalima', 'Arijit Singh']), who = (l, q) => F._artist(l, q)?.name;
  for (const q of ['arijit singh', 'arjit sing', 'arijit', 'songs by arijit singh', 'Arijit Singh songs']) assert.strictEqual(who(arijit, q), 'Arijit Singh', q);
  assert.strictEqual(who(arijit, 'kesariya'), undefined); assert.strictEqual(who(arijit, 'pritam'), undefined, 'one credit is not enough');
  assert.strictEqual(who(by(['a', 'The Velvet Sundown'], ['b', 'The Velvet Sundown'], ['Velvet Sundown', 'Jil Kommer']), 'velvet sundown'), 'The Velvet Sundown');
  assert.strictEqual(who(by(['a', 'Earth, Wind & Fire'], ['b', 'Earth, Wind & Fire']), 'earth wind & fire'), 'Earth, Wind & Fire');
  assert.deepStrictEqual(['ai artists', 'AI music', 'best ai singers', 'ai generated songs', 'ai', 'air songs', 'kali music'].map(F._asksAI), [true, true, true, true, false, false, false]);
  // Album-only versions must not be mistaken for the original.
  assert.equal(F._sameVersion(T('My Name Is', 'Eminem'), T('My Name Is (Instrumental)', 'Eminem')), false);
  assert.equal(F._sameVersion(T('My Name Is', 'Eminem'), T('My Name Is', 'Eminem', 'Instrumental versions')), false);
  assert.equal(F._sameVersion(T('Song (Acoustic)', 'Artist'), T('Song', 'Artist', 'Acoustic sessions')), true);

  // Another version: owning the song is not owning the version, and the original is never sent instead of it.
  global.tracks = [{ ...T('Night Changes', 'One Direction', 'Four'), duration: 226, src: 'x' }]; global.requestedRows = [];
  const own = (title, duration, album = 'Four') => !!F._ownedCopy({ ...T(title, 'One Direction', album), duration });
  assert.deepStrictEqual([own('Night Changes', 227), own('Night Changes', 240), own('Night Changes (Acoustic)', 226), own('Night Changes', 226, 'Acoustic sessions')], [true, false, false, false]);
  const rec = (id, title, duration, album) => ({ id, title, artist: 'One Direction', duration, releases: [{ id: 'r' + id, title: album }] });
  const want = { ...T('Night Changes (Acoustic)', 'One Direction', 'Four'), duration: 226 }, plain = rec('1', 'Night Changes', 226, 'Four');
  assert.strictEqual(F._pick([plain], want, true), null, 'the original is not the acoustic version');
  assert.strictEqual(F._pick([plain, rec('2', 'Night Changes (acoustic version)', 228, 'Four')], want, true).r.id, '2');
  assert.strictEqual(F._pick([plain, rec('3', 'Night Changes', 227, 'Acoustic sessions')], want, true).r.id, '3', 'the release can name the version');
  assert.strictEqual(F._pick([rec('4', 'Night Changes (live)', 226, 'Four')], { ...want, title: 'Night Changes' }, true), null);
  delete global.tracks; delete global.requestedRows;

  // A failed network request for an old query must never invoke fallback during the new query's debounce.
  const handlers = {};
  const input = { value: '', addEventListener: (event, fn) => { handlers[event] = fn; } };
  global.document.querySelector = sel => sel === '#search' ? input : null;
  let fallbackCalls = [];
  global.window.AfterhoursAcquire = { search: (v, options) => fallbackCalls.push([v, options]), clear: noop };
  let rejectOld;
  global.fetch = () => new Promise((_, reject) => { rejectOld = reject; });
  F = load();
  const oldSearch = F.search('my na');
  input.value = 'my name is'; handlers.input();
  rejectOld(new Error('old request failed')); await oldSearch;
  assert.equal(input.value, 'my name is');
  assert.deepStrictEqual(fallbackCalls, [], 'stale failure cannot trigger fallback');
  F.clear();
  global.fetch = async () => { throw new Error('current request failed'); };
  await F.search('new query');
  assert.deepStrictEqual(fallbackCalls, [['new query', { updateInput: false }]], 'current fallback does not update the input');
  assert.equal(input.value, 'new query');
  global.document.activeElement = input;
  input.value = 'abc'; handlers.input();
  await F.search('ab'); await F.search('a');
  assert.equal(input.value, 'abc', 'programmatic searches cannot rewind a focused draft');
  input.value = 'ab'; handlers.input();
  assert.equal(input.value, 'ab', 'real backspace is preserved');
  handlers.compositionstart();
  input.value='के'; handlers.input({isComposing:true});
  handlers.keydown({key:'Enter',isComposing:true});
  await F.search('a');
  assert.equal(input.value,'के');
  handlers.compositionend(); F.clear();
  let signal, finish;
  global.fetch = (_, options) => new Promise(resolve => { signal = options.signal; finish = resolve; });
  input.value = 'ab';
  const pending = F.search('ab');
  input.value = 'abc'; handlers.input();
  assert(signal.aborted, 'old request cancelled before debounce');
  finish({ok:true,json:async()=>({results:[]})}); await pending;
  assert.equal(input.value, 'abc');
  F.clear();
  console.log('search: ok');
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
