'use strict';
// Foresight: predicted finish chance for each Up Next track (Soundprint context model + this track's own history),
// a confirm-first "tune up" that swaps risky tracks, and opt-in Auto-Level from measured loudness.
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
 if (typeof module !== 'undefined' && module.exports) module.exports = { estimate };
 if (typeof window === 'undefined') return;

 const W = window, $ = id => document.getElementById(id), LVL = 'afterhours:autolevel';
 const S = () => W.AfterhoursSonic, SP = () => W.AfterhoursSoundprint, TA = () => W.AfterhoursTasteAdapter;
 const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
 const q = () => { try { return Array.isArray(queue) ? queue : []; } catch { return []; } };
 const byId = id => { try { return trackBy(id); } catch { return null; } };
 const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
 let root, proposal = null, undoQ = null, onKey, mo, level = { on: false, base: 1 };
 try { level = { ...level, ...JSON.parse(localStorage.getItem(LVL) || '{}') }; } catch {}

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
 // Measured energy is a calibrated loudness proxy: energy = (dBFS_rms + 38) / 30 (sonic.js buildFeatures).
 function levelFor(t) {
  if (!t || !S()?.isReal?.(t)) return null; const f = feat(t); if (!f || !Number.isFinite(f.energy)) return null;
  const db = f.energy * 30 - 38, target = -16; return Math.max(.5, Math.min(1, Math.pow(10, (target - db) / 20)));
 }
 // Your volume slider is the base: Auto-Level scales it per track and follows it when you move it.
 const userVol = () => { try { const v = +settings.volume; if (Number.isFinite(v)) return v; } catch {} return level.base; };
 function applyLevel() {
  const a = $('audio'); if (!a) return; let t = null; try { t = current; } catch {}
  if (!level.on) return; const g = levelFor(t); a.volume = Math.max(0, Math.min(1, userVol() * (g ?? .85)));
 }
 function setLevel(on) {
  const a = $('audio');
  if (!on && level.on && a) a.volume = userVol();
  level.on = on; try { localStorage.setItem(LVL, JSON.stringify(level)); } catch {} applyLevel(); paint();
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
  root.querySelector('#fsLevel').checked = !!level.on;
  let t = null; try { t = current; } catch {} const g = levelFor(t);
  root.querySelector('.fs-level').textContent = level.on ? (g != null ? `Now playing at ${Math.round(g * 100)}% of your volume (measured loudness).` : 'Now playing at a safe 85% — this track has no measured loudness yet.') : 'Off. Turn on to even out loudness between measured tracks.';
 }
 function open() {
  if (root) return;
  root = document.createElement('div'); root.className = 'fs'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-label', 'Foresight');
  root.innerHTML = `<div class="fs-in"><div class="fs-head"><div><h2>Foresight</h2><p>Predicts which queued tracks you'll finish — from your own plays only. <span class="fs-sum"></span></p></div><button class="fs-close" type="button" aria-label="Close Foresight">✕</button></div>
  <div class="fs-card"><h3>Up Next · finish chance</h3><div class="fs-river" aria-live="polite"></div><div class="fs-diff"></div>
  <div class="fs-act"><button type="button" class="go" data-a="tune">✦ Tune up queue</button><button type="button" class="go" data-a="apply" hidden>Apply swaps</button><button type="button" data-a="undo">Undo</button></div>
  <p class="fs-note">Swaps are proposed, never automatic. Tracks marked “low evidence” are left alone.</p></div>
  <div class="fs-card"><h3>Auto-Level</h3><label class="fs-switch"><input type="checkbox" id="fsLevel"> Normalize loudness per track</label><p class="fs-note fs-level"></p><p class="fs-note">${isIOS ? 'iPhone ignores web volume changes, so Auto-Level has no effect there. ' : ''}Uses measured RMS loudness only; it never raises volume above your setting.</p></div></div>`;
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
  watch(); const a = $('audio'); a?.addEventListener('loadedmetadata', applyLevel); a?.addEventListener('play', applyLevel); $('volume')?.addEventListener('input', () => setTimeout(applyLevel, 0));
 }
 if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true }); else init();
 W.AfterhoursForesight = { open, close, risk, estimate, propose };
 W.AfterhoursHub?.register({ id: 'foresight', label: 'Foresight', icon: '◬', hint: 'Predict skips before they happen', order: 70, open });
})(typeof window === 'undefined' ? globalThis : window);
