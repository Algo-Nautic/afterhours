'use strict';
// Afterhours Oracle: ⌘K command palette, local natural-language vibe engine, Flow queue builder,
// smart context suggestions and "Smart shuffle". Local by default; the optional ✦ Brain item sends the request
// to the owner's LLM gateway only when chosen.
(() => {
 const S = () => window.AfterhoursSonic;
 const sonicKey = t => t?.vault?.requestNumber ? 'req-' + t.vault.requestNumber : t?.requestedNumber ? 'req-' + t.requestedNumber : t?.id;
 const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
 const lerp = (a, b, t) => a + (b - a) * t;
 const mean = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0;
 const norm = s => String(s ?? '').normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
 const tracksNow = () => (typeof tracks !== 'undefined' ? tracks : []);
 const queueNow = () => (typeof queue !== 'undefined' ? queue : []);

 /* ---------------- library + features ---------------- */
 function library() {
  const rr = typeof requestedRows !== 'undefined' ? requestedRows.filter(playable) : [];
  const src = rr.length ? rr : tracksNow().filter(playable);
  const seen = new Set();
  return src.filter(t => { const k = sonicKey(t); if (seen.has(k)) return false; seen.add(k); return true; });
 }
 function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
 const NOTES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
 const MAJ_NUM = [8, 3, 10, 5, 12, 7, 2, 9, 4, 11, 6, 1];
 function camelotOf(keyIdx, mode) { return mode === 'minor' ? MAJ_NUM[(keyIdx + 3) % 12] + 'A' : MAJ_NUM[keyIdx] + 'B'; }
 const fbCache = new Map();
 function fallbackFeatures(t) {
  const k = sonicKey(t), c = fbCache.get(k); if (c) return c;
  const h = hash((t?.title || '') + '|' + (t?.artist || '') + '|' + (t?.album || ''));
  const r = n => ((h >>> n) & 255) / 255;
  const ki = h % 12, mode = (h >> 5) & 1 ? 'minor' : 'major';
  const f = { bpm: 70 + Math.round(r(3) * 100), key: NOTES[ki], mode, camelot: camelotOf(ki, mode), energy: r(7), brightness: r(11), danceability: r(15), valence: r(19), confidence: 0, estimated: true };
  fbCache.set(k, f); return f;
 }
 function F(t) {
  try { const f = S()?.features?.(t); if (f && Number.isFinite(f.energy)) return f; } catch {}
  return fallbackFeatures(t);
 }
 function real(t) {
  try { const r = S()?.isReal?.(t); if (typeof r === 'boolean') return r; } catch {}
  try { const f = S()?.features?.(t); return !!f && f.estimated === false; } catch { return false; }
 }
 const confOf = t => real(t) ? Math.max(.6, F(t).confidence || 1) : .12;
 const SEEN_KEY = 'oracle-seen-v1';
 function scanSeen() {
  const seen = get(SEEN_KEY, null), first = !seen, map = seen || {}, now = Date.now(); let dirty = first;
  const rows = typeof requestedRows !== 'undefined' ? requestedRows : [];
  if (first && !rows.length) return {}; // vault not loaded yet: an empty baseline would mark everything new
  const all = [...rows, ...tracksNow()].filter(playable);
  for (const t of all) { const k = sonicKey(t); if (k && !(k in map)) { map[k] = first ? 0 : now; dirty = true; } }
  if (dirty) try { save(SEEN_KEY, map); } catch {}
  return map;
 }
 function newArrivals() {
  const map = scanSeen(), cut = Date.now() - 7 * 864e5;
  return library().filter(t => (map[sonicKey(t)] || 0) > cut).sort((a, b) => map[sonicKey(b)] - map[sonicKey(a)]);
 }
 function growHandoff(text, artist) {
  if (artist && window.AfterhoursRadar?.open) return window.AfterhoursRadar.open({ artist: text });
  document.querySelector('[data-view="studio"]')?.click();
  const q = document.getElementById('discoverQuery'); if (!q) return toast('Discovery is not available here');
  q.value = text; q.dispatchEvent(new Event('input', { bubbles: true }));
  setTimeout(() => { q.scrollIntoView?.({ block: 'center' }); document.getElementById(artist ? 'discoverArtist' : 'discoverWriter')?.click(); }, 80);
  toast('Review results in Discovery and approve each recording yourself');
 }
 /* "Get this song": search public metadata for a song that is not in the library; Enter opens the existing authorization dialog. */
 const acq = { q: '', want: '', items: [], status: 'idle', msg: '', timer: 0, last: 0 };
 const ACQ_JUNK = /karaoke|made popular by|tribute|\bcover\b|instrumental|8[\s-]?bit|lullaby|piano version|remix|\(live|\[live|[-–]\s*live\b|acoustic|sped up|slowed|nightcore/i;
 function acqState(r) {
  const k = norm(r.title) + '|' + norm(r.artist), same = x => norm(x.title) + '|' + norm(x.artist) === k;
  if ((typeof requestedRows !== 'undefined' ? requestedRows : []).concat(tracksNow()).some(x => same(x) && playable(x))) return 'In library';
  if ((window.AfterhoursDiscovery?.requests?.() || []).some(same)) return 'Already requested';
  return '';
 }
 function acqSchedule(q) {
  if (acq.want === q) return; acq.want = q; clearTimeout(acq.timer); acq.status = 'wait';
  acq.timer = setTimeout(async () => {
   const m = /^(.+?)\s+(?:-|–|by)\s+(.+)$/i.exec(q), route = m ? 'match' : 'discover', params = m ? { title: m[1].trim(), artist: m[2].trim() } : { title: q };
   acq.status = 'loading'; if (isOpen) refresh();
   try {
    const wait = acq.last + 1300 - Date.now(); if (wait > 0) await new Promise(r => setTimeout(r, wait)); if (acq.want !== q) return; acq.last = Date.now();
    const d = await window.AfterhoursStats.metadata(route, params), seen = new Set();
    if (acq.want !== q) return;
    acq.items = (d.recordings || []).filter(r => r?.id && r.title && r.artist && !ACQ_JUNK.test(r.title + ' ' + r.artist)).filter(r => { const k = norm(r.title) + '|' + norm(r.artist); if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, 4);
    acq.status = 'done'; acq.msg = '';
   } catch (e) { if (acq.want !== q) return; acq.items = []; acq.status = 'error'; acq.msg = /unlock/i.test(e.message) ? 'Unlock your library to search for songs online.' : (e.message || 'Song search unavailable.'); }
   acq.q = q; if (isOpen) refresh();
  }, 700);
 }
 function camNum(c) { const m = /^(\d+)([AB])$/.exec(c || ''); return m ? [Number(m[1]), m[2]] : null; }
 function fallbackCompat(a, b) {
  const fa = F(a), fb = F(b), ca = camNum(fa.camelot), cb = camNum(fb.camelot);
  let h = .3;
  if (ca && cb) { const d = Math.min((ca[0] - cb[0] + 12) % 12, (cb[0] - ca[0] + 12) % 12); h = ca[1] === cb[1] ? [1, .85, .5, .25][d] ?? .1 : d === 0 ? .85 : d === 1 ? .4 : .1; }
  const r = fa.bpm / fb.bpm, rr = Math.min(r, 1 / r), bp = Math.max(1 - Math.abs(1 - rr) * 4, 1 - Math.abs(.5 - rr) * 6, 0);
  return clamp(.45 * h + .3 * bp + .25 * (1 - Math.abs(fa.energy - fb.energy)));
 }
 function compat(a, b) {
  try { const v = S()?.compat?.(a, b); if (Number.isFinite(v)) return v; } catch {}
  return fallbackCompat(a, b);
 }

 /* ---------------- listening history ---------------- */
 function journal() { try { return get('listening-journal-v1', {}) || {}; } catch { return {}; } }
 function histOf(j, t) {
  const r = j.tracks?.[sonicKey(t)] || {};
  const count = r.count || 0;
  return { count, last: r.last || 0, comp: count ? (r.completions || 0) / count : .5, skip: count ? (r.skips || 0) / count : 0 };
 }

 /* ---------------- vibe parser ---------------- */
 const P = (e, v, d, b, bpm) => ({ e, v, d, b, bpm });
 const LEX = [
  [/\bnight\s*drive\b/, 'activity', 'night drive', P(.55, .35, .6, .25, 108)],
  [/\blate[\s-]*night\b/, 'time', 'late night', P(.3, .35, .4, .2, 92)],
  [/\bchill(?:ed|ing)?\b|\brelax(?:ed|ing)?\b|\blo-?fi\b/, 'mood', 'chill', P(.25, .55, .4, .4, 90)],
  [/\bcalm\b|\bpeaceful\b|\bserene\b/, 'mood', 'calm', P(.15, .5, .25, .35, 75)],
  [/\bsad\b|\bcry(?:ing)?\b|\bheartbreak\b/, 'mood', 'sad', P(.2, .12, .25, .3, 78)],
  [/\bmelanchol\w*|\bblue\b|\bwistful\b/, 'mood', 'melancholy', P(.25, .2, .3, .3, 82)],
  [/\bhappy\b|\bjoy\w*|\bsunny\b|\bfeel[\s-]*good\b/, 'mood', 'happy', P(.65, .9, .7, .7, 115)],
  [/\bupbeat\b|\bpositive\b|\bbright\b/, 'mood', 'upbeat', P(.75, .8, .75, .65, 122)],
  [/\bhype\b|\bbangers?\b|\bpump(?:ed)?\b/, 'mood', 'hype', P(.95, .7, .85, .7, 140)],
  [/\bparty\b|\bdance\b|\bclub\b/, 'mood', 'party', P(.9, .85, .95, .7, 124)],
  [/\bdark\b|\bmoody\b|\bbrooding\b|\bgloomy\b/, 'mood', 'dark', P(.55, .15, .5, .15, 110)],
  [/\bdream\w*|\bethereal\b|\bfloaty\b/, 'mood', 'dreamy', P(.3, .5, .35, .55, 95)],
  [/\bfocus(?:ed)?\b|\bconcentrat\w*|\bstud(?:y|ying)\b|\bdeep work\b/, 'mood', 'focus', P(.35, .45, .3, .4, 100)],
  [/\bsleep\w*|\bbedtime\b|\binsomnia\b|\blullaby\b/, 'mood', 'sleep', P(.05, .4, .1, .2, 62)],
  [/\bromantic\b|\bromance\b|\blove\b|\bdate night\b|\bsexy\b/, 'mood', 'romantic', P(.35, .6, .45, .45, 92)],
  [/\bangry\b|\brage\b|\baggressive\b|\bfurious\b/, 'mood', 'angry', P(.95, .15, .55, .6, 150)],
  [/\beuphori\w*|\becstatic\b|\buplifting\b/, 'mood', 'euphoric', P(.9, .95, .85, .85, 128)],
  [/\bnostalg\w*|\bthrowback\b|\bretro\b/, 'mood', 'nostalgic', P(.4, .5, .4, .35, 95)],
  [/\bgym\b|\bworkout\b|\blift(?:ing)?\b|\btraining\b/, 'activity', 'gym', P(.95, .65, .8, .6, 135)],
  [/\brun(?:ning)?\b|\bjog(?:ging)?\b|\bcardio\b/, 'activity', 'run', P(.85, .7, .8, .6, 150)],
  [/\bdriv(?:e|ing)\b|\broad\s*trip\b/, 'activity', 'drive', P(.6, .55, .6, .5, 110)],
  [/\bwork(?:ing)?\b|\bcoding\b|\bproductiv\w*/, 'activity', 'work', P(.4, .5, .4, .4, 105)],
  [/\bcook(?:ing)?\b|\bdinner\b|\bkitchen\b/, 'activity', 'cook', P(.55, .8, .65, .6, 108)],
  [/\brain(?:y|ing)?\b|\bstorm\b|\bcozy\b|\bcosy\b/, 'activity', 'rain', P(.2, .3, .25, .25, 80)],
  [/\bmorning\b|\bwake\s*up\b|\bsunrise\b/, 'time', 'morning', P(.45, .75, .5, .65, 100)],
  [/\bevening\b|\bsunset\b|\bgolden hour\b/, 'time', 'evening', P(.45, .6, .5, .5, 100)],
  [/\bhigh[\s-]*energy\b|\benergetic\b|\bintense\b|\bloud\b|\bpowerful\b/, 'energy', null, P(.9, null, null, null, null)],
  [/\blow[\s-]*energy\b|\bmellow\b|\bsoft\b|\bquiet\b|\bgentle\b|\blow[\s-]*key\b|\bambient\b/, 'energy', null, P(.18, null, null, null, null)],
  [/\bslow\b(?!er)/, 'tempo', null, P(.3, null, null, null, 70)],
  [/\bfast\b(?!er)|\bquick\b|\bupbeat tempo\b/, 'tempo', null, P(.8, null, null, null, 150)]
 ];
 const ARCS = [[/\bwarm[\s-]*up\b|\bbuild(?:ing)?\s*up\b|\bramp\b/, 'rise', 'warm up'], [/\bpeak(?:\s*hour)?\b/, 'peak', 'peak hour'], [/\bcool[\s-]*down\b|\bwind[\s-]*down\b|\bunwind\b/, 'cooldown', 'cool down']];

 function matchArtists(name, lib) {
  const n = norm(name); if (n.length < 2) return [];
  const names = new Map();
  for (const t of lib) names.set(norm(t.artist), t.artist);
  return [...names].filter(([k]) => k.includes(n) || (k.length > 3 && n.includes(k))).map(([, v]) => v);
 }

 function parse(text, extra = {}) {
  const raw = String(text || '');
  let s = ' ' + raw.toLowerCase().replace(/[“”"]/g, '') + ' ';
  const lib = library(), chips = [];
  const out = { raw, chips, target: {}, bpm: null, bpmExplicit: false, minutes: null, count: null, key: null, camelot: null, similar: false, favOnly: false, neverPlayed: false, forgotten: false, include: [], exclude: [], arc: null, flow: false, peak: false, tempoMod: 0, recognized: false };
  const cut = re => { const m = re.exec(s); if (m) s = s.slice(0, m.index) + ' ' + s.slice(m.index + m[0].length); return m; };
  let m;
  // duration
  if ((m = cut(/\b(\d+(?:\.\d+)?)\s*(?:h|hr|hrs|hours?)\b(?:\s*(?:and\s*)?(\d+)\s*(?:m|mins?|minutes?)\b)?/))) out.minutes = Math.round(Number(m[1]) * 60 + (Number(m[2]) || 0));
  else if ((m = cut(/\b(?:half\s+an?\s+hour)\b/))) out.minutes = 30;
  else if ((m = cut(/\b(?:an?|one)\s+hour\b/))) out.minutes = 60;
  else if ((m = cut(/\b(\d+)\s*(?:m|mins?|minutes?)\b/))) out.minutes = Number(m[1]);
  if ((m = cut(/\b(\d+)\s*(?:songs?|tracks?|tunes?)\b/))) out.count = clamp(Number(m[1]), 1, 200);
  // bpm
  if ((m = cut(/~?\b(\d{2,3})\s*bpm\b/))) { out.bpm = clamp(Number(m[1]), 40, 220); out.bpmExplicit = true; }
  // key
  const letters = 'c d e f g a b'.split(' ');
  if ((m = cut(/\bin\s+([a-g])\s*(#|♯|b|♭|sharp|flat)?\s*(major|minor|maj|min|m)?\b/))) {
   let idx = [0, 2, 4, 5, 7, 9, 11][letters.indexOf(m[1])];
   if (/#|♯|sharp/.test(m[2] || '')) idx++; else if (/b|♭|flat/.test(m[2] || '')) idx--;
   idx = (idx + 12) % 12;
   const mode = /^(minor|min|m)$/.test(m[3] || '') ? 'minor' : 'major';
   out.key = { idx, mode }; out.camelot = camelotOf(idx, mode);
  } else if ((m = cut(/\b(1[0-2]|[1-9])([ab])\b/))) out.camelot = m[1] + m[2].toUpperCase();
  if (out.camelot) chips.push({ k: 'key', t: out.key ? 'key: ' + NOTES[out.key.idx] + ' ' + out.key.mode + ' (' + out.camelot + ')' : 'key: ' + out.camelot });
  // by / not artist
  if ((m = cut(/\bby\s+([a-z0-9&'.\- ]+?)(?=\s+(?:not|for|with|and|in|at|but|that|which)\b|\s*,|\s*$)/))) {
   const a = matchArtists(m[1], lib); if (a.length) { out.include.push(...a); chips.push({ k: 'artist', t: 'by ' + a.slice(0, 2).join(', ') }); }
  }
  while ((m = cut(/\b(?:not|no|without|except|skip)\s+([a-z0-9&'.\- ]+?)(?=\s+(?:for|with|and|in|at|but)\b|\s*,|\s*$)/))) {
   const a = matchArtists(m[1], lib); if (a.length) { out.exclude.push(...a); chips.push({ k: 'not', t: 'not ' + a.slice(0, 2).join(', ') }); }
  }
  // flags
  if (cut(/\b(?:more\s+like\s+(?:this|that|current)|similar(?:\s+to\s+(?:this|current))?|like\s+this)\b/)) { out.similar = true; chips.push({ k: 'sim', t: 'similar to current' }); }
  if (cut(/\bfavou?rites?\b|\bliked\b|\bloved\b|\bmy faves?\b/)) { out.favOnly = true; chips.push({ k: 'flag', t: '♥ favourites' }); }
  if (cut(/\bnever\s+played\b|\bnew\s+to\s+me\b|\bunheard\b|\bunplayed\b|\bundiscovered\b/)) { out.neverPlayed = true; chips.push({ k: 'flag', t: 'new to me' }); }
  if (cut(/\bforgotten\b|\bforgot\b|\bhaven'?t\s+(?:played|heard)\b|\bnot\s+played\s+in\s+a\s+while\b|\blong\s+time\b|\bdusty\b/)) { out.forgotten = true; chips.push({ k: 'flag', t: 'forgotten' }); }
  for (const [re, arc, label] of ARCS) if (cut(re)) { out.arc = arc === 'peak' ? 'steady' : arc; if (arc === 'peak') out.peak = true; chips.push({ k: 'arc', t: label }); break; }
  if (cut(/\bflow\b/)) { out.flow = true; chips.push({ k: 'arc', t: 'flow' }); }
  if (cut(/\bfaster\b|\bspeed\s*up\b/)) out.tempoMod = 1; else if (cut(/\bslower\b|\bslow\s*down\b/)) out.tempoMod = -1;
  // lexicon
  const profs = [];
  for (const [re, kind, label, prof] of LEX) {
   if (cut(re)) { profs.push(prof); if (label) chips.push({ k: kind, t: kind + ': ' + label }); else if (kind === 'tempo') chips.push({ k: 'tempo', t: prof.bpm < 100 ? 'slow' : 'fast' }); }
  }
  if (out.peak) profs.push(P(.92, null, .8, null, null));
  // combine dimensions
  for (const [dim, key] of [['e', 'energy'], ['v', 'valence'], ['d', 'dance'], ['b', 'bright'], ['bpm', 'bpm']]) {
   const vals = profs.map(p => p[dim]).filter(x => x != null);
   if (vals.length) out.target[key] = mean(vals);
  }
  if (out.bpm != null) out.target.bpm = out.bpm;
  if (out.tempoMod) {
   const base = out.target.bpm ?? (extra.cur ? F(extra.cur).bpm : 110);
   out.target.bpm = clamp(base * (out.tempoMod > 0 ? 1.15 : .85), 50, 200);
   out.target.energy = clamp((out.target.energy ?? (extra.cur ? F(extra.cur).energy : .5)) + .15 * out.tempoMod);
   chips.push({ k: 'tempo', t: out.tempoMod > 0 ? 'faster' : 'slower' });
  }
  if (out.target.energy != null) { const e = out.target.energy; chips.push({ k: 'energy', t: e < .4 ? 'energy ↓' : e > .7 ? 'energy ↑' : 'energy ~' }); }
  if (out.target.bpm != null) chips.push({ k: 'bpm', t: '~' + Math.round(out.target.bpm) + ' bpm' });
  if (out.minutes) chips.push({ k: 'dur', t: out.minutes >= 60 && out.minutes % 60 === 0 ? out.minutes / 60 + ' hr' : out.minutes + ' min' });
  if (out.count) chips.push({ k: 'dur', t: out.count + ' songs' });
  out.recognized = chips.length > 0;
  out.hasDims = Object.keys(out.target).length > 0 || !!out.camelot;
  return out;
 }

 /* ---------------- scoring ---------------- */
 const SP = (t, c) => { try { return window.AfterhoursSoundprint?.score(t, c) || { value: 0, confidence: 0, reason: null }; } catch { return { value: 0, confidence: 0, reason: null }; } };
 function scoreTrack(t, p, ctx) {
  const f = F(t), tg = p.target, h = histOf(ctx.j, t);
  let sum = 0, w = 0;
  const dim = (val, tv, wt) => { if (tv != null) { sum += wt * (1 - Math.min(1, Math.abs(val - tv) * 1.4)); w += wt; } };
  dim(f.energy, tg.energy, .35); dim(f.valence, tg.valence, .25); dim(f.danceability, tg.dance, .2); dim(f.brightness, tg.bright, .1);
  if (tg.bpm != null) {
   const d = Math.min(Math.abs(f.bpm - tg.bpm), Math.abs(f.bpm * 2 - tg.bpm) * 1.15, Math.abs(f.bpm / 2 - tg.bpm) * 1.15);
   const wt = p.bpmExplicit ? .6 : .25; sum += wt * Math.max(0, 1 - d / (p.bpmExplicit ? 35 : 45)); w += wt;
  }
  if (p.camelot) {
   const a = camNum(f.camelot), b = camNum(p.camelot); let k = 0;
   if (f.keyConfident === false) k = .5; // uncertain key: neither reward nor penalise
   else if (a && b) { const d = Math.min((a[0] - b[0] + 12) % 12, (b[0] - a[0] + 12) % 12); k = a[1] === b[1] ? [1, .6, .2][d] ?? 0 : d === 0 ? .6 : 0; }
   sum += .5 * k; w += .5;
  }
  if (p.similar && ctx.cur) { const c = compat(ctx.cur, t), fc = F(ctx.cur); sum += 1.2 * (.6 * c + .4 * (1 - Math.abs(fc.energy - f.energy))); w += 1.2; }
  let s = w ? sum / w : .5;
  const cf = confOf(t); if (w) s = cf * s + (1 - cf) * .5;
  if (favorites.has(t.id)) s += p.favOnly ? .05 : .08;
  s += (h.comp - .5) * .1 - h.skip * .2 + (real(t) ? 0 : Math.min(.15, h.count * .02));
  if (h.last && Date.now() - h.last < 20 * 60e3) s -= .15;
  if (p.forgotten && h.last) s += clamp((Date.now() - h.last) / (60 * 864e5)) * .2;
  { const sp = SP(t, ctx.sp); s += .12 * sp.value * sp.confidence; }
  s += Math.random() * .03;
  return s;
 }

 function selectTracks(p, ctx) {
  let pool = library().filter(t => !window.AfterhoursRest?.resting(t.id));
  if (ctx.cur && p.similar) pool = pool.filter(t => sonicKey(t) !== sonicKey(ctx.cur));
  const notes = [];
  const keep = (fn, note) => { const r = pool.filter(fn); if (r.length) pool = r; else notes.push(note); };
  if (p.include.length) { const set = new Set(p.include); keep(t => set.has(t.artist), 'artist not found'); }
  if (p.exclude.length) { const set = new Set(p.exclude); pool = pool.filter(t => !set.has(t.artist)); }
  if (p.favOnly) keep(t => favorites.has(t.id), 'no favourites yet');
  if (p.neverPlayed) { const r = pool.filter(t => !histOf(ctx.j, t).count); if (r.length) pool = r; else { pool = pool.slice().sort((a, b) => histOf(ctx.j, a).count - histOf(ctx.j, b).count).slice(0, Math.max(3, Math.ceil(pool.length / 3))); notes.push('everything played - showing least played'); } }
  if (p.forgotten) { const cut = Date.now() - 14 * 864e5; const r = pool.filter(t => { const h = histOf(ctx.j, t); return !h.last || h.last < cut; }); if (r.length) pool = r; else { pool = pool.slice().sort((a, b) => histOf(ctx.j, a).last - histOf(ctx.j, b).last).slice(0, Math.max(3, Math.ceil(pool.length / 2))); notes.push('showing longest unplayed'); } }
  const scored = pool.map(t => ({ t, s: scoreTrack(t, p, ctx) })).sort((a, b) => b.s - a.s);
  // length target
  const avg = mean(pool.map(t => t.duration || 210)) || 210;
  let n = p.count || (p.minutes ? Math.max(1, Math.round(p.minutes * 60 / avg)) : 20);
  n = Math.min(n, scored.length, MAX_FLOW);
  // greedy diversity-aware pick
  const picked = [], artistN = new Map(), left = scored.slice();
  while (picked.length < n && left.length) {
   let bi = 0, bs = -9;
   for (let i = 0; i < left.length; i++) { const v = left[i].s - .12 * (artistN.get(left[i].t.artist) || 0); if (v > bs) { bs = v; bi = i; } }
   const [x] = left.splice(bi, 1); picked.push(x); artistN.set(x.t.artist, (artistN.get(x.t.artist) || 0) + 1);
  }
  const guess = picked.filter(x => !real(x.t)).length;
  if (guess > picked.length / 2) notes.push(guess + ' of ' + picked.length + ' picked by history - play more to sharpen');
  return { picked, notes, scored };
 }

 /* ---------------- flow engine ---------------- */
 const MAX_FLOW = 200, MAX_POOL = 250; // beam search runs on the main thread
 function arcCurve(arc, i, n, base) {
  const t = n > 1 ? i / (n - 1) : 0;
  if (arc === 'rise') return .25 + .7 * t;
  if (arc === 'cooldown') return lerp(Math.max(.6, base ?? .85), .1, t);
  if (arc === 'steady') return base ?? .5;
  return .5 + .28 * Math.sin(t * Math.PI * 2.4 + .3);
 }
 /* Flow v2: beam search (width 6) over measured compat + learned transitions (opts.transition) +
    energy arc + continuity + diversity. opts.pins = {outputIndex: track} keeps exact positions
    (index counts the seed as 0). opts.keepAll keeps every pool entry (queue re-planning). */
 const writersOf = t => (t?.vault?.features?.writers || []).map(w => String(w.name || '').toLowerCase()).filter(Boolean);
 function buildFlow(seed, opts = {}) {
  const arc = opts.arc || 'wave', BEAM = opts.beam || 6, keepAll = !!opts.keepAll;
  let pool = (opts.pool || library()); if (!keepAll) pool = pool.filter(t => playable(t) && !window.AfterhoursRest?.resting(t.id));
  const seedKey = seed ? sonicKey(seed) : null;
  if (!keepAll) pool = pool.filter(t => sonicKey(t) !== seedKey);
  const n = Math.max(1, Math.min(opts.length || 20, pool.length + (seed ? 1 : 0), keepAll ? Infinity : MAX_FLOW));
  const base = opts.base ?? (seed ? F(seed).energy : undefined);
  const cache = new Map(), feat = new Map(), wr = new Map();
  const ft = t => { const k = sonicKey(t); let f = feat.get(k); if (!f) feat.set(k, f = F(t)); return f; };
  const wo = t => { let w = wr.get(t); if (!w) wr.set(t, w = writersOf(t)); return w; };
  const learned = typeof opts.transition === 'function' ? opts.transition : null;
  const cp = (a, b) => { const k = sonicKey(a) + '>' + sonicKey(b); let v = cache.get(k); if (v == null) { v = compat(a, b); if (learned) { try { const l = learned(a, b); if (l && l.confidence > 0) v += .35 * l.value * l.confidence; } catch {} } cache.set(k, v); } return v; };
  const fit = (t, i) => 1 - Math.min(1, Math.abs(ft(t).energy - arcCurve(arc, i, n, base)) * 1.5);
  const spc = window.AfterhoursSoundprint?.context?.(), spv = new Map(), spt = t => { let v = spv.get(t); if (v == null) { const r = SP(t, spc); spv.set(t, v = r.value * r.confidence); } return v; };
  if (!keepAll && pool.length > MAX_POOL) {
   // Keep pinned tracks, then take the best energy fits in turn from 12 points along the arc.
   const keep = new Set(Object.values(opts.pins || {}).filter(t => pool.includes(t)));
   const ranked = Array.from({ length: 12 }, (_, q) => { const i = Math.round(q * (n - 1) / 11); return pool.map(t => ({ t, v: fit(t, i) + Math.random() * .01 })).sort((a, b) => b.v - a.v); });
   const at = new Array(12).fill(0);
   for (let q = 0; keep.size < MAX_POOL; q = (q + 1) % 12) { const r = ranked[q]; while (at[q] < r.length && keep.has(r[at[q]].t)) at[q]++; if (at[q] < r.length) keep.add(r[at[q]].t); }
   pool = pool.filter(t => keep.has(t));
  }
  // hist = recent tracks, newest last. Artist spacing >= 3, no same-writer clumps.
  const step = (a, b, i, hist) => {
   let v = cp(a, b) * .6 + fit(b, i) * .4 + .06 * spt(b);
   const de = Math.abs(ft(a).energy - ft(b).energy); if (de > .25) v -= (de - .25) * .5;
   if (b.artist) for (let d = 1; d <= 3 && d <= hist.length; d++) if (hist[hist.length - d].artist === b.artist) { v -= [0, .45, .3, .15][d]; break; }
   const wb = wo(b); if (wb.length) for (let d = 1; d <= 2 && d <= hist.length; d++) { const wa = wo(hist[hist.length - d]); if (wa.length && wb.some(w => wa.includes(w))) { v -= d === 1 ? .2 : .1; break; } }
   return v;
  };
  const pins = new Map(); // outputIndex -> pool index
  const free = []; const used0 = new Array(pool.length).fill(false);
  for (const k in (opts.pins || {})) {
   const pos = +k, t = opts.pins[k]; if (!(pos >= (seed ? 1 : 0) && pos < n)) continue;
   const pi = pool.findIndex((x, j) => x === t && !used0[j]); if (pi < 0) continue;
   used0[pi] = true; pins.set(pos, pi);
  }
  pool.forEach((_, j) => { if (!used0[j]) free.push(j); });
  const rnd = pool.map(() => (Math.random() * 4294967296) >>> 0);
  const start = seed ? 1 : 0;
  // state: seq (pool idx), last track, score, usedFree (Set via array flags), hash
  let beam;
  const init = { seq: [], score: 0, used: new Uint8Array(pool.length), h: 0 };
  for (const j of pins.values()) init.used[j] = 1;
  const place = (st, j, pos) => {
   const prev = pos > 0 ? (pos === start && seed ? seed : pool[st.seq[st.seq.length - 1]]) : null;
   const hist = []; if (seed) hist.push(seed); for (let q = Math.max(0, st.seq.length - 3); q < st.seq.length; q++) hist.push(pool[st.seq[q]]);
   const hh = hist.slice(-3);
   const s = prev ? step(prev, pool[j], pos, hh) : fit(pool[j], 0);
   const used = st.used.slice(); used[j] = 1;
   return { seq: st.seq.concat(j), score: st.score + s, used, h: (st.h ^ rnd[j]) >>> 0 };
  };
  beam = [init];
  for (let pos = start; pos < n; pos++) {
   const next = new Map();
   for (const st of beam) {
    const cands = pins.has(pos) ? [pins.get(pos)] : free.filter(j => !st.used[j]);
    if (!cands.length) continue;
    for (const j of cands) {
     const ns = place(st, j, pos), last = ns.seq[ns.seq.length - 1], key = ns.h + ':' + last;
     const old = next.get(key); if (!old || ns.score > old.score) next.set(key, ns);
    }
   }
   beam = [...next.values()].sort((x, y) => y.score - x.score).slice(0, BEAM);
   if (!beam.length) break;
  }
  const best = beam[0];
  return (seed ? [seed] : []).concat(best ? best.seq.map(j => pool[j]) : []);
 }

 /* ---------------- running a vibe ---------------- */
 function summary(p, n, mins) {
  const bits = p.chips.filter(c => c.k !== 'dur').slice(0, 3).map(c => c.t.replace(/^(mood|activity|time|energy): /, ''));
  return (bits.join(' · ') || 'Mix') + ' · ' + n + ' tracks' + (mins ? ' · ' + mins + ' min' : '');
 }
 function runParsed(p, opts = {}) {
  if (window.AfterhoursPersonalSearch?.parseIntent(p.raw)) { window.AfterhoursPersonalSearch.open(p.raw); return null; }
  const cur = typeof current !== 'undefined' ? current : null;
  const ctx = { j: journal(), cur, sp: window.AfterhoursSoundprint?.context?.() };
  if (p.similar && !cur) { toast('Play something first, then ask for more like it'); return null; }
  const bt = brainPicks(p), { picked, notes } = bt.length >= 3 ? { picked: bt, notes: [] } : selectTracks(p, ctx);
  if (!picked.length) { toast('Nothing playable to build from yet'); return null; }
  const pool = picked.map(x => x.t);
  const seed = p.similar && cur ? cur : picked[0].t;
  const base = p.peak ? .9 : p.target.energy;
  const arc = p.arc || (p.hasDims ? 'steady' : 'wave');
  let seq = buildFlow(seed, { length: pool.length + 1, arc, pool, base });
  if (p.similar && cur) seq = seq.slice(1);
  if (!seq.length) seq = pool;
  if (bt.length >= 3) { const keep = new Set(pool.map(t => t.id)); seq = seq.filter(t => keep.has(t.id)); for (const t of pool) if (!seq.includes(t)) seq.push(t); }
  const ids = seq.map(t => t.id), first = trackBy(ids[0]);
  AfterhoursQueue.set(ids.slice(1)); window.AfterhoursInsight?.picked(ids, 'ask');
  persist(); renderQueue();
  playTrack(first);
  const mins = Math.round(seq.reduce((a, t) => a + (t.duration || 0), 0) / 60);
  const why = seq.slice(0, 6).map(t => SP(t, ctx.sp).reason).find(Boolean);
  toast('✦ ' + summary(p, seq.length, mins || null) + (notes.length ? ' (' + notes[0] + ')' : '') + (why ? ' · ' + why : ''));
  return { tracks: seq, chips: p.chips, reason: why || null };
 }
 // ✦ Brain picked specific library tracks by name (most tracks have no audio measurements): use them as the pool.
 function brainPicks(p) { const ids = p?.brainTracks || []; if (!ids.length) return []; const cur = typeof current !== 'undefined' ? current : null; return ids.map(trackBy).filter(t => t && playable(t) && t.id !== cur?.id && !window.AfterhoursRest?.resting(t.id)).map(t => ({ t })); }
 // Plan a flow for a vibe without touching playback (used by Brain's local fallback for "queue …").
 function preview(text, n) {
  const personal = window.AfterhoursPersonalSearch?.preview(text, n); if (personal) return personal;
  const cur = typeof current !== 'undefined' ? current : null, p = parse(text, { cur });
  const bt = brainPicks(p), { picked } = bt.length >= 3 ? { picked: bt } : selectTracks(p, { j: journal(), cur, sp: window.AfterhoursSoundprint?.context?.() });
  if (!picked.length) return [];
  const pool = picked.map(x => x.t), seq = buildFlow(p.similar && cur ? cur : pool[0], { length: pool.length + 1, arc: p.arc || (p.hasDims ? 'steady' : 'wave'), pool, base: p.peak ? .9 : p.target.energy });
  const inQ = new Set(queueNow()), keep = bt.length >= 3 ? new Set(pool.map(t => t.id)) : null; return (seq.length ? seq : pool).filter(t => !keep || keep.has(t.id)).filter(t => t.id !== cur?.id && !inQ.has(t.id)).slice(0, n || p.count || 8);
 }
 function vibe(text, opts = {}) {
  if (window.AfterhoursPersonalSearch?.parseIntent(text)) { window.AfterhoursPersonalSearch.open(text); return null; }
  const cur = typeof current !== 'undefined' ? current : null;
  const p = parse(text, { cur });
  if (opts.minutes && !p.minutes) p.minutes = opts.minutes;
  if (opts.similar) { p.similar = true; }
  return runParsed(p, opts);
 }
 function runFlow(arc, label) {
  const cur = typeof current !== 'undefined' ? current : null;
  const lib = library(); if (!lib.length) return toast('Nothing playable yet');
  let pool = lib, base;
  if (arc === 'peak') { const e = lib.slice().sort((a, b) => F(b).energy - F(a).energy); pool = e.slice(0, Math.max(3, Math.ceil(e.length * .6))); base = .9; arc = 'steady'; }
  const seed = cur || (arc === 'cooldown' ? lib.slice().sort((a, b) => F(b).energy - F(a).energy)[0] : arc === 'rise' ? lib.slice().sort((a, b) => F(a).energy - F(b).energy)[0] : lib[0]);
  const seq = buildFlow(seed, { length: 20, arc, pool, base });
  const rest = (cur ? seq.slice(1) : seq).map(t => t.id);
  window.AfterhoursInsight?.picked(rest, 'ask');
  if (cur) { AfterhoursQueue.set(rest); persist(); renderQueue(); }
  else { AfterhoursQueue.set(rest.slice(1)); persist(); renderQueue(); playTrack(trackBy(rest[0])); }
  toast('✦ ' + label + ' · ' + seq.length + ' tracks, harmonically ordered');
 }

 /* ---------------- smart context ---------------- */
 function hourLabel(h) { return ((h + 11) % 12 + 1) + (h < 12 ? ' AM' : ' PM'); }
 function suggestNow() {
  const now = new Date(), h = now.getHours(), dow = now.getDay(), weekend = dow === 0 || dow === 6, fri = dow === 5;
  const j = journal(), ev = (j.events || []).filter(e => e && Number.isFinite(e.localHour));
  const circ = (a, b) => Math.min((a - b + 24) % 24, (b - a + 24) % 24);
  const near = ev.filter(e => circ(e.localHour, h) <= 1);
  const days = new Set(near.map(e => new Date(e.startedAt).toDateString()));
  let mins = 30;
  if (near.length) mins = clamp(Math.round(near.reduce((a, e) => a + (e.listenedSeconds || 0), 0) / Math.max(1, days.size) / 60 / 5) * 5, 15, 90);
  const hours = new Array(24).fill(0); ev.forEach(e => { hours[e.localHour] += e.listenedSeconds || 0; });
  let peak = -1, pv = 0; for (let i = 0; i < 24; i++) { const v = hours[i] + .5 * (hours[(i + 23) % 24] + hours[(i + 1) % 24]); if (v > pv) { pv = v; peak = i; } }
  const out = [];
  // 1: time of day
  const tod = h >= 5 && h < 10 ? ['Soft morning', 'soft morning calm', 25] : h >= 10 && h < 17 ? [weekend ? 'Easy afternoon' : 'Deep focus stretch', weekend ? 'chill happy afternoon' : 'focus', 45] :
   h >= 17 && h < 21 ? [fri || weekend ? 'Golden hour lift' : 'Golden hour wind-down', fri || weekend ? 'upbeat evening' : 'chill evening', 35] : h >= 21 || h < 1 ? ['Late-night drift', 'chill late night', 40] : ['Sleepless ambient', 'sleep calm', 30];
  const m1 = near.length ? mins : tod[2];
  out.push({ label: tod[0], minutes: m1, text: tod[1] + ' ' + m1 + ' min', why: 'time of day' });
  // 2: personal pattern
  const counts = new Map(); near.forEach(e => counts.set(e.trackKey, (counts.get(e.trackKey) || 0) + 1));
  const fav = [...counts].sort((a, b) => b[1] - a[1])[0];
  const lib = library(), seedTrack = fav && lib.find(t => sonicKey(t) === fav[0]);
  if (seedTrack) out.push({ label: 'Your ' + hourLabel(h) + ' regulars', minutes: mins, text: 'more like this ' + mins + ' min', seedKey: fav[0], why: 'history' });
  else if (peak >= 0 && pv > 0 && circ(peak, h) > 1) out.push({ label: 'Warm-up to your ' + hourLabel(peak) + ' peak', minutes: 25, text: 'warm up 25 min', why: 'history' });
  else out.push({ label: weekend ? 'Weekend wander' : dow === 1 ? 'Monday gentle start' : 'Midweek reset', minutes: 30, text: weekend ? 'happy dreamy 30 min' : dow === 1 ? 'calm focus 30 min' : 'upbeat 30 min', why: 'day of week' });
  // 3: something fresh
  const stale = lib.some(t => !histOf(j, t).count);
  out.push(stale ? { label: 'New to you', minutes: 30, text: 'never played 30 min', why: 'fresh' } : { label: 'Forgotten gems', minutes: 30, text: 'forgotten 30 min', why: 'dusty' });
  try {
   const top = window.AfterhoursDiscoveryAdapter?.topArtist?.(), name = typeof top === 'string' ? top : top?.artist || top?.name;
   if (name) { const n = lib.filter(t => t.artist === name).length; if (n < 5) out[2] = { label: 'Grow: more ' + name, minutes: 0, grow: name, why: 'few tracks' }; }
  } catch {}
  return out.slice(0, 3);
 }
 function runSuggestion(s) {
  if (s.grow) return growHandoff(s.grow, true);
  if (s.seedKey) { const t = library().find(x => sonicKey(x) === s.seedKey); if (t) { const p = parse('similar ' + s.minutes + ' min', { cur: t }); const cur = typeof current !== 'undefined' ? current : null; p.similar = true; return runParsedWith(p, t); } }
  return vibe(s.text);
 }
 function runParsedWith(p, seedTrack) {
  const ctx = { j: journal(), cur: seedTrack };
  const { picked } = selectTracks(p, ctx);
  const pool = [seedTrack, ...picked.map(x => x.t)].filter((t, i, a) => a.findIndex(x => sonicKey(x) === sonicKey(t)) === i);
  const seq = buildFlow(seedTrack, { length: pool.length, arc: 'steady', pool, base: F(seedTrack).energy });
  AfterhoursQueue.set(seq.slice(1).map(t => t.id)); window.AfterhoursInsight?.picked(seq.slice(1).map(t => t.id), 'ask'); persist(); renderQueue(); playTrack(seedTrack);
  toast('✦ More like ' + seedTrack.title + ' · ' + seq.length + ' tracks');
  return { tracks: seq, chips: p.chips };
 }

 /* ---------------- fuzzy ---------------- */
 function fzTok(q, s) {
  if (!q) return 0;
  let qi = 0, score = 0, last = -2;
  for (let i = 0; i < s.length && qi < q.length; i++) {
   if (s[i] === q[qi]) { let b = 1; if (i === 0) b += 3; else if (/[\s\-_.(\[&]/.test(s[i - 1])) b += 3; if (last === i - 1) b += 2; score += b; last = i; qi++; }
  }
  if (qi < q.length) return -1;
  return score - s.length * .02 + (s.includes(q) ? 8 : 0) + (s.startsWith(q) ? 6 : 0);
 }
 function fuzzy(q, fields) {
  const toks = q.toLowerCase().split(/\s+/).filter(Boolean); if (!toks.length) return -1;
  let total = 0;
  for (const tk of toks) {
   let best = -1;
   for (const [str, wt] of fields) { const v = fzTok(tk, String(str ?? '').toLowerCase()); if (v >= 0) best = Math.max(best, v * wt); }
   if (best < 0) return -1; total += best;
  }
  return total;
 }

 /* ---------------- commands ---------------- */
 const click = id => document.getElementById(id)?.click();
 function commands() {
  const cur = typeof current !== 'undefined' ? current : null;
  const c = [
   { id: 'pp', t: audio.paused ? 'Play' : 'Pause', k: 'play pause toggle resume stop', h: 'Space', ic: audio.paused ? '▶' : '❚❚', run: () => click('play') },
   { id: 'next', t: 'Next track', k: 'next skip forward', ic: '⏭', run: () => click('next') },
   { id: 'prev', t: 'Previous track', k: 'previous prev back', ic: '⏮', run: () => click('prev') },
   { id: 'shuf', t: 'Shuffle ' + (settings.shuffle ? 'off' : 'on'), k: 'shuffle random', ic: '⤮', run: () => { click('shuffle'); toast('Shuffle ' + (settings.shuffle ? 'on' : 'off')); } },
   { id: 'rep', t: 'Repeat ' + (settings.repeat ? 'off' : 'on'), k: 'repeat loop', ic: '↻', run: () => { click('repeat'); toast('Repeat ' + (settings.repeat ? 'on' : 'off')); } },
   { id: 'like', t: cur && favorites.has(cur.id) ? 'Unlike current track' : 'Like current track', k: 'like favourite favorite heart love current', ic: '♥', run: () => { if (!cur) return toast('Nothing playing'); fav(cur); toast(favorites.has(cur.id) ? '♥ Added to favourites' : 'Removed from favourites'); } },
   { id: 'more', t: 'More like this', k: 'more like this similar', ic: '✦', run: () => vibe('more like this') },
   { id: 'flow', t: 'Flow from current track', k: 'flow harmonic mix continue', ic: '〰', run: () => runFlow('wave', 'Flow') },
   { id: 'warm', t: 'Warm up (rising energy)', k: 'warm up build rise', ic: '◢', run: () => runFlow('rise', 'Warm up') },
   { id: 'peak', t: 'Peak hour (high energy)', k: 'peak hour high energy', ic: '▲', run: () => runFlow('peak', 'Peak hour') },
   { id: 'cool', t: 'Cool down (falling energy)', k: 'cool down wind down', ic: '◣', run: () => runFlow('cooldown', 'Cool down') },
   { id: 'void', t: 'Open The Void', k: 'void visualizer visual', ic: '◉', run: () => window.AfterhoursVoid?.open() },
   { id: 'galaxy', t: 'Open Sonic Galaxy', k: 'galaxy map sonic 3d', ic: '✺', run: () => window.AfterhoursGalaxy?.open() },
   { id: 'sleep', t: 'Sleep timer', k: 'sleep timer', ic: '☾', run: () => click('sleepTimerBtn') },
   { id: 'clear', t: 'Clear queue', k: 'clear queue empty', ic: '✕', run: () => { AfterhoursQueue.set([]); persist(); renderQueue(); toast('Queue cleared'); } },
   { id: 'studio', t: 'Go to Mix studio', k: 'mix studio go', ic: '▤', run: () => document.querySelector('[data-view="studio"]')?.click() },
   { id: 'new', t: 'Play new arrivals', k: 'new arrivals recent added latest', ic: '✚', run: () => { const n = newArrivals(); if (!n.length) return toast('No new arrivals this week'); const ids = n.map(t => t.id); AfterhoursQueue.set(ids.slice(1)); persist(); renderQueue(); playTrack(trackBy(ids[0])); toast('✦ ' + n.length + ' new arrivals'); } },
   { id: 'radar', t: 'Discovery radar', k: 'discovery radar discover new music', ic: '◎', run: () => window.AfterhoursRadar?.open() },
   { id: 'findnew', t: 'Find new music', k: 'find new music discover songs artists', ic: '◎', run: () => window.AfterhoursRadar?.open() },
   { id: 'reqstatus', t: 'Request status', k: 'request status pipeline import queue', ic: '◎', run: () => window.AfterhoursRadar?.open({ tab: 'requests' }) },
   { id: 'smart', t: 'Smart shuffle ' + (smartOn() ? 'off' : 'on'), k: 'smart shuffle oracle', ic: '⚡', run: () => { setSmart(!smartOn()); toast('Smart shuffle ' + (smartOn() ? 'on' : 'off')); } }
  ];
  if (typeof AfterhoursVault !== 'undefined' && AfterhoursVault.lock) c.push({ id: 'lock', t: 'Lock vault', k: 'lock vault secure', ic: '🔒', run: () => { AfterhoursVault.lock(); toast('Vault locked'); } });
  return c;
 }

 /* ---------------- UI ---------------- */
 const el = (tag, cls, html) => { const n = document.createElement(tag); if (cls) n.className = cls; if (html != null) n.innerHTML = html; return n; };
 const css = `
 @property --or-a{syntax:'<angle>';inherits:false;initial-value:0deg}
 @keyframes orSpin{to{--or-a:360deg}}
 @keyframes orIn{from{opacity:0;transform:translateY(-14px) scale(.98)}to{opacity:1;transform:none}}
 .or-root{position:fixed;inset:0;z-index:90;display:none;align-items:flex-start;justify-content:center;padding:11vh 16px 16px}
 .or-root.open{display:flex}
 .or-back{position:absolute;inset:0;background:radial-gradient(circle at 50% 20%,#0006,#000a);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px)}
 .or-panel{position:relative;width:min(680px,100%);padding:1.5px;border-radius:22px;background:conic-gradient(from var(--or-a),var(--accent),#7af0ff,#d68cff,#ffb36b,var(--accent));animation:orSpin 10s linear infinite,orIn .28s cubic-bezier(.2,1.1,.3,1);box-shadow:0 30px 90px -20px #000c,0 0 60px -20px var(--accent)}
 .or-panel.thinking{animation:orSpin 1.1s linear infinite;box-shadow:0 30px 90px -20px #000c,0 0 80px -6px var(--accent)}
 .or-in{background:linear-gradient(#141418f2,#0e0e12f5);backdrop-filter:blur(26px) saturate(1.5);-webkit-backdrop-filter:blur(26px) saturate(1.5);border-radius:21px;overflow:hidden;display:flex;flex-direction:column;max-height:min(70vh,640px)}
 .or-top{display:flex;align-items:center;gap:12px;padding:16px 18px 10px}
 .or-top b{font:700 22px 'Space Grotesk',sans-serif;background:linear-gradient(135deg,var(--accent),#7af0ff,#d68cff);-webkit-background-clip:text;background-clip:text;color:transparent}
 .or-input{flex:1;min-width:0;background:none!important;border:0!important;outline:0!important;box-shadow:none!important;color:var(--text);font:500 20px 'DM Sans',sans-serif;padding:6px 0!important}
 .or-input::placeholder{color:#8a8a95}
 .or-kbd{font:600 11px 'Space Grotesk',sans-serif;color:var(--muted);border:1px solid #ffffff22;border-radius:6px;padding:3px 7px}
 .or-chips{display:flex;flex-wrap:wrap;gap:6px;padding:0 18px 10px;min-height:0}
 .or-chips:empty{display:none}
 .or-chips span{font:600 12px 'DM Sans',sans-serif;padding:4px 10px;border-radius:99px;background:#ffffff12;border:1px solid #ffffff1c;color:var(--text);animation:orIn .25s both}
 .or-chips span.mood,.or-chips span.activity,.or-chips span.time{border-color:color-mix(in srgb,var(--accent) 60%,transparent);color:var(--accent)}
 .or-chips span.bpm,.or-chips span.key,.or-chips span.tempo{border-color:#7af0ff77;color:#7af0ff}
 .or-chips span.dur{border-color:#ffb36b88;color:#ffb36b}
 .or-chips span.energy,.or-chips span.arc,.or-chips span.sim{border-color:#d68cff88;color:#d68cff}
 .or-list{overflow:auto;border-top:1px solid #ffffff14;padding:6px 8px 8px;overscroll-behavior:contain}
 .or-g{font:700 10.5px 'DM Sans',sans-serif;letter-spacing:1.6px;text-transform:uppercase;color:var(--muted);margin:10px 10px 5px}
 .or-row{display:flex;align-items:center;gap:12px;width:100%;text-align:left;padding:8px 10px;border-radius:12px;border:1px solid transparent;background:none;color:var(--text);cursor:pointer}
 .or-row.sel{background:#ffffff14;border-color:#ffffff1c}
 .or-row .or-ic{width:38px;height:38px;border-radius:10px;display:grid;place-items:center;background:#ffffff12;font-size:16px;flex:none}
 .or-row .or-art .art{width:38px;min-width:38px;font-size:15px;border-radius:9px}
 .or-row .or-tx{flex:1;min-width:0;display:flex;flex-direction:column}
 .or-row .or-tx b{font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
 .or-row .or-tx small{color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
 .or-row .or-meta{font:600 11px 'Space Grotesk',sans-serif;color:#7af0ff;border:1px solid #7af0ff44;border-radius:99px;padding:3px 8px;white-space:nowrap}
 .or-row .or-act{display:none;gap:6px}
 .or-row.sel .or-act{display:flex}
 .or-row .or-act i{font:600 11px 'DM Sans',sans-serif;font-style:normal;color:var(--muted);border:1px solid #ffffff22;border-radius:6px;padding:2px 6px;white-space:nowrap}
 .or-row.vibe .or-ic{background:linear-gradient(135deg,var(--accent),#7af0ff,#d68cff);color:#111;font-weight:700}
 .or-sug{display:flex;flex-wrap:wrap;gap:8px;padding:2px 8px 6px}
 .or-sug .or-chip{display:inline-flex;align-items:center;gap:8px;padding:9px 14px;border-radius:99px;border:1px solid #ffffff22;background:#ffffff0e;color:var(--text);cursor:pointer;font:600 14px 'DM Sans',sans-serif}
 .or-sug .or-chip small{color:var(--accent);font-weight:600}
 .or-sug .or-chip.sel{background:color-mix(in srgb,var(--accent) 22%,transparent);border-color:var(--accent)}
 .or-empty{color:var(--muted);padding:18px 12px;text-align:center}
 .or-foot{display:flex;gap:14px;flex-wrap:wrap;padding:9px 18px;border-top:1px solid #ffffff10;color:var(--muted);font-size:11.5px}
 .or-foot kbd{font:600 10.5px 'Space Grotesk',sans-serif;border:1px solid #ffffff22;border-radius:5px;padding:1px 5px;margin-right:3px}
 .or-x{display:none;flex:none;width:44px;height:44px;border-radius:50%;border:1px solid #ffffff22;background:#ffffff10;color:inherit;cursor:pointer;font-size:16px}
 @media (max-width:820px){
  .or-x{display:grid;place-items:center}
  .or-root{padding:0;align-items:flex-start}
  .or-panel{width:100%;border-radius:0 0 22px 22px;padding:0 1.5px 1.5px}
  .or-in{border-radius:0 0 21px 21px;max-height:78vh;padding-top:env(safe-area-inset-top)}
  .or-input{font-size:18px}.or-kbd,.or-foot{display:none}
  .or-row .or-act{display:none!important}
 }
 @media (prefers-reduced-motion:reduce){.or-panel,.or-chips span{animation:none}.or-panel.thinking{animation:orSpin 4s linear infinite}}
 `;
 let root, panel, input, chipsEl, listEl, built = false, isOpen = false, items = [], sel = 0, prevFocus = null, thinking = false;

 function build() {
  if (built) return; built = true;
  document.head.appendChild(el('style', null, css));
  root = el('div', 'or-root');
  root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-label', 'Oracle command palette');
  root.innerHTML = `<div class="or-back"></div><div class="or-panel"><div class="or-in">
   <div class="or-top"><b>⌘</b><input class="or-input" type="text" autocomplete="off" autocorrect="off" spellcheck="false" placeholder="Say a vibe, search, or type > for commands" aria-label="Ask Oracle"><span class="or-kbd">esc</span><button type="button" class="or-x" aria-label="Close">✕</button></div>
   <div class="or-chips" aria-live="polite"></div><div class="or-list" role="listbox"></div>
   <div class="or-foot"><span><kbd>↑↓</kbd>navigate</span><span><kbd>↵</kbd>play / run</span><span><kbd>⇧↵</kbd>queue next</span><span><kbd>tab</kbd>next group</span><span><kbd>&gt;</kbd>commands</span></div>
  </div></div>`;
  document.body.appendChild(root);
  panel = root.querySelector('.or-panel'); input = root.querySelector('.or-input'); chipsEl = root.querySelector('.or-chips'); listEl = root.querySelector('.or-list');
  root.querySelector('.or-back').onclick = close;
  root.querySelector('.or-x').onclick = close;
  input.addEventListener('input', refresh);
  input.addEventListener('keydown', onKey);
  listEl.addEventListener('click', e => { const r = e.target.closest('[data-i]'); if (!r) return; sel = Number(r.dataset.i); const act = e.target.closest('[data-act]')?.dataset.act; activate({ shift: act === 'queue' }); });
  listEl.addEventListener('mousemove', e => { const r = e.target.closest('[data-i]'); if (r && Number(r.dataset.i) !== sel) { sel = Number(r.dataset.i); markSel(false); } });
 }

 function trackItem(t, why) {
  const f = F(t);
  return { type: 'track', t, title: t.title, sub: t.artist + (t.album ? ' · ' + t.album : ''), meta: real(t) ? Math.round(f.bpm) + ' bpm' + (f.keyConfident !== false ? ' · ' + f.camelot : '') : '', art: art(t) };
 }

 function compute(qRaw) {
  const q = qRaw.trim(), groups = [];
  const cmdOnly = q.startsWith('>'), qq = cmdOnly ? q.slice(1).trim() : q;
  const cmds = commands();
  const cmdItems = (filter) => cmds.map(c => ({ c, s: filter ? fuzzy(filter, [[c.t, 1], [c.k, .7]]) : 0 })).filter(x => x.s >= 0).sort((a, b) => b.s - a.s).map(x => ({ type: 'cmd', c: x.c, title: x.c.t, sub: x.c.h || '', ic: x.c.ic }));
  if (!q) {
   const sug = suggestNow();
   groups.push({ name: 'For right now', chips: true, items: sug.map(s => ({ type: 'sug', s, title: s.label, small: s.minutes ? s.minutes + ' min' : 'discover' })) });
   const na = newArrivals();
   if (na.length) groups.push({ name: 'New arrivals', items: [{ type: 'newarr', title: 'Play new arrivals', sub: na.length + ' added recently · ' + na.slice(0, 2).map(t => t.title).join(', '), ic: '✚' }] });
   groups.push({ name: 'Do', items: cmdItems('').slice(0, 7) });
   return groups;
  }
  if (cmdOnly) { groups.push({ name: 'Do', items: cmdItems(qq) }); return groups; }
  const personal = window.AfterhoursPersonalSearch?.parseIntent(q);
  if (personal) {
   clearTimeout(acq.timer); acq.want = '';
   return [{ name: 'Private search', items: [{ type: 'personal', text: q, title: personal.history ? 'Revisit your real listening history' : 'Build an evidence-based mix', sub: 'Review dates and matching tracks on this device', ic: '◴' }] }];
  }
  const cur = typeof current !== 'undefined' ? current : null;
  const gm = /^(?:find more(?: by)?|discover|grow|find)\s+(.+)$/i.exec(q);
  if (gm) groups.push({ name: 'Grow', items: [{ type: 'grow', text: gm[1].trim(), artist: /^find more|^grow/i.test(q), title: (/^find more|^grow/i.test(q) ? 'Find more by ' : 'Discover ') + gm[1].trim(), sub: 'Opens Discovery - you approve every recording', ic: '✚' }] });
  if (window.AfterhoursPersonalSearch?.isPrivateDraft(q)) { clearTimeout(acq.timer); acq.want = ''; }
  const p = parse(q, { cur });
  const doItems = cmdItems(qq).filter(i => fuzzy(qq, [[i.c.t, 1]]) >= 0 || qq.length > 2).slice(0, 4);
  const exact = doItems.length && fuzzy(qq, [[doItems[0].c.t, 1]]) >= 0 && (norm(doItems[0].c.t).startsWith(norm(qq)) || norm(doItems[0].c.k).split('').length && doItems[0].c.k.split(' ').includes(qq.toLowerCase()));
  const vibeItem = p.recognized ? { type: 'vibe', p, title: 'Play vibe “' + q + '”', sub: p.chips.map(c => c.t).join(' · '), ic: '✦' } : null;
  const dg = [];
  // ✦ Brain (LLM gateway) reads free-form requests into measured targets; the local engine still picks tracks.
  const brainItem = window.AfterhoursBrain?.connected?.() && q.trim().length >= 3 ? { type: 'brain', text: q.trim(), title: '✦ Brain: “' + q.trim() + '”', sub: p.recognized ? 'Let the AI read the whole request, then build a measured flow' : 'AI reads your request · local engine picks measured tracks', ic: '✦' } : null;
  if (brainItem && !p.recognized && !exact) dg.push(brainItem);
  if (vibeItem && !exact) dg.push(vibeItem);
  dg.push(...doItems.filter(i => !(p.flow && i.c.id === 'flow' && false)));
  if (vibeItem && exact) dg.push(vibeItem);
  if (brainItem && (p.recognized || exact)) dg.splice(Math.min(dg.length, 1), 0, brainItem);
  if (dg.length) groups.push({ name: 'Do', items: dg.slice(0, 5) });
  const lib = library();
  const ts = lib.map(t => ({ t, s: fuzzy(q, [[t.title, 1], [t.artist, .8], [t.album, .5]]) })).filter(x => x.s >= 0).sort((a, b) => b.s - a.s).slice(0, 7);
  if (ts.length) groups.push({ name: 'Tracks', items: ts.map(x => trackItem(x.t)) });
  const am = new Map(); for (const t of lib) { const k = t.artist; if (!k) continue; am.set(k, (am.get(k) || 0) + 1); }
  const as = [...am].map(([a, n]) => ({ a, n, s: fuzzy(q, [[a, 1]]) })).filter(x => x.s >= 0).sort((a, b) => b.s - a.s).slice(0, 4);
  if (as.length) groups.push({ name: 'Artists', items: as.map(x => ({ type: 'artist', a: x.a, title: x.a, sub: x.n + (x.n === 1 ? ' track' : ' tracks') + ' · play flow', ic: '♪' })) });
  const wl = (typeof requestedRows !== 'undefined' ? requestedRows : []).filter(t => !playable(t)).map(t => ({ t, s: fuzzy(q, [[t.title, 1], [t.artist, .8]]) })).filter(x => x.s >= 0).sort((a, b) => b.s - a.s).slice(0, 4);
  if (wl.length) groups.push({ name: 'Wishlist', items: wl.map(x => ({ type: 'wish', title: x.t.title, sub: x.t.artist + ' · not in library yet', ic: '◌' })) });
  const ps = (playlists || []).map(pl => ({ pl, s: fuzzy(q, [[pl.name, 1]]) })).filter(x => x.s >= 0).sort((a, b) => b.s - a.s).slice(0, 4);
  const qt = (/^(.+?)\s+(?:-|–|by)\s+(.+)$/i.exec(q) || [])[1] || q;
  if (q.length >= 3 && !window.AfterhoursPersonalSearch?.isPrivateDraft(q) && window.AfterhoursStats?.metadata && !lib.some(t => norm(t.title) === norm(qt) || (norm(qt).length > 3 && norm(t.title).includes(norm(qt))))) {
   acqSchedule(q);
   const rows = acq.q === q ? acq.items.map(r => ({ type: 'acq', r, st: acqState(r), title: r.title, sub: r.artist + ' · ' + (r.duration ? fmt(r.duration) : 'duration unknown') + (r.releases?.[0]?.title ? ' · ' + r.releases[0].title : '') + (acqState(r) ? ' · ' + acqState(r) : ' · Enter to request'), ic: '⬇' })) : [];
   if (!rows.length) rows.push({ type: 'info', title: acq.q === q && acq.status === 'error' ? acq.msg : acq.q === q ? 'No other versions found online' : 'Searching public music metadata…', ic: '⬇' });
   groups.push({ name: 'Get this song', items: rows });
  }
  if (ps.length) groups.push({ name: 'Playlists', items: ps.map(x => ({ type: 'pl', pl: x.pl, title: x.pl.name, sub: (x.pl.ids?.length || 0) + ' tracks', ic: '☰' })) });
  return groups;
 }

 function refresh() {
  const q = input.value;
  const cur = typeof current !== 'undefined' ? current : null;
  const p = q.trim() && !q.trim().startsWith('>') && !window.AfterhoursPersonalSearch?.parseIntent(q) ? parse(q, { cur }) : null;
  chipsEl.innerHTML = p ? p.chips.map(c => `<span class="${esc(c.k)}">${esc(c.t)}</span>`).join('') : '';
  const groups = compute(q);
  items = []; let html = '';
  for (const g of groups) {
   if (!g.items.length) continue;
   html += `<div class="or-g">${esc(g.name)}</div>`;
   if (g.chips) html += '<div class="or-sug">';
   for (const it of g.items) {
    it.group = g.name; const i = items.push(it) - 1;
    if (it.type === 'sug') html += `<button class="or-chip" data-i="${i}" role="option">${esc(it.title)} <small>${it.small ? '· ' + esc(it.small) : ''}</small></button>`;
    else if (it.type === 'track') html += `<div class="or-row" data-i="${i}" role="option"><span class="or-art">${it.art}</span><span class="or-tx"><b>${esc(it.title)}</b><small>${esc(it.sub)}</small></span>${it.meta ? `<span class="or-meta" title="bpm · key">${esc(it.meta)}</span>` : ''}<span class="or-act"><i data-act="play">↵ play</i><i data-act="queue">⇧↵ next</i></span></div>`;
    else html += `<div class="or-row ${it.type === 'vibe' ? 'vibe' : ''}" data-i="${i}" role="option"><span class="or-ic">${esc(it.ic || '•')}</span><span class="or-tx"><b>${esc(it.title)}</b>${it.sub ? `<small>${esc(it.sub)}</small>` : ''}</span></div>`;
   }
   if (g.chips) html += '</div>';
  }
  listEl.innerHTML = html || '<div class="or-empty">No matches. Try “chill late night 20 min” or “120 bpm hype”.</div>';
  sel = Math.min(sel, Math.max(0, items.length - 1)); if (!items.length) sel = 0;
  if (input.dataset.last !== q) { sel = 0; input.dataset.last = q; }
  markSel(true);
 }
 function markSel(scroll) {
  listEl.querySelectorAll('.sel').forEach(n => n.classList.remove('sel'));
  const n = listEl.querySelector(`[data-i="${sel}"]`); if (n) { n.classList.add('sel'); n.setAttribute('aria-selected', 'true'); if (scroll !== false) n.scrollIntoView({ block: 'nearest' }); }
 }
 function onKey(e) {
  if (e.key === 'Escape') { e.preventDefault(); close(); return; }
  if (e.key === 'ArrowDown') { e.preventDefault(); if (items.length) { sel = (sel + 1) % items.length; markSel(); } }
  else if (e.key === 'ArrowUp') { e.preventDefault(); if (items.length) { sel = (sel - 1 + items.length) % items.length; markSel(); } }
  else if (e.key === 'Tab') {
   e.preventDefault(); if (!items.length) return;
   const names = [...new Set(items.map(i => i.group))], gi = names.indexOf(items[sel].group), ng = names[(gi + (e.shiftKey ? -1 : 1) + names.length) % names.length];
   sel = items.findIndex(i => i.group === ng); markSel();
  } else if (e.key === 'Enter') { e.preventDefault(); activate({ shift: e.shiftKey }); }
 }
 function activate({ shift } = {}) {
  const it = items[sel]; if (!it) return;
  if (it.type === 'track') {
   if (shift) { AfterhoursQueue.first([it.t.id]); persist(); renderQueue(); toast('Up next: ' + it.t.title); return; }
   close(); playTrack(it.t); return;
  }
  if (it.type === 'info') return;
  if (it.type === 'personal') { close(); window.AfterhoursPersonalSearch?.open(it.text); return; }
  if (it.type === 'acq') { if (it.st) return toast(it.st); close(); setTimeout(() => window.AfterhoursDiscovery?.request ? window.AfterhoursDiscovery.request(it.r) : toast('Discovery is not available here'), 0); return; }
  if (it.type === 'grow') { close(); setTimeout(() => growHandoff(it.text, it.artist), 0); return; }
  if (it.type === 'newarr') { close(); setTimeout(() => commands().find(c => c.id === 'new').run(), 0); return; }
  if (it.type === 'wish') { toast('Not in library yet - use Discovery to request it'); return; }
  if (it.type === 'cmd') { close(); setTimeout(() => it.c.run(), 0); return; }
  if (it.type === 'brain') {
   if (thinking) return; thinking = true; panel.classList.add('thinking');
   const cur = typeof current !== 'undefined' ? current : null, local = parse(it.text, { cur });
   window.AfterhoursBrain.interpret(it.text, { mode: 'vibe' }).then(d => {
    const m = window.AfterhoursBrain.merge(local, d, { override: true }); thinking = false; panel.classList.remove('thinking'); close();
    const r = runParsed(m); if (r && m.brainNote) setTimeout(() => toast('✦ ' + m.brainNote), 3600);
   }).catch(e => { thinking = false; panel.classList.remove('thinking'); if (local.recognized) { close(); runParsed(local); toast('Brain unavailable · used the local engine'); } else toast('Brain: ' + e.message); });
   return;
  }
  const run = () => {
   if (it.type === 'vibe') runParsed(it.p);
   else if (it.type === 'sug') runSuggestion(it.s);
   else if (it.type === 'artist') runParsed(parse('by ' + it.a, {}));
   else if (it.type === 'pl') { const ids = (it.pl.ids || []).map(trackBy).filter(t => t && playable(t)); if (!ids.length) return toast('Playlist is empty'); AfterhoursQueue.set(ids.slice(1).map(t => t.id)); persist(); renderQueue(); playTrack(ids[0]); toast('Playing ' + it.pl.name); }
  };
  if (it.type === 'vibe' || it.type === 'sug' || it.type === 'artist') {
   if (thinking) return; thinking = true; panel.classList.add('thinking');
   setTimeout(() => { thinking = false; panel.classList.remove('thinking'); close(); run(); }, 420);
  } else { close(); run(); }
 }
 function open(prefill) {
  build();
  if (isOpen) { if (typeof prefill === 'string') { input.value = prefill; refresh(); } input.focus(); return; }
  isOpen = true; prevFocus = document.activeElement;
  input.value = typeof prefill === 'string' ? prefill : ''; input.dataset.last = '\0'; sel = 0;
  root.classList.add('open'); refresh(); window.AfterhoursHub?.pushOverlay?.(root, null);
  // Focus synchronously so keystrokes typed right after ⌘K land in the input;
  // retry once after layout in case the panel wasn't focusable yet. Never re-select
  // (that would let the next keystroke wipe what the user already typed).
  try { input.focus({ preventScroll: true }); } catch {}
  setTimeout(() => { if (isOpen && document.activeElement !== input) input.focus({ preventScroll: true }); }, 20);
 }
 function close() {
  if (!isOpen) return; isOpen = false; thinking = false; panel.classList.remove('thinking'); root.classList.remove('open');
  window.AfterhoursHub?.popOverlay?.(root);
  try { prevFocus?.focus?.({ preventScroll: true }); } catch {}
 }

 setTimeout(scanSeen, 1500); setInterval(scanSeen, 60000);
 document.addEventListener('keydown', e => {
  const typing = e.target?.closest?.('input,textarea,select,[contenteditable="true"]');
  if ((e.metaKey || e.ctrlKey) && !e.altKey && e.key.toLowerCase() === 'k') { if (document.querySelector('dialog[open]') && !isOpen) return; e.preventDefault(); isOpen ? close() : open(); }
  else if (e.key === '/' && !e.metaKey && !e.ctrlKey && !e.altKey && !typing && !isOpen && !document.querySelector('dialog[open]')) { e.preventDefault(); open(); }
 });

 /* ---------------- smart shuffle ---------------- */
 const smartOn = () => get('oracle-smart-shuffle', false) === true;
 function setSmart(v) { save('oracle-smart-shuffle', !!v); const cb = document.getElementById('oracleSmart'); if (cb) cb.checked = !!v; }
 function setupSettings() {
  const dlg = document.getElementById('settings'); if (!dlg || document.getElementById('oracleSmart')) return;
  const lab = document.createElement('label');
  lab.innerHTML = '<input type="checkbox" id="oracleSmart"> Smart shuffle (Oracle) <small style="color:var(--muted)">- when shuffle is on, keep the queue topped up with harmonically compatible tracks</small>';
  const anchor = document.getElementById('autoNext')?.closest('label');
  if (anchor) anchor.after(lab); else dlg.appendChild(lab);
  const cb = lab.querySelector('input'); cb.checked = smartOn(); cb.onchange = () => save('oracle-smart-shuffle', cb.checked);
 }
 let lastTop = '';
 function topUp() {
  try {
   if (!smartOn() || !settings.shuffle || typeof current === 'undefined' || !current || queueNow().length >= 3) return;
   const key = sonicKey(current) + ':' + playRequest; if (key === lastTop) return; lastTop = key;
   const inQ = new Set(queue), recentIds = new Set((recent || []).slice(0, 12));
   const j = journal(), ck = sonicKey(current);
   const cands = library().filter(t => t.id !== current.id && sonicKey(t) !== ck && !inQ.has(t.id) && !window.AfterhoursRest?.resting(t.id));
   const fresh = cands.filter(t => !recentIds.has(t.id)), pool = fresh.length >= 3 ? fresh : cands;
   const chosen = [], artists = new Map(); let prev = current; const spc = window.AfterhoursSoundprint?.context?.();
   for (let n = 0; n < 5 && pool.length; n++) {
    let bi = -1, bs = -9;
    pool.forEach((t, i) => { if (chosen.includes(t)) return; const h = histOf(j, t); const v = compat(prev, t) + (favorites.has(t.id) ? .1 : 0) - h.skip * .3 - .2 * (artists.get(t.artist) || 0) - (t.artist === prev.artist ? .25 : 0) + .15 * (r => r.value * r.confidence)(SP(t, spc)) + Math.random() * .08; if (v > bs) { bs = v; bi = i; } });
    if (bi < 0) break; const t = pool[bi]; chosen.push(t); artists.set(t.artist, (artists.get(t.artist) || 0) + 1); prev = t;
   }
   if (chosen.length) { AfterhoursQueue.feed(chosen.map(t => t.id)); window.AfterhoursInsight?.picked(chosen.map(t => t.id), 'ask'); persist(); renderQueue(); }
  } catch {}
 }
 audio.addEventListener('playing', topUp);

 /* ---------------- init ---------------- */
 window.AfterhoursOracle = { newArrivals, open, close, vibe, preview, buildFlow, suggestNow, runParsed, parse: t => parse(t, { cur: typeof current !== 'undefined' ? current : null }) };
 window.AfterhoursHub?.register({ id: 'oracle', label: 'Ask Oracle', icon: '⌘', hint: '⌘K · say a vibe', order: 0, open: () => open() });
 if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => { build(); setupSettings(); }); else { build(); setupSettings(); }
})();
