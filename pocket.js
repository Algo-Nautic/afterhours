'use strict';
// Afterhours Pocket (Claude-owned): mobile superpowers.
//  - Lock-screen / Control Center shows ⏮ ⏭ track buttons (not ±10 s) and a working scrubber.
//  - Swipe the mini player: ← next, → previous, ↑ open Now Playing. Hold ▶ for voice.
//  - Now Playing cover: double-tap to love (heart burst), hold then spin it like a record to scratch-seek.
//  - Gesture Deck: a full-screen, eyes-free pad (tap, swipe, hold to hear what's playing, two fingers for voice).
//  - Voice control: speech → local commands, everything else goes to Ask Afterhours (calmer, sleep in 20, dj …).
//  - Motion (opt-in, needs iPhone motion permission): flip face-down to pause, shake to shuffle,
//    Tempo Sync (step cadence → next track with a *measured* BPM that matches your pace).
//  - Resume long mixes where you left off.
// Uses only app.js public globals (current, audio, next, previous, toggle, fav, playTrack, queue…) and
// AfterhoursSonic / AfterhoursAsk / AfterhoursHub. Never shows estimated BPM as fact.
(() => {
  if (typeof window === 'undefined') return;
  const W = window, D = document, $ = id => D.getElementById(id), KEY = 'afterhours:pocket', RKEY = 'afterhours:pocket-resume';
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const fmt = s => Number.isFinite(s) ? Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0') : '—';
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  const cfg = Object.assign({ swipe: true, scratch: true, dbl: true, flip: false, shake: false, tempo: false, resume: true }, load(KEY, {}));
  const saveCfg = () => { try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch {} };
  const aud = () => $('audio');
  const cur = () => { try { return typeof current !== 'undefined' ? current : null; } catch { return null; } };
  const fn = n => { try { return typeof W[n] === 'function' ? W[n] : null; } catch { return null; } };
  const allTracks = () => { try { return Array.isArray(tracks) ? tracks : []; } catch { return []; } };
  const isPlayable = t => { try { return typeof playable === 'function' ? playable(t) : !!t; } catch { return false; } };
  const say = s => { try { fn('toast')?.(s); } catch {} };
  const small = matchMedia('(max-width:720px)');

  /* ---------- haptics: Android vibrate, iOS 18 switch-tick trick ---------- */
  let hapEl = null;
  function haptic(ms = 10) {
    try {
      if (navigator.vibrate) { if (navigator.userActivation?.hasBeenActive !== false) navigator.vibrate(ms); return; }
      if (!hapEl) { hapEl = D.createElement('label'); hapEl.className = 'pk-hap'; hapEl.setAttribute('aria-hidden', 'true'); hapEl.innerHTML = '<input type="checkbox" switch tabindex="-1">'; D.body.append(hapEl); }
      hapEl.click();
    } catch {}
  }

  /* ---------- actions ---------- */
  const doNext = () => { haptic(); fn('next')?.(); };
  const doPrev = () => { haptic(); fn('previous')?.(); };
  const doToggle = () => { haptic(); fn('toggle')?.(); };
  function doFav() { const c = cur(); if (!c) return false; haptic(16); fn('fav')?.(c); let on = false; try { on = favorites.has(c.id); } catch {} return on; }
  function shuffleJump() {
    const c = cur(), pool = allTracks().filter(t => isPlayable(t) && t.id !== c?.id);
    if (!pool.length) return say('Nothing else to shuffle to yet');
    haptic(30); const t = pool[Math.floor(Math.random() * pool.length)];
    fn('playTrack')?.(t); say(`🎲 Shuffled → ${t.title}`);
  }
  function speak(text) {
    try { if (!W.speechSynthesis) return say(text); speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text); u.rate = 1.02; speechSynthesis.speak(u); } catch { say(text); }
  }
  function whatsPlaying() {
    const c = cur(), a = aud();
    if (!c) return speak('Nothing is playing.');
    const left = a && Number.isFinite(a.duration) ? Math.max(0, a.duration - a.currentTime) : NaN;
    speak(`${c.title}${c.artist ? ', by ' + c.artist : ''}.${Number.isFinite(left) ? ' ' + (left >= 60 ? Math.round(left / 60) + ' minutes' : Math.round(left) + ' seconds') + ' left.' : ''}`);
  }
  const openNow = () => $('mobileMiniOpen')?.click();

  /* ---------- 1. lock screen: real next/previous buttons ---------- */
  // iOS shows ±10 s skip buttons whenever seekbackward/seekforward handlers exist; clearing them
  // makes the lock screen, Control Center, AirPods and CarPlay show previous/next track instead.
  function media() {
    const ms = navigator.mediaSession; if (!ms) return;
    const set = (a, h) => { try { ms.setActionHandler(a, h); } catch {} };
    set('seekbackward', null); set('seekforward', null);
    set('nexttrack', () => fn('next')?.());
    set('previoustrack', () => fn('previous')?.());
    set('seekto', d => { const a = aud(); if (a && Number.isFinite(a.duration) && Number.isFinite(d.seekTime)) { if (d.fastSeek && a.fastSeek) a.fastSeek(d.seekTime); else a.currentTime = Math.max(0, Math.min(a.duration, d.seekTime)); position(true); } });
  }
  let lastPos = 0;
  function position(force) {
    const ms = navigator.mediaSession, a = aud(); if (!ms?.setPositionState || !a) return;
    if (window.AfterhoursBackground?.state?.().silent) return; // the short silent clip that bridges a load: keep the last song's progress
    const now = Date.now(); if (!force && now - lastPos < 4000) return; lastPos = now;
    try { if (Number.isFinite(a.duration) && a.duration > 0) ms.setPositionState({ duration: a.duration, playbackRate: a.playbackRate || 1, position: Math.min(a.duration, Math.max(0, a.currentTime)) }); } catch {}
  }

  /* ---------- CSS ---------- */
  const css = `
.pk-hap{position:fixed;left:-200px;top:0;width:1px;height:1px;opacity:0;pointer-events:none;overflow:hidden}
.player .track{transition:transform .25s cubic-bezier(.2,.9,.3,1.2),opacity .25s}
.player.pk-drag .track{transition:none}
.pk-swipe-hint{position:absolute;top:50%;font-size:22px;opacity:0;transform:translateY(-50%);pointer-events:none;color:var(--accent,#f4d68a);transition:opacity .15s}
.pk-swipe-hint.l{right:14px}.pk-swipe-hint.r{left:14px}
@media (max-width:720px){.player{touch-action:pan-y}#nowArt{position:relative}}
.pk-heart{position:absolute;left:50%;top:50%;font-size:96px;pointer-events:none;transform:translate(-50%,-50%) scale(.2);opacity:0;animation:pkHeart .9s cubic-bezier(.2,1.4,.4,1) forwards;filter:drop-shadow(0 6px 24px #ff2d6faa);z-index:5}
@keyframes pkHeart{30%{transform:translate(-50%,-50%) scale(1.15);opacity:1}60%{transform:translate(-50%,-50%) scale(.95);opacity:1}100%{transform:translate(-50%,-90%) scale(1.3);opacity:0}}
.pk-spark{position:absolute;left:50%;top:50%;width:8px;height:8px;border-radius:50%;background:#ff4f8b;pointer-events:none;animation:pkSpark .8s ease-out forwards;z-index:5}
@keyframes pkSpark{to{transform:translate(var(--dx),var(--dy)) scale(.2);opacity:0}}
#nowArt.pk-scratching{transition:none}
#nowArt.pk-scratching>*{border-radius:50% !important;box-shadow:0 0 0 6px #0008,0 0 40px var(--accent,#f4d68a66)}
.pk-vinyl{position:absolute;inset:0;border-radius:50%;pointer-events:none;background:repeating-radial-gradient(circle,#0000 0 3px,#0003 3px 4px),radial-gradient(circle,#111 0 9%,#f4d68a 9.5% 11%,#0000 11.5%);opacity:0;transition:opacity .2s;z-index:4}
#nowArt.pk-scratching .pk-vinyl{opacity:1}
.pk-bubble{position:absolute;left:50%;top:-6px;transform:translate(-50%,-100%);background:#000c;color:#fff;font:600 13px/1 ui-monospace,monospace;padding:7px 10px;border-radius:99px;pointer-events:none;opacity:0;transition:opacity .15s;z-index:6;white-space:nowrap}
#nowArt.pk-scratching .pk-bubble{opacity:1}
.pk-row{display:flex;gap:8px;flex-wrap:wrap;margin-top:8px}
.pk-row button{border:1px solid #ffffff22;background:#ffffff0d;color:inherit;border-radius:99px;padding:7px 12px;font-size:12.5px}
.pk-row button.on{background:var(--accent,#f4d68a);color:#111;border-color:transparent}
.pk-listen{position:fixed;left:50%;bottom:calc(120px + env(safe-area-inset-bottom));transform:translateX(-50%) translateY(20px);z-index:120;display:flex;align-items:center;gap:12px;padding:12px 18px 12px 14px;border-radius:99px;background:#0b0b0fee;border:1px solid #ffffff1f;color:#fff;box-shadow:0 18px 50px #000a;opacity:0;pointer-events:none;transition:.25s cubic-bezier(.2,.9,.3,1.2);max-width:calc(100vw - 32px);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px)}
.pk-listen.show{opacity:1;transform:translateX(-50%);pointer-events:auto}
.pk-listen i{width:30px;height:30px;border-radius:50%;display:grid;place-items:center;font-style:normal;background:#ff3b5c;flex:none;animation:pkPulse 1s ease-in-out infinite}
.pk-listen span{font-size:14px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
@keyframes pkPulse{50%{box-shadow:0 0 0 10px #ff3b5c33}}
.pk-deck{position:fixed;inset:0;z-index:200;background:radial-gradient(120% 80% at 50% 30%,#1d1a2c,#050507 70%);color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;touch-action:none;user-select:none;-webkit-user-select:none;padding:env(safe-area-inset-top) 24px env(safe-area-inset-bottom);text-align:center;overflow:hidden}
.pk-deck[hidden]{display:none}
.pk-deck-top{position:absolute;top:calc(14px + env(safe-area-inset-top));left:18px;right:18px;display:flex;justify-content:space-between;align-items:center;font:600 11px/1 ui-monospace,monospace;letter-spacing:.2em;opacity:.6}
.pk-deck-top button{background:#ffffff14;border:0;color:#fff;width:38px;height:38px;border-radius:50%;font-size:16px;opacity:1}
.pk-ring{position:relative;width:min(62vw,300px);aspect-ratio:1;margin-bottom:28px}
.pk-ring svg{position:absolute;inset:-14px;width:calc(100% + 28px);height:calc(100% + 28px);transform:rotate(-90deg)}
.pk-ring circle{fill:none;stroke-width:4}
.pk-ring .bg{stroke:#ffffff14}.pk-ring .fg{stroke:var(--accent,#f4d68a);stroke-linecap:round;transition:stroke-dashoffset .5s linear}
.pk-ring-art{position:absolute;inset:0;border-radius:50%;overflow:hidden;animation:pkSpin 14s linear infinite;animation-play-state:paused;box-shadow:0 30px 80px #000c}
.pk-deck.playing .pk-ring-art{animation-play-state:running}
.pk-ring-art>*{width:100% !important;height:100% !important;border-radius:50% !important;margin:0 !important}
@keyframes pkSpin{to{transform:rotate(360deg)}}
.pk-deck h2{font-size:clamp(22px,6vw,34px);margin:0 0 6px;max-width:90vw;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pk-deck p{margin:0;opacity:.65;font-size:15px}
.pk-deck .pk-cad{margin-top:14px;font:600 12px/1 ui-monospace,monospace;letter-spacing:.1em;color:var(--accent,#f4d68a)}
.pk-deck .pk-help{position:absolute;bottom:calc(22px + env(safe-area-inset-bottom));left:16px;right:16px;font-size:12px;opacity:.45;line-height:1.7}
.pk-flash{position:absolute;inset:auto;font-size:84px;pointer-events:none;opacity:0;transform:scale(.6)}
.pk-flash.go{animation:pkFlash .55s ease-out}
@keyframes pkFlash{30%{opacity:.95;transform:scale(1.1)}100%{opacity:0;transform:scale(1.4)}}
.pk-sheet{position:fixed;inset:0;z-index:190;background:#000a;display:flex;align-items:flex-end;justify-content:center;backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px)}
.pk-sheet[hidden]{display:none}
.pk-panel{width:min(560px,100%);max-height:88vh;overflow:auto;background:linear-gradient(170deg,#1b1a22,#0d0d12);border:1px solid #ffffff17;border-radius:26px 26px 0 0;padding:18px 18px calc(22px + env(safe-area-inset-bottom));color:#fff;animation:pkUp .32s cubic-bezier(.2,.9,.3,1.1)}
@media (min-width:721px){.pk-sheet{align-items:center}.pk-panel{border-radius:26px}}
@keyframes pkUp{from{transform:translateY(40px);opacity:0}}
.pk-panel h2{margin:4px 0 2px;font-size:24px}.pk-panel h2 span{color:var(--accent,#f4d68a)}
.pk-panel>p{margin:0 0 14px;opacity:.6;font-size:13px}
.pk-big{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:14px}
.pk-big button{border:0;border-radius:18px;padding:16px 12px;text-align:left;color:#111;font-weight:700;font-size:15px;background:linear-gradient(135deg,var(--accent,#f4d68a),#ff8a5c)}
.pk-big button:nth-child(2){background:linear-gradient(135deg,#8fd3ff,#b18cff)}
.pk-big small{display:block;font-weight:500;font-size:11.5px;opacity:.7;margin-top:4px}
.pk-opt{display:flex;gap:12px;align-items:center;padding:12px 2px;border-top:1px solid #ffffff10}
.pk-opt i{font-style:normal;font-size:20px;width:28px;text-align:center}
.pk-opt div{flex:1}.pk-opt b{display:block;font-size:14.5px}.pk-opt small{display:block;opacity:.55;font-size:12px;margin-top:2px;line-height:1.4}
.pk-opt input{appearance:none;-webkit-appearance:none;width:46px;height:28px;border-radius:99px;background:#ffffff22;position:relative;flex:none;transition:.2s}
.pk-opt input::after{content:'';position:absolute;top:3px;left:3px;width:22px;height:22px;border-radius:50%;background:#fff;transition:.2s}
.pk-opt input:checked{background:#34c759}.pk-opt input:checked::after{left:21px}
.pk-live{font:600 12px ui-monospace,monospace;color:var(--accent,#f4d68a)}
.pk-x{float:right;background:#ffffff14;border:0;color:#fff;width:34px;height:34px;border-radius:50%}
`;
  const st = D.createElement('style'); st.textContent = css; D.head.append(st);

  /* ---------- click suppression after a gesture ---------- */
  let suppressUntil = 0;
  D.addEventListener('click', e => { if (Date.now() < suppressUntil && !e.target.closest?.('.pk-hap')) { e.preventDefault(); e.stopPropagation(); } }, true);
  const suppress = (ms = 450) => { suppressUntil = Date.now() + ms; };

  /* ---------- 2. swipe the mini player ---------- */
  function bindPlayer() {
    const player = D.querySelector('footer.player'), trk = player?.querySelector('.track');
    if (!player || !trk) return;
    let sx = 0, sy = 0, dx = 0, dy = 0, on = false, id = null, horiz = null;
    player.addEventListener('pointerdown', e => {
      if (!cfg.swipe || !small.matches || e.target.closest('input')) return;
      on = true; id = e.pointerId; sx = e.clientX; sy = e.clientY; dx = dy = 0; horiz = null;
    });
    player.addEventListener('pointermove', e => {
      if (!on || e.pointerId !== id) return;
      dx = e.clientX - sx; dy = e.clientY - sy;
      if (horiz === null && Math.hypot(dx, dy) > 8) horiz = Math.abs(dx) > Math.abs(dy);
      if (horiz) { player.classList.add('pk-drag'); trk.style.transform = `translateX(${dx * .55}px)`; trk.style.opacity = String(1 - Math.min(.6, Math.abs(dx) / 300)); }
    });
    const end = e => {
      if (!on || e.pointerId !== id) return; on = false;
      player.classList.remove('pk-drag'); trk.style.transform = ''; trk.style.opacity = '';
      if (e.type === 'pointercancel') return;
      if (horiz && Math.abs(dx) > 55) { suppress(); dx < 0 ? doNext() : doPrev(); trk.animate([{ transform: `translateX(${dx < 0 ? 60 : -60}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 320, easing: 'cubic-bezier(.2,.9,.3,1.2)' }); }
      else if (horiz === false && dy < -45) { suppress(); haptic(); openNow(); }
    };
    player.addEventListener('pointerup', end); player.addEventListener('pointercancel', end);

    // Hold ▶ for half a second → voice command.
    const play = $('play'); let holdT = null, held = false;
    play?.addEventListener('pointerdown', () => { held = false; clearTimeout(holdT); holdT = setTimeout(() => { holdT = null; held = true; suppress(700); haptic(25); voice(); }, 550); });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(t => play?.addEventListener(t, () => { clearTimeout(holdT); holdT = null; if (held && t === 'pointerup') suppress(); })); // released after a long hold: no play/pause
  }

  /* ---------- 3. Now Playing cover: double-tap love, hold-and-spin scratch ---------- */
  function burst(host) {
    const h = D.createElement('div'); h.className = 'pk-heart'; h.textContent = '♥︎'; h.style.color = '#ff2d6f'; host.append(h);
    for (let i = 0; i < 12; i++) { const s = D.createElement('i'); s.className = 'pk-spark'; const a = i / 12 * Math.PI * 2, r = 80 + Math.random() * 50; s.style.setProperty('--dx', Math.cos(a) * r + 'px'); s.style.setProperty('--dy', Math.sin(a) * r + 'px'); s.style.background = i % 2 ? '#ff4f8b' : 'var(--accent,#f4d68a)'; host.append(s); setTimeout(() => s.remove(), 850); }
    setTimeout(() => h.remove(), 950);
  }
  function bindArt() {
    const art = $('nowArt'); if (!art || art.dataset.pk) return; art.dataset.pk = '1';
    const vinyl = D.createElement('div'); vinyl.className = 'pk-vinyl';
    const bubble = D.createElement('div'); bubble.className = 'pk-bubble';
    const ensure = () => { if (vinyl.parentNode !== art) art.append(vinyl); if (bubble.parentNode !== art) art.append(bubble); };
    let lastTap = 0, holdT = null, scratching = false, sx = 0, sy = 0, moved = false, prevAng = 0, spin = 0, wasPlaying = false, startT = 0, pid = null;
    const ang = e => { const r = art.getBoundingClientRect(); return Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2)); };
    // Non-passive only on the cover, only while scratching, so the Now Playing sheet still scrolls.
    art.addEventListener('touchmove', e => { if (scratching) e.preventDefault(); }, { passive: false });
    art.addEventListener('pointerdown', e => {
      if (!cur()) return; pid = e.pointerId; sx = e.clientX; sy = e.clientY; moved = false;
      if (!cfg.scratch) return;
      clearTimeout(holdT);
      holdT = setTimeout(() => {
        const a = aud(); if (!a || !Number.isFinite(a.duration)) return;
        scratching = true; ensure(); art.classList.add('pk-scratching'); haptic(30);
        wasPlaying = !a.paused; startT = null; spin = 0; prevAng = ang(e);
        try { art.setPointerCapture(pid); } catch {}
        bubble.textContent = '⟳ spin to scratch · ' + fmt(a.currentTime);
      }, 380);
    });
    art.addEventListener('pointermove', e => {
      if (e.pointerId !== pid) return;
      if (!scratching) { if (Math.hypot(e.clientX - sx, e.clientY - sy) > 10) { moved = true; clearTimeout(holdT); } return; }
      const a = aud(), an = ang(e); let d = an - prevAng; if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; prevAng = an; spin += d;
      // A finger resting on the cover always trembles a little. Only a real turn moves the song, counted from where the song
      // is at that moment: counting from where the hold began made a resting thumb replay the last few seconds.
      if (startT === null) { if (Math.abs(spin) < .2) return; spin = 0; startT = a.currentTime; }
      const t = Math.max(0, Math.min(a.duration - 0.5, startT + spin / (2 * Math.PI) * 12)); // one turn = 12 s
      a.currentTime = t;
      const deg = spin * 180 / Math.PI; art.firstElementChild && (art.firstElementChild.style.transform = `rotate(${deg}deg)`); vinyl.style.transform = `rotate(${deg}deg)`;
      bubble.textContent = (spin >= 0 ? '⏩ ' : '⏪ ') + fmt(t) + ' / ' + fmt(a.duration);
      if (Math.abs(d) > .25) haptic(4);
    });
    const up = e => {
      if (e.pointerId !== pid) return; clearTimeout(holdT);
      if (scratching) {
        scratching = false; art.classList.remove('pk-scratching'); suppress();
        if (art.firstElementChild) { art.firstElementChild.animate([{ transform: art.firstElementChild.style.transform }, { transform: 'rotate(0deg)' }], { duration: 400, easing: 'ease-out' }); art.firstElementChild.style.transform = ''; }
        vinyl.style.transform = ''; position(true); const a = aud(); if (wasPlaying && a?.paused) a.play().catch(() => {});
        return;
      }
      if (e.type === 'pointercancel' || moved || !cfg.dbl) return;
      const now = Date.now();
      if (now - lastTap < 320) { lastTap = 0; suppress(); const on = doFav(); if (on) burst(art); else say('Removed from favorites'); }
      else lastTap = now;
    };
    art.addEventListener('pointerup', up); art.addEventListener('pointercancel', up);
  }

  /* ---------- 4. Voice control ---------- */
  let pill = null, rec = null;
  const SR = W.SpeechRecognition || W.webkitSpeechRecognition;
  function showPill(text, live) {
    if (!pill) { pill = D.createElement('div'); pill.className = 'pk-listen'; pill.setAttribute('role', 'status'); pill.innerHTML = '<i>🎙</i><span></span>'; pill.onclick = () => { try { rec?.stop(); } catch {} hidePill(); }; D.body.append(pill); }
    pill.querySelector('span').textContent = text; pill.querySelector('i').style.animationPlayState = live ? 'running' : 'paused'; pill.classList.add('show');
  }
  let pillT; const hidePill = (ms = 0) => { clearTimeout(pillT); pillT = setTimeout(() => pill?.classList.remove('show'), ms); };
  function voice() {
    if (!SR) { say('Voice control isn’t supported in this browser'); return; }
    if (rec) { try { rec.stop(); } catch {} return; }
    const a = aud(), duck = a && !a.paused; const vol = a?.volume;
    try { if (duck) a.volume = Math.min(vol, .25); } catch {}
    rec = new SR(); rec.lang = navigator.language || 'en-US'; rec.interimResults = true; rec.maxAlternatives = 1;
    let heard = '';
    showPill('Listening… try “next”, “play Arijit”, “calmer”, “sleep in 20”', true);
    rec.onresult = e => { heard = Array.from(e.results).map(r => r[0].transcript).join(' ').trim(); showPill('“' + heard + '”', true); };
    rec.onerror = e => { showPill(e.error === 'not-allowed' ? 'Microphone permission denied' : 'Didn’t catch that', false); hidePill(1800); };
    rec.onend = () => { rec = null; try { if (duck && a) a.volume = vol; } catch {} if (heard) { const r = command(heard); showPill(r || '“' + heard + '”', false); hidePill(2200); } else hidePill(1200); };
    try { rec.start(); } catch { rec = null; }
  }
  function findTracks(q) {
    const n = s => String(s ?? '').normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N} ]/gu, '').trim();
    const qq = n(q); if (!qq) return { title: [], artist: [] };
    const pool = allTracks().filter(isPlayable);
    return { title: pool.filter(t => n(t.title).includes(qq) || qq.includes(n(t.title)) && n(t.title).length > 3), artist: pool.filter(t => n(t.artist).includes(qq)) };
  }
  // Local commands first; anything else is handed to Ask Afterhours (which already knows
  // calmer/more like this/sleep in N/dj …/what did I play last night).
  function command(text) {
    const t = text.toLowerCase().replace(/[.!?,]/g, '').replace(/^(hey|ok|okay)?\s*(afterhours)?\s*(please)?\s*/, '').trim();
    if (/^(next|skip)( (song|track|one|it))?$/.test(t)) { doNext(); return '⏭ Next'; }
    if (/^(previous|back|go back|last (song|track))( (song|track))?$/.test(t)) { doPrev(); return '⏮ Previous'; }
    if (/^(pause|stop|shh+|quiet)( (it|music|the music))?$/.test(t)) { const a = aud(); if (a && !a.paused) doToggle(); return '⏸ Paused'; }
    if (/^(play|resume|continue|go)$/.test(t)) { const a = aud(); if (!a || a.paused) doToggle(); return '▶ Playing'; }
    if (/(shuffle|surprise me|random|anything)/.test(t) && !/up next|queue/.test(t)) { shuffleJump(); return '🎲 Surprise'; }
    if (/^(i )?(like|love|favou?rite|heart) (this|it|that)|^(like|love)$/.test(t)) { const on = doFav(); return on ? '♥︎ Loved' : '♡ Unloved'; }
    if (/(what('s| is) (this|playing)|who (sings|is this)|what song)/.test(t)) { whatsPlaying(); const c = cur(); return c ? `${c.title} · ${c.artist || ''}` : 'Nothing playing'; }
    if (/^(restart|start over|play (it |this )?again|again|(play )?from the (top|start))$/.test(t)) { const a = aud(); if (a) a.currentTime = 0; return '↺ From the top'; }
    let m = t.match(/(?:skip|forward|ahead) (\d+) ?(seconds?|secs?|minutes?|mins?)/) || t.match(/(?:back|rewind) (\d+) ?(seconds?|secs?|minutes?|mins?)/);
    if (m) { const a = aud(); const s = (+m[1]) * (/min/.test(m[2]) ? 60 : 1) * (/back|rewind/.test(t) ? -1 : 1); if (a && Number.isFinite(a.duration)) a.currentTime = Math.max(0, Math.min(a.duration - 1, a.currentTime + s)); return (s > 0 ? '⏩ ' : '⏪ ') + Math.abs(s) + ' s'; }
    if (/(gesture deck|deck mode|driving mode|eyes free)/.test(t)) { deck(); return '✋ Gesture Deck'; }
    if (/(flip to pause)/.test(t)) { setOpt('flip', !cfg.flip); return 'Flip to pause ' + (cfg.flip ? 'on' : 'off'); }
    if (/(tempo sync|match my (pace|steps)|running mode|run mode)/.test(t)) { setOpt('tempo', !cfg.tempo); return 'Tempo Sync ' + (cfg.tempo ? 'on' : 'off'); }
    m = t.match(/^play (?:me )?(?:some |something by |songs by |music by |the song )?(.+?)(?: by (.+))?$/);
    if (m && !/^(something|music)\b/.test(m[1])) {
      const f = findTracks(m[1]); let hit = f.title;
      if (m[2]) { const by = findTracks(m[2]).artist.map(x => x.id); hit = hit.filter(x => by.includes(x.id)); }
      if (hit.length) { haptic(); fn('playTrack')?.(hit[0]); return `▶ ${hit[0].title}`; }
      const art = findTracks(m[2] || m[1]).artist;
      if (art.length) {
        const pick = art.slice().sort(() => Math.random() - .5); haptic(); fn('playTrack')?.(pick[0]);
        try { const ids = pick.slice(1, 8).map(x => x.id); queue.unshift(...ids.filter(id => !queue.includes(id))); fn('persist')?.(); fn('renderQueue')?.(); } catch {}
        return `▶ ${pick[0].artist} · ${Math.min(pick.length, 8)} songs`;
      }
    }
    if (W.AfterhoursAsk?.run) { try { W.AfterhoursAsk.open?.(text); W.AfterhoursAsk.run(text); return '✦ Asked: “' + text + '”'; } catch {} }
    return 'Didn’t understand “' + text + '”';
  }

  /* ---------- 5. Gesture Deck (eyes-free) ---------- */
  let deckEl = null, wake = null, deckRaf = 0;
  function deck() {
    if (!deckEl) {
      deckEl = D.createElement('div'); deckEl.className = 'pk-deck'; deckEl.hidden = true; deckEl.setAttribute('role', 'dialog'); deckEl.setAttribute('aria-label', 'Gesture Deck');
      deckEl.innerHTML = `<div class="pk-deck-top"><span>GESTURE DECK</span><button type="button" aria-label="Close Gesture Deck">✕</button></div>
<div class="pk-ring"><svg viewBox="0 0 100 100"><circle class="bg" cx="50" cy="50" r="48"/><circle class="fg" cx="50" cy="50" r="48" stroke-dasharray="301.6" stroke-dashoffset="301.6"/></svg><div class="pk-ring-art"></div></div>
<h2></h2><p></p><div class="pk-cad"></div><div class="pk-flash"></div>
<div class="pk-help">tap · play/pause &nbsp; ← → · skip &nbsp; ↑ · love &nbsp; ↓ · close<br>hold · hear what’s playing &nbsp; two fingers · voice &nbsp; shake · shuffle</div>`;
      D.body.append(deckEl);
      deckEl.querySelector('.pk-deck-top button').onclick = e => { e.stopPropagation(); closeDeck(); };
      const flash = s => { const f = deckEl.querySelector('.pk-flash'); f.textContent = s; f.classList.remove('go'); void f.offsetWidth; f.classList.add('go'); };
      let sx, sy, t0, holdT, pts = 0, fired = false;
      deckEl.addEventListener('pointerdown', e => {
        if (e.target.closest('button')) return;
        pts++; if (pts === 2) { clearTimeout(holdT); fired = true; flash('🎙'); voice(); return; }
        sx = e.clientX; sy = e.clientY; t0 = Date.now(); fired = false;
        holdT = setTimeout(() => { fired = true; haptic(25); flash('🔊'); whatsPlaying(); }, 650);
      });
      deckEl.addEventListener('pointermove', e => { if (Math.hypot(e.clientX - sx, e.clientY - sy) > 14) clearTimeout(holdT); });
      const up = e => {
        pts = Math.max(0, pts - 1); clearTimeout(holdT); if (fired || e.type === 'pointercancel' || e.target.closest('button')) { if (!pts) fired = false; return; }
        const dx = e.clientX - sx, dy = e.clientY - sy, ad = Math.abs(dx), ay = Math.abs(dy);
        if (Math.max(ad, ay) < 25 && Date.now() - t0 < 500) { doToggle(); flash(aud()?.paused ? '⏸' : '▶'); }
        else if (ad > ay && ad > 50) { dx < 0 ? (doNext(), flash('⏭')) : (doPrev(), flash('⏮')); }
        else if (ay > 50 && dy < 0) { flash(doFav() ? '♥︎' : '♡'); }
        else if (ay > 70 && dy > 0) closeDeck();
      };
      deckEl.addEventListener('pointerup', up); deckEl.addEventListener('pointercancel', up);
    }
    deckEl.hidden = false; paintDeck(); haptic(20);
    try { navigator.wakeLock?.request('screen').then(w => { wake = w; }).catch(() => {}); } catch {}
    const loop = () => { paintDeck(); deckRaf = setTimeout(loop, 500); }; clearTimeout(deckRaf); loop();
  }
  function closeDeck() { if (!deckEl) return; deckEl.hidden = true; clearTimeout(deckRaf); try { wake?.release(); } catch {} wake = null; }
  let deckTrack = null;
  function paintDeck() {
    if (!deckEl || deckEl.hidden) return;
    const c = cur(), a = aud();
    if (deckTrack !== c?.id) { deckTrack = c?.id; deckEl.querySelector('h2').textContent = c?.title || 'Nothing playing'; deckEl.querySelector('p').textContent = c?.artist || 'Tap to start'; deckEl.querySelector('.pk-ring-art').innerHTML = $('nowArt')?.firstElementChild?.outerHTML || ''; }
    deckEl.classList.toggle('playing', !!a && !a.paused);
    const p = a && Number.isFinite(a.duration) && a.duration ? a.currentTime / a.duration : 0;
    deckEl.querySelector('.fg').setAttribute('stroke-dashoffset', String(301.6 * (1 - p)));
    deckEl.querySelector('.pk-cad').textContent = cfg.tempo ? (cadence ? `👟 ${cadence} steps/min · TEMPO SYNC` : '👟 TEMPO SYNC · start moving') : '';
  }

  /* ---------- 6. Motion: flip to pause, shake to shuffle, tempo sync ---------- */
  let motionOK = !(W.DeviceMotionEvent && typeof DeviceMotionEvent.requestPermission === 'function');
  async function askMotion() {
    if (motionOK) return true;
    try {
      const r = await DeviceMotionEvent.requestPermission();
      if (W.DeviceOrientationEvent?.requestPermission) await DeviceOrientationEvent.requestPermission().catch(() => {});
      motionOK = r === 'granted';
    } catch { motionOK = false; }
    if (motionOK) attachMotion();
    return motionOK;
  }
  const needMotion = () => cfg.flip || cfg.shake || cfg.tempo;
  let attached = false, faceDownSince = 0, faceUpSince = 0, flipPaused = false, downDone = false, shakes = [], lastShake = 0;
  let steps = [], cadence = 0, lp = 9.81, lastPeak = 0, above = false;
  function onMotion(e) {
    const g = e.accelerationIncludingGravity; if (!g || g.z == null) return;
    const now = Date.now();
    if (cfg.flip) {
      // Lying flat: |z| ≈ 9.8. Face down has the opposite sign to face up; use the orientation event when
      // available (more reliable on iOS), otherwise accelerometer z with a sign learned while face up.
      const z = g.z, flat = Math.abs(z) > 8.8 && Math.hypot(g.x || 0, g.y || 0) < 3;
      const down = flat && (orientBeta != null ? Math.abs(orientBeta) > 150 : z < -8.8);
      const upright = !down;
      if (down) { faceUpSince = 0; if (!faceDownSince) faceDownSince = now; const a = aud(); if (flipPaused && a && !a.paused) flipPaused = false; /* you pressed Play while it's face down: leave it */ if (!downDone && now - faceDownSince > 700) { downDone = true; /* once per face-down */ if (a && !a.paused) { flipPaused = true; a.pause(); haptic(30); say('⤓ Face down — paused'); } } }
      else if (upright) { faceDownSince = 0; downDone = false; if (flipPaused) { if (!faceUpSince) faceUpSince = now; if (now - faceUpSince > 400) { flipPaused = false; const a = aud(); if (a?.paused) { a.play().catch(() => {}); say('⤒ Face up — playing'); } } } }
    }
    const acc = e.acceleration;
    if (cfg.shake && !cfg.tempo && acc && acc.x != null) {
      const m = Math.hypot(acc.x, acc.y, acc.z);
      if (m > 22) { shakes = shakes.filter(t => now - t < 900); if (!shakes.length || now - shakes[shakes.length - 1] > 120) shakes.push(now); if (shakes.length >= 3 && now - lastShake > 2500) { lastShake = now; shakes = []; shuffleJump(); } }
    }
    if (cfg.tempo) {
      // Step detector: low-passed |g| crossing above 11.2 m/s² with a refractory period.
      const mag = Math.hypot(g.x || 0, g.y || 0, g.z || 0); lp = lp * 0.75 + mag * 0.25;
      if (!above && lp > 11.2 && now - lastPeak > 260) { above = true; if (lastPeak && now - lastPeak < 1500) { steps.push(now - lastPeak); if (steps.length > 12) steps.shift(); } lastPeak = now; }
      else if (above && lp < 10.3) above = false;
      if (now - lastPeak > 3000) { steps = []; cadence = 0; }
      else if (steps.length >= 6) { const s = steps.slice().sort((a, b) => a - b); cadence = Math.round(60000 / s[s.length >> 1]); }
      const live = D.querySelector('.pk-live'); if (live) live.textContent = cadence ? cadence + ' steps/min' : 'waiting for steps…';
    }
  }
  let orientBeta = null; const onOrient = e => { if (e.beta != null) orientBeta = e.beta; };
  function attachMotion() {
    if (attached || !needMotion() || !motionOK) return; attached = true;
    W.addEventListener('devicemotion', onMotion); W.addEventListener('deviceorientation', onOrient);
  }
  function detachMotion() { if (!attached || needMotion()) return; attached = false; W.removeEventListener('devicemotion', onMotion); W.removeEventListener('deviceorientation', onOrient); }
  // Opening the app never shows the motion prompt. iOS often still holds the earlier grant, so listen
  // silently first: any devicemotion event proves access and nothing is asked. Only if none arrive is
  // the prompt deferred to the first time you press Play (when flip/shake/tempo actually matter).
  function probeMotion() {
    return new Promise(res => {
      let done = false; const fin = ok => { if (done) return; done = true; W.removeEventListener('devicemotion', hit); res(ok); };
      const hit = () => fin(true); W.addEventListener('devicemotion', hit); setTimeout(() => fin(false), 900);
    });
  }
  if (needMotion()) {
    if (motionOK) attachMotion();
    else probeMotion().then(ok => {
      if (ok) { motionOK = true; attachMotion(); return; }
      const onPlay = e => { if (!e.target.closest?.('#play,.play,.expanded-play,.pk-ring')) return; D.removeEventListener('click', onPlay, true); askMotion(); };
      D.addEventListener('click', onPlay, true);
    });
  }

  // Tempo Sync: when the current track is nearly over, queue the measured-BPM track closest to your cadence.
  let syncedFor = null;
  function tempoPick() {
    if (!cfg.tempo || cadence < 90) return;
    const c = cur(), a = aud(); if (!c || !a || !Number.isFinite(a.duration) || syncedFor === c.id) return;
    if (a.duration - a.currentTime > 25) return;
    syncedFor = c.id;
    const S = W.AfterhoursSonic; if (!S?.isReal) return;
    let recentIds = []; try { recentIds = (recent || []).slice(0, 15); } catch {}
    const best = allTracks().filter(t => isPlayable(t) && t.id !== c.id && !recentIds.includes(t.id) && S.isReal(t))
      .map(t => { const b = S.features(t)?.bpm; if (!b) return null; const d = Math.min(Math.abs(b - cadence), Math.abs(b * 2 - cadence), Math.abs(b / 2 - cadence)); return { t, b, d }; })
      .filter(x => x && x.d <= 12).sort((x, y) => x.d - y.d)[0];
    if (!best) { say(`👟 ${cadence} spm — no measured track within ±12 BPM yet`); return; }
    try { const i = queue.indexOf(best.t.id); if (i >= 0) queue.splice(i, 1); queue.unshift(best.t.id); fn('persist')?.(); fn('renderQueue')?.(); } catch {}
    say(`👟 Tempo Sync: next is ${best.t.title} · ${Math.round(best.b)} BPM for your ${cadence} steps/min`);
  }

  /* ---------- 7. Resume long mixes ---------- */
  let resumeMap = load(RKEY, {}), resumeSaved = 0;
  function resumeSave() {
    const c = cur(), a = aud(); if (!cfg.resume || !c || !a || !(a.duration > 600)) return;
    const now = Date.now(); if (now - resumeSaved < 5000) return; resumeSaved = now;
    if (a.currentTime > 30 && a.duration - a.currentTime > 30) resumeMap[c.id] = { t: Math.floor(a.currentTime), at: now }; else delete resumeMap[c.id];
    const keys = Object.keys(resumeMap); if (keys.length > 40) keys.sort((x, y) => resumeMap[x].at - resumeMap[y].at).slice(0, keys.length - 40).forEach(k => delete resumeMap[k]);
    try { localStorage.setItem(RKEY, JSON.stringify(resumeMap)); } catch {}
  }
  function resumeApply() {
    const c = cur(), a = aud(); if (!cfg.resume || !c || !a) return;
    const r = resumeMap[c.id]; if (!r || !(a.duration > 600) || a.currentTime > 2 || r.t > a.duration - 30) return;
    a.currentTime = r.t; say(`⟲ Resumed at ${fmt(r.t)} — say “restart” or hold-spin the cover to move`);
  }

  /* ---------- settings sheet ---------- */
  const OPTS = [
    ['swipe', '⇆', 'Swipe the mini player', '← next · → previous · ↑ opens Now Playing. Hold ▶ to talk.'],
    ['dbl', '♥︎', 'Double-tap the cover to love', 'With a heart burst. Double-tap again to unlove.'],
    ['scratch', '◎', 'Hold & spin to scratch', 'Hold the Now Playing cover, then spin it like a record. One turn = 12 s.'],
    ['flip', '⤓', 'Flip to pause', 'Put the phone face down to pause; pick it up to carry on.', 1],
    ['shake', '🎲', 'Shake to shuffle', 'Three sharp shakes jump to a random song. Off while Tempo Sync runs.', 1],
    ['tempo', '👟', 'Tempo Sync', 'Counts your steps and queues the next track whose measured BPM matches your pace (half/double time counts). Only analysed tracks — never estimated BPM.', 1],
    ['resume', '⟲', 'Resume long mixes', 'Tracks over 10 minutes pick up where you stopped.']
  ];
  function setOpt(k, v) {
    cfg[k] = v; saveCfg();
    if (OPTS.find(o => o[0] === k)?.[4] && v) { askMotion().then(ok => { if (!ok) { say('Motion access was not granted — allow Motion & Orientation for this site'); } else attachMotion(); }); }
    else detachMotion();
    if (!v && k === 'tempo') { cadence = 0; steps = []; }
    D.querySelectorAll(`[data-pk="${k}"]`).forEach(i => { i.checked = !!v; });
  }
  let sheet = null;
  function open() {
    if (!sheet) {
      sheet = D.createElement('div'); sheet.className = 'pk-sheet'; sheet.hidden = true;
      sheet.innerHTML = `<div class="pk-panel" role="dialog" aria-label="Pocket controls"><button class="pk-x" aria-label="Close">✕</button><h2>Pocket <span>controls</span></h2><p>Gestures, voice and motion tricks for your phone. Lock screen now shows ⏮ ⏭ instead of ±10 s.</p>
<div class="pk-big"><button type="button" data-act="deck">✋ Gesture Deck<small>Full-screen, eyes-free pad</small></button><button type="button" data-act="voice">🎙 Voice<small>${SR ? '“play Arijit”, “calmer”, “sleep in 20”' : 'Not supported in this browser'}</small></button></div>
${OPTS.map(([k, i, b, s, m]) => `<label class="pk-opt"><i>${i}</i><div><b>${b}</b><small>${s}${k === 'tempo' ? ' <span class="pk-live"></span>' : ''}${m ? ' · uses motion sensors' : ''}</small></div><input type="checkbox" data-pk="${k}" ${cfg[k] ? 'checked' : ''}></label>`).join('')}</div>`;
      D.body.append(sheet);
      sheet.addEventListener('click', e => {
        if (e.target === sheet || e.target.closest('.pk-x')) return (sheet.hidden = true);
        const b = e.target.closest('[data-act]'); if (!b) return;
        sheet.hidden = true; b.dataset.act === 'deck' ? deck() : voice();
      });
      sheet.addEventListener('change', e => { const k = e.target.dataset?.pk; if (k) { haptic(); setOpt(k, e.target.checked); } });
    }
    sheet.hidden = false;
  }

  /* ---------- quick row inside Now Playing ---------- */
  function addRow() {
    const host = D.querySelector('.expanded-actions'); if (!host || D.querySelector('.pk-row')) return;
    const row = D.createElement('div'); row.className = 'pk-row';
    row.innerHTML = `<button type="button" data-q="voice" aria-label="Voice command">◎ Voice</button><button type="button" data-q="deck" aria-label="Open Gesture Deck">▢ Deck</button><button type="button" data-q="tempo" aria-label="Toggle Tempo Sync">♩︎ Tempo</button><button type="button" data-q="more" aria-label="More pocket controls">⋯ Pocket</button>`;
    host.after(row);
    const sync = () => row.querySelector('[data-q="tempo"]').classList.toggle('on', !!cfg.tempo);
    row.addEventListener('click', e => { const q = e.target.closest('[data-q]')?.dataset.q; if (!q) return; haptic(); if (q === 'voice') voice(); else if (q === 'deck') deck(); else if (q === 'tempo') { setOpt('tempo', !cfg.tempo); say(cfg.tempo ? '👟 Tempo Sync on — start walking or running' : 'Tempo Sync off'); sync(); } else open(); });
    sync();
  }

  /* ---------- wire up ---------- */
  function init() {
    media(); bindPlayer(); bindArt(); addRow();
    const a = aud();
    if (a) {
      a.addEventListener('loadedmetadata', () => { media(); position(true); resumeApply(); });
      a.addEventListener('play', () => { media(); position(true); paintDeck(); });
      a.addEventListener('pause', () => { position(true); paintDeck(); });
      a.addEventListener('ratechange', () => position(true));
      a.addEventListener('timeupdate', () => { position(false); resumeSave(); tempoPick(); });
      a.addEventListener('ended', () => { const c = cur(); if (c && resumeMap[c.id]) { delete resumeMap[c.id]; try { localStorage.setItem(RKEY, JSON.stringify(resumeMap)); } catch {} } });
    }
    // Other modules (mobile.js) register seek handlers at load; re-assert ours after them.
    setTimeout(media, 1500);
    try { W.AfterhoursHub?.register?.({ id: 'pocket', label: 'Pocket controls', icon: '✋', hint: 'Gestures, voice & motion', order: 6, open }); } catch {}
    D.addEventListener('keydown', e => { if (e.key === 'Escape') { closeDeck(); if (sheet) sheet.hidden = true; } });
  }
  if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', init); else init();

  W.AfterhoursPocket = { open, deck, closeDeck, voice, command, haptic, media, cfg: () => ({ ...cfg }) };
})();
