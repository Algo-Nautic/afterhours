'use strict';
// playback.js — the playback service around app.js's single #audio element (Claude-owned).
//  • Sessions: every play gets a correlation id; start time, source, rebuffering and errors are measured, never estimated.
//  • Availability: where a song can play from right now (memory, this device, your library), so nothing fails slowly offline.
//  • Transitions (computers): a second player carries the end of a song while #audio moves to the next one, for gapless
//    changes or a 0–12 s crossfade. #audio itself is never replaced, so every other module keeps working.
//  • Tabs: starting a song in one tab pauses the others.
// iPhone/iPad keep background.js's single-player path: iOS ignores volume changes and stops a page with two players.
(() => {
  if (window.AfterhoursPlayback) return;
  const W = window, D = document, a = D.getElementById('audio'); if (!a) return;
  const V = () => W.AfterhoursVault, IOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const cur = () => { try { return current; } catch { return null; } }, cfgGet = () => { try { return settings; } catch { return {}; } };
  const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  const now = () => performance.now(), clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  // ---------- structured log ----------
  const log = [], LOG_MAX = 400; let cid = null, seq = 0;
  const note = (event, data = {}) => { log.push({ at: new Date().toISOString(), cid, event, ...data }); if (log.length > LOG_MAX) log.shift(); };

  // ---------- availability ----------
  const isStream = () => /__vault_audio__\//.test(a.currentSrc || a.src || '');
  function availability(t) {
    if (!t || t.missing || !(t.src || t.blob || t.vault)) return { state: 'unavailable', instant: false, offline: false };
    if (t.blob) return { state: 'device', instant: true, offline: true };
    if (!t.vault) return { state: t.demo ? 'device' : 'server', instant: false, offline: !!t.demo };
    if (V()?.heldNow?.(t.vault)) return { state: 'memory', instant: true, offline: true };
    const c = V()?.cached?.(t.vault) || { full: false, parts: 0 };
    if (c.full) return { state: 'device', instant: true, offline: true };
    return { state: V()?.hasHead?.(t.vault, 0) ? 'started' : 'library', instant: !!V()?.hasHead?.(t.vault, 0), offline: false };
  }
  const blocked = t => (globalThis.AfterhoursNetwork?.offline() ?? navigator.onLine === false) && !!t && !availability(t).offline && t.id !== cur()?.id;

  // ---------- sessions and measurements ----------
  const MK = 'afterhours:playback-metrics-v1';
  const m = Object.assign({ starts: [], gaps: [], rebuffers: 0, rebufferMs: 0, failures: 0, plays: 0 }, read(MK, {}));
  let saveT = 0; const saveM = () => { clearTimeout(saveT); saveT = setTimeout(() => { m.starts = m.starts.slice(-400); m.gaps = m.gaps.slice(-200); write(MK, m); }, 1500); };
  let session = null, stalledAt = 0, lastSound = 0, ending = false;
  addEventListener('afterhours:loadstart', e => {
    let t = null; try { t = trackBy(e.detail.id); } catch {}
    cid = Date.now().toString(36) + '-' + (++seq).toString(36); stalledAt = 0; m.plays++;
    session = { cid, id: e.detail.id, source: availability(t).state, startedAt: Date.now(), ms: null, rebuffers: 0, auto: ending };
    note('play', { id: session.id, source: session.source, auto: ending });
    if (!ending && !switching) stopTail(60);
  });
  addEventListener('afterhours:loaded', e => {
    if (!session || session.id !== e.detail.id || session.ms !== null) return;
    session.ms = Math.round(e.detail.ms); m.starts.push({ s: session.source, ms: session.ms, d: Date.now() }); saveM(); guess(session.ms, session.source); note('sound', { ms: session.ms, source: session.source });
  });
  addEventListener('afterhours:loadfail', () => { m.failures++; saveM(); note('failed', { online: navigator.onLine }); });
  a.addEventListener('waiting', () => { if (session?.ms !== null && session && !a.seeking && !a.paused && !stalledAt) { stalledAt = now(); note('buffering', { at: Math.round(a.currentTime) }); } buffering(); });
  a.addEventListener('playing', () => {
    if (stalledAt && session) { const ms = Math.round(now() - stalledAt); stalledAt = 0; if (ms > 60) { session.rebuffers++; m.rebuffers++; m.rebufferMs += ms; saveM(); note('resumed', { ms }); } }
    if (lastSound) { const gap = Math.max(0, Math.round(now() - lastSound)); lastSound = 0; if (gap < 30000) { m.gaps.push(tailAlive() ? 0 : gap); saveM(); note('transition', { gap: tailAlive() ? 0 : gap }); } }
    buffering(); tabs?.postMessage({ type: 'playing' }); arm();
  });
  a.addEventListener('seeked', () => { buffering(); arm(); });
  a.addEventListener('ended', () => { lastSound = now(); note('ended'); });
  a.addEventListener('error', () => { if (a.getAttribute('src')) note('media-error', { code: a.error?.code }); });
  addEventListener('offline', () => { note('offline'); D.documentElement.classList.add('ah-offline'); }); addEventListener('online', () => { note('online'); D.documentElement.classList.remove('ah-offline'); });
  if ((globalThis.AfterhoursNetwork?.offline() ?? navigator.onLine === false)) D.documentElement.classList.add('ah-offline');
  const pct = (v, p) => { if (!v.length) return null; const s = v.slice().sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.max(0, Math.ceil(p * s.length) - 1))]; };
  const summary = v => ({ n: v.length, p50: pct(v, .5), p95: pct(v, .95), p99: pct(v, .99) });
  function metrics() {
    const by = {}; for (const s of m.starts) (by[s.s] ||= []).push(s.ms);
    return { starts: summary(m.starts.map(s => s.ms)), bySource: Object.fromEntries(Object.entries(by).map(([k, v]) => [k, summary(v)])), gaps: summary(m.gaps), rebuffers: m.rebuffers, rebufferMs: m.rebufferMs, failures: m.failures, plays: m.plays };
  }
  function bufferedAhead() { try { const t = a.currentTime; for (let i = 0; i < a.buffered.length; i++) if (a.buffered.start(i) <= t + .1 && a.buffered.end(i) >= t) return a.buffered.end(i) - t; } catch {} return 0; }
  // A quiet ring on the play button, only when sound has really been held up for a moment.
  let ringT = 0; function buffering() { clearTimeout(ringT); const held = () => !a.paused && !a.ended && a.readyState < 3; if (!held()) { D.documentElement.classList.remove('ah-buffering'); return; } ringT = setTimeout(() => D.documentElement.classList.toggle('ah-buffering', held()), 350); }
  for (const e of ['pause', 'emptied', 'canplay']) a.addEventListener(e, buffering);
  addEventListener('afterhours:loadstart', () => { clearTimeout(ringT); ringT = setTimeout(() => { let l = null; try { l = loadingTrack; } catch {} if (l) D.documentElement.classList.add('ah-buffering'); }, 350); });
  addEventListener('afterhours:loadfail', () => { clearTimeout(ringT); D.documentElement.classList.remove('ah-buffering'); });
  const css = D.createElement('style'); css.textContent = `.ah-buffering #play{position:relative}.ah-buffering #play::after{content:'';position:absolute;inset:-4px;border-radius:50%;border:2px solid transparent;border-top-color:var(--accent,#c3ef87);animation:ahspin .9s linear infinite;pointer-events:none}@keyframes ahspin{to{transform:rotate(1turn)}}@media(prefers-reduced-motion:reduce){.ah-buffering #play::after{animation-duration:3s}}`; D.head.append(css);

  // ---------- volume: one place that glides to a level and applies the fade ----------
  // Other modules keep writing audio.volume (slider, voice ducking); reads return what they wrote.
  const native = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'volume');
  let base = a.volume, level = base, gain = 1, glide = 0;
  // Trim is independent of the slider, ducking and crossfade. Read volume still means the user's base.
  let trim = 1, targetTrim = 1, trimTimer = 0, volumeControl = false;
  const ceiling = () => Math.min(base, clamp(Number.isFinite(cfgGet()?.volume) ? cfgGet().volume : 1, 0, 1));
  const output = () => Math.min(level * trim, ceiling());
  const apply = () => native.set.call(a, clamp(output() * gain, 0, 1));
  function setTrim(value, immediate = false) {
    if (!volumeControl || !Number.isFinite(value)) return false;
    const next = clamp(value, 0, 1);
    if (!immediate && targetTrim === next) return true;
    clearInterval(trimTimer);
    targetTrim = next;
    if (immediate || a.paused || D.hidden) { trim = next; apply(); return true; }
    const from = trim, t0 = now();
    trimTimer = setInterval(() => {
      const k = clamp((now() - t0) / 250, 0, 1);
      trim = from + (next - from) * k;
      apply();
      if (k === 1) clearInterval(trimTimer);
    }, 16);
    return true;
  }
  if (!IOS) try {
    Object.defineProperty(a, 'volume', { configurable: true, get: () => base, set(v) {
      if (!Number.isFinite(+v)) throw new TypeError('volume'); base = clamp(+v, 0, 1); clearInterval(glide);
      // A lower manual setting caps both players immediately, even halfway through a fade.
      if (tail && tail.volume > ceiling()) tail.volume = ceiling();
      if (a.paused || D.hidden) { level = base; apply(); return; }
      apply();
      const from = level, t0 = now(); glide = setInterval(() => { const k = Math.min(1, (now() - t0) / 90); level = from + (base - from) * k; apply(); if (k === 1) clearInterval(glide); }, 15);
    } });
    volumeControl = true;
  } catch {}

  // Play another copy of the current song from here on (karaoke.js), on computers and Android; background.js does it on iPhone.
  // Returns its address. The place is set before the copy has loaded, so a seek made meanwhile wins.
  function swap(blob) {
    const at = a.currentTime, playing = !a.paused && !a.ended, rate = a.playbackRate, url = URL.createObjectURL(blob);
    a.src = url; a.load(); a.playbackRate = rate; a.currentTime = at; if (playing) a.play().catch(() => {}); V()?.closeStream?.(); return url;
  }
  // ---------- gapless and crossfade ----------
  const CK = 'afterhours:crossfade-v1'; let crossfade = clamp(+read(CK, 0) || 0, 0, 12), gapless = !IOS;
  const tail = IOS ? null : new Audio(); let tailURL = null, tailFor = null, timer = 0, sync = 0, fader = 0, switching = false;
  // How long before the end the next song is started: as long as a start takes on this device. That is measured at every change and
  // kept. Before the first change there is only the first Play to go by: all of it for a song in memory, some 40 % for one that had to be read first.
  const LK = 'afterhours:start-lead-v1', LEAD = .35; let known = read(LK, null) !== null, lead = clamp(+read(LK, .045) || .045, .015, LEAD);
  const guess = (ms, from) => { if (!known) lead = clamp(ms / 1000 * (from === 'memory' ? 1 : .4), .045, .3); };
  const learn = took => { if (!(took > 0 && took < 1.5)) return; const up = took + .006 > lead; lead = clamp(lead + (took + .006 - lead) * (!known ? 1 : up ? .6 : .8), .015, LEAD); known = true; write(LK, +lead.toFixed(3)); };
  const tailAlive = () => !!tail && !tail.paused && !tail.ended && tailFor === 'live';
  function stopTail(ms = 0) {
    if (!tail) return; clearInterval(sync); clearInterval(fader); clearTimeout(timer); if (gain !== 1) { gain = 1; apply(); }
    const end = () => { tail.pause(); tail.removeAttribute('src'); tail.load(); if (tailURL) { URL.revokeObjectURL(tailURL); tailURL = null; } };
    const live = tailAlive(); tailFor = null; if (!live || !ms) return end();
    const v = tail.volume, t0 = now(); fader = setInterval(() => { const k = Math.min(1, (now() - t0) / ms); tail.volume = Math.min(ceiling(), v * (1 - k)); if (k === 1) { clearInterval(fader); end(); } }, 10);
  }
  const sleepAtEnd = () => !!(window.AfterhoursStudio?.sleepsHere?.() ?? read('afterhours:sleep-v1', null)?.endTrack);
  const nextUp = () => { try { return upcoming(1)[0] || null; } catch { return null; } };
  const ready = t => !!t && (!t.vault || !!V()?.heldNow?.(t.vault));
  const effects = () => { try { return !!W.AfterhoursSonic?.inserted?.(); } catch { return false; } };
  // Same-album neighbours stay gapless even with crossfade on, so albums mixed as one piece are not smeared.
  const fades = (c, n) => crossfade > 0 && !(c.album && c.album === n.album && !cfgGet().shuffle);
  const overlap = (c, n) => fades(c, n) ? Math.min(crossfade, a.duration / 3) : lead;
  function able() {
    const s = cfgGet(), c = cur(); if (!tail || !gapless || !c || a.paused || a.seeking || a.loop || !Number.isFinite(a.duration) || a.duration < 5 || !s.autoNext || s.repeat || sleepAtEnd() || effects() || W.AfterhoursPassages?.looping()) return null;
    const n = nextUp(); if (!n || !ready(n)) return null; return n;
  }
  const PREP = 3.5;
  function arm() {
    if (!tail || switching) return; clearTimeout(timer); const c = cur(); if (!c || a.paused || !Number.isFinite(a.duration)) return;
    const left = (a.duration - a.currentTime) / (a.playbackRate || 1), n = able(), x = n ? overlap(c, n) : lead;
    if (tailFor === 'live') { timer = setTimeout(arm, 1000); return; }
    if (left > x + PREP) { if (tailFor) stopTail(); timer = setTimeout(arm, clamp((left - x - PREP) * 1000, 40, 15000)); return; }
    if (!n) { timer = setTimeout(arm, 400); return; }
    if (tailFor !== c.id) prepare(c);
    timer = setTimeout(() => (left - x < .06 ? fire(c, x) : arm()), clamp((left - x) * 1000 - (left - x < .06 ? 0 : left - x < .4 ? 30 : 250), 2, 500));
  }
  // The second player runs silently next to the first and is nudged into step before it takes over.
  function prepare(c) {
    stopTail(); const b = c.vault && !W.AfterhoursKaraoke?.state().copy ? V()?.heldNow?.(c.vault) : null, src = b ? (tailURL = URL.createObjectURL(b)) : isStream() ? null : a.currentSrc; if (!src) return;
    tailFor = c.id; tail.src = src; tail.volume = 0; tail.playbackRate = a.playbackRate; tail.preservesPitch = a.preservesPitch;
    tail.addEventListener('loadedmetadata', () => { if (tailFor !== c.id) return; tail.currentTime = a.currentTime + .03; tail.play().catch(() => stopTail()); }, { once: true });
    clearInterval(sync); sync = setInterval(() => {
      if (tailFor !== c.id) return clearInterval(sync); if (a.paused || a.seeking) { stopTail(); return; } if (tail.paused || tail.seeking) return;
      const d = drift(); if (Math.abs(d) > .12) tail.currentTime = a.currentTime + .02; else tail.playbackRate = a.playbackRate * (Math.abs(d) < .003 ? 1 : 1 - clamp(d * 1.5, -.06, .06));
    }, 90);
  }
  const drift = () => tail.currentTime - a.currentTime;
  function fire(c, x) {
    const n = able(); if (!n || cur()?.id !== c.id || tailFor !== c.id || tail.paused || tail.seeking || Math.abs(drift()) > .06) { note('transition-skipped', { ready: !!n, prepared: tailFor === c.id, drift: tailFor === c.id ? +drift().toFixed(3) : null }); if (tailFor === c.id) stopTail(); return; }
    clearInterval(sync); clearTimeout(timer); tail.playbackRate = a.playbackRate; tail.muted = a.muted; const from = output(), fading = fades(c, n); tail.volume = from; tailFor = 'live';
    if (fading) gain = 0; const t0 = now(), started = playRequestNow(); ending = switching = true; let ok = true;
    // The normal end-of-song path runs (statistics, sleep timer, queue, Flow), just early enough for the next song to be sounding in time.
    try { a.dispatchEvent(new Event('ended')); } catch { ok = false; } finally { ending = switching = false; }
    if (!ok || playRequestNow() === started) { gain = 1; apply(); stopTail(); return; }
    apply(); note(fading ? 'crossfade' : 'gapless', { overlap: +x.toFixed(3) });
    // Started sooner than expected: the old song bows out instead of both sounding.
    const begun = () => { if (fading) return; learn((now() - t0) / 1000); const left = tail.duration - tail.currentTime; if (tailFor === 'live' && left > .08) soft = { t: now(), ms: Math.min(left, .2) * 1000 }; }; let soft = null; a.addEventListener('playing', begun, { once: true });
    clearInterval(fader); fader = setInterval(() => {
      if (tailFor !== 'live') return clearInterval(fader);
      const k = clamp((now() - t0) / (x * 1000), 0, 1); tail.muted = a.muted; if (soft) tail.volume = Math.min(ceiling(), from * clamp(1 - (now() - soft.t) / soft.ms, 0, 1));
      if (fading) { const q = k * Math.PI / 2; gain = Math.sin(q); tail.volume = Math.min(ceiling(), from * Math.cos(q)); apply(); }
      if (tail.ended || tail.paused || (fading && k === 1)) { clearInterval(fader); gain = 1; apply(); stopTail(); arm(); }
    }, 20);
  }
  const playRequestNow = () => { try { return playRequest; } catch { return 0; } };
  if (tail) {
    tail.preload = 'auto';
    a.addEventListener('pause', () => { if (switching || a.ended) return; if (tailAlive()) stopTail(40); else if (tailFor) stopTail(); });
    a.addEventListener('seeking', () => { if (!switching && tailFor && !tailAlive()) stopTail(); });
    a.addEventListener('ratechange', arm); addEventListener('afterhours:state', () => { if (!switching) { if (tailFor && !tailAlive()) { const n = able(); if (!n) stopTail(); } } });
  }
  function setCrossfade(s) { crossfade = clamp(Math.round((+s || 0) * 2) / 2, 0, 12); write(CK, crossfade); if (!tailAlive()) { stopTail(); arm(); } note('setting', { crossfade }); return crossfade; }

  // ---------- one tab plays at a time ----------
  let tabs = null; try { tabs = new BroadcastChannel('afterhours-playback'); tabs.onmessage = e => { if (e.data?.type === 'playing' && !a.paused) { note('paused-by-other-tab'); a.pause(); stopTail(); } }; } catch {}

  W.AfterhoursPlayback = Object.freeze({
    setTrim, swap, volumeControl, availability, blocked, metrics, note, instantSwitch: !IOS, supportsCrossfade: !IOS, setCrossfade, crossfade: () => crossfade,
    players: () => (tail ? [tail] : []), session: () => session && { ...session, buffered: bufferedAhead(), stream: isStream() }, log: () => log.slice(),
    transition: () => ({ prepared: tailFor, lead }), resetMetrics() { Object.assign(m, { starts: [], gaps: [], rebuffers: 0, rebufferMs: 0, failures: 0, plays: 0 }); saveM(); },
  });
})();
