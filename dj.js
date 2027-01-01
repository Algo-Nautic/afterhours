'use strict';
// Personal DJ: an explicit, user-started, stoppable session that keeps ~5 tracks queued after the user's own items.
// Uses Oracle's parser, measured features, Soundprint, Journey (if present) and the real journal. Never autoplays.
// With ✦ Brain connected, the request and free-text steers are read by the LLM into measured targets.
(function (root) {
 // Learn from completed/skipped outcomes near the current local listening hour, with a
 // conservative Bayesian prior. Build the index once per plan instead of scanning per song.
 function hourAffinity(events, hour, now = Date.now()) {
  const index = new Map();
  for (const e of (Array.isArray(events) ? events : []).slice(0, 1000)) {
   if (!e?.trackKey || !(e.completed || e.earlySkip) || !Number.isFinite(e.startedAt) || e.startedAt > now) continue;
   const h = Number.isInteger(e.localHour) && e.localHour >= 0 && e.localHour < 24 ? e.localHour : new Date(e.startedAt).getHours();
   const distance = Math.min(Math.abs(h - hour), 24 - Math.abs(h - hour));
   if (distance > 3) continue;
   const w = (1 - distance / 4) * Math.pow(.5, (now - e.startedAt) / (60 * 864e5));
   const r = index.get(e.trackKey) || { weight: 0, signed: 0 };
   r.weight += w; r.signed += w * (e.earlySkip ? -1 : 1); index.set(e.trackKey, r);
  }
  return index;
 }
 function affinityScore(index, key) {
  const v = index.get(key);
  return v ? v.signed / (v.weight + 3) : 0;
 }
 function queueAnchor(ids, lookup, current) {
  for (let i = ids.length - 1; i >= 0; i--) {
   const t = lookup(ids[i]); if (t && !t.missing) return t;
  }
  return current || null;
 }
 if (typeof module !== 'undefined' && module.exports) module.exports = { hourAffinity, affinityScore, queueAnchor };
 if (typeof window === 'undefined') return;
 const W = window, AHEAD = 5, SKEY = 'afterhours:dj-settings';
 const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
 const sonic = () => W.AfterhoursSonic, sp = () => W.AfterhoursSoundprint, taste = () => W.AfterhoursTasteAdapter;
 const keyOf = t => taste()?.key?.(t) || t?.id;
 const real = t => { try { return !!sonic()?.isReal?.(t); } catch { return false; } };
 const feat = t => { try { return sonic()?.features?.(t) || null; } catch { return null; } };
 const lib = () => { try { return (taste()?.library?.() || []).filter(t => t && playable(t)); } catch { return []; } };
 const journal = () => { try { return taste()?.journal?.() || {}; } catch { return {}; } };
 const tstr = n => Number(n).toFixed(2);
 let S = null, snap = new Set(), timer = 0, last = readSettings();

 function readSettings() { try { return JSON.parse(sessionStorage.getItem(SKEY) || 'null') || null; } catch { return null; } }
 function writeSettings() { try { sessionStorage.setItem(SKEY, JSON.stringify(S ? { request: S.request, minutes: S.minutes, endsAt: S.endsAt, steer: S.steer, active: true } : { request: last?.request || '', minutes: last?.minutes || null, active: false })); } catch {} }

 /* ---------- evidence ---------- */
 function history(t, j) {
  const r = j.tracks?.[keyOf(t)] || {}, n = r.count || 0;
  return { n, comp: n ? (r.completions || 0) / n : .5, skip: n ? (r.skips || 0) / n : 0, last: r.last || 0 };
 }
 function recentSkips(j) {
  const ev = (j.events || []).slice(0, 25), tracks = new Set(), artists = new Map();
  for (const e of ev) if (e && e.earlySkip) { if (e.trackKey) tracks.add(e.trackKey); if (e.artist) artists.set(e.artist, (artists.get(e.artist) || 0) + 1); }
  return { tracks, artists, n: [...ev].filter(e => e && e.earlySkip).length, of: ev.length };
 }
 function timeContext() {
  const h = new Date().getHours();
  if (h < 5 || h >= 22) return { name: 'Late night', t: { energy: .3, valence: .4 } };
  if (h < 11) return { name: 'Morning', t: { energy: .45, valence: .6 } };
  if (h < 17) return { name: 'Afternoon', t: { energy: .55, valence: .55 } };
  return { name: 'Evening', t: { energy: .5, valence: .55 } };
 }
 function targetOf(S) {
  const p = S.parsed.target || {}, tc = timeContext(), out = { ...p };
  let src = 'your request';
  if (p.energy == null && p.valence == null && p.bpm == null) { Object.assign(out, tc.t); src = 'time of day (' + tc.name.toLowerCase() + ')'; }
  if (S.steer.stay && S.anchor) { Object.assign(out, S.anchor); src = 'the track you were on'; }
  else if (S.steer.energy) { out.energy = clamp((out.energy ?? .5) + S.steer.energy, .03, .97); if (out.bpm != null) out.bpm = clamp(out.bpm + S.steer.energy * 45, 50, 190); }
  return { t: out, src };
 }
 function fitOf(f, tg) {
  let e = 0, w = 0; const add = (d, wt) => { e += d * wt; w += wt; };
  if (tg.energy != null) add(Math.abs(f.energy - tg.energy), 2);
  if (tg.valence != null && Number.isFinite(f.valence)) add(Math.abs(f.valence - tg.valence), 1);
  if (tg.dance != null && Number.isFinite(f.danceability)) add(Math.abs(f.danceability - tg.dance), .7);
  if (tg.bright != null && Number.isFinite(f.brightness)) add(Math.abs(f.brightness - tg.bright), .5);
  if (tg.bpm != null && Number.isFinite(f.bpm)) add(Math.min(1, Math.abs(f.bpm - tg.bpm) / 60), 1);
  return w ? clamp(1 - 1.6 * e / w, 0, 1) : .5;
 }
 function journeyScore(a, b) {
  try { const r = W.AfterhoursJourney?.transitionScore?.(a, b); const v = typeof r === 'number' ? r : r?.score; return Number.isFinite(v) ? { v: clamp(v, 0, 1), reason: r?.reason || null } : null; } catch { return null; }
 }
 function coverage() { const l = lib(); return { measured: l.filter(real).length, total: l.length }; }

 /* ---------- planning ---------- */
 function plan(n, opts = {}) {
  const j = journal(), all = lib(), cov = coverage(), p = S.parsed, tg = targetOf(S), tgt = tg.t, sk = recentSkips(j);
  const inQ = new Set(queue), cid = anchor(), recentIds = new Set((recent || []).slice(0, 12));
  const exclArt = new Set(p.exclude || []), incArt = new Set(p.include || []), avoid = new Set(S.steer.avoid);
  const fb = j.tasteFeedback || {}, affinities = hourAffinity(j.events, new Date().getHours());
  let pool = all.filter(t => !inQ.has(t.id) && !W.AfterhoursPlayback?.blocked?.(t) && t.id !== cid && !S.rejected.has(t.id) && !exclArt.has(t.artist) && !avoid.has(t.artist) && fb[keyOf(t)]?.value !== 'hide' && !sk.tracks.has(keyOf(t)) && !W.AfterhoursRest?.resting(t.id));
  const fresh = pool.filter(t => !recentIds.has(t.id)); if (fresh.length >= n) pool = fresh;
  if (incArt.size) { const r = pool.filter(t => incArt.has(t.artist)); if (r.length) pool = r; }
  if (p.brainTracks?.length) { const bt = new Map(p.brainTracks.map((id, i) => [id, i])), r = pool.filter(t => bt.has(t.id)).sort((a, b) => bt.get(a.id) - bt.get(b.id)); if (r.length) pool = r; }
  if (p.favOnly) { const r = pool.filter(t => favorites.has(t.id)); if (r.length) pool = r; }
  if (p.neverPlayed) { const r = pool.filter(t => !history(t, j).n); if (r.length) pool = r; }
  if (p.forgotten) { const cut = Date.now() - 14 * 864e5, r = pool.filter(t => { const h = history(t, j); return !h.last || h.last < cut; }); if (r.length) pool = r; }
  const picks = (() => { try { return W.AfterhoursPicks?.now?.(); } catch { return null; } })();
  const out = [], artists = new Map(), spc = (() => { try { return sp()?.context?.(); } catch { return null; } })();
  // New picks are appended, so learn the transition from the actual queue tail,
  // not the currently sounding track. Preserve manually queued items.
  let prev = opts.prev || queueAnchor(queue, id => { const t = trackBy(id); return t && playable(t) && !W.AfterhoursPlayback?.blocked?.(t) ? t : null; }, typeof current !== 'undefined' ? current : null);
  let prevF = prev && real(prev) ? feat(prev) : null;
  for (const id of queue.slice(-4)) { const a = trackBy(id)?.artist; if (a) artists.set(a, (artists.get(a) || 0) + .5); }
  const startE = prevF ? prevF.energy : null;
  for (let i = 0; i < n && pool.length; i++) {
   const glide = { ...tgt }; if (startE != null && tgt.energy != null && !S.steer.stay) glide.energy = startE + (tgt.energy - startE) * Math.min(1, (out.length + 1) / 3);
   let best = null;
   for (const t of pool) {
    if (out.some(o => o.t.id === t.id)) continue;
    const measured = real(t), f = measured ? feat(t) : null, h = history(t, j), fav = favorites.has(t.id);
    let s = 0, fit = null;
    // The shared ranker's chance that you let it play; without it, this song's own history.
    const ch = picks?.chance(t), histS = (fav ? .12 : 0) + (ch ? (ch.p - ch.base) * .8 - (h.last ? .35 * Math.pow(.5, (picks.now - h.last) / 432e5) : 0) : Math.min(h.n, 8) / 8 * .15 + (h.n ? (h.comp - .5) * .25 : 0) - h.skip * .35);
    if (f) { fit = fitOf(f, glide); s = fit * (S.steer.surprise ? .6 : 1) + histS * .5; } else s = .38 + histS;
    let spr = { value: 0, confidence: 0, reason: null };
    if (f) { try { const c = spc ? { ...spc, prev: prevF?.keyConfident && prevF.camelot ? { camelot: prevF.camelot } : spc.prev } : undefined; spr = sp()?.score?.(t, c) || spr; } catch {} s += .25 * spr.value * spr.confidence; }
    const hour = affinityScore(affinities, keyOf(t)); s += .24 * hour;
    let comp = null; if (f && prevF) { try { comp = sonic().compat(prev, t); s += .25 * (comp - .5); } catch {} }
    const jy = prev ? journeyScore(prev, t) : null; if (jy) s += .15 * (jy.v - .5);
    s -= .3 * (artists.get(t.artist) || 0) + (prev && t.artist === prev.artist ? .2 : 0);
    s -= .3 * (sk.artists.get(t.artist) || 0) / 2;
    const tf = fb[keyOf(t)]?.value; if (tf === 'more') s += .1; else if (tf === 'less') s -= .15;
    if (S.steer.surprise) s += (h.n ? .0 : .22) + Math.random() * .25 - (h.n > 5 ? .1 : 0); else s += Math.random() * .02;
    if (!best || s > best.s) best = { t, s, f, fit, h, fav, spr, comp, jy, measured, hour };
   }
   if (!best) break;
   pool.splice(pool.indexOf(best.t), 1); artists.set(best.t.artist, (artists.get(best.t.artist) || 0) + 1);
   out.push(pick(best, glide, prevF)); prev = best.t; prevF = best.measured ? best.f : null;
  }
  return { picks: out, target: tgt, src: tg.src, cov, skips: sk };
 }
 function pick(b, tg, prevF) {
  let label, reason;
  const { f, h } = b;
  const warn = b.spr.reason && /skip|jump/i.test(b.spr.reason);
  if (b.spr.confidence >= .25 && b.spr.reason && b.spr.value > 0 && !warn) { label = 'Learned from your plays'; reason = b.spr.reason; }
  else if (b.measured) {
   label = 'Measured match';
   const bits = [Math.round(f.bpm) + ' BPM', 'energy ' + tstr(f.energy)];
   if (tg.energy != null) bits[1] += ' vs ' + tstr(tg.energy) + ' wanted';
   if (f.keyConfident && f.camelot) bits.push(prevF?.keyConfident && prevF.camelot ? prevF.camelot + ' to ' + f.camelot : 'key ' + f.camelot);
   reason = bits.join(', ') + (b.fit != null && b.fit < .55 ? ' (closest measured fit)' : '') + (b.jy?.reason ? '. ' + b.jy.reason : '') + (warn ? '. Caution from your plays: ' + b.spr.reason : '');
  } else {
   label = 'History-based guess';
   const bits = []; if (b.fav) bits.push('a favourite'); if (h.n) bits.push('played ' + h.n + (h.n === 1 ? ' time' : ' times') + ', finished ' + Math.round(h.comp * 100) + '%');
   reason = bits.length ? 'Not measured yet; ' + bits.join(', ') : 'Not measured and never played; included to fill the plan';
  }
  if (b.hour >= .25) reason += '. You often finish this track around this time.';
  return { id: b.t.id, t: b.t, label, reason, e: b.measured ? f.energy : null };
 }

 /* ---------- queue ---------- */
 const owned = () => S ? S.owned.filter(id => queue.includes(id)) : [];
 const sync = () => { try { persist(); } catch {} try { renderQueue(); } catch {} snap = new Set(queue); };
 function removeOwned() { const own = new Set(S.owned); AfterhoursQueue.forget(own); S.owned = []; }
 function secondsPlanned() { let s = 0; const cur = typeof current !== 'undefined' ? current : null; if (cur) s += Math.max(0, (cur.duration || audio.duration || 210) - (audio.currentTime || 0)); for (const id of queue) s += trackBy(id)?.duration || 210; return s; }
 // The playing or still-loading song (current is null while it loads).
 const anchor = () => typeof anchorId === 'function' ? anchorId() : typeof current !== 'undefined' ? current?.id : undefined;
 // A pick of ours that left the queue without playing was removed by you: don't bring it back this session.
 function reject() { const cid = anchor(); S.owned = S.owned.filter(id => { if (queue.includes(id) || id === cid) return true; S.rejected.add(id); return false; }); }
 function topUp() {
  if (!S) return;
  if (S.endsAt && Date.now() >= S.endsAt) return end('Timer finished. The DJ stopped queuing; what is already playing will finish.');
  reject(); const have = owned().length; let need = AHEAD - have;
  if (S.endsAt) { const left = (S.endsAt - Date.now()) / 1000 - secondsPlanned(); if (left <= 0) need = 0; }
  if (need > 0) {
   const r = plan(need); if (r.picks.length) { for (const p of r.picks) { S.picks.set(p.id, p); S.owned.push(p.id); AfterhoursQueue.feed([p.id]); window.AfterhoursInsight?.picked(p.id, 'dj'); } sync(); S.lastPlan = r; }
  }
  paint();
 }
 function describe(r, head) {
  const m = r.picks.filter(p => p.label === 'Measured match').length, l = r.picks.filter(p => p.label === 'Learned from your plays').length, g = r.picks.length - m - l;
  const bits = []; if (m) bits.push(m + ' measured'); if (l) bits.push(l + ' learned'); if (g) bits.push(g + ' history-based');
  let gap = ''; const ms = r.picks.filter(p => p.e != null);
  if (ms.length && r.target.energy != null) { const dev = ms.reduce((a, p) => a + Math.abs(p.e - r.target.energy), 0) / ms.length; if (dev > .2) { const all = lib().filter(real).map(t => feat(t).energy); gap = ' Closest measured fit only: your measured songs span energy ' + tstr(Math.min(...all)) + ' to ' + tstr(Math.max(...all)) + ', so none is as ' + (r.target.energy < ms[0].e ? 'calm' : 'intense') + ' as ' + tstr(r.target.energy) + '.'; } }
  return head + gap + (r.picks.length ? ' Planned ' + r.picks.length + ': ' + bits.join(', ') + '.' : ' Nothing playable matched.');
 }
 function replan(head) {
  if (!S) return; reject(); removeOwned();
  const r = plan(AHEAD); for (const p of r.picks) { S.picks.set(p.id, p); S.owned.push(p.id); AfterhoursQueue.feed([p.id]); window.AfterhoursInsight?.picked(p.id, 'dj'); }
  sync(); S.lastPlan = r; S.note = describe(r, head); writeSettings(); paint(); return r;
 }

 /* ---------- session ---------- */
 function start(request) {
  request = String(request || '').replace(/^\s*(?:dj\s*[:\-]|be my dj\b[\s,:\-]*(?:for\b)?)/i, '').trim();
  const O = W.AfterhoursOracle; if (!O?.parse) { toast('DJ needs the Oracle engine'); return null; }
  if (!lib().length) { toast('Unlock or add playable music first'); return null; }
  const had = !!S; if (S) end(null, true);
  const parsed = O.parse(request || timeContext().name.toLowerCase());
  const cur = typeof current !== 'undefined' ? current : null, cf = cur && real(cur) ? feat(cur) : null;
  S = { request: request || timeContext().name.toLowerCase() + ' (from time of day)', parsed, startedAt: Date.now(), minutes: parsed.minutes || null, endsAt: parsed.minutes ? Date.now() + parsed.minutes * 6e4 : null,
   steer: { energy: 0, stay: false, surprise: 0, avoid: [] }, picks: new Map(), owned: [], rejected: new Set(), anchor: cf ? { energy: cf.energy, bpm: cf.bpm } : null, note: '', lastPlan: null };
  snap = new Set(queue); S.userQueue = queue.length;
  const r = plan(AHEAD); for (const p of r.picks) { S.picks.set(p.id, p); S.owned.push(p.id); AfterhoursQueue.feed([p.id]); window.AfterhoursInsight?.picked(p.id, 'dj'); }
  sync(); S.lastPlan = r;
  const sk = r.skips, ctx = [timeContext().name]; ctx.push(cf ? 'opening from the measured energy of ' + cur.title + ' (' + tstr(cf.energy) + ')' : cur ? 'current track is not measured, so no energy to continue from' : 'nothing playing yet');
  ctx.push('target from ' + r.src + (r.target.energy != null ? ', energy ' + tstr(r.target.energy) : ''));
  if (sk.n) ctx.push('steering around ' + sk.n + ' skip' + (sk.n === 1 ? '' : 's') + ' in your last ' + sk.of + ' plays'); else if (!sk.of) ctx.push('no play history yet');
  S.note = describe(r, 'DJ on. ' + ctx.join('; ') + '.') + (S.userQueue ? ' Your ' + S.userQueue + ' queued song' + (S.userQueue === 1 ? '' : 's') + ' stay first.' : '');
  if (!cur || audio.paused) S.note += ' Press play when you are ready; the DJ never starts music on its own.';
  writeSettings(); last = { request: S.request, minutes: S.minutes }; clearInterval(timer); timer = setInterval(tick, 5000);
  paint(); toast('DJ started: ' + S.request); if (request) brainTune(request); return state();
 }
 // ✦ Brain (optional, LLM gateway): reads the request/steer into measured targets; plan() still picks real measured tracks.
 function brain() { try { return W.AfterhoursBrain?.connected?.() ? W.AfterhoursBrain : null; } catch { return null; } }
 function localSteer(t) {
  t = String(t || '').toLowerCase();
  if (/less of (this|that) artist|no more (of )?(this|him|her|them)|different artist/.test(t)) return 'artist';
  if (/surprise|something different|random|mix it up/.test(t)) return 'surprise';
  if (/stay|keep (it|this)|same vibe|don'?t change/.test(t)) return 'stay';
  if (/calm|chill|soft|slow|mellow|quiet|wind|relax|down|lower|gentle/.test(t)) return 'calm';
  if (/upbeat|energy|hype|faster|harder|banger|party|pump|louder|dance|up\b|more/.test(t)) return 'more';
  return null;
 }
 function brainTune(text, steerMode) {
  const B = brain(), sess = S; if (!B || !sess) return false;
  sess.brainBusy = true; paint();
  B.interpret(text, steerMode ? { mode: 'steer', state: { ...targetOf(sess).t, minutes: sess.minutes || null, avoid: sess.steer.avoid } } : { mode: 'dj' }).then(d => {
   if (S !== sess) return; sess.brainBusy = false;
   sess.parsed = B.merge(sess.parsed, d, { override: true });
   if (steerMode) { sess.steer.energy = 0; sess.steer.stay = false; for (const a of d.exclude || []) if (!sess.steer.avoid.includes(a)) sess.steer.avoid.push(a); }
   if (d.minutes && (steerMode || !sess.minutes)) { sess.minutes = d.minutes; sess.endsAt = Date.now() + d.minutes * 6e4; }
   const before = sess.lastPlan?.picks.map(p => p.t.title) || [];
   const r = replan('✦ ' + (d.note || 'Brain tuned the session to your words.'));
   if (steerMode) sess.change = { cmd: 'brain', before, after: r?.picks.map(p => p.t.title) || [] };
   paint();
  }).catch(e => {
   if (S !== sess) return; sess.brainBusy = false;
   // Gateway too slow or unusable: fall back to the closest built-in steer so the words still do something.
   const k = steerMode && localSteer(text);
   if (k) { const msg = STEERS[k](sess), before = sess.lastPlan?.picks.map(p => p.t.title) || []; const r = replan(msg + ' (Brain was unavailable, so this used the built-in steer.)'); sess.change = { cmd: k, before, after: r?.picks.map(p => p.t.title) || [] }; }
   else if (steerMode) toast('Brain couldn’t answer just now (' + e.message + '). Try a steer button.');
   paint();
  });
  return true;
 }
 function end(msg, silent) {
  if (!S) return; const was = S; if (msg !== null && !silent) toast(msg || 'DJ ended');
  try { removeOwned(); sync(); } catch {} last = { request: was.request, minutes: was.minutes };
  S = null; clearInterval(timer); timer = 0; writeSettings(); paint(); return true;
 }
 function stop() { return end('DJ ended. Your queue keeps your own songs.'); }
 const STEERS = {
  more: s => { s.steer.stay = false; s.steer.energy = clamp(s.steer.energy + .15, -.5, .5); return 'More energy: raising the energy target to ' + tstr(targetOf(s).t.energy ?? .5) + '.'; },
  calm: s => { s.steer.stay = false; s.steer.energy = clamp(s.steer.energy - .15, -.5, .5); return 'Calmer: lowering the energy target to ' + tstr(targetOf(s).t.energy ?? .5) + '.'; },
  stay: s => { const cur = typeof current !== 'undefined' ? current : null, f = cur && real(cur) ? feat(cur) : null; if (!f) return 'Stay here: ' + (cur ? 'this track is not measured, so I cannot pin its energy; keeping the current target.' : 'nothing is playing to stay with.'); s.anchor = { energy: f.energy, bpm: f.bpm }; s.steer.stay = true; s.steer.energy = 0; return 'Stay here: holding energy near ' + tstr(f.energy) + ' and ' + Math.round(f.bpm) + ' BPM (measured on ' + cur.title + ').'; },
  surprise: s => { s.steer.surprise = 1; s.steer.stay = false; return 'Surprise me: loosening the match and favouring songs you have played less.'; },
  artist: s => { const cur = typeof current !== 'undefined' ? current : null; if (!cur?.artist) return 'Less of this artist: nothing is playing to take the artist from.'; if (!s.steer.avoid.includes(cur.artist)) s.steer.avoid.push(cur.artist); return 'Less of this artist: skipping ' + cur.artist + ' for the rest of this session (your taste history is unchanged).'; }
 };
 function steer(cmd) {
  if (!S) return false;
  const c = String(cmd || '').toLowerCase().trim(), map = { 'more energy': 'more', more: 'more', energy: 'more', up: 'more', calmer: 'calm', calm: 'calm', 'stay here': 'stay', stay: 'stay', 'surprise me': 'surprise', surprise: 'surprise', 'less of this artist': 'artist', artist: 'artist' };
  if (/^(end|stop)/.test(c)) return stop();
  const k = map[c]; if (!k) { if (!c) return false; if (brainTune(String(cmd).trim(), true)) return true; const lk = localSteer(c); return lk ? steer(lk) : false; }
  const msg = STEERS[k](S), before = S.lastPlan?.picks.map(p => p.t.title) || [];
  const r = replan(msg); S.change = { cmd: k, before, after: r.picks.map(p => p.t.title) }; paint(); return true;
 }
 function state() {
  if (!S) return { active: false, lastSettings: last };
  return { active: true, request: S.request, minutes: S.minutes, endsAt: S.endsAt, steer: { ...S.steer, avoid: S.steer.avoid.slice() }, note: S.note, coverage: coverage(), target: targetOf(S).t, targetSource: targetOf(S).src,
   plan: owned().map(id => { const p = S.picks.get(id); return p && { id, title: p.t.title, artist: p.t.artist, label: p.label, reason: p.reason }; }).filter(Boolean), change: S.change || null };
 }
 function tick() {
  if (!S) return;
  if (S.endsAt && Date.now() >= S.endsAt) return topUp();
  topUp();
 }

 // End the session if the user plays something that is not from the queue they (and the DJ) built.
 function wrapPlay() {
  const orig = W.playTrack; if (typeof orig !== 'function' || orig.__dj) return;
  const wrapped = function (t) {
   try {
    const moving = (typeof navigating !== 'undefined' && navigating) || arguments[2] === true;
    if (S && t && !moving && t.id !== (typeof current !== 'undefined' ? current?.id : null) && !snap.has(t.id) && !S.owned.includes(t.id)) end('You picked something yourself, so the DJ stepped back.');
    else if (S && t) { S.owned = S.owned.filter(id => id !== t.id); }
   } catch {}
   const r = orig.apply(this, arguments);
   setTimeout(() => { snap = new Set(queue); if (S) topUp(); }, 0);
   return r;
  };
  wrapped.__dj = true; W.playTrack = wrapped;
 }

 /* ---------- UI ---------- */
 const css = `
 .dj-chip{display:flex;align-items:center;justify-content:center;gap:6px;min-height:43px;padding:0 12px;border-radius:12px;border:1px solid #3b4a3b;background:#1d2a20;color:#c6d9bc;font-weight:700;white-space:nowrap;cursor:pointer}
 .dj-chip.on{background:#c3ef87;border-color:#c3ef87;color:#192719}
 .dj-chip i{font-style:normal;font-size:15px}
 .dj-pop{position:fixed;z-index:80;width:min(330px,calc(100vw - 24px));padding:12px;border-radius:14px;background:#1b241d;border:1px solid #35443a;box-shadow:0 18px 50px -12px #000c;display:none}
 .dj-pop.open{display:block}
 .dj-pop p{margin:0 0 8px;font-size:12px;line-height:1.4;color:#b1beb1}
 .dj-pop input{width:100%;box-sizing:border-box;min-height:40px;padding:8px 10px;font-size:16px;border-radius:10px;border:1px solid #3b4a3b;background:#111713;color:#e5eee0}
 .dj-pop .row{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px}
 .dj-bar{margin:12px 0;padding:11px 12px;border-radius:14px;background:#17211a;border:1px solid #35443a}
 .dj-bar[hidden]{display:none}
 .dj-head{display:flex;justify-content:space-between;align-items:baseline;gap:8px;font-size:11px;color:#b1bfb0}
 .dj-head b{color:#c3ef87;letter-spacing:.06em;font-size:11px}
 .dj-head span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}
 .dj-note{margin:7px 0;font-size:12px;line-height:1.45;color:#c6d3c4}
 .dj-cov{margin:6px 0;font-size:11px;line-height:1.4;color:#d9c48a}
 .dj-next{list-style:none;margin:8px 0;padding:0;display:grid;gap:7px}
 .dj-next li{font-size:12px;line-height:1.35;color:#dbe6d6;min-width:0}
 .dj-next li small{display:block;color:#98a898;font-size:11px;margin-top:2px}
 .dj-next strong{font-weight:650}
 .dj-pill{display:inline-block;margin-right:6px;padding:1px 7px;border-radius:999px;font-size:10px;font-weight:700;letter-spacing:.02em;vertical-align:1px;border:1px solid}
 .dj-pill.m{color:#bfe9ff;border-color:#3f6a80;background:#18303c}
 .dj-pill.l{color:#c3ef87;border-color:#55733a;background:#22321b}
 .dj-pill.g{color:#e8cf8c;border-color:#7a6a3a;background:#34301c}
 .dj-chips{display:flex;flex-wrap:wrap;gap:5px;margin-top:8px}
 .dj-chips button,.dj-pop button{font-size:11px;border:1px solid #3b4a3b;border-radius:999px;padding:6px 10px;min-height:32px;background:#1d2a20;color:#c6d9bc;font-weight:650;cursor:pointer}
 .dj-chips button.end{margin-left:auto;color:#f0b0a0;border-color:#6a4038}
 .dj-pop button.go{background:#c3ef87;color:#192719;border-color:#c3ef87}
 .dj-tell{display:flex;gap:6px;margin-top:8px}.dj-tell input{flex:1;min-width:0;padding:8px 11px;border-radius:999px;border:1px solid #3b4a3b;background:#141c16;color:#e6f0df;font-size:12.5px}.dj-tell button{font-size:11px;border-radius:999px;padding:6px 12px;background:linear-gradient(90deg,#7af0ff,#d68cff);color:#151519;font-weight:800;border:0}
 .dj-tag{display:block;font-size:10px;color:#98a898;margin-top:2px}
 .cx-qrow.dj-row{flex-wrap:wrap}
 @media(max-width:720px){.dj-chip{min-height:43px;padding:0 10px}.dj-chip .dj-txt{display:none}}
 @media(prefers-reduced-motion:reduce){.dj-bar,.dj-pop{transition:none}}`;
 const pillCls = l => l === 'Measured match' ? 'm' : l === 'Learned from your plays' ? 'l' : 'g';
 const $$ = id => document.getElementById(id);
 let bar, chip, pop, painting = false;
 const txt = (tag, s, cls) => { const e = document.createElement(tag); if (cls) e.className = cls; e.textContent = s; return e; };

 function buildBar() {
  if (bar?.isConnected) return bar;
  const host = $$('experienceNow'); if (!host) return null;
  bar = document.createElement('section'); bar.id = 'djBar'; bar.className = 'dj-bar'; bar.hidden = true; bar.setAttribute('aria-label', 'DJ session controls');
  bar.innerHTML = '<div class="dj-head"><b>DJ ON</b><span class="dj-req"></span></div><p class="dj-note" aria-live="polite"></p><ul class="dj-next"></ul><p class="dj-cov"></p><div class="dj-chips" role="group" aria-label="Steer the DJ"></div>';
  const chips = bar.querySelector('.dj-chips');
  for (const [k, l] of [['more', 'More energy'], ['calm', 'Calmer'], ['stay', 'Stay here'], ['surprise', 'Surprise me'], ['artist', 'Less of this artist'], ['end', 'End DJ']]) {
   const b = txt('button', l); b.type = 'button'; b.dataset.steer = k; if (k === 'end') b.className = 'end'; chips.append(b);
  }
  chips.onclick = e => { const b = e.target.closest('[data-steer]'); if (!b) return; if (b.dataset.steer === 'end') stop(); else steer(b.dataset.steer); };
  const tell = document.createElement('form'); tell.className = 'dj-tell'; tell.hidden = true;
  tell.innerHTML = '<input type="text" maxlength="200" autocomplete="off" placeholder="✦ Tell the DJ… “darker”, “90s only”, “build to a peak”" aria-label="Tell the DJ in your own words"><button type="submit">Steer</button>';
  tell.onsubmit = e => { e.preventDefault(); const i = tell.querySelector('input'), v = i.value.trim(); if (v && steer(v)) i.value = ''; };
  tell.addEventListener('keydown', e => e.stopPropagation());
  bar.append(tell);
  host.insertAdjacentElement('afterend', bar); return bar;
 }
 function timeLeft() { if (!S?.endsAt) return ''; const m = Math.max(0, Math.round((S.endsAt - Date.now()) / 6e4)); return ' · ' + m + ' min left'; }
 function paint() {
  if (painting) return; painting = true;
  try {
   if (chip) { chip.classList.toggle('on', !!S); chip.setAttribute('aria-pressed', String(!!S)); chip.querySelector('.dj-txt').textContent = S ? 'End DJ' : 'Start DJ'; chip.title = S ? 'End the DJ session' : 'Start a DJ session'; }
   const b = buildBar(); if (b) {
    b.hidden = !S;
    if (S) {
     b.querySelector('.dj-req').textContent = S.request + timeLeft();
     b.querySelector('.dj-note').textContent = S.brainBusy ? '✦ Brain is reading your words…' : S.note;
     const tell = b.querySelector('.dj-tell'); if (tell) tell.hidden = !brain();
     const ul = b.querySelector('.dj-next'); ul.replaceChildren();
     const cur = typeof current !== 'undefined' ? current : null, nowPick = cur && S.picks.get(cur.id);
     const rows = (nowPick ? [{ ...nowPick, now: true }] : []).concat(owned().slice(0, 3).map(id => S.picks.get(id)).filter(Boolean));
     for (const p of rows) { const li = document.createElement('li'); const pill = txt('span', p.label, 'dj-pill ' + pillCls(p.label)); li.append(pill, txt('strong', (p.now ? 'Now: ' : '') + p.t.title), txt('span', ' · ' + p.t.artist), txt('small', p.reason)); ul.append(li); }
     const c = coverage(), picks = owned().map(id => S.picks.get(id)).filter(Boolean), guesses = picks.filter(p => p.label === 'History-based guess').length;
     b.querySelector('.dj-cov').textContent = c.total && (c.measured / c.total < .5 || guesses) ? 'Only ' + c.measured + ' of ' + c.total + ' songs are measured' + (guesses ? ', so ' + guesses + ' of these picks lean on your history.' : ', so I may lean on your history.') : '';
    }
   }
   decorateQueue();
  } finally { painting = false; }
 }
 function decorateQueue() {
  const panel = $$('queuePanel'); if (!panel) return;
  const rows = panel.querySelectorAll('.cx-qrow[data-qi]');
  rows.forEach(row => {
   const i = +row.dataset.qi;
   row.querySelector('.dj-tag')?.remove(); row.classList.remove('dj-row');
   const p = S && queue[i] && S.owned.includes(queue[i]) && S.picks.get(queue[i]);
   if (p) { row.classList.add('dj-row'); const s = txt('small', 'DJ · ' + p.label + ': ' + p.reason, 'dj-tag'); s.style.flexBasis = '100%'; row.append(s); }
  });
 }
 function buildChip() {
  const ask = $$('experienceAsk'); if (!ask || chip?.isConnected) return;
  chip = document.createElement('button'); chip.id = 'djChip'; chip.type = 'button'; chip.className = 'dj-chip'; chip.innerHTML = '<i aria-hidden="true">♪</i><span class="dj-txt">Start DJ</span>';
  chip.onclick = () => { if (S) stop(); else openPop(); };
  ask.insertAdjacentElement('afterend', chip);
  if (!pop) {
   pop = document.createElement('div'); pop.className = 'dj-pop'; pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-label', 'Start a DJ session');
   pop.innerHTML = '<p>Tell the DJ what you want. It queues about 5 songs after yours, explains each pick, and stops when you do. It never starts playback.</p><input type="text" placeholder="late night chill for 30 min" aria-label="DJ request" autocomplete="off"><div class="row"><button type="button" class="go">Start DJ</button><button type="button" class="cancel">Cancel</button></div>';
   document.body.append(pop);
   const inp = pop.querySelector('input');
   pop.querySelector('.go').onclick = () => { const v = inp.value; pop.classList.remove('open'); start(v); };
   pop.querySelector('.cancel').onclick = () => pop.classList.remove('open');
   inp.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); pop.querySelector('.go').click(); } else if (e.key === 'Escape') pop.classList.remove('open'); };
   document.addEventListener('pointerdown', e => { if (pop.classList.contains('open') && !pop.contains(e.target) && !chip.contains(e.target)) pop.classList.remove('open'); });
  }
  paint();
 }
 function openPop() {
  const r = chip.getBoundingClientRect(), w = Math.min(330, innerWidth - 24); pop.style.left = clamp(r.right - w, 12, innerWidth - w - 12) + 'px'; pop.style.top = (r.bottom + 8) + 'px'; if (!r.width) { pop.style.left = (innerWidth - w) / 2 + 'px'; pop.style.top = '18vh'; } // its button waits under More
  const inp = pop.querySelector('input'); inp.value = $$('search')?.value || last?.request || ''; pop.classList.add('open'); inp.focus(); inp.select();
 }
 // Oracle: "DJ: late night chill 30 min" or "be my DJ ..." starts a session instead of building a one-shot mix.
 const djIntent = v => /^\s*dj\s*[:\-]/i.test(v) || /\bbe my dj\b/i.test(v);
 document.addEventListener('keydown', e => {
  if (e.key !== 'Enter' || !e.target?.classList?.contains('or-input') || !djIntent(e.target.value)) return;
  e.preventDefault(); e.stopImmediatePropagation(); const v = e.target.value; document.querySelector('.or-back')?.click(); setTimeout(() => start(v), 0);
 }, true);

 function init() {
  const st = document.createElement('style'); st.textContent = css; document.head.append(st);
  wrapPlay(); buildChip(); buildBar();
  new MutationObserver(() => { if (!chip?.isConnected || !bar?.isConnected) { buildChip(); paint(); } }).observe(document.body, { childList: true, subtree: true });
  const qp = $$('queuePanel'); if (qp) new MutationObserver(() => { if (S && !painting) { painting = true; try { decorateQueue(); } finally { painting = false; } } }).observe(qp, { childList: true });
  audio.addEventListener('playing', () => { if (S) { snap = new Set(queue); topUp(); } });
  audio.addEventListener('ended', () => { if (S) setTimeout(topUp, 50); });
  document.addEventListener('visibilitychange', () => { if (S && !document.hidden) topUp(); });
  addEventListener('pagehide', () => { try { writeSettings(); } catch {} });
  // A refresh never resurrects a session: only the last request is kept, marked inactive.
  if (last?.active) { last = { request: last.request, minutes: last.minutes }; writeSettings(); }
 }
 W.AfterhoursDJ = { start, steer, stop, state };
 if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true }); else init();
})(typeof window === 'undefined' ? globalThis : window);
