'use strict';
// pep-feed.js: motivation videos, full screen, one swipe apart. They play in YouTube's own player (youtube-nocookie.com), which is loaded
// only when the feed opens and leaves with it. One player serves the whole visit: a phone lets sound start in a tap, and that lasts as long
// as the player does. What you like, finish and skip orders the feed, in this browser only. After a dozen it says so, because you came to do something.
(function (G) {
 const REST = 12, clamp = n => Math.max(-8, Math.min(8, n));
 // Pure. The feed: what you tend to like first, what you have seen last, and not the same maker twice in a row when it can be helped.
 function order(list, st, rnd = Math.random) {
  const seen = new Map((st.seen || []).map((id, i) => [id, i])), by = st.taste?.by || {}, mood = st.taste?.mood || {};
  const left = list.filter(v => !(st.bad || []).includes(v.id)).map(v => ({ v, n: (by[v.by] || 0) * .25 + (mood[v.mood] || 0) * .2 + rnd() * 3 - (seen.has(v.id) ? 20 - Math.min(10, seen.get(v.id) / 60) : 0) })).sort((a, b) => b.n - a.n).map(x => x.v), out = [];
  while (left.length) { const i = left.slice(0, 12).findIndex(v => v.by !== out.at(-1)?.by); out.push(left.splice(Math.max(0, i), 1)[0]); } return out;
 }
 // Pure. Where a swipe goes: dy in pixels (up is negative), v in pixels per millisecond, h the height.
 const swipe = (dy, v, h) => Math.abs(dy) < 24 ? 0 : Math.abs(v) > .45 && Math.sign(v) === Math.sign(dy) || Math.abs(dy) > h * .22 ? (dy < 0 ? 1 : -1) : 0;
 const learn = (taste, v, n) => { const t = { by: { ...taste?.by }, mood: { ...taste?.mood } }; t.by[v.by] = clamp((t.by[v.by] || 0) + n); t.mood[v.mood] = clamp((t.mood[v.mood] || 0) + n * .5); return t; };
 if (typeof module !== 'undefined' && module.exports) module.exports = { order, swipe, learn, REST };
 if (typeof window === 'undefined') return;
 const O = G.AfterhoursOutside, D = G.AfterhoursDrive, T = G.AfterhoursDriveTalks, V = G.AfterhoursPepVideos; if (!O || !D || !T || !V) return;
 const HOST = 'https://www.youtube-nocookie.com', KEY = 'pep-feed-v1', st = { seen: [], liked: [], bad: [], taste: {}, sound: true, on: true, ...get(KEY, {}) }; for (const k of ['seen', 'liked', 'bad']) if (!Array.isArray(st[k])) st[k] = [];
 const keep = () => save(KEY, st), calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches, byId = new Map(V.map(v => [v.id, v]));
 const poster = v => `https://i.ytimg.com/vi/${v.id}/${v.tall ? 'oar2' : 'hqdefault'}.jpg`, off = () => G.AfterhoursNetwork?.offline() ?? navigator.onLine === false;
 let mood = '', list = [], at = 0, frame = null, state = -1, time = 0, dur = 0, muted = true, began = 0, live = false, turned = false, moving = false, count = 0, fails = 0, resting = false, wait = 0, hush = 0, refused = false;
 const now = () => list[at], F = G.AfterhoursFocus;
 // The sound is the feed's while it is open (audio-focus.js): your music waits, and the lock screen and headset move the videos.
 const own = () => { const v = now(); F.take('pep-feed', { title: v?.title, by: v?.by, art: v && poster(v), quiet: () => tell('pauseVideo'), on: { play: () => { own(); tell('playVideo'); }, pause: () => tell('pauseVideo'), nexttrack: () => go(1), previoustrack: () => go(-1) } }); };

 const style = document.createElement('style');
 style.textContent = 'html.pf-on,html.pf-on body{overflow:hidden}#pepFeed{outline:none}#pepFeed[open]{grid-template:auto minmax(0,1fr) auto/minmax(0,1fr)}#pepFeed{overscroll-behavior:none;user-select:none;-webkit-user-select:none}#pepFeed::before{display:none}.pf-haze{position:absolute!important;inset:0;overflow:hidden;pointer-events:none}.pf-glow{position:absolute;inset:-12%;max-width:none;width:124%;height:124%;object-fit:cover;filter:blur(44px) saturate(1.5) brightness(.5);transition:opacity .6s;opacity:.9}'
  + '.pf-top{display:flex;align-items:center;gap:8px;padding:calc(6px + env(safe-area-inset-top)) 8px 6px 12px}.pf-moods{flex:1;min-width:0;display:flex;gap:4px;overflow-x:auto;scrollbar-width:none;-webkit-mask:linear-gradient(90deg,#000 88%,transparent);mask:linear-gradient(90deg,#000 88%,transparent);padding-right:36px}.pf-moods button{flex:none;min-width:0!important;min-height:44px!important;padding:0 12px!important;background:none!important;color:#ffffffa8!important;font-size:15px!important}.pf-moods button[aria-pressed=true]{color:#fff!important;box-shadow:inset 0 -2px #fff;border-radius:0!important}.pf-top>button{flex:none}'
  + '.pf-stage{position:relative;overflow:hidden;touch-action:none;container-type:size;cursor:pointer}.pf-strip{position:absolute;inset:0;will-change:transform}.pf-slide{position:absolute;inset:0;display:grid;place-items:center}.pf-slide:nth-child(1){transform:translateY(-100%)}.pf-slide:nth-child(3){transform:translateY(100%)}.pf-box{position:relative;overflow:hidden;border-radius:20px;background:#000;height:min(100cqh,100cqw*16/9);aspect-ratio:9/16;box-shadow:0 20px 70px #0009}.wide>.pf-box{width:min(100cqw,100cqh*16/9);height:auto;aspect-ratio:16/9;border-radius:12px}.pf-box img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}.pf-box iframe{position:absolute;inset:0;width:100%;height:100%;border:0;opacity:0;transition:opacity .25s;pointer-events:none}.pf-box iframe.on{opacity:1}#pepFeed.direct .pf-box iframe{pointer-events:auto}'
  + '.pf-foot{padding:10px 16px calc(12px + env(safe-area-inset-bottom));display:grid;grid-template-columns:minmax(0,1fr);gap:6px;max-width:720px;width:100%;margin:0 auto;box-sizing:border-box}.pf-foot h2{margin:0;font:700 20px/1.2 var(--display,"Space Grotesk",sans-serif);letter-spacing:-.02em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.pf-by{display:flex;justify-content:space-between;gap:12px;margin:0;font-size:14px;color:#ffffffc4}.pf-by span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.pf-by a{flex:none;color:inherit;padding:14px 0 14px 20px;margin:-14px 0}.pf-line{display:block;width:100%;height:24px;margin:0;accent-color:#fff}.pf-acts{display:flex;justify-content:space-between;gap:6px}.pf-acts button{flex:1;min-width:0!important;padding:0 8px!important;white-space:nowrap}.pf-acts [data-pf=like][aria-pressed=true]{background:#ff3d5a}.pf-acts .pop{animation:pf-pop .45s cubic-bezier(.2,1.6,.4,1)}@keyframes pf-pop{40%{transform:scale(1.28)}}#pepFeed .pf-sound{background:#fff;color:#111}'
  + '.pf-rest,.pf-say{display:grid;align-content:center;justify-items:center;gap:16px;padding:24px;text-align:center}.pf-stage>.pf-rest,.pf-stage>.pf-say{position:absolute;inset:0;background:#08080ae8;cursor:default}.pf-rest[hidden],.pf-say[hidden]{display:none}.pf-rest b{font:700 clamp(40px,12vw,84px)/.98 var(--display,"Space Grotesk",sans-serif);letter-spacing:-.04em}.pf-rest p,.pf-say p{margin:0;max-width:30ch;color:#ffffffd0;font-size:16px}'
  + '@media(max-width:360px){.pf-foot{padding-left:10px;padding-right:10px}.pf-acts{gap:4px}.pf-acts button{padding:0 2px!important;font-size:13px!important}}@media(orientation:landscape) and (max-height:520px){#pepFeed[open]{grid-template:auto 1fr/1fr minmax(240px,34vw)}.pf-top{grid-column:2;grid-row:1}.pf-stage{grid-column:1;grid-row:1/3}.pf-foot{grid-column:2;grid-row:2;align-content:end}.pf-foot h2{white-space:normal;font-size:17px}.pf-acts{flex-wrap:wrap}.pf-acts button{flex:1 0 30%}}@media(prefers-reduced-motion:reduce){.pf-acts .pop{animation:none}.pf-box iframe{transition:none}}'
  + '.pf-card{position:relative;display:flex;align-items:center;justify-content:space-between;gap:12px;width:100%;min-height:176px;margin:0 0 var(--s3);padding:var(--s4);border:0;border-radius:var(--r3);overflow:hidden;color:#fff;text-align:left;background:radial-gradient(90% 150% at 0 100%,hsl(262 80% 52%/.95),transparent 70%),radial-gradient(80% 140% at 100% 0,hsl(340 85% 52%/.9),transparent 70%),#120a1c}.pf-card b{display:block;font:700 clamp(28px,7vw,46px)/1 var(--display,"Space Grotesk",sans-serif);letter-spacing:-.035em}.pf-card small{display:block;margin-top:8px;font-size:var(--t-m);color:#ffffffe0}.pf-fan{flex:none;position:relative;width:132px;height:150px}.pf-fan img{position:absolute;left:28px;top:4px;width:80px;height:142px;object-fit:cover;border-radius:12px;box-shadow:0 8px 26px #0009;background:#0004;transition:transform .35s cubic-bezier(.2,1.3,.4,1)}.pf-fan img:nth-child(1){transform:rotate(-13deg) translateX(-26px)}.pf-fan img:nth-child(2){transform:rotate(13deg) translateX(26px)}.pf-card:hover .pf-fan img:nth-child(1){transform:rotate(-18deg) translateX(-32px)}.pf-card:hover .pf-fan img:nth-child(2){transform:rotate(18deg) translateX(32px)}'
  + '.pf-shelf{display:flex;gap:var(--s3);overflow-x:auto;scroll-snap-type:x proximity;scrollbar-width:none;margin:0 0 var(--s4);padding:2px}.pf-shelf button{flex:none;width:132px;padding:0;border:0;background:none;color:inherit;text-align:left;scroll-snap-align:start}.pf-shelf img{display:block;width:132px;height:234px;object-fit:cover;border-radius:var(--r2);background:var(--surface-2)}.pf-shelf b{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;margin-top:6px;font-size:var(--t-s)}';
 document.head.append(style);
 const box = document.createElement('dialog'); box.id = 'pepFeed'; box.className = 'dv-full'; box.tabIndex = -1; box.setAttribute('aria-label', 'Motivation videos');
 const chip = (k, n) => `<button type="button" data-pfm="${k}">${esc(n)}</button>`, slide = '<div class="pf-slide"><div class="pf-box"></div></div>';
 box.innerHTML = `<div class="pf-haze"><img class="pf-glow" alt="" referrerpolicy="no-referrer"></div><div class="pf-top"><div class="pf-moods" role="group" aria-label="Which videos">${chip('', 'For you')}${chip('liked', 'Liked')}${Object.entries(T.feel).map(([k, n]) => chip(k, n)).join('')}${chip('long', 'Long ones')}</div><button type="button" data-pf="close" aria-label="Close">✕</button></div>`
  + `<div class="pf-stage"><div class="pf-strip">${slide.repeat(3)}</div><div class="pf-rest" hidden><b>Now go<br>do it.</b><p></p><button type="button" class="dv-go" data-pf="mission">Start a mission</button><button type="button" data-pf="more">Keep watching</button></div><div class="pf-say" role="status" hidden><p></p><button type="button" class="dv-go" data-pf="again">Try again</button></div></div>`
  + `<div class="pf-foot"><h2 aria-live="polite"></h2><p class="pf-by"><span></span><a target="_blank" rel="noopener">YouTube</a></p><input class="pf-line" type="range" min="0" max="1" step="1" value="0" aria-label="Position"><div class="pf-acts"><button type="button" data-pf="like"></button><button type="button" data-pf="toggle"></button><button type="button" data-pf="sound"></button><button type="button" data-pf="share">Share</button><button type="button" data-pf="next" aria-label="Next video">Next</button></div></div>`;
 document.body.append(box);
 const q = s => box.querySelector(s), strip = q('.pf-strip'), slides = [...box.querySelectorAll('.pf-slide')], stage = q('.pf-stage'), rest = q('.pf-rest'), say = q('.pf-say'), line = q('.pf-line');

 // ---------- YouTube's player, spoken to by its own messages, so none of its code runs in this page ----------
 const tell = (func, ...args) => frame?.contentWindow?.postMessage(JSON.stringify({ event: 'command', func, args, id: 'pep', channel: 'widget' }), HOST);
 // plain: YouTube's own buttons and no automatic start. A tap on them always brings sound, whatever the phone refuses otherwise.
 function mount(v, plain) {
  frame = document.createElement('iframe'); const u = new URL(HOST + '/embed/' + v.id); for (const [k, x] of Object.entries({ enablejsapi: 1, ...(plain ? {} : { autoplay: 1, mute: 1, controls: 0 }), playsinline: 1, rel: 0, iv_load_policy: 3, origin: location.origin })) u.searchParams.set(k, x);
  frame.title = 'Video'; frame.allow = 'autoplay; encrypted-media; fullscreen; picture-in-picture'; frame.referrerPolicy = 'strict-origin-when-cross-origin'; frame.tabIndex = -1; frame.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-presentation');
  const me = frame; frame.addEventListener('load', () => { let n = 0; const hello = () => { if (frame !== me || heard || n++ > 20) return; me.contentWindow?.postMessage(JSON.stringify({ event: 'listening', id: 'pep', channel: 'widget' }), HOST); setTimeout(hello, 250); }; hello(); });
  heard = false; frame.src = u.href; slides[1].firstChild.append(frame);
 }
 let heard = false;
 addEventListener('message', e => {
  if (!frame || e.origin !== HOST || e.source !== frame.contentWindow) return; let m; try { m = typeof e.data === 'string' ? JSON.parse(e.data) : e.data; } catch { return; } if (!m || typeof m !== 'object') return; heard = true;
  if (m.event === 'onError') return broken(Number(m.info)); const i = m.info; if (m.event !== 'infoDelivery' && m.event !== 'initialDelivery' || !i || typeof i !== 'object') return;
  const id = i.videoData?.video_id; if (id && id !== now()?.id) return; if (id) turned = true;
  if (typeof i.muted === 'boolean') muted = i.muted; if (Number.isFinite(i.duration) && turned) dur = i.duration; if (Number.isFinite(i.currentTime) && turned) time = i.currentTime;
  if (Number.isFinite(i.playerState)) { if (i.playerState !== 1 && i.playerState !== 0) turned = true; if (turned) became(i.playerState); } paint();
 });
 function became(x) {
  const was = state; state = x;
  if (x === 1) { clearTimeout(wait); fails = 0; if (!live) { live = true; began = Date.now(); own(); } if (resting || !say.hidden && off()) tell('pauseVideo'); if (!audio.paused || F.owner() !== 'pep-feed') own(); show(); if (st.sound && muted && !hush && !refused) voice(); }
  if (x === 0 && was !== 0 && live) { score(1); st.on ? go(1) : (tell('seekTo', 0, true), tell('playVideo')); }
 }
 // Sound: a phone may refuse it outside a tap on the video itself. Then the picture goes on without it and the button says what to do.
 function voice(tapped) {
  tell('unMute'); tell('setVolume', 100); hush = setTimeout(() => { hush = 0; if (!frame || !box.open) return; refused = state === 2 || muted; if (refused && tapped) return plain(); if (refused) { tell('mute'); tell('playVideo'); muted = true; } paint(); }, 900);
 }
 const plain = () => { const v = now(); if (!v) return; clearTimeout(wait); live = turned = false; state = -1; frame?.remove(); mount(v, true); frame.classList.add('on'); box.classList.add('direct'); toast('Press play on the video. Sound stays on after that.'); paint(); };
 const broken = code => { const v = now(); if (!v) return; if ([2, 100, 101, 150].includes(code)) { st.bad = [v.id, ...st.bad.filter(x => x !== v.id)].slice(0, 200); keep(); } if (++fails > 3) return trouble('The videos don’t load right now.'); pass(v); };
 // Passing one over waits for a swipe that is still going on, and does not count as watched.
 const pass = v => { if (!box.open || now() !== v) return; if (moving || grip) return void setTimeout(pass, 60, v); count--; go(1); };
 const trouble = text => { clearTimeout(wait); q('.pf-say p').textContent = text; say.hidden = false; };
 const show = () => { if (!moving && live) frame?.classList.add('on'); };

 // ---------- the strip: the picture of the one before, the player, the picture of the next ----------
 const pic = (el, v) => { const b = el.firstChild; el.classList.toggle('wide', !!v?.long); let i = b.querySelector('img'); if (!v) return i?.remove(); if (!i) { i = document.createElement('img'); i.alt = ''; i.referrerPolicy = 'no-referrer'; i.draggable = false; b.prepend(i); } const u = poster(v); if (i.getAttribute('src') !== u) i.src = u; };
 function lay() { pic(slides[0], list[at - 1]); pic(slides[1], now()); pic(slides[2], list[at + 1]); strip.style.transform = ''; const v = now(), g = q('.pf-glow'); if (v && g.getAttribute('src') !== poster(v)) g.src = poster(v); const n = list[at + 2]; if (n) new Image().src = poster(n); }
 function begin() {
  const v = now(); if (!v) return; state = -1; time = dur = 0; live = false; turned = false; clearTimeout(hush); hush = 0; say.hidden = true; frame?.classList.remove('on'); if (off()) return trouble('You’re offline. Videos need a connection.');
  st.seen = [v.id, ...st.seen.filter(x => x !== v.id)].slice(0, 600); keep(); box.classList.remove('direct'); if (frame) tell('loadVideoById', v.id); else mount(v);
  clearTimeout(wait); wait = setTimeout(() => { if (!box.open || live) return; heard ? (tell('playVideo'), paint()) : trouble('YouTube doesn’t answer. Check the connection.'); }, 9000); paint();
 }
 const score = n => { const v = now(); if (v) { st.taste = learn(st.taste, v, n); keep(); } };
 async function go(d, from = 0) {
  if (moving || resting || !list[at + d]) return slideTo(0, from); if (d > 0 && live && state !== 0 && Date.now() - began < 3000) score(-1); moving = true; at += d; if (d > 0) count++;
  const stop = d > 0 && count >= REST; if (!stop) begin(); else { clearTimeout(hush); clearTimeout(wait); hush = 0; frame?.classList.remove('on'); tell('pauseVideo'); state = 2; live = turned = false; time = dur = 0; }
  await slideTo(-d, from); moving = false; lay(); if (!box.open) return; if (stop) { resting = true; count = 0; q('.pf-rest p').textContent = REST + ' videos. That’s plenty of fuel for one thing you’ve been putting off.'; rest.hidden = false; rest.querySelector('button').focus({ preventScroll: true }); } else show(); paint();
 }
 const slideTo = (to, from) => { const h = stage.clientHeight; if (calm() || !to && !from) { strip.style.transform = ''; return Promise.resolve(); } const a = strip.animate([{ transform: `translateY(${from}px)` }, { transform: `translateY(${to * h}px)` }], { duration: to ? 260 : 180, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'forwards' }); return a.finished.catch(() => {}).then(() => { strip.style.transform = to ? `translateY(${to * h}px)` : ''; a.cancel(); }); };

 // ---------- fingers, wheel and keys ----------
 let grip = null, tapAt = 0, tapTimer = 0;
 const hot = e => e.target.closest('button,a,input,.pf-rest,.pf-say');
 stage.addEventListener('pointerdown', e => { if (hot(e) || moving || e.button) return; grip = { id: e.pointerId, x: e.clientX, y: e.clientY, last: e.clientY, t: e.timeStamp, v: 0, dy: 0 }; try { stage.setPointerCapture(e.pointerId); } catch {} });
 stage.addEventListener('pointermove', e => { if (!grip || e.pointerId !== grip.id) return; const dt = e.timeStamp - grip.t; if (dt > 0) { grip.v = .6 * (e.clientY - grip.last) / dt + .4 * grip.v; grip.last = e.clientY; grip.t = e.timeStamp; } grip.dy = e.clientY - grip.y; const edge = !list[at + (grip.dy < 0 ? 1 : -1)]; if (Math.abs(grip.dy) > 6) strip.style.transform = `translateY(${edge ? grip.dy * .25 : grip.dy}px)`; });
 // Safari scrolls the page behind a dialog whatever touch-action says, and then takes the finger away from us.
 box.addEventListener('touchmove', e => { if (!e.target.closest?.('.pf-moods,input')) e.preventDefault(); }, { passive: false });
 const drop = e => { if (!grip || e.pointerId !== grip.id) return; const g = grip; grip = null; if (e.type === 'pointercancel') return void slideTo(0, g.dy); if (Math.abs(g.dy) < 10 && Math.abs(e.clientX - g.x) < 10) { strip.style.transform = ''; return tap(); } const held = e.timeStamp - g.t > 90, d = swipe(g.dy, held ? 0 : g.v, stage.clientHeight); d ? go(d, g.dy) : slideTo(0, list[at + (g.dy < 0 ? 1 : -1)] ? g.dy : g.dy * .25); };
 stage.addEventListener('pointerup', drop); stage.addEventListener('pointercancel', drop);
 function tap() { const t = Date.now(); if (t - tapAt < 300) { clearTimeout(tapTimer); tapAt = 0; return like(true); } tapAt = t; if (refused && muted && st.sound && state === 1 && !hush) return voice(true); tapTimer = setTimeout(toggle, 300); } // the first tap on a silent video is for its sound
 let wheelAt = 0; box.addEventListener('wheel', e => { if (e.target.closest('.pf-moods')) return; e.preventDefault(); if (Math.abs(e.deltaY) < 12 || e.timeStamp - wheelAt < 650) return; wheelAt = e.timeStamp; go(e.deltaY > 0 ? 1 : -1); }, { passive: false });
 // On the document: a button that turns grey while a video loads drops the focus, and the keys must go on working.
 document.addEventListener('keydown', e => { if (!box.open) return; e.stopPropagation(); if (e.target.closest('input') && !/^Arrow(Up|Down)$/.test(e.key) || e.metaKey || e.ctrlKey || e.altKey) return; const k = e.key; if (k === 'ArrowDown' || k === 'j') go(1); else if (k === 'ArrowUp' || k === 'k') go(-1); else if (k === ' ' && !e.target.closest('button,a')) toggle(); else if (k === 'l') like(); else if (k === 'm') sound(); else return; e.preventDefault(); }, true);
 const toggle = () => { if (!box.open || resting) return; state === 1 || state === 3 ? tell('pauseVideo') : tell('playVideo'); };
 function like(only) { const v = now(); if (!v) return; const had = st.liked.includes(v.id); if (had && only) return pop(); st.liked = had ? st.liked.filter(x => x !== v.id) : [v.id, ...st.liked].slice(0, 300); score(had ? -3 : 3); paint(); if (!had) pop(); }
 const pop = () => { const b = q('[data-pf=like]'); b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop'); navigator.vibrate?.(12); };
 function sound() { if (!muted) { st.sound = false; tell('mute'); } else if (!hush) { st.sound = true; voice(true); } keep(); paint(); }
 async function share() { const v = now(); if (!v) return; const url = 'https://www.youtube.com/watch?v=' + v.id; try { if (navigator.share) return await navigator.share({ title: v.title, url }); await navigator.clipboard.writeText(url); toast('Link copied'); } catch (e) { if (e?.name !== 'AbortError') toast('Couldn’t share this one'); } }

 const set = (e, v) => { if (e.textContent !== v) e.textContent = v; };
 function paint() {
  if (!box.open) return; const v = now(), on = state === 1 || state === 3, liked = v && st.liked.includes(v.id); if (live && !muted) { refused = false; box.classList.remove('direct'); }
  set(q('.pf-foot h2'), v ? v.title : 'Nothing liked yet'); set(q('.pf-by span'), v ? v.by : 'Double-tap a video to keep it here.'); const a = q('.pf-by a'); a.hidden = !v; if (v) a.href = 'https://www.youtube.com/watch?v=' + v.id;
  const l = q('[data-pf=like]'); set(l, liked ? '♥︎ Liked' : '♡ Like'); l.setAttribute('aria-pressed', String(!!liked)); set(q('[data-pf=toggle]'), on ? 'Pause' : 'Play'); const s = q('[data-pf=sound]'); set(s, muted ? 'Unmute' : 'Mute'); s.classList.toggle('pf-sound', muted && st.sound && live && !hush);
  for (const b of box.querySelectorAll('.pf-acts button')) b.disabled = !v || b.dataset.pf === 'next' && !list[at + 1]; line.disabled = !(dur > 0); if (document.activeElement !== line || state === 1) { line.max = Math.max(1, Math.round(dur)); line.value = Math.round(time); }
  for (const b of box.querySelectorAll('[data-pfm]')) b.setAttribute('aria-pressed', String(b.dataset.pfm === mood));
 }
 const pool = m => m === 'liked' ? st.liked.map(id => byId.get(id)).filter(Boolean) : m === 'long' ? order(V.filter(v => v.long), st) : order(V.filter(v => !v.long && (!m || v.mood === m)), st);
 function load(m, id) { mood = m; list = pool(m); if (id && byId.has(id)) list = [byId.get(id), ...list.filter(v => v.id !== id)]; at = 0; resting = false; rest.hidden = true; say.hidden = true; if (!list.length) { clearTimeout(wait); frame?.remove(); frame = null; state = -1; live = false; time = dur = 0; } lay(); begin(); paint(); }
 function open({ mood: m = '', id } = {}) {
  if (!D.on()) return; if (!box.open) { own(); G.AfterhoursPepRadio?.stop(); O.close({ back: false }); if (F.waiting() === 'outside') F.forget(); count = 0; fails = 0; muted = true; refused = false; box.showModal(); box.focus({ preventScroll: true }); document.documentElement.classList.add('pf-on'); } load(m, id);
  q('.pf-moods').scrollLeft = 0;
 }
 box.addEventListener('click', e => {
  const m = e.target.closest('[data-pfm]')?.dataset.pfm, k = e.target.closest('[data-pf]')?.dataset.pf; if (m !== undefined) return moving ? undefined : load(m);
  if (k === 'close') shut(); else if (k === 'like') like(); else if (k === 'toggle') toggle(); else if (k === 'sound') sound(); else if (k === 'share') void share(); else if (k === 'next') go(1);
  else if (k === 'more') { resting = false; rest.hidden = true; begin(); } else if (k === 'mission') { F.forget(); shut(); D.open('mission'); } else if (k === 'again') { fails = 0; frame?.remove(); frame = null; begin(); }
 });
 line.addEventListener('input', () => { time = +line.value; tell('seekTo', time, true); });
 const leave = () => { document.documentElement.classList.remove('pf-on'); clearTimeout(wait); clearTimeout(hush); clearTimeout(tapTimer); hush = 0; frame?.remove(); frame = null; state = -1; live = false; moving = false; grip = null; box.classList.remove('direct'); D.again(); F.give('pep-feed'); };
 const shut = () => { if (box.open) { box.close(); leave(); } }; box.addEventListener('close', () => { if (!box.open) leave(); }); // Escape closes it without us

 // ---------- the ways in ----------
 const day = Math.floor(Date.now() / 864e5), tall = V.filter(v => v.tall), some = n => [...Array(n)].map((_, i) => tall[(day * 37 + i * 53) % tall.length]), img = v => `<img loading="lazy" alt="" referrerpolicy="no-referrer" src="${esc(poster(v))}">`;
 const card = () => `<button type="button" class="pf-card" data-pepfeed=""><span><b>Pep videos</b><small>${V.length} of them. Swipe until something hits.</small></span><span class="pf-fan" aria-hidden="true">${some(3).map(img).join('')}</span></button>`;
 const shelf = (name, l) => l.length ? `<h2>${name}</h2><div class="pf-shelf">${l.map(v => `<button type="button" data-pepfeed="${esc(v.id)}" aria-label="Watch ${esc(v.title)}, ${esc(v.by)}">${img(v)}<b>${esc(v.title)}</b></button>`).join('')}</div>` : '';
 const shelves = () => shelf('Liked', st.liked.map(id => byId.get(id)).filter(Boolean).slice(0, 20)) + shelf('Today', some(15).slice(3));
 document.addEventListener('click', e => { const b = e.target.closest?.('[data-pepfeed]'); if (b) open({ id: b.dataset.pepfeed }); });
 G.AfterhoursPepFeed = Object.freeze({ open, close: shut, card, shelves, state: () => ({ id: now()?.id, state, time, muted, live, mood, count, resting, seen: st.seen.length, liked: [...st.liked], at }) });
 D.again(); G.AfterhoursHub?.register?.({ id: 'pepfeed', label: 'Pep videos', icon: '▷', hint: 'Motivation, one swipe apart', order: 6, on: () => D.on(), open: () => open() });
})(typeof window === 'undefined' ? globalThis : window);
