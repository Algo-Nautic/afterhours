'use strict';
// playlog.js — the flight recorder for playback, and the alarm for songs that jump back by themselves (Claude-owned).
// Keeps the last few hundred player events in memory: position, expected position, buffer, source, who asked for a seek and
// whether you touched something. Nothing is sent anywhere. Addresses, tokens and lyrics are never recorded; songs appear by
// their library id. When a song goes back without anyone asking, the events around it are kept on this device
// (Settings → Playback → Diagnostics) so the cause can be found later.
(root => {
  const STEP = .35; // seconds: smaller steps are clock rounding
  const looped = s => /^passages\.js:/.test(s.by || '');
  // Decides whether a move of the clock was wanted. Pure, so it can be tested without a player.
  function detector() {
    let last = null, asked = null;
    return {
      // Something moved the position on purpose: { to, user, why }
      seek(s) {
        const same = asked && Math.abs(asked.to - s.to) < 1;
        asked = same && asked.user ? { ...s, user: true } : same && looped(asked) ? { ...s, by: asked.by } : s; // the app repeating your seek is still yours
      },
      // { track, pos, t (ms), playing, rate, duration, session }. Returns a report when the song went back by itself.
      see(n) {
        const l = last, s = asked; last = n; asked = null; if (!l || !n.track || l.track !== n.track) return null;
        const back = l.pos - n.pos; if (!(back > STEP)) return null;
        if (s?.user) return null;                                                          // you asked for it
        if (s && looped(s) && Math.abs(n.pos - s.to) < 1) return null;                     // the A–B loop you set goes back to A, and only there
        if (l.duration && l.pos > l.duration - 1.5 && n.pos < 1.5) return null;            // repeat: the song ended and starts again
        if (l.session !== n.session && n.user) return null;                                // you started the same song again
        return { track: n.track, from: +l.pos.toFixed(2), to: +n.pos.toFixed(2), back: +back.toFixed(2), expected: +(l.pos + (l.playing ? (n.t - l.t) / 1000 * (l.rate || 1) : 0)).toFixed(2), seek: s ? { to: s.to, by: s.by } : null, sameSource: l.source === n.source };
      },
      reset() { last = asked = null; }
    };
  }
  if (typeof module !== 'undefined') { module.exports = { detector }; return; }
  const D = document, a = D.getElementById('audio'); if (!a || root.AfterhoursPlaylog) return;
  const MAX = 500, KEY = 'afterhours:rewinds-v1', log = [], page = Math.random().toString(36).slice(2, 7), det = detector();
  const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch { return []; } };
  const g = f => { try { return f(); } catch { return null; } };
  const track = () => g(() => current?.id) || null, session = () => g(() => playRequest) ?? 0;
  const src = () => { const s = a.currentSrc || a.src || ''; if (!s) return 'none'; if (root.AfterhoursBackground?.state?.().silent) return 'silence'; const m = /__vault_audio__\/([a-f0-9]{8})/.exec(s); return m ? 'stream ' + m[1] : s.startsWith('blob:') ? 'memory ' + s.slice(-6) : 'file'; };
  const ranges = r => g(() => { const o = []; for (let i = 0; i < r.length; i++) o.push(r.start(i).toFixed(1) + '-' + r.end(i).toFixed(1)); return o.join(' '); }) || '';
  let touched = -1e9; const touch = e => { if (e.isTrusted) touched = performance.now(); };
  for (const e of ['pointerdown', 'pointermove', 'pointerup', 'keydown', 'input']) addEventListener(e, touch, { capture: true, passive: true });
  const user = () => performance.now() - touched < 1500;
  function add(event, data) {
    const e = { t: Math.round(performance.now()), event, track: track(), session: session(), at: +a.currentTime.toFixed(2), source: src(), ready: a.readyState, net: a.networkState, ...(a.paused ? { paused: 1 } : {}), ...(a.muted ? { muted: 1 } : {}), ...(D.hidden ? { hidden: 1 } : {}), ...data };
    log.push(e); if (log.length > MAX) log.splice(0, 50); return e;
  }
  // Every write to audio.currentTime passes here first, with the file and line that made it.
  const native = Object.getOwnPropertyDescriptor(a, 'currentTime') || Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'currentTime');
  // background.js passes other modules' seeks on, so look past it for who really asked.
  const caller = () => { const l = (Error().stack || '').split('\n').filter(x => /https?:/.test(x) && !/playlog\.js/.test(x)), x = l.find(y => !/(background|player)\.js/.test(y)) || l[0] || ''; return /([\w-]+\.js)[^:]*:(\d+)/.exec(x)?.slice(1, 3).join(':') || 'page'; };
  let system = 0; // seeks from the lock screen or headphones count as yours
  // A wanted move of the clock. background.js also calls this for seeks that it answers without the player.
  function asked(v) { const by = caller(), mine = user() || performance.now() - system < 1500; det.seek({ to: +v, user: mine, by }); add('seek', { to: +(+v).toFixed(2), by, ...(mine ? { user: 1 } : {}) }); }
  g(() => Object.defineProperty(a, 'currentTime', { configurable: true, get() { return native.get.call(a); }, set(v) { asked(v); native.set.call(a, v); } }));
  const ms = navigator.mediaSession; if (ms?.setActionHandler) { const set = ms.setActionHandler.bind(ms); ms.setActionHandler = (x, h) => set(x, typeof h === 'function' ? d => { system = performance.now(); add('remote ' + x); return h(d); } : h); }
  let shown = 0;
  function look() {
    if (a.seeking || a.readyState < 1 || src() === 'silence') return;
    const r = det.see({ track: track(), pos: a.currentTime, t: performance.now(), playing: !a.paused, rate: a.playbackRate, duration: a.duration, session: session(), source: src(), user: user() || performance.now() - system < 1500 });
    if (!r) return; add('UNWANTED REWIND', r); shown++;
    const all = read(); all.push({ when: new Date().toISOString(), page, ...r, events: log.slice(-60) }); try { localStorage.setItem(KEY, JSON.stringify(all.slice(-8))); } catch {}
    dispatchEvent(new CustomEvent('afterhours:rewind', { detail: r }));
  }
  for (const e of ['loadstart', 'loadedmetadata', 'emptied', 'play', 'playing', 'pause', 'waiting', 'stalled', 'seeking', 'seeked', 'ended', 'ratechange', 'error']) a.addEventListener(e, () => { add(e, e === 'waiting' || e === 'error' || e === 'seeked' ? { buffered: ranges(a.buffered), seekable: ranges(a.seekable), ...(a.error ? { code: a.error.code } : {}) } : undefined); if (e === 'playing' || e === 'seeked') look(); });
  a.addEventListener('timeupdate', look);
  for (const e of ['visibilitychange', 'freeze', 'resume']) D.addEventListener(e, () => add(e)); for (const e of ['online', 'offline', 'pagehide', 'pageshow']) addEventListener(e, () => add(e));
  // The service worker reports the byte ranges the player asked for.
  navigator.serviceWorker?.addEventListener('message', e => { const d = e.data || {}; if (d.type === 'vault-stream-log') add('bytes', { stream: String(d.id).slice(0, 8), range: d.range, status: d.status, ...(d.recovered ? { recovered: 1 } : {}) }); });
  root.AfterhoursPlaylog = Object.freeze({ asked, log: () => log.slice(), rewinds: read, count: () => shown, clear() { try { localStorage.removeItem(KEY); } catch {} }, player: page,
    text: (n = 60) => log.slice(-n).map(({ t, event, track, ...x }) => (t / 1000).toFixed(2) + ' ' + event + ' ' + JSON.stringify(x)).join('\n') });
})(typeof window === 'undefined' ? globalThis : window);
