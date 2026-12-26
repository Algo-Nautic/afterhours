'use strict';
// onthisday.js: a quiet card on Home, “A year ago you played…” (or six months), only from songs you really played around that date.
// The journal keeps the latest 500 plays, so the few most played songs of each day are noted here before they drop out of it.
(function (G) {
 const KEY = 'onthisday-v1', KEEP = 400, PER_DAY = 3, AROUND = 3;
 const day = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
 // Pure. days: {date: {song key: plays}}. Never lowers a count, so a day the journal has half forgotten keeps what was noted.
 function note(days, events, now) {
  const seen = {}, out = {}, oldest = new Date(now); oldest.setDate(oldest.getDate() - KEEP);
  for (const e of events || []) { if (!e?.trackKey || !Number.isFinite(e.startedAt) || e.earlySkip) continue; const d = seen[day(new Date(e.startedAt))] ||= {}; d[e.trackKey] = (d[e.trackKey] || 0) + 1; }
  for (const k of new Set([...Object.keys(days || {}), ...Object.keys(seen)])) {
   if (k < day(oldest)) continue; const all = { ...days?.[k] }; for (const [s, n] of Object.entries(seen[k] || {})) all[s] = Math.max(all[s] || 0, n);
   out[k] = Object.fromEntries(Object.entries(all).sort((a, b) => b[1] - a[1]).slice(0, PER_DAY));
  }
  return out;
 }
 // Pure. What you played within a few days of this date a year ago, else six months ago: most played first, or null.
 function recall(days, now) {
  for (const [months, label] of [[12, 'A year ago'], [6, 'Six months ago']]) {
   const d = new Date(now), date = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() - months); d.setDate(Math.min(date, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
   const count = {};
   for (let off = -AROUND; off <= AROUND; off++) { const x = new Date(d); x.setDate(x.getDate() + off); for (const [s, n] of Object.entries(days?.[day(x)] || {})) count[s] = (count[s] || 0) + n * (off ? 1 : 2); }
   const keys = Object.keys(count).sort((a, b) => count[b] - count[a]); if (keys.length) return { label, keys };
  }
  return null;
 }
 if (typeof module !== 'undefined' && module.exports) module.exports = { day, note, recall };
 if (typeof window === 'undefined') return;
 const home = document.getElementById('experienceHome'); if (!home) return;
 const stored = get(KEY, {}), state = { days: stored?.days || {}, done: stored?.done || '' };
 const style = document.createElement('style');
 style.textContent = '.otd{margin:var(--s4) 0 0}.otd[hidden]{display:none}.otd>small{display:block;color:var(--ink-2);font-size:var(--t-s);font-weight:600}.otd-row{display:flex;align-items:center;gap:var(--s3);margin-top:var(--s2)}'
  + '.otd .art{flex:none;width:56px!important;height:56px!important;border-radius:var(--r1)!important}.otd-row>span{flex:1;min-width:0}.otd b,.otd span small{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.otd b{font-size:var(--t-l)}.otd span small{font-size:var(--t-s);color:var(--ink-2)}'
  + '.otd button{flex:none;width:44px;height:44px;padding:0;border:0;border-radius:50%;background:none;color:var(--ink-2);font-size:16px}.otd button[data-otd=play]{background:var(--accent);color:#14180f;font-size:15px}';
 document.head.append(style);
 const box = document.createElement('section'); box.className = 'otd'; box.hidden = true; box.setAttribute('aria-label', 'From your listening history');
 const above = home.querySelector('.pins') || home.querySelector('.jb'); above ? above.after(box) : home.prepend(box);
 let noted = '', songs = [], sig = '';
 const keep = () => save(KEY, state);
 function paint() {
  const a = G.AfterhoursTasteAdapter; if (view !== 'home' || !a) return;
  const events = a.journal()?.events || [], mark = day(new Date()) + ':' + events.length + ':' + (events[0]?.id || '');
  if (mark !== noted) { noted = mark; const next = note(state.days, events, Date.now()); if (JSON.stringify(next) !== JSON.stringify(state.days)) { state.days = next; keep(); } }
  const found = state.done === day(new Date()) ? null : recall(state.days, Date.now());
  const byKey = found ? new Map(a.library().map(t => [a.key(t), t])) : null;
  songs = found ? found.keys.map(k => byKey.get(k)).filter(t => t && playable(t) && !G.AfterhoursRest?.resting(t.id)).slice(0, 6) : [];
  const s = JSON.stringify(songs.map(t => [t.id, t.title, found.label])); if (s === sig) return; sig = s; box.hidden = !songs.length;
  const t = songs[0], more = songs.length - 1;
  box.innerHTML = t ? `<small>${found.label} you played</small><div class="otd-row">${art(t)}<span><b>${esc(t.title)}</b><small>${esc(t.artist || '')}${more ? ' · and ' + more + ' more' : ''}</small></span><button type="button" data-otd="play" aria-label="Play ${esc(t.title)}${more ? ' and ' + more + ' more' : ''}"><span aria-hidden="true">▶</span></button><button type="button" data-otd="dismiss" aria-label="Dismiss until tomorrow">✕</button></div>` : '';
 }
 box.addEventListener('click', e => {
  const act = e.target.closest('[data-otd]')?.dataset.otd; if (!act) return; const picked = songs.slice();
  state.done = day(new Date()); keep(); paint(); // once a day
  if (act !== 'play' || !picked.length) return;
  if (picked.length > 1) { AfterhoursQueue.first(picked.slice(1).map(t => t.id)); persist(); renderQueue(); }
  playTrack(picked[0]);
 });
 G.AfterhoursOnThisDay = Object.freeze({ paint });
})(typeof window === 'undefined' ? globalThis : window);
