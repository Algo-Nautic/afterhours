'use strict';
const assert = require('node:assert/strict');
const { smartOverlap, smartEnvelope, sameAlbum } = require('../playback.js');
const { measuredTone, measuredTrim } = require('../foresight.js');
const { hourAffinity, affinityScore, queueAnchor } = require('../dj.js');
const real = (overrides = {}) => ({ bpm: 120, energy: .5, keyConfident: true, camelot: '8A', ...overrides });
assert.equal(smartOverlap(real(), real()), 4, '8-beat match at 120 BPM');
assert.equal(smartOverlap(real(), real({ bpm: 60 })), 4, 'half-time interpretation');
assert.equal(smartOverlap(real(), real({ camelot: '9A', energy: .8 })), 2, 'neighbor key with energy jump shortens the blend');
assert.equal(smartOverlap(real(), real({ camelot: '8B' }), 1), 1, 'relative major/minor and max duration');
assert.equal(smartOverlap(real({ camelot: '12A' }), real({ camelot: '1A' })), 4, 'Camelot wraps across zero');
for (const b of [null, {}, real({ estimated: true }), real({ bpm: 0 }), real({ bpm: 160 }), real({ energy: 1 }), real({ camelot: '3A' }), real({ keyConfident: false })])
  assert.equal(smartOverlap(real(), b), 0, 'no speculative or incompatible crossfade');
assert.equal(smartOverlap(real(), real(), 0), 0);
for (let i = 0; i <= 100; i++) {
  const e = smartEnvelope(i / 100);
  assert.ok(e.in >= 0 && e.out >= 0 && e.in + e.out <= 1, 'correlated sources never exceed amplitude budget');
}
assert.equal(sameAlbum({ album: 'A', artist: 'X' }, { album: 'A', artist: 'X' }, false), true);
assert.equal(sameAlbum({ album: 'A', artist: 'X' }, { album: 'A', artist: 'Y' }, false), false);
assert.equal(sameAlbum({ album: 'A', albumArtist: 'X', artist: 'Y' }, { album: 'A', albumArtist: 'X', artist: 'Z' }, false), true);
assert.equal(sameAlbum({ album: 'A', artist: 'X' }, { album: 'A', artist: 'X' }, true), false);
for (const f of [null, {}, { brightness: NaN }, { brightness: 1.1 }, { estimated: true, brightness: .9 }])
  assert.equal(measuredTone(f), null);
assert.deepEqual(measuredTone({ brightness: 0 }), { low: -3, high: 0 });
assert.deepEqual(measuredTone({ brightness: .5 }), { low: 0, high: 0 });
assert.deepEqual(measuredTone({ brightness: 1 }), { low: 0, high: -3 });
assert.equal(measuredTrim({ energy: 0 }), 1);
for (let i = 0; i <= 100; i++) for (const n of Object.values(measuredTone({ brightness: i / 100 }))) assert.ok(n <= 0 && n >= -3);
const now = 2e12;
const ev = (trackKey, localHour, completed, daysAgo = 0) => ({ trackKey, localHour, completed, earlySkip: !completed, startedAt: now - daysAgo * 864e5 });
const affinity = hourAffinity([
  ...Array.from({ length: 6 }, () => ev('liked', 23, true)),
  ...Array.from({ length: 6 }, () => ev('skipped', 0, false)),
  ev('unrelated', 11, true), ev('old', 0, true, 120), ev('new', 0, true),
  { ...ev('future', 0, true), startedAt: now + 1000 },
  { ...ev('uncertain', 0, true), completed: false }
], 0, now);
assert.ok(affinityScore(affinity, 'liked') > .5, 'time-of-day affinity crosses midnight');
assert.ok(affinityScore(affinity, 'skipped') < -.5, 'skips lower the same hour affinity');
assert.ok(affinityScore(affinity, 'old') < affinityScore(affinity, 'new'), 'old history decays');
for (const k of ['unrelated', 'future', 'uncertain', 'unknown']) assert.equal(affinityScore(affinity, k), 0);
const cur = { id: 'current' }, lookup = id => ({ id, missing: id === 'missing' });
assert.equal(queueAnchor(['first', 'last', 'missing'], lookup, cur).id, 'last');
assert.equal(queueAnchor(['missing'], lookup, cur), cur);
assert.equal(queueAnchor([], lookup, cur), cur);
console.log('audio intelligence: safe fade, tone, time affinity and queue anchor checks passed');

