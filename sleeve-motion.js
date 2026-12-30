'use strict';
// Visual-only motion. Never enables audio analysis or changes the audio graph.
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.AfterhoursSleeveMotion = api;
})(typeof window === 'undefined' ? globalThis : window, function () {
  const unit = x => Number.isFinite(x) ? Math.max(0, Math.min(1, x)) : 0;
  function allowed(s) {
    return !!(s.playing && s.visible && s.vivid && !s.reduced && !s.saveData && (s.live || s.measured));
  }
  function sample({ live, measured, frame, traits, time, mobile }) {
    if (!live && !measured) return { scale: 1, brightness: 1 };
    let beat, energy;
    if (live && frame) {
      beat = unit(frame.beatPulse); energy = unit(frame.bass);
    } else {
      const bpm = Number(traits?.bpm);
      if (!Number.isFinite(bpm) || bpm <= 0 || !Number.isFinite(time)) return { scale: 1, brightness: 1 };
      const phase = ((time * bpm / 60) % 1 + 1) % 1;
      beat = Math.exp(-phase * 5); energy = unit(traits?.energy);
    }
    const strength = unit(beat * (0.35 + 0.65 * energy));
    return { scale: 1 + strength * (mobile ? 0.013 : 0.034), brightness: 1 + strength * (mobile ? 0.05 : 0.12) };
  }
  function ease(previous, next, dt) {
    const p = 1 - Math.exp(-Math.max(0, Math.min(120, dt)) / 95);
    return { scale: previous.scale + (next.scale - previous.scale) * p,
      brightness: previous.brightness + (next.brightness - previous.brightness) * p };
  }
  return { allowed, sample, ease };
});
