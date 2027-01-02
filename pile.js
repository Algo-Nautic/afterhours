'use strict';
// pile.js: the top of Home. A pile of sleeves by the record player: the one on top is what to play now, with the reason. “Another”
// (or flicking the sleeve) puts it at the bottom; “Back” takes that back. Play starts the top one and goes on down the pile.
// The songs and reasons come from experience.js. The pile never changes order by itself while you are looking through it.
(function (G) {
 const SIZE = 12, SHOWN = 4;
 // Pure. Lists of ids, top of the pile first.
 const keep = (old, fresh, ok = () => true) => { const a = old.filter(ok); return [...a, ...fresh.filter(id => ok(id) && !a.includes(id))].slice(0, SIZE); };
 const turn = (list, by) => { const n = list.length; if (!n) return list; const k = ((by % n) + n) % n; return [...list.slice(k), ...list.slice(0, k)]; };
 const top = (list, id) => list.includes(id) ? turn(list, list.indexOf(id)) : [id, ...list].slice(0, SIZE);
 const names = (titles, more) => !titles.length ? '' : 'Then ' + (more > 0 ? titles.join(', ') + ' and ' + more + ' more' : titles.length > 1 ? titles.slice(0, -1).join(', ') + ' and ' + titles.at(-1) : titles[0]);
 const tilt = id => { let h = 7; for (const c of String(id)) h = (h * 31 + c.charCodeAt(0)) | 0; return (Math.abs(h) % 50) / 10 - 2.5; };
 if (typeof module !== 'undefined' && module.exports) module.exports = { SIZE, keep, turn, top, names, tilt };
 if (typeof window === 'undefined') return;
 const $ = id => document.getElementById(id), box = $('pile'), stack = box?.querySelector('.pl-stack'); if (!box) return;
 const el = Object.fromEntries(['title', 'by', 'why', 'play', 'next', 'back', 'then', 'add'].map(k => [k, box.querySelector('[data-pl=' + k + ']')])), list = $('experienceSuggestions');
 const audio = $('audio'), still = matchMedia('(prefers-reduced-motion:reduce)'), wide = matchMedia('(min-width:721px)');
 let pile = [], why = new Map(), passed = [], touched = false, resumed = '', part = '', seen = '', sig = '', open = false;
 const adapter = () => G.AfterhoursTasteAdapter, song = id => trackBy(id), key = t => adapter()?.key(t) || t.id;
 const off = () => new Set((G.AfterhoursTaste?.dismissed?.() || []).map(x => x.key));
 const clock = s => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
 // The song you stopped in the middle of, if that is what the player holds.
 function halfway() { if (!current || current.demo || !audio.paused || !playable(current)) return 0; const last = G.AfterhoursResume?.last?.(), at = audio.currentTime || (last?.id === current.id ? +last.pos : 0), dur = audio.duration || +last?.dur || current.duration || 0; return at > 5 && (!dur || dur - at > 10) ? at : 0; }

 // Picks are worked out when Home is drawn (render), never while a song is starting: with a large library that takes real time.
 let recs = [];
 function gather(again) {
  if (again || !recs.length) recs = G.AfterhoursExperience?.picks?.() || []; const own = recs.some(r => !r.t.demo), hidden = off();
  for (const r of recs) why.set(r.t.id, r.reason);
  const ok = id => { const t = song(id); return !!t && playable(t) && !(own && t.demo) && (id === current?.id || !G.AfterhoursPlayback?.blocked?.(t) && !G.AfterhoursRest?.resting(id) && !hidden.has(key(t))); };
  const h = new Date(), now = h.toDateString() + (h.getHours() < 6 ? 0 : h.getHours() < 12 ? 1 : h.getHours() < 18 ? 2 : 3); if (now !== part) { part = now; if (audio.paused) { touched = false; passed = []; } }
  pile = keep(touched || pile.includes(current?.id) && !audio.paused ? pile : [], recs.map(r => r.t.id), ok); passed = passed.filter(id => pile.includes(id));
  if (!touched && halfway()) { resumed = current.id; pile = top(pile, current.id); }
  // The pile follows the music: when a song of it starts, it comes to the top.
  const on = !audio.paused && current ? current.id : ''; if (on !== seen) { seen = on; if (on && pile.includes(on)) { pile = turn(pile, pile.indexOf(on)); passed = []; } }
 }
 function sleeves(from) {
  const want = pile.slice(0, SHOWN), have = new Map([...stack.children].filter(x => !x.dataset.gone).map(x => [x.dataset.id, x]));
  for (const [id, x] of have) if (!want.includes(id)) { x.dataset.gone = '1'; setTimeout(() => x.remove(), still.matches ? 0 : 420); }
  want.forEach((id, i) => {
   let x = have.get(id); if (!x) { x = document.createElement('div'); x.className = 'pl-sleeve'; x.dataset.id = id; x.innerHTML = art(song(id)); x.dataset.label = song(id).album || song(id).title; x.style.setProperty('--tilt', tilt(id) + 'deg'); x.dataset.at = from && !i ? 'away' : SHOWN; stack.append(x); x.offsetWidth; }
   x.dataset.at = i; x.style.removeProperty('--dx');
  });
 }
 // What really comes next: Up next when the top song is the one in the player, the rest of the pile otherwise.
 const after = () => current?.id === pile[0] ? queue.filter(song) : pile.slice(1);
 function rows(ids) {
  const s = ids.map(id => id + (why.get(id) || '')).join('|'); if (list.dataset.sig === s) return; list.dataset.sig = s;
  list.replaceChildren(...ids.map(id => { const t = song(id), b = document.createElement('button'); b.type = 'button'; b.className = 'experience-pick'; b.dataset.pick = key(t); b.dataset.id = id;
   b.innerHTML = `<div class="experience-pick-art">${art(t)}</div><div class="experience-pick-copy"><strong>${esc(t.title)}</strong><span>${esc(t.artist || '')}</span><small>${esc(why.get(id) || '')}</small></div>`; return b; }));
 }
 function paint(from, again) {
  if (view !== 'home') return; gather(again); const id = pile[0], t = id && song(id); box.classList.toggle('empty', !t);
  if (!t) { stack.replaceChildren(); list.replaceChildren(); list.dataset.sig = sig = ''; el.title.textContent = 'Nothing to play yet'; el.by.textContent = 'Add music you own and it lands here.'; el.why.textContent = el.then.textContent = ''; return; }
  const on = current?.id === id, playing = on && !audio.paused, at = on ? halfway() : 0, line = at ? 'You stopped at ' + clock(at) : playing ? 'Playing now' : on ? 'Paused' : why.get(id) || '';
  const ids = after(), then = wide.matches ? ids.length ? 'Then' : '' : names(ids.slice(0, 2).map(x => song(x).title), ids.length - 2);
  const s = [pile.join(), ids.slice(0, 5).join(), t.title, t.artist, line, then, passed.length, open].join('|'); if (s === sig && stack.children.length) return; sig = s;
  el.title.textContent = t.title; el.by.textContent = t.artist || ''; el.why.textContent = line; el.then.textContent = then; el.then.hidden = !then; box.dataset.pick = key(t);
  el.play.dataset.on = playing ? '1' : ''; el.play.querySelector('b').textContent = playing ? 'Pause' : at ? 'Carry on' : 'Play'; el.play.setAttribute('aria-label', el.play.querySelector('b').textContent + ' ' + t.title);
  el.back.hidden = !passed.length; el.next.hidden = pile.length < 2; el.then.setAttribute('aria-expanded', String(open)); list.classList.toggle('open', open);
  sleeves(from); rows(ids.slice(0, 5));
 }
 function play(id = pile[0]) {
  if (!id) return; if (current?.id === id) return toggle(); const q = after(), i = q.indexOf(id);
  if (current?.id === pile[0] && i >= 0) { AfterhoursQueue.set(q.slice(i + 1)); persist(); renderQueue(); return playTrack(song(id)); } // further down Up next
  pile = top(pile, id); passed = []; touched = true;
  AfterhoursQueue.set(pile.slice(1)); persist(); renderQueue(); playTrack(song(id)); paint();
 }
 function next(dir = -1) {
  if (pile.length < 2) return; const x = stack.querySelector('[data-at="0"]'); if (x) x.style.setProperty('--dx', dir);
  touched = true; passed.push(pile[0]); pile = turn(pile, 1); paint(); say();
 }
 function back() { const id = passed.pop(); if (!id) return; pile = turn(pile, pile.indexOf(id)); paint(true); say(); if (!passed.length && document.activeElement === document.body) el.next.focus({ preventScroll: true }); }
 const say = () => { box.querySelector('.pl-say').textContent = el.title.textContent + ', ' + el.by.textContent + '. ' + el.why.textContent; };
 el.play.onclick = () => play(); el.next.onclick = () => next(); el.back.onclick = back; el.add.onclick = () => $('importBtn')?.click();
 el.then.onclick = () => { open = !open; paint(); };
 list.addEventListener('click', e => { if (e.target.closest('.taste-dismiss')) return; const b = e.target.closest('[data-id]'); if (b) play(b.dataset.id); });
 box.addEventListener('keydown', e => { if (e.altKey || e.ctrlKey || e.metaKey || e.target.closest('.experience-suggestions')) return; if (e.key === 'ArrowRight') { e.preventDefault(); next(); } else if (e.key === 'ArrowLeft' && passed.length) { e.preventDefault(); back(); } });

 // Flick the top sleeve away, to either side; let go early and it falls back. A tap plays it.
 let hold = null;
 stack.addEventListener('pointerdown', e => { if (e.button || !pile.length) return; const x = e.target.closest('.pl-sleeve[data-at="0"]'); if (x) hold = { x, id: e.pointerId, from: e.clientX, y: e.clientY, at: e.timeStamp, dx: 0, last: [e.clientX, e.timeStamp], v: 0 }; });
 stack.addEventListener('pointermove', e => {
  if (!hold || e.pointerId !== hold.id) return; const dx = e.clientX - hold.from; if (!hold.on) { if (Math.hypot(dx, e.clientY - hold.y) < 8) return; if (Math.abs(dx) < Math.abs(e.clientY - hold.y)) return void (hold = null); hold.on = true; stack.setPointerCapture(e.pointerId); hold.x.classList.add('held'); }
  const dt = e.timeStamp - hold.last[1]; if (dt > 0) hold.v = .6 * hold.v + .4 * (e.clientX - hold.last[0]) / dt; hold.last = [e.clientX, e.timeStamp]; hold.dx = dx; hold.x.style.setProperty('--hx', (pile.length > 1 ? dx : dx / 4) + 'px'); stack.classList.add('pulled'); stack.style.setProperty('--p', pile.length > 1 ? Math.min(1, Math.abs(dx) / (hold.x.offsetWidth * .9)).toFixed(3) : 0); // the ones under it come forward as it leaves
 });
 const drop = e => { if (!hold || e.pointerId !== hold.id) return; const h = hold; hold = null; h.x.classList.remove('held'); h.x.style.removeProperty('--hx'); stack.classList.remove('pulled'); stack.style.removeProperty('--p');
  if (!h.on) return e.type === 'pointerup' && play(); if (e.timeStamp - h.last[1] > 90) h.v = 0;
  if (e.type === 'pointerup' && (Math.abs(h.dx) > h.x.offsetWidth * .3 || Math.abs(h.v) > .5 && h.v * h.dx > 0)) next(Math.sign(h.dx)); };
 stack.addEventListener('pointerup', drop); stack.addEventListener('pointercancel', drop); stack.addEventListener('dragstart', e => e.preventDefault());
 for (const n of ['play', 'playing', 'pause', 'loadedmetadata', 'seeked']) audio.addEventListener(n, () => paint()); addEventListener('afterhours:queue', () => paint());

 // New this week: songs that arrived in the last seven days, newest first.
 const fresh = $('pileNew'); let news = [], newSig = '';
 function arrivals() {
  if (view !== 'home') return; news = (G.AfterhoursOracle?.newArrivals?.() || []).slice(0, 12); const s = news.map(t => t.id + t.title).join(); if (s === newSig) return; newSig = s; fresh.hidden = !news.length;
  fresh.querySelector('.jb-row').innerHTML = news.map(t => `<div class="jb-card"><button type="button" class="jb-open" data-new="${esc(t.id)}" aria-label="Play ${esc(t.title)} by ${esc(t.artist || '')}">${art(t)}<b>${esc(t.title)}</b><small>${esc(t.artist || '')}</small></button></div>`).join('');
 }
 fresh.addEventListener('click', e => { if (e.target.closest('[data-new-see]')) return G.AfterhoursConnect?.go('new'); const b = e.target.closest('[data-new],[data-new-all]'); if (!b) return; const i = Math.max(0, news.findIndex(t => t.id === b.dataset.new)); AfterhoursQueue.set(news.slice(i + 1).map(t => t.id)); persist(); renderQueue(); playTrack(news[i]); });

 // Home from top to bottom: play now, where you were, what is new, stations, your lists, the world outside, and numbers last.
 const ORDER = ['#pile', '.jb:not(#pileNew)', '#pileNew', '.pins', '.otd', '.dv-home', '#rs', '#cxShelf', '.o-shelf[aria-label="Famous now"]', '.o-shelf[aria-label=Podcasts]', '.experience-home-signals', '.dna-launch', '.rest-link', '.rm-tools'];
 const main = $('experienceHome');
 function arrange() { const home = $('home'), got = ORDER.map(q => home.querySelector(q)).filter(Boolean); if (got.every((x, i) => x.parentNode === main && (!i || got[i - 1].compareDocumentPosition(x) & 4))) return; for (const x of got) main.append(x); }
 function render() { if (view !== 'home') return; arrange(); paint(false, true); arrivals(); }
 G.AfterhoursPile = Object.freeze({ render, list: () => pile.slice(), next, back, play });
 wide.addEventListener('change', () => { sig = ''; paint(); }); document.addEventListener('DOMContentLoaded', () => setTimeout(render)); render();
})(typeof window === 'undefined' ? globalThis : window);