// Simulate the Web Audio graph to catch parallel edges and involuntary taps
// (mocked graph; real-device audio still needs browser and headphone checks).
const fs = require('node:fs');
const vm = require('node:vm');
function setupSonic(userAgent, live) {
  class Param {
    value = 0;
    cancelScheduledValues() {}
    setValueAtTime(v) { this.value = v; }
    setTargetAtTime(v) { this.value = v; }
  }
  class Node {
    edges = new Set();
    gain = new Param();
    frequency = new Param();
    frequencyBinCount = 1024;
    connect(node) { this.edges.add(node); }
    disconnect(node) { if (node) this.edges.delete(node); else this.edges.clear(); }
  }
  const contexts = [];
  class Context {
    currentTime = 0;
    state = 'running';
    destination = new Node();
    filters = [];
    constructor() { contexts.push(this); }
    createMediaElementSource() { return new Node(); }
    createAnalyser() { return new Node(); }
    createBiquadFilter() { const f = new Node(); this.filters.push(f); return f; }
    resume() { return Promise.resolve(); }
  }
  const window = { AudioContext: Context };
  const settings = new Map([['afterhours:sonic-live', JSON.stringify(live)]]);
  vm.runInNewContext(fs.readFileSync(require.resolve('../sonic.js'), 'utf8'), {
    window, document: { readyState: 'loading', addEventListener() {}, getElementById(id) { return id === 'audio' ? { paused: true } : null; } },
    navigator: { userAgent, platform: '', maxTouchPoints: 0 },
    localStorage: { getItem(k) { return settings.get(k) ?? null; }, setItem(k,v) { settings.set(k,v); } },
    tracks: [], setTimeout() {}, console
  });
  return { api: window.AfterhoursSonic, contexts, Node };
}
const desktop = setupSonic('Chrome', true);
assert.equal(desktop.api.setAdaptiveTone({ low: -3, high: 0 }), false, 'tone never opens its own tap');
assert.equal(desktop.contexts.length, 0);
const graph = desktop.api.graph(), ctx = desktop.contexts[0];
const effect = new desktop.Node(), output = new desktop.Node();
effect.connect(output);
desktop.api.setInsert(effect, output);
assert.ok(output.edges.has(ctx.destination));
assert.ok(desktop.api.setAdaptiveTone({ low: -3, high: 2 }, true));
const [low, high] = ctx.filters;
assert.equal(low.gain.value, -3);
assert.equal(high.gain.value, 0, 'invalid positive gain is not allowed');
assert.equal(output.edges.size, 1);
assert.ok(output.edges.has(low), 'effect output is rerouted, not doubled');
assert.ok(low.edges.has(high) && high.edges.has(ctx.destination));
desktop.api.setInsert(null, null);
assert.ok(graph.analyser.edges.has(low));
assert.equal(graph.analyser.edges.size, 1);
assert.equal(output.edges.size, 0, 'old effect disconnects');
desktop.api.setLive(false);
assert.equal(low.gain.value, 0, 'turning analysis off removes attenuation');
assert.equal(desktop.api.setAdaptiveTone({ low: -3, high: 0 }), false);
const ios = setupSonic('iPhone', true);
assert.equal(ios.api.graph(true), null, 'iPhone does not enable Web Audio routing');
assert.equal(ios.api.setAdaptiveTone({ low: -3, high: 0 }), false);
assert.equal(ios.contexts.length, 0);
console.log('audio intelligence: modeled Web Audio graph safety checks passed');
