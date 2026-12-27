'use strict';
// Afterhours iPhone layer (Claude-owned). Behaviour that makes the web app feel like a native iPhone player:
//  - real play/pause state for the SVG icons in ios.css, and a progress line on the mini player;
//  - Now Playing is a sheet: it follows your finger down and closes past a threshold, the page behind is inert;
//  - search stays pinned under a glass status bar; the shortcut chips scroll sideways in one row;
//  - each tab remembers where you were; tapping the selected tab scrolls to the top (like iOS);
//  - a haptic tick on transport buttons, likes and tab changes (iOS 18+, via AfterhoursPocket.haptic).
// Uses only public pieces: #audio, #right (mobile.js toggles .mobile-open), #mobileNav, #closeRight, .player, .top.
(() => {
  const D = document, W = window, $ = id => D.getElementById(id), root = D.documentElement;
  const small = matchMedia('(max-width:720px)'), still = matchMedia('(prefers-reduced-motion: reduce)');
  const a = $('audio'), sheet = $('right'), nav = $('mobileNav'), player = D.querySelector('.player');
  if (!a) return;
  const tick = () => { try { W.AfterhoursPocket?.haptic?.(8); } catch {} };

  /* ---------- play state + mini progress ---------- */
  const loading = () => { try { return typeof loadingTrack !== 'undefined' && !!loadingTrack && !(typeof loadPaused !== 'undefined' && loadPaused); } catch { return false; } };
  const playState = () => root.classList.toggle('ah-playing', (!a.paused && !a.ended) || loading());
  ['play', 'playing', 'pause', 'ended', 'emptied'].forEach(e => a.addEventListener(e, playState));
  addEventListener('afterhours:loadstart', playState); addEventListener('afterhours:loaded', playState); addEventListener('afterhours:loadfail', playState);
  let pRaf = 0;
  const progress = () => { pRaf = 0; if (D.hidden || !player) return; const d = a.duration, p = Number.isFinite(d) && d > 0 ? Math.min(1, a.currentTime / d) : 0; player.style.setProperty('--ah-p', p.toFixed(4)); };
  ['timeupdate', 'seeked', 'loadedmetadata', 'emptied'].forEach(e => a.addEventListener(e, () => { if (!pRaf) pRaf = requestAnimationFrame(progress); }));
  playState(); progress();

  /* ---------- glass status bar + pinned search ---------- */
  const bar = D.createElement('div'); bar.className = 'ah-statusbar'; bar.setAttribute('aria-hidden', 'true'); D.body.appendChild(bar);
  let sRaf = 0; addEventListener('scroll', () => { if (sRaf) return; sRaf = requestAnimationFrame(() => { sRaf = 0; root.classList.toggle('ah-scrolled', scrollY > 6); }); }, { passive: true });

  const search = $('search');
  if (search) { search.setAttribute('enterkeyhint', 'search'); search.setAttribute('autocapitalize', 'none'); search.setAttribute('autocorrect', 'off'); search.spellcheck = false; }

  /* ---------- shortcut chips: one sideways-scrolling row ---------- */
  const top = D.querySelector('.top'), keep = new Set(['cxMenu', 'search', 'mobileNow', 'profile']);
  let chips = null;
  function gatherChips() {
    if (!top || !small.matches) return;
    if (!chips) { chips = D.createElement('div'); chips.className = 'ah-chips'; chips.setAttribute('role', 'toolbar'); chips.setAttribute('aria-label', 'Shortcuts'); }
    for (const el of [...top.children]) if (el !== chips && el.tagName === 'BUTTON' && !keep.has(el.id)) chips.appendChild(el);
    if (chips.children.length && chips.parentNode !== top) top.appendChild(chips);
  }
  gatherChips();
  if (top) new MutationObserver(() => { if ([...top.children].some(el => el !== chips && el.tagName === 'BUTTON' && !keep.has(el.id))) gatherChips(); }).observe(top, { childList: true });

  /* ---------- Now Playing sheet ---------- */
  const others = () => [D.querySelector('main.main'), nav, player, $('mobileLibraryDrawer')].filter(Boolean);
  let open = false;
  function sync() {
    const now = !!sheet?.classList.contains('mobile-open') && small.matches;
    if (now === open) return; open = now;
    for (const el of others()) { if (now) el.setAttribute('inert', ''); else el.removeAttribute('inert'); }
    if (now && sheet && !sheet.querySelector(':scope > .ah-grabber')) { const g = D.createElement('div'); g.className = 'ah-grabber'; g.setAttribute('aria-hidden', 'true'); sheet.prepend(g); }
    if (!now) sheet?.classList.remove('ah-closing', 'ah-dragging');
  }
  if (sheet) new MutationObserver(sync).observe(sheet, { attributes: true, attributeFilter: ['class'] });

  let closing = false;
  function close(fromY = 0) {
    if (closing || !sheet) return; closing = true; let t = 0;
    const done = () => { sheet.removeEventListener('animationend', done); clearTimeout(t); closing = false; sheet.style.transform = ''; sheet.classList.remove('ah-dragging'); bypass = true; try { $('closeRight')?.click(); } finally { bypass = false; } sheet.classList.remove('ah-closing'); };
    if (still.matches) return done();
    sheet.style.setProperty('--ah-dy', fromY + 'px'); sheet.style.transform = ''; sheet.classList.remove('ah-dragging'); sheet.classList.add('ah-closing');
    sheet.addEventListener('animationend', done); t = setTimeout(done, 420);
  }
  let bypass = false;
  // The chevron closes with the same slide (mobile.js would hide the sheet at once).
  D.addEventListener('click', e => { if (!bypass && small.matches && e.target.closest?.('#closeRight') && open) { e.preventDefault(); e.stopPropagation(); tick(); close(0); } }, true);

  // Drag down from the top of the sheet (or anywhere when it is scrolled to the top) to close it.
  let y0 = 0, x0 = 0, t0 = 0, dy = 0, drag = false, armed = false, crossed = false;
  const noDrag = el => el.closest?.('input,textarea,select,.lyric-scroll,[data-no-sheet-drag],.pk-scratch,canvas');
  sheet?.addEventListener('touchstart', e => {
    if (!open || e.touches.length !== 1 || noDrag(e.target)) { armed = false; return; }
    armed = sheet.scrollTop <= 0; drag = false; crossed = false; dy = 0;
    y0 = e.touches[0].clientY; x0 = e.touches[0].clientX; t0 = performance.now();
  }, { passive: true });
  sheet?.addEventListener('touchmove', e => {
    if (!armed) return;
    const t = e.touches[0], ddy = t.clientY - y0, ddx = t.clientX - x0;
    if (!drag) { if (Math.abs(ddy) < 8 || Math.abs(ddy) < Math.abs(ddx) * 1.3 || ddy < 0 || sheet.scrollTop > 0) { if (Math.abs(ddx) > 12 || ddy < -8) armed = false; return; } drag = true; sheet.classList.add('ah-dragging'); }
    e.preventDefault();
    dy = Math.max(0, ddy); sheet.style.transform = `translateY(${dy}px)`;
    const over = dy > 120; if (over !== crossed) { crossed = over; if (over) tick(); }
  }, { passive: false });
  const end = () => {
    if (!drag) { armed = false; return; }
    const v = dy / Math.max(1, performance.now() - t0); drag = false; armed = false;
    if (dy > 120 || v > .7) close(dy);
    else { sheet.classList.remove('ah-dragging'); sheet.style.transition = 'transform .35s cubic-bezier(.22,.9,.24,1)'; sheet.style.transform = ''; setTimeout(() => { sheet.style.transition = ''; }, 360); }
  };
  sheet?.addEventListener('touchend', end); sheet?.addEventListener('touchcancel', end);

  /* ---------- tabs: remember scroll per tab; tap the selected tab to go to the top ---------- */
  const scrollOf = {};
  nav?.addEventListener('click', e => {
    const b = e.target.closest('[data-mobile-nav]'); if (!b) return;
    tick();
    const was = nav.querySelector('[data-mobile-nav].active')?.dataset.mobileNav, to = b.dataset.mobileNav;
    if (was === to && to !== 'playlists') { if (scrollY > 0) { e.stopPropagation(); scrollTo({ top: 0, behavior: still.matches ? 'auto' : 'smooth' }); } return; }
    if (was) scrollOf[was] = scrollY;
    if (to !== 'search' && scrollOf[to] > 0) { const y = scrollOf[to]; requestAnimationFrame(() => requestAnimationFrame(() => scrollTo(0, y))); }
  }, true);

  /* ---------- haptics on the controls you press most ---------- */
  D.addEventListener('click', e => { if (small.matches && e.target.closest?.('#play,#prev,#next,#expandedPlay,#expandedPrev,#expandedNext,#expandedShuffle,#expandedRepeat,#expandedFavorite,#miniFav,[data-action="fav"]')) tick(); }, true);


  /* ---------- library rows: long-press opens the song's options (like a context menu) ---------- */
  let holdT = 0, heldRow = null, swallow = false, hx = 0, hy = 0;
  const unhold = () => { clearTimeout(holdT); heldRow?.classList.remove('ah-held'); heldRow = null; };
  D.addEventListener('touchstart', e => {
    if (!small.matches || e.touches.length !== 1) return;
    const row = e.target.closest?.('#rows tr.row'); if (!row || e.target.closest('button[data-action="fav"],button[data-action="more"],input')) return;
    unhold(); heldRow = row; hx = e.touches[0].clientX; hy = e.touches[0].clientY;
    holdT = setTimeout(() => { if (heldRow !== row) return; row.classList.add('ah-held'); tick(); swallow = true; setTimeout(() => { row.classList.remove('ah-held'); row.querySelector('button[data-action="more"]')?.click(); }, 120); }, 450);
  }, { passive: true });
  D.addEventListener('touchmove', e => { if (heldRow && Math.hypot(e.touches[0].clientX - hx, e.touches[0].clientY - hy) > 10) unhold(); }, { passive: true });
  D.addEventListener('touchend', () => { clearTimeout(holdT); heldRow = null; }, { passive: true });
  D.addEventListener('touchcancel', unhold, { passive: true });
  // Lifting the finger after a long-press presses nothing: not the song, and not the button of the sheet that opened under the finger.
  D.addEventListener('touchstart', () => { swallow = false; }, { capture: true, passive: true });
  D.addEventListener('touchend', () => { if (swallow) setTimeout(() => { swallow = false; }, 400); }, { passive: true }); // iOS often sends no click: do not eat a later one from VoiceOver or a keyboard
  // The song's options take the focus as a whole; browsers would mark the close button, which you did not touch.
  const options = D.getElementById('trackDialog'); if (options) new MutationObserver(() => { if (options.open && D.activeElement?.matches('#trackDialog .close')) options.focus({ preventScroll: true }); }).observe(options, { attributes: true, attributeFilter: ['open'] });
  D.addEventListener('mousedown', e => { if (swallow && e.isTrusted) e.preventDefault(); }, true); // nor may it move the focus
  D.addEventListener('click', e => { if (swallow && e.isTrusted) { swallow = false; e.preventDefault(); e.stopPropagation(); } }, true);
  // iOS would lift a draggable row on long-press; on the phone, reordering uses Select → Up/Down instead
  D.addEventListener('dragstart', e => { if (small.matches && e.target.closest?.('#rows tr')) e.preventDefault(); }, true);

  /* ---------- For you: Mixes · Stats · Discover ---------- */
  const studio = $('studio'), SEG_KEY = 'afterhours:ios-seg';
  const segOf = el => {
    if (el.matches('.station-grid,.mix-builder,#intelligenceCard,#recommendations,.experience-you-tools') || el.querySelector?.('#intelligenceCard,#recommendations')) return 'mixes';
    if (el.matches('.journal,.journal-track,#rhythmChart,#artistGraph,#recentTimeline,#statsPrivacy')) return 'stats';
    if (el.matches('.discovery-card') || el.querySelector?.('#discoverQuery')) return 'discover';
    return null;
  };
  let seg = null;
  function segment() {
    if (!studio) return;
    if (!small.matches) { studio.removeAttribute('data-ah-seg'); return; }
    const kids = [...studio.children];
    // headings and notes belong to the section that follows them
    for (let i = kids.length - 1, after = null; i >= 0; i--) { const el = kids[i]; if (el === seg || el.matches('.studio-hero')) continue; if (el.matches('#insights,.in-wrap')) { el.dataset.ahS = 'stats'; continue; } /* injected mid-page by insight.js: it must not take the heading above it */ const s = segOf(el) || (el.matches('.studio-title,.studio-privacy,p') ? after : null); if (s) { el.dataset.ahS = s; after = s; } }
    if (!seg) {
      seg = D.createElement('div'); seg.className = 'ah-seg'; seg.setAttribute('role', 'tablist'); seg.setAttribute('aria-label', 'For you sections');
      seg.innerHTML = [['mixes', 'Mixes'], ['stats', 'Stats'], ['discover', 'Discover']].map(([k, t]) => `<button type="button" role="tab" data-seg="${k}">${t}</button>`).join('');
      seg.addEventListener('click', e => { const b = e.target.closest('[data-seg]'); if (!b) return; tick(); pick(b.dataset.seg, true); });
    }
    const hero = studio.querySelector(':scope > .studio-hero'); if (seg.parentNode !== studio) hero ? hero.after(seg) : studio.prepend(seg);
    if (!studio.dataset.ahSeg) pick(localStorage.getItem(SEG_KEY) || 'mixes');
  }
  function pick(k, user) {
    studio.dataset.ahSeg = k; try { localStorage.setItem(SEG_KEY, k); } catch {}
    seg.querySelectorAll('[data-seg]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.seg === k)));
    if (user) { const top = studio.getBoundingClientRect().top + scrollY - 70; if (scrollY > top) scrollTo({ top, behavior: 'instant' }); }
  }
  if (studio) { segment(); new MutationObserver(ms => { if (ms.some(m => [...m.addedNodes].some(n => n.nodeType === 1 && n !== seg && !n.dataset.ahS))) segment(); }).observe(studio, { childList: true }); }


  /* ---------- Now Playing: Visualize next to Up next / Lyrics; chips become icon-over-label tiles ---------- */
  const vis = $('experienceNowVisual'), visHome = vis && { parent: vis.parentNode, next: vis.nextSibling };
  const escH = v => String(v).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  function tile(b) {
    if (!b || b.querySelector(':scope > .ah-ic')) return;
    const m = b.textContent.trim().match(/^(\S+)\s+(.+)$/); if (!m) return;
    b.innerHTML = `<span class="ah-ic" aria-hidden="true">${escH(m[1])}</span><span class="ah-lb">${escH(m[2])}</span>`;
  }
  let tiling = false;
  function npChips() {
    if (tiling || !sheet) return; tiling = true;
    try {
      const ea = sheet.querySelector('.expanded-actions');
      if (vis && ea) {
        if (small.matches) { if (vis.parentNode !== ea) { const lyr = ea.querySelector('[data-cx="np-lyrics"]'); lyr ? lyr.after(vis) : ea.prepend(vis); } }
        else if (vis.parentNode !== visHome.parent) { visHome.parent.insertBefore(vis, visHome.next?.parentNode === visHome.parent ? visHome.next : null); vis.textContent = '◉ Visualize'; }
      }
      if (small.matches) sheet.querySelectorAll('.expanded-actions > button, .pk-row > button').forEach(tile);
    } finally { tiling = false; }
  }
  if (sheet) { npChips(); new MutationObserver(() => npChips()).observe(sheet, { childList: true, subtree: true, characterData: true }); }

  small.addEventListener('change', () => { gatherChips(); sync(); segment(); npChips(); });
  W.AfterhoursIOS = Object.freeze({ close: () => close(0), haptic: tick });
})();
