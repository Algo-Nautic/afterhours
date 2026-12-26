'use strict';
// Afterhours Sonic Galaxy: the whole library as a navigable 3D star map (canvas 2D, own projection).
(() => {
 const R = 100;                       // world radius
 const HUES = 24;                     // sprite buckets
 const params = new URLSearchParams(location.search);
 const FAKE = Math.max(0, Math.min(3000, parseInt(params.get('galaxy-fake') || '0', 10) || 0));
 const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
 const S = () => window.AfterhoursSonic;
 const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
 const sonicKey = t => t?.vault?.requestNumber ? 'req-' + t.vault.requestNumber : t?.requestedNumber ? 'req-' + t.requestedNumber : t?.id;
 const hashf = (s, salt = '') => { let h = 2166136261; s = s + '|' + salt; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return ((h >>> 0) % 100000) / 100000; };
 const escH = s => typeof esc === 'function' ? esc(s) : String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
 const say = m => { try { toast(m); } catch (e) { } };
 const KEYS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

 // ---------- state ----------
 let root, cv, ctx, tip, card, hud, built = false, isOpen = false, raf = 0;
 let nodes = [], byKey = new Map(), byId = new Map(), fakeJournal = {};
 let layout = 'sound', selected = null, hover = null, follow = null, query = '', matches = null;
 let W = 0, H = 0, dpr = 1, quality = 1, lastT = 0, lastInteract = 0, avgMs = 8, slow = 0;
 const cam = { yaw: 0.6, pitch: 0.25, dist: 300, tx: 0, ty: 0, tz: 0, tdist: 300 };
 const sprites = { glow: [], ring: [] };
 let starfield = [];
 let relayoutTimer = 0, offFeat = null, syncTimer = 0, seen = {}, seenLoaded = false;
 const filt = { real: false, fresh: false, dust: false };
 const WEEK = 7 * 864e5;

 // ---------- features ----------
 function fallbackFeat(t) {
  const k = (t.title || '') + (t.artist || '');
  return { bpm: 70 + hashf(k, 'b') * 120, energy: hashf(k, 'e'), brightness: hashf(k, 'br'), valence: hashf(k, 'v'), key: KEYS[Math.floor(hashf(k, 'k') * 12)], mode: hashf(k, 'm') > .5 ? 'major' : 'minor', estimated: true };
 }
 function featOf(t) { try { const f = S()?.features?.(t); if (f && typeof f.bpm === 'number') return f; } catch (e) { } return fallbackFeat(t); }
 function hueOf(t, f) { try { const h = S()?.hue?.(t); if (typeof h === 'number' && isFinite(h)) return h; } catch (e) { } return hashf((t.artist || '') + (t.title || ''), 'h') * 360; }
 function isReal(n) { if (n.dust) return false; if (!n.f.estimated) return true; try { return !!S()?.isReal?.(n.t); } catch (e) { return false; } }
 function loadSeen() { try { const raw = localStorage.getItem('afterhours:galaxy-seen-v1'); seenLoaded = raw != null; seen = raw ? JSON.parse(raw) || {} : {}; } catch (e) { seen = {}; seenLoaded = false; } }
 function saveSeen() { try { localStorage.setItem('afterhours:galaxy-seen-v1', JSON.stringify(seen)); } catch (e) { } }
 function journal() { try { return (typeof get === 'function' ? get('listening-journal-v1', null) : null)?.tracks || {}; } catch (e) { return {}; } }

 // ---------- library ----------
 function fakeTracks(n) {
  const artists = Array.from({ length: Math.max(8, Math.round(n / 14)) }, (_, i) => 'Fake Artist ' + (i + 1));
  const out = [];
  for (let i = 0; i < n; i++) {
    const a = artists[Math.floor(Math.pow(hashf('a' + i), 1.6) * artists.length)];
    const id = 'fake-' + i;
    out.push({ id, title: 'Fake Star ' + (i + 1), artist: a, album: 'Synthetic', art: i % 12, duration: 180 + (i % 90), quality: 'FLAC', fake: true });
    fakeJournal[id] = hashf(id, 'c') < .5 ? null : { count: 1 + Math.floor(hashf(id, 'n') * 40), last: Date.now() - Math.pow(hashf(id, 'l'), 2) * 400 * 864e5 };
  }
  return out;
 }
 function library() {
  let rows = [];
  try {
    if (FAKE) return fakeTracks(FAKE);
    const rq = typeof requestedRows !== 'undefined' ? requestedRows.filter(playable) : [];
    rows = rq.length ? rq : (typeof tracks !== 'undefined' ? tracks.filter(playable) : []);
  } catch (e) { rows = []; }
  return rows;
 }
 function buildNodes(initial) {
  const rows = library(), jr = journal(), nowMs = Date.now();
  let seenDirty = false, born = 0;
  const old = new Map(nodes.map(n => [n.key, n]));
  nodes = []; byKey = new Map(); byId = new Map();
  for (const t of rows) {
    const key = sonicKey(t); if (!key) continue;
    let n = byKey.get(key);
    if (!n) {
      const prev = old.get(key);
      n = prev && !prev.dust ? prev : { x: (Math.random() - .5) * 20, y: (Math.random() - .5) * 20, z: (Math.random() - .5) * 20, sx: 0, sy: 0, sr: 0, zc: 1 };
      n.t = t; n.key = key; n.idx = nodes.length; n.dust = false;
      if (!prev && !initial) { n.born = performance.now(); born++; }
      nodes.push(n); byKey.set(key, n);
    }
    byId.set(t.id, n);
    if (!(key in seen)) { seen[key] = seenLoaded ? nowMs : 0; seenDirty = true; }
  }
  if (filt.dust && !FAKE) {
    try {
      for (const t of requestedRows.filter(x => !playable(x))) {
        const key = 'dust-' + (sonicKey(t) || t.title); if (byKey.has(key) || byKey.has(sonicKey(t))) continue;
        const n = old.get(key) || { x: 0, y: 0, z: 0, sx: 0, sy: 0, sr: 0, zc: 1 };
        n.t = t; n.key = key; n.dust = true; n.idx = nodes.length; nodes.push(n); byKey.set(key, n);
      }
    } catch (e) { }
  }
  for (const n of nodes) refreshNode(n, jr);
  computeLayout();
  for (const n of nodes) if (!old.has(n.key)) { n.x = n.tx * (n.born ? 0 : .2); n.y = n.ty * (n.born ? 0 : .2); n.z = n.tz * (n.born ? 0 : .2); if (n.born) { n.x = n.tx; n.y = n.ty; n.z = n.tz; } }
  if (seenDirty) { seenLoaded = true; saveSeen(); }
  buildLines(); applyDim();
  return born;
 }
 function refreshNode(n, jr) {
  const t = n.t, f = featOf(t);
  n.f = f; n.est = n.dust || (!!f.estimated && !isReal(n)); n.fresh = !n.dust && seen[n.key] > 0 && Date.now() - seen[n.key] < WEEK; n.hue = hueOf(t, f);
  n.hb = Math.round(((n.hue % 360 + 360) % 360) / 360 * HUES) % HUES;
  const j = FAKE ? fakeJournal[t.id] : jr[n.key];
  n.count = j?.count || 0; n.last = j?.last || 0;
  let fv = false; try { fv = typeof favorites !== 'undefined' && favorites.has(t.id); } catch (e) { }
  n.size = 4.2 + Math.log2(1 + n.count) * 1.5 + (fv ? 3 : 0);
  n.fav = fv;
 }

 // ---------- layouts ----------
 function computeLayout() {
  const per = new Map();
  for (const n of nodes) { const a = n.t.artist || '?'; (per.get(a) || per.set(a, []).get(a)).push(n); }
  const artists = [...per.keys()].sort();
  // Sound
  for (const n of nodes) {
    const f = n.f;
    n.bx = ((f.bpm - 60) / 140 * 2 - 1) * R;
    n.by = (f.energy * 2 - 1) * R * .85;
    n.bz = (((f.brightness ?? .5) + (f.valence ?? .5)) / 2 * 2 - 1) * R;
  }
  for (const [a, list] of per) {
    let cx = 0, cy = 0, cz = 0; for (const n of list) { cx += n.bx; cy += n.by; cz += n.bz; }
    cx /= list.length; cy /= list.length; cz /= list.length;
    for (const n of list) {
      const w = list.length > 1 ? .45 : 0;
      n.sx_ = n.bx * (1 - w) + cx * w + (hashf(n.key, 'jx') - .5) * 12;
      n.sy_ = n.by * (1 - w) + cy * w + (hashf(n.key, 'jy') - .5) * 12;
      n.sz_ = n.bz * (1 - w) + cz * w + (hashf(n.key, 'jz') - .5) * 12;
    }
  }
  // Artists: fibonacci sphere
  const na = Math.max(1, artists.length), ga = Math.PI * (3 - Math.sqrt(5));
  artists.forEach((a, i) => {
    const yy = na === 1 ? 0 : 1 - (i / (na - 1)) * 2, r = Math.sqrt(Math.max(0, 1 - yy * yy)), th = ga * i;
    const px = Math.cos(th) * r * R * 1.05, py = yy * R * 1.05, pz = Math.sin(th) * r * R * 1.05;
    const list = per.get(a), spread = 5 + Math.sqrt(list.length) * 3.2;
    for (const n of list) {
      const u = hashf(n.key, 'u') * 2 - 1, ph = hashf(n.key, 'p') * Math.PI * 2, rr = Math.sqrt(1 - u * u), rad = spread * (.35 + hashf(n.key, 'rd') * .65);
      n.ax = px + rr * Math.cos(ph) * rad; n.ay = py + u * rad; n.az = pz + rr * Math.sin(ph) * rad;
    }
  });
  // Time
  const now = Date.now(); let maxC = 1; for (const n of nodes) maxC = Math.max(maxC, n.count);
  for (const n of nodes) {
    if (n.last) {
      const days = Math.max(0, (now - n.last) / 864e5);
      n.mx = (1 - 2 * clamp(Math.log1p(days) / Math.log1p(400), 0, 1)) * R;
      n.my = (Math.log2(1 + n.count) / Math.log2(1 + maxC) * 2 - 1) * R * .85;
    } else { n.mx = -R * 1.05 + (hashf(n.key, 'tx') - .5) * 14; n.my = -R * .9 + hashf(n.key, 'ty') * 10; }
    n.mz = (hashf(n.t.artist || '', 'z') * 2 - 1) * R * .7 + (hashf(n.key, 'tz') - .5) * 12;
  }
  if (layout === 'graph') graphLayout();
  applyTargets();
 }
 // Graph layout: force-directed positions + credit/listening edges from AfterhoursGraph (own file)
 let ghubs = [], gedges = [], glegend = [];
 function graphLayout() {
  const G = window.AfterhoursGraph; if (!G?.layout3d) { ghubs = []; gedges = []; return; }
  const d = G.layout3d(nodes.filter(n => !n.dust).map(n => n.key), { radius: R * 1.8 }), old = new Map(ghubs.map(h => [h.id, h])), ref = new Map();
  for (const n of nodes) { const p = d.pos.get(n.key); n.gx_ = p ? p[0] : n.sx_; n.gy_ = p ? p[1] : n.sy_; n.gz_ = p ? p[2] : n.sz_; ref.set('t:' + n.key, n); }
  ghubs = d.hubs.map(h => { const o = old.get(h.id); return Object.assign(o || { x: h.x * .2, y: h.y * .2, z: h.z * .2, sx: 0, sy: 0, zc: 1 }, { id: h.id, kind: h.kind, label: h.label, deg: h.deg, tx: h.x, ty: h.y, tz: h.z }); });
  for (const h of ghubs) ref.set(h.id, h);
  gedges = d.edges.map(e => ({ a: ref.get(e.a), b: ref.get(e.b), color: e.color, type: e.type, kind: e.kind })).filter(e => e.a && e.b); glegend = d.legend;
 }
 function applyTargets() {
  for (const n of nodes) {
    if (layout === 'graph') { n.tx = n.gx_ ?? n.sx_; n.ty = n.gy_ ?? n.sy_; n.tz = n.gz_ ?? n.sz_; }
    else if (layout === 'artists') { n.tx = n.ax; n.ty = n.ay; n.tz = n.az; }
    else if (layout === 'time') { n.tx = n.mx; n.ty = n.my; n.tz = n.mz; }
    else { n.tx = n.sx_; n.ty = n.sy_; n.tz = n.sz_; }
  }
 }
 let lineIdx = [];
 function buildLines() {
  const per = new Map(); lineIdx = [];
  for (const n of nodes) { const a = n.t.artist; if (!a || n.dust) continue; (per.get(a) || per.set(a, []).get(a)).push(n); }
  for (const list of per.values()) {
    if (list.length < 2) continue;
    const rest = list.slice(), seq = [rest.shift()];
    while (rest.length) { // greedy nearest chain in sound space
      const l = seq[seq.length - 1]; let bi = 0, bd = 1e9;
      rest.forEach((m, i) => { const d = (m.sx_ - l.sx_) ** 2 + (m.sy_ - l.sy_) ** 2 + (m.sz_ - l.sz_) ** 2; if (d < bd) { bd = d; bi = i; } });
      seq.push(rest.splice(bi, 1)[0]);
    }
    for (let i = 0; i < seq.length - 1; i++) lineIdx.push(seq[i], seq[i + 1]);
  }
 }

 // ---------- sprites ----------
 function makeSprites() {
  if (sprites.glow.length) return;
  for (let b = 0; b < HUES; b++) {
    const h = b / HUES * 360;
    const g = document.createElement('canvas'); g.width = g.height = 64;
    const c = g.getContext('2d'), gr = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, `hsla(${h},100%,96%,1)`); gr.addColorStop(.12, `hsla(${h},100%,80%,.95)`);
    gr.addColorStop(.3, `hsla(${h},95%,60%,.4)`); gr.addColorStop(1, `hsla(${h},90%,50%,0)`);
    c.fillStyle = gr; c.fillRect(0, 0, 64, 64); sprites.glow.push(g);
    const r = document.createElement('canvas'); r.width = r.height = 64;
    const d = r.getContext('2d'), rg = d.createRadialGradient(32, 32, 0, 32, 32, 32);
    rg.addColorStop(0, `hsla(${h},90%,60%,.12)`); rg.addColorStop(.6, `hsla(${h},90%,60%,.06)`); rg.addColorStop(1, `hsla(${h},90%,60%,0)`);
    d.fillStyle = rg; d.fillRect(0, 0, 64, 64);
    d.strokeStyle = `hsla(${h},90%,76%,.95)`; d.lineWidth = 3; d.beginPath(); d.arc(32, 32, 13, 0, 7); d.stroke();
    sprites.ring.push(r);
  }
 }

 // ---------- DOM ----------
 const css = `
 .gx-root{position:fixed;inset:0;z-index:84;display:none;background:radial-gradient(60% 50% at 25% 30%,#3a1d6a55,transparent 70%),radial-gradient(55% 45% at 80% 70%,#0d4a6a55,transparent 70%),radial-gradient(40% 30% at 60% 15%,#6a1d4a33,transparent 70%),#04040a;color:var(--text,#f3f3f5);overflow:hidden;touch-action:none;user-select:none;-webkit-user-select:none;font-family:'DM Sans',system-ui,sans-serif}
 .gx-root.on{display:block;animation:gxIn .45s ease both}
 @keyframes gxIn{from{opacity:0}to{opacity:1}}
 .gx-cv{position:absolute;inset:0;width:100%;height:100%;display:block;cursor:grab}
 .gx-cv.drag{cursor:grabbing}.gx-cv.pick{cursor:pointer}
 .gx-glass{background:#14141bb8;backdrop-filter:blur(18px) saturate(1.5);-webkit-backdrop-filter:blur(18px) saturate(1.5);border:1px solid #ffffff1c;box-shadow:0 12px 40px -12px #000a}
 .gx-top{position:absolute;left:0;right:0;top:0;padding:calc(14px + env(safe-area-inset-top)) calc(16px + env(safe-area-inset-right)) 0 calc(16px + env(safe-area-inset-left));display:flex;gap:10px;align-items:center;flex-wrap:wrap;pointer-events:none}
 .gx-top>*{pointer-events:auto}
 .gx-title{font:700 17px 'Space Grotesk',sans-serif;letter-spacing:.3px;display:flex;align-items:center;gap:8px;margin-right:6px}
 .gx-title i{font-style:normal;background:linear-gradient(135deg,var(--accent,#c3ef87),#7af0ff 60%,#d68cff);-webkit-background-clip:text;background-clip:text;color:transparent}
 .gx-btn{border:1px solid #ffffff22;background:#ffffff10;color:inherit;border-radius:99px;padding:8px 14px;font:600 13px 'DM Sans',sans-serif;cursor:pointer;transition:background .2s,transform .15s}
 .gx-btn:hover{background:#ffffff22}.gx-btn:active{transform:scale(.96)}
 .gx-btn.pri{background:var(--accent,#c3ef87);color:#101013;border-color:transparent}.gx-btn.pri:hover{filter:brightness(1.08);background:var(--accent,#c3ef87)}
 .gx-close{width:38px;height:38px;padding:0;display:grid;place-items:center;font-size:16px;margin-left:auto}
 .gx-flt{display:flex;gap:6px;flex-wrap:wrap}.gx-flt .gx-btn{padding:7px 12px;font-size:12px;color:var(--muted,#a0a0ac)}.gx-flt .gx-btn.on{color:#101013;background:var(--accent,#c3ef87)}
 .gx-note{color:var(--muted,#a0a0ac);font-size:13px;margin:14px 0 4px}
 .gx-lg{display:flex;flex-wrap:wrap;gap:3px 10px;margin-top:3px}.gx-lg u{width:100%;text-decoration:none;opacity:.6;font-size:10.5px;letter-spacing:.06em;text-transform:uppercase}.gx-lg span{display:inline-flex;align-items:center;gap:5px}.gx-lg i{width:12px;height:3px;border-radius:2px}
 .gx-seg{display:flex;padding:3px;border-radius:99px}
 .gx-seg button{border:0;background:transparent;color:var(--muted,#a0a0ac);padding:7px 13px;border-radius:99px;font:600 13px 'DM Sans',sans-serif;cursor:pointer}
 .gx-seg button.on{background:#ffffff1f;color:#fff}
 .gx-search{flex:1 1 180px;max-width:320px;min-width:140px;border-radius:99px;padding:9px 16px;border:1px solid #ffffff22;background:#14141bb8;color:inherit;font:500 14px 'DM Sans',sans-serif;outline:0;backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px)}
 .gx-search:focus{border-color:var(--accent,#c3ef87)}
 .gx-legend{position:absolute;left:calc(16px + env(safe-area-inset-left));bottom:calc(16px + env(safe-area-inset-bottom));border-radius:16px;padding:12px 14px;font-size:12px;line-height:1.6;color:var(--muted,#a0a0ac);pointer-events:none;max-width:260px}
 .gx-legend b{color:#fff;font-weight:700}
 .gx-legend .row{display:flex;align-items:center;gap:8px}
 .gx-dot{display:inline-block;width:9px;height:9px;border-radius:50%;background:#fff;box-shadow:0 0 8px #fff}
 .gx-dot.h{background:transparent;border:1.5px solid #fff;box-shadow:none;opacity:.7}
 .gx-tip{position:absolute;pointer-events:none;z-index:3;padding:8px 12px;border-radius:12px;font-size:12px;opacity:0;transition:opacity .12s;white-space:nowrap;transform:translate(14px,14px)}
 .gx-tip b{display:block;font-size:13px}.gx-tip span{color:var(--muted,#a0a0ac)}
 .gx-card{position:absolute;right:calc(18px + env(safe-area-inset-right));bottom:calc(18px + env(safe-area-inset-bottom));width:320px;border-radius:22px;padding:16px;z-index:4;transform:translateY(24px) scale(.97);opacity:0;pointer-events:none;transition:transform .35s cubic-bezier(.2,1,.3,1),opacity .25s}
 .gx-card.on{transform:none;opacity:1;pointer-events:auto}
 .gx-card .hd{display:flex;gap:14px;align-items:center}
 .gx-card .art{width:72px;height:72px;min-width:72px;border-radius:14px;display:grid;place-items:center;font:700 28px 'Space Grotesk',sans-serif;background:var(--art);box-shadow:0 8px 24px -8px #000}
 .gx-card h3{margin:0;font:700 17px 'Space Grotesk',sans-serif;line-height:1.2;overflow:hidden;text-overflow:ellipsis;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
 .gx-card p{margin:3px 0 0;color:var(--muted,#a0a0ac);font-size:13px}
 .gx-card .x{position:absolute;top:10px;right:12px;border:0;background:transparent;color:var(--muted,#a0a0ac);font-size:18px;cursor:pointer;padding:4px 8px}
 .gx-chips{display:flex;gap:7px;flex-wrap:wrap;margin:14px 0}
 .gx-chips span{font-size:12px;font-weight:600;padding:4px 10px;border-radius:99px;background:#ffffff12;border:1px solid #ffffff14}
 .gx-bar{height:4px;border-radius:4px;background:#ffffff18;margin:-4px 0 14px;overflow:hidden}.gx-bar i{display:block;height:100%;border-radius:4px}
 .gx-acts{display:flex;gap:8px;flex-wrap:wrap}.gx-acts .gx-btn{flex:1 1 auto;padding:9px 12px}
 .gx-empty[hidden]{display:none}
 .gx-empty{position:absolute;inset:0;display:grid;place-items:center;color:var(--muted,#a0a0ac);pointer-events:none;text-align:center;padding:30px}
 @media (max-width:820px){
  .gx-top{gap:8px}.gx-title{font-size:15px}.gx-search{order:5;flex:1 1 100%;max-width:none}.gx-seg button{padding:7px 10px;font-size:12px}
  .gx-card{left:0;right:0;bottom:0;width:auto;border-radius:24px 24px 0 0;padding:16px 18px calc(18px + env(safe-area-inset-bottom));transform:translateY(105%);opacity:1}
  .gx-card.on{transform:none}
  .gx-legend{bottom:calc(10px + env(safe-area-inset-bottom));font-size:11px;padding:9px 11px;max-width:200px}
  .gx-legend.up{bottom:calc(230px + env(safe-area-inset-bottom))}
 }
 @media (prefers-reduced-motion:reduce){.gx-root.on{animation:none}.gx-card{transition:opacity .2s}}
 `;
 function build() {
  if (built) return; built = true;
  const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
  root = document.createElement('div'); root.className = 'gx-root'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-label', 'Sonic Galaxy');
  root.innerHTML = `<canvas class="gx-cv"></canvas>
  <div class="gx-top"><div class="gx-title"><i>✺</i>Sonic Galaxy</div>
   <div class="gx-seg gx-glass" role="tablist"><button data-l="sound" class="on">Sound</button><button data-l="artists">Artists</button><button data-l="time">Time</button><button data-l="graph">Graph</button></div>
   <div class="gx-flt"><button class="gx-btn gx-glass" data-f="real" title="Only stars analysed from audio">Analysed only</button><button class="gx-btn gx-glass" data-f="fresh" title="Added in the last 7 days">New arrivals</button><button class="gx-btn gx-glass" data-f="dust" title="Requested tracks not in the library yet">Requested</button></div>
   <input class="gx-search" type="search" placeholder="Search stars…" aria-label="Search the galaxy" autocomplete="off" spellcheck="false">
   <button class="gx-btn gx-glass gx-close" aria-label="Close galaxy" title="Close (Esc)">✕</button></div>
  <div class="gx-legend gx-glass"></div><div class="gx-tip gx-glass"></div><div class="gx-card gx-glass"></div><div class="gx-empty" hidden>No playable tracks yet.</div>`;
  document.body.appendChild(root);
  cv = root.querySelector('canvas'); ctx = cv.getContext('2d');
  tip = root.querySelector('.gx-tip'); card = root.querySelector('.gx-card'); hud = root.querySelector('.gx-legend');
  root.querySelector('.gx-close').onclick = () => close();
  root.querySelectorAll('.gx-seg button').forEach(b => b.onclick = () => setLayout(b.dataset.l));
  root.querySelectorAll('[data-f]').forEach(b => b.onclick = () => setFilter(b.dataset.f));
  const si = root.querySelector('.gx-search');
  let st2 = 0;
  si.addEventListener('input', () => { clearTimeout(st2); st2 = setTimeout(() => runSearch(si.value, true), 260); });
  si.addEventListener('keydown', e => { if (e.key === 'Enter') { clearTimeout(st2); runSearch(si.value, true); si.blur(); } e.stopPropagation(); if (e.key === 'Escape') { si.value = ''; runSearch('', false); si.blur(); e.stopImmediatePropagation(); } });
  bindPointer();
  new ResizeObserver(resize).observe(root);
  document.addEventListener('visibilitychange', () => { if (!isOpen) return; if (document.hidden) { cancelAnimationFrame(raf); raf = 0; } else if (!raf) { lastT = performance.now(); raf = requestAnimationFrame(frame); } });
 }
 function resize() {
  if (!cv || !isOpen) return;
  const r = root.getBoundingClientRect(); W = r.width; H = r.height;
  dpr = Math.min(window.devicePixelRatio || 1, 2) * quality;
  cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
  buildStarfield();
 }
 function buildStarfield() {
  const n = Math.round(W * H / 9000);
  starfield = Array.from({ length: n }, (_, i) => ({ x: hashf('sx' + i), y: hashf('sy' + i), d: .15 + hashf('sd' + i) * .85, tw: hashf('st' + i) * 6.28 }));
 }

 // ---------- pointer ----------
 const ptrs = new Map(); let dragMoved = 0, pinchD = 0, downAt = 0;
 function bindPointer() {
  cv.addEventListener('pointerdown', e => {
    cv.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    dragMoved = 0; downAt = performance.now(); lastInteract = downAt;
    if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinchD = Math.hypot(a.x - b.x, a.y - b.y); }
  });
  cv.addEventListener('pointermove', e => {
    const p = ptrs.get(e.pointerId);
    if (!p) { if (e.pointerType === 'mouse') hoverAt(e.clientX, e.clientY); return; }
    lastInteract = performance.now();
    const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
    if (ptrs.size === 1) {
      dragMoved += Math.abs(dx) + Math.abs(dy);
      if (dragMoved > 6) { follow = null; cam.yaw -= dx * .0065; cam.pitch = clamp(cam.pitch + dy * .0065, -1.4, 1.4); cv.classList.add('drag'); hideTip(); }
    } else if (ptrs.size === 2) {
      const [a, b] = [...ptrs.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinchD) { cam.tdist = clamp(cam.tdist * pinchD / d, 70, 700); cam.dist = cam.tdist; }
      pinchD = d; dragMoved = 99;
    }
  });
  const up = e => {
    const had = ptrs.delete(e.pointerId); cv.classList.remove('drag'); if (ptrs.size < 2) pinchD = 0;
    if (!had || e.type === 'pointercancel') return;
    if (dragMoved <= 6 && performance.now() - downAt < 600 && ptrs.size === 0) {
      const n = pick(e.clientX, e.clientY, e.pointerType === 'mouse' ? 0 : 14);
      if (n) select(n, true); else if (selected) deselect();
    }
  };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('pointerleave', () => { hover = null; hideTip(); });
  cv.addEventListener('wheel', e => { e.preventDefault(); lastInteract = performance.now(); cam.tdist = clamp(cam.tdist * Math.exp(e.deltaY * .0012), 70, 700); }, { passive: false });
 }
 function pick(cx, cy, slop = 0) {
  const r = cv.getBoundingClientRect(), x = cx - r.left, y = cy - r.top;
  let best = null, bd = 1e9;
  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i]; if (n.zc < 8 || n.dim) continue;
    const d = Math.hypot(n.sx - x, n.sy - y), lim = Math.max(10, n.sr * .7) + slop;
    if (d < lim && d - n.sr * .2 + n.zc * .02 < bd) { bd = d - n.sr * .2 + n.zc * .02; best = n; }
  }
  return best;
 }
 function hoverAt(cx, cy) {
  const n = pick(cx, cy); hover = n; cv.classList.toggle('pick', !!n);
  if (!n) { hideTip(); return; }
  const r = root.getBoundingClientRect(), f = n.f;
  const real = isReal(n);
  tip.innerHTML = `<b>${escH(n.t.title)}</b><span>${escH(n.t.artist || '')}${n.dust ? ' · requested · not in library yet' : real ? ` · ${Math.round(f.bpm)} bpm${f.keyConfident === false ? '' : ` · ${escH(f.key || '')}${f.mode === 'minor' ? 'm' : ''}`}` : ' · Not analysed yet'}</span>`;
  tip.style.left = clamp(cx - r.left, 0, W - 240) + 'px'; tip.style.top = clamp(cy - r.top, 0, H - 60) + 'px'; tip.style.opacity = 1;
 }
 function hideTip() { if (tip) tip.style.opacity = 0; }

 // ---------- selection / card ----------
 function select(n, fly) {
  selected = n; if (fly) { follow = n; cam.tdist = Math.min(cam.tdist, 120); lastInteract = performance.now(); }
  showCard(n);
 }
 function deselect() { selected = null; card.classList.remove('on'); hud.classList.remove('up'); }
 function showCard(n) {
  const t = n.t, f = n.f, q = 'Queue next', real = isReal(n);
  const hue = n.hue;
  card.innerHTML = `<button class="x" aria-label="Close card">✕</button>
   <div class="hd">${typeof art === 'function' ? art(t) : '<div class="art">✳︎</div>'}<div style="min-width:0"><h3>${escH(t.title)}</h3><p>${escH(t.artist || 'Unknown artist')}</p></div></div>
   ${n.dust ? '<div class="gx-note">Requested · not in library yet</div>' : `${real ? `<div class="gx-chips"><span>${Math.round(f.bpm)} BPM</span><span>${f.keyConfident === false ? 'Key uncertain' : `${escH(f.key || '?')}${f.mode === 'minor' ? ' minor' : f.mode === 'major' ? ' major' : ''}${f.camelot ? ' · ' + escH(f.camelot) : ''}`}</span><span>Energy ${Math.round((f.energy ?? 0) * 100)}%</span>${n.count ? `<span>${n.count} plays</span>` : ''}${n.fresh ? '<span>new arrival</span>' : ''}</div>
   <div class="gx-bar"><i style="width:${Math.round((f.energy ?? 0) * 100)}%;background:hsl(${hue},90%,62%)"></i></div>` : `<div class="gx-note">Not analysed yet \u2014 play it once</div>${n.count || n.fresh ? `<div class="gx-chips">${n.count ? `<span>${n.count} plays</span>` : ''}${n.fresh ? '<span>new arrival</span>' : ''}</div>` : ''}`}
   <div class="gx-acts"><button class="gx-btn pri" data-a="play">▶ Play</button><button class="gx-btn" data-a="queue">${q}</button><button class="gx-btn" data-a="flow">Flow from here</button>${window.AfterhoursGraph ? '<button class="gx-btn" data-a="conn">Connections</button>' : ''}</div>`}`;
  card.querySelector('.x').onclick = deselect;
  if (n.dust) card.querySelector('.hd p').textContent = (t.artist || 'Unknown artist') + ' \u00b7 requested';
  card.querySelectorAll('[data-a]').forEach(b => b.onclick = () => act(b.dataset.a, n));
  card.classList.add('on'); if (innerWidth <= 820) hud.classList.add('up');
 }
 function act(a, n) {
  const t = n.t;
  if (n.t.fake) { say(`(fake star) ${a}: ${t.title}`); return; }
  try {
    if (a === 'play') { playTrack(t); }
    else if (a === 'queue') { AfterhoursQueue.first([t.id]); persist(); renderQueue(); say('Queued next: ' + t.title); }
    else if (a === 'conn') { window.AfterhoursGraph?.open?.(t); }
    else if (a === 'flow') { const o = window.AfterhoursOracle; if (o?.buildFlow) { o.buildFlow(t); say('Building a flow from ' + t.title); } else say('Flow builder not available yet'); }
  } catch (e) { console.warn('[galaxy]', e); say('Could not do that'); }
 }

 // ---------- search / layout ----------
 function runSearch(q, fly) {
  query = q.trim().toLowerCase();
  if (!query) { matches = null; for (const n of nodes) n.qdim = false; applyDim(); return; }
  matches = [];
  const terms = query.split(/\s+/);
  for (const n of nodes) {
    const hay = ((n.t.title || '') + ' ' + (n.t.artist || '') + ' ' + (n.t.album || '')).toLowerCase();
    n.qdim = !terms.every(w => hay.includes(w)); if (!n.qdim) matches.push(n);
  }
  applyDim(); matches = matches.filter(n => !n.dim);
  if (fly && matches.length) {
    const best = matches.find(n => (n.t.title || '').toLowerCase().startsWith(query)) || matches[0];
    follow = best; cam.tdist = Math.min(cam.tdist, matches.length > 1 ? 170 : 110); lastInteract = performance.now();
    if (matches.length === 1) select(best, true);
  }
 }
