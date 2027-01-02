'use strict';
// quiet.js: the cover is the only loud thing. Four places to go (Home, Library, Playlists, For you); everything else Afterhours can do
// waits in one list, “More”. Nothing is taken away: the list presses the very buttons that used to stand on every screen, so a tool
// another script adds later appears in it by itself. Settings open as a short list of names, each with its own part inside.
(function (G) {
 // Pure. A button's words without its sign: "✣ Smart rules" is "Smart rules".
 const words = s => String(s || '').replace(/^[^\p{L}\p{N}]+/u, '').replace(/\s+/g, ' ').trim();
 // Pure. One entry per name, first come first kept.
 const once = list => { const seen = new Set(); return list.filter(x => { const k = x.name.toLowerCase(); return k && !seen.has(k) && seen.add(k); }); };
 if (typeof module !== 'undefined' && module.exports) module.exports = { words, once };
 if (typeof window === 'undefined') return;
 const D = document, $ = id => D.getElementById(id), all = q => [...D.querySelectorAll(q)];
 const entry = (el, name) => el ? { el, name: name || words(el.getAttribute('aria-label') && el.textContent.trim().length < 3 ? el.getAttribute('aria-label') : el.title && words(el.textContent).length < 2 ? el.title : el.textContent) } : null;

 // ---------- More ----------
 function groups() {
  const nav = v => D.querySelector(`.sidebar [data-view="${v}"]`), imp = D.querySelector('.sidebar [title="Import playlist"]'), news = $('experienceNew');
  const music = [entry(globalThis.AfterhoursFlowDoor?.button, 'Flow'), entry(nav('drive'), 'Pep talks'), entry(nav('new'), 'New songs'), entry(nav('trending'), 'Trending'), entry(nav('podcasts'), 'Podcasts'), entry($('requestsNav'), 'Requests'), news && !news.hidden && entry(news), entry($('importBtn'), 'Add music'), entry(imp, 'Import playlists')];
  const play = [entry($('experienceAsk'), 'Ask'), ...all('.ah-chips>button,.main>.top>button').filter(b => !/^(ahTools|ahDNA|cxMenu|mobileNow|profile|experienceAsk)$/.test(b.id)).map(b => entry(b)), entry($('quickLaunch'), 'Quick Play'), entry($('enterRoom'), 'Listening room'), entry($('hpOpen'), 'Headphones')];
  const know = [entry($('dna'), 'Music DNA'), entry($('labLaunch'), 'Mix lab'), ...all('#experienceLibraryTools button,#auditChipWrap button').filter(b => b !== news).map(b => entry(b)), ...all('.dna-launch>button').map(b => entry(b))];
  const used = new Set(); return [['Find music', music], ['Listen', play], ['Your library', know]].map(([title, l]) => [title, once(l.filter(x => x && x.name && !x.el.disabled)).filter(x => !used.has(x.name.toLowerCase()) && used.add(x.name.toLowerCase()))]).filter(x => x[1].length);
 }
 const sheet = D.createElement('dialog'); sheet.id = 'quietMore'; sheet.className = 'modal qt-more'; sheet.setAttribute('aria-labelledby', 'quietMoreTitle'); D.body.append(sheet);
 function more() {
  const g = groups(); sheet.innerHTML = '<button class="close" type="button" aria-label="Close">✕</button><h2 id="quietMoreTitle">More</h2><div class="qt-groups"></div>'; const box = sheet.querySelector('.qt-groups');
  for (const [title, list] of g) { const s = D.createElement('section'), h = D.createElement('h3'); h.textContent = title; s.append(h); for (const x of list) { const b = D.createElement('button'); b.type = 'button'; b.textContent = x.name; b.onclick = () => { sheet.close(); x.el.click(); }; s.append(b); } box.append(s); }
  sheet.querySelector('.close').onclick = () => sheet.close(); if (!sheet.open) sheet.showModal(); sheet.focus({ preventScroll: true });
 }
 sheet.tabIndex = -1; sheet.addEventListener('click', e => { if (e.target === sheet) sheet.close(); });
 const side = D.querySelector('.sidebar'), settings = $('settingsBtn');
 const btn = D.createElement('button'); btn.type = 'button'; btn.className = 'nav'; btn.id = 'quietMoreBtn'; btn.title = 'More'; btn.setAttribute('aria-haspopup', 'dialog'); btn.innerHTML = '<i><svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true"><circle cx="5.5" cy="12" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="18.5" cy="12" r="1.7"/></svg></i><span>More</span>'; btn.onclick = more;
 side && settings && settings.before(btn);
 // On a phone ☰ opens this same menu from the left (mobile.js). What you pick closes it, and so do ✕, the dark part, Back and a swipe to the left.
 const shut = () => { if (side?.classList.contains('drawer-open')) $('closeLibraryDrawer').click(); };
 if (side) {
  const behind = all('.main,#right,.player,#mobileNav').filter(e => !e.contains(side));
  // Screens that begin with a cover have no top bar: there ☰ lies on the cover, across from the back arrow.
  const over = D.createElement('button'); over.type = 'button'; over.id = 'quietMenuBtn'; over.setAttribute('aria-label', 'Open menu'); over.setAttribute('aria-controls', side.id); over.setAttribute('aria-expanded', 'false'); over.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/></svg>'; over.onclick = () => $('cxMenu')?.click(); D.querySelector('.main')?.append(over);
  const hams = () => [$('cxMenu'), over].filter(Boolean), ham = () => hams().find(b => b.checkVisibility());
  side.addEventListener('click', e => { if (e.target.closest('button') && !e.target.closest('#closeLibraryDrawer')) shut(); }); addEventListener('popstate', shut);
  let was = false; new MutationObserver(() => {
   const open = side.classList.contains('drawer-open'); if (open === was) return; was = open; for (const e of behind) e.inert = open; for (const b of hams()) b.setAttribute('aria-expanded', String(open));
   if (open) side.scrollTop = 0; else if (!D.querySelector('dialog[open]') && (D.activeElement === D.body || side.contains(D.activeElement))) ham()?.focus({ preventScroll: true });
  }).observe(side, { attributes: true, attributeFilter: ['class'] });
  let drag = null; const drop = () => { drag = null; side.style.translate = side.style.transition = ''; };
  side.addEventListener('touchstart', e => { drag = e.touches.length === 1 && side.classList.contains('drawer-open') ? { x: e.touches[0].clientX, y: e.touches[0].clientY, t: e.timeStamp, d: 0, on: false } : null; }, { passive: true });
  side.addEventListener('touchmove', e => {
   if (!drag) return; const dx = e.touches[0].clientX - drag.x, dy = e.touches[0].clientY - drag.y; if (!drag.on) { if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) return void (drag = null); if (dx > -10) return; drag.on = true; side.style.transition = 'none'; }
   drag.d = Math.min(0, dx); side.style.translate = drag.d + 'px';
  }, { passive: true });
  side.addEventListener('touchend', e => { const g = drag; drop(); if (g?.on && (g.d < -80 || g.d < -30 && -g.d / (e.timeStamp - g.t) > .5)) shut(); }); side.addEventListener('touchcancel', drop);
 }
 // The place you are in stays marked, also when it is one of the quieter ones.
 const mark = () => { const pls = D.querySelector('.sidebar [data-view="playlists"]'), you = D.querySelector('.sidebar [data-view="studio"]'); if (pls && you && you.previousElementSibling !== pls) you.before(pls); // the same order as the tabs on a phone
  const v = view, hid = /^(drive|trending|new|podcasts)$/.test(v), pl = /^(favorites|recent|playlists)$/.test(v); btn.classList.toggle('active', hid); D.querySelector('.sidebar [data-view="playlists"]')?.classList.toggle('active', pl); };

 // ---------- a song's sheet: the four things you do most, the rest one tap away ----------
 const song = $('trackDialog');
 if (song) new MutationObserver(() => {
  if (!song.open) return song.classList.remove('qt-all'); const row = $('cxSheetActions'); if (!row || song.querySelector('.qt-rest')) return;
  const b = D.createElement('button'); b.type = 'button'; b.className = 'qt-rest'; b.setAttribute('aria-expanded', 'false'); b.textContent = 'More options'; b.onclick = () => b.setAttribute('aria-expanded', String(song.classList.toggle('qt-all'))); song.append(b);
 }).observe(song, { attributes: true, attributeFilter: ['open'] });
 song?.addEventListener('close', () => { song.classList.remove('qt-all'); song.querySelector('.qt-rest')?.setAttribute('aria-expanded', 'false'); });

 // ---------- settings: names first ----------
 const set = $('settings');
 function fold() {
  if (!set?.open) return; const t = set.querySelector(':scope>h2'); if (t) t.textContent = 'Settings'; const kids = [...set.children]; let part = null, first = null; const HOME = { tasteHistorySettings: 'Library', clearDemo: 'Library', cxRemovedRow: 'Library', peopleSettings: 'Library' };
  for (const el of kids) {
   if (el.matches('.close,.qt-part,.st-spines,script,style') || el === set.querySelector(':scope>h2')) { if (el.matches('.qt-part')) part = null; continue; }
   if (el.matches('hr')) { el.remove(); part = null; continue; }
   // A heading takes what follows it; a block with its own heading is a part by itself; everything loose is everyday playback.
   const inner = !el.matches('h3') && el.querySelector('h3'); if (el.matches('h3')) { part = make(groupOf(el.textContent.trim())); part.append(el); continue; }
   if (inner) { make(HOME[el.id] || groupOf(inner.textContent.trim())).append(el); part = null; continue; }
   (part || (HOME[el.id] && make(HOME[el.id])) || (first ||= make('Playback'))).append(el);
  }
 }
 // Five names, in the order you are likely to need them. A part another script adds later comes last under its own name.
 const PARTS = ['Playback', 'Library', 'Lyrics', 'This device', 'Your data'], GROUP = [[/^(devices|playback and)/i, 'Playback'], [/^(library|removed|favou?rites)/i, 'Library'], [/^lyrics/i, 'Lyrics'], [/^(remembered|device|playback health|motivation)/i, 'This device'], [/^your year/i, 'Your data']];
 const groupOf = n => GROUP.find(g => g[0].test(n))?.[1] || n;
 function make(name) {
  const now = [...set.querySelectorAll(':scope>.qt-part')], old = now.find(d => d.dataset.name === name); if (old) return old; const d = D.createElement('details'), s = D.createElement('summary'), rank = n => { const i = PARTS.indexOf(n); return i < 0 ? 99 : i; };
  d.className = 'qt-part'; d.dataset.name = name; d.name = 'settings'; s.append(name); d.append(s); const after = now.filter(x => rank(x.dataset.name) <= rank(name)).at(-1) || set.querySelector(':scope>h2'); after ? after.after(d) : set.prepend(d); return d;
 }
 if (set) new MutationObserver(l => { if (l.some(m => m.type === 'attributes' || [...m.addedNodes].some(n => n.nodeType === 1 && !n.matches('.qt-part,.st-spines')))) fold(); }).observe(set, { attributes: true, attributeFilter: ['open'], childList: true });

 // ---------- the library plays from its own title ----------
 const head = D.querySelector('#libraryListing>.section-head'), whole = $('playAll'); if (head && whole) { whole.textContent = '▶ Play'; whole.setAttribute('aria-label', 'Play the whole collection'); head.append(whole); }
 G.AfterhoursQuiet = { more, mark, fold, short: 13 }; // lists shorter than this need no filters try { mark(); } catch {}
})(typeof window === 'undefined' ? globalThis : window);
