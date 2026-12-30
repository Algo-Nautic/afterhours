'use strict';
// Optional native iPhone bridge. Safari/PWA has NO bridge, listeners, or timers.
// The iPhone wrapper evaluates snapshot/command only after paired WatchConnectivity
// requests and explicit consent. Never serialize a track or vault object wholesale.
(function (G) {
  const finite = n => typeof n === 'number' && Number.isFinite(n);
  const label = (v, max = 100) => typeof v === 'string' ? Array.from(v).slice(0, max).join('') : '';
  const describe = (t, index, available) => ({
    title: label(t?.title) || 'Unavailable track',
    artist: label(t?.artist),
    art: Number.isSafeInteger(t?.art) && t.art >= 0 ? t.art % 5 : 0,
    ...(index == null ? {} : { index, available: !!available })
  });
  // Validate against the current authoritative state, not a watch's stale copy.
  function validate(c, s) {
    if (!c || typeof c !== 'object' || c.epoch !== s.epoch) return 'Player reloaded. Refresh.';
    if (s.locked) return 'Unlock Afterhours on the iPhone.';
    if (c.session !== s.session) return 'Track changed. Refresh.';
    switch (c.action) {
      case 'play': return s.phase === 'paused' || s.phase === 'ended' ? '' : 'Track is not paused.';
      case 'pause': return ['playing','buffering','loading','seeking'].includes(s.phase) ? '' : 'Track is not playing.';
      case 'next': case 'previous': return s.track ? '' : 'Choose a song on the iPhone first.';
      case 'favorite': return s.track && typeof c.favorite === 'boolean' ? '' : 'Choose a song first.';
      case 'seek': return s.track && s.phase !== 'loading' && finite(c.at) && c.at >= 0 && s.duration > 0 && c.at <= s.duration ? '' : 'Invalid seek position.';
      case 'queueRemove': case 'queueMoveUp':
        if (c.queueRevision !== s.queueRevision) return 'Queue changed. Refresh.';
        if (!Number.isInteger(c.index) || !s.queue.some(x => x.index === c.index)) return 'Invalid queue position.';
        if (c.action === 'queueMoveUp' && c.index === 0) return 'Already first in queue.';
        return '';
      default: return 'Unsupported control.';
    }
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = { validate, describe };
  if (typeof window === 'undefined' || !G.__afterhoursWatchHost || G.AfterhoursWatch) return;
  const epoch = G.crypto.randomUUID();
  let lastQueue = null, queueRevision = 0;
  function snapshot() {
    const P = G.AfterhoursPlayer, Q = G.AfterhoursQueue;
    const locked = !!document.getElementById('vaultDialog')?.open || !P || !Q;
    const p = P?.state?.() || {};
    const ids = locked ? [] : queue;
    const signature = JSON.stringify(ids);
    if (signature !== lastQueue) { lastQueue = signature; queueRevision++; }
    const t = locked ? null : current || loadingTrack || null;
    return {
      epoch, session: Number.isSafeInteger(p.session) ? p.session : 0, locked,
      phase: locked || !t ? 'idle' : p.phase,
      at: !locked && current && finite(p.at) ? Math.max(0, p.at) : 0,
      duration: !locked && current && finite(p.duration) ? Math.max(0, p.duration) : 0,
      track: t ? { ...describe(t), favorite: favorites.has(t.id) } : null,
      queueRevision, queueCount: ids.length,
      queue: ids.slice(0, 25).map((id, index) => {
        const t = trackBy(id); return describe(t, index, can(t));
      })
    };
  }
  function command(c) {
    const before = snapshot(), error = validate(c, before);
    if (error) return { ok: false, message: error, state: before };
    const P = G.AfterhoursPlayer, Q = G.AfterhoursQueue;
    switch (c.action) {
      case 'play': P.resume(); break;
      case 'pause': P.pause(); break;
      case 'next': P.next(); break;
      case 'previous': P.previous(); break;
      case 'seek':
        if (!P.seek(c.at, { only: current?.id })) return { ok: false, message: 'Seek unavailable.', state: snapshot() };
        break;
      case 'favorite': {
        const t = current || loadingTrack;
        if (t && favorites.has(t.id) !== c.favorite) fav(t);
        break;
      }
      case 'queueRemove': Q.removeAt(c.index); break;
      case 'queueMoveUp': Q.move(c.index, c.index - 1); break;
    }
    // Accepted means sent to the existing player, NOT that audio started. The next
    // poll confirms actual phase (remote resume can be rejected by iOS autoplay).
    return { ok: true, message: 'Sent to player.', state: snapshot() };
  }
  G.AfterhoursWatch = Object.freeze({ snapshot, command });
})(typeof window === 'undefined' ? globalThis : window);
