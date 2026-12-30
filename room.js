'use strict';
// room.js: the room the music plays in. One rule: every light on screen comes from a sleeve you can see.
//  - one set of icons (inline SVG) in place of the text glyphs other modules write;
//  - the wall behind Now Playing and the page of an album take their light from the cover;
//  - the small player and Now Playing are one sheet that follows the finger both ways and can be caught in mid-air;
//  - a list's cover folds into a title bar; the tools live at the foot of Home and in the menu.
// Nothing here touches the audio element. Nothing here runs while you only listen: animation frames are asked for during a movement only.
(function (G) {
 const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), mix = (a, b, p) => a + (b - a) * p;
 // Pure. Where a sheet let go at p (0 shut, 1 open) with speed v (per second) comes to rest: where it was heading, not where it is.
 const settle = (p, v) => Math.abs(v) > 1.1 ? (v > 0 ? 1 : 0) : p + v * .18 > .5 ? 1 : 0;
 // Pure. One step of a spring without bounce. dt in seconds.
 function spring(s, to, dt, k = 340, c = 35) { const n = Math.max(1, Math.ceil(dt / .008)), h = dt / n; let { p, v } = s; for (let i = 0; i < n; i++) { v += (-k * (p - to) - c * v) * h; p += v * h; } return { p, v }; }
 // Pure. Darkens pixels in place so none is brighter than max (relative luminance), whatever the cover: text on top keeps its contrast.
 const lin = c => (c /= 255) <= .03928 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4, lum = (r, g, b) => .2126 * lin(r) + .7152 * lin(g) + .0722 * lin(b);
 function dim(px, max) {
  for (let i = 0; i + 3 < px.length; i += 4) {
   const l = lum(px[i], px[i + 1], px[i + 2]); if (l <= max) continue;
   let lo = 0, hi = 1; for (let k = 0; k < 9; k++) { const m = (lo + hi) / 2; lum(px[i] * m, px[i + 1] * m, px[i + 2] * m) > max ? hi = m : lo = m; }
   px[i] = Math.floor(px[i] * lo); px[i + 1] = Math.floor(px[i + 1] * lo); px[i + 2] = Math.floor(px[i + 2] * lo);
  }
  return px;
 }
 // Pure. The icon for a control's words, by their first sign: "▶ Play" is [play, "▶", " Play"].
 const GLYPHS = { '🎤': 'sing', '⌕': 'find', '▶': 'play', 'Ⅱ': 'pause', '⤨': 'shuffle', '↻': 'again', '＋': 'plus', '−': 'minus', '♡': 'heart', '♥': 'loved', '···': 'more', '⋯': 'more', '≡': 'queue', '❝': 'lyrics', '✳': 'radio', '☾': 'moon', '⤒': 'next-up', '☑': 'select', '✎': 'edit', '⧉': 'copy', '⤓': 'keep', '✓': 'check', '⚑': 'pin', '✦': 'ask', '♪': 'note', '♫': 'note', 'ⓘ': 'info', '✣': 'rules', '✺': 'map', '✚': 'health', '◷': 'clock', '◴': 'clock', '⌂': 'home', '▤': 'library', '▦': 'grid', '⇣': 'get', '↓': 'get', '⇧': 'import', '⚙': 'gear', '◉': 'visual', '◎': 'mic', '▢': 'deck', '♩': 'tempo', '⌖': 'moments', '✕': 'close', '×': 'close', '↶': 'undo', '↕': 'order', '⌫': 'bin', '↑': 'up' };
 function read(text) { const s = String(text).trimStart(), g = Object.keys(GLYPHS).find(k => s.startsWith(k)); if (!g) return null; const sign = String(text).length - s.length + g.length + (s[g.length] === '\uFE0E' ? 1 : 0); return [GLYPHS[g], text.slice(0, sign), text.slice(sign)]; }
 if (typeof module !== 'undefined' && module.exports) module.exports = { settle, spring, dim, lum, read };
 if (typeof window === 'undefined') return;

 const D = document, $ = id => D.getElementById(id), root = D.documentElement, small = matchMedia('(max-width:720px)'), still = matchMedia('(prefers-reduced-motion: reduce)');
 const sheet = $('right'), player = D.querySelector('.player'), nav = $('mobileNav'), drawer = $('mobileLibraryDrawer'), home = $('home');
 const attempt = f => { try { return f(); } catch (e) { console.warn('room', e); } };

 // ---------- icons ----------
 const F = ' fill="currentColor" stroke="none"', P = {
  find: '<circle cx="11" cy="11" r="6"/><path d="m15.5 15.5 4.5 4.5"/>', play: `<path${F} d="M8 5.2v13.6a.9.9 0 0 0 1.4.75l10.2-6.8a.9.9 0 0 0 0-1.5L9.4 4.45A.9.9 0 0 0 8 5.2z"/>`, pause: `<path${F} d="M7 5h3.4v14H7zM13.6 5H17v14h-3.4z"/>`,
  shuffle: '<path d="M3 7h3.5c5 0 6 10 11 10H21M3 17h3.5c1.8 0 3-1.3 4-3M14 9.5C15 8 16 7 17.5 7H21M18.5 4.5 21 7l-2.5 2.5M18.5 14.5 21 17l-2.5 2.5"/>', again: '<path d="M19.5 12a7.5 7.5 0 1 1-2.3-5.4M19.5 3.5v4h-4"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>', heart: '<path d="M12 19.5S4 14.8 4 9.3A4.3 4.3 0 0 1 12 7a4.3 4.3 0 0 1 8 2.3c0 5.5-8 10.2-8 10.2z"/>', loved: `<path${F} d="M12 20S3.5 15 3.5 9.2A4.6 4.6 0 0 1 12 6.6a4.6 4.6 0 0 1 8.5 2.6C20.5 15 12 20 12 20z"/>`,
  more: `<g${F}><circle cx="5.5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="18.5" cy="12" r="1.6"/></g>`, queue: '<path d="M4 6.5h16M4 12h9M4 17.5h9"/><path d="M17 11.5v7l4-3.5z"/>',
  lyrics: '<path d="M4 6h16M4 10.7h11M4 15.3h14M4 20h7"/>', radio: '<circle cx="12" cy="12" r="1.8"/><path d="M8 16a5.7 5.7 0 0 1 0-8M16 8a5.7 5.7 0 0 1 0 8M5 19a10 10 0 0 1 0-14M19 5a10 10 0 0 1 0 14"/>', moon: '<path d="M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10z"/>',
  'next-up': '<path d="M4 5h16M12 20V9.5M7.5 13.5 12 9l4.5 4.5"/>', select: '<circle cx="12" cy="12" r="8"/><path d="m8.5 12.2 2.5 2.5 4.7-5"/>', edit: '<path d="M4.5 19.5 5.5 15 16 4.5l3.5 3.5L9 18.5z"/>', copy: '<rect x="8.5" y="8.5" width="11" height="11" rx="2"/><path d="M15.5 5.5v-1h-11v11h1"/>',
  keep: '<path d="M12 4v11M7.5 11l4.5 4.5 4.5-4.5M5 20h14"/>', check: '<path d="m5 12.5 4.5 4.5L19 7"/>', pin: '<path d="M9 4h6l-.8 6 3.3 3.5h-11L9.8 10zM12 13.5V20"/>', ask: '<path d="M12 3.5 13.9 10l6.6 2-6.6 2L12 20.5 10.1 14l-6.6-2 6.6-2z"/>', note: '<circle cx="7.5" cy="17.5" r="2.5"/><path d="M10 17.5V5l9-1.5v12"/><circle cx="16.5" cy="15.5" r="2.5"/>',
  info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5M12 7.9v.1"/>', rules: '<path d="M4 7h9M18 7h2M4 17h2M11 17h9"/><circle cx="15.5" cy="7" r="2.3"/><circle cx="8.5" cy="17" r="2.3"/>', map: '<circle cx="6" cy="7" r="2"/><circle cx="18" cy="9" r="2"/><circle cx="10" cy="18" r="2"/><path d="m8 7.4 8 1.3M7 8.8l2.4 7.3M16.7 10.5 11.4 16.5"/>',
  health: '<path d="M3 12.5h4l2.5-7 4 13 2.5-6h5"/>', clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5.3l3.3 2"/>', home: '<path d="M4 11 12 4l8 7v9h-5.5v-6h-5v6H4z"/>', library: '<path d="M5 4v16M10 4v16M14.5 4.5 19 19.5"/>', grid: '<rect x="4.5" y="4.5" width="6" height="6"/><rect x="13.5" y="4.5" width="6" height="6"/><rect x="4.5" y="13.5" width="6" height="6"/><rect x="13.5" y="13.5" width="6" height="6"/>',
  get: '<path d="M12 4v13M6.5 12l5.5 5.5 5.5-5.5"/>', import: '<path d="M12 16V5M7.5 9 12 4.5 16.5 9M5 20h14"/>', gear: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.2 2.2M16.2 16.2l2.2 2.2M18.4 5.6l-2.2 2.2M7.8 16.2l-2.2 2.2"/>',
  visual: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.7"/><circle cx="12" cy="12" r="1"/>', sing: '<circle cx="16" cy="7.5" r="4"/><path d="M12.7 9.8 4.5 18.2l1.6 1.6 8.3-8.2M13.2 4.7l5.6 5.6"/>', mic: '<rect x="9" y="3.5" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3"/>', deck: '<rect x="4" y="4" width="16" height="16" rx="2"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r=".6"/>', tempo: '<path d="M8.5 4h7L18 20H6zM12 15l5-9"/>',
  moments: '<path d="M3 15h18M7 12v6M17 12v6M12 4v11M12 4h5l-1.5 2.5L17 9h-5"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>', undo: '<path d="M8.5 5 4.5 9l4 4M4.5 9H14a5.5 5.5 0 0 1 0 11H9"/>', order: '<path d="M8 4v16M4.5 7.5 8 4l3.5 3.5M16 20V4M12.5 16.5 16 20l3.5-3.5"/>', bin: '<path d="M5 7h14M9.5 7V4.5h5V7M7 7l.8 12.5h8.4L17 7"/>', up: '<path d="M12 20V5M6 11l6-6 6 6"/>', down: '<path d="M12 4v15M6 13l6 6 6-6"/>', back: '<path d="M14.5 5 7.5 12l7 7"/>', tools: '<path d="M4 6h16M4 12h16M4 18h10"/>'
 };
 const svg = n => `<svg class="rm-i" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${P[n] || ''}</svg>`;
 const node = n => { const t = D.createElement('template'); t.innerHTML = svg(n); return t.content.firstChild; };
 // Only signs that belong to a control are drawn: a song or a playlist may be called "▶" and keeps its name.
 function draw(box) {
  if (!box?.isConnected) return; const w = D.createTreeWalker(box, NodeFilter.SHOW_TEXT), all = [];
  while (w.nextNode()) { const p = w.currentNode.parentNode; if (!p.matches?.('.rm-g,#cxNowFav,.cx-link') && p.matches?.('button,button>i,button>i>*,.ah-ic,button>span[aria-hidden],button>span:first-child:not(:last-child),.cx-check,.experience-pick-play,.rest-link,.taste-dismiss>span')) all.push(w.currentNode); }
  for (const t of all) { const r = read(t.data); if (!r) continue; const p = t.parentNode; const g = D.createElement('rm-sign'); g.className = 'rm-g'; g.setAttribute('aria-hidden', 'true'); g.textContent = r[1]; t.replaceWith(node(r[0] === 'get' && p.dataset.expFeedback ? 'down' : r[0]), g, r[2]); } // the sign stays, unseen: others compare these words with what they last wrote
  for (const b of box.querySelectorAll('[data-h=delete],[data-s=remove-app]')) if (!b.querySelector('svg')) b.prepend(node('bin'), ' ');
 }
 const drawn = ['#cxHeader', '#trackDialog', '#mobileLibraryDrawer', '.ah-chips', '#experienceLibraryTools', '#right .expanded-actions', '#right .pk-row', '#right .cx-nowacts', '#queuePanel', '#experienceNowFeedback', '#right .experience-now-head', '#right .experience-now-tools', '#experienceHome', '#cxShelf', '#home .hero', '#studio', '#oneBox', '.cx-selbar', '#lyricsPage .lyr-head'];
 const inkwell = new MutationObserver(l => { const seen = new Set(); for (const m of l) { const b = m.target.nodeType === 1 && m.target.isConnected && m.addedNodes.length ? m.target : null; if (b) seen.add(b); } for (const b of seen) attempt(() => draw(b)); });
 function ink() { for (const s of drawn) { const b = D.querySelector(s); if (b && !b._ink) { b._ink = true; attempt(() => draw(b)); inkwell.observe(b, { childList: true, subtree: true }); } } }

 // ---------- light from a cover ----------
 const wall = D.createElement('canvas'), wx = wall.getContext('2d', { willReadFrequently: true }), dot = D.createElement('canvas'), dx = dot.getContext('2d'); wall.width = 36; wall.height = 72; dot.width = dot.height = 6;
 // The cover, then its reflection on a dark table, both out of focus. Drawn once per song at 36 by 72 points; the browser stretches it.
 function light(img) {
  if (!img?.naturalWidth || !sheet) return; dx.imageSmoothingQuality = wx.imageSmoothingQuality = 'high'; dx.drawImage(img, 0, 0, 6, 6);
  wx.setTransform(1, 0, 0, 1, 0, 0); wx.drawImage(dot, -4, -4, 44, 44); wx.setTransform(1, 0, 0, -1, 0, 72); wx.drawImage(dot, -4, 0, 44, 36); wx.setTransform(1, 0, 0, 1, 0, 0);
  const g = wx.createLinearGradient(0, 34, 0, 72); g.addColorStop(0, '#0b0a0c22'); g.addColorStop(.55, '#0b0a0c99'); g.addColorStop(1, '#0b0a0cee'); wx.fillStyle = g; wx.fillRect(0, 34, 36, 38);
  const d = wx.getImageData(0, 0, 36, 72); dim(d.data, .05); wx.putImageData(d, 0, 0); sheet.style.setProperty('--wall', 'url(' + wall.toDataURL('image/png') + ')');
 }
 $('nowArt')?.addEventListener('load', e => { if (e.target.tagName === 'IMG' && !e.target.closest('.sv-out,.sv-under')) attempt(() => light(e.target)); }, true);
 for (const i of $('nowArt')?.querySelectorAll('img') || []) if (i.complete) attempt(() => light(i));
 // A page about one record is lit by that record.
 const tone = (el, img) => { const t = G.AfterhoursLook?.of?.(img); if (t) { el.style.setProperty('--page-h', t.h); el.style.setProperty('--page-s', t.s + '%'); } };

 // ---------- the title bar a cover folds into ----------
 const bar = D.createElement('div'); bar.className = 'rm-bar'; bar.setAttribute('aria-hidden', 'true'); bar.inert = true;
 bar.innerHTML = `<button type="button" data-cx="back" aria-label="Back">${svg('back')}</button><b></b><button type="button" data-rm="play" aria-label="Play this list">${svg('play')}</button>`; D.body.append(bar);
 bar.querySelector('[data-rm=play]').onclick = () => $('cxHeader')?.querySelector('[data-h=play]')?.click();
 const folded = on => { if (bar.classList.contains('on') === on) return; bar.classList.toggle('on', on); bar.inert = !on; on ? bar.removeAttribute('aria-hidden') : bar.setAttribute('aria-hidden', 'true'); };
 const eye = new IntersectionObserver(es => { const e = es.at(-1); folded(small.matches && e.target.isConnected && !e.isIntersecting && e.boundingClientRect.top < 80); }, { rootMargin: '-56px 0px 0px 0px' });
 let head = null;
 function page() {
  const h = $('cxHeader'), t = h && !h.hidden && !h.classList.contains('cx-header-page') ? h.querySelector('.cx-title') : null; if (t === head) return; head = t; eye.disconnect(); folded(false); if (!t) return;
  bar.querySelector('b').textContent = t.textContent; bar.querySelector('[data-rm=play]').disabled = !!h.querySelector('[data-h=play]')?.disabled; bar.classList.toggle('rm-first', !h.querySelector('.cx-back')); eye.observe(t);
 }
 function watchPage() {
  const h = $('cxHeader'); if (!h || h._room) return; h._room = true; new MutationObserver(page).observe(h, { childList: true, attributes: true, attributeFilter: ['hidden', 'class'] });
  h.addEventListener('load', e => { if (e.target.tagName === 'IMG' && e.target.closest('.cx-mosaic>:first-child')) for (const x of [h, bar]) tone(x, e.target); }, true); page();
 }
 // A playlist on the shelf shows its spine: the colour under the title is its own first cover's.
 home?.addEventListener('load', e => { const t = e.target.tagName === 'IMG' && e.target.closest('#cxShelf .cx-mosaic>:first-child') && e.target.closest('.cx-tile'); if (t) tone(t, e.target); }, true);

 // ---------- tools: at the foot of Home, and at the top of the menu while it is open ----------
 const tools = D.createElement('section'); tools.className = 'rm-tools'; tools.setAttribute('aria-label', 'Tools'); tools.innerHTML = '<h2>Tools</h2>';
 let more = null;
 function shelve() {
  const chips = D.querySelector('.ah-chips'), top = D.querySelector('.top'), lib = $('experienceLibraryTools'); if (!chips) return;
  if (!small.matches) { if (chips.parentNode !== top) top.append(chips); if (more && lib && more.nextSibling !== lib) more.after(lib); if (tools.parentNode) tools.remove(); return; }
  if (!more && lib) { more = D.createComment('library tools'); lib.before(more); }
  const open = drawer?.classList.contains('drawer-open'); if (chips.parentNode !== tools) tools.append(chips);
  if (lib) open ? tools.append(lib) : lib.parentNode === tools && more.after(lib);
  const place = open ? drawer : home; if (tools.parentNode !== place) open ? drawer.querySelector('.mobile-drawer-heading').after(tools) : home.append(tools);
 }
 if (drawer) new MutationObserver(shelve).observe(drawer, { attributes: true, attributeFilter: ['class'] });
 drawer?.addEventListener('click', e => { if (small.matches && e.target.closest('.rm-tools button')) $('closeLibraryDrawer').click(); });

 // ---------- the scrubber says where you are, large ----------
 const seek = $('expandedSeek'), big = D.createElement('div'); big.className = 'rm-time'; big.setAttribute('aria-hidden', 'true');
 if (seek && sheet) {
  $('nowArt').after(big); const show = () => { const a = $('audio'); if (Number.isFinite(a.duration)) big.textContent = fmt(+seek.value / 1000 * a.duration); }, hold = on => { if (on) show(); sheet.classList.toggle('rm-scrub', on); };
  for (const n of ['input', 'scrub']) seek.addEventListener(n, show); seek.addEventListener('pointerdown', () => hold(true)); for (const n of ['pointerup', 'pointercancel', 'touchend', 'touchcancel', 'blur']) seek.addEventListener(n, () => hold(false));
  // The line behind the thumb: moved with the value, a few times a second.
  const line = () => seek.style.setProperty('--at', (+seek.value / 1000).toFixed(3)); for (const n of ['input', 'scrub']) seek.addEventListener(n, line); $('audio').addEventListener('timeupdate', () => { if (!D.hidden && sheet.classList.contains('mobile-open')) line(); }); new MutationObserver(() => { if (sheet.classList.contains('mobile-open')) line(); }).observe(sheet, { attributes: true, attributeFilter: ['class'] });
 }

 // ---------- one sheet: small player to Now Playing and back ----------
 let p = 0, v = 0, to = 0, frame = 0, then = 0, geo = null, passing = false;
 const isOpen = () => !!sheet?.classList.contains('mobile-open'), parts = () => [...sheet.children].filter(e => e.id !== 'nowArt' && !e.matches('.stage-bg,.ah-grabber,.rm-time')).slice(0, 9);
 function measure() {
  if (geo) return; const cover = $('nowArt'), mini = $('miniArt').firstElementChild || $('miniArt'); sheet.classList.add('rm-moving'); sheet.style.transform = cover.style.transform = '';
  const m = mini.getBoundingClientRect(), f = cover.getBoundingClientRect(), y = player.getBoundingClientRect().top; geo = { m, f, y, cover, parts: parts() };
 }
 function put() {
  const { m, f, y, cover, parts } = geo, down = (1 - p) * y, s = mix(m.width / f.width, 1, p), late = clamp((p - .45) / .5);
  sheet.style.transform = `translate3d(0,${down.toFixed(1)}px,0)`; sheet.style.opacity = clamp(p * 9).toFixed(3);
  cover.style.transform = `translate3d(${(mix(m.left, f.left, p) - f.left).toFixed(1)}px,${(mix(m.top, f.top, p) - f.top - down).toFixed(1)}px,0) scale(${s.toFixed(4)})`;
  for (const e of parts) e.style.opacity = late.toFixed(3);
  player.style.opacity = nav.style.opacity = clamp(1 - p * 3).toFixed(3);
 }
 function clean() { cancelAnimationFrame(frame); frame = 0; if (!geo) return; const g = geo; geo = null; for (const e of [sheet, g.cover, player, nav, ...g.parts]) { e.style.transform = ''; e.style.opacity = ''; } sheet.classList.remove('rm-moving'); }
 const shut = () => { passing = true; try { $('closeRight').click(); if (isOpen()) $('closeRight').onclick(); } finally { passing = false; } }; // pocket.js drops clicks for a moment after a swipe
 function step(now) { frame = 0; const dt = Math.min(.034, (now - then) / 1000 || .016); then = now; ({ p, v } = spring({ p, v }, to, dt)); if (Math.abs(p - to) < .002 && Math.abs(v) < .05) { p = to; v = 0; if (!to) shut(); clean(); return; } put(); frame = requestAnimationFrame(step); }
 function run(target) { to = target; if (still.matches) return fade(target); measure(); if (!frame) { then = performance.now(); frame = requestAnimationFrame(step); } put(); }
 // Reduce Motion: nothing travels, it only fades.
 let fading = null;
 function fade(target) { clean(); fading?.cancel(); fading = sheet.animate([{ opacity: target ? 0 : 1 }, { opacity: target ? 1 : 0 }], { duration: 180, easing: 'ease' }); p = target; if (!target) fading.onfinish = () => { shut(); fading = null; }; }
 let was = false;
 // Now Playing covers the page on a phone: the song's name is then its one first-level heading.
 const heading = on => { const t = $('nowTitle'); if (!t) return; if (on) { t.setAttribute('role', 'heading'); t.setAttribute('aria-level', '1'); } else { t.removeAttribute('role'); t.removeAttribute('aria-level'); } };
 if (sheet) new MutationObserver(() => { const now = isOpen() && small.matches; if (now === was) return; was = now; heading(now); if (now) { if (!hand) { p = 0; v = 0; run(1); } } else { p = 0; v = 0; hand = null; clean(); } }).observe(sheet, { attributes: true, attributeFilter: ['class'] });
 // Your tap closes it with the movement; another module that clicks the button wants it gone at once.
 D.addEventListener('click', e => { if (e.isTrusted && !passing && small.matches && isOpen() && e.target.closest?.('#closeRight')) { e.preventDefault(); e.stopPropagation(); G.AfterhoursIOS?.haptic(); run(0); } }, true);

 // The small player's own line: along it scrubs (devices.js), up from it opens Now Playing. Once it opens, the scrub is called off.
 const line = player?.querySelector('#seek'), off = () => line?.dispatchEvent(new PointerEvent('pointercancel')); let mute = 0;
 for (const n of ['input', 'change']) addEventListener(n, e => { if (e.target === line && (hand?.on || performance.now() < mute)) e.stopImmediatePropagation(); }, true);
 // Nor does it press what happens to pass under the finger: a quick second tap used to hit the title on its way up, which opened the
 // album and shut the player again. The way out stays open.
 let dead = 0; addEventListener('click', e => { if (e.isTrusted && small.matches && sheet?.contains(e.target) && !e.target.closest('#closeRight') && (frame || performance.now() < dead)) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
 let hand = null; // the finger: {id, y0, x0, p0, on, last, at, caught, far}
 const busy = el => el.closest?.('#lyricPanel,#queuePanel')?.scrollTop > 0 || el.closest?.('input,textarea,select,.lyric-scroll,[data-no-sheet-drag],.pk-scratch,.pk-scratching,.cx-grip,canvas');
 function press(e, from) {
  if (hand?.on) return; // a second finger changes nothing
  if (!small.matches || e.touches.length !== 1 || (busy(e.target) && e.target !== line)) { hand = null; return; } const t = e.touches[0];
  hand = { id: t.identifier, x0: t.clientX, y0: t.clientY, p0: p, on: false, from, last: t.clientY, at: e.timeStamp, speed: 0 };
  if (frame) { cancelAnimationFrame(frame); frame = 0; hand.on = hand.caught = true; hand.p0 = p; } // caught in mid-air
  else if (from === 'sheet' && sheet.scrollTop > 0) hand = null;
  // The song may change under the finger. What you touched then leaves the page, and only it still hears the finger.
  const el = e.target, home = e.currentTarget, orphan = f => x => { if (!home.contains(el)) f(x); }, mv = orphan(pull), up = orphan(release), all = [['touchmove', mv], ['touchend', up], ['touchcancel', up]];
  for (const [n, f] of all) el.addEventListener(n, f, { passive: false });
  const off = x => { if (x.touches.length) return; for (const [n, f] of all) el.removeEventListener(n, f); el.removeEventListener('touchend', off); el.removeEventListener('touchcancel', off); }; el.addEventListener('touchend', off); el.addEventListener('touchcancel', off);
 }
 const mine = l => [...l].find(t => t.identifier === hand?.id);
 function pull(e) {
  const t = hand && mine(e.touches); if (!t) return; const ny = t.clientY - hand.y0, nx = t.clientX - hand.x0;
  if (!hand.on) {
   if (Math.hypot(nx, ny) < 8) return; const wanted = hand.from === 'mini' ? ny < 0 : ny > 0 && sheet.scrollTop <= 0; if (!wanted || Math.abs(ny) < Math.abs(nx) * 1.3 || $('nowArt').classList.contains('pk-scratching')) { hand = null; return; }
   hand.on = true; hand.y0 = t.clientY; if (e.target === line) off(); if (still.matches) { hand.still = true; if (e.cancelable) e.preventDefault(); return; } if (hand.from === 'mini' && !isOpen()) { p = hand.p0 = 0; $('mobileMiniOpen').click(); if (!isOpen()) $('mobileMiniOpen').onclick(); if (!isOpen()) { hand = null; return; } } else { p = hand.p0 = 1; }
  }
  if (e.cancelable) e.preventDefault(); hand.far = Math.max(hand.far || 0, Math.abs(ny)); if (hand.still) { hand.gone = hand.y0 - t.clientY; return; } measure(); const dt = Math.max(1, e.timeStamp - hand.at); hand.speed = mix(hand.speed, (hand.last - t.clientY) / dt * 1000 / geo.y, .6); hand.last = t.clientY; hand.at = e.timeStamp;
  p = clamp(hand.p0 + (hand.y0 - t.clientY) / geo.y); if (!frame) frame = requestAnimationFrame(() => { frame = 0; if (geo) put(); });
 }
 function release(e) {
  if (hand && !mine(e.changedTouches)) return; const h = hand; hand = null; if (!h?.on) return; mute = performance.now() + 100;
  if (h.still) { if (h.from === 'mini' && h.gone > 50) { $('mobileMiniOpen').click(); if (!isOpen()) $('mobileMiniOpen').onclick(); } else if (h.from === 'sheet' && h.gone < -50) run(0); return; } // Reduce Motion: it follows nothing, and fades when you let go
  if (!geo) return; cancelAnimationFrame(frame); frame = 0; // a drawing still due from the finger would keep run() from starting
  if (h.caught && !(h.far >= 8)) { dead = performance.now() + 350; return run(to); } // a tap while it moves changes nothing
  v = e.timeStamp - h.at > 90 ? 0 : clamp(h.speed, -6, 6); const target = settle(p, v); if (target !== Math.round(h.p0)) G.AfterhoursIOS?.haptic(); run(target);
 }
 for (const [el, from] of [[player, 'mini'], [sheet, 'sheet']]) if (el) { el.addEventListener('touchstart', e => press(e, from), { passive: true }); el.addEventListener('touchmove', pull, { passive: false }); el.addEventListener('touchend', release); el.addEventListener('touchcancel', release); }

 // ---------- start ----------
 function furnish() { attempt(shelve); attempt(watchPage); attempt(ink); }
 furnish(); small.addEventListener('change', () => { hand = null; clean(); furnish(); }); addEventListener('load', furnish, { once: true });
 // other modules hang their buttons a little later
 const late = new MutationObserver(() => furnish()); late.observe(D.body, { childList: true }); if ($('libraryListing')) late.observe($('libraryListing'), { childList: true }); setTimeout(() => { furnish(); late.disconnect(); }, 12000);
 G.AfterhoursRoom = Object.freeze({ icon: svg, close: () => { if (isOpen()) run(0); }, state: () => ({ p, moving: !!frame, open: isOpen() }) });
})(typeof window === 'undefined' ? globalThis : window);
