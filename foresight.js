'use strict';
// Foresight: predicted finish chance for each Up Next track (Soundprint context model + this track's own history),
// a confirm-first "tune up" that swaps risky tracks, and Auto-Level from measured loudness.
(function (G) {
 // Pure: combine the context model ({value -1..1, confidence 0..1}) with per-track history.
 function estimate(model, hist) {
  const m = model && Number.isFinite(model.value) ? model : { value: 0, confidence: 0 };
  const n = hist?.n || 0, comp = hist?.completions || 0;
  const pModel = .5 + m.value * .4, wModel = m.confidence * 4;
  const p = (comp + 1 + pModel * wModel) / (n + 2 + wModel);
  const evidence = n + m.confidence * 6;
  return { p: Math.max(.02, Math.min(.98, p)), evidence, level: evidence >= 8 ? 'high' : evidence >= 3 ? 'medium' : 'low' };
 }
 // Invert Sonic's measured RMS energy scale. Aim for -18 dBFS RMS with a 12 dB reduction limit.
 function measuredTrim(f) {
  if (!f || f.estimated || !Number.isFinite(f.energy) || f.energy < 0 || f.energy > 1) return null;
  const db = f.energy * 30 - 38;
  return 10 ** (Math.max(-12, Math.min(0, -18 - db)) / 20);
 }
 // Measured spectral centroid is a coarse balance proxy, not a genre or
 // headphone model. Only very dark/bright recordings get a small shelf cut.
 function measuredTone(f) {
  if (!f || f.estimated || !Number.isFinite(f.brightness) || f.brightness < 0 || f.brightness > 1) return null;
  const b = f.brightness;
  const low = -3 * Math.max(0, (.25 - b) / .25);
  const high = -3 * Math.max(0, (b - .75) / .25);
  return { low: low || 0, high: high || 0 };
 }
 if (typeof module !== 'undefined' && module.exports) module.exports = { estimate, measuredTrim, measuredTone };
 if (typeof window === 'undefined') return;

 const W = window, $ = id => document.getElementById(id), LVL = 'afterhours:autolevel';
 const S = () => W.AfterhoursSonic, SP = () => W.AfterhoursSoundprint, TA = () => W.AfterhoursTasteAdapter;
 const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
 const q = () => { try { return Array.isArray(queue) ? queue : []; } catch { return []; } };
 const byId = id => { try { return trackBy(id); } catch { return null; } };
 const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
 let root, proposal = null, undoQ = null, onKey, mo, enabled = true, sessionOnly = false, toneEnabled = false;
 try { toneEnabled = JSON.parse(localStorage.getItem('afterhours:adaptive-tone-v1')) === true; } catch {}
 try {
  const saved = JSON.parse(localStorage.getItem(LVL));
  enabled = saved !== false && saved?.on !== false;
 } catch {}

 function hist(t, j) { const k = TA()?.key?.(t) || t?.id, r = j?.tracks?.[k] || {}; return { n: r.count || 0, completions: r.completions || 0, skips: r.skips || 0 }; }
 function risk(t, j = null, ctx = null) {
  if (!t) return null; j = j || (TA()?.journal?.() || {});
  let m = null; try { m = SP()?.score?.(t, ctx || undefined); } catch {}
  const h = hist(t, j), e = estimate(m, h);
  let reason = m?.reason || null;
  if (!reason) reason = h.n ? `${h.completions} of ${h.n} plays finished` : 'No plays or measured pattern yet';
  return { ...e, reason: typeof reason === 'string' ? reason : String(reason), hist: h, model: m };
 }
 const color = p => `hsl(${Math.round(p * 120)},80%,58%)`;
 function rows() {
  const j = TA()?.journal?.() || {}; let ctx = null; try { ctx = SP()?.context?.(); } catch {}
  return q().map((id, i) => { const t = byId(id); return t ? { i, id, t, r: risk(t, j, ctx) } : null; }).filter(Boolean);
 }
 function feat(t) { try { return S()?.features?.(t); } catch { return null; } }
 function propose() {
  const rs = rows(), inQ = new Set(q()), j = TA()?.journal?.() || {}, cur = (() => { try { return current; } catch { return null; } })();
  let lib = []; try { lib = (TA()?.library?.() || []).filter(t => !inQ.has(t.id) && t.id !== cur?.id); } catch {}
  const fb = j.tasteFeedback || {}, used = new Set(), out = [];
  for (const row of rs) {
   if (row.r.p >= .4 || row.r.level === 'low') continue;
   const f = feat(row.t); let best = null, bs = -1;
   for (const c of lib) {
    if (used.has(c.id) || fb[TA()?.key?.(c) || c.id]?.value === 'hide') continue;
    const rc = risk(c, j); if (rc.level === 'low' || rc.p < row.r.p + .15) continue;
    const fc = feat(c); const close = f && fc && Number.isFinite(f.energy) && Number.isFinite(fc.energy) ? 1 - Math.abs(f.energy - fc.energy) : .5;
    const s = rc.p * .7 + close * .3; if (s > bs) { bs = s; best = { t: c, r: rc, close }; }
   }
   if (best) { used.add(best.t.id); out.push({ i: row.i, from: row, to: best }); }
  }
  return out;
 }
 function applyProposal() {
  if (!proposal?.length) return; try { undoQ = queue.slice(); const next = queue.slice(); for (const p of proposal) if (next[p.i] === p.from.id) next[p.i] = p.to.t.id; AfterhoursQueue.set(next); persist(); renderQueue(); toast(`Foresight swapped ${proposal.length} track${proposal.length > 1 ? 's' : ''}`); } catch (e) { console.warn(e); }
  proposal = null; paint();
 }
 function undo() { if (!undoQ) return; try { AfterhoursQueue.set(undoQ); persist(); renderQueue(); toast('Up Next restored'); } catch {} undoQ = null; paint(); }

 /* ---------- Auto-Level ---------- */
 const currentSong = () => { try { return current; } catch { return null; } };
 const supported = () => !isIOS && !!W.AfterhoursPlayback?.volumeControl;
 let message = '';
 function showLevel() {
  for (const id of ['fsLevel','autoLevelSwitch']) {
   const box = $(id);
   if (box) { box.disabled = !supported(); box.checked = supported() && enabled; }
  }
  for (const el of [$('autoLevelStatus'),root?.querySelector('.fs-level')]) {
   if (el) el.textContent = message + (sessionOnly ? ' Changes apply only to this visit.' : '');
  }
 }
 function applyTone(t, immediate = false) {
  const box = $('adaptiveToneSwitch'), status = $('adaptiveToneStatus'), sonic = S();
  const profile = toneEnabled && t && sonic?.isReal?.(t) ? measuredTone(feat(t)) : null;
  const applied = !!sonic?.setAdaptiveTone?.(profile, immediate);
  if (box) { box.checked = toneEnabled; box.disabled = isIOS; }
  if (status) status.textContent = isIOS ? 'Not supported on iPhone or iPad; system audio stays untouched.'
   : !toneEnabled ? 'Off. No adaptive EQ is applied.'
   : !sonic?.live?.() || !applied ? 'Waiting for supported live audio analysis. Your audio is unchanged.'
   : !profile ? 'No measurement yet. Flat EQ.'
   : profile.low === 0 && profile.high === 0 ? 'Measured balance: flat EQ.'
   : 'Measured spectral balance: ' + (profile.low < 0 ? 'bass ' + profile.low.toFixed(1) : 'treble ' + profile.high.toFixed(1)) + ' dB. No boosts.';
 }
 function setTone(on) {
  toneEnabled = !!on && !isIOS;
  try { localStorage.setItem('afterhours:adaptive-tone-v1', JSON.stringify(toneEnabled)); } catch {}
  applyTone(currentSong());
 }
 function applyLevel(immediate = false, t = currentSong()) {
  const factor = enabled && t && S()?.isReal?.(t) ? measuredTrim(feat(t)) : null;
  if (!supported()) message = isIOS ? 'Unavailable on iPhone and iPad. Use your device volume controls.' : 'Volume adjustment is unavailable in this browser.';
  else {
   W.AfterhoursPlayback.setTrim(factor ?? 1, immediate);
   if (!enabled) message = 'Off. Your volume setting applies to every track.';
   else if (!t) message = 'Louder measured songs will play more quietly. Your volume remains the limit.';
   else if (factor == null) message = 'No measurement yet. This song uses your volume setting.';
   else if (factor === 1) message = 'Measured. No reduction needed.';
   else message = 'Measured. This song is reduced by ' + (-20 * Math.log10(factor)).toFixed(1) + ' dB.';
  }
  showLevel(); applyTone(t, immediate);
 }
 function setLevel(on) {
  if (!supported()) return;
  enabled = on;
  try { localStorage.setItem(LVL, JSON.stringify({ on })); sessionOnly = false; } catch { sessionOnly = true; }
  applyLevel();
 }
 function initLevel() {
  const panel = $('settings');
  if (panel && !$('autoLevelSwitch')) {
   const row = document.createElement('section');
   row.innerHTML = '<label class="fs-switch"><input type="checkbox" id="autoLevelSwitch" aria-describedby="autoLevelStatus"> Auto-Level</label><p id="autoLevelStatus" class="fs-note" role="status"></p><label class="fs-switch"><input type="checkbox" id="adaptiveToneSwitch" aria-describedby="adaptiveToneStatus"> Adaptive EQ</label><p id="adaptiveToneStatus" class="fs-note" role="status"></p>';
   const heading = panel.querySelector('h2');
   if (heading) heading.after(row); else panel.prepend(row);
   $('autoLevelSwitch').onchange = e => setLevel(e.target.checked);
   $('adaptiveToneSwitch').onchange = e => setTone(e.target.checked);
  }
  const a = $('audio');
  // Apply before a new source starts. Changes to an already playing song glide instead.
  // Only change trim at the media source boundary, not while the previous track may still be audible.
  a?.addEventListener('loadstart', () => applyLevel(true));
  for (const event of ['loadedmetadata','play','playing']) a?.addEventListener(event, () => applyLevel());
  S()?.on?.('live', () => applyTone(currentSong()));
  S()?.on?.('features', key => {
   const t = currentSong();
   if (t && key === S()?.sonicKey?.(t)) applyLevel();
  });
  applyLevel(true);
 }

 /* ---------- inline queue dots ---------- */
 function dots() {
  const panel = $('queuePanel'); if (!panel) return; const rs = new Map(rows().map(r => [r.i, r.r])); mo?.disconnect();
  panel.querySelectorAll('.cx-qrow[data-qi]').forEach(row => { row.querySelector('.fs-dot')?.remove(); const r = rs.get(+row.dataset.qi); if (!r || r.level === 'low') return;
   const d = document.createElement('i'); d.className = 'fs-dot'; d.style.background = color(r.p); d.title = `Foresight: ${Math.round(r.p * 100)}% likely to finish · ${r.reason}`; row.querySelector('.cx-qtext')?.after(d); });
  mo?.observe(panel, { childList: true });
 }
 function watch() { const panel = $('queuePanel'); if (!panel || mo) return; mo = new MutationObserver(() => requestAnimationFrame(dots)); mo.observe(panel, { childList: true }); dots(); }

 const css = `
 .fs-dot{display:inline-block;width:8px;height:8px;border-radius:50%;margin-left:auto;margin-right:8px;flex-shrink:0;box-shadow:0 0 6px currentColor}
 .fs{position:fixed;inset:0;z-index:80;background:radial-gradient(circle at 10% 0%,#2a1a1f,#0b0b0e 60%);color:#f3f1f4;overflow:auto;padding:calc(16px + env(safe-area-inset-top)) 16px calc(24px + env(safe-area-inset-bottom))}
 .fs-in{max-width:760px;margin:0 auto;display:flex;flex-direction:column;gap:14px}
 .fs-head{display:flex;gap:12px;align-items:flex-start}.fs-head h2{margin:0;font:700 30px 'Space Grotesk',sans-serif;letter-spacing:-.03em}.fs-head p{margin:4px 0 0;color:#9999a7;font-size:13px}
 .fs-close{margin-left:auto;width:44px;height:44px;border-radius:50%;background:#17171ccc;border:1px solid #ffffff1c;flex-shrink:0}
 .fs-card{background:#17171ccc;backdrop-filter:blur(18px) saturate(1.6);border:1px solid #ffffff1c;border-radius:18px;padding:14px}
 .fs-card h3{margin:0 0 10px;font:700 13px 'Space Grotesk',sans-serif;letter-spacing:1.6px;text-transform:uppercase;color:#9999a7}
 .fs-river{display:flex;flex-direction:column;gap:8px}
 .fs-row{display:grid;grid-template-columns:54px minmax(0,1fr);gap:12px;align-items:center;padding:8px;border-radius:12px;background:#ffffff06;animation:fsIn .4s both}
 @keyframes fsIn{from{opacity:0;transform:translateY(8px)}}
 .fs-gauge{width:54px;height:54px;border-radius:50%;display:grid;place-items:center;background:conic-gradient(var(--c) calc(var(--p)*1turn),#ffffff12 0);position:relative;font:700 13px 'Space Grotesk',sans-serif}
 .fs-gauge:before{content:'';position:absolute;inset:5px;border-radius:50%;background:#141418}.fs-gauge b{position:relative}
 .fs-row span{display:block;font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.fs-row small{display:block;color:#9999a7;font-size:12px}
 .fs-row em{font-style:normal;font-size:10px;font-weight:700;letter-spacing:1px;text-transform:uppercase;padding:2px 7px;border-radius:99px;background:#ffffff12;margin-right:6px}
 .fs-act{display:flex;gap:8px;flex-wrap:wrap}.fs-act button{padding:9px 14px;border-radius:99px;background:#ffffff10;border:1px solid #ffffff1c;font-weight:700}.fs-act .go{background:var(--accent);color:#101013}
 .fs-act button:disabled{opacity:.4}
 .fs-diff{display:grid;gap:6px;margin:10px 0}.fs-diff div{display:grid;grid-template-columns:1fr auto 1fr;gap:8px;align-items:center;font-size:13px;padding:8px;border-radius:10px;background:#ffffff08}
 .fs-diff s{color:#ff8a7a;text-decoration-thickness:1px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.fs-diff b{color:var(--accent);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
 .fs-switch{display:flex;gap:10px;align-items:center;font-weight:600}.fs-note{color:#9999a7;font-size:12px;margin:8px 0 0}`;
 function paint() {
  if (!root) return; const rs = rows();
  const lowN = rs.filter(r => r.r.level === 'low').length, risky = rs.filter(r => r.r.p < .4 && r.r.level !== 'low').length;
  root.querySelector('.fs-sum').textContent = rs.length ? `${rs.length} queued · ${risky} at risk · ${lowN} with too little evidence to judge` : 'Up Next is empty — add tracks and Foresight will read them.';
  root.querySelector('.fs-river').innerHTML = rs.map((r, k) => `<div class="fs-row" style="animation-delay:${k * 35}ms"><div class="fs-gauge" style="--p:${r.r.p.toFixed(3)};--c:${r.r.level === 'low' ? '#666' : color(r.r.p)}"><b>${r.r.level === 'low' ? '?' : Math.round(r.r.p * 100) + '%'}</b></div>
   <div><span>${esc(r.t.title)}</span><small><em>${r.r.level} evidence</em>${esc(r.t.artist || '')}</small><small>${esc(r.r.reason)}</small></div></div>`).join('');
  const d = root.querySelector('.fs-diff');
  d.innerHTML = proposal ? (proposal.length ? proposal.map(p => `<div><s>${esc(p.from.t.title)} · ${Math.round(p.from.r.p * 100)}%</s><span>→</span><b>${esc(p.to.t.title)} · ${Math.round(p.to.r.p * 100)}%</b></div>`).join('') : '<p class="fs-note">Nothing to swap — every risky track either lacks evidence or has no clearly better replacement.</p>') : '';
  root.querySelector('[data-a=apply]').hidden = !proposal?.length; root.querySelector('[data-a=undo]').disabled = !undoQ;
  showLevel();
 }
 function open() {
  if (root) return;
  root = document.createElement('div'); root.className = 'fs'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-label', 'Foresight');
  root.innerHTML = `<div class="fs-in"><div class="fs-head"><div><h2>Foresight</h2><p>Predicts which queued tracks you'll finish — from your own plays only. <span class="fs-sum"></span></p></div><button class="fs-close" type="button" aria-label="Close Foresight">✕</button></div>
  <div class="fs-card"><h3>Up Next · finish chance</h3><div class="fs-river" aria-live="polite"></div><div class="fs-diff"></div>
  <div class="fs-act"><button type="button" class="go" data-a="tune">✦ Tune up queue</button><button type="button" class="go" data-a="apply" hidden>Apply swaps</button><button type="button" data-a="undo">Undo</button></div>
  <p class="fs-note">Swaps are proposed, never automatic. Tracks marked “low evidence” are left alone.</p></div>
  <div class="fs-card"><h3>Auto-Level</h3><label class="fs-switch"><input type="checkbox" id="fsLevel"> Normalize loudness per track</label><p class="fs-note fs-level"></p><p class="fs-note">Uses measured RMS energy. Only louder tracks are reduced, never boosted.</p></div></div>`;
  if (!$('fs-css')) { const s = document.createElement('style'); s.id = 'fs-css'; s.textContent = css; document.head.appendChild(s); }
  document.body.appendChild(root);
  root.querySelector('.fs-close').onclick = close;
  root.querySelector('.fs-act').onclick = e => { const a = e.target.closest('button')?.dataset.a; if (a === 'tune') { proposal = propose(); paint(); } if (a === 'apply') applyProposal(); if (a === 'undo') undo(); };
  root.querySelector('#fsLevel').onchange = e => setLevel(e.target.checked);
  onKey = e => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
  addEventListener('keydown', onKey, true); W.AfterhoursHub?.pushOverlay(root, () => {});
  proposal = null; paint();
 }
 function close() { if (!root) return; removeEventListener('keydown', onKey, true); const n = root; root = null; n.remove(); W.AfterhoursHub?.popOverlay(n); }
 function init() {
  if (!$('fs-css')) { const s = document.createElement('style'); s.id = 'fs-css'; s.textContent = css; document.head.appendChild(s); }
  watch(); initLevel();
 }
 if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true }); else init();
 W.AfterhoursForesight = { open, close, risk, estimate, propose };
 W.AfterhoursHub?.register({ id: 'foresight', label: 'Foresight', icon: '◬', hint: 'Predict skips before they happen', order: 70, open });
})(typeof window === 'undefined' ? globalThis : window);
