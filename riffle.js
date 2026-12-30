'use strict';
// riffle.js: going through records with your hands.
//  - the crate at the top of Library: every album or artist as a sleeve, standing one behind the other. Flick through it, slide along
//    the letters, tap the one in front to open it. Only the sleeves you can see are in the page, however large the library is;
//  - shelves of covers on Playlists (what you love, what you played last) and on the page of an album or artist (the other records);
//  - every shelf that scrolls sideways leans with the speed of your finger, can be pulled with a mouse, and a cover you hold on Home
//    lets its record slide out: let go and it plays.
// Playing always goes through AfterhoursConnect and playTrack. Nothing runs unless a shelf moves.
(function (G) {
 const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
 // Pure. How sleeve number i stands when the crate is at place at (a fraction while it moves). x in sleeve widths, turn in degrees.
 function stand(o) { const a = Math.abs(o), s = Math.sign(o), near = Math.min(1, a), far = Math.max(0, a - 1); return { x: s * (near * .66 + far * .24), z: -near * .5 - far * .06, turn: -s * near * 62, dark: near * .34 + Math.min(.4, far * .12), show: a < 6 }; }
 // Pure. The records of a list of songs. of: 'album' or 'artist'; split: one name to several artists; fold: how names are compared.
 function records(songs, of, split = s => [s], fold = s => String(s).toLowerCase()) {
  const by = new Map();
  for (const t of songs) for (const n of of === 'album' ? [t.album] : split(t.artist)) { const name = String(n ?? '').trim(), k = fold(name); if (!k || /^unknown( album| artist)?$/.test(k)) continue; const r = by.get(k); if (r) { r.n++; if (of === 'album' && r.by !== t.artist) r.mixed = true; } else by.set(k, { k, name, by: t.artist || '', id: t.id, n: 1 }); }
  return [...by.values()].sort((a, b) => a.k.localeCompare(b.k));
 }
 // Pure. The letters along the crate and where each starts. Numbers and signs share “#”.
 function letters(list) { const out = []; list.forEach((r, i) => { const c = r.name.normalize('NFKD').replace(/[^\p{L}\p{N}]/gu, '')[0]?.toUpperCase() || '#', l = /\p{L}/u.test(c) ? c : '#'; if (!out.some(x => x.l === l)) out.push({ l, i }); }); return out; }
 // Pure. How far a shelf leans at a speed in px per ms.
 const lean = v => clamp(v * 7, -13, 13);
 if (typeof module !== 'undefined' && module.exports) module.exports = { stand, records, letters, lean };
 if (typeof window === 'undefined') return;

 const D = document, $ = id => D.getElementById(id), still = matchMedia('(prefers-reduced-motion:reduce)'), lib = $('libraryListing'), C = () => G.AfterhoursConnect, tick = () => G.AfterhoursIOS?.haptic?.();
 const split = s => String(s ?? '').split(/\s*(?:,|;|\bfeat\.?|\bft\.|\bfeaturing\b)\s*/i).map(x => x.trim()).filter(Boolean), songs = n => n + (n === 1 ? ' song' : ' songs'), idle = () => !$('search').value.trim();
 const play = (v, t) => { const all = v === 'favorites' ? tracks.filter(x => favorites.has(x.id)) : v === 'recent' ? recent.map(trackBy).filter(Boolean) : C().viewList(v) || [], ok = all.filter(playable), first = t || ok[0]; if (!first) return toast('Nothing playable here yet'); C().setContext(v, ok.map(x => x.id)); playTrack(first); };

 // ---------- the crate ----------
 let abc = [], of = get('riffle-of', 'album') === 'artist' ? 'artist' : 'album', list = [], made = '', at = 0, front = -1, step = 96, size = 210, frame = 0; const place = { album: null, artist: null }, up = new Map();
 const crate = D.createElement('section'); crate.className = 'rf'; crate.hidden = true; crate.setAttribute('aria-label', 'Your records');
 crate.innerHTML = '<div class="rf-of" role="group" aria-label="Go through"><button type="button" data-of="album">Albums</button><button type="button" data-of="artist">Artists</button></div>'
  + '<div class="rf-view" tabindex="0" role="group" aria-label="Records. Left and right arrow keys go through them, Enter opens the one in front"><div class="rf-track"><div class="rf-stage"></div><div class="rf-slots" aria-hidden="true"></div></div></div>'
  + '<div class="rf-front"><button type="button" class="rf-name"><b></b><small></small></button><button type="button" class="rf-play" aria-label="Play">' + (G.AfterhoursRoom?.icon('play') || '▶') + '</button></div>'
  + '<div class="rf-abc"><div class="rf-letters" aria-hidden="true"></div><input type="range" min="0" step="1" aria-label="Slide through your records"></div><div class="rf-big" aria-hidden="true"></div>';
 const q = s => crate.querySelector(s), view_ = q('.rf-view'), stage = q('.rf-stage'), slotsBox = q('.rf-slots'), slide = q('.rf-abc input');
 lib?.querySelector('.section-head')?.after(crate);
 const go = r => (of === 'album' ? 'album:' : 'artist:') + r.name;
 function measure() { const w = view_.clientWidth || 350; size = clamp(w * .5, 140, 250); step = size * .42; crate.style.setProperty('--sz', size.toFixed(0) + 'px'); q('.rf-track').style.width = ((list.length - 1) * step + w).toFixed(1) + 'px'; stage.style.width = w + 'px'; slotsBox.style.paddingLeft = (w - step) / 2 + 'px'; slotsBox.style.setProperty('--step', step + 'px'); while (slotsBox.childElementCount > list.length) slotsBox.lastChild.remove(); if (slotsBox.childElementCount < list.length) slotsBox.insertAdjacentHTML('beforeend', '<i></i>'.repeat(list.length - slotsBox.childElementCount)); }
 function draw() {
  frame = 0; if (crate.hidden || !list.length) return; at = clamp(view_.scrollLeft / step, 0, list.length - 1); const mid = Math.round(at), a = Math.max(0, mid - 6), b = Math.min(list.length - 1, mid + 6);
  for (const [i, x] of up) if (i < a || i > b) { x.remove(); up.delete(i); }
  for (let i = a; i <= b; i++) {
   let x = up.get(i); if (!x) { x = D.createElement('button'); x.type = 'button'; x.className = 'rf-s'; x.tabIndex = -1; x.dataset.i = i; x.innerHTML = art(trackBy(list[i].id)); x.setAttribute('aria-label', list[i].name); up.set(i, x); stage.append(x); }
   const s = stand(i - at); x.style.transform = `translate3d(${(s.x * size).toFixed(1)}px,0,${(s.z * size).toFixed(1)}px) rotateY(${s.turn.toFixed(1)}deg)`; x.style.setProperty('--dark', s.dark.toFixed(3)); x.style.zIndex = 50 - Math.round(Math.abs(i - at) * 4); x.style.visibility = s.show ? '' : 'hidden';
  }
  if (mid !== front) { const was = front; front = mid; name(); if (was >= 0 && moved) tick(); }
 }
 let moved = false;
 function name() {
  const r = list[front]; if (!r) return; for (const [i, x] of up) if (i === front) x.dataset.go = go(r); else delete x.dataset.go;
  const n = q('.rf-name'); n.dataset.go = go(r); n.querySelector('b').textContent = r.name; n.querySelector('small').textContent = (of === 'album' ? (r.mixed ? 'Various artists' : r.by) + ' · ' : '') + songs(r.n); q('.rf-play').setAttribute('aria-label', 'Play ' + r.name); slide.value = front; slide.setAttribute('aria-valuetext', r.name); place[of] = r.k;
  const l = [...crate.querySelectorAll('.rf-letters span')]; let on = null; for (const x of l) if (+x.dataset.i <= front) on = x; for (const x of l) x.classList.toggle('on', x === on);
 }
 const ask = () => { if (!frame) frame = requestAnimationFrame(draw); };
 view_.addEventListener('scroll', () => { moved = true; ask(); }, { passive: true });
 const to = (i, smooth = true) => view_.scrollTo({ left: clamp(i, 0, list.length - 1) * step, behavior: smooth && !still.matches ? 'smooth' : 'instant' });
 stage.addEventListener('click', e => { const x = e.target.closest('.rf-s'); if (x && +x.dataset.i !== front) { e.stopPropagation(); to(+x.dataset.i); } }); // the one in front opens by itself (data-go, connect.js)
 view_.addEventListener('keydown', e => { const d = { ArrowRight: 1, ArrowLeft: -1, PageDown: 10, PageUp: -10, Home: -1e6, End: 1e6 }[e.key]; if (d) { e.preventDefault(); e.stopPropagation(); to(front + d, Math.abs(d) < 2); } else if (e.key === 'Enter' && e.target === view_) { e.preventDefault(); C().go(go(list[front])); } });
 q('.rf-play').onclick = () => { const r = list[front]; if (r) { tick(); play(go(r)); } };
 q('.rf-of').onclick = e => { const b = e.target.closest('[data-of]'); if (!b || b.dataset.of === of) return; of = b.dataset.of; save('riffle-of', of); tick(); made = ''; paint(); if (!still.matches) stage.animate([{ opacity: 0, scale: .94 }, { opacity: 1, scale: 1 }], { duration: 300, easing: 'cubic-bezier(.2,.9,.25,1)' }); };
 // along the letters
 const big = q('.rf-big'); let sliding = false; const slid = () => { to(+slide.value, false); const i = +slide.value, l = abc.filter(x => x.i <= i).at(-1); big.textContent = l?.l || ''; };
 slide.addEventListener('input', slid); const by = e => { const r = slide.getBoundingClientRect(); slide.value = Math.round(clamp((e.clientX - r.left - 8) / (r.width - 16), 0, 1) * (list.length - 1)); slid(); };
 slide.addEventListener('pointerdown', e => { if (e.button) return; e.preventDefault(); slide.focus({ preventScroll: true }); try { slide.setPointerCapture(e.pointerId); } catch {} sliding = true; crate.classList.add('rf-sliding'); by(e); });
 slide.addEventListener('pointermove', e => { if (sliding) by(e); }); for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) slide.addEventListener(n, () => { sliding = false; crate.classList.remove('rf-sliding'); });
 // Searching puts the crate away before the first letter, so the list does not jump while you type.
 $('search').addEventListener('focus', () => { if (!crate.hidden) paint(); }); $('search').addEventListener('blur', () => setTimeout(paint, 350));
 new ResizeObserver(() => { if (crate.hidden || !list.length) return; const i = front; measure(); to(Math.max(0, i), false); ask(); }).observe(view_);

 function library() { const own = tracks.some(t => !t.demo), seen = new Set(), all = []; for (const t of [...tracks, ...requestedRows]) if (!(own && t.demo) && playable(t) && !seen.has(t.id)) { seen.add(t.id); all.push(t); } return all; }
 function paint() {
  const show = /^(all|requestAll|available)$/.test(view) && idle() && D.activeElement !== $('search') && !D.body.classList.contains('cx-selecting') && !G.AfterhoursFilters?.active?.().length;
  if (!show) { crate.hidden = true; return shelves(); }
  const s = of + '|' + tracks.length + '|' + requestedRows.length + '|' + tracks[0]?.id + '|' + tracks.at(-1)?.id + '|' + requestedRows.filter(playable).length;
  if (s !== made) {
   made = s; list = records(library(), of, split, foldText); for (const x of up.values()) x.remove(); up.clear(); front = -1; moved = false;
   for (const b of crate.querySelectorAll('[data-of]')) b.setAttribute('aria-pressed', String(b.dataset.of === of)); slide.max = Math.max(0, list.length - 1);
   abc = letters(list); crate.classList.toggle('rf-few', abc.length < 4); const n = list.length - 1 || 1; let last = -9; q('.rf-letters').innerHTML = abc.map(x => { const p = x.i / n * 100, ok = p - last > 4.2; if (ok) last = p; return ok ? `<span data-i="${x.i}" style="left:${p.toFixed(1)}%">${esc(x.l)}</span>` : ''; }).join('');
  }
  const was = crate.hidden; crate.hidden = list.length < 4; if (crate.hidden) return shelves();
  if (was || front < 0) { measure(); const now = current && (of === 'album' ? foldText(current.album) : foldText(split(current.artist)[0])), want = place[of] ?? now, i = list.findIndex(r => r.k === want); to(Math.max(0, i), false); moved = false; draw(); }
  shelves();
 }

 // ---------- shelves on other pages ----------
 const card = (t, attr, top, sub) => `<div class="jb-card"><button type="button" class="jb-open" ${attr}>${art(t)}<b>${esc(top)}</b><small>${esc(sub)}</small></button></div>`;
 const other = D.createElement('section'); other.className = 'jb rf-other'; other.hidden = true; other.innerHTML = '<h2></h2><div class="jb-row"></div>'; let otherSig = '';
 function shelves() {
  const k = view.startsWith('album:') ? 'album' : view.startsWith('artist:') ? 'artist' : '', head = $('cxHeader');
  if (view === 'playlists' && idle()) for (const [v, l] of [['favorites', tracks.filter(t => favorites.has(t.id))], ['recent', recent.map(trackBy).filter(Boolean)]]) {
   const b = head?.querySelector(`.cx-pinned [data-go="${v}"]`), ok = l.filter(playable).slice(0, 14); if (!b || !ok.length || b.nextElementSibling?.dataset.rail) continue;
   const row = D.createElement('div'); row.className = 'jb-row rf-small'; row.dataset.rail = v; row.setAttribute('role', 'group'); row.setAttribute('aria-label', v === 'favorites' ? 'Favorites' : 'Recently played'); row.innerHTML = ok.map(t => card(t, `data-rail-song="${esc(t.id)}" aria-label="Play ${esc(t.title)} by ${esc(t.artist || '')}"`, t.title, t.artist || '')).join(''); b.after(row);
  }
  if (!k || !idle()) { other.hidden = true; otherSig = ''; return; }
  const mine = C().viewList(view) || [], names = k === 'artist' ? [view.slice(7)] : split(mine[0]?.artist), s = view + mine.length + tracks.length; if (s === otherSig && other.isConnected) { other.hidden = !other.querySelector('.jb-card'); return; } otherSig = s;
  const here = k === 'album' ? foldText(view.slice(6)) : '', all = names[0] ? records((C().viewList('artist:' + names[0]) || []).filter(playable), 'album', undefined, foldText).filter(r => r.k !== here).slice(0, 24) : [];
  other.hidden = k === 'artist' ? all.length < 2 : !all.length; other.querySelector('h2').textContent = k === 'artist' ? 'Albums' : 'More by ' + names[0]; other.querySelector('.jb-row').innerHTML = other.hidden ? '' : all.map(r => card(trackBy(r.id), `data-go="album:${esc(r.name)}" aria-label="Open ${esc(r.name)}"`, r.name, songs(r.n))).join('');
  k === 'artist' ? head?.after(other) : lib.append(other);
 }
 lib?.addEventListener('click', e => { const b = e.target.closest('[data-rail-song]'), v = b?.closest('[data-rail]')?.dataset.rail, t = b && trackBy(b.dataset.railSong); if (t) { tick(); play(v, t); } });

 // ---------- every shelf leans when it is pushed ----------
 const ROW = '.jb-row,.pins-row,.cx-shelf-row,.o-cards,.dk-next,.rf-small', push = new WeakMap(); const awake = new Set(); let beat = 0;
 function sway(t) { beat = 0; for (const el of awake) { const s = push.get(el), quiet = t - s.t > 60; if (quiet) s.v *= .8; s.now += (lean(s.v) - s.now) * .22; if (quiet && Math.abs(s.now) < .08) { awake.delete(el); el.style.removeProperty('--lean'); el.classList.remove('rf-lean'); } else el.style.setProperty('--lean', s.now.toFixed(2)); } if (awake.size) beat = requestAnimationFrame(sway); }
 D.addEventListener('scroll', e => {
  const el = e.target; if (still.matches || el.nodeType !== 1 || !el.matches(ROW)) return; const t = performance.now(), x = el.scrollLeft, s = push.get(el); if (!s) return void push.set(el, { x, t, v: 0, now: 0 });
  const dt = Math.max(8, t - s.t); s.v = dt > 200 ? 0 : .5 * s.v + .5 * (x - s.x) / dt; s.x = x; s.t = t; if (!awake.has(el)) { awake.add(el); el.classList.add('rf-lean'); } if (!beat) beat = requestAnimationFrame(sway);
 }, { capture: true, passive: true });

 // ---------- a mouse can pull a shelf too ----------
 let pull = null, swallow = -1e4;
 D.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse' || e.button) return; const el = e.target.closest?.(ROW + ',.rf-view'); if (el && el.scrollWidth > el.clientWidth + 4) pull = { el, x: e.clientX, left: el.scrollLeft, last: [e.clientX, e.timeStamp], v: 0 }; });
 addEventListener('pointermove', e => { if (!pull || e.pointerType !== 'mouse') return; const dx = e.clientX - pull.x; if (!pull.on) { if (Math.abs(dx) < 6) return; pull.on = true; pull.el.classList.add('rf-pulled'); } const dt = e.timeStamp - pull.last[1]; if (dt > 0) pull.v = .6 * pull.v + .4 * (e.clientX - pull.last[0]) / dt; pull.last = [e.clientX, e.timeStamp]; pull.el.scrollLeft = pull.left - dx; });
 const drop = e => { if (!pull) return; const h = pull; pull = null; if (!h.on) return; swallow = performance.now(); const far = e.timeStamp - h.last[1] > 90 ? 0 : -h.v * 260; h.el.classList.remove('rf-pulled'); h.el.scrollTo({ left: h.el.scrollLeft + far, behavior: still.matches ? 'instant' : 'smooth' }); };
 addEventListener('pointerup', drop); addEventListener('pointercancel', drop); D.addEventListener('dragstart', e => { if (e.target.closest?.(ROW + ',.rf-view')) e.preventDefault(); });
 addEventListener('click', e => { if (performance.now() - swallow < 250) { swallow = -1e4; e.preventDefault(); e.stopImmediatePropagation(); } }, true);

 // ---------- hold a cover on Home: its record slides out; let go and it plays. ▶ on the cover does the same ----------
 let held = null; const back = () => { if (!held) return; clearTimeout(held.t); held.card.classList.remove('rf-out'); held = null; };
 const home = $('home');
 home?.addEventListener('pointerdown', e => { back(); if (e.button || !e.isPrimary) return; const b = e.target.closest('.jb-open'), card = b?.closest('.jb-card'); if (!card) return; held = { card, b, id: e.pointerId, x: e.clientX, y: e.clientY, out: false, t: setTimeout(() => { if (held?.card !== card) return; held.out = true; card.classList.add('rf-out'); tick(); }, 300) }; });
 addEventListener('pointermove', e => { if (held && e.pointerId === held.id && Math.hypot(e.clientX - held.x, e.clientY - held.y) > 12) back(); }, { passive: true });
 addEventListener('pointercancel', back);
 addEventListener('pointerup', e => { if (!held || e.pointerId !== held.id) return; const h = held; if (!h.out) return back(); swallow = performance.now(); tick(); setTimeout(() => { back(); swallow = -1e4; const p = h.card.querySelector('.jb-play'); (p || h.b).click(); }, 260); held.t = 0; });
 home?.addEventListener('contextmenu', e => { if (held && e.target.closest('.jb-card')) e.preventDefault(); });

 addEventListener('afterhours:queue', () => { if (!crate.hidden) paint(); });
 G.AfterhoursRiffle = Object.freeze({ paint, state: () => ({ of, n: list.length, front, name: list[front]?.name || null, drawn: up.size }) }); try { paint(); } catch (e) { console.warn('riffle', e); }
})(typeof window === 'undefined' ? globalThis : window);
