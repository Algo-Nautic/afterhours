'use strict';
// Ask Afterhours: ⌘J command palette — fuzzy search, every hub module, and plain-language intents
// answered from real data. Vibe requests hand off to Oracle (⌘K) / the DJ.
(function (G) {
 /* ---------- pure intent parser ---------- */
 const RX = [
  ['cancelSleep', /^(cancel|stop|turn off) (the )?sleep( timer)?$/i],
  ['sleep', /^(?:sleep|stop|pause)(?: playback)? in (\d{1,3}) ?(?:m|min|mins|minutes)?$/i],
  ['history', /^what (?:did|have) i (?:play|listen(?: to)?|hear)(?:ed)? ?(today|yesterday|last night|this week)?\??$/i],
  ['topArtists', /^(?:my )?top artists?(?: (?:this|last) (week|month))?\??$/i],
  ['moreLike', /^(?:more like this|similar|like this|more of this)$/i],
  ['energy', /^(faster|slower|calmer|chill(?:er)?|more energy|harder|softer|hype|wind down)$/i],
  ['shuffle', /^shuffle(?: up next| queue)?$/i],
  ['next', /^(?:next|skip)$/i], ['prev', /^(?:prev|previous|back)$/i],
  ['pause', /^(?:pause|stop)$/i], ['resume', /^(?:play|resume)$/i],
  ['fav', /^(?:favou?rite|like|love|heart) (?:this|it)$/i],
  ['clearQueue', /^clear (?:the )?(?:queue|up next)$/i],
  ['dj', /^dj (.+)$/i],
  ['queueQ', /^(?:queue|add) (.+)$/i],
  ['playQ', /^play (.+)$/i]
 ];
 function parse(text) {
  const s = String(text || '').trim().replace(/\s+/g, ' ');
  for (const [type, rx] of RX) { const m = rx.exec(s); if (m) return { type, arg: m[1] ?? null, text: s }; }
  return { type: 'search', arg: s, text: s };
 }
 function score(q, hay) {
  q = q.toLowerCase(); hay = String(hay || '').toLowerCase(); if (!q) return 0;
  if (hay === q) return 100; if (hay.startsWith(q)) return 80; const i = hay.indexOf(q); if (i >= 0) return 60 - Math.min(20, i);
  const toks = q.split(' ').filter(Boolean); if (toks.length > 1 && toks.every(t => hay.includes(t))) return 45;
  let j = 0; for (const c of hay) if (c === q[j]) j++; return j === q.length ? 20 : 0;
 }
 if (typeof module !== 'undefined' && module.exports) module.exports = { parse, score };
 if (typeof window === 'undefined') return;

 /* ---------- UI ---------- */
 const W = window, $ = id => document.getElementById(id), RKEY = 'afterhours:ask-recent';
 const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
 // Top-level lexical globals from app.js (not window properties), read without eval.
 const GL = {
  current: () => typeof current !== 'undefined' ? current : undefined, queue: () => typeof queue !== 'undefined' ? queue : undefined,
  tracks: () => typeof tracks !== 'undefined' ? tracks : undefined, playable: () => typeof playable !== 'undefined' ? playable : undefined,
  toast: () => typeof toast !== 'undefined' ? toast : undefined, renderQueue: () => typeof renderQueue !== 'undefined' ? renderQueue : undefined, persist: () => typeof persist !== 'undefined' ? persist : undefined,
  playTrack: () => typeof playTrack !== 'undefined' ? playTrack : undefined, next: () => typeof next !== 'undefined' ? next : undefined,
  previous: () => typeof previous !== 'undefined' ? previous : undefined, toggle: () => typeof toggle !== 'undefined' ? toggle : undefined,
  fav: () => typeof fav !== 'undefined' ? fav : undefined
 };
 const g = name => { try { return GL[name]?.(); } catch { return undefined; } };
 const cur = () => g('current') || null, Q = () => g('queue') || [], all = () => { try { return (g('tracks') || []).filter(t => g('playable')(t)); } catch { return []; } };
 const feat = t => { try { return W.AfterhoursSonic?.features?.(t); } catch { return null; } };
 let root, sel = 0, items = [], sleepT = 0, onKey, answer = null;
 const recent = () => { try { return JSON.parse(localStorage.getItem(RKEY) || '[]'); } catch { return []; } };
 const remember = s => { try { localStorage.setItem(RKEY, JSON.stringify([s, ...recent().filter(x => x !== s)].slice(0, 8))); } catch {} };
 const say = m => { try { g('toast')(m); } catch {} };
 function best(qs) { return all().map(t => ({ t, s: Math.max(score(qs, t.title), score(qs, t.artist) - 5, score(qs, `${t.title} ${t.artist}`), score(qs, t.album) - 10) })).filter(x => x.s > 0).sort((a, b) => b.s - a.s); }
 const commit = () => { g('persist')?.(); g('renderQueue')?.(); };
 function setQueue(ids) { AfterhoursQueue.set(ids); commit(); }
 function similar(n = 12) {
  const c = cur(), fc = c && feat(c); if (!fc) return null; const inQ = new Set(Q());
  return all().filter(t => t.id !== c.id && !inQ.has(t.id)).map(t => { const f = feat(t); if (!f) return null; let k = 0; try { const r = W.AfterhoursSonic.compat(c, t); k = typeof r === 'number' ? r : r?.score || 0; } catch {}
   const d = Math.abs(f.energy - fc.energy) + Math.abs((f.valence ?? .5) - (fc.valence ?? .5)) * .7 + (Number.isFinite(f.bpm) && Number.isFinite(fc.bpm) ? Math.min(1, Math.abs(f.bpm - fc.bpm) / 40) * .5 : .3);
   return { t, s: d - k * .3 - (t.artist === c.artist ? -.05 : 0) }; }).filter(Boolean).sort((a, b) => a.s - b.s).slice(0, n).map(x => x.t);
 }
 function energyShift(dir) {
  const c = cur(), fc = c && feat(c), base = fc?.energy ?? .5, up = /faster|more energy|harder|hype/i.test(dir), inQ = new Set(Q());
  const pool = all().filter(t => t.id !== c?.id).map(t => ({ t, f: feat(t) })).filter(x => x.f && Number.isFinite(x.f.energy));
  const pick = pool.filter(x => up ? x.f.energy > base + .05 : x.f.energy < base - .05).sort((a, b) => up ? a.f.energy - b.f.energy : b.f.energy - a.f.energy);
  const ids = pick.slice(0, 10).map(x => x.t.id); return { ids, from: base, to: pick[Math.min(9, pick.length - 1)]?.f.energy, n: pool.length, inQ };
 }
 function historyAnswer(when) {
  const evs = (W.AfterhoursTasteAdapter?.journal?.()?.events || []).filter(e => e?.startedAt), now = new Date();
  const sod = d => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); let a, b, label;
  if (when === 'yesterday') { b = sod(now); a = b - 864e5; label = 'Yesterday'; }
  else if (when === 'last night') { const y = sod(now); a = y - 864e5 + 18 * 36e5; b = y + 5 * 36e5; label = 'Last night (6pm–5am)'; }
  else if (when === 'this week') { a = Date.now() - 7 * 864e5; b = Date.now(); label = 'Last 7 days'; }
  else { a = sod(now); b = Date.now(); label = 'Today'; }
  const hit = evs.filter(e => e.startedAt >= a && e.startedAt < b).sort((x, y) => x.startedAt - y.startedAt);
  return { label, rows: hit.slice(-25).reverse().map(e => ({ t: new Date(e.startedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }), title: e.title, artist: e.artist, skip: e.earlySkip })), total: hit.length, all: evs.length };
 }
 function topArtists(range) {
  const days = range === 'month' ? 30 : 7, since = Date.now() - days * 864e5, m = new Map();
  for (const e of W.AfterhoursTasteAdapter?.journal?.()?.events || []) if (e?.startedAt >= since && e.artist) m.set(e.artist, (m.get(e.artist) || 0) + (e.listenedSeconds || 0));
  return { days, rows: [...m].sort((a, b) => b[1] - a[1]).slice(0, 8) };
 }
 function run(text) {
  if (W.AfterhoursPersonalSearch?.parseIntent(text)) { close(); W.AfterhoursPersonalSearch.open(text); return; }
  const p = parse(text), c = cur(); remember(p.text); answer = null;
  switch (p.type) {
   case 'next': g('next')?.(); return close();
   case 'prev': g('previous')?.(); return close();
   case 'pause': if (!$('audio')?.paused) g('toggle')?.(); return close();
   case 'resume': if ($('audio')?.paused) g('toggle')?.(); return close();
   case 'fav': if (c) { g('fav')?.(c); say(`Toggled favorite · ${c.title}`); } return close();
   case 'clearQueue': setQueue([]); say('Up Next cleared'); return close();
   case 'shuffle': { const q = Q().slice(); for (let i = q.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [q[i], q[j]] = [q[j], q[i]]; } setQueue(q); say('Up Next shuffled'); return close(); }
   case 'sleep': { clearTimeout(sleepT); const m = +p.arg; sleepT = setTimeout(() => { const a = $('audio'); if (a && !a.paused) g('toggle')?.(); say('Sleep timer: paused'); }, m * 6e4); say(`Pausing in ${m} min · say “cancel sleep” to stop`); return close(); }
   case 'cancelSleep': clearTimeout(sleepT); say('Sleep timer cancelled'); return close();
   case 'moreLike': { const s = similar(); if (!s) { answer = { title: 'Need a measured track', body: 'Play a track that has been analysed and try again.' }; return paint(); } if (!s.length) { say('No similar tracks found'); return close(); } setQueue([...s.map(t => t.id), ...Q()]); say(`Queued ${s.length} tracks like ${c.title}`); return close(); }
   case 'energy': { const r = energyShift(p.arg); if (!r.ids.length) { answer = { title: 'Not enough measured tracks', body: `${r.n} analysed tracks available; none ${/faster|more|hard|hype/i.test(p.arg) ? 'above' : 'below'} the current energy.` }; return paint(); } setQueue([...r.ids, ...Q().filter(id => !r.ids.includes(id))]); say(`Up Next steered ${/faster|more|hard|hype/i.test(p.arg) ? 'up' : 'down'} · energy ${r.from.toFixed(2)} → ${(r.to ?? r.from).toFixed(2)}`); return close(); }
   case 'history': { const h = historyAnswer((p.arg || 'today').toLowerCase()); answer = { title: `${h.label} · ${h.total} play${h.total === 1 ? '' : 's'}`, list: h.rows.map(r => `${r.t} — ${r.title} · ${r.artist || ''}${r.skip ? ' (skipped)' : ''}`), body: h.total ? '' : h.all ? 'No plays recorded in that window.' : 'No listening has been recorded on this device yet.' }; return paint(); }
   case 'topArtists': { const t = topArtists(p.arg); answer = { title: `Top artists · last ${t.days} days`, list: t.rows.map(([a, s], i) => `${i + 1}. ${a} — ${Math.round(s / 60)} min`), body: t.rows.length ? '' : 'No recorded plays in that window.' }; return paint(); }
   case 'dj': if (W.AfterhoursDJ?.start) { try { W.AfterhoursDJ.start(p.arg); } catch { W.AfterhoursOracle?.open?.(p.arg); } } else W.AfterhoursOracle?.open?.(p.arg); return close();
   case 'playQ': case 'queueQ': { const b = best(p.arg)[0]; if (!b) { answer = { title: `No match for “${p.arg}”`, body: 'Try an artist or title, or ask Oracle for a vibe.' }; return paint(); }
    if (p.type === 'playQ') g('playTrack')?.(b.t); else { AfterhoursQueue.add([b.t.id]); commit(); say(`Queued · ${b.t.title}`); } return close(); }
   default: { const b = best(p.arg)[0]; if (b) { g('playTrack')?.(b.t); return close(); } if (W.AfterhoursBrain?.connected()) { close(); return W.AfterhoursBrain.open(p.arg); } W.AfterhoursOracle?.open?.(p.arg); return close(); }
  }
 }
 function describe(p) {
  const c = cur();
  return ({ next: ['⏭', 'Skip to the next track'], prev: ['⏮', 'Previous track'], pause: ['❚❚', 'Pause'], resume: ['▶', 'Resume playback'], fav: ['♥', c ? `Toggle favorite · ${c.title}` : 'Nothing playing'],
   clearQueue: ['⌫', `Clear Up Next (${Q().length} tracks)`], shuffle: ['⤮', `Shuffle Up Next (${Q().length} tracks)`], sleep: ['☾', `Pause playback in ${p.arg} min`], cancelSleep: ['☀', 'Cancel the sleep timer'],
   moreLike: ['≈', c ? `Queue tracks closest to “${c.title}” by measured energy, brightness, tempo and key` : 'Play something first'],
   energy: ['⇅', `Steer Up Next ${/faster|more|hard|hype/i.test(p.arg) ? 'up' : 'down'} in measured energy from the current track`],
   history: ['◴', `Show what you played ${p.arg || 'today'} — from recorded plays only`], topArtists: ['★', `Top artists by listening time, last ${p.arg === 'month' ? 30 : 7} days`],
   dj: ['◎', `Start a DJ session: “${p.arg}”`] })[p.type] || null;
 }
 function build(text) {
  const s = text.trim(), p = parse(s), out = [];
  const personal = W.AfterhoursPersonalSearch?.parseIntent(s);
  if (personal) return [{icon:'◴',label:personal.history?'Open Musical Time Machine':'Open private smart search',sub:'Review your actual recorded history and metadata',go:()=>{close();W.AfterhoursPersonalSearch.open(s);}}];
  const d = describe(p); if (d && s) out.push({ icon: d[0], label: d[1], sub: 'Command', go: () => run(s) });
  if (p.type === 'playQ' || p.type === 'queueQ') for (const b of best(p.arg).slice(0, 5)) out.push({ icon: p.type === 'playQ' ? '▶' : '+', label: b.t.title, sub: `${p.type === 'playQ' ? 'Play' : 'Queue'} · ${b.t.artist || ''}`, go: () => { remember(s); if (p.type === 'playQ') g('playTrack')?.(b.t); else { AfterhoursQueue.add([b.t.id]); commit(); say(`Queued · ${b.t.title}`); } close(); } });
  if (p.type === 'search' && s) {
   for (const b of best(s).slice(0, 7)) out.push({ icon: '♪', label: b.t.title, sub: `${b.t.artist || ''}${b.t.album ? ' · ' + b.t.album : ''}`, go: () => { remember(s); g('playTrack')?.(b.t); close(); }, alt: () => { AfterhoursQueue.add([b.t.id]); commit(); say(`Queued · ${b.t.title}`); } });
   const arts = [...new Set(all().map(t => t.artist).filter(Boolean))].map(a => ({ a, s: score(s, a) })).filter(x => x.s >= 45).sort((a, b) => b.s - a.s).slice(0, 3);
   for (const { a } of arts) out.push({ icon: '☊', label: a, sub: 'Artist · play all', go: () => { const ts = all().filter(t => t.artist === a); if (ts.length) { g('playTrack')?.(ts[0]); setQueue([...ts.slice(1).map(t => t.id), ...Q()]); } remember(s); close(); } });
  }
  for (const m of W.AfterhoursHub?.items?.() || []) { if (m.id === 'ask') continue; const sc = s ? Math.max(score(s, m.label), score(s, m.hint) - 10) : 1; if (sc > 0) out.push({ icon: m.icon, label: m.label, sub: m.hint || 'Open', go: () => { close(); m.open(); }, s: sc }); }
  if (s && p.type === 'search' && W.AfterhoursBrain) out[/\?$|^(why|what|how|who|which|when|recommend|suggest|tell|make|build|explain|describe|give|find me)\b/i.test(s) ? 'unshift' : 'push']({ icon: '✦', label: `Ask Brain: “${s}”`, sub: W.AfterhoursBrain.connected() ? 'AI music companion — knows your library and listening' : 'AI music companion — connect your LLM gateway', go: () => { remember(s); close(); W.AfterhoursBrain.open(s); } });
  if (s && p.type === 'search') out.push({ icon: '⌘', label: `Ask Oracle: “${s}”`, sub: 'Interpret as a vibe and build a flow', go: () => { remember(s); close(); W.AfterhoursOracle?.open?.(s); } });
  if (!s) { const r = recent(); out.unshift(...r.slice(0, 4).map(x => ({ icon: '↺', label: x, sub: 'Recent', go: () => { $('askInput').value = x; refresh(); } }))); }
  return out.slice(0, 16);
 }
 function paint() {
  if (!root) return; const list = root.querySelector('.ask-list'), ans = root.querySelector('.ask-answer');
  sel = Math.max(0, Math.min(sel, items.length - 1));
  list.innerHTML = items.map((it, i) => `<button type="button" role="option" aria-selected="${i === sel}" data-i="${i}"><i>${esc(it.icon)}</i><span>${esc(it.label)}</span><small>${esc(it.sub || '')}</small></button>`).join('') || '<p class="ask-empty">No matches.</p>';
  ans.hidden = !answer; if (answer) ans.innerHTML = `<b>${esc(answer.title)}</b>${answer.body ? `<p>${esc(answer.body)}</p>` : ''}${answer.list?.length ? `<ol>${answer.list.map(x => `<li>${esc(x)}</li>`).join('')}</ol>` : ''}`;
  list.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest' });
 }
 function refresh() { answer = null; items = build($('askInput').value); sel = 0; paint(); }
 const css = `
 .ask{position:fixed;inset:0;z-index:90;background:#05050799;backdrop-filter:blur(6px);display:flex;justify-content:center;align-items:flex-start;padding:max(10vh,calc(16px + env(safe-area-inset-top))) 16px 16px;animation:askFade .2s}
 @keyframes askFade{from{opacity:0}}
 .ask-box{width:min(640px,100%);border-radius:20px;padding:2px;background:conic-gradient(from var(--ask-a,0deg),var(--accent),#7af0ff,#d68cff,#ffb36b,var(--accent));animation:askSpin 6s linear infinite,askPop .3s cubic-bezier(.2,1.3,.4,1);box-shadow:0 40px 120px -20px #000}
 @property --ask-a{syntax:'<angle>';inherits:false;initial-value:0deg}@keyframes askSpin{to{--ask-a:360deg}}@keyframes askPop{from{transform:translateY(-14px) scale(.97);opacity:0}}
 .ask-in{background:#141418f2;border-radius:18px;overflow:hidden;display:flex;flex-direction:column;max-height:75vh}
 .ask-in input{width:100%;padding:20px 20px 16px;background:none;border:0;color:#fff;font:600 21px 'Space Grotesk',sans-serif;outline:none}
 .ask-hint{padding:0 20px 10px;color:#9999a7;font-size:12px;border-bottom:1px solid #ffffff12}
 .ask-list{overflow:auto;padding:6px}.ask-list button{display:grid;grid-template-columns:32px minmax(0,1fr);grid-template-rows:auto auto;column-gap:10px;width:100%;text-align:left;padding:9px 10px;border-radius:12px}
 .ask-list button i{grid-row:span 2;width:32px;height:32px;border-radius:9px;display:grid;place-items:center;background:#ffffff0d;font-style:normal}
 .ask-list span{font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.ask-list small{color:#9999a7;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
 .ask-list button[aria-selected=true]{background:linear-gradient(90deg,#c3ef8726,transparent);box-shadow:inset 2px 0 var(--accent)}.ask-list button[aria-selected=true] i{background:var(--accent);color:#101013}
 .ask-answer{margin:6px;padding:12px 14px;border-radius:12px;background:#c3ef8712;border:1px solid #c3ef8733}.ask-answer p{margin:6px 0 0;color:#c9c9d3}.ask-answer ol{margin:8px 0 0;padding-left:20px;max-height:30vh;overflow:auto;font-size:13px;color:#dcdce4}
 .ask-empty{padding:12px 16px;color:#9999a7}`;
 function open(prefill = '') {
  if (root) return;
  if (!$('ask-css')) { const s = document.createElement('style'); s.id = 'ask-css'; s.textContent = css; document.head.appendChild(s); }
  root = document.createElement('div'); root.className = 'ask';
  root.innerHTML = `<div class="ask-box" role="dialog" aria-label="Ask Afterhours"><div class="ask-in"><input id="askInput" autocomplete="off" spellcheck="false" placeholder="Play, queue, “calmer”, “what did I play last night”…" role="combobox" aria-expanded="true" aria-controls="askList"><div class="ask-hint">↑↓ choose · Enter run · Shift+Enter queue · Esc close · vibes go to Oracle (⌘K)</div><div class="ask-answer" hidden aria-live="polite"></div><div class="ask-list" id="askList" role="listbox"></div></div></div>`;
  document.body.appendChild(root); const inp = $('askInput'); inp.value = prefill;
  root.addEventListener('pointerdown', e => { if (e.target === root) close(); });
  root.querySelector('.ask-list').onclick = e => { const b = e.target.closest('[data-i]'); if (b) items[+b.dataset.i]?.go(); };
  inp.addEventListener('input', refresh);
  inp.addEventListener('keydown', e => { e.stopPropagation();
   if (e.key === 'ArrowDown') { sel = (sel + 1) % Math.max(1, items.length); paint(); e.preventDefault(); }
   else if (e.key === 'ArrowUp') { sel = (sel - 1 + items.length) % Math.max(1, items.length); paint(); e.preventDefault(); }
   else if (e.key === 'Enter') { e.preventDefault(); const it = items[sel]; if (e.shiftKey && it?.alt) { it.alt(); close(); } else if (it) it.go(); else if (inp.value.trim()) run(inp.value); }
   else if (e.key === 'Escape') { e.preventDefault(); close(); } });
  W.AfterhoursHub?.pushOverlay(root, () => {}); refresh(); setTimeout(() => inp.focus(), 0);
 }
 function close() { if (!root) return; const n = root; root = null; n.remove(); W.AfterhoursHub?.popOverlay(n); }
 document.addEventListener('keydown', e => { if ((e.metaKey || e.ctrlKey) && !e.altKey && e.key.toLowerCase() === 'j') { if (document.querySelector('dialog[open]') && !root) return; e.preventDefault(); root ? close() : open(); } });
 // For the main search box (onebox.js): run without the palette, and open it only when there is something to read.
 function act(text) { run(text); if (answer && !root) { const a = answer; open(text); answer = a; paint(); } }
 const match = q => { const b = best(q)[0]; return b && b.s >= 45 ? b.t : null; };
 const titled = low => all().some(t => String(t.title || '').toLowerCase().includes(low));
 W.AfterhoursAsk = { open, close, run, parse, describe, act, match, titled };
 W.AfterhoursHub?.register({ id: 'ask', label: 'Ask Afterhours', icon: '⌥', hint: '⌘J · commands & questions', order: 58, open: () => open() });
})(typeof window === 'undefined' ? globalThis : window);
