'use strict';
// A quiet note when playback got worse this week. Only daily counts are kept, on this device: no songs, no addresses.
(function (G) {
 const DAY = 864e5, SLOW = 1500, ENOUGH = 20;
 const sum = days => days.reduce((a, d) => ({ plays: a.plays + (d.plays || 0), fails: a.fails + (d.fails || 0), starts: a.starts + (d.starts || 0), slow: a.slow + (d.slow || 0), rewinds: a.rewinds + (d.rewinds || 0) }), { plays: 0, fails: 0, starts: 0, slow: 0, rewinds: 0 });
 // days: { <day number>: counts }. This week against the three weeks before it. Returns [] when all is as usual.
 function judge(days, today) {
  const span = (from, to) => sum(Object.entries(days || {}).filter(([d]) => +d > today - from && +d <= today - to).map(x => x[1])), w = span(7, 0), b = span(28, 7), out = [];
  const share = (n, of) => of ? n / of : 0;
  if (w.rewinds) out.push({ k: 'rewinds', text: w.rewinds === 1 ? 'a song jumped back by itself once' : `songs jumped back by themselves ${w.rewinds} times` });
  const f = share(w.fails, w.plays); if (w.fails >= 3 && f >= .05 && (b.plays < ENOUGH || f >= 2 * share(b.fails, b.plays))) out.push({ k: 'fails', text: `${w.fails} of ${w.plays} songs did not start` });
  const s = share(w.slow, w.starts); if (w.starts >= ENOUGH && s >= .2 && (b.starts < ENOUGH || s >= 2 * share(b.slow, b.starts))) out.push({ k: 'slow', text: `${w.slow} of ${w.starts} songs took longer than 1.5 seconds to start` });
  return out;
 }
 if (typeof module !== 'undefined' && module.exports) module.exports = { judge };
 if (typeof window === 'undefined') return;
 const KEY = 'afterhours:week-health-v1', today = () => Math.floor((Date.now() - new Date().getTimezoneOffset() * 6e4) / DAY);
 const read = () => { try { const v = JSON.parse(localStorage.getItem(KEY)); return v && typeof v.days === 'object' && v.days ? v : { days: {} }; } catch { return { days: {} }; } };
 const save = v => { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch {} };
 function count(...what) { const v = read(), t = today(), d = v.days[t] ||= {}; for (const k of what) d[k] = (d[k] || 0) + 1; for (const k of Object.keys(v.days)) if (+k <= t - 28 || +k > t) delete v.days[k]; save(v); }
 addEventListener('afterhours:loadstart', () => count('plays'));
 addEventListener('afterhours:loaded', e => count(...(e.detail?.ms > SLOW ? ['starts', 'slow'] : ['starts'])));
 addEventListener('afterhours:loadfail', () => { if (!(globalThis.AfterhoursNetwork?.offline() ?? navigator.onLine === false)) count('fails'); });   // offline is not a fault
 addEventListener('afterhours:rewind', () => count('rewinds'));
 const words = () => { const p = judge(read().days, today()).map(x => x.text); return p.length ? 'This week ' + p.join(', and ') + '.' : ''; };
 function line() {
  const at = document.getElementById('dgKeep'); if (!at) return; let e = document.getElementById('dgWeek');
  if (!e) { e = document.createElement('p'); e.id = 'dgWeek'; e.className = 'dg-note'; at.after(e); }
  const t = words(); e.hidden = !t; e.textContent = t ? t + ' Diagnostics has the details.' : '';
 }
 function tell() { line(); const v = read(), t = words(); if (!t || today() - (v.told ?? -99) < 7 || document.hidden) return; v.told = today(); save(v); try { toast('Playback had trouble this week. See Settings.'); } catch {} }
 const start = () => { const s = document.getElementById('settings'); if (s) new MutationObserver(() => { if (s.open) line(); }).observe(s, { attributes: true, attributeFilter: ['open'] }); setTimeout(tell, 8000); };
 document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', start) : start();
 G.AfterhoursWeek = { judge, days: () => read().days, words, tell, clear() { try { localStorage.removeItem(KEY); } catch {} line(); } };
})(typeof window === 'undefined' ? globalThis : window);
