'use strict';
// podcasts.js: find shows, follow them, stream episodes, go on where you stopped (on every device), and save episodes for offline.
// Shows and episodes come from Apple’s public directory; the sound comes straight from each show’s own host. New episodes are
// checked on open, on returning online or to the app, and on demand. Kept apart from music: nothing here enters your queue, history or taste.
(function (G) {
 const MAX = 400, DAY = 864e5, text = (v, n = 300) => typeof v === 'string' ? v.trim().slice(0, n) : '', list = v => Array.isArray(v) ? v : v ? [v] : [], num = v => /^\d{1,20}$/.test(String(v ?? '')) ? String(v) : '';
 const small = u => text(u, 500).replace(/\/\d+x\d+bb(-\d+)?\.(png|jpg)$/, '/300x300bb.jpg');
 // Pure: Apple’s answers to plain shows and episodes.
 const show = r => ({ id: num(r?.collectionId || r?.trackId), name: text(r?.collectionName || r?.trackName), by: text(r?.artistName), art: small(r?.artworkUrl600 || r?.artworkUrl100) });
 const found = d => list(d?.results).filter(r => r?.kind === 'podcast').map(show).filter(x => x.id && x.name);
 const top = d => list(d?.feed?.entry).map(e => ({ id: num(e?.id?.attributes?.['im:id']), name: text(e?.['im:name']?.label), by: text(e?.['im:artist']?.label), art: small(list(e?.['im:image']).at(-1)?.label) })).filter(x => x.id && x.name);
 function episodes(d) {
  const seen = new Set();
  return list(d?.results).filter(r => r?.kind === 'podcast-episode' && r.episodeUrl && r.episodeContentType !== 'video').map(r => ({ id: num(r.trackId), show: num(r.collectionId), title: text(r.trackName), url: text(r.episodeUrl, 2000), at: Date.parse(r.releaseDate) || 0, dur: Math.round((Number(r.trackTimeMillis) || 0) / 1000), about: text(r.description, 4000) }))
   .filter(e => e.id && e.title && !seen.has(e.id) && seen.add(e.id)).sort((a, b) => b.at - a.at);
 }
 // One document for every device: 's:<show>' = followed (gone: 1 after unfollowing), 'e:<episode>' = your place. The oldest places go first when it is full.
 function trim(doc, max = MAX) { const all = Object.entries(doc || {}).filter(([k, v]) => /^[se]:\d+$/.test(k) && v && typeof v === 'object'), keep = all.filter(([k]) => k[0] === 's'), eps = all.filter(([k]) => k[0] === 'e').sort((a, b) => (b[1].at || 0) - (a[1].at || 0)); return Object.fromEntries([...keep, ...eps.slice(0, Math.max(0, max - keep.length))]); }
 const follows = doc => Object.entries(doc).filter(([k, v]) => k[0] === 's' && !v.gone).map(([k, v]) => ({ id: k.slice(2), name: text(v.name), by: text(v.by), art: text(v.art, 500), since: Number(v.since) || 0 })).filter(x => x.name).sort((a, b) => a.name.localeCompare(b.name));
 // Episodes that came out in the last two weeks and that you have not started, newest first.
 function fresh(eps, doc, now) {
  const seen = new Set();
  return eps.filter(e => e?.id && now - e.at < 14 * DAY && !doc['e:' + e.id])
   .sort((a, b) => b.at - a.at).filter(e => !seen.has(e.id) && seen.add(e.id));
 }
 const going = doc => Object.entries(doc).filter(([k, v]) => k[0] === 'e' && !v.done && v.pos > 10 && v.e?.url).sort((a, b) => b[1].at - a[1].at).map(([k, v]) => ({ ...v.e, id: k.slice(2), pos: v.pos }));
 const isDone = (at, dur, ended) => !!ended || dur > 0 && at > dur - Math.min(60, dur * .05);
 if (typeof module !== 'undefined' && module.exports) module.exports = { found, top, episodes, trim, follows, fresh, going, isDone };
 const O = G.AfterhoursOutside; if (typeof window === 'undefined' || !O) return;
 const STORE = 'afterhours-podcasts-v1', $ = id => document.getElementById(id), C = () => G.AfterhoursConnect;
 let doc = trim(get('podcasts-v1', {})), cache = get('podcast-episodes-v1', {}) || {}, tops = get('podcast-top-v1', null), kept = get('podcast-kept-v1', {}) || {}, about = new Map(), query = '', hits = null, hitState = '', oldest = false, limit = 40, job = 0, checking = false, tried = {};
 if (typeof cache !== 'object' || Array.isArray(cache)) cache = {}; if (typeof kept !== 'object' || Array.isArray(kept)) kept = {}; if (tops?.country !== O.country) tops = null;
 const full = new Map(), loading = new Map(), saving = new Map();
 const sync = G.AfterhoursSync?.doc('podcasts-v1', { local: () => doc, merge: (l, r) => { const m = G.AfterhoursSync.mergeStamped(l, r); return { ...m, value: trim(m.value) }; }, apply: v => { doc = trim(v); save('podcasts-v1', doc); again(); } });
 const keep = () => { doc = trim(doc); save('podcasts-v1', doc); sync?.changed(); };
 const followed = id => { const s = doc['s:' + id]; return !!s && !s.gone; };
 const showOf = id => { const s = doc['s:' + id]; return s?.name ? { id, name: s.name, by: s.by, art: s.art } : about.get(id) || null; };
 const know = l => { for (const s of l) about.set(s.id, s); return l; }; if (tops) know(tops.list || []);
 function follow(id) {
  const s = showOf(id); if (!s) return; const on = !followed(id); doc['s:' + id] = { at: Date.now(), name: s.name, by: s.by, art: s.art, since: Date.now(), ...(on ? {} : { gone: 1 }) }; keep(); again();
  C().notify(on ? 'Following ' + s.name : 'Unfollowed ' + s.name, 'Undo', () => { doc['s:' + id] = { ...doc['s:' + id], at: Date.now(), gone: on ? 1 : undefined }; keep(); again(); });
 }

 // ---------- episodes ----------
 const slim = e => ({ id: e.id, show: e.show, title: e.title, url: e.url, at: e.at, dur: e.dur });
 function load(id) {
  if (loading.has(id)) return loading.get(id);
  const p = O.json(`https://itunes.apple.com/lookup?id=${id}&country=${O.country}&entity=podcastEpisode&limit=200`).then(d => {
   const shows = found(d), l = episodes(d).filter(e => !e.show || e.show === id);
   // Do not replace a usable list with a blank, unrelated or malformed directory response.
   if (!l.length && (full.get(id)?.length || cache[id]?.list?.length || !shows.some(s => s.id === id))) throw Error('No episode data');
   know(shows); full.set(id, l); if (followed(id)) { cache[id] = { at: Date.now(), list: l.slice(0, 20).map(slim) }; for (const k of Object.keys(cache)) if (!followed(k)) delete cache[k]; save('podcast-episodes-v1', cache); } return l;
  }).finally(() => { loading.delete(id); }); loading.set(id, p); return p;
 }
 // A single paced queue covers automatic and manual refreshes. A detail page
 // requesting the same show shares load()'s promise.
 const failed = new Set();
 let progress = '', lastManual = 0, cooldown;
 const online = () => !(globalThis.AfterhoursNetwork?.offline() ?? navigator.onLine === false);
 const cooling = () => lastManual && Date.now() - lastManual < 30000;
 async function check(manual = false) {
  if (checking || document.hidden || !online() || (manual && cooling())) return;
  const due = follows(doc).filter(({id}) => manual ||
   (Date.now() - (cache[id]?.at || 0) >= 3 * 36e5 && Date.now() - (tried[id] || 0) >= 6e5));
  if (!due.length) return;
  checking = true;
  if (manual) {
   lastManual = Date.now();
   clearTimeout(cooldown);
   cooldown = setTimeout(again, 30100);
  }
  try {
   for (const [i, {id}] of due.entries()) {
    if (i) await new Promise(r => setTimeout(r, 3500));
    if (document.hidden || !online()) break;
    if (!followed(id)) continue;
    progress = 'Checking show ' + (i + 1) + ' of ' + due.length + '…';
    again();
    tried[id] = Date.now();
    try { await load(id); failed.delete(id); }
    catch { failed.add(id); }
   }
  } finally { checking = false; progress = ''; again(); }
 }
 function drawCheck(el) {
  const row = el.querySelector('.po-check'), shows = follows(doc);
  row.hidden = !shows.length;
  if (row.hidden) return;
  const stamps = shows.map(s => cache[s.id]?.at).filter(Number.isFinite);
  const errors = shows.filter(s => failed.has(s.id)).length;
  const checked = stamps.length === shows.length
   ? 'All checked since ' + new Date(Math.min(...stamps)).toLocaleString(undefined, {month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})
   : stamps.length + ' of ' + shows.length + ' shows checked';
  const status = !online() ? 'Offline · ' + checked : progress || (errors ? errors + (errors === 1 ? ' show' : ' shows') + ' couldn’t update. ' : '') + checked;
  const label = row.querySelector('[role=status]'), button = row.querySelector('button');
  if (label.textContent !== status) label.textContent = status;
  button.disabled = !online() || checking || !!cooling();
 }
 async function loadTop() { if (tops && Date.now() - tops.at < DAY || (globalThis.AfterhoursNetwork?.offline() ?? navigator.onLine === false) || Date.now() - (tried.top || 0) < 6e4) return; tried.top = Date.now(); try { const l = top(await O.json(`https://itunes.apple.com/${O.country}/rss/toppodcasts/limit=50/json`)); if (l.length) { tops = { at: Date.now(), country: O.country, list: know(l) }; save('podcast-top-v1', tops); } } catch {} again(); }

 // ---------- playing and your place ----------
 const pos = id => doc['e:' + id];
 function tick(e, at, dur, ended) { const done = isDone(at, dur, ended), was = pos(e.id); if (!done && at < 10 && !was) return; doc['e:' + e.id] = { at: Date.now(), pos: done ? 0 : Math.round(at), dur: Math.round(dur || e.dur || 0), ...(done ? { done: 1 } : { e: { ...slim(e), name: showOf(e.show)?.name || e.name || '', art: showOf(e.show)?.art || e.art || '' } }) }; keep(); if (done !== !!was?.done) again(); }
 function item(e, file) { const s = showOf(e.show), p = pos(e.id); return { id: 'pod:' + e.id, kind: 'episode', title: e.title, by: s?.name || e.name || 'Podcast', art: s?.art || e.art || '', url: e.url, file, note: kept[e.id] ? 'Saved on this device' : 'Podcast', from: p && !p.done ? p.pos : 0, tick: (a, d, x) => tick(e, a, d, x), actions: () => [{ label: 'All episodes', run: () => { document.querySelector('#outNow[open]')?.close(); C().go('show:' + e.show); } }, saving.has(e.id) ? { label: 'Saving ' + saving.get(e.id).pc + '%', run: () => {} } : kept[e.id] ? { label: '✓ Saved · Remove', run: () => drop(e.id) } : { label: '⤓ Save offline', run: () => keepFile(e) }] }; }
 const at = id => new URL('__podcast__/' + id, location.href).href;
 async function play(e) {
  if (!e) return; if (!kept[e.id] || O.on('pod:' + e.id)) return O.play(item(e));   // straight from the tap, as iPhone wants
  let file = null; try { file = await (await (await caches.open(STORE)).match(at(e.id)))?.blob(); } catch {} if (!file) { delete kept[e.id]; save('podcast-kept-v1', kept); } O.play(item(e, file || undefined));
 }
 async function keepFile(e) {
  if (saving.has(e.id) || kept[e.id]) return; const stop = new AbortController(), s = { pc: 0, stop }; saving.set(e.id, s); again();
  try {
   const r = await fetch(new URL(e.url.replace(/^http:/i, 'https:')), { signal: stop.signal, credentials: 'omit', referrerPolicy: 'no-referrer' }); if (!r.ok || !r.body) throw Error('answered ' + r.status);
   const all = Number(r.headers.get('content-length')) || 0, parts = [], rd = r.body.getReader(); let got = 0; const type = /^(audio|video)\//.test(r.headers.get('content-type') || '') ? r.headers.get('content-type') : 'audio/mpeg';
   for (;;) { const { done, value } = await rd.read(); if (done) break; got += value.length; parts.push(new Blob([value])); const pc = all ? Math.min(99, Math.floor(got / all * 100)) : 0; if (pc !== s.pc) { s.pc = pc; for (const b of document.querySelectorAll('[data-keep="' + e.id + '"]')) b.textContent = pc + '%'; } }
   if (!got || all && !r.headers.get('content-encoding') && got !== all) throw Error('incomplete');
   await (await caches.open(STORE)).put(at(e.id), new Response(new Blob(parts, { type }), { headers: { 'Content-Type': type } })); navigator.storage?.persist?.().catch(() => {});
   const w = showOf(e.show); kept[e.id] = { at: Date.now(), bytes: got, e: { ...slim(e), name: w?.name || '', art: w?.art || '' } }; save('podcast-kept-v1', kept); C().notify('Saved “' + e.title + '”');
  } catch (x) { if (x.name !== 'AbortError') toast(x.name === 'QuotaExceededError' ? 'No room left on this device' : (globalThis.AfterhoursNetwork?.offline() ?? navigator.onLine === false) ? 'You’re offline' : 'This show’s host doesn’t allow saving, or the connection broke. It still streams'); }
  saving.delete(e.id); again();
 }
 async function drop(id) { delete kept[id]; save('podcast-kept-v1', kept); again(); try { await (await caches.open(STORE)).delete(at(id)); } catch {} }

 // ---------- screens ----------
 const style = document.createElement('style');
 style.textContent = '.po-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(132px,1fr));gap:var(--s4) var(--s3)}.po-grid .o-card{max-width:none}.po-grid .out-art{width:100%;height:auto;aspect-ratio:1}.po-find{display:flex;gap:var(--s2);margin:0 0 var(--s4)}.po-find input{flex:1;min-width:0;height:44px;padding:0 var(--s4);border-radius:99px;border:1px solid var(--edge);background:var(--surface-1);color:var(--ink);font-size:16px}'
  + '.po-top{display:flex;gap:var(--s4);align-items:center;margin-bottom:var(--s4)}.po-top .out-art{width:112px;height:112px;border-radius:var(--r2);font-size:34px}.po-top>div{min-width:0}#outPage .po-top h1{font-size:22px;overflow-wrap:anywhere}.po-row{border-bottom:1px solid var(--edge);padding:var(--s1) 0}.po-row .o-row{border:0}.po-row .o-row b{white-space:normal;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}.po-row.done b{color:var(--ink-2)}'
  + '.po-row details{color:var(--ink-2);font-size:var(--t-m)}.po-row summary{min-height:44px;display:flex;align-items:center;cursor:pointer;font-size:13px}.po-row details p{white-space:pre-line;overflow-wrap:anywhere;margin:0 0 var(--s3);max-width:70ch}.po-line{display:block;height:3px;border-radius:2px;background:var(--surface-2);margin-top:4px;overflow:hidden}.po-line i{display:block;height:100%;background:var(--accent)}';
 style.textContent += '.po-check:not([hidden]){display:flex;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:var(--s4)}.po-check .o-sub{flex:1 1 130px;margin:0}.po-check button{min-height:44px}.po-check button:disabled{opacity:.55}';
 document.head.append(style);
 const when = t => { const d = Math.floor((Date.now() - t) / DAY); return !t ? '' : d < 1 ? 'Today' : d < 2 ? 'Yesterday' : d < 7 ? d + ' days ago' : new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short', ...(d > 300 ? { year: 'numeric' } : {}) }); };
 const mins = s => s >= 3600 ? Math.floor(s / 3600) + ' hr ' + Math.round(s % 3600 / 60) + ' min' : Math.max(1, Math.round(s / 60)) + ' min';
 const card = s => `<button type="button" class="o-card" data-show="${esc(s.id)}" aria-label="Open ${esc(s.name)}">${O.cover({ ...s, kind: 'show' })}<b>${esc(s.name)}</b><small>${esc(s.by || '')}</small></button>`;
 const grid = l => `<div class="po-grid">${l.map(card).join('')}</div>`;
 const line = new Map(); // the episodes on screen, by id
 function epRow(e, withShow, notes) {
  line.set(e.id, e); const p = pos(e.id), dur = p?.dur || e.dur, on = O.on('pod:' + e.id), playing = O.playing('pod:' + e.id), s = showOf(e.show) || { name: e.name, art: e.art }, sv = saving.get(e.id);
  const sub = [withShow && s.name, when(e.at), p?.done ? 'Played' : p?.pos && dur ? mins(dur - p.pos) + ' left' : dur ? mins(dur) : ''].filter(Boolean).join(' · ');
  return `<div class="po-row${p?.done ? ' done' : ''}"><div class="o-row${on ? ' on' : ''}"><button type="button" class="o-try" data-ep="${esc(e.id)}" aria-label="${playing ? 'Pause' : p?.pos ? 'Continue' : 'Play'} ${esc(e.title)}">${withShow ? O.cover({ art: s.art, kind: 'show' }) : ''}<i>${playing ? 'Ⅱ' : '▶'}</i><span><b>${esc(e.title)}</b><small>${esc(sub)}</small>${p?.pos && dur ? `<span class="po-line"><i style="width:${Math.min(100, Math.round(p.pos / dur * 100))}%"></i></span>` : ''}</span></button>`
   + `<button type="button" class="o-get" data-keep="${esc(e.id)}" aria-pressed="${!!kept[e.id]}" aria-label="${sv ? 'Stop saving' : kept[e.id] ? 'Remove the saved copy of' : 'Save offline'} ${esc(e.title)}">${sv ? sv.pc + '%' : kept[e.id] ? '✓' : '⤓'}</button></div>${notes && e.about ? `<details data-notes="${esc(e.id)}"><summary>About this episode</summary><p>${esc(e.about)}</p></details>` : ''}</div>`;
 }
 const news = () => { const f = new Map(follows(doc).map(s => [s.id, s])); return fresh(Object.entries(cache).filter(([id]) => f.has(id)).flatMap(([, c]) => list(c?.list)), doc, Date.now()); };
 function results() {
  if (query) return hitState === 'busy' ? '<p class="o-sub" role="status">Searching…</p>' : hitState === 'fail' ? '<p class="o-sub" role="status">The search didn’t answer. Check the connection and try again.</p>' : hits?.length ? grid(hits) : '<p class="o-sub" role="status">No podcasts found for “' + esc(query) + '”.</p>';
  const go = going(doc).slice(0, 6), nw = news().slice(0, 12), fl = follows(doc), sv = Object.entries(kept).sort((a, b) => b[1].at - a[1].at).map(([id, k]) => ({ ...k.e, id })), sec = (t, h) => h && `<h2>${t}</h2>${h}`;
  return sec('Continue', go.map(e => epRow(e, true)).join('')) + sec('New episodes', nw.map(e => epRow(e, true)).join('')) + sec('Your shows', fl.length ? grid(fl) : '') + sec('Saved on this device', sv.map(e => epRow(e, true)).join('')) + (tops?.list?.length ? sec('Top shows in ' + esc(O.placeName), grid(tops.list)) : '') || `<p class="o-sub" role="status">${(globalThis.AfterhoursNetwork?.offline() ?? navigator.onLine === false) ? 'You’re offline.' : 'Loading…'}</p>`;
 }
 function draw(el) {
  if (!el.querySelector('.po-find')) el.innerHTML = `<h1>Podcasts</h1><p class="o-sub">Follow a show and its new episodes come by themselves.</p><form class="po-find" role="search"><input type="search" placeholder="Search podcasts" aria-label="Search podcasts" enterkeyhint="search" maxlength="100" value="${esc(query)}"></form><div class="po-check" hidden><button type="button" class="out-act" data-check>Check now</button><span class="o-sub" role="status"></span></div><div class="po-body"></div>`;
  drawCheck(el); line.clear(); fill(el.querySelector('.po-body'), results()); loadTop(); check();
 }
 // Redraws only what changed, and leaves the open notes, the focus and the scroll where they were.
 function fill(box, html) {
  if (box.__html === html) return; const open = [...box.querySelectorAll('details[open]')].map(d => d.dataset.notes), f = box.contains(document.activeElement) ? document.activeElement : null, k = f && ['ep', 'keep', 'show', 'follow'].find(k => f.dataset[k] !== undefined), v = k && f.dataset[k];
  box.__html = html; box.innerHTML = html; for (const d of box.querySelectorAll('details')) d.open = open.includes(d.dataset.notes); if (k) [...box.querySelectorAll('[data-' + k + ']')].find(b => b.dataset[k] === v)?.focus({ preventScroll: true });
 }
 function drawShow(el, v) {
  const id = num(v.slice(5)); if (!id) return; if (!el.querySelector('.po-body')) { el.innerHTML = '<div class="po-body"></div>'; oldest = false; limit = 40; }
  const s = showOf(id), l = full.get(id) || cache[id]?.list, err = drawShow.err === id; line.clear();
  const eps = oldest ? [...(l || [])].reverse() : l || [];
  fill(el.querySelector('.po-body'), `<div class="po-top">${O.cover({ art: s?.art, kind: 'show' })}<div><h1>${esc(s?.name || 'Podcast')}</h1><p class="o-sub">${esc(s?.by || '')}</p></div></div><div class="o-chips"><button type="button" data-follow="${id}" aria-pressed="${followed(id)}">${followed(id) ? '✓ Following' : '＋ Follow'}</button>${eps.length > 1 ? `<button type="button" data-sort>${oldest ? 'Oldest first' : 'Newest first'} ⇅</button>` : ''}</div>`
   + (eps.length ? eps.slice(0, limit).map(e => epRow(e, false, true)).join('') + (eps.length > limit ? '<p><button type="button" class="out-act" data-more>Show more</button></p>' : '') : `<p class="o-sub" role="status">${err ? 'Couldn’t load the episodes. <button type="button" class="out-act" data-again>Try again</button>' : l ? 'No playable episodes here.' : 'Loading episodes…'}</p>`));
  if (!full.has(id) && !loading.has(id) && !err) load(id).then(again, () => { drawShow.err = id; again(); });
 }
 async function search() {
  const q = query, me = ++job; if (!q) { hits = null; hitState = ''; return again(); } hitState = 'busy'; again();
  try { const l = know(found(await O.json('https://itunes.apple.com/search?media=podcast&entity=podcast&limit=30&country=' + O.country + '&term=' + encodeURIComponent(q)))); if (me !== job) return; hits = l; hitState = ''; } catch { if (me !== job) return; hitState = 'fail'; } again();
 }
 let wait = 0;
 const input = e => { if (!e.target.closest('.po-find')) return; query = e.target.value.trim(); clearTimeout(wait); wait = setTimeout(search, query ? 600 : 0); }, submit = (e, el) => { clearTimeout(wait); search(); el.querySelector('input')?.blur(); };
 function click(e) {
  const t = k => e.target.closest('[data-' + k + ']')?.dataset[k]; let v;
  if (t('check') !== undefined) return check(true);
  if ((v = t('ep')) !== undefined) play(line.get(v)); else if ((v = t('keep')) !== undefined) saving.has(v) ? saving.get(v).stop.abort() : kept[v] ? drop(v) : line.has(v) && keepFile(line.get(v)); else if ((v = t('show')) !== undefined) C().go('show:' + v); else if ((v = t('follow')) !== undefined) { follow(v); if (followed(v) && full.has(v)) { cache[v] = { at: Date.now(), list: full.get(v).slice(0, 20).map(slim) }; save('podcast-episodes-v1', cache); } }
  else if (t('sort') !== undefined) { oldest = !oldest; limit = 40; again(); } else if (t('more') !== undefined) { limit += 60; again(); } else if (t('again') !== undefined) { drawShow.err = null; again(); }
 }
 O.page('podcasts', { title: () => 'Podcasts', draw, click, input, submit }); O.page('show', { title: v => showOf(v.slice(5))?.name || 'Podcast', draw: drawShow, click });
 const box = document.createElement('section'); box.className = 'o-shelf'; box.hidden = true; box.setAttribute('aria-label', 'Podcasts'); box.innerHTML = '<div class="o-head"><h2>Podcasts</h2><button type="button" data-see>See all</button></div><div class="o-cards"></div>';
 const home = $('experienceHome'), prev = [...(home?.querySelectorAll('.o-shelf') || [])].pop(); prev ? prev.after(box) : home?.append(box); let sig = ''; const near = new Map();
 // Home: episodes you are in the middle of, then new ones, and popular shows until you follow some.
 function paint() {
  if (view !== 'home') return; near.clear(); const eps = [...going(doc).slice(0, 4), ...news().slice(0, 10)]; for (const e of eps) near.set(e.id, e); const shows = eps.length ? [] : (follows(doc).length ? follows(doc) : tops?.list || []).slice(0, 12);
  const html = eps.map(e => { const s = showOf(e.show) || e, p = pos(e.id), on = O.playing('pod:' + e.id); return `<button type="button" class="o-card${O.on('pod:' + e.id) ? ' on' : ''}" data-ep="${esc(e.id)}" aria-label="${on ? 'Pause' : p ? 'Continue' : 'Play'} ${esc(e.title)}">${O.cover({ art: s.art, kind: 'show' })}<b>${esc(e.title)}</b><small>${p?.pos ? mins((p.dur || e.dur) - p.pos) + ' left' : 'New'} · ${esc(s.name)}</small></button>`; }).join('') + shows.map(card).join('');
  if (html === sig) return; sig = html; box.hidden = !html; box.querySelector('h2').textContent = eps.length || follows(doc).length ? 'Your podcasts' : 'Podcasts'; box.querySelector('.o-cards').innerHTML = html;
 }
 box.addEventListener('click', e => { if (e.target.closest('[data-see]')) return C().go('podcasts'); const p = e.target.closest('[data-ep]'), s = e.target.closest('[data-show]'); if (p) play(near.get(p.dataset.ep)); else if (s) C().go('show:' + s.dataset.show); });
 function again() { try { paint(); if (view === 'podcasts' || view.startsWith('show:')) O.paint(); } catch (e) { console.warn('podcasts', e); } }
 let last = ''; addEventListener('afterhours:outside', e => { const s = e.detail.id + e.detail.playing; if (s !== last) { last = s; again(); } });
 const wake = () => { if (document.hidden) return; loadTop(); check(); again(); };
 document.addEventListener('visibilitychange', wake);
 G.addEventListener('online', wake);
 G.addEventListener('offline', again);
 setTimeout(wake, 4000);
 // Opens the page with this search done, for other parts of the app.
 const find = q => { query = String(q || '').trim(); C().go('podcasts'); const i = document.querySelector('#outPage .po-find input'); if (i) i.value = query; clearTimeout(wait); return search(); };
 // The latest episodes of several shows in one question, for lists elsewhere in the app: {show: episodes}. Nothing is followed or kept by asking.
 const peek = (ids, each = 20) => O.json(`https://itunes.apple.com/lookup?id=${ids.join(',')}&country=${O.country}&entity=podcastEpisode&limit=${each}`).then(d => {
  const all = {}; for (const s of know(found(d))) if (ids.includes(s.id)) all[s.id] = []; for (const e of episodes(d)) all[e.show]?.push({ ...slim(e), name: showOf(e.show)?.name || '', art: about.get(e.show)?.art || '' }); return all;
 });
 G.AfterhoursPodcasts = Object.freeze({ paint, check, follow, play, find, peek, going: () => going(doc), open: s => { know([s]); C().go('show:' + s.id); } });
})(typeof window === 'undefined' ? globalThis : window);
