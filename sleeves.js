'use strict';
/* Afterhours Sleeves: generative cover art drawn from each track's measured sound.
   Replaces window.art. Honest by construction: unmeasured tracks get a quiet graphite
   sleeve seeded only by the title; measured tracks get a trait-driven editorial sleeve. */
(() => {
  const SONIC = () => window.AfterhoursSonic;
  const CAP = 400, SLICE_MS = 6;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const phone = matchMedia('(max-width: 720px)'); // there the light behind the cover moves (stage.js), not the cover
  const saveData = () => !!navigator.connection?.saveData;
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const hash = s => { let h = 2166136261; s = String(s); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
  const mulberry = a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const skey = t => { try { return SONIC()?.sonicKey ? SONIC().sonicKey(t) : (t?.vault?.requestNumber ? 'req-' + t.vault.requestNumber : t?.requestedNumber ? 'req-' + t.requestedNumber : t?.id); } catch { return t?.id; } };
  const hsl = (h, s, l, a = 1) => `hsla(${((h % 360) + 360) % 360},${clamp(s, 0, 100).toFixed(1)}%,${clamp(l, 0, 100).toFixed(1)}%,${a})`;
  const mixHue = (h, to, k) => { const d = ((to - h + 540) % 360) - 180; return (h + d * k + 360) % 360; };
  const real = t => { try { return !!SONIC()?.isReal(t); } catch { return false; } };
  const feat = t => { try { return SONIC()?.features(t) || null; } catch { return null; } };

  /* ---------- traits, version, style ---------- */
  function traits(t) {
    if (!real(t)) return null;
    const f = feat(t); if (!f) return null;
    return { bpm: +f.bpm || 110, energy: clamp(+f.energy || 0), bright: clamp((+f.brightness || 0) * 1.9), dance: clamp(+f.danceability || 0), val: clamp(+f.valence || 0.5), minor: f.mode === 'minor', hue: SONIC().hue(t) };
  }
  const version = t => { const k = traits(t); return k ? 'r' + [Math.round(k.bpm), Math.round(k.energy * 100), Math.round(k.bright * 100), Math.round(k.dance * 100), Math.round(k.val * 100), k.minor ? 'm' : 'M', Math.round(k.hue)].join('.') : 'p'; };
  const STYLES = ['grooves', 'swiss bars', 'contour lines', 'geometric bloom', 'halftone sun', 'typographic'];
  function styleOf(t) {
    const k = traits(t); if (!k) return 'provisional';
    if (k.minor) return k.energy < 0.7 ? 'contour lines' : 'grooves';
    if (k.energy >= 0.85) return 'geometric bloom';
    if (k.bright >= 0.72) return 'halftone sun';
    if (k.dance >= 0.8) return 'swiss bars';
    if (k.val >= 0.62) return 'typographic';
    return 'grooves';
  }

  /* ---------- palette ---------- */
  function palette(k) {
    const minor = k.minor, h = minor ? mixHue(k.hue, 232, 0.2) : mixHue(k.hue, 38, 0.12);
    const sat = clamp(20 + k.energy * 34 - (minor ? 6 : 0), 14, 58);
    const lift = 6 + k.bright * 10;
    return {
      h, sat, minor,
      bg0: hsl(h, sat * 0.75, minor ? 7 + lift * 0.35 : 12 + lift * 0.5),
      bg1: hsl(h + (minor ? -18 : 16), sat, minor ? 17 + lift * 0.8 : 30 + lift),
      mid: hsl(h + (minor ? 12 : -8), sat * 0.9, minor ? 32 : 46),
      acc: hsl(h + (minor ? 28 : -26), sat + 12, 54 + k.bright * 22),
      hi: hsl(h + 150, sat * 0.8, 72),
      paper: hsl(h, 30 + k.energy * 10, 90 - k.energy * 10),
      ink: hsl(h, sat * 0.8, minor ? 10 : 15)
    };
  }

  /* ---------- drawing ---------- */
  let noise = null;
  function grain(ctx, S) {
    try {
      if (!noise) {
        const n = document.createElement('canvas'); n.width = n.height = 128; const c = n.getContext('2d'), id = c.createImageData(128, 128), r = mulberry(7);
        for (let i = 0; i < id.data.length; i += 4) { const v = 90 + r() * 80; id.data[i] = id.data[i + 1] = id.data[i + 2] = v; id.data[i + 3] = 255; }
        c.putImageData(id, 0, 0); noise = n;
      }
      const p = ctx.createPattern(noise, 'repeat'); if (p.setTransform) p.setTransform(new DOMMatrix().scale(Math.max(1, S / 300)));
      ctx.save(); ctx.globalCompositeOperation = 'overlay'; ctx.globalAlpha = 0.22; ctx.fillStyle = p; ctx.fillRect(0, 0, S, S); ctx.restore();
      const v = ctx.createRadialGradient(S / 2, S / 2, S * 0.45, S / 2, S / 2, S * 0.78); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.28)');
      ctx.fillStyle = v; ctx.fillRect(0, 0, S, S);
      ctx.strokeStyle = 'rgba(255,255,255,.07)'; ctx.lineWidth = Math.max(1, S / 160); ctx.strokeRect(0.5, 0.5, S - 1, S - 1);
    } catch { }
  }
  const lin = (ctx, S, a, b, ang = 0.8) => { const g = ctx.createLinearGradient(S * (0.5 - Math.cos(ang) / 2), S * (0.5 - Math.sin(ang) / 2), S * (0.5 + Math.cos(ang) / 2), S * (0.5 + Math.sin(ang) / 2)); g.addColorStop(0, a); g.addColorStop(1, b); return g; };

  function drawProvisional(ctx, S, t) {
    const r = mulberry(hash(t?.title || t?.id || 'x') ^ 0x51ed), u = S / 160;
    ctx.fillStyle = lin(ctx, S, '#2b2c31', '#17181b', 0.9); ctx.fillRect(0, 0, S, S);
    const cx = S * (0.3 + r() * 0.4), cy = S * (0.3 + r() * 0.4), n = 4 + Math.floor(r() * 5);
    ctx.lineWidth = 1 * u;
    for (let i = 1; i <= n; i++) { ctx.strokeStyle = `rgba(214,214,220,${(0.05 + 0.035 * (n - i) / n).toFixed(3)})`; ctx.beginPath(); ctx.arc(cx, cy, S * 0.1 * i, 0, 7); ctx.stroke(); }
    ctx.setLineDash([2 * u, 4 * u]); ctx.strokeStyle = 'rgba(214,214,220,.16)'; ctx.beginPath(); ctx.arc(cx, cy, S * 0.1 * (n + 1), 0, 7); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(214,214,220,.22)'; ctx.beginPath(); ctx.arc(cx, cy, 2.2 * u, 0, 7); ctx.fill();
    grain(ctx, S);
  }

  function drawGrooves(ctx, S, k, p, r) {
    const u = S / 160; ctx.fillStyle = lin(ctx, S, p.bg1, p.bg0, 0.9); ctx.fillRect(0, 0, S, S);
    const cx = S * (0.34 + r() * 0.32), cy = S * (0.34 + r() * 0.32), n = Math.round(clamp(10 + (k.bpm - 60) / 120 * 26, 10, 40)), R = S * 1.15;
    for (let i = 1; i <= n; i++) {
      const rr = R * Math.pow(i / n, 0.92), on = i % 2;
      ctx.lineWidth = (0.5 + k.energy * 2.2) * u * (on ? 1 : 0.55);
      ctx.strokeStyle = on ? p.acc : hsl(p.h, p.sat, 62, 0.35); ctx.globalAlpha = on ? 0.5 + 0.4 * (1 - i / n) : 0.5;
      ctx.beginPath(); ctx.arc(cx, cy, rr, 0, 7); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = p.acc; ctx.beginPath(); ctx.arc(cx, cy, S * 0.115, 0, 7); ctx.fill();
    ctx.fillStyle = p.bg0; ctx.beginPath(); ctx.arc(cx, cy, S * 0.018, 0, 7); ctx.fill();
    ctx.strokeStyle = hsl(p.h, 20, 96, 0.5); ctx.lineWidth = 1.2 * u; ctx.beginPath(); ctx.arc(cx, cy, S * 0.115, -0.4, 1.0); ctx.stroke();
  }

  function drawBars(ctx, S, k, p, r) {
    const u = S / 160; ctx.fillStyle = p.minor ? p.bg0 : p.paper; ctx.fillRect(0, 0, S, S);
    const cols = 7 + Math.round(k.dance * 8), m = S * 0.09, gap = S * 0.018, bw = (S - 2 * m - gap * (cols - 1)) / cols, steps = 10, step = (S - 2 * m) / steps;
    const period = k.dance > 0.62 ? 2 + Math.floor(r() * 3) : 0, base = []; for (let i = 0; i < (period || cols); i++) base.push(r());
    const ph = r() * 6, fr = 0.35 + r() * 0.5; let tall = 0, ti = 0;
    const hs = []; for (let i = 0; i < cols; i++) { const b = period ? base[i % period] : base[i]; const h = Math.round(clamp(0.12 + k.energy * 0.62 * (0.55 + 0.45 * Math.sin(ph + i * fr)) + 0.28 * b * (0.4 + k.energy)) * steps); hs.push(h); if (h > tall) { tall = h; ti = i; } }
    for (let i = 0; i < cols; i++) {
      const x = m + i * (bw + gap), h = Math.max(1, hs[i]) * step, hot = i === ti;
      ctx.fillStyle = hot ? p.acc : (p.minor ? p.mid : p.bg1); ctx.fillRect(x, S - m - h, bw, h);
      if (i % 4 === 1) { ctx.fillStyle = p.minor ? p.bg1 : p.ink; ctx.fillRect(x, S - m - h, bw, Math.min(h, step * 0.5)); }
    }
    ctx.fillStyle = p.minor ? p.paper : p.ink; ctx.fillRect(m, S - m + 3 * u, S - 2 * m, 1.2 * u);
    ctx.fillStyle = p.hi; ctx.beginPath(); ctx.arc(m + 6 * u, m + 6 * u, 5 * u, 0, 7); ctx.fill();
    ctx.fillStyle = p.minor ? p.paper : p.ink; ctx.fillRect(S - m - 24 * u, m + 5.2 * u, 24 * u, 1.2 * u);
  }

  function drawContour(ctx, S, k, p, r) {
    const u = S / 160; ctx.fillStyle = lin(ctx, S, p.bg1, p.bg0, 1.45); ctx.fillRect(0, 0, S, S);
    const lines = 20 + Math.round(k.bright * 8), amp = S * (0.035 + k.energy * 0.12), ph = [r() * 6, r() * 6, r() * 6], fq = [2 + r() * 2, 4 + r() * 3, 7 + r() * 4], cen = 0.3 + r() * 0.4, N = 44;
    for (let i = 0; i < lines; i++) {
      const y0 = S * (0.16 + 0.9 * i / lines); ctx.beginPath(); ctx.moveTo(-2, S + 2);
      for (let j = 0; j <= N; j++) { const x = S * j / N, nx = j / N, w = Math.exp(-Math.pow((nx - cen) * 2.6, 2)); const y = y0 - amp * w * (0.55 * Math.sin(ph[0] + nx * fq[0] * 3 + i * 0.07) + 0.3 * Math.sin(ph[1] + nx * fq[1] * 3 - i * 0.11) + 0.15 * Math.sin(ph[2] + nx * fq[2] * 3)); ctx.lineTo(x, y); }
      ctx.lineTo(S + 2, S + 2); ctx.closePath(); ctx.fillStyle = hsl(p.h, p.sat * 0.7, 6 + 7 * i / lines); ctx.fill();
      ctx.strokeStyle = i % 5 === 0 ? p.acc : hsl(p.h + 20, p.sat, 62, 0.55 + 0.3 * k.bright); ctx.lineWidth = (i % 5 === 0 ? 1.4 : 0.8) * u; ctx.stroke();
    }
  }

  function drawBloom(ctx, S, k, p, r) {
    const u = S / 160; ctx.fillStyle = lin(ctx, S, p.bg0, p.bg1, 0.7); ctx.fillRect(0, 0, S, S);
    const n = 5 + Math.round(k.energy * 4), cx = S * (0.46 + r() * 0.08), cy = S * (0.46 + r() * 0.08), rot = r() * 6.28, d = S * (0.17 + 0.07 * r()), rad = S * (0.2 + 0.08 * r());
    ctx.save(); ctx.globalCompositeOperation = 'screen';
    for (let i = 0; i < n; i++) {
      const a = rot + i * 6.2832 / n, x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d;
      ctx.fillStyle = hsl(p.h + (i % 3 - 1) * 24, p.sat + 8, 40 + (i % 2) * 14, 0.78);
      if (i % 3 === 2) { ctx.beginPath(); ctx.arc(x, y, rad, a - 1.57, a + 1.57); ctx.closePath(); ctx.fill(); } else { ctx.beginPath(); ctx.arc(x, y, rad, 0, 7); ctx.fill(); }
    }
    ctx.restore();
    ctx.fillStyle = p.paper; ctx.beginPath(); ctx.arc(cx, cy, S * 0.1, 0, 7); ctx.fill();
    ctx.fillStyle = p.bg0; ctx.beginPath(); ctx.arc(cx, cy, S * 0.04, 0, 7); ctx.fill();
    ctx.strokeStyle = p.acc; ctx.lineWidth = 1.4 * u; ctx.beginPath(); ctx.arc(cx, cy, d + rad + 5 * u, 0, 7); ctx.stroke();
  }

  function drawHalftone(ctx, S, k, p, r) {
    const u = S / 160; ctx.fillStyle = p.paper; ctx.fillRect(0, 0, S, S);
    const g = S / (15 + Math.round(clamp((k.bpm - 70) / 100) * 9)), sx = S * (0.35 + r() * 0.3), sy = S * (0.34 + r() * 0.12), R = S * 0.3, ang = 0.26;
    const ca = Math.cos(ang), sa = Math.sin(ang), n = Math.ceil(S * 1.5 / g);
    ctx.fillStyle = hsl(p.h - 10, p.sat + 10, 38 - k.energy * 8);
    for (let i = -n; i < n; i++) for (let j = -n; j < n; j++) {
      const x = S / 2 + (i * ca - j * sa) * g, y = S / 2 + (i * sa + j * ca) * g; if (x < -g || y < -g || x > S + g || y > S + g) continue;
      const dist = Math.hypot(x - sx, y - sy), v = clamp(1 - Math.max(0, dist - R) / (S * 0.75)) * (y > S * 0.8 ? 0.55 : 1);
      const rr = g * 0.58 * Math.pow(v, 0.8); if (rr < 0.3 * u) continue; ctx.beginPath(); ctx.arc(x, y, rr, 0, 7); ctx.fill();
    }
    ctx.fillStyle = p.acc; ctx.beginPath(); ctx.arc(sx, sy, R, 0, 7); ctx.fill();
    ctx.fillStyle = p.ink; ctx.fillRect(S * 0.08, S * 0.9, S * 0.84, 1.2 * u);
  }

  function drawType(ctx, S, k, p, t, r) {
    const u = S / 160, title = String(t?.title || '').replace(/^[^\p{L}\p{N}]+/u, '').replace(/^(the|a|an)\s+/i, ''), w = title.split(/\s+/).filter(Boolean);
    const g1 = (title[0] || '*').toUpperCase(), g2 = ((w[1] || '')[0] || '').toUpperCase();
    const dark = k.minor || k.energy < 0.35; ctx.fillStyle = dark ? lin(ctx, S, p.bg1, p.bg0, 1.2) : lin(ctx, S, p.acc, p.mid, 0.9); ctx.fillRect(0, 0, S, S);
    const ff = '"Space Grotesk","DM Sans",system-ui,sans-serif', big = S * (1.2 + r() * 0.25);
    ctx.save(); ctx.textBaseline = 'alphabetic'; ctx.font = `700 ${big}px ${ff}`;
    const x = -S * (0.04 + r() * 0.12), y = S * (0.98 + r() * 0.1);
    ctx.lineWidth = 1.6 * u; ctx.strokeStyle = dark ? hsl(p.h, p.sat, 60, 0.45) : hsl(p.h, 30, 12, 0.35); ctx.strokeText(g1, x + S * 0.05, y - S * 0.035);
    ctx.fillStyle = dark ? p.acc : p.ink; ctx.fillText(g1, x, y);
    if (g2) { ctx.font = `700 ${S * 0.22}px ${ff}`; ctx.fillStyle = dark ? p.paper : p.paper; ctx.fillText(g2, S * 0.77, S * 0.22); }
    ctx.restore();
    const ticks = Math.round(clamp((k.bpm - 60) / 120) * 14) + 4; ctx.fillStyle = dark ? p.paper : p.ink;
    for (let i = 0; i < ticks; i++) ctx.fillRect(S * 0.07 + i * 3.4 * u, S * 0.07, 1.2 * u, (i % 4 ? 5 : 9) * u);
  }

  function drawSleeve(ctx, S, t) {
    const k = traits(t);
    if (!k) { drawProvisional(ctx, S, t); return; }
    const p = palette(k), r = mulberry(hash(skey(t) + '|' + Math.round(k.bpm)));
    switch (styleOf(t)) {
      case 'grooves': drawGrooves(ctx, S, k, p, r); break;
      case 'swiss bars': drawBars(ctx, S, k, p, r); break;
      case 'contour lines': drawContour(ctx, S, k, p, r); break;
      case 'geometric bloom': drawBloom(ctx, S, k, p, r); break;
      case 'halftone sun': drawHalftone(ctx, S, k, p, r); break;
      default: drawType(ctx, S, k, p, t, r);
    }
    grain(ctx, S);
  }

  /* ---------- canvas, blob, LRU ---------- */
  const canvases = {};
  function canvasFor(S) {
    if (!canvases[S]) { const c = typeof OffscreenCanvas === 'function' ? new OffscreenCanvas(S, S) : Object.assign(document.createElement('canvas'), { width: S, height: S }); canvases[S] = { c, x: c.getContext('2d') }; }
    return canvases[S];
  }
  const toBlob = (c, type, q) => c.convertToBlob ? c.convertToBlob({ type, quality: q }) : new Promise(res => c.toBlob(res, type, q));
  const cache = new Map(); // key -> url (insertion order = LRU)
  const stats = { drawn: 0, hits: 0, evicted: 0, longtasks: [], maxDrawMs: 0, totalDrawMs: 0 };
  function cacheGet(k) { const u = cache.get(k); if (u) { cache.delete(k); cache.set(k, u); stats.hits++; } return u; }
  function inUse(u) { try { return !!document.querySelector('img.sl[src="' + u + '"]'); } catch { return false; } }
  function cacheSet(k, u) {
    cache.set(k, u);
    if (cache.size > CAP) for (const [ek, eu] of cache) { if (cache.size <= CAP) break; if (ek === k || inUse(eu)) continue; cache.delete(ek); URL.revokeObjectURL(eu); stats.evicted++; }
  }

  /* ---------- job queue ---------- */
  const pending = new Map(); // key -> {key,t,size,els:Set,explicit,promise,resolve}
  const queue = [];
  let scheduled = false;
  const idle = fn => typeof requestIdleCallback === 'function' ? requestIdleCallback(fn, { timeout: 80 }) : setTimeout(() => fn({ timeRemaining: () => 8 }), 16);
  function schedule() { if (scheduled || !queue.length) return; scheduled = true; idle(runSlice); }
  function wanted(j) { if (j.explicit) return true; for (const e of j.els) if (e.isConnected && e._slVis) return true; return false; }
  function runSlice() {
    scheduled = false; const t0 = performance.now();
    while (queue.length && performance.now() - t0 < SLICE_MS) {
      const j = queue.shift();
      if (!wanted(j)) { pending.delete(j.key); j.resolve(null); continue; }
      const s0 = performance.now();
      try {
        const { c, x } = canvasFor(j.size); x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over'; x.setLineDash([]);
        drawSleeve(x, j.size, j.t);
        const d = performance.now() - s0; stats.drawn++; stats.totalDrawMs += d; stats.maxDrawMs = Math.max(stats.maxDrawMs, d);
        toBlob(c, j.size >= 512 ? 'image/webp' : 'image/jpeg', 0.9).then(b => {
          if (!b || !b.size) throw 0;
          const u = URL.createObjectURL(b); cacheSet(j.key, u); pending.delete(j.key); j.resolve(u);
        }).catch(() => { pending.delete(j.key); j.resolve(null); });
      } catch { pending.delete(j.key); j.resolve(null); }
    }
    schedule();
  }
  function request(t, size, el, explicit) {
    const ver = version(t), key = skey(t) + '|' + ver + '|' + size, hit = cacheGet(key);
    if (hit) return Promise.resolve(hit);
    let j = pending.get(key);
    if (!j) {
      j = { key, t, size, els: new Set(), explicit: false }; j.promise = new Promise(r => { j.resolve = r; });
      pending.set(key, j); if (explicit) queue.unshift(j); else queue.push(j);
    }
    if (el) j.els.add(el);
    if (explicit && !j.explicit) { j.explicit = true; const i = queue.indexOf(j); if (i > 0) { queue.splice(i, 1); queue.unshift(j); } }
    schedule(); return j.promise;
  }

  /* ---------- markup ---------- */
  const tmap = new Map();
  function placeholder(t) {
    const k = traits(t);
    if (!k) return 'linear-gradient(135deg,#2b2c31,#17181b)';
    const p = palette(k); return `linear-gradient(135deg,${p.bg1},${p.bg0})`;
  }
  function sleeveArt(t) {
    if (!t) return '<div class="art sl-art" role="img" aria-label="No track" style="--art:linear-gradient(135deg,#2b2c31,#17181b)"></div>';
    tmap.set(t.id, t);
    return '<div class="art sl-art" role="img" aria-label="' + esc(t.title || 'Track') + '" data-tid="' + esc(t.id) + '"' + (real(t) ? '' : ' data-provisional') + ' style="--art:' + placeholder(t) + '"></div>';
  }
  const trackOf = el => { const id = el.dataset.tid; return tmap.get(id) || (typeof trackBy === 'function' ? trackBy(id) : null); };
  const bucket = w => w <= 90 ? 160 : w <= 190 ? 320 : 640;

  /* ---------- applying to the DOM ---------- */
  function apply(el, url, key, ver, t) {
    if (!el.isConnected) return;
    const old = el.querySelector(':scope>img.sl:last-of-type'), isReal = ver !== 'p';
    el.toggleAttribute('data-provisional', !isReal);
    const img = new Image(); img.className = 'sl'; img.alt = ''; img.decoding = 'async'; img.draggable = false;
    const bleed = old && old.dataset.ver && old.dataset.ver !== ver && !reduced.matches;
    img.dataset.ver = ver;
    img.onload = () => {
      if (!img.isConnected) return;
      if (bleed) { img.classList.add('bleed'); img.addEventListener('animationend', () => { img.classList.remove('bleed'); img.classList.add('in'); el.querySelectorAll('img.sl').forEach(i => { if (i !== img) i.remove(); }); }, { once: true }); }
      else { img.classList.add('in'); if (old) setTimeout(() => { if (old !== img) old.remove(); }, 320); }
    };
    img.onerror = () => { img.remove(); };
    el.append(img); img.src = url; el.dataset.slk = key; el.dataset.slv = ver; el.dataset.sty = styleOf(t);
    if (el._slBig) img.style.transform = el.dataset.beat || '';
  }
  function want(el) {
    const t = trackOf(el); if (!t) return;
    const w = el.getBoundingClientRect().width; if (!w) return;
    const size = bucket(w), ver = version(t), key = skey(t) + '|' + ver + '|' + size;
    el._slBig = w >= 180; if (el._slBig) { bigEls.add(el); kick(); } else bigEls.delete(el);
    if (el.dataset.slk === key) return;
    request(t, size, el, el._slBig).then(u => { if (u && el.isConnected && version(trackOf(el) || t) === ver) apply(el, u, key, ver, t); });
  }
  const io = new IntersectionObserver(es => { for (const e of es) { e.target._slVis = e.isIntersecting; if (e.isIntersecting) want(e.target); } }, { rootMargin: '300px' });
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(es => { for (const e of es) if (e.target._slVis !== false) want(e.target); }) : null;
  const bigEls = new Set();
  function adopt(el) {
    if (el._slAdopted) return; el._slAdopted = true; el._slVis = false; io.observe(el);
    if (el.parentElement?.parentElement?.parentElement?.parentElement?.id === 'rows') return; // small, and measuring each new row lays out the whole list again
    if (ro && /^(nowArt|orbitArt)$/.test(el.parentElement?.id || '') || ro && el.offsetWidth >= 120) ro.observe(el);
  }
  function scan(root) {
    if (root.nodeType !== 1) return;
    if (root.matches?.('.art.sl-art')) adopt(root);
    root.querySelectorAll?.('.art.sl-art').forEach(adopt);
  }
  new MutationObserver(ms => { for (const m of ms) m.addedNodes.forEach(scan); }).observe(document.documentElement, { childList: true, subtree: true });

  /* ---------- reveal when a track gets analysed ---------- */
  let featTimer = 0;
  function recheck() { document.querySelectorAll('.art.sl-art[data-slv]').forEach(el => { if (el._slVis) want(el); }); }
  function onFeatures() { clearTimeout(featTimer); featTimer = setTimeout(() => { recheck(); syncMS(); kick(); }, 300); }
  const waitSonic = () => { if (SONIC()?.on) SONIC().on('features', onFeatures); else setTimeout(waitSonic, 400); };
  waitSonic();

  /* ---------- beat-reactive hero ---------- */
  const motion = window.AfterhoursSleeveMotion;
  const neutral = { scale: 1, brightness: 1 };
  let raf = 0, smooth = neutral, lastTick = 0, lastEl = null, lastTrack = null;
  function target() {
    let best = null, area = 0;
    const active = typeof current !== 'undefined' ? current : null;
    for (const e of bigEls) {
      if (!e.isConnected) { bigEls.delete(e); io.unobserve(e); ro?.unobserve(e); e._slAdopted = false; continue; }
      if (!active || e.dataset.tid !== String(active.id) || !e._slVis) continue;
      const r = e.getBoundingClientRect();
      const visible = Math.max(0, Math.min(r.right, innerWidth) - Math.max(r.left, 0)) * Math.max(0, Math.min(r.bottom, innerHeight) - Math.max(r.top, 0));
      if (visible > area) { area = visible; best = e; }
    }
    return best;
  }
  function setMotion(el, value) {
    const tr = value.scale > 1.001 ? 'scale(' + value.scale.toFixed(4) + ')' : '';
    const fl = value.brightness > 1.001 ? 'brightness(' + value.brightness.toFixed(3) + ')' : '';
    el.dataset.beat = tr;
    el.querySelectorAll('img.sl:not(.bleed)').forEach(i => { i.style.transform = tr; i.style.filter = fl; });
  }
  function stop() {
    if (raf) cancelAnimationFrame(raf);
    raf = 0; lastTick = 0; smooth = neutral; lastTrack = null;
    if (lastEl) setMotion(lastEl, neutral);
    lastEl = null;
  }
  function loop(now) {
    raf = 0;
    const active = typeof current !== 'undefined' ? current : null;
    const live = !!SONIC()?.live?.(), measured = !!active && real(active);
    const vivid = window.AfterhoursStage?.mode?.() !== 'calm';
    if (!motion?.allowed({ playing: !!audio && !audio.paused && !audio.ended, visible: !document.hidden, vivid, reduced: reduced.matches, saveData: saveData(), live, measured })) { stop(); return; }
    if (lastTick && now - lastTick < 32) { raf = requestAnimationFrame(loop); return; }
    const el = target();
    if (!el) { stop(); return; }
    if (lastEl !== el || lastTrack !== active?.id) {
      if (lastEl) setMotion(lastEl, neutral);
      smooth = neutral; lastEl = el; lastTrack = active?.id;
    }
    const f = live ? SONIC()?.frame?.() : null;
    const next = motion.sample({ live, measured, frame: f, traits: measured ? feat(active) : null, time: audio.currentTime, mobile: phone.matches });
    smooth = motion.ease(smooth, next, lastTick ? now - lastTick : 33);
    lastTick = now; setMotion(el, smooth);
    raf = requestAnimationFrame(loop);
  }
  function kick() { if (!raf && !document.hidden && !audio?.paused) raf = requestAnimationFrame(loop); }
  ['play', 'playing', 'loadedmetadata', 'seeked'].forEach(ev => audio?.addEventListener(ev, kick));
  ['pause', 'ended', 'emptied'].forEach(ev => audio?.addEventListener(ev, stop));
  document.addEventListener('visibilitychange', () => document.hidden ? stop() : kick());
  reduced.addEventListener?.('change', () => reduced.matches ? stop() : kick());
  phone.addEventListener?.('change', kick);
  document.addEventListener('scroll', kick, { capture: true, passive: true });
  navigator.connection?.addEventListener?.('change', () => saveData() ? stop() : kick());
  new MutationObserver(() => window.AfterhoursStage?.mode?.() === 'calm' ? stop() : kick())
    .observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });

  /* ---------- media session artwork ---------- */
  let msKey = '', msTimer = 0;
  async function pngDataUrl(t, S) {
    const { c, x } = canvasFor(S + 0.5 | 0 ? S : S); x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over'; x.setLineDash([]);
    drawSleeve(x, S, t); const b = await toBlob(c, 'image/png');
    return await new Promise((res, rej) => { const f = new FileReader(); f.onload = () => res(f.result); f.onerror = rej; f.readAsDataURL(b); });
  }
  function syncMS(retry) {
    clearTimeout(msTimer);
    msTimer = setTimeout(async () => {
      try {
        if (!('mediaSession' in navigator) || typeof current === 'undefined' || !current) return;
        const t = current, k = skey(t) + '|' + version(t);
        const md = navigator.mediaSession.metadata;
        if (k === msKey && /^data:/.test(md?.artwork?.[0]?.src || '')) return; // another module reset it to the app icon: paint again
        if (!md || md.title !== (t.title || 'Afterhours')) { if (!retry) syncMS(true); return; }
        const src = await pngDataUrl(t, 512);
        if (typeof current === 'undefined' || current !== t) return;
        const art = [{ src, sizes: '512x512', type: 'image/png' }];
        try { md.artwork = art; } catch { navigator.mediaSession.metadata = new MediaMetadata({ title: md.title, artist: md.artist, album: md.album, artwork: art }); }
        msKey = k;
      } catch { }
    }, retry ? 400 : 120);
  }
  ['playing', 'loadedmetadata', 'loadeddata'].forEach(ev => audio?.addEventListener(ev, () => syncMS()));

  /* ---------- styles ---------- */
  const st = document.createElement('style');
  st.textContent = `.art.sl-art{font-size:0!important;color:transparent!important;overflow:hidden}
.art.sl-art:before,.art.sl-art:after{display:none!important}
.art.sl-art img.sl{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:block;opacity:0;transition:opacity .3s ease;pointer-events:none;-webkit-user-drag:none;user-select:none;transform-origin:50% 50%;z-index:0}
.art.sl-art img.sl.in{opacity:1}
.art.sl-art img.sl.bleed{opacity:1;animation:slBleed .85s cubic-bezier(.22,.7,.2,1) both;z-index:1}
@keyframes slBleed{0%{clip-path:circle(0% at 50% 58%);filter:blur(10px) saturate(.3)}60%{filter:blur(3px) saturate(.9)}100%{clip-path:circle(78% at 50% 58%);filter:none}}
@media (prefers-reduced-motion:reduce){.art.sl-art img.sl{transition:none}.art.sl-art img.sl.bleed{animation:none}}`;
  document.head.appendChild(st);

  /* ---------- long-task monitor (diagnostic) ---------- */
  try { new PerformanceObserver(l => { for (const e of l.getEntries()) stats.longtasks.push(Math.round(e.duration)); }).observe({ entryTypes: ['longtask'] }); } catch { }

  /* ---------- public API ---------- */
  window.art = sleeveArt;
  window.AfterhoursSleeves = {
    url: (t, size = 320) => request(t, size, null, true).then(u => u || ''),
    style: t => styleOf(t),
    refresh(t) { const k = skey(t); document.querySelectorAll('.art.sl-art').forEach(el => { const tt = trackOf(el); if (tt && skey(tt) === k) { el.dataset.slk = ''; if (el._slVis) want(el); } }); syncMS(); },
    styles: STYLES.slice(),
    stats: () => ({ cache: cache.size, pending: pending.size, queued: queue.length, drawn: stats.drawn, hits: stats.hits, evicted: stats.evicted, maxDrawMs: +stats.maxDrawMs.toFixed(2), avgDrawMs: stats.drawn ? +(stats.totalDrawMs / stats.drawn).toFixed(2) : 0, longtasks: stats.longtasks.slice() }),
    _draw: (t, S) => { const { c, x } = canvasFor(S); drawSleeve(x, S, t); return c; }
  };
  scan(document.body);
})();