function applyDim() {
  for (const n of nodes) n.dim = !!n.qdim || (filt.real && !isReal(n)) || (filt.fresh && !n.fresh);
 }
 function setFilter(k) {
  filt[k] = !filt[k];
  root.querySelector(`[data-f="${k}"]`).classList.toggle('on', filt[k]);
  if (k === 'dust') { syncLibrary(); } else applyDim();
  if (query) runSearch(query, false);
 }
 function syncLibrary() {
  if (!isOpen) return;
  const before = nodes.length, born = buildNodes(false);
  if (born || nodes.length !== before) { updateLegend(); root.querySelector('.gx-empty').hidden = nodes.length > 0; if (selected && !byKey.has(selected.key)) deselect(); if (query) runSearch(query, false); }
 }
 function setLayout(l) {
  layout = l; if (l === 'graph') graphLayout(); applyTargets();
  root.querySelectorAll('.gx-seg button').forEach(b => b.classList.toggle('on', b.dataset.l === l));
  if (l === 'artists') cam.tdist = Math.max(cam.tdist, 300); if (l === 'graph') cam.tdist = Math.max(cam.tdist, 420);
  follow = selected; updateLegend();
 }
 function updateLegend() {
  if (!hud) return;
  let an = ''; try { const a = S()?.analyzed?.(); if (typeof a === 'number') an = ` · <b>${a}</b> analysed`; } catch (e) { }
  const ax = layout === 'graph' ? 'Force-directed: songs cluster around their artists and writers' : layout === 'sound' ? 'Tempo → · Energy ↑ · Brightness ⟂' : layout === 'time' ? '← Long ago · Recent → · Plays ↑' : 'Each cluster is an artist';
  hud.innerHTML = `<div><b>${nodes.length}</b> stars${an}</div><div>${ax}</div>${layout === 'graph' ? graphLegend() : '<div class="row"><span class="gx-dot"></span>analysed <span class="gx-dot h"></span>estimated</div>'}<div>Drag to orbit · scroll to zoom</div>`;
 }

 function graphLegend() {
  const kinds = { evidence: 'Evidence', derived: 'Derived', measured: 'Measured, not a credit' }, out = [];
  for (const k of Object.keys(kinds)) {
   const rows = glegend.filter(l => l.kind === k && l.type !== 'shares-writer' && l.count); if (!rows.length) continue;
   out.push(`<div class="gx-lg"><u>${kinds[k]}</u>${rows.map(l => `<span><i style="background:${l.color}"></i>${escH(l.label)} ${l.count}</span>`).join('')}</div>`);
  }
  return out.join('');
 }

 // ---------- render ----------
 function project(n, cy, sy, cp, sp, f, cx, cyy) {
  let x = n.x - cam.tx, y = n.y - cam.ty, z = n.z - cam.tz;
  const x1 = x * cy - z * sy, z1 = x * sy + z * cy;
  const y2 = y * cp - z1 * sp, z2 = y * sp + z1 * cp, zc = z2 + cam.dist;
  n.zc = zc; if (zc < 10) { n.sr = 0; return false; }
  const s = f / zc; n.sx = cx + x1 * s; n.sy = cyy - y2 * s; n.s = s; return true;
 }
 function axisLabels() {
  const L = layout === 'sound' ? ['Tempo →', 'Energy ↑', 'Brightness ⟂'] : layout === 'time' ? ['Recent →', 'Plays ↑', 'Artist ⟂'] : null;
  return L;
 }
 function frame(now) {
  raf = 0; if (!isOpen) return;
  raf = requestAnimationFrame(frame);
  const t0 = performance.now(), dt = Math.min(.05, (now - lastT) / 1000 || .016); lastT = now;
  // camera
  const idle = now - lastInteract > 3500;
  if (!reduced && idle && !follow) cam.yaw += dt * .07;
  if (follow) { cam.tx += (follow.x - cam.tx) * (1 - Math.exp(-dt * 5)); cam.ty += (follow.y - cam.ty) * (1 - Math.exp(-dt * 5)); cam.tz += (follow.z - cam.tz) * (1 - Math.exp(-dt * 5)); }
  else if (!selected) { const k = 1 - Math.exp(-dt * 1.2); cam.tx -= cam.tx * k; cam.ty -= cam.ty * k; cam.tz -= cam.tz * k; }
  cam.dist += (cam.tdist - cam.dist) * (1 - Math.exp(-dt * 5));
  // node easing
  const ek = 1 - Math.exp(-dt * 3.2);
  for (let i = 0; i < nodes.length; i++) { const n = nodes[i]; n.x += (n.tx - n.x) * ek; n.y += (n.ty - n.y) * ek; n.z += (n.tz - n.z) * ek; }
  // signal
  let pulse = 0, fr = null; try { fr = S()?.frame?.(); if (fr) pulse = fr.beatPulse || 0; } catch (e) { }
  let curKey = null; try { curKey = typeof current !== 'undefined' && current ? sonicKey(current) : null; } catch (e) { }
  const cur = curKey ? byKey.get(curKey) : null;

  const c = ctx; c.setTransform(dpr, 0, 0, dpr, 0, 0); c.globalCompositeOperation = 'source-over'; c.clearRect(0, 0, W, H);
  // starfield parallax
  c.fillStyle = '#fff';
  for (const s of starfield) {
    const px = ((s.x - cam.yaw * .035 * s.d) % 1 + 1) % 1 * W, py = ((s.y + cam.pitch * .03 * s.d) % 1 + 1) % 1 * H;
    c.globalAlpha = (.25 + .5 * s.d) * (reduced ? .8 : .7 + .3 * Math.sin(now * .0015 + s.tw));
    const z = s.d > .8 ? 1.6 : 1; c.fillRect(px, py, z, z);
  }
  c.globalAlpha = 1;
  const cy_ = Math.cos(cam.yaw), sy_ = Math.sin(cam.yaw), cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
  const f = Math.min(W, H) * 1.05, cx = W / 2, cyc = H / 2 - (innerWidth <= 820 ? H * .04 : 0);
  let vis = 0;
  for (let i = 0; i < nodes.length; i++) if (project(nodes[i], cy_, sy_, cp, sp, f, cx, cyc)) vis++;

  // axes
  const labs = axisLabels();
  if (labs) {
    const ends = [[-R, 0, 0, R, 0, 0], [0, -R, 0, 0, R, 0], [0, 0, -R, 0, 0, R]];
    c.lineWidth = 1; c.strokeStyle = 'rgba(160,190,255,.14)'; c.fillStyle = 'rgba(190,210,255,.55)'; c.font = '600 11px "DM Sans",sans-serif'; c.textAlign = 'center';
    ends.forEach((e, i) => {
      const o = { x: e[0], y: e[1], z: e[2], zc: 0 }, a = project(o, cy_, sy_, cp, sp, f, cx, cyc), A = { sx: o.sx, sy: o.sy };
      const p2 = { x: e[3], y: e[4], z: e[5] }, b = project(p2, cy_, sy_, cp, sp, f, cx, cyc);
      if (a && b) { c.beginPath(); c.moveTo(A.sx, A.sy); c.lineTo(p2.sx, p2.sy); c.stroke(); c.fillText(labs[i], p2.sx, p2.sy - 8); }
    });
  }

  // constellation lines
  c.globalCompositeOperation = 'lighter';
  if (layout === 'graph') drawGraph(c, cy_, sy_, cp, sp, f, cx, cyc, dt, now);
  else if (lineIdx.length) {
    c.lineWidth = 1; c.strokeStyle = layout === 'artists' ? 'rgba(150,180,255,.22)' : 'rgba(150,180,255,.12)'; c.beginPath();
    for (let i = 0; i < lineIdx.length; i += 2) { const a = lineIdx[i], b = lineIdx[i + 1]; if (a.zc < 10 || b.zc < 10 || a.dim || b.dim || a.dust || b.dust) continue; c.moveTo(a.sx, a.sy); c.lineTo(b.sx, b.sy); }
    c.stroke();
  }
  // queue flight path
  if (cur) {
    const pts = [cur]; try { for (const id of queue.slice(0, 14)) { const n = byId.get(id); if (n && n !== pts[pts.length - 1]) pts.push(n); } } catch (e) { }
    if (pts.length > 1 && pts.every(n => n.zc > 10)) {
      const hh = cur.hue;
      c.lineJoin = 'round'; c.lineCap = 'round';
      for (const [w, a] of [[7, .1], [3, .25], [1.2, .9]]) {
        c.lineWidth = w; c.strokeStyle = `hsla(${hh},100%,72%,${a})`; c.beginPath();
        pts.forEach((n, i) => i ? c.lineTo(n.sx, n.sy) : c.moveTo(n.sx, n.sy)); c.stroke();
      }
      // travelling spark
      const u = (now * .0004) % 1, seg = u * (pts.length - 1), i0 = Math.floor(seg), a = pts[i0], b = pts[Math.min(i0 + 1, pts.length - 1)], k = seg - i0;
      const gs = sprites.glow[cur.hb]; c.globalAlpha = .9; c.drawImage(gs, a.sx + (b.sx - a.sx) * k - 9, a.sy + (b.sy - a.sy) * k - 9, 18, 18); c.globalAlpha = 1;
    }
  }

  // stars
  const dm = cam.dist, dens = clamp(Math.sqrt(220 / Math.max(1, nodes.length)), .3, 1), dal = .35 + .65 * dens;
  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i]; if (n.zc < 10) continue;
    let sz = n.size * n.s * 2.2 * dens; sz = clamp(sz, 3, 90);
    const depth = clamp(1.35 - n.zc / (dm * 2.4), .12, 1);
    let a = depth * (n.est ? .6 : 1) * dal;
    if (n.dim) a *= .07; else if (matches) a = Math.min(1, a * 1.4);
    const isCur = n === cur;
    if (isCur) sz *= 1 + .55 * pulse;
    let bloom = 0;
    if (n.born) { const u = (performance.now() - n.born) / 1600; if (u >= 1) n.born = 0; else { bloom = Math.sin(u * Math.PI) * (1 - u); sz *= u < .15 ? u / .15 : 1; a = Math.min(1, a + bloom); } }
    n.sr = sz * .5;
    if (a < .02) continue;
    if (sx_off(n)) continue;
    c.globalAlpha = a;
    if (n.dust) { c.globalAlpha = a * .5; c.fillStyle = '#9fb4d8'; c.fillRect(n.sx - 1, n.sy - 1, 2, 2); continue; }
    if (bloom > .02) { const bs = sz * (3 + 9 * bloom); c.globalAlpha = Math.min(1, bloom * 1.2); c.drawImage(sprites.glow[n.hb], n.sx - bs / 2, n.sy - bs / 2, bs, bs); c.globalAlpha = a; }
    if (n.fresh && !n.dim) { c.globalAlpha = a * .7; c.strokeStyle = '#d6f7ff'; c.lineWidth = 1; c.beginPath(); c.arc(n.sx, n.sy, sz * .75 + 3 + (reduced ? 0 : 1.5 * Math.sin(now * .003 + n.idx)), 0, 6.2832); c.stroke(); c.globalAlpha = a; }
    if (n.est) { const s2 = sz * 1.5; c.drawImage(sprites.ring[n.hb], n.sx - s2 / 2, n.sy - s2 / 2, s2, s2); }
    else { const s2 = sz * 2.4; c.drawImage(sprites.glow[n.hb], n.sx - s2 / 2, n.sy - s2 / 2, s2, s2); }
  }
  c.globalAlpha = 1;

  // highlights: hover / selected / current rings
  const ring = (n, r, col, lw, alpha) => { c.globalAlpha = alpha; c.strokeStyle = col; c.lineWidth = lw; c.beginPath(); c.arc(n.sx, n.sy, r, 0, 6.2832); c.stroke(); c.globalAlpha = 1; };
  if (selected && selected.zc > 10) { ring(selected, Math.max(12, selected.sr * 1.1) + 3 * Math.sin(now * .004), '#fff', 1.5, .9); }
  if (hover && hover.zc > 10 && hover !== selected) ring(hover, Math.max(10, hover.sr * .9), '#fff', 1, .6);
  if (cur && cur.zc > 10) {
    const r0 = Math.max(14, cur.sr * 1.3) * (1 + .12 * pulse), hh = cur.hue, ang = reduced ? .6 : now * .0013;
    c.lineWidth = 1.4;
    for (let k = 0; k < 2; k++) {
      const tilt = k ? .9 : -.5, rx = r0 * (1.5 + k * .55), ry = rx * .38, rot = ang * (k ? -1 : 1) + k * 1.4;
      c.strokeStyle = `hsla(${hh},100%,75%,${.55 - k * .15})`; c.beginPath(); c.ellipse(cur.sx, cur.sy, rx, ry, rot + tilt, 0, 6.2832); c.stroke();
      const px = Math.cos(ang * 2.2 * (k ? -1 : 1) + k) * rx, py = Math.sin(ang * 2.2 * (k ? -1 : 1) + k) * ry, cr = Math.cos(rot + tilt), sr = Math.sin(rot + tilt);
      c.fillStyle = '#fff'; c.beginPath(); c.arc(cur.sx + px * cr - py * sr, cur.sy + px * sr + py * cr, 2.2, 0, 6.2832); c.fill();
    }
  }
  c.globalCompositeOperation = 'source-over';

  // perf governor: drop render resolution if consistently slow
  const ms = performance.now() - t0; avgMs += (ms - avgMs) * .05;
  if (avgMs > 13 && quality > .55) { if (++slow > 90) { quality = Math.max(.55, quality - .15); slow = 0; resize(); } } else slow = Math.max(0, slow - 1);
  frame.ms = avgMs; frame.vis = vis;
  if (now - (frame.lastHud || 0) > 1500) { frame.lastHud = now; updateLegend(); }
 }
 function drawGraph(c, cy_, sy_, cp, sp, f, cx, cyc, dt, now) {
  const ek = 1 - Math.exp(-dt * 3.2);
  for (const h of ghubs) { h.x += (h.tx - h.x) * ek; h.y += (h.ty - h.y) * ek; h.z += (h.tz - h.z) * ek; project(h, cy_, sy_, cp, sp, f, cx, cyc); }
  const by = new Map();
  for (const e of gedges) { if (e.a.zc < 10 || e.b.zc < 10 || e.a.dim || e.b.dim) continue; (by.get(e.type) || by.set(e.type, []).get(e.type)).push(e); }
  for (const [type, list] of by) {
   const sim = type === 'similar-sound', perf = type === 'performed-by';
   c.strokeStyle = list[0].color; c.lineWidth = perf ? 1 : 1.6; c.globalAlpha = perf ? .28 : .7; c.setLineDash(sim ? [4, 4] : []); c.beginPath();
   for (const e of list) { c.moveTo(e.a.sx, e.a.sy); c.lineTo(e.b.sx, e.b.sy); }
   c.stroke();
  }
  c.setLineDash([]);
  c.font = '600 11px "DM Sans",sans-serif'; c.textAlign = 'center';
  for (const h of ghubs) {
   if (h.zc < 10) continue; const w = h.kind === 'writer', col = w ? '#c3ef87' : '#8fa3c7', r = clamp((1.2 + Math.sqrt(h.deg) * .5) * h.s * 2, 2.5, 7);
   c.globalAlpha = .75; c.fillStyle = col; c.beginPath(); if (w) { c.moveTo(h.sx, h.sy - r); c.lineTo(h.sx + r, h.sy); c.lineTo(h.sx, h.sy + r); c.lineTo(h.sx - r, h.sy); c.closePath(); } else c.arc(h.sx, h.sy, r, 0, 6.2832); c.fill();
   if (h.deg >= 4 || cam.dist < 160) { c.globalAlpha = .85; c.fillStyle = '#fff'; c.fillText(h.label, h.sx, h.sy - r - 4); }
  }
  c.globalAlpha = 1;
 }
 const sx_off = n => n.sx < -100 || n.sx > W + 100 || n.sy < -100 || n.sy > H + 100;

 // ---------- open / close ----------
 function open(focus) {
  build();
  if (!isOpen) {
    isOpen = true; root.classList.add('on');
    try { window.AfterhoursHub?.pushOverlay(root, () => { }); } catch (e) { }
    makeSprites(); resize();
    loadSeen(); buildNodes(true); updateLegend();
    clearInterval(syncTimer); syncTimer = setInterval(() => { if (!document.hidden) syncLibrary(); }, 10000);
    root.querySelector('.gx-empty').hidden = nodes.length > 0;
    cam.dist = cam.tdist = Math.max(nodes.length > 300 ? 200 : 260, cam.tdist); lastInteract = performance.now(); lastT = performance.now();
    try { offFeat = S()?.on?.('features', (key, f) => onFeat(key, f)); } catch (e) { }
    raf = requestAnimationFrame(frame);
  }
  const key = focus ? sonicKey(focus) : (typeof current !== 'undefined' && current ? sonicKey(current) : null);
  const n = key && byKey.get(key);
  if (n) { if (focus) select(n, true); else { follow = n; cam.tdist = 200; } }
 }
 function onFeat(key, f) {
  const n = byKey.get(key); if (!n) return;
  refreshNode(n, journal());
  clearTimeout(relayoutTimer); relayoutTimer = setTimeout(() => { if (!isOpen) return; computeLayout(); buildLines(); updateLegend(); if (selected) showCard(selected); }, 250);
 }
 function close() {
  if (!isOpen) return;
  isOpen = false; clearInterval(syncTimer); cancelAnimationFrame(raf); raf = 0; root.classList.remove('on'); hideTip();
  if (typeof offFeat === 'function') { try { offFeat(); } catch (e) { } } offFeat = null;
  selected = null; hover = null; follow = null; card.classList.remove('on');
  try { window.AfterhoursHub?.popOverlay(root); } catch (e) { }
 }

 document.addEventListener('keydown', e => {
  const tg = e.target, typing = tg && (/^(INPUT|TEXTAREA|SELECT)$/.test(tg.tagName) || tg.isContentEditable);
  if (e.key === 'Escape' && isOpen) {
    if (tg?.classList?.contains('gx-search')) return; // the search box clears itself
    if (selected) deselect(); else close(); e.stopPropagation(); return;
  }
  if ((e.key === 'g' || e.key === 'G') && !e.metaKey && !e.ctrlKey && !e.altKey && !typing) {
    if (document.querySelector('dialog[open]')) return;
    // Don't open underneath another fullscreen overlay (e.g. The Void).
    if (!isOpen && document.documentElement.classList.contains('hub-overlay-open')) return;
    e.preventDefault(); isOpen ? close() : open();
  }
 }, true);

 window.AfterhoursGalaxy = { open, close, _debug: () => ({ nodes: nodes.length, ms: frame.ms, quality }) };
 try { window.AfterhoursHub?.register({ id: 'galaxy', label: 'Sonic Galaxy', icon: '✺', hint: 'Fly through your library', order: 20, open: () => open() }); } catch (e) { console.warn('[galaxy] hub register failed', e); }
})();
