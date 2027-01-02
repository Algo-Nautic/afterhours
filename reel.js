'use strict';
// reel.js: one swipe for every full-screen feed (pep-feed.js, flow/feed.js). The strip follows the finger, leaves with the speed of the
// finger and comes to rest on a spring that runs outside the page's own thread. It can be caught again at any moment, so no swipe is lost.
// The strip's place is always told from the screen that is current: 0 is at rest, a height up or down is the one before or after.
(function (G) {
 const PACE = .023, NEAR = .02, CAP = 4; // the spring's pace per ms; close enough to call it there; the fastest finger we believe, px per ms
 // Pure. Past the end the strip follows less and less.
 const resist = (y, h) => Math.sign(y) * h * .42 * (1 - 1 / (Math.abs(y) / h * 1.3 + 1));
 // Pure. Where a let-go strip goes: y its place, dy what this finger moved, v its speed (up is negative), h the height. 1 is the next, -1 the one before.
 function decide(y, dy, v, h) {
  if (Math.abs(dy) < 16) v = 0; if (Math.abs(v) > .3) { if (Math.sign(v) !== Math.sign(dy) || Math.sign(y) === -Math.sign(v) && Math.abs(y) > h * .5) return 0; return v < 0 ? 1 : -1; }
  return Math.abs(y) > h * .2 && Math.sign(y) === Math.sign(dy) ? (y < 0 ? 1 : -1) : 0;
 }
 // Pure. A spring without bounce from y, already moving at v, to 0.
 function spring(y, v, h) {
  const most = Math.abs(y) * PACE * .9; v = Math.sign(v) === -Math.sign(y) ? Math.sign(v) * Math.min(most, Math.abs(v)) : Math.max(-CAP, Math.min(CAP, v)); const b = v + PACE * y, at = t => (y + b * t) * Math.exp(-PACE * t), speed = t => (b - PACE * (y + b * t)) * Math.exp(-PACE * t);
  const until = d => { let t = 0; while (t < 900 && (Math.abs(at(t)) > d || Math.abs(speed(t)) > d / 40)) t += 8; return t; }; return { at, speed, near: until(h * NEAR), end: until(.4) };
 }
 // Pure. Speed of the last moments of a finger: points are [time, place]. One that rested before it left has none.
 function speedOf(l, now) { const z = l.at(-1)?.[0], a = l.filter(p => z - p[0] <= 110); if (a.length < 2 || now - z > 90) return 0; const t = a.at(-1)[0] - a[0][0]; return t > 0 ? Math.max(-CAP, Math.min(CAP, (a.at(-1)[1] - a[0][1]) / t)) : 0; }
 // A wheel or trackpad: one turn for one push, however long it rolls on, and another for a new push or a mouse's next notch.
 function wheel() {
  let last = -1e9, turned = -1e9, sum = 0, low = 0, was = 0, lock = false;
  return (d, t, taken, lines) => { const a = Math.abs(d), notch = lines || a >= 100 && a === was && t - turned > 180; was = a; if (t - last > 160) { lock = false; sum = 0; } last = t; if (taken) { lock = true; low = a; turned = t; return 0; } if (!a) return 0;
   if (lock) { if (t - turned < 240 && !(notch && t - turned > 180)) { low = a; return 0; } if (!notch && a <= low * 2 + 12) { low = Math.min(low, a); return 0; } lock = false; sum = 0; }
   sum = Math.sign(sum) === -Math.sign(d) ? d : sum + d; if (Math.abs(sum) < (lines ? 1 : 24)) return 0; const to = Math.sign(sum); sum = 0; lock = true; turned = t; low = a; return to; };
 }
 // The part under the finger that can itself still scroll that way (a long lesson) goes first.
 function scroller(t, root, up) { for (let e = t; e && e !== root && e.nodeType === 1; e = e.parentElement) { const over = e.scrollHeight - e.clientHeight; if (over > 1 && (up ? e.scrollTop < over - 1 : e.scrollTop > 0) && /auto|scroll/.test(getComputedStyle(e).overflowY)) return e; } return null; }

 // root hears the fingers, strip moves. size() its height; can(d) is there one; turn(d) make it the current one, now; arrived() it is there:
 // time for slow work; skip(target) not from here; drag(part) how far it is pulled; mouse: pull with a mouse too; calm() no motion.
 function reel({ root, strip, size, can, turn, arrived = () => {}, skip = () => false, drag = () => {}, calm = () => false, mouse = false }) {
  let y = 0, run = null, due = false, timer = 0, g = null, hushed = 0, block = false; const roll = wheel();
  const put = v => { y = v; strip.style.transform = v ? `translate3d(0,${v}px,0)` : ''; };
  const there = () => { clearTimeout(timer); if (due) { due = false; arrived(); } };
  const halt = () => { if (!run) return [y, 0]; const t = Math.min(run.s.end, run.a.currentTime ?? performance.now() - run.from), r = [run.s.at(t), run.s.speed(t)]; run.a.cancel(); run = null; return r; };
  function rest(v) { // from y, at speed v, to 0
   if (calm() || Math.abs(y) < .5) { put(0); return there(); } const s = spring(y, v, size()), f = []; for (let t = 0; t < s.end; t += 8) f.push({ transform: `translate3d(0,${s.at(t).toFixed(2)}px,0)` }); f.push({ transform: 'translate3d(0,0,0)' }); put(0);
   const a = strip.animate(f, { duration: s.end, easing: 'linear' }), me = run = { a, s, from: performance.now() }; a.onfinish = () => { if (run === me) { run = null; there(); } }; clearTimeout(timer); if (due) timer = setTimeout(there, s.near);
  }
  function leap(d, v) { const h = size(); due = true; y = Math.max(-h, Math.min(h, y + d * h)); turn(d); rest(v); }
  const go = d => { if (!can(d)) return false; if (g?.on) g = null; drag(0); const [at, v] = halt(); y = at; leap(d, Math.abs(v) > 1 && Math.sign(v) === -d ? v : -d * size() * PACE * .4); return true; };
  const still = () => { halt(); put(0); g = null; drag(0); clearTimeout(timer); due = false; };

  const begin = (id, x, top, t, target) => { g = { id, x, top, at: t, target, flying: !!run && Math.abs(run.s.at(run.a.currentTime ?? 0)) > 6, on: false, l: [[t, top]] }; };
  // Returns true while the finger is ours.
  function move(x, top, t, free = true) {
   if (!g) return false; if (!g.on) { const dx = x - g.x, dy = top - g.top; if (Math.hypot(dx, dy) < 3) return false; if (!free || Math.abs(dx) > Math.abs(dy) || scroller(g.target, root, dy < 0)) { g = null; return false; } const [now] = halt(); there(); g.on = true; g.from = now; g.base = g.top + Math.sign(dy) * Math.min(8, Math.abs(dy)); put(now); }
   g.l.push([t, top]); if (g.l.length > 24) g.l.shift(); const h = size(); let to = g.from + top - g.base; if (to < 0 && !can(1) || to > 0 && !can(-1)) to = resist(to, h); put(Math.max(-h, Math.min(h, to))); drag(y / h); return true;
  }
  function end(t, lost) { const p = g; g = null; if (!p) return; if (!p.on) { if (p.flying) hushed = performance.now() + 400; return; } drag(0); const v = lost ? 0 : speedOf(p.l, t), d = lost ? 0 : decide(y, p.l.at(-1)[1] - p.base, v, size()); d && can(d) ? leap(d, v) : rest(v); return true; }

  const opt = { passive: false }, mine = (e, id = g?.id) => [...e.changedTouches].find(q => q.identifier === id);
  root.addEventListener('touchstart', e => { if (e.touches.length > 1) { if (g) end(e.timeStamp, true); return; } block = false; const q = e.changedTouches[0]; if (!skip(e.target)) begin(q.identifier, q.clientX, q.clientY, e.timeStamp, e.target); }, { passive: true });
  root.addEventListener('touchmove', e => { const q = g && mine(e); if (q && move(q.clientX, q.clientY, e.timeStamp, e.cancelable || g.on) && e.cancelable) e.preventDefault(); }, opt);
  root.addEventListener('touchend', e => { if (g && mine(e)) end(e.timeStamp); }); root.addEventListener('touchcancel', e => { if (g && mine(e)) end(e.timeStamp, true); });
  if (mouse) {
   root.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse' || e.button || skip(e.target) || e.target.closest('button,a')) return; block = false; begin('mouse', e.clientX, e.clientY, e.timeStamp, e.target); });
   root.addEventListener('pointermove', e => { if (g?.id !== 'mouse' || e.pointerType !== 'mouse') return; const was = g.on; if (move(e.clientX, e.clientY, e.timeStamp) && !was) { block = true; try { root.setPointerCapture(e.pointerId); } catch {} } });
   for (const k of ['pointerup', 'pointercancel']) root.addEventListener(k, e => { if (g?.id === 'mouse') end(e.timeStamp, k !== 'pointerup'); });
  }
  // A tap that only caught a moving strip, or the end of a pull with the mouse, presses nothing.
  root.addEventListener('click', e => { if ((block || performance.now() < hushed) && !e.target.closest('button,a,input')) { e.stopPropagation(); e.preventDefault(); } block = false; }, true);
  root.addEventListener('wheel', e => { if (skip(e.target) || e.ctrlKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return; const taken = !!scroller(e.target, root, e.deltaY > 0), d = roll(e.deltaY, e.timeStamp, taken, e.deltaMode !== 0); if (!taken) e.preventDefault(); if (d) go(d); }, opt);
  return { go, still, moving: () => !!run || due, held: () => !!g?.on };
 }
 G.AfterhoursReel = Object.freeze({ reel, resist, decide, spring, speedOf, wheel }); if (typeof module !== 'undefined' && module.exports) module.exports = G.AfterhoursReel;
})(typeof window === 'undefined' ? globalThis : window);
