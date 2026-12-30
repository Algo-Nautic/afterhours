'use strict';
// One search box: the main search also understands commands, moods and questions.
// Songs always stay in the results; this only adds rows above them. ask.js, oracle.js and brain.js do the work.
(function (G) {
 const QUESTION = /\?$|^(why|what|how|who|which|when|recommend|suggest|tell me|explain|describe)\b/i;
 const WISH = /\b(some|something|songs?|music|tracks?|vibes?|mood|playlist|mix|for (?:a|the|my)|to (?:sleep|study|work|run|drive|relax))\b/i;
 const NUMBERS = /\b(energy|bpm|tempo)\b/i;
 // p: ask.js parse; title: a library song has these words in its name; match: a library song fits "play …"; mood: oracle.js parse.
 // Returns rows in order. enter: the return key does this instead of searching, so only when it cannot be a song's name.
 function route(text, { p, title = false, match = false, mood = null }) {
  const s = String(text || '').trim().replace(/\s+/g, ' '), words = s.split(' ').length, out = [];
  if (s.length < 2) return out;
  if (p.type === 'playQ' || p.type === 'queueQ') { if (match) out.push({ kind: 'do', enter: !title }); }
  else if (p.type !== 'search') out.push({ kind: 'do', enter: !title && words > 1 && p.type !== 'dj' });
  const question = QUESTION.test(s);
  if (question && !out.length) out.push({ kind: 'brain', enter: false });
  if (!out.length && mood?.recognized) {
   const chips = (mood.chips || []).filter(c => !/^(energy|bpm)$/.test(c.k)), phrase = chips.some(c => /^(activity|time): \S+ \S/.test(c.t));   // “night drive”
   if (chips.length > 1 || phrase || WISH.test(s) || NUMBERS.test(s) || (words === 1 && !title)) out.push({ kind: 'mood', enter: false });
  }
  return out;
 }
 if (typeof module !== 'undefined' && module.exports) module.exports = { route };
 if (typeof window === 'undefined') return;

 const W = window, $ = id => document.getElementById(id), input = $('search'), host = $('libraryListing');
 if (!input || !host) return;
 const css = document.createElement('style');
 css.textContent = `#oneBox{display:grid;gap:8px;margin:0 0 14px}#oneBox[hidden]{display:none}
 #oneBox button{display:grid;grid-template-columns:36px minmax(0,1fr) auto;align-items:center;gap:12px;width:100%;min-height:56px;padding:8px 14px 8px 10px;text-align:left;border:1px solid #c3ef8740;border-radius:16px;background:#c3ef8712;color:inherit}
 #oneBox i{width:36px;height:36px;border-radius:11px;display:grid;place-items:center;font-style:normal;background:#c3ef8722;color:var(--accent)}
 #oneBox b,#oneBox small{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#oneBox small{color:var(--muted);font-size:12px;margin-top:2px}#libraryListing:has(#oneBox:not([hidden])) [data-cx=ask]{display:none}#oneBox kbd{font:600 12px inherit;color:var(--muted)}`;
 document.head.append(css);
 const box = document.createElement('div'); box.id = 'oneBox'; box.hidden = true; host.prepend(box);
 let rows = [], text = '';
 const clear = () => { input.value = ''; input.dispatchEvent(new Event('input', { bubbles: true })); input.blur(); };
 function read(s) {
  const personal = W.AfterhoursPersonalSearch?.parseIntent(s);
  if (personal) return [{kind:'personal',enter:true,icon:'◴',label:personal.history?'Musical Time Machine':'Private smart search',sub:'Review actual listening history or verified metadata',go:()=>W.AfterhoursPersonalSearch.open(s)}];
  const A = W.AfterhoursAsk; if (!A || s.length < 2) return [];
  const p = A.parse(s), low = s.toLowerCase(), hit = /^(playQ|queueQ)$/.test(p.type) ? A.match(p.arg) : null;
  let mood = null; try { mood = W.AfterhoursOracle?.parse?.(s); } catch {}
  return route(s, { p, title: A.titled(low), match: !!hit, mood }).map(r => {
   if (r.kind === 'do') { const d = hit ? [p.type === 'playQ' ? '▶' : '+', `${p.type === 'playQ' ? 'Play' : 'Queue'} “${hit.title}”`, hit.artist] : A.describe(p); return d && { ...r, icon: d[0], label: d[1], sub: d[2] || 'Command', go: () => { clear(); A.act(s); } }; }
   if (r.kind === 'mood') return { ...r, icon: '✦', label: `Build a mix: “${s}”`, sub: 'From your own library, by mood', go: () => W.AfterhoursOracle.open(s) };
   return W.AfterhoursBrain && { ...r, icon: '✦', label: `Ask Brain: “${s}”`, sub: W.AfterhoursBrain.connected() ? 'It knows your library and listening' : 'Needs connecting first', go: () => W.AfterhoursBrain.open(s) };
  }).filter(Boolean);
 }
 function paint() {
  text = input.value.trim(); rows = read(text); box.hidden = !rows.length;
  box.replaceChildren(...rows.map(r => {
   const b = document.createElement('button'), i = document.createElement('i'), d = document.createElement('div'), t = document.createElement('b'), s = document.createElement('small'), k = document.createElement('kbd');
   b.type = 'button'; i.setAttribute('aria-hidden', 'true'); i.textContent = r.icon; t.textContent = r.label; s.textContent = r.sub; k.textContent = r.enter ? '↵' : '›'; k.setAttribute('aria-hidden', 'true');
   d.append(t, s); b.append(i, d, k); b.onclick = r.go; return b;
  }));
 }
 input.addEventListener('input', paint);
 // Before findall.js, which would search the catalogue for the command.
 input.addEventListener('keydown', e => { if (e.key !== 'Enter' || e.isComposing) return; if (input.value.trim() !== text) paint(); const r = rows.find(x => x.enter); if (r) { e.preventDefault(); e.stopImmediatePropagation(); r.go(); } }, true);
 // app.js empties the box without an event when the page changes.
 const render = W.render; if (typeof render === 'function') W.render = function () { const r = render.apply(this, arguments); if (input.value.trim() !== text) paint(); return r; };
 W.AfterhoursOneBox = { route, read };
})(this);
