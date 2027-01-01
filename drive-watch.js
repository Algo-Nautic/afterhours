'use strict';
// drive-watch.js: the Watch part of Drive: talks and live music from TED's own collection on the Internet Archive, and a search in it.
// Only that collection is used: anyone can upload elsewhere on the Archive, and licences and titles there are often wrong.
(function (G) {
 // Pure. Typed words become plain search words, so nothing typed can change the question.
 const asQuery = s => String(s || '').normalize('NFKC').split(/[^\p{L}\p{N}\p{M}]+/u).filter(w => w && !/^(and|or|not|to)$/i.test(w)).slice(0, 8);
 const okId = id => /^[A-Za-z0-9._-]{1,100}$/.test(id);
 const searchUrl = s => { const w = asQuery(s); if (!w.length) return ''; const u = new URL('https://archive.org/advancedsearch.php'); u.searchParams.set('q', `mediatype:movies AND collection:tedtalks AND licenseurl:*creativecommons.org\\/licenses* AND ${w.map(x => `(title:"${x}" OR subject:"${x}")`).join(' AND ')}`); for (const f of ['identifier', 'title']) u.searchParams.append('fl[]', f); u.searchParams.set('rows', '40'); u.searchParams.set('sort[]', 'downloads desc'); u.searchParams.set('output', 'json'); return u.href; };
 const results = d => (d?.response?.docs || []).filter(x => okId(String(x?.identifier || '')) && x.title).map(x => ({ id: String(x.identifier), title: String(x.title), secs: 0, mood: '' }));
 if (typeof module !== 'undefined' && module.exports) module.exports = { asQuery, searchUrl, results, okId };
 if (typeof window === 'undefined') return;
 const O = G.AfterhoursOutside, V = G.AfterhoursDriveVideos, L = G.AfterhoursDriveLines; if (!O || !V || !L) return;
 const KEY = 'drive-watch-v1', pos = get(KEY, {}) || {}; let kind = 'music', query = '', hits = null, state = '', job = 0, now = null, list = [], told = 0;
 const src = v => `https://archive.org/download/${v.id}/${v.id}.mp4`, art = v => `https://archive.org/services/img/${v.id}`;
 const style = document.createElement('style');
 style.textContent = '.dw-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:var(--s4) var(--s3)}@media(max-width:560px){.dw-grid{grid-template-columns:1fr 1fr}}.dw-card{display:block;min-width:0;padding:0;border:0;background:none;color:inherit;text-align:left}.dw-card>span{position:relative;display:block;aspect-ratio:16/9;border-radius:var(--r2);overflow:hidden;background:var(--surface-2)}.dw-card img{width:100%;height:100%;object-fit:cover}.dw-card em{position:absolute;right:6px;bottom:6px;padding:2px 7px;border-radius:6px;background:#000c;color:#fff;font-style:normal;font-size:12px}.dw-card i{position:absolute;left:0;bottom:0;height:3px;background:var(--accent)}.dw-card b{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;margin-top:var(--s2);font-size:var(--t-m)}'
  + '#driveVideo{width:min(1000px,100vw);max-width:100vw;max-height:100dvh;padding:0 0 env(safe-area-inset-bottom);border:0;border-radius:var(--r3);background:#0b0b0e;color:#fff;overflow:auto}#driveVideo::backdrop{background:#000d}#driveVideo video{display:block;width:100%;aspect-ratio:16/9;max-height:74dvh;background:#000}.dw-head{display:flex;align-items:center;gap:var(--s3);padding:8px 8px 8px 16px}.dw-head h2{flex:1;min-width:0;margin:0;font-size:17px;overflow-wrap:anywhere}.dw-head button,.dw-foot button{min-width:44px;min-height:44px;padding:0 16px;border:0;border-radius:99px;background:#ffffff1f;color:#fff;font-weight:700}.dw-foot{display:flex;align-items:center;justify-content:space-between;gap:var(--s3);padding:10px 16px 14px;font-size:13px;color:#ffffffb8}.dw-foot a{color:inherit}@media(max-width:720px){#driveVideo{width:100vw;height:100dvh;border-radius:0;padding-top:env(safe-area-inset-top)}#driveVideo video{max-height:60dvh}}';
 document.head.append(style);
 const box = document.createElement('dialog'); box.id = 'driveVideo'; box.setAttribute('aria-label', 'Video');
 box.innerHTML = '<div class="dw-head"><h2></h2><button type="button" data-dv="close" aria-label="Close">✕</button></div><video controls playsinline preload="auto"></video><p role="alert" hidden style="margin:12px 16px 0"></p><div class="dw-foot"><a target="_blank" rel="noopener noreferrer"></a><button type="button" data-dv="next">Next</button></div>'; document.body.append(box);
 const vid = box.querySelector('video'), alertBox = box.querySelector('[role=alert]');
 const note = ended => { if (!now || !(vid.duration > 0)) return; told = Date.now(); delete pos[now.id]; if (!ended && vid.currentTime > 10 && vid.currentTime < vid.duration - 15) pos[now.id] = [Math.floor(vid.currentTime), Math.round(vid.duration)]; for (const k of Object.keys(pos).slice(0, -60)) delete pos[k]; save(KEY, pos); };
 // The sound is this video's while it is open (audio-focus.js): your music waits, and the lock screen and headset move the video.
 const jump = s => { vid.currentTime = Math.max(0, vid.currentTime + s); }, own = () => G.AfterhoursFocus.take('pep', { title: now.title, by: 'TED', art: art(now), quiet: () => vid.pause(), on: { play: () => { own(); void vid.play(); }, pause: () => vid.pause(), seekbackward: d => jump(-(d?.seekOffset || 10)), seekforward: d => jump(d?.seekOffset || 10), seekto: d => { if (Number.isFinite(d?.seekTime)) vid.currentTime = d.seekTime; }, nexttrack: after() ? () => play(after(), list) : null } });
 function play(v, among) {
  if (!v) return; if (now) note(); now = v; list = among; own(); alertBox.hidden = true;
  box.querySelector('h2').textContent = v.title; const a = box.querySelector('a'); a.href = 'https://archive.org/details/' + v.id; a.textContent = 'TED, via the Internet Archive · CC BY-NC-ND'; box.querySelector('[data-dv=next]').hidden = !after();
  vid.poster = art(v); vid.src = src(v); vid.volume = audio.volume; const at = pos[v.id]?.[0]; if (at) vid.addEventListener('loadedmetadata', () => { if (now === v) vid.currentTime = at; }, { once: true });
  if (!box.open) box.showModal(); vid.play().catch(e => { if (e?.name === 'NotAllowedError' && now === v) { alertBox.hidden = false; alertBox.textContent = 'Press play to start.'; } });
 }
 const after = () => { const i = list.findIndex(x => x.id === now?.id); return i < 0 ? null : list[i + 1]; };
 vid.addEventListener('play', () => { alertBox.hidden = true; if (now && G.AfterhoursFocus.owner() !== 'pep') own(); }); vid.addEventListener('timeupdate', () => { if (Date.now() - told > 5000) note(); }); vid.addEventListener('ended', () => note(true));
 vid.addEventListener('error', () => { if (now && vid.getAttribute('src')) { alertBox.hidden = false; alertBox.textContent = (G.AfterhoursNetwork?.offline() ?? navigator.onLine === false) ? 'You’re offline. Videos need a connection.' : 'This video didn’t load. Try the next one.'; } });
 box.addEventListener('click', e => { const k = e.target.closest('[data-dv]')?.dataset.dv; if (k === 'close' || e.target === box) box.close(); else if (k === 'next') play(after(), list); });
 box.addEventListener('close', () => { note(vid.ended); now = null; vid.pause(); vid.removeAttribute('src'); vid.load(); G.AfterhoursDrive?.again(); G.AfterhoursFocus.give('pep'); });

 const shown = () => query ? hits || [] : kind === 'going' ? V.filter(v => pos[v.id]) : V.filter(v => kind === 'talks' ? v.mood !== 'music' : v.mood === kind);
 const card = v => `<button type="button" class="dw-card" data-dwatch="${esc(v.id)}" aria-label="Watch ${esc(v.title)}"><span><img loading="lazy" alt="" referrerpolicy="no-referrer" src="${esc(art(v))}">${v.secs ? `<em>${Math.max(1, Math.round(v.secs / 60))} min</em>` : ''}${pos[v.id] ? `<i style="width:${Math.round(100 * pos[v.id][0] / pos[v.id][1])}%"></i>` : ''}</span><b>${esc(v.title)}</b></button>`;
 const body = () => { const l = shown(); return state === 'busy' ? '<p class="o-sub" role="status">Searching…</p>' : state === 'fail' ? '<p class="o-sub" role="status">The search didn’t answer. Check the connection and try again.</p>' : l.length ? `<div class="dw-grid">${l.map(card).join('')}</div>` : `<p class="o-sub" role="status">No videos found${query ? ' for “' + esc(query) + '”' : ''}.</p>`; };
 function draw(el) {
  if (kind === 'going' && !V.some(v => pos[v.id])) kind = 'music'; const chip = (k, n) => `<button type="button" data-wk="${k}" aria-pressed="${!query && kind === k}">${esc(n)}</button>`;
  el.innerHTML = `${G.AfterhoursPepFeed ? G.AfterhoursPepFeed.card() + G.AfterhoursPepFeed.shelves() + '<h2>TED, on stage</h2>' : ''}<form class="po-find" role="search"><input type="search" data-wq placeholder="Search talks and performances" aria-label="Search talks and performances" enterkeyhint="search" maxlength="100" value="${esc(query)}"></form><div class="o-chips" role="group" aria-label="Videos">${V.some(v => pos[v.id]) ? chip('going', 'Keep watching') : ''}${chip('music', 'Live music')}${chip('talks', 'All talks')}${L.MOODS.filter(m => V.some(v => v.mood === m.id)).map(m => chip(m.id, m.name)).join('')}</div><p><button type="button" class="out-act" data-wflow>Swipe through them in Flow</button></p><div class="dw-list">${body()}</div><p class="o-sub" style="margin-top:var(--s4)">Talks and performances by TED, free to watch from the Internet Archive.</p>`;
 }
 const fill = () => { const b = document.querySelector('#outPage .dw-list'); if (b) b.innerHTML = body(); document.querySelectorAll('#outPage [data-wk]').forEach(x => x.setAttribute('aria-pressed', String(!query && x.dataset.wk === kind))); };
 async function search() {
  const me = ++job, url = searchUrl(query); hits = null; if (!url) { query = ''; state = ''; return fill(); } state = 'busy'; fill();
  try { const r = results(await O.json(url)); if (me !== job) return; hits = r; state = ''; } catch { if (me !== job) return; state = 'fail'; } fill();
 }
 let wait = 0;
 // Flow shows the same videos and keeps the same places.
 const mark = (id, at, dur) => { delete pos[id]; if (at > 10 && dur > 0) pos[id] = [Math.floor(at), Math.round(dur)]; for (const k of Object.keys(pos).slice(0, -60)) delete pos[k]; save(KEY, pos); };
 G.AfterhoursDriveWatch = Object.freeze({
  place: id => pos[id] || null, mark,
  draw, start: v => play(v, V.filter(x => x.mood === v.mood)), input: e => { if (e.target.dataset.wq === undefined) return; query = e.target.value.trim(); clearTimeout(wait); wait = setTimeout(search, query ? 600 : 0); },
  submit: (e, el) => { clearTimeout(wait); void search(); el.querySelector('[data-wq]')?.blur(); },
  click: e => { if (e.target.closest('[data-wflow]')) return void G.AfterhoursFlowDoor?.open({ channel: 'pep' }); const k = e.target.closest('[data-wk]')?.dataset.wk, v = e.target.closest('[data-dwatch]')?.dataset.dwatch; if (k) { kind = k; query = ''; state = ''; job++; clearTimeout(wait); const i = document.querySelector('#outPage [data-wq]'); if (i) i.value = ''; fill(); } else if (v) { const l = shown(); play(l.find(x => x.id === v), l); } }
 });
})(typeof window === 'undefined' ? globalThis : window);
