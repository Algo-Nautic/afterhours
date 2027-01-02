'use strict';
// full-video.js: the whole music video of the song that is on, in YouTube's own player, behind the YouTube icon on the cover and in the
// visuals. Apple's silent clip (song-video.js) stays what plays by itself; this is opened by hand, with its own sound and YouTube's ads.
//  - nothing is asked before the tap. Then TheAudioDB and Wikidata, which need no key, say which video it is; YouTube names it.
//  - your song waits at its place while the video is open and goes on after (audio-focus.js).
//  - nothing found, or the wrong one: paste a link once, and this song keeps it.
(function (G) {
 const { plain, kinds, names } = typeof module !== 'undefined' && module.exports ? require('./song-video.js') : G.AfterhoursSongVideo?.rules || {}; if (!plain) return;
 const fold = s => String(s ?? '').normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]/gu, ''), ID = /^[\w-]{11}$/;
 // Pure. The number in any kind of YouTube link, or ''.
 const idOf = s => { try { const t = String(s ?? '').trim(), u = new URL(/^https?:/i.test(t) ? t : 'https://' + t), h = u.hostname.replace(/^(www|m|music)\./, ''), p = u.pathname.split('/'); const id = h === 'youtu.be' ? p[1] : /^youtube(-nocookie)?\.com$/.test(h) ? u.searchParams.get('v') || (/^(shorts|embed|live)$/.test(p[1]) ? p[2] : '') : ''; return ID.test(id || '') ? id : ''; } catch { return ''; } };
 const OTHER = /\b(karaoke|reaction|tutorial|lesson|nightcore|8d|parody|teaser|trailer|instrumental|cover)\b/i;
 // Pure. Which of them is this recording's video. A still picture with the sound under it is not a video.
 function pick(list, t) {
  const title = plain(t?.title), by = names(t?.artist); if (!fold(title) || !by.length) return '';
  const rest = s => String(s).toLowerCase().split(title.toLowerCase()).join(' ');
  return (Array.isArray(list) ? list : []).filter(v => ID.test(v?.id || '') && v.title && fold(v.title).includes(fold(title)) && !/ - topic$/i.test(v.by || '') && !/official audio|visuali[sz]er/i.test(v.title) && !OTHER.test(rest(v.title)) && kinds('(' + rest(v.title) + ')') === kinds(t.title))
   .map(v => ({ id: v.id, n: (/official\s+(music\s+)?video|music video/i.test(v.title) ? 4 : 0) + (by.some(n => fold(v.by).includes(n) || fold(v.title).includes(n)) ? 5 : 0) + (/vevo$/i.test(v.by || '') ? 1 : 0) - (/lyric/i.test(v.title) ? 2 : 0) })).sort((a, b) => b.n - a.n)[0]?.id || '';
 }
 if (typeof module !== 'undefined' && module.exports) module.exports = { idOf, pick };
 if (typeof window === 'undefined') return;

 const D = document, now = D.getElementById('nowArt'), O = G.AfterhoursOutside, F = G.AfterhoursFocus; if (!now || !O || !F) return;
 const KEY = 'full-video-v1', DAY = 864e5, KEEP = 400, HOST = 'https://www.youtube-nocookie.com', ME = 'full-video';
 const ICON = '<svg viewBox="0 0 28 20" width="28" height="20" aria-hidden="true"><rect width="28" height="20" rx="5.5" fill="#f03"/><path d="m11.2 5.8 7.4 4.2-7.4 4.2z" fill="#fff"/></svg>';
 const able = t => !!t && !t.demo && !!t.title && !!t.artist, offline = () => G.AfterhoursNetwork?.offline() ?? navigator.onLine === false;

 // ---------- which video ----------
 // song → [number or '', when, chosen by you]. Yours is kept; what was not found is asked again after two weeks.
 const known = t => { const k = get(KEY, {})?.[t.id]; return Array.isArray(k) && (k[2] || Date.now() - k[1] < (k[0] ? 60 : 14) * DAY) && (!k[0] || ID.test(k[0])) ? k[0] : null; };
 function keep(t, id, mine) { const all = get(KEY, {}) || {}; delete all[t.id]; all[t.id] = [id, Date.now(), ...(mine ? [1] : [])]; for (const k of Object.keys(all).slice(0, -KEEP)) delete all[k]; save(KEY, all); }
 async function find(t) {
  const k = known(t); if (k !== null) return k;
  const title = plain(t.title), by = names(t.artist), q = JSON.stringify(title), ids = new Set();
  const asked = await Promise.allSettled([
   O.json('https://www.theaudiodb.com/api/v1/json/123/searchtrack.php?' + new URLSearchParams({ s: String(t.artist).split(/\s*[,;&]\s*/)[0], t: title })).then(r => { for (const x of r?.track || []) { const id = idOf(x?.strMusicVid); if (id) ids.add(id); } }),
   O.json('https://query.wikidata.org/sparql?' + new URLSearchParams({ format: 'json', query: `SELECT ?v ?a WHERE { VALUES ?l { ${q}@en ${q}@mul } ?i rdfs:label ?l; wdt:P1651 ?v; wdt:P175 ?p. ?p rdfs:label ?a. FILTER(lang(?a) IN ("en","mul")) } LIMIT 50` })).then(r => { for (const b of r?.results?.bindings || []) if (by.includes(fold(b.a?.value)) && ID.test(b.v?.value)) ids.add(b.v.value); })]);
  const list = (await Promise.all([...ids].slice(0, 8).map(id => O.json('https://www.youtube.com/oembed?' + new URLSearchParams({ format: 'json', url: 'https://www.youtube.com/watch?v=' + id })).then(o => ({ id, title: o.title, by: o.author_name }), () => null)))).filter(Boolean);
  const id = pick(list, t); if (!id && (asked.some(a => a.status === 'rejected') || ids.size && !list.length)) { if (asked.every(a => a.status === 'rejected')) throw Error('no answer'); return ''; } // not sure: ask again next time
  keep(t, id); return id;
 }

 // ---------- the player ----------
 const style = D.createElement('style');
 style.textContent = '#nowArt{position:relative}#nowArt>.fv-open{position:absolute;z-index:3;right:8px;bottom:8px;width:48px;height:44px;padding:0;border:0;background:none;display:grid;place-items:center;cursor:pointer}.fv-open svg{filter:drop-shadow(0 1px 4px #0009)}#nowArt.pk-scratching>.fv-open{opacity:0}'
  + 'dialog.fv{position:fixed;inset:0;width:100%;height:100%;max-width:none;max-height:none;margin:0;border:0;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left);background:#000;color:#fff;font:15px/1.4 "DM Sans",system-ui,sans-serif}dialog.fv[open]{display:grid;grid-template-rows:auto minmax(0,1fr) auto}dialog.fv::backdrop{background:#000}'
  + '.fv-top,.fv-foot{display:flex;align-items:center;gap:12px;padding:10px 16px;min-height:64px}.fv-top div{flex:1;min-width:0}.fv-top b,.fv-top span{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.fv-top b{font-size:17px;font-weight:600}.fv-top span{color:#ffffffb3}.fv button,.fv-foot a{min-height:44px;padding:0 14px;border:0;border-radius:99px;background:#ffffff1f;color:#fff;font:inherit;display:inline-flex;align-items:center;justify-content:center;text-decoration:none;cursor:pointer;white-space:nowrap}.fv :focus-visible{outline:2px solid #fff;outline-offset:2px}.fv .fv-x{width:44px;padding:0;font-size:18px}'
  + '.fv-pic{display:grid;place-items:center;min-height:0;container-type:size}.fv-pic iframe{border:0;width:min(100cqw,177.78cqh);aspect-ratio:16/9;background:#000}.fv-pic p{margin:0;padding:0 24px;max-width:34em;text-align:center;color:#ffffffd9}.fv-foot{justify-content:center;flex-wrap:wrap}.fv-foot form{display:flex;gap:8px;width:min(100%,520px)}.fv-foot [hidden]{display:none}.fv-foot input{flex:1;min-width:0;height:44px;border:1px solid #ffffff47;border-radius:99px;background:#141414;color:#fff;font-size:16px;padding:0 16px}'
  // Wide: everything in one bar, so the video reaches the sides. A phone on its side: the bar stands beside it, and the video has the full height.
  + '@media(min-aspect-ratio:1/1){dialog.fv[open]{grid-template:auto minmax(0,1fr)/minmax(0,1fr) auto auto}.fv-top{display:contents}.fv-top div{grid-area:1/1;align-self:center;padding:10px 16px}.fv-foot{grid-area:1/2}.fv-foot form{width:400px}.fv-x{grid-area:1/3;align-self:center;margin-right:16px}.fv-pic{grid-area:2/1/3/4}}'
  + '@media(min-aspect-ratio:1/1) and (max-height:480px){dialog.fv[open]{grid-template:auto auto minmax(0,1fr)/minmax(0,1fr) 148px}.fv-pic{grid-area:1/1/4/2}.fv-x{grid-area:1/2;justify-self:end;margin:8px 8px 0}.fv-top div{grid-area:2/2;padding:4px 8px}.fv-foot{grid-area:3/2;align-content:end;padding:8px}.fv-foot :is(button,a){width:100%;padding:0 6px;font-size:13px}.fv-foot form{width:100%;flex-wrap:wrap}.fv-foot input{flex:none;width:100%;padding:0 10px}}';
 D.head.append(style);
 const box = D.createElement('dialog'); box.className = 'fv'; box.id = 'fullVideo'; box.setAttribute('aria-label', 'Full video');
 box.innerHTML = '<div class="fv-top"><div><b></b><span></span></div><button type="button" class="fv-x" aria-label="Close the video">✕</button></div><div class="fv-pic"></div><div class="fv-foot"><button type="button" class="fv-other">Wrong video?</button><a target="_blank" rel="noopener"></a><form hidden><input type="text" inputmode="url" autocomplete="off" aria-label="YouTube link for this song" placeholder="Paste a YouTube link"><button>Use it</button></form></div>';
 D.body.append(box);
 const q = s => box.querySelector(s), pic = q('.fv-pic'), form = q('form'), link = q('a'), field = q('input'), other = q('.fv-other');
 let song = null, id = '', frame = null, heard = false, state = -1, ask = 0;
 const tell = (func, ...args) => frame?.contentWindow?.postMessage(JSON.stringify({ event: 'command', func, args, id: ME, channel: 'widget' }), HOST);
 const note = s => { const p = D.createElement('p'); p.setAttribute('role', 'status'); p.textContent = s; pic.replaceChildren(p); };
 const search = t => 'https://www.youtube.com/results?' + new URLSearchParams({ search_query: t.artist + ' ' + plain(t.title) + ' official video' });
 function foot(open) { form.hidden = !open; other.hidden = open; link.textContent = id ? 'Open on YouTube' : 'Search on YouTube'; link.href = id ? 'https://www.youtube.com/watch?v=' + id : search(song); }
 function unmount() { frame?.remove(); frame = null; heard = false; state = -1; }
 function mount(x) {
  unmount(); id = x; foot(false);
  const mine = frame = D.createElement('iframe'), u = new URL(HOST + '/embed/' + x); for (const [k, v] of Object.entries({ enablejsapi: 1, autoplay: 1, playsinline: 1, rel: 0, origin: location.origin })) u.searchParams.set(k, v);
  mine.title = 'Full video of ' + song.title; mine.allow = 'autoplay; encrypted-media; fullscreen; picture-in-picture'; mine.allowFullscreen = true; mine.referrerPolicy = 'strict-origin-when-cross-origin';
  mine.addEventListener('load', () => { let n = 0; const hello = () => { if (frame !== mine || heard || n++ > 20) return; mine.contentWindow?.postMessage(JSON.stringify({ event: 'listening', id: ME, channel: 'widget' }), HOST); setTimeout(hello, 250); }; hello(); });
  mine.src = u.href; pic.replaceChildren(mine);
  F.take(ME, { title: song.title, by: song.artist, on: { play: () => tell('playVideo'), pause: () => tell('pauseVideo') }, quiet: () => box.close() });
 }
 function none(s) { unmount(); F.give(ME); id = ''; note(s); foot(true); }
 addEventListener('message', e => {
  if (!frame || e.origin !== HOST || e.source !== frame.contentWindow) return; let m; try { m = typeof e.data === 'string' ? JSON.parse(e.data) : e.data; } catch { return; } if (!m || typeof m !== 'object') return; heard = true;
  if (m.event === 'onError') { const was = id; none('YouTube does not play this video here. Open it on YouTube, or paste another link.'); id = was; foot(true); return; }
  if (Number.isFinite(m.info?.playerState)) { state = m.info.playerState; F.state(state === 1, m.info.currentTime || 0, m.info.duration || 0); }
 });
 async function open(t = current) {
  if (!able(t) || box.open) return; if (offline()) return toast('You are offline');
  song = { id: t.id, title: t.title, artist: t.artist }; id = ''; const n = ++ask; q('b').textContent = t.title; q('.fv-top span').textContent = t.artist; field.value = ''; foot(false); other.hidden = true; note('Looking for the full video'); box.showModal();
  let x; try { x = await find(song); } catch { x = null; } if (n !== ask || !box.open || frame) return;
  x ? mount(x) : none(x === null ? 'The video search did not answer. Try again later, or paste a link.' : 'No full video found. Search on YouTube, then paste its link here. This song will remember it.');
 }
 box.addEventListener('close', () => { ask++; unmount(); pic.replaceChildren(); F.give(ME); });
 box.addEventListener('keydown', e => { if (e.key !== 'Escape') e.stopPropagation(); }); // not for the player's shortcuts
 q('.fv-x').addEventListener('click', () => box.close()); other.addEventListener('click', () => { foot(true); field.focus(); });
 form.noValidate = true; field.addEventListener('input', () => field.setCustomValidity('')); // said at the field: a toast would be under this window
 form.addEventListener('submit', e => { e.preventDefault(); const x = idOf(field.value); if (!x) { field.setCustomValidity('That is not a YouTube video link'); return field.reportValidity(); } keep(song, x, true); ask++; field.value = ''; mount(x); });

 // ---------- the icon ----------
 const button = D.createElement('button'); button.type = 'button'; button.className = 'fv-open'; button.innerHTML = ICON; button.title = 'Full video on YouTube'; button.setAttribute('aria-label', 'Full video on YouTube');
 button.addEventListener('click', e => { e.stopPropagation(); open(); });
 const place = () => { if (!able(current)) button.remove(); else if (button.parentNode !== now) now.append(button); };
 new MutationObserver(place).observe(now, { childList: true }); place();
 G.AfterhoursFullVideo = Object.freeze({ open, icon: ICON, able, state: () => ({ open: box.open, id, state }) });
})(typeof window === 'undefined' ? globalThis : window);
