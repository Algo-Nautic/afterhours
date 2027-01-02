'use strict';
// flow/feed.js: the feed. One thing per screen, the next one a swipe away. Only the screen you are on and its two neighbours exist;
// one player at a time has a source, and it is let go when you move on. Sound is asked for at audio-focus.js, never taken.
(function (G) {
 const D = document, C = G.AfterhoursFlowCore, V = G.AfterhoursFlowViz, { h, set } = V, X = G.AfterhoursFocus, NOW = () => Date.now();
 // ---------- what is kept: in this browser, apart for every copy of Afterhours (two copies on one address never share) ----------
 const KEY = 'flow-feed-v1:' + location.pathname.replace(/[^/]*$/, ''); let st, dirty = false;
 const read = () => { try { return C.clean(JSON.parse(localStorage.getItem(KEY))); } catch { return C.fresh(); } }; st = read();
 const keep = (soon = false) => { dirty = true; if (!soon) flush(); }; const flush = () => { if (!dirty) return; dirty = false; try { localStorage.setItem(KEY, JSON.stringify(st)); } catch { toast('This browser has no room left to save Flow’s progress'); } };
 addEventListener('pagehide', () => { leave(); flush(); }); addEventListener('storage', e => { if (e.key === KEY && !box.open) st = read(); });
 const today = () => st.days[C.key(NOW())] ||= { secs: 0, learn: 0, asked: 0, right: 0, solved: 0, tried: 0 };
 const still = matchMedia('(prefers-reduced-motion:reduce)'), offline = () => G.AfterhoursNetwork?.offline() ?? navigator.onLine === false, saver = () => !!navigator.connection?.saveData, IOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
 const clock = s => { s = Math.max(0, Math.round(s || 0)); const m = Math.floor(s / 60); return (m >= 60 ? Math.floor(m / 60) + ':' + String(m % 60).padStart(2, '0') : m) + ':' + String(s % 60).padStart(2, '0'); };

 // ---------- what can be shown ----------
 const TAG = { focus: 'DanielPink_2009G AdamGrant_2016 DerekSivers_2010G AndyPuddicombe_2012S MattKillingsworth_2011X PicoIyer_2014S MarilyOppezzo_2017X TimUrban_2016', discipline: 'MattCutts_2011U AngelaDuckworth_2013S RichardStJohn_2009U JohnWooden_2001 KiranBirSethi_2009I JohnDoerr_2018 MatthieuRicard_2004', gym: 'DianaNyad_2013W LewisPugh_2010G LewisPugh_2009G MatthewChilds_2009U MayElKhalil_2013G DavidEpstein_2014', confidence: 'MikeKinney_2017S TimFerriss_2008P DavidKelley_2012 ReshmaSaujani_2016 DamonDavis_2017U KiranBedi_2010W TinaSeelig_2018S', comeback: 'HughHerr_2014 CarolineCasey_2010W GabbyGiffords_2014 JiHaePark_2013 ElizabethGilbert_2014 AstroTeller_2016', resilience: 'BreneBrown_2010X SusanDavid_2017W KellyMcGonigal_2013G ChrisHadfield_2014 TimFerriss_2017 LouieSchwartzberg_2012X RobertWaldinger_2015X', career: 'RichardStJohn_2005 SimonSinek_2009X ElizabethGilbert_2009 ShiloSuleman_2011P ChetnaGalaSinha_2018' }, tagOf = {}; for (const [k, l] of Object.entries(TAG)) for (const id of l.split(' ')) tagOf[id] = k;
 // Drive's own feed (pep-videos.js) sorts its videos by how you feel; here the title may say gym or career.
 const FEEL = { start: 'discipline', push: 'discipline', focus: 'focus', back: 'comeback', steady: 'resilience', finish: 'resilience', win: 'confidence', desi: 'desi' }, topicOf = v => v.mood === 'desi' ? 'desi' : /\b(gym|workout|training|muscles?|bodybuild\w*)\b/i.test(v.title) ? 'gym' : /\b(careers?|jobs?|business|entrepreneurs?|startups?|millionaires?|rich)\b/i.test(v.title) ? 'career' : FEEL[v.mood] || 'discipline';
 const TUBES = (G.AfterhoursPepVideos || []).map(v => ({ id: 'yt:' + v.id, yt: v.id, kind: 'video', channel: 'pep', topic: topicOf(v), fire: /push|finish/.test(v.mood), title: v.title, by: v.by, brief: !v.long, tall: v.tall, level: 1 }));
 const PEP = (G.AfterhoursDriveVideos || []).map(v => ({ id: 'ia:' + v.id, ia: v.id, kind: 'video', channel: 'pep', topic: v.mood === 'music' ? 'music' : tagOf[v.id] || 'focus', fire: /push|finish/.test(v.mood), title: v.title, by: 'TED', secs: v.secs, level: 1 }));
 const LESSONS = (G.AfterhoursFlowLessons || []).map(l => ({ ...l, channel: l.kind === 'dsa' ? 'dsa' : 'design' })), LESSON = new Map(LESSONS.map(l => [l.id, l]));
 const items = () => { const all = [...PEP, ...TUBES, ...LESSONS, ...(G.AfterhoursFlowVideos || []), ...st.packs.flatMap(p => p.items), ...st.added], seen = new Set(); return all.filter(x => !seen.has(x.id) && seen.add(x.id)).map(x => { const n = x.kind === 'video' && x.channel === 'dsa' && /leet\s?code\s*#?(\d+)/i.exec(x.title)?.[1], l = n && LESSONS.find(l => l.lc?.n === +n); return l ? { ...x, spoils: l.id } : x; }); };
 const find = id => items().find(x => x.id === id), pepOn = () => G.AfterhoursDrive?.on?.() !== false, W = () => G.AfterhoursDriveWatch;
 // A Pep video keeps one place, here and in Pep talks.
 const placeOf = x => { const p = st.seen[x.id]?.pos; if (p) return p; const q = x.ia && W()?.place?.(x.ia); return q ? q[0] : 0; };
 const poster = x => x.ia ? `https://archive.org/services/img/${x.ia}` : x.yt ? `https://i.ytimg.com/vi/${x.yt}/${x.tall ? 'oar2' : 'hqdefault'}.jpg` : '';
 const source = x => x.ia ? 'https://archive.org/details/' + x.ia : x.yt ? 'https://www.youtube.com/watch?v=' + x.yt : x.list ? 'https://www.youtube.com/playlist?list=' + x.list : x.url || '';

 // ---------- files of your own ----------
 const db = () => new Promise((ok, no) => { const r = indexedDB.open('afterhours-flow', 1); r.onupgradeneeded = () => r.result.createObjectStore('files'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
 const file = async (mode, f) => { const d = await db(); try { return await new Promise((ok, no) => { const t = d.transaction('files', mode), r = f(t.objectStore('files')); t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => no(t.error); }); } finally { d.close(); } };

 // ---------- players ----------
 // Both kinds answer the same: play, pause, seek, rate, mute, at, length, playing, muted, end.
 // Two <video> elements at most for the whole feed: the one on screen and the next one, warming up. Both are made in the tap that opens
 // Flow, because an iPhone lets an element make sound only after a tap has started it.
 const pool = []; const wash = v => { v.pause(); v.removeAttribute('src'); v.replaceChildren(); v.load(); v.dataset.id = ''; v.remove(); };
 const bless = () => { while (pool.length < 2) { const v = h('video', { playsinline: true, preload: 'none' }); v.dataset.id = ''; pool.push(v); } if (IOS) for (const v of pool) if (!v.getAttribute('src')) { v.load(); } };
 const srcOf = async x => x.ia ? `https://archive.org/download/${x.ia}/${x.ia}.mp4` : x.url || (x.own ? (f => { if (!f) throw Error('gone'); return URL.createObjectURL(f.blob); })(await file('readonly', s => s.get(x.own))) : '');
 function direct(x, spot, hear) {
  let v = pool.find(p => p.dataset.id === x.id) || pool.find(p => !p.dataset.id) || pool[0], blob = '', dead = false, want = false; if (v.dataset.id && v.dataset.id !== x.id) wash(v); const warm = v.dataset.id === x.id; v.dataset.id = x.id; v.preload = 'auto'; spot.append(v); const ab = new AbortController(), on = (e, f) => v.addEventListener(e, f, { signal: ab.signal });
  for (const e of ['play', 'playing', 'pause', 'waiting', 'seeked', 'volumechange', 'ratechange', 'loadedmetadata']) on(e, () => hear(e)); on('timeupdate', () => hear('time')); on('ended', () => hear('ended')); on('error', () => { if (v.getAttribute('src')) hear('error'); });
  const place = () => { const at = placeOf(x); if (at > 0 && at < v.duration - 5) v.currentTime = at; v.playbackRate = v.defaultPlaybackRate = st.rate; }; if (warm && v.readyState >= 1) queueMicrotask(place); else on('loadedmetadata', place);
  if (!warm) { const go = u => { if (dead) return; if (u.startsWith('blob:')) blob = u; v.src = u; if (want) self.play(); }; if (x.own) srcOf(x).then(go, () => hear('error')); else v.src = x.ia ? `https://archive.org/download/${x.ia}/${x.ia}.mp4` : x.url; }
  if (x.own) file('readonly', s => s.get(x.own)).then(f => { if (dead || !f?.vtt) return; const t = h('track', { kind: 'captions', label: 'Captions', srclang: 'en', default: true, src: 'data:text/vtt;charset=utf-8,' + encodeURIComponent(f.vtt) }); v.append(t); self.captions = true; t.track.mode = st.captions ? 'showing' : 'hidden'; hear('captions'); }, () => {});
  const self = { el: v, captions: false, play() { want = true; if (!v.getAttribute('src')) return; v.play().catch(e => { if (!dead && e?.name === 'NotAllowedError') { if (!v.muted) { v.muted = true; v.play().catch(() => hear('blocked')); hear('silenced'); } else hear('blocked'); } }); }, pause() { want = false; v.pause(); }, seek(t) { if (v.readyState) v.currentTime = Math.max(0, Math.min(v.duration || t, t)); }, rate(r) { v.playbackRate = v.defaultPlaybackRate = r; }, mute(m) { v.muted = m; v.volume = X.volume(); }, at: () => v.currentTime, length: () => Number.isFinite(v.duration) ? v.duration : x.secs, playing: () => !v.paused && !v.ended, waiting: () => !v.paused && v.readyState < 3, muted: () => v.muted,
   cc(on) { for (const t of v.textTracks) t.mode = on ? 'showing' : 'hidden'; }, pip: D.pictureInPictureEnabled || v.webkitSupportsPresentationMode?.('picture-in-picture') ? () => { if (D.pictureInPictureElement) return D.exitPictureInPicture(); return v.requestPictureInPicture ? v.requestPictureInPicture() : v.webkitSetPresentationMode('picture-in-picture'); } : null, inPip: () => D.pictureInPictureElement === v || v.webkitPresentationMode === 'picture-in-picture',
   end() { dead = true; ab.abort(); wash(v); if (blob) URL.revokeObjectURL(blob); } }; return self;
 }
 // The next video gets its first bytes while you watch this one, so a swipe starts at once. Not when saving data.
 function warm(x) { const v = pool.find(p => !p.dataset.id); if (!v || !x?.ia && !x?.url || saver() || offline()) return; v.dataset.id = x.id; v.preload = 'metadata'; v.muted = true; v.src = x.ia ? `https://archive.org/download/${x.ia}/${x.ia}.mp4` : x.url; v.load(); }
 const cool = not => { for (const v of pool) if (v.dataset.id && v.dataset.id !== not && !leaving.some(p => p.el === v)) wash(v); };
 // YouTube's own player in its own frame, asked by messages. Nothing is laid over it and its controls stay: those are its rules.
 // Fingers go through it to the feed, or a swipe over the picture would be lost in it. It takes them itself only when you tapped and the
 // phone refused (then a tap inside it is what helps), in full screen, and when asked to under More. Never because it loads slowly.
 const YT = 'https://www.youtube-nocookie.com';
 function tube(x, spot, hear, auto) {
  const s = { at: placeOf(x), dur: x.secs, state: -1, muted: !sound, rate: st.rate }; let up = false, dead = false, knock = 0, refused = false, told = 0, asked = false;
  // A phone may refuse a start with sound that no tap asked for. Then it plays without, and the sound button says so.
  const silent = () => { if (dead || s.state === 1 || s.state === 3 || s.muted) return; refused = s.muted = true; told = NOW(); cmd('mute'); cmd('playVideo'); hear('refused'); };
  const q = new URLSearchParams({ enablejsapi: '1', playsinline: '1', rel: '0', autoplay: '1', origin: location.origin, start: String(Math.floor(s.at)), ...(sound ? {} : { mute: '1' }), ...(st.captions ? { cc_load_policy: '1' } : {}), ...(x.list ? { list: x.list, listType: 'playlist' } : {}) });
  const f = h('iframe', { src: `${YT}/embed/${x.list ? 'videoseries' : x.yt}?${q}`, title: x.title, allow: 'autoplay; encrypted-media; picture-in-picture; fullscreen', allowfullscreen: true, referrerpolicy: 'strict-origin-when-cross-origin' }); spot.append(f); const own = on => f.classList.toggle('own', on); const stuck = ms => setTimeout(() => { if (!dead && s.state !== 1 && s.state !== 3) { own(true); hear('press'); } }, ms); if (!auto) stuck(4000);
  const post = m => { try { f.contentWindow?.postMessage(JSON.stringify({ id: 'flow', channel: 'widget', ...m }), YT); } catch {} }, cmd = (func, ...args) => post({ event: 'command', func, args });
  const listen = e => {
   if (e.source !== f.contentWindow || e.origin !== YT) return; let m; try { m = typeof e.data === 'string' ? JSON.parse(e.data) : e.data; } catch { return; } if (!m || typeof m !== 'object') return;
   if (!up) { up = true; clearInterval(knock); if (auto) setTimeout(silent, 1800); for (const n of ['onStateChange', 'onError']) cmd('addEventListener', n); if (s.rate !== 1) cmd('setPlaybackRate', s.rate); } if (m.event === 'onError') return hear('error', +m.info); const i = m.info; if (!i || typeof i !== 'object') return; const was = s.state, mute = s.muted;
   if (Number.isFinite(i.currentTime)) s.at = i.currentTime; if (i.duration > 0) s.dur = i.duration; if (typeof i.muted === 'boolean' && NOW() - told > 700) s.muted = i.muted; /* a report from before your tap must not undo it */ if (i.playbackRate > 0) s.rate = i.playbackRate; if (Number.isInteger(i.playerState)) s.state = i.playerState;
   if (s.state !== was && s.state === 1 && !asked) own(false); if (s.state !== was) hear(s.state === 0 ? 'ended' : s.state === 1 ? 'playing' : s.state === 2 ? 'pause' : 'waiting'); else if (s.muted !== mute) hear('volumechange'); else hear('time');
  }; addEventListener('message', listen); knock = setInterval(() => post({ event: 'listening' }), 400); f.addEventListener('load', () => post({ event: 'listening' }));
  return { el: f, tube: true, captions: true, play: () => { cmd('playVideo'); stuck(1200); }, pause: () => cmd('pauseVideo'), seek: t => { s.at = Math.max(0, t); cmd('seekTo', s.at, true); hear('time'); }, rate: r => { s.rate = r; cmd('setPlaybackRate', r); }, refused: () => refused, mute: m => { const was = s.state; refused = false; told = NOW(); s.muted = m; cmd(m ? 'mute' : 'unMute'); if (!m && was === 1) stuck(900); }, hand() { asked = true; own(true); }, at: () => s.at, length: () => s.dur, playing: () => s.state === 1 || s.state === 3, waiting: () => s.state === 3, muted: () => s.muted, cc: null, pip: null, inPip: () => false, end() { if (dead) return; dead = true; clearInterval(knock); removeEventListener('message', listen); f.remove(); } };
 }

 // ---------- the frame ----------
 const ICON = { close: 'M6 6l12 12M18 6 6 18', me: 'M5 20V11M12 20V4M19 20v-6', sound: 'M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11', mute: 'M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM16 9.5l5 5M21 9.5l-5 5', save: 'M6.5 4h11v16L12 15.8 6.5 20z', note: 'M5 19l.8-3.6L15.9 5.3a1.6 1.6 0 0 1 2.3 0l.5.5a1.6 1.6 0 0 1 0 2.3L8.6 18.2z', more: 'M6 12h.01M12 12h.01M18 12h.01', play: 'M8 5.5v13l10.5-6.5z', pause: 'M8.5 6v12M15.5 6v12', bolt: 'M13 3 5.5 13.5H11L10 21l7.5-10.5H12z', back: 'M15 5l-7 7 7 7', next: 'M6 9l6 6 6-6' };
 const icon = k => V.s('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true', class: 'i-' + k }, V.s('path', { d: ICON[k] }));
 const btn = (label, k, on, cl = '') => h('button', { type: 'button', class: 'ff-ic ' + cl, 'aria-label': label, title: label, onclick: on }, icon(k));
 const word = (label, on, cl = '') => h('button', { type: 'button', class: 'ff-b ' + cl, onclick: on }, label);
 const TABS = [['foryou', 'For you'], ['pep', 'Pep'], ['dsa', 'LeetCode'], ['design', 'System Design']];
 const tabs = h('div', { class: 'ff-tabs', role: 'tablist', 'aria-label': 'Channel' }, TABS.map(([k, n]) => h('button', { type: 'button', role: 'tab', 'data-ch': k, onclick: () => channel(k) }, n)));
 const second = h('div', { class: 'ff-second' }), top = h('header', { class: 'ff-top' }, h('div', { class: 'ff-bar' }, btn('Back to music', 'close', () => close()), tabs, btn('Your progress', 'me', () => G.AfterhoursFlowYou.open())), second);
 const track = h('div', { class: 'ff-track' }), list = h('div', { class: 'ff-feed', tabindex: '0', 'aria-label': 'Feed. Arrow down for the next one' }, track), line = h('input', { type: 'range', class: 'ff-range', min: '0', max: '1', step: '0.1', value: '0', 'aria-label': 'Position' }), bubble = h('output', { class: 'ff-time', 'aria-hidden': 'true' }), foot = h('div', { class: 'ff-foot', hidden: true }, line, bubble), timebar = h('i', { class: 'ff-session', 'aria-hidden': 'true' }), live = h('p', { class: 'ff-live', role: 'status' }), told_ = h('p', { class: 'ff-told', 'aria-live': 'polite' });
 const box = h('dialog', { id: 'flowFeed', class: 'ff', 'aria-label': 'Flow' }, list, top, timebar, foot, live, told_); D.body.append(box);
 // A sheet over the feed: details, notes, progress. A dialog of its own, so focus and Escape are right by themselves.
 const sheetBody = h('div', { class: 'ff-sheet-body' }), sheetTitle = h('h2', { id: 'ffSheetTitle' }), sheet = h('dialog', { class: 'ff-sheet', 'aria-labelledby': 'ffSheetTitle' }, h('header', null, sheetTitle, btn('Close', 'close', () => sheet.close())), sheetBody); D.body.append(sheet); let sheetEnd = null;
 function show(title, body, { end, small, secret } = {}) { const f = sheetEnd; sheetEnd = null; f?.(); set(sheetTitle, title); sheet.classList.toggle('small', !!small); sheetBody.replaceChildren(...[body].flat()); sheetBody.scrollTop = 0; sheetEnd = end || null; if (!sheet.open) sheet.showModal(); }
 sheet.addEventListener('close', () => { const f = sheetEnd; sheetEnd = null; f?.(); sheetBody.replaceChildren(); list.focus({ preventScroll: true }); again(); }); sheet.addEventListener('click', e => { if (e.target === sheet) sheet.close(); }); sheet.addEventListener('keydown', e => e.stopPropagation());

 // ---------- the list ----------
 let feed = [], at = -1, sound = true, player = null, live_ = null, seed = 1, session = null, opened = false, calmT = 0, fire = false, holding = false, pushed = false, turnedAt = 0, later = false, leaving = [];
 const shells = () => track.children, cur = () => feed[at], known = new Map(); // index → what mount() made
 function fillUp(n = 12) {
  const more = fire ? [] : C.plan({ items: items(), state: st, channel: st.channel, mode: session.mode, now: NOW(), seed: seed + feed.length, n, before: feed, pep: pepOn() }); if (!feed.length && more[0]?.yt && more[0].channel === 'pep') { const i = more.findIndex(x => x.ia), talk = i < 0 && C.plan({ items: items().filter(x => x.ia && !st.hidden[x.id] && (!st.pepTopic || x.topic === st.pepTopic)), state: st, channel: 'pep', mode: session.mode, now: NOW(), seed, n: 1, before: [], pep: true }).find(x => x.ia); if (i > 0) more.unshift(...more.splice(i, 1)); else if (talk) more.unshift(talk); } for (const x of more) push(x); // begin with one that may start by itself
  if (!more.length && feed.at(-1)?.kind !== 'end') push({ id: 'end', kind: 'end', channel: '', why: '' });
 }
 const push = (x, i = feed.length) => { const e = h('section', { class: 'ff-slide k-' + x.kind + (/quiz|end/.test(x.kind) || x.kind === 'design' && !x.sim.live ? ' untimed' : '') }); e.hidden = true; feed.splice(i, 0, x); track.insertBefore(e, shells()[i] || null); };
 function start(first) {
  leave(); for (const k of [...known.keys()]) unmount(k); feed = []; at = -1; reel.still(); track.replaceChildren(); seed = (NOW() / 1000) | 0; if (!session || session.mode !== st.mode) session = { mode: st.mode, from: NOW(), spent: 0, learned: 0, asked: 0, right: 0, over: false };
  if (fire) { const f = items().filter(x => x.channel === 'pep' && !st.hidden[x.id] && (x.fire || x.mine)), by = x => st.seen[x.id]?.at || 0; f.sort((a, b) => by(a) - by(b) || C.key(NOW()).split('').reduce((n, c) => n * 31 + c.charCodeAt(0) | 0, a.id.length) - C.key(NOW()).split('').reduce((n, c) => n * 31 + c.charCodeAt(0) | 0, b.id.length)); const i = f.findIndex(x => !x.yt && !x.list); if (i > 0) f.unshift(...f.splice(i, 1)); for (const x of f.slice(0, 60)) push({ ...x, why: '' }); }
  else { if (first) push({ ...first, why: first.why || '' }); fillUp(); } paintTop(); go(0);
 }
 function channel(k) { if (fire || st.channel !== k || session?.mode === 'pep') { fire = false; if (st.mode === 'pep' && k !== 'pep') st.mode = 'open'; st.channel = k; keep(); start(); } else go(0); }
 function paintTop() {
  for (const b of tabs.children) { const on = b.dataset.ch === (st.mode === 'pep' ? 'pep' : st.channel); b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; if (b.dataset.ch === 'pep') b.hidden = !pepOn(); if (on && opened) b.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
  const pep = st.channel === 'pep' || st.mode === 'pep', n = second.scrollLeft;
  second.replaceChildren(...(pep ? [h('button', { type: 'button', class: 'ff-fire', 'aria-pressed': String(fire), onclick: fireUp }, icon('bolt'), 'Fire me up'), ...[['', 'All'], ...Object.entries(C.PEP)].filter(([k]) => !k || items().some(x => x.channel === 'pep' && x.topic === k)).map(([k, t]) => h('button', { type: 'button', class: 'ff-chip', 'aria-pressed': String(!fire && st.pepTopic === k), onclick: () => { fire = false; st.pepTopic = k; keep(); start(); } }, t))] : [h('button', { type: 'button', class: 'ff-chip', onclick: modes, 'aria-haspopup': 'dialog' }, C.MODES[st.mode].name + (C.MODES[st.mode].mins ? ', ' + C.MODES[st.mode].mins + ' min' : ''), icon('next'))])); second.scrollLeft = n;
 }
 // One tap: the talks that push hardest, with sound, now.
 function fireUp() { if (!pepOn()) return; bless(); fire = true; sound = true; st.channel = 'pep'; if (st.mode !== 'open' && st.mode !== 'pep') st.mode = 'open'; keep(); start(); }
 function modes() { show('How long do you have?', h('div', { class: 'ff-list' }, Object.entries(C.MODES).filter(([k]) => k !== 'pep' || pepOn()).map(([k, m]) => h('button', { type: 'button', 'aria-pressed': String(st.mode === k), onclick: () => { st.mode = k; session = null; fire = false; keep(); sheet.close(); start(); } }, h('b', null, m.name), h('span', null, { open: 'No end, questions now and then', quick: 'Two minutes: short lessons and questions', break: 'Five minutes', sprint: 'Fifteen minutes, then a summary', deep: 'Harder lessons and whole talks', pep: 'Only Pep', review: 'Only what is due for review' }[k])))), { small: true }); }

 // ---------- one screen ----------
 const kicker = x => h('p', { class: 'ff-kick' }, x.kind === 'video' ? [x.by, x.channel !== 'pep' && x.topic ? C.NAME[x.topic] : '', x.secs ? Math.max(1, Math.round(x.secs / 60)) + ' min' : ''].filter(Boolean).join(' · ') : x.kind === 'dsa' ? 'Problem · ' + ['Easy', 'Medium', 'Hard'][x.level - 1] : ({ hld: 'System design', case: 'Design exercise', lld: 'Low-level design' }[x.track] || '') + ' · ' + C.NAME[x.topic]);
 function actions(x) { const on = () => String(!!st.saved[x.id]), s = btn('Save', 'save', () => bookmark(x), 'a-save'); s.setAttribute('aria-pressed', on()); return h('div', { class: 'ff-acts' }, x.kind === 'video' ? [btn('Sound', 'sound', () => hearing(player ? player.muted() : !sound), 'a-sound'), h('button', { type: 'button', class: 'ff-ic a-rate', onclick: () => { const l = [1, 1.25, 1.5, 1.75, 2, .75], i = l.indexOf(st.rate); st.rate = l[(i + 1) % l.length]; keep(); player?.rate(st.rate); again(); } }, '1×')] : null, s, btn('Notes', 'note', () => G.AfterhoursFlowStudy.notes(x)), btn('More', 'more', () => more(x))); }
 function mount(i) {
  if (known.has(i) || !feed[i]) return; const x = feed[i], e = shells()[i]; let m = { update() {}, end() {} };
  if (x.kind === 'video') {
   const img = poster(x), stage = h('div', { class: 'ff-stage' + (x.yt || x.list ? ' tube' : '') + (x.tall ? ' tall' : ''), style: img ? { '--poster': `url("${img}")` } : {} }, h('div', { class: 'ff-screen' }, img ? h('img', { src: img, alt: '', loading: 'eager', referrerpolicy: 'no-referrer' }) : null, h('button', { type: 'button', class: 'ff-play', 'aria-label': 'Play ' + x.title, onclick: ev => { ev.stopPropagation(); toggle(); } }, icon('play'))));
   e.append(stage, h('div', { class: 'ff-info' }, h('p', { class: 'ff-msg', role: 'alert', hidden: true }), x.why ? h('p', { class: 'ff-why' }, x.why) : null, h('h2', null, x.title), kicker(x), actions(x))); m.stage = stage;
  } else if (x.kind === 'end') e.append(h('div', { class: 'ff-end' }, ending())); else m = { ...m, ...G.AfterhoursFlowStudy.slide(x, e, actions) };
  known.set(i, m);
 }
 function unmount(i) { known.get(i)?.end?.(); known.delete(i); shells()[i]?.replaceChildren(); }
 const around = i => { for (const k of [...known.keys()]) if (Math.abs(k - i) > 1) unmount(k); for (const k of [i, i + 1, i - 1]) mount(k); };
 const screenOf = () => known.get(at)?.stage?.querySelector('.ff-screen');
 // soft: you swiped on. It falls silent at once and keeps its last picture until it is out of sight.
 const gone = () => { for (const p of leaving.splice(0)) p.end(); };
 function leave(soft) { gone(); if (player) { note(); const p = player; player = null; if (soft) { p.pause(); leaving.push(p); } else p.end(); } known.get(at)?.sleep?.(); live_ = null; }
 const place = () => [...shells()].forEach((e, k) => { const near = Math.abs(k - at) <= 1; e.hidden = !near; if (near) e.style.transform = k === at ? '' : `translateY(${(k - at) * 100}%)`; e.inert = k !== at; });
 // To screen i: one further moves the strip (reel.js), anything else is simply there.
 function go(i) { i = Math.max(0, Math.min(feed.length - 1, i)); if (i === at) return; if (at >= 0 && Math.abs(i - at) === 1) return void reel.go(i - at); reel.still(); turnTo(i); arrived(); }
 // Screen i is the one you are on from here, while it still comes in. What can wait for it to stand still does: arrived().
 function turnTo(i, soft) {
  const quick = soft && NOW() - turnedAt < 260; turnedAt = NOW(); leave(soft); at = i; if (feed.length - i < 3) more_(); mount(i); place(); shells()[i].classList.remove('on', 'busy'); const x = cur(), m = known.get(i); set(told_, x?.title || x?.q?.q || 'The end'); if (!x) return;
  if (x.kind !== 'end' && x.kind !== 'quiz') { const s = st.seen[x.id] ||= { n: 0, at: 0 }; s.n++; s.at = NOW(); keep(true); } m.live?.(); live_ = m.line?.() || null;
  box.classList.toggle('ff-tube', !!(x.yt || x.list)); later = x.kind === 'video' && (!(x.yt || x.list) || x.channel === 'pep') && !saver(); if (later && !quick) { if (soft && (x.yt || x.list)) requestAnimationFrame(() => requestAnimationFrame(() => { if (later && at === i && box.open) begin(true); })); /* making that player is slow: the motion goes first */ else begin(true); } again(); calm();
 }
 const more_ = () => { if (cur() && cur().kind !== 'end' && !session.over) fillUp(8); };
 function arrived() {
  gone(); if (!box.open || at < 0) return; if (feed.length - at < 5) more_(); around(at); place(); if (later) { later = false; begin(true); }
  const far = feed[at + 2]; if (far?.kind === 'video' && poster(far) && !saver()) new Image().src = poster(far); clearTimeout(go.t); go.t = setTimeout(() => { const n = feed[at + 1]; if (box.open && n?.kind === 'video') warm(n); }, 1500);
 }
 const reel = G.AfterhoursReel.reel({ root: list, strip: track, size: () => list.clientHeight, can: d => !!feed[at + d], turn: d => turnTo(at + d, true), arrived, calm: () => still.matches, skip: e => !!e.closest('input,textarea,select') });
 // auto: it starts because you swiped, not because you pressed play.
 function begin(auto = false) {
  const x = cur(); if (x?.kind !== 'video' || player) return; later = false; leaving = leaving.filter(p => p.id !== x.id || void p.end()); const spot = screenOf(); if (!spot) return; const msg = t => { const p = shells()[at].querySelector('.ff-msg'); p.hidden = !t; set(p, t || ''); }; if (offline() && !x.own) return msg('You’re offline. Videos need a connection; lessons don’t.'); msg(''); if (!(x.yt || x.list)) cool(x.id);
  let told = 0; const make = x.yt || x.list ? tube : direct; const p = make(x, spot, (e, code) => { if (player !== p) return; const s = shells()[at]; s.classList.toggle('on', p.playing()); s.classList.toggle('busy', p.waiting());
   if (e === 'error') { s.classList.remove('on', 'busy'); msg(offline() ? 'You’re offline. Videos need a connection; lessons don’t.' : x.own ? 'This file is not in this browser any more.' : /^(101|150|153)$/.test(code) ? 'Its maker lets it play on YouTube only.' : 'This video didn’t load. Swipe on, or open it at its source under More.'); player = null; p.end(); X.give('flow', { resume: true }); again(); return; }
   if (e === 'silenced' || e === 'blocked') { if (e === 'silenced') sound = false; else s.classList.remove('on'); again(); } if (e === 'press') say('Press play on the video'); if (e === 'refused') again(); if (p.tube && e === 'volumechange' && !p.refused()) sound = !p.muted();
   if (e !== 'time') { own(); again(); calm(); } else { scrub(); if (NOW() - told > 5000) { told = NOW(); note(); } } if (e === 'ended') { note(true); s.classList.remove('on'); if (fire) go(at + 1); } }, auto); p.id = x.id; player = p; p.mute(!sound); p.rate(st.rate); if (!p.tube) p.play();
 }
 const note = ended => { const x = cur(); if (!player || x?.kind !== 'video') return; const t = player.at(), d = player.length(), s = st.seen[x.id] ||= { n: 1, at: NOW() }; if (!(d > 0) || !Number.isFinite(t) || !ended && t < 3) return; s.at = NOW(); s.dur = Math.round(d); if (ended || t > d * .93) { s.done = NOW(); delete s.pos; } else if (t > 10) s.pos = Math.floor(t); if (x.ia) W()?.mark?.(x.ia, s.pos || 0, s.dur); keep(true); };

 // ---------- sound: who has it ----------
 // A video you can hear has it; a silent one leaves the music alone. Paused by you, it keeps it, so nothing starts by itself.
 const meta = x => ({ title: x.title, by: x.by, art: poster(x), quiet: () => { sound = false; player?.pause(); player?.mute(true); again(); }, on: { play: () => player?.play(), pause: () => player?.pause(), nexttrack: () => go(at + 1), previoustrack: () => go(at - 1), seekbackward: d => jump(-(d?.seekOffset || 10)), seekforward: d => jump(d?.seekOffset || 10), seekto: d => { if (Number.isFinite(d?.seekTime)) player?.seek(d.seekTime); } } });
 let owned = ''; function own() { const x = cur(); if (player?.playing() && !player.muted()) { if (X.owner() !== 'flow' || owned !== x.id) { owned = x.id; X.take('flow', meta(x)); } } X.owner() === 'flow' && player && X.state(player.playing(), player.at(), player.length(), st.rate); }
 function hearing(on) { sound = on; st.sound = on; keep(); player?.mute(!on); if (on) { if (player?.playing()) own(); } else if (X.owner() === 'flow') X.give('flow'); again(); say(on ? 'Sound on' : X.musicOn() ? 'Muted, your music goes on' : 'Muted'); }
 const toggle = () => { const x = cur(); if (x?.kind !== 'video') return known.get(at)?.toggle?.(); if (!player) { begin(); return; } if (player.playing()) player.pause(); else { if (!player.muted()) X.take('flow', meta(x)); player.play(); } };
 const jump = s => { const t = timeline(); if (!t) return; t.to(t.at + (live_ ? Math.sign(s) : s)); scrub(); calm(); };
 const say = t => { set(live, t); live.classList.add('in'); clearTimeout(say.t); say.t = setTimeout(() => live.classList.remove('in'), 1600); };

 // ---------- the line: where you are in a video, an algorithm or a simulation ----------
 const timeline = () => live_ || (player && player.length() > 0 ? { at: player.at(), max: player.length(), step: .1, to: t => player?.seek(t), text: t => clock(t) + ' of ' + clock(player.length()) } : null);
 function scrub() { const t = timeline(); foot.hidden = !t; if (!t) return; if (!holding) { if (line.max !== String(t.max)) line.max = t.max; line.step = t.step || 1; line.value = t.at; } const v = +line.value; line.style.setProperty('--p', (100 * v / (t.max || 1)).toFixed(2) + '%'); const text = t.text(v); if (line.getAttribute('aria-valuetext') !== text) line.setAttribute('aria-valuetext', text); set(bubble, text); bubble.style.setProperty('--p', v / (t.max || 1)); }
 line.addEventListener('input', () => { holding = true; foot.classList.add('held'); const t = timeline(); if (live_) t.to(+line.value); scrub(); calm(); }); line.addEventListener('change', () => { timeline()?.to(+line.value); holding = false; foot.classList.remove('held'); scrub(); });

 // ---------- what you can do with it ----------
 function bookmark(x, where) { if (st.saved[x.id] && where) return pop(where); if (st.saved[x.id]) delete st.saved[x.id]; else { st.saved[x.id] = NOW(); if (where) pop(where); } keep(); again(); say(st.saved[x.id] ? 'Saved' : 'No longer saved'); }
 const pop = ([px, py]) => { const e = h('span', { class: 'ff-pop', style: { left: px + 'px', top: py + 'px' } }, icon('save')); box.append(e); setTimeout(() => e.remove(), 800); };
 async function share(x) { const url = x.kind === 'video' && !x.own ? source(x) : location.origin + location.pathname + '?flow=' + encodeURIComponent(x.id); try { if (navigator.share) await navigator.share({ title: x.title, url }); else { await navigator.clipboard.writeText(url); say('Link copied'); } } catch (e) { if (e?.name !== 'AbortError') say('Couldn’t share this here'); } }
 function full() { const s = screenOf(), v = player?.el; if (!s) return; if (D.fullscreenElement) return D.exitFullscreen(); const f = s.requestFullscreen ? s.requestFullscreen() : v?.webkitEnterFullscreen?.(); f?.then?.(() => screen.orientation?.lock?.('landscape').catch(() => {}), () => say('Full screen isn’t possible here')); }
 const forget = (x, text) => { st.hidden[x.id] = NOW(); keep(); sheet.close(); say(text); const i = at; if (feed[i + 1]) go(i + 1); };
 function more(x) {
  const l = [[x.kind === 'video' && x.own ? '' : 'Share', () => { sheet.close(); void share(x); }]];
  if (x.kind === 'video') l.push(['Full screen', () => { sheet.close(); full(); }], [player?.pip ? 'Picture in picture' : '', () => { sheet.close(); Promise.resolve(player.pip()).catch(() => say('Picture in picture isn’t possible here')); }], [player?.captions || x.yt || x.list ? (st.captions ? 'Captions off' : 'Captions on') : '', () => { st.captions = !st.captions; keep(); sheet.close(); if (player?.cc) player.cc(st.captions); else if (player?.tube) { note(); player.end(); player = null; begin(); } }], [player?.hand ? 'Use YouTube’s own buttons' : '', () => { sheet.close(); player?.hand(); say('The video takes your taps now. Swipe beside it'); }]);
  l.push(['Not interested', () => forget(x, 'You won’t see this again')]); if (x.kind === 'video') l.push([st.seen[x.id]?.done ? 'Mark as not watched' : 'Mark as watched', () => { const s = st.seen[x.id]; if (s.done) delete s.done; else { s.done = NOW(); delete s.pos; } keep(); sheet.close(); }]);
  show(x.title, [h('div', { class: 'ff-list' }, l.filter(a => a[0]).map(([n, f]) => h('button', { type: 'button', onclick: f }, h('b', null, n))), source(x) && x.kind === 'video' ? h('a', { href: source(x), target: '_blank', rel: 'noopener noreferrer' }, h('b', null, x.ia ? 'Open on the Internet Archive' : x.yt || x.list ? 'Open on YouTube' : 'Open its source')) : null), x.ia ? h('p', { class: 'ff-small' }, 'TED, via the Internet Archive · CC BY-NC-ND') : null], { small: true });
 }
 // Everything small that follows from the state: pressed buttons, the speed, the line.
 function again() {
  const x = cur(); if (!x) return; const e = shells()[at], s = e.querySelector('.a-save'), m = e.querySelector('.a-sound'), r = e.querySelector('.a-rate'); s?.setAttribute('aria-pressed', String(!!st.saved[x.id])); const on = player ? !player.muted() : sound;
  if (m && m.dataset.on !== String(on)) { m.dataset.on = on; m.replaceChildren(icon(on ? 'sound' : 'mute')); m.setAttribute('aria-pressed', String(on)); m.title = on ? 'Mute' : 'Sound on'; } if (r) { set(r, st.rate + '×'); r.setAttribute('aria-label', 'Speed, now ' + st.rate + ' times'); } const p = e.querySelector('.ff-play'); if (p) { const go = !!player?.playing(); p.setAttribute('aria-label', (go ? 'Pause ' : 'Play ') + x.title); } const mine = known.get(at); mine?.update?.(); live_ = mine?.line?.() || null; scrub();
 }
 // The controls step back while a video plays and come back with any touch. Not for YouTube (its rules) and not with the keyboard in them.
 function calm() { clearTimeout(calmT); box.classList.remove('ff-quiet'); if (player && !player.tube) calmT = setTimeout(() => { if (player?.playing() && !sheet.open && !holding && !box.querySelector('.ff-top :focus-visible,.ff-info :focus-visible')) box.classList.add('ff-quiet'); }, 2800); }

 // ---------- fingers and keys ----------
 let tapT = 0, tapAt = 0; list.addEventListener('click', e => {
  const x = cur(), on = e.target.closest('.ff-stage'); if (!on || !x || e.target.closest('button,a,input,iframe')) return; if (!player) return begin(); const t = e.timeStamp; if (t - tapAt < 300) { clearTimeout(tapT); tapAt = 0; return bookmark(x, [e.clientX, e.clientY]); } tapAt = t; clearTimeout(tapT); tapT = setTimeout(toggle, 230); // wait for a second tap: it saves
 });
 const step = d => go(at + d);
 for (const e of ['pointermove', 'pointerdown', 'keydown']) box.addEventListener(e, () => { touched = NOW(); if (e !== 'pointerdown') calm(); else setTimeout(calm, 0); }, { passive: true }); let touched = NOW();
 box.addEventListener('keydown', e => {
  if (e.key !== 'Escape') e.stopPropagation(); if (e.altKey || e.ctrlKey || e.metaKey) return; if (e.repeat && reel.moving() && /^(Arrow(Up|Down)|Page(Up|Down)|[jk])$/.test(e.key) && !e.target.matches('input,textarea,select')) return e.preventDefault(); const t = e.target, typing = t.matches('input:not([type=range]),textarea,select'), onLine = t === line; if (typing) return;
  if (t.getAttribute('role') === 'tab' && /^Arrow(Left|Right)$/.test(e.key)) { const l = [...tabs.children].filter(b => !b.hidden), n = l[(l.indexOf(t) + (e.key === 'ArrowRight' ? 1 : -1) + l.length) % l.length]; e.preventDefault(); n.focus(); n.click(); return; }
  if (t.type === 'range' && /^(Arrow|Home|End|Page)/.test(e.key)) return; const press = t.closest('button,a') && (e.key === ' ' || e.key === 'Enter'); if (press) return;
  const does = { ArrowDown: () => step(1), ArrowUp: () => step(-1), PageDown: () => step(1), PageUp: () => step(-1), j: () => step(1), k: () => step(-1), ' ': toggle, ArrowLeft: () => jump(-5), ArrowRight: () => jump(5), s: () => cur().kind !== 'end' && cur().kind !== 'quiz' && bookmark(cur()), m: () => hearing(!sound), f: full, n: () => cur().kind !== 'end' && cur().kind !== 'quiz' && G.AfterhoursFlowStudy.notes(cur()) }[e.key.length === 1 ? e.key.toLowerCase() : e.key]; if (does) { e.preventDefault(); does(); }
 });

 // ---------- time: what you learned today, and the end of a session ----------
 setInterval(() => {
  if (!box.open || D.hidden) return; const x = cur(), busy = player?.playing() || NOW() - touched < 60000; if (!busy || !session) return; const d = today(); d.secs++; session.spent++; if (x && x.channel && x.channel !== 'pep') { d.learn++; session.learned++; } keep(true); if (session.spent % 10 === 0) flush();
  const m = C.MODES[session.mode].mins * 60; timebar.style.transform = `scaleX(${m ? Math.min(1, session.spent / m) : 0})`; if (m && session.spent >= m && !session.over && !sheet.open) { session.over = true; for (let i = feed.length - 1; i > at; i--) { unmount(i); shells()[i].remove(); feed.pop(); } push({ id: 'end', kind: 'end', channel: '', why: '' }); mount(at + 1); place(); say('Time’s up. Finish this one, the summary is next'); }
 }, 1000);
 function ending() {
  const s = session, mins = Math.round(s.spent / 60), over = s.over, due = st.mode === 'review', text = [mins >= 1 ? mins + (mins === 1 ? ' minute' : ' minutes') : '', s.asked ? s.right + ' of ' + s.asked + ' questions right' : ''].filter(Boolean).join(', ');
  return [h('h2', null, over ? 'That was your ' + C.MODES[s.mode].mins + ' minutes' : due ? 'Nothing left to review today' : 'You’ve seen it all'), text ? h('p', null, text + '.') : null, !over && due ? h('p', null, 'Problems and lessons come back here on the day you are likely to forget them.') : null, h('div', { class: 'ff-row' }, word('Keep going', () => { st.mode = 'open'; session = null; keep(); start(); }, 'ff-main'), word('Back to music', () => close()))];
 }

 // ---------- in and out ----------
 function open({ id = '', channel: ch, late = false, fire: f = false } = {}) {
  st = dirty ? st : read(); bless(); opened = true; if (!pepOn() && (st.channel === 'pep' || st.mode === 'pep')) { st.channel = 'foryou'; st.mode = 'open'; } if (ch) st.channel = ch; fire = false; session = null; touched = NOW();
  // With music on, Flow begins silent and the music goes on; sound is one tap.
  sound = st.sound && !X.musicOn(); const x = id && find(id); if (x) st.channel = x.channel; if (!box.open) { box.showModal(); D.documentElement.classList.add('ff-open'); } if (!pushed) { pushed = true; history.pushState({ ...history.state, flow: 1 }, ''); }
  if (f) fireUp(); else start(x); list.focus({ preventScroll: true }); for (const p of st.packs) if (NOW() - p.at > C.DAY && !offline()) void G.AfterhoursFlowYou.refresh(p).catch(() => {}); if (id && !x) say('This lesson isn’t here any more');
 }
 // Everything happens at once, inside the tap: only then may a phone let the music go on.
 function close({ back = true, resume = true } = {}) {
  if (!box.open) return; if (sheet.open) sheet.close(); if (D.fullscreenElement) void D.exitFullscreen().catch(() => {}); leave(); X.give('flow', { resume }); clearTimeout(go.t); clearTimeout(calmT); clearTimeout(tapT); for (const k of [...known.keys()]) unmount(k); cool(''); feed = []; at = -1; reel.still(); track.replaceChildren(); box.close(); D.documentElement.classList.remove('ff-open'); flush(); if (pushed && back) { pushed = false; history.back(); } G.AfterhoursDrive?.again?.();
 }
 box.addEventListener('cancel', e => { e.preventDefault(); close(); }); addEventListener('popstate', () => { if (!pushed) return; if (sheet.open) { sheet.close(); history.pushState({ ...history.state, flow: 1 }, ''); return; } pushed = false; close({ back: false }); });
 // Hidden: a silent video only costs battery, and one you hear stops like a phone expects, unless it is in its own little window.
 D.addEventListener('visibilitychange', () => { if (D.hidden && player && !player.inPip()) { if (player.playing() && (player.muted() || !player.tube)) { player.pause(); open.back = player.muted(); } note(); flush(); } else if (!D.hidden && box.open && open.back) { open.back = false; player?.play(); } });
 G.AfterhoursFlowApp = Object.freeze({ open, close, show, sheet, keep, flush, say, start, go, find, items, LESSONS, LESSON, poster, source, icon, btn, word, clock, kicker, file, today, bookmark, again, calm, KEY, pause: () => player?.pause(), jumpTo: t => { begin(); player?.seek(t); }, where: () => player ? player.at() : 0, st: () => st, load: s => { st = C.clean(s); dirty = true; flush(); }, session: () => session, state: () => ({ open: box.open, at, n: feed.length, mounted: known.size, item: cur()?.id, kind: cur()?.kind, ids: feed.map(x => x.id), kinds: feed.map(x => x.kind), channels: feed.map(x => x.channel), playing: !!player?.playing(), muted: player ? player.muted() : !sound, sound, time: player?.at() || 0, players: box.querySelectorAll('video,iframe').length, sources: pool.filter(v => v.getAttribute('src')).length }) });
})(window);
