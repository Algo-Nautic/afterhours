'use strict';
// trending.js: what is popular now. The song chart is what people play most on Apple Music, read by your importer (ops-render/charts.mjs)
// because Apple turns web pages away; without it, what people buy most on iTunes. Previews and prices come from Apple’s catalogue, and free
// full songs from Audius, where artists publish them for anyone to play. Fresh when you open the app; nothing runs in the background.
// You try a song, then download it (findall.js: your one-tap confirmation, the exact recording, your importer), buy it, or add the file.
(function (G) {
 const HOURS = 6, MAX_WANT = 200;
 const text = v => typeof v === 'string' ? v.trim().slice(0, 300) : '', list = v => Array.isArray(v) ? v : v ? [v] : [];
 // Pure. Apple’s feed to plain songs; anything without a name is left out.
 function chart(feed) {
  return list(feed?.feed?.entry).map((e, i) => {
   const links = list(e.link).map(l => l?.attributes || {}), art = list(e['im:image']).at(-1)?.label;
   return { id: 'ap:' + text(e.id?.attributes?.['im:id']), kind: 'preview', rank: i + 1, title: text(e['im:name']?.label), by: text(e['im:artist']?.label), album: text(e['im:collection']?.['im:name']?.label), genre: text(e.category?.attributes?.label), price: text(e['im:price']?.label).replace(/\u00a0/g, ' '),
    art: text(art).replace(/\/\d+x\d+bb\.png$/, '/300x300bb.jpg'), url: links.find(l => l.rel === 'enclosure')?.href || '', link: links.find(l => l.rel === 'alternate')?.href || '', date: Date.parse(e['im:releaseDate']?.label || '') || 0 };
  }).filter(x => x.title && x.by && x.id.length > 3);
 }
 // Pure. The most played songs, from the importer, with what Apple’s catalogue says about each: preview, album, price. A song that is not sold has no shop link.
 const money = (v, c) => { try { return v > 0 ? new Intl.NumberFormat('en', { style: 'currency', currency: c, minimumFractionDigits: v % 1 ? 2 : 0 }).format(v) : ''; } catch { return ''; } };
 const https = v => /^https:\/\//.test(text(v)) ? v : '';
 function played(items, found) {
  const by = new Map(list(found?.results).map(x => [String(x?.trackId), x]));
  return list(items).filter(x => x && /^\d+$/.test(x.id)).map((x, i) => { const c = by.get(x.id) || {}, price = money(c.trackPrice, c.currency);
   return { id: 'ap:' + x.id, kind: 'preview', rank: Number(x.rank) || i + 1, title: text(x.title), by: text(x.artist), album: text(c.collectionName), genre: text(c.primaryGenreName) || text(x.genre), price, art: https(x.art).replace(/\/\d+x\d+bb\./, '/300x300bb.'), url: https(c.previewUrl), link: price ? https(c.trackViewUrl) || https(x.link) : '', date: Date.parse(x.date || '') || 0 }; }).filter(x => x.title && x.by);
 }
 // Pure. The chart as it was on the days you opened the app, a week back: {day: {id: place}}. What is new or has climbed since the oldest of them.
 const dayOf = at => new Date(at).toISOString().slice(0, 10);
 function moves(rows, days, now = Date.now()) {
  const today = dayOf(now), from = dayOf(now - 7 * 864e5), d = Object.keys(days || {}).filter(k => k >= from && k < today).sort()[0], was = d && days[d];
  return rows.map(r => !was ? r : !was[r.id] ? { ...r, fresh: true } : was[r.id] - r.rank >= 10 ? { ...r, up: was[r.id] - r.rank } : r);
 }
 const keepDay = (rows, days, now = Date.now()) => { const from = dayOf(now - 7 * 864e5); return { ...Object.fromEntries(Object.entries(days || {}).filter(([k]) => k >= from)), [dayOf(now)]: Object.fromEntries(rows.map(r => [r.id, r.rank])) }; };
 // Pure. Famous songs you do not have, in turn: two in your styles or by your artists from here, one from abroad, and one of the biggest hits here whatever your taste.
 // An artist you skip keeps a song out, unless one you like is on it too.
 function famous(here, abroad, T, E, { have = () => false, refused = () => false, limit = 12 } = {}) {
  const said = r => E.credits(r.by, T?.known).map(n => T?.am.get(E.N(n))?.score || 0), fit = r => T ? Math.max(0, ...said(r)) / T.maxA * 2 + E.genre(r.genre, T) : 0;
  const local = new Set(here.map(r => E.songKey(r.title, r.by))), all = [...here, ...abroad.filter(r => !local.has(E.songKey(r.title, r.by))).map(r => ({ ...r, abroad: true }))].filter(r => { const s = said(r); return Math.max(0, ...s) > 0 || Math.min(0, ...s) === 0; }).map(r => ({ r, f: fit(r) }));
  const liked = all.filter(x => x.f >= .3).sort((a, b) => b.f - b.r.rank / 200 - (a.f - a.r.rank / 200)).map(x => x.r), near = liked.filter(r => !r.abroad), away = liked.filter(r => r.abroad), big = all.filter(x => !x.r.abroad).map(x => x.r), far = all.filter(x => x.r.abroad).map(x => x.r);
  const out = [], seen = new Set(), per = new Map(), turn = [near, near, away, big];
  const next = l => { for (let r; (r = l.shift());) { const k = E.songKey(r.title, r.by), a = E.N(E.lead(r.by)); if (seen.has(k) || (per.get(a) || 0) >= 2 || refused(r) || have(r)) continue; seen.add(k); per.set(a, (per.get(a) || 0) + 1); return r; } };
  for (let i = 0; out.length < limit; i++) { const r = [turn[i % turn.length], near, away, big, far].reduce((got, l) => got || next(l), null); if (!r) break; out.push(r); }
  return out;
 }
 function free(data) {
  return list(data?.data).filter(t => t && t.is_streamable && !t.is_stream_gated && !t.is_unlisted && !t.is_delete && /^[A-Za-z0-9]+$/.test(t.id || '')).map((t, i) => ({ id: 'au:' + t.id, kind: 'song', rank: i + 1, title: text(t.title), by: text(t.user?.name), genre: text(t.genre), art: text(t.artwork?.['480x480']), url: 'https://api.audius.co/v1/tracks/' + t.id + '/stream', link: /^\/[^/]/.test(t.permalink || '') ? 'https://audius.co' + t.permalink : '', duration: Number(t.duration) || 0 })).filter(x => x.title && x.by);
 }
 const fold = s => String(s ?? '').normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
 const names = s => String(s ?? '').split(/\s*(?:,|;|&|\bfeat\.?|\bft\.|\bfeaturing\b|\bx\b)\s*/i).map(fold).filter(Boolean);
 // Artists you really played: name -> plays.
 function loved(plays) { const m = new Map(); for (const r of Object.values(plays || {})) for (const n of names(r?.artist)) m.set(n, (m.get(n) || 0) + (Number(r.count) || 0)); return m; }
 // Songs by artists you play come first, most played first; the rest keep the chart’s order.
 // With a taste (taste-engine.js): favourites lead, then your genres move up, and artists you skip or hid go last.
 function order(rows, love, T, E) {
  const score = r => Math.max(0, ...names(r.by).map(n => love.get(n) || 0)), said = r => names(r.by).map(n => T.am.get(n)?.score || 0);
  const place = r => { if (!T) return [r.yours, r.rank]; const s = said(r), hi = Math.max(0, ...s); return Math.min(0, ...s) < 0 && !hi ? [-1, r.rank] : [hi, r.rank - 40 * E.genre(r.genre, T)]; };
  return rows.map(r => ({ ...r, yours: score(r) })).map(r => ({ r, p: place(r) })).sort((a, b) => b.p[0] - a.p[0] || a.p[1] - b.p[1] || a.r.rank - b.r.rank).map(x => x.r);
 }
 const genres = rows => { const m = new Map(); for (const r of rows) if (r.genre) m.set(r.genre, (m.get(r.genre) || 0) + 1); return [...m].sort((a, b) => b[1] - a[1]).map(x => x[0]).slice(0, 8); };
 if (typeof module !== 'undefined' && module.exports) module.exports = { chart, played, moves, keepDay, famous, free, loved, order, genres };
 const O = G.AfterhoursOutside; if (typeof window === 'undefined' || !O) return;
 let data = get('trending-v1', null), want = get('want-v1', []), tab = 'chart', genre = '', busy = false, failed = false, tried = 0; if (data?.country !== O.country) data = null; let days = get('chart-days-v1', {}); if (!days || typeof days !== 'object' || days.country !== O.country) days = { country: O.country }; if (!Array.isArray(want)) want = [];
 const plays = () => { try { return G.AfterhoursTasteAdapter?.journal()?.tracks; } catch { return null; } };
 let tasteNow = null, tasteAt = 0, tasteOf = 0; // worked out at most once a minute: the shelf is drawn often, also while a song starts
 const heard = () => Object.keys(plays() || {}).length, grown = n => Math.abs(heard() - n) > 9; // your history from other devices comes a little later than the songs
 const taste = () => { if (Date.now() - tasteAt < 6e4 && !grown(tasteOf)) return tasteNow; try { const a = G.AfterhoursTasteAdapter, E = G.AfterhoursTasteEngine, l = a?.library() || []; if (!E || !l.length) return null; tasteNow = E.build({ library: l, journal: a.journal(), key: a.key, liked: a.favorite }); tasteAt = Date.now(); tasteOf = heard(); } catch { tasteNow = null; } return tasteNow; };
 const mine = r => { try { return G.AfterhoursAcquire?.libraryTrack?.({ title: r.title, artist: r.by }) || G.AfterhoursFind?.have({ title: r.title, artist: r.by, album: r.album }) || null; } catch { return null; } };
 const wanted = id => want.some(x => x.id === id), rowsNow = () => order(data?.chart || [], loved(plays()), taste(), G.AfterhoursTasteEngine);
 const APPLE = 'https://itunes.apple.com/', put = x => { data = { country: O.country, chart: [], abroad: [], free: [], ...data, ...x, at: x.chart ? Date.now() : data?.at || Date.now() }; listAt = 0; save('trending-v1', data); again(); };
 const bought = c => O.json(`${APPLE}${c}/rss/topsongs/limit=100/json`).then(chart);
 // The importer may have to wake first, which takes up to a minute.
 async function most(c) {
  const ask = G.AfterhoursTracker?.chart; if (!ask) return null; let t; const items = await Promise.race([ask(c), new Promise(r => { t = setTimeout(r, 9e4, null); })]).finally(() => clearTimeout(t)); if (!items?.length) return null;
  const rows = played(items, await O.json(`${APPLE}lookup?id=${items.map(x => x.id).join(',')}&country=${c}`)), now = moves(rows, days[c]);
  days = { ...days, [c]: keepDay(rows, days[c]) }; save('chart-days-v1', days); return now;
 }
 const old = () => !data || Date.now() - data.at > (data.played ? HOURS * 36e5 : 36e5);
 let running = null;
 function refresh(force) {
  if (busy) return running; if (document.hidden || (globalThis.AfterhoursNetwork?.offline() ?? navigator.onLine === false) || !force && !old() || !force && Date.now() - tried < 6e4) return Promise.resolve(); busy = true; tried = Date.now(); again();
  return running = load().catch(e => console.warn('trending', e)).finally(() => { busy = false; again(); });
 }
 async function load() {
  const far = O.country === 'us' ? null : 'us', song = most(O.country).catch(() => null), none = () => null;
  // What people buy is there at once: it stands in until the better chart comes, or when it does not.
  const quick = data?.played && Date.now() - data.at < 2 * 864e5 ? null : Promise.all([bought(O.country).catch(none), far && bought(far).catch(none)]).then(([a, b]) => { if (a?.length) put({ chart: a, abroad: b || [], played: false }); return a?.length; });
  const full = O.json('https://api.audius.co/v1/tracks/trending?limit=50&time=week').then(free).then(l => { if (l.length) put({ free: l }); return l.length; }).catch(none);
  const ready = await quick, got = await song;
  if (got) { const b = far && await most(far).catch(none); put({ chart: got, abroad: b || (data?.abroad || []), played: true }); }
  failed = !await full && !ready && !got && !data;
 }
 function toggleWant(r) { want = wanted(r.id) ? want.filter(x => x.id !== r.id) : [{ id: r.id, kind: r.kind, rank: r.rank, title: r.title, by: r.by, album: r.album, genre: r.genre, price: r.price, art: r.art, url: r.url, link: r.link }, ...want].slice(0, MAX_WANT); save('want-v1', want); again(); }
 // Download: only chart songs, which have a known recording to look for. Free Audius songs play in full where they are.
 const others = []; // songs shown on other pages, such as Picked for you
 const looking = new Set(), canGet = r => r.kind === 'preview' && !!G.AfterhoursFind?.download;
 const getState = r => looking.has(r.id) ? { label: 'Finding…', cls: 'busy' } : G.AfterhoursFind?.status(r.id) || { label: '⤓', cls: '' };
 const getName = (r, s) => s.label === '⤓' ? 'Download ' + r.title + ' by ' + r.by : r.title + ': ' + (s.error || s.label);
 const getButton = (r, cls) => { const s = getState(r); return `<button type="button" class="${cls} ${s.cls}" data-get="${esc(r.id)}" aria-label="${esc(getName(r, s))}" title="${esc(s.error || 'Download')}">${esc(s.label)}</button>`; };
 async function download(r) {
  if (looking.has(r.id)) return; if (mine(r)) return playMine(r); const F = G.AfterhoursFind, was = F.status(r.id);
  if (was) { document.querySelector('#outNow[open]')?.close(); return F.download(was.song); }
  let seconds = null; looking.add(r.id); syncGets();
  // The chart does not say how long a song is; its length picks the right recording.
  try { const d = await O.json(`https://itunes.apple.com/lookup?id=${encodeURIComponent(r.id.slice(3))}&country=${O.country}`); seconds = Math.round(d.results?.[0]?.trackTimeMillis / 1000) || null; } catch {}
  looking.delete(r.id); syncGets();
  return F.download({ title: r.title, artist: r.by, album: r.album || '', duration: seconds, art: r.art, ref: r.id });
 }
 // Progress changes every few seconds: only the buttons are touched, so the list keeps its place and the finger its target.
 function syncGets() {
  const all = new Map([...others.flatMap(f => f()), ...(data?.chart || []), ...want].map(r => [r.id, r])); let landed = false;
  for (const b of document.querySelectorAll('[data-get]')) { const r = all.get(b.dataset.get); if (!r) continue; const s = getState(r); if (b.textContent === s.label) continue; if (s.label === '⤓' && mine(r)) { landed = true; continue; }
   b.textContent = s.label; b.classList.toggle('busy', s.cls === 'busy'); b.classList.toggle('fail', s.cls === 'fail'); b.setAttribute('aria-label', getName(r, s)); b.title = s.error || 'Download'; }
  if (landed) again(); O.repaint();
 }
 addEventListener('afterhours:find', syncGets);
 // The iTunes Store sells the file itself; a Music subscription would not give you one.
 const shop = r => { try { const u = new URL(r.link); u.searchParams.set('app', 'itunes'); return u.href; } catch { return ''; } };
 const actions = r => () => mine(r) ? [{ label: '▶ Play yours', main: true, run: () => playMine(r) }] : [canGet(r) && { label: getState(r).label === '⤓' ? '⤓ Download' : getState(r).label, main: true, run: () => download(r) }, r.link && (r.kind === 'preview' ? { label: 'Buy' + (r.price ? ' · ' + r.price : ''), href: shop(r) } : { label: 'Open on Audius', href: r.link, main: true }), { label: wanted(r.id) ? '♥︎ On your list' : '♡ Want it', run: () => toggleWant(r) }, r.refuse && { label: 'Not for me', run: r.refuse }, { label: '＋ Add the file', run: () => addFile() }].filter(Boolean);
 const itemOf = r => ({ ...r, note: r.kind === 'preview' ? '30-second preview' : 'Full song, free on Audius', actions: actions(r) });
 const playMine = r => { const t = mine(r); if (t) { O.close({ back: false }); playTrack(t); } };
 const addFile = () => { document.querySelector('#outNow[open]')?.close(); const d = document.getElementById('importDialog'); if (d && !d.open) d.showModal(); };
 function tryIt(id, rows) { const l = rows.filter(r => r.url).map(itemOf), it = l.find(x => x.id === id); if (it) O.play(it, l); else toast('No preview for this song'); }
 const style = document.createElement('style');
 style.textContent = 'html.out-page main.main>:is(#home,#studio,#libraryListing,#availabilityTabs){display:none!important}#outPage[hidden]{display:none}#outPage{padding-bottom:var(--s5)}#outPage h1{font-size:28px;letter-spacing:-.8px;margin:0 0 var(--s1)}#outPage h2{font-size:20px;margin:var(--s5) 0 var(--s2)}#outPage .o-sub{color:var(--ink-2);font-size:var(--t-m);margin:0 0 var(--s4)}'
  + '.o-chips{display:flex;gap:var(--s2);overflow-x:auto;scrollbar-width:none;margin:0 0 var(--s3)}.o-chips::-webkit-scrollbar{display:none}.o-chips button{flex:none;min-height:44px;padding:0 var(--s4);border-radius:99px;border:1px solid var(--edge);background:var(--surface-1);color:var(--ink-2);font-size:13px;font-weight:600}.o-chips button[aria-pressed=true]{background:var(--accent);border-color:transparent;color:#14180f}'
  + '.o-row{display:flex;align-items:center;gap:var(--s2);min-height:64px;border-bottom:1px solid var(--edge)}.o-row.on b{color:var(--accent)}.o-try{flex:1;min-width:0;display:flex;align-items:center;gap:var(--s3);min-height:60px;padding:0;border:0;background:none;color:inherit;text-align:left}.o-try i{flex:none;width:22px;text-align:center;font-style:normal;font-size:var(--t-s);color:var(--ink-2)}.o-try>span:last-child{min-width:0}'
  + '.o-row b,.o-row small{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.o-row b{font-size:var(--t-m)}.o-row small{font-size:var(--t-s);color:var(--ink-2)}.o-row .o-get{flex:none;display:inline-grid;place-items:center;min-width:44px;min-height:44px;padding:0 var(--s2);border:0;background:none;color:var(--ink);font-size:13px;font-weight:700;text-decoration:none;white-space:nowrap}@media(max-width:560px){.o-row [data-get]+a.o-get{display:none}}.o-get.busy,.o-dl.busy{color:var(--ink-2)!important;font-size:12px!important}.o-get.fail,.o-dl.fail{color:#ffb3b3!important;font-size:12px!important}.o-row .o-get[aria-pressed=true],.o-row .o-own{color:var(--accent)}'
  + '.o-shelf{margin:var(--s4) 0 0}.o-shelf[hidden]{display:none}.o-head{display:flex;align-items:center;justify-content:space-between;gap:var(--s2)}.o-head h2{font-size:20px;margin:0}.o-head button{min-height:44px;padding:0 var(--s2);border:0;background:none;color:var(--ink-2);font-size:13px;font-weight:600}.o-cards{display:flex;gap:var(--s3);overflow-x:auto;scrollbar-width:none;padding:var(--s1) 0}.o-cards::-webkit-scrollbar{display:none}'
  + '.o-card{flex:0 0 132px;min-width:0;max-width:132px;padding:0;border:0;background:none;color:inherit;text-align:left}.o-card{position:relative}.o-card .o-tap{display:block;width:100%;padding:0;border:0;background:none;color:inherit;text-align:left}.o-card .o-dl{position:absolute;right:4px;top:84px;min-width:44px;height:44px;padding:0 var(--s2);border:0;border-radius:99px;background:#101014d9;color:#fff;font-size:17px;font-weight:700}.o-card .out-art{width:132px;height:132px;border-radius:var(--r2);font-size:34px}.o-card b,.o-card small{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.o-card b{margin-top:var(--s2);font-size:var(--t-m)}.o-card small{font-size:var(--t-s);color:var(--ink-2)}.o-card.on b{color:var(--accent)}';
 document.head.append(style);
 const moved = r => r.fresh ? 'New' : r.up ? '↑ ' + r.up : '';
 const row = r => { const own = mine(r), on = O.on(r.id), going = O.playing(r.id); return `<div class="o-row${on ? ' on' : ''}"><button type="button" class="o-try" data-try="${esc(r.id)}" aria-label="${going ? 'Pause' : r.kind === 'preview' ? 'Play a preview of' : 'Play'} ${esc(r.title)} by ${esc(r.by)}"><i>${going ? '♫' : r.rank}</i>${O.cover(r)}<span><b>${esc(r.title)}</b><small>${esc([r.by, r.yours ? 'you play them' : r.genre, moved(r)].filter(Boolean).join(' · '))}</small></span></button>`
  + (own ? `<button type="button" class="o-get o-own" data-own="${esc(r.id)}" aria-label="Play your copy of ${esc(r.title)}">▶ Yours</button>` : `<button type="button" class="o-get" data-want="${esc(r.id)}" aria-pressed="${wanted(r.id)}" aria-label="Want ${esc(r.title)}">${wanted(r.id) ? '♥︎' : '♡'}</button>${canGet(r) ? getButton(r, 'o-get') : ''}${r.link ? `<a class="o-get" href="${esc(r.kind === 'preview' ? shop(r) : r.link)}" target="_blank" rel="noopener noreferrer" aria-label="${r.kind === 'preview' ? 'Buy' : 'Open'} ${esc(r.title)}">${r.kind === 'preview' ? esc(r.price || 'Buy') : 'Open'}</a>` : ''}`) + '</div>'; };
 const shown = () => tab === 'want' ? want.map((r, i) => ({ ...r, rank: i + 1 })) : tab === 'free' ? data?.free || [] : rowsNow().filter(r => !genre || r.genre === genre);
 function draw(el) {
  const rows = shown(), g = genres(data?.chart || []), chip = (k, v, label, p) => `<button type="button" data-${k}="${esc(v)}" aria-pressed="${p}">${esc(label)}</button>`;
  const y = el.querySelector('.o-chips')?.scrollLeft || 0;
  el.innerHTML = `<h1>Trending</h1><p class="o-sub">${tab === 'free' ? 'Full songs from independent artists, free to play on Audius.' : tab === 'want' ? 'Songs you want to own. Buy the file, then add it to your vault.' : (data?.played ? 'Most played on Apple Music in ' : 'Most bought on iTunes in ') + esc(O.placeName) + ' right now. Tap to hear 30 seconds.'}</p><div class="o-chips" role="group" aria-label="Show">${chip('tab', 'chart', 'Top songs', tab === 'chart' && !genre)}${chip('tab', 'free', 'Full songs, free', tab === 'free')}${chip('tab', 'want', 'Your list' + (want.length ? ' · ' + want.length : ''), tab === 'want')}${g.map(x => chip('genre', x, x, tab === 'chart' && genre === x)).join('')}</div>`
   + (rows.length ? `<div class="o-chips"><button type="button" data-all>▶ ${tab === 'free' ? 'Play all' : 'Play all previews'}</button>${tab === 'want' ? '<button type="button" data-add>＋ Add files I bought</button>' : ''}</div>` + rows.map(row).join('') : `<p class="o-sub" role="status">${tab === 'want' ? 'Nothing here yet. Tap ♡ on a song you want.' : busy ? 'Loading what’s popular…' : (globalThis.AfterhoursNetwork?.offline() ?? navigator.onLine === false) ? 'You’re offline. This comes back with a connection.' : failed ? 'Couldn’t load this right now. <button type="button" class="out-act" data-again>Try again</button>' : 'Nothing to show right now.'}</p>`);
  el.querySelector('.o-chips').scrollLeft = y; refresh();
 }
 function click(e) {
  const t = k => e.target.closest('[data-' + k + ']')?.dataset[k], rows = shown(); let v;
  if ((v = t('try')) !== undefined) tryIt(v, rows); else if ((v = t('get')) !== undefined) download(rows.find(r => r.id === v)); else if ((v = t('own')) !== undefined) playMine(rows.find(r => r.id === v)); else if ((v = t('want')) !== undefined) { toggleWant(rows.find(r => r.id === v)); [...document.querySelectorAll('#outPage [data-want]')].find(b => b.dataset.want === v)?.focus({ preventScroll: true }); }
  else if ((v = t('tab')) !== undefined) { tab = v; genre = ''; again(); } else if ((v = t('genre')) !== undefined) { tab = 'chart'; genre = genre === v ? '' : v; again(); } else if (t('all') !== undefined) { const r = rows.find(x => x.url); if (r) tryIt(r.id, rows); } else if (t('add') !== undefined) addFile(); else if (t('again') !== undefined) refresh(true);
 }
 O.page('trending', { title: () => 'Trending', draw, click });
 const home = document.getElementById('experienceHome'), box = document.createElement('section'); box.className = 'o-shelf'; box.hidden = true; box.setAttribute('aria-label', 'Famous now');
 box.innerHTML = '<div class="o-head"><h2>Famous now</h2><button type="button" data-see>See all</button></div><div class="o-cards"></div>'; const pins = home?.querySelector('.pins'); pins ? pins.after(box) : home?.append(box); let sig = '';
 const card = (r, why = '') => `<div class="o-card${O.on(r.id) ? ' on' : ''}"><button type="button" class="o-tap" data-try="${esc(r.id)}" aria-label="${O.playing(r.id) ? 'Pause' : 'Play a preview of'} ${esc(r.title)} by ${esc(r.by)}">${O.cover(r)}<b>${esc(r.title)}</b><small>${r.yours ? '★ ' : ''}${esc(r.by)}</small>${why ? `<small>${esc(why)}</small>` : ''}</button>${canGet(r) && !mine(r) ? getButton(r, 'o-dl') : ''}</div>`;
 const press = (e, rows) => { const g = e.target.closest('[data-get]'); if (g) return void download(rows.find(r => r.id === g.dataset.get)); const b = e.target.closest('[data-try]'); if (b) tryIt(b.dataset.try, rows); };
 // Worked out at most once a minute, and again when the chart changes or you turn a song down.
 let famousNow = [], listAt = 0, listOf = -1, listHeard = 0; const P = () => G.AfterhoursPicked, place = r => '#' + r.rank + ' in ' + (r.abroad ? 'the US' : O.placeName) + (moved(r) ? ' · ' + moved(r) : '');
 const turnDown = r => { P()?.refuse(r); listAt = 0; again(); };
 const famousRows = () => { if (Date.now() - listAt > 6e4 || listOf !== tracks.length || grown(listHeard)) { listAt = Date.now(); listHeard = heard(); listOf = tracks.length; famousNow = famous(data?.chart || [], data?.abroad || [], taste(), G.AfterhoursTasteEngine, { have: r => !!mine(r), refused: r => !!P()?.refused(r) }).map(r => ({ ...r, ...(P() && { refuse: () => turnDown(r) }) })); } return famousNow; };
 others.push(() => famousNow);
 function paint() {
  if (view !== 'home') return; const rows = famousRows(), s = JSON.stringify(rows.map(r => [r.id, O.playing(r.id), place(r), !!mine(r)])); if (s === sig) return; sig = s; box.hidden = !rows.length;
  box.querySelector('.o-cards').innerHTML = rows.map(r => card(r, place(r))).join('');
 }
 box.addEventListener('click', e => { if (e.target.closest('[data-see]')) return G.AfterhoursConnect.go('trending'); press(e, famousRows()); });
 function again() { try { paint(); if (view === 'trending' || view === 'new') O.paint(); } catch (e) { console.warn('trending', e); } }
 let last = ''; addEventListener('afterhours:outside', e => { const s = e.detail.id + e.detail.playing; if (s !== last) { last = s; again(); } });
 document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); }); for (const s of [6, 15]) setTimeout(again, s * 1e3); setTimeout(refresh, 2500); // after your library has had the connection first
 G.AfterhoursTrending = Object.freeze({ paint, refresh, rows: async () => { await refresh(); return [...(data?.chart || []), ...(data?.abroad || [])]; }, card, click: press, source: f => others.push(f), label: r => getState(r).label });
})(typeof window === 'undefined' ? globalThis : window);
