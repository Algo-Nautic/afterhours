'use strict';
// Afterhours Brain ✦ — a music companion powered by the owner's OpenAI-compatible LLM gateway
// (llm-gateway.brain-store.workers.dev). It sees the library catalog, what is playing, Up Next and
// recorded listening (titles, artists, minutes, skips) and can play, queue, build playlists and
// suggest recordings to look for. It never acquires anything: suggestions open the normal
// Search → Get flow, which asks for explicit authorization per recording. Track metadata is never
// rewritten; everything the model says is labelled as AI commentary.
// The client token (lgw_…) stays on this device and is sent only to the gateway.
(function (G) {
 const GATEWAY = 'https://llm-gateway.brain-store.workers.dev/v1';

 /* ---------- pure helpers (tested in tests/brain.test.cjs) ---------- */
 const norm = s => String(s ?? '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
 const clean = s => String(s ?? '').replace(/[|\n\r]+/g, ' ').trim();
 // Choose which library tracks the model sees: everything for small libraries; otherwise the
 // tracks most relevant to the question, the current artist, favourite artists, then a spread.
 function pick(tracks, { query = '', limit = 110, boostArtists = [], current = null } = {}) {
  if (tracks.length <= limit) return tracks.slice();
  const q = norm(query).split(' ').filter(w => w.length > 2), boost = new Map(boostArtists.map((a, i) => [norm(a), boostArtists.length - i]));
  const ca = current ? norm(current.artist) : '';
  const scored = tracks.map((t, i) => {
   const hay = norm(`${t.title} ${t.artist} ${t.album} ${t.genre || ''} ${t.year || ''}`); let s = 0;
   for (const w of q) if (hay.includes(w)) s += 10;
   const a = norm(t.artist); if (ca && a === ca) s += 6; if (boost.has(a)) s += 2 + boost.get(a) / boostArtists.length * 3;
   return { t, s, i };
  });
  const top = scored.filter(x => x.s > 0).sort((a, b) => b.s - a.s).slice(0, Math.floor(limit * .6));
  const taken = new Set(top.map(x => x.i)), rest = scored.filter(x => !taken.has(x.i)), step = Math.max(1, rest.length / (limit - top.length));
  const spread = []; for (let k = 0; k < rest.length && spread.length < limit - top.length; k += step) spread.push(rest[Math.floor(k)]);
  return [...top, ...spread].map(x => x.t);
 }
 // Compact numbered catalog: "#|title|artist|album|year|measured sound". Numbers map back to ids.
 function catalog(tracks, feat = () => null) {
  const refs = [], lines = [];
  tracks.forEach((t, i) => {
   refs.push(t.id); let f = null; try { f = feat(t); } catch {}
   const d2 = x => x.toFixed(2).replace(/^0/, '');
   const sound = f ? [Number.isFinite(f.energy) ? 'e' + d2(f.energy) : '', Number.isFinite(f.bpm) ? Math.round(f.bpm) + 'bpm' : '', Number.isFinite(f.valence) ? 'm' + d2(f.valence) : ''].filter(Boolean).join(' ') : '';
   lines.push([i + 1, clean(t.title).slice(0, 70), clean(t.artist).slice(0, 40), t.year || '', sound].join('|').replace(/\|+$/, ''));
  });
  return { refs, text: lines.join('\n') };
 }
 // Find the trailing ```json block (or the last balanced {...}) in a reply.
 function extract(text) {
  const s = String(text || ''), fence = [...s.matchAll(/```(?:json)?\s*([\s\S]*?)```/gi)].pop();
  const tryParse = x => { try { const v = JSON.parse(x); return v && typeof v === 'object' && !Array.isArray(v) ? v : null; } catch { return null; } };
  if (fence) { const v = tryParse(fence[1].trim()); if (v) return { data: v, prose: s.slice(0, fence.index).trim() }; }
  const end = s.lastIndexOf('}'); if (end < 0) return { data: null, prose: s.trim() };
  for (let i = s.lastIndexOf('{', end); i >= 0; i = s.lastIndexOf('{', i - 1)) { const v = tryParse(s.slice(i, end + 1)); if (v && ('play' in v || 'queue' in v || 'playlist' in v || 'discover' in v || 'dj' in v || 'target' in v || 'note' in v)) return { data: v, prose: s.slice(0, i).trim() }; if (i === 0) break; }
  return { data: null, prose: s.trim() };
 }

 // Some gateway models stream their reasoning into the answer. The visible answer is asked for inside
 // <reply>…</reply>; show only that (last one wins), drop <think> blocks and stray catalog numbers.
 function visible(text, { final = true } = {}) {
  let s = String(text || '').replace(/<think>[\s\S]*?(<\/think>|$)/gi, '');
  const i = s.toLowerCase().lastIndexOf('<reply>');
  if (i >= 0) s = s.slice(i + 7).replace(/<\/reply>[\s\S]*$/i, '');
  else if (!final) return '';
  return s.replace(/```[\s\S]*?(```|$)/g, '').replace(/\(#\d{1,3}\)|#\d{1,3}\b\s*/g, '').replace(/<\/?reply>/gi, '').trim();
 }

 // Only explicit "play/queue …" commands may fall back to the local engine — never questions,
 // stories or suggestions of music the user doesn't have.
 function wantsMusic(text) {
  const t = String(text || '').toLowerCase().trim();
  if (/\b(suggest|recommend|discover|tell me|story|explain|why|who|what|how|which|describe|don'?t have|do not have|not in my library)\b/.test(t) || /\?$/.test(t)) return false;
  return /^(please\s+)?(play|queue|put on|spin|start|add|throw on|give me|dj)\b/.test(t) || /\b(play|queue)\s+(me\s+)?(some|something|a few|\d+|songs?|tracks?|music)\b/.test(t);
 }
 // Validate the model's action block against the refs it was shown. Unknown numbers are dropped.
 function plan(data, refs) {
  const ids = list => { const out = [], seen = new Set(); for (const n of Array.isArray(list) ? list : []) { const id = refs[Number(n) - 1]; if (id != null && !seen.has(id)) { seen.add(id); out.push(id); } } return out; };
  const d = data || {}, pl = d.playlist && typeof d.playlist === 'object' ? d.playlist : null;
  const play = ids(d.play), queue = ids(d.queue).filter(id => !play.includes(id));
  const playlist = pl && ids(pl.tracks).length ? { name: clean(pl.name).slice(0, 60) || 'Brain mix', ids: ids(pl.tracks) } : null;
  const discover = (Array.isArray(d.discover) ? d.discover : []).filter(x => x && x.title && x.artist).slice(0, 6).map(x => ({ title: clean(x.title).slice(0, 120), artist: clean(x.artist).slice(0, 120), why: clean(x.why).slice(0, 200) }));
  const asked = [d.play, d.queue, pl?.tracks].flat().filter(x => x != null).length, kept = play.length + queue.length + (playlist?.ids.length || 0);
  const dj = typeof d.dj === 'string' && d.dj.trim() ? clean(d.dj).slice(0, 160) : null;
  return { play, queue, playlist, discover, dj, dropped: Math.max(0, asked - kept) };
 }
 // Split an SSE buffer into complete data payloads plus the unfinished remainder.
 function sse(buffer) {
  const lines = buffer.split('\n'), rest = lines.pop() ?? '', out = [];
  for (const l of lines) { const t = l.trim(); if (!t.startsWith('data:')) continue; const p = t.slice(5).trim(); if (!p || p === '[DONE]') continue; try { out.push(JSON.parse(p)); } catch {} }
  return { events: out, rest };
 }
 // Very small, safe markdown: escape first, then **bold**, *italic*, `code`, bullets, line breaks.
 function md(s) {
  const e = String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  return e.replace(/```[\s\S]*?```/g, '').replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<i>$2</i>').replace(/`([^`\n]+)`/g, '<code>$1</code>')
   .replace(/^\s*[-•]\s+(.*)$/gm, '<span class="brn-li">$1</span>').replace(/^#{1,4}\s*(.*)$/gm, '<b>$1</b>').trim().replace(/\n{2,}/g, '<br><br>').replace(/\n/g, '<br>');
 }

 // Turn a model's intent JSON into fields Oracle/DJ already understand. Artists must exist in the library.
 const ARC_OK = ['rise', 'cooldown', 'steady', 'wave', 'peak'];
 function intent(data, artists = [], refs = []) {
  const d = data && typeof data === 'object' ? data : {}, out = { target: {} }, num = (x, a, b) => { const n = Number(x); return Number.isFinite(n) ? Math.max(a, Math.min(b, n)) : null; };
  const t = d.target && typeof d.target === 'object' ? d.target : d;
  for (const k of ['energy', 'valence', 'dance', 'bright']) { const v = num(t[k], 0, 1); if (v != null) out.target[k] = v; }
  const bpm = num(t.bpm, 50, 200); if (bpm != null) out.target.bpm = bpm;
  const minutes = num(d.minutes, 5, 600); if (minutes != null) out.minutes = Math.round(minutes);
  const count = num(d.count, 1, 200); if (count != null) out.count = Math.round(count);
  const arc = String(d.arc || '').toLowerCase(); if (ARC_OK.includes(arc)) out.arc = arc;
  const byNorm = new Map(artists.map(a => [norm(a), a]));
  for (const k of ['include', 'exclude']) out[k] = [...new Set((Array.isArray(d[k]) ? d[k] : []).map(a => byNorm.get(norm(a))).filter(Boolean))].slice(0, 12);
  for (const k of ['favOnly', 'neverPlayed', 'forgotten', 'similar']) if (d[k] === true) out[k] = true;
  out.note = clean(d.note).slice(0, 220);
  const seen = new Set(); out.tracks = (Array.isArray(d.tracks) ? d.tracks : []).map(n => refs[Number(n) - 1]).filter(id => id != null && !seen.has(id) && seen.add(id)).slice(0, 40);
  return out;
 }
 // Merge an intent into an Oracle parse result. override=true lets the intent replace targets (DJ steering).
 function merge(p, it, { override = false } = {}) {
  const o = { ...p, target: { ...(p.target || {}) }, include: [...(p.include || [])], exclude: [...(p.exclude || [])], chips: [...(p.chips || [])] };
  for (const [k, v] of Object.entries(it.target || {})) if (override || o.target[k] == null) o.target[k] = v;
  if (it.minutes && (override || !o.minutes)) o.minutes = it.minutes;
  if (it.count && (override || !o.count)) o.count = it.count;
  if (it.arc && (override || !o.arc)) { if (it.arc === 'peak') { o.peak = true; o.arc = 'steady'; } else o.arc = it.arc; }
  for (const k of ['include', 'exclude']) for (const a of it[k] || []) if (!o[k].includes(a)) o[k].push(a);
  if (override && it.exclude?.length) o.include = o.include.filter(a => !it.exclude.includes(a));
  for (const k of ['favOnly', 'neverPlayed', 'forgotten', 'similar']) if (it[k]) o[k] = true;
  if (it.tracks?.length) o.brainTracks = it.tracks.slice();
  const tg = o.target, bits = [];
  if (tg.energy != null) bits.push(tg.energy < .4 ? 'energy ↓' : tg.energy > .7 ? 'energy ↑' : 'energy ~');
  if (tg.valence != null) bits.push(tg.valence < .4 ? 'moody' : tg.valence > .65 ? 'bright mood' : 'mood ~');
  if (tg.bpm != null) bits.push('~' + Math.round(tg.bpm) + ' bpm');
  if (it.arc) bits.push(it.arc === 'rise' ? 'warm up' : it.arc === 'cooldown' ? 'cool down' : it.arc);
  if (it.include?.length) bits.push('by ' + it.include.slice(0, 2).join(', '));
  if (it.exclude?.length) bits.push('not ' + it.exclude.slice(0, 2).join(', '));
  if (it.minutes) bits.push(it.minutes + ' min');
  if (it.tracks?.length) bits.push(it.tracks.length + ' picked by name');
  o.chips.push(...bits.map(t => ({ k: 'brain', t: '✦ ' + t })));
  o.recognized = o.chips.length > 0; o.hasDims = Object.keys(tg).length > 0 || !!o.camelot; o.brainNote = it.note || ''; o.brain = true;
  return o;
 }
 if (typeof module !== 'undefined' && module.exports) module.exports = { pick, catalog, extract, plan, sse, md, norm, intent, merge, visible, wantsMusic };
 if (typeof window === 'undefined') return;

 /* ---------- app bindings (app.js lexical globals, read without eval) ---------- */
 const W = window, $ = id => document.getElementById(id), D = document;
 const TOKEN_LS = 'afterhours:brain-token-v1', MODEL_LS = 'afterhours:brain-model-v1', CHAT_LS = 'afterhours:brain-chat-v1';
 const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
 const GL = {
  current: () => typeof current !== 'undefined' ? current : undefined, queue: () => typeof queue !== 'undefined' ? queue : undefined,
  tracks: () => typeof tracks !== 'undefined' ? tracks : undefined, playable: () => typeof playable !== 'undefined' ? playable : undefined,
  toast: () => typeof toast !== 'undefined' ? toast : undefined, renderQueue: () => typeof renderQueue !== 'undefined' ? renderQueue : undefined,
  playTrack: () => typeof playTrack !== 'undefined' ? playTrack : undefined, playlists: () => typeof playlists !== 'undefined' ? playlists : undefined,
  persist: () => typeof persist !== 'undefined' ? persist : undefined, render: () => typeof render !== 'undefined' ? render : undefined,
  favorites: () => typeof favorites !== 'undefined' ? favorites : undefined
 };
 const g = n => { try { return GL[n]?.(); } catch { return undefined; } };
 const all = () => { try { const p = g('playable'); return (g('tracks') || []).filter(t => p ? p(t) : true); } catch { return []; } };
 const byId = id => (g('tracks') || []).find(t => t.id === id);
 const feat = t => { try { return W.AfterhoursSonic?.features?.(t) || null; } catch { return null; } };
 const say = m => { try { g('toast')?.(m); } catch {} };
 const ls = { get: (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } }, set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }, del: k => { try { localStorage.removeItem(k); } catch {} } };
 const token = () => ls.get(TOKEN_LS, ''), model = () => ls.get(MODEL_LS, '');
 // A rejected token is dropped on this device only, so the encrypted keychain can't wipe a good one elsewhere.
 const dropToken = () => { if (W.AfterhoursKeychain?.reject) W.AfterhoursKeychain.reject('brain'); else ls.del(TOKEN_LS); };
 const kcLine = () => { const k = W.AfterhoursKeychain?.status?.(); if (!k) return ''; return k.status === 'synced' ? '☁ Synced to your encrypted keychain: every device where you unlock your library gets this token automatically.' : k.status === 'locked' ? '☁ Unlock your library on this device and the token syncs to your other devices, encrypted.' : '☁ Keychain sync is retrying.'; };

 /* ---------- listening context, from recorded plays only ---------- */
 function listening() {
  const evs = (W.AfterhoursTasteAdapter?.journal?.()?.events || []).filter(e => e?.startedAt).sort((a, b) => a.startedAt - b.startedAt);
  const since = Date.now() - 30 * 864e5, mins = new Map(); let plays = 0, skips = 0;
  for (const e of evs) if (e.startedAt >= since && e.artist) { mins.set(e.artist, (mins.get(e.artist) || 0) + (e.listenedSeconds || 0) / 60); plays++; if (e.earlySkip) skips++; }
  const top = [...mins].sort((a, b) => b[1] - a[1]).slice(0, 10);
  const recent = evs.slice(-10).reverse().map(e => `${new Date(e.startedAt).toLocaleString([], { weekday: 'short', hour: '2-digit', minute: '2-digit' })} — ${e.title} · ${e.artist || '?'}${e.earlySkip ? ' (skipped)' : ''}`);
  return { top, recent, plays, skips };
 }
 function context(query) {
  const cur = g('current'), lib = all(), L = listening(), f = cur && feat(cur);
  const favs = g('favorites'); const favArtists = favs ? [...new Set([...favs].map(byId).filter(Boolean).map(t => t.artist))].slice(0, 10) : [];
  const shown = pick(lib, { query, current: cur, boostArtists: [...L.top.map(x => x[0]), ...favArtists] });
  const cat = catalog(shown, feat), q = (g('queue') || []).slice(0, 8).map(byId).filter(Boolean);
  const audio = $('audio'), now = new Date();
  const lines = [
   `Local time: ${now.toLocaleString([], { weekday: 'long', hour: '2-digit', minute: '2-digit' })}.`,
   cur ? `Now ${audio && !audio.paused ? 'playing' : 'paused'}: “${cur.title}” by ${cur.artist || 'unknown'}${cur.album ? ` (${cur.album})` : ''}${audio && Number.isFinite(audio.duration) ? `, ${Math.round(audio.currentTime)}s of ${Math.round(audio.duration)}s` : ''}${f ? ` — measured energy ${f.energy?.toFixed?.(2) ?? '?'}${Number.isFinite(f.bpm) ? `, ${Math.round(f.bpm)} bpm` : ''}` : ''}.` : 'Nothing is playing.',
   q.length ? `Up Next: ${q.map(t => `${t.title} · ${t.artist}`).join('; ')}.` : 'Up Next is empty.',
   L.top.length ? `Top artists, last 30 days (minutes): ${L.top.map(([a, m]) => `${a} ${Math.round(m)}`).join(', ')}. ${L.plays} plays, ${L.skips} early skips.` : 'No listening has been recorded on this device yet.',
   L.recent.length ? `Recent plays:\n${L.recent.join('\n')}` : '',
   favArtists.length ? `Favourite artists: ${favArtists.join(', ')}.` : '',
   `Library: ${lib.length} playable tracks${shown.length < lib.length ? `; showing the ${shown.length} most relevant` : ''}. Catalog (#|title|artist|year|measured sound: e=energy 0-1, bpm, m=mood 0-1):\n${cat.text || '(empty)'}`
  ].filter(Boolean);
  return { text: lines.join('\n'), refs: cat.refs, size: lib.length };
 }
 const SYSTEM = `You are Afterhours Brain, the music companion inside Afterhours, a private lossless music player. You are warm, sharp and concise, like a great record-store friend and DJ. Answer in a few short paragraphs or bullets, never more than ~180 words unless asked.
Rules:
- You can only play music from the numbered catalog you are given. Refer to catalog tracks by their # number in the action block. Never invent catalog numbers.
- Measured sound values (energy 0–1, bpm, mood 0–1) come from audio analysis; use them for flow (energy arcs, tempo matching). Never invent measurements.
- Facts about songs and artists come from your general knowledge: say so when unsure and never present guesses as the file's metadata.
- To suggest music the user doesn't have, use "discover" (real, existing recordings only). The app never downloads them automatically; the user decides.
- If the user wants an ongoing DJ session ("be my DJ", "keep it going for an hour"), set "dj" to a short request like "late night chill for 60 min" instead of play/queue; the DJ then keeps Up Next filled from measured tracks.
- Only include actions when the user wants music played, queued, a playlist, a DJ session, or new suggestions. For pure questions, omit the block.
Format: put everything the listener should read inside <reply>…</reply> (no catalog numbers in that text, just titles and artists). Then, only if you take actions, put exactly one fenced block after </reply>:
\`\`\`json
{"play":[#,...],"queue":[#,...],"playlist":{"name":"...","tracks":[#,...]},"dj":"...","discover":[{"title":"...","artist":"...","why":"..."}]}
\`\`\`
"play" replaces what's playing (first starts now, the rest go to the front of Up Next); "queue" adds after what's playing. Omit unused keys.`;

 /* ---------- gateway client ---------- */
 // The gateway routes each call to a different free model. Reasoning models can spend the whole
 // token budget thinking and return nothing (finish_reason "length"), so: a roomy budget, a low
 // reasoning-effort hint, and one automatic retry (usually lands on another model) when the answer
 // comes back empty or cut off.
 async function once(messages, { onDelta, signal, maxTokens, temperature }) {
  const body = { messages, stream: true, max_tokens: maxTokens, temperature, reasoning_effort: 'low' }; if (model()) body.model = model();
  // Watchdog: 30 s without new text (before or mid-answer) abandons the stream; text so far is kept, an empty one is retried once.
  const ac = new AbortController(); let stalled = false; const relay = () => ac.abort(); signal?.addEventListener('abort', relay);
  let dog = 0, text = '', meta = {}; const arm = () => { clearTimeout(dog); dog = setTimeout(() => { stalled = true; ac.abort(); }, 30000); }; arm();
  try {
  const res = await fetch(GATEWAY + '/chat/completions', { method: 'POST', signal: ac.signal, headers: { Authorization: 'Bearer ' + token(), 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (!res.ok || !res.body) {
   let msg = 'Gateway error ' + res.status; try { const j = await res.json(); msg = j?.error?.message || msg; } catch {}
   throw Object.assign(new Error(msg), { code: res.status === 401 ? 'auth' : 'http', status: res.status });
  }
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader(); let buf = '', finish = null;
  const eat = events => { for (const ev of events) { if (ev.x_gateway || ev.model) meta = { model: ev.model || meta.model, key: ev.x_gateway?.key || meta.key }; const c = ev.choices?.[0]; if (c?.finish_reason) finish = c.finish_reason; const d = c?.delta?.content ?? c?.message?.content; if (d) { arm(); text += d; onDelta?.(text); } } };
  for (;;) { const { done, value } = await reader.read(); if (done) break; const r = sse(buf + value); buf = r.rest; eat(r.events); }
  if (buf.trim()) eat(sse(buf + '\n').events);
  return { text, meta, finish };
  } catch (e) {
   if (stalled && !signal?.aborted) return { text, meta, finish: 'stalled' };
   throw e;
  } finally { clearTimeout(dog); signal?.removeEventListener('abort', relay); }
 }
 const incomplete = r => !r.text.trim() || (r.finish === 'length' && ((r.text.match(/```/g) || []).length % 2 === 1 || r.text.trim().length < 60));
 async function complete(messages, { onDelta, onStatus, signal, maxTokens = 1600, temperature = .7, retry = true } = {}) {
  if (!token()) throw Object.assign(new Error('Connect your LLM gateway first.'), { code: 'no-token' });
  let r = await once(messages, { onDelta, signal, maxTokens, temperature });
  if (retry && incomplete(r) && !signal?.aborted) { onDelta?.(''); onStatus?.(r.finish === 'stalled' ? 'That model stalled, trying another' : 'Trying another model'); const r2 = await once(messages, { onDelta, signal, maxTokens: Math.min(6000, maxTokens * 2), temperature }); if (r2.text.trim().length >= r.text.trim().length || !incomplete(r2)) r = { ...r2, retried: true }; }
  return r;
 }


 /* ---------- interpreter for Oracle / DJ: words → measured targets; local engines pick the tracks ---------- */
 const INTENT_SYS = `You translate a listener's request into targets for a local music engine that picks tracks by measured audio features. Reply with ONLY one JSON object, no prose:
{"target":{"energy":0-1,"valence":0-1,"dance":0-1,"bright":0-1,"bpm":50-200},"minutes":n,"count":n,"arc":"rise|cooldown|steady|wave|peak","include":["artist"],"exclude":["artist"],"favOnly":bool,"neverPlayed":bool,"forgotten":bool,"similar":bool,"tracks":[#,...],"note":"one warm sentence, max 18 words, saying how you read the request"}
energy: 0 = ambient/sleep, .5 = mid, 1 = peak-hour. valence: 0 = dark/sad, 1 = euphoric. bright: timbre brightness. Omit anything the request doesn't imply. include/exclude must be exact names from the artist list. "similar" means "like what's playing".
Most tracks have no audio measurements, so ALSO use your knowledge of the songs: "tracks" = catalog # of the 8–25 songs that best fit the request, best first (fewer if few fit). Never invent numbers.`;
 async function interpret(text, { mode = 'vibe', state = null, signal } = {}) {
  if (W.AfterhoursPersonalSearch?.parseIntent(text)) throw Error('Use private smart search for this request.');
  const lib = all(), cur = g('current'), f = cur && feat(cur), L = listening(), now = new Date();
  const artists = [...new Set(lib.map(t => t.artist).filter(Boolean))], shown = [...new Set([cur?.artist, ...L.top.map(x => x[0]), ...artists.filter(a => norm(text).includes(norm(a))), ...artists])].filter(Boolean).slice(0, 50);
  const cat = catalog(pick(lib, { query: text, limit: 100, current: cur, boostArtists: L.top.map(x => x[0]) }), feat);
  const ctx = [`Local time: ${now.toLocaleString([], { weekday: 'long', hour: '2-digit', minute: '2-digit' })}.`,
   cur ? `Playing: “${cur.title}” by ${cur.artist}${f ? ` (measured energy ${f.energy?.toFixed?.(2)}, ${Math.round(f.bpm || 0)} bpm, mood ${f.valence?.toFixed?.(2) ?? '?'})` : ''}.` : 'Nothing playing.',
   L.top.length ? `Top artists lately: ${L.top.slice(0, 6).map(x => x[0]).join(', ')}.` : '',
   state ? `This is a live DJ session steer. Current target: ${JSON.stringify(state)}. Return the NEW full target after applying the request.` : '',
   `Library artists (most relevant): ${shown.join(' | ')}`,
   `Catalog sample (#|title|artist|year|measured sound if any):\n${cat.text}`].filter(Boolean).join('\n');
  const r = await complete([{ role: 'system', content: INTENT_SYS }, { role: 'user', content: `${ctx}\n\nRequest (${mode}): ${text}` }], { maxTokens: 1200, temperature: .2, signal });
  const { data } = extract(r.text); if (!data) throw new Error('The Brain did not return a usable plan');
  return intent(data, artists, cat.refs);
 }
 /* ---------- conversation + actions ---------- */
 let chat = ls.get(CHAT_LS, []), busy = null, root = null;
 const keep = () => ls.set(CHAT_LS, chat.slice(-24).filter(m => !m.pending).map(({ role, content, actions, model: m, error }) => ({ role, content, actions, model: m, error })));
 function apply(p) {
  const done = [], undo = { queue: (g('queue') || []).slice() };
  const Q = g('queue');
  if (p.play.length && Q) { const first = byId(p.play[0]); if (first) { g('playTrack')?.(first); AfterhoursQueue.first(p.play.slice(1).filter(id => !Q.includes(id))); done.push(`▶ ${first.title}${p.play.length > 1 ? ` + ${p.play.length - 1} up next` : ''}`); } }
  if (p.queue.length && Q) { const add = p.queue.filter(id => !Q.includes(id)); AfterhoursQueue.add(add); W.AfterhoursInsight?.picked(add, 'ask'); if (add.length) done.push(`+ ${add.length} queued`); }
  if (p.play.length || p.queue.length) { try { g('persist')?.(); g('renderQueue')?.(); } catch {} }
  if (p.dj && W.AfterhoursDJ?.start) { try { if (W.AfterhoursDJ.start(p.dj)) done.push('◎ DJ on: ' + p.dj); } catch {} }
  return { done, undo };
 }
 function savePlaylist(pl) {
  const P = g('playlists'); if (!P) return say('Playlists are not available yet');
  const p = { id: crypto.randomUUID(), name: pl.name, ids: pl.ids.slice() }; P.push(p);
  try { g('persist')?.(); g('render')?.(); } catch {} say(`Saved playlist · ${p.name} (${p.ids.length})`);
 }
 function findOutside(x) {
  close(); const s = $('search'); if (!s) return;
  s.value = `${x.title} ${x.artist}`; s.dispatchEvent(new Event('input', { bubbles: true })); s.focus(); say('Search → Get asks before anything is requested');
 }
 async function ask(text, { prompt } = {}) {
  text = String(text || '').trim(); if (!text || busy) return;
  if (W.AfterhoursPersonalSearch?.parseIntent(text)) { close(); W.AfterhoursPersonalSearch.open(text); return; }
  if (!root) open();
  const ctx = context(text);
  chat.push({ role: 'user', content: text }); const turn = { role: 'assistant', content: '', pending: true }; chat.push(turn); paint();
  const history = chat.slice(-11, -2).filter(m => !m.error && m.content).map(m => ({ role: m.role, content: m.role === 'assistant' ? visible(extract(m.content).prose) || m.content.slice(-600) : m.content }));
  const messages = [{ role: 'system', content: SYSTEM + '\n\n' + ctx.text }, ...history, { role: 'user', content: prompt || text }];
  busy = new AbortController();
  try {
   const r = await complete(messages, { signal: busy.signal, onDelta: t => { turn.content = t; live(turn); }, onStatus: m => { turn.status = m; live(turn); } });
   turn.content = r.text.trim() ? r.text + (r.finish === 'length' ? '\n\n*…cut off by the model. Tap Retry.*' : '') : 'No answer came back (the model ran out of room). Tap Retry.'; turn.model = r.meta.model; if (!r.text.trim()) turn.error = true;
   const { data } = extract(turn.content);
   if (data) { const p = plan(data, ctx.refs), res = apply(p); turn.actions = { ...p, done: res.done }; turn.undo = res.undo; }
  } catch (e) {
   if (e.name === 'AbortError') turn.content = (turn.content || '') + '\n\n*Stopped.*';
   else { turn.error = true; turn.content = e.code === 'auth' ? 'The gateway rejected this token. Paste a client token (lgw_…) again.' : e.code === 'no-token' ? e.message : `Couldn’t reach the Brain: ${e.message}`; if (e.code === 'auth') dropToken(); }
  }
  // If the gateway let a play request down, keep the music going with the local Oracle engine.
  const acted = turn.actions && (turn.actions.play.length || turn.actions.queue.length || turn.actions.dj);
  if (!acted && (turn.error || !visible(extract(turn.content).prose)) && wantsMusic(text) && W.AfterhoursOracle?.vibe) {
   const queueOnly = /\b(queue|add|up next|after this)\b/i.test(text) && !/\b(play|put on|spin|start)\b/i.test(text);
   if (queueOnly && W.AfterhoursOracle.preview) { try { const want = Number((/\b(\d{1,2})\b/.exec(text) || [])[1]) || 0, add = W.AfterhoursOracle.preview(text, want || 6), Q = g('queue'); if (add.length && Q) { AfterhoursQueue.add(add.map(t => t.id)); W.AfterhoursInsight?.picked(add.map(t => t.id), 'ask'); try { g('persist')?.(); g('renderQueue')?.(); } catch {} turn.error = false; turn.content = `The AI models were too slow just now, so the local engine read “${text}” and added ${add.length} measured tracks to Up Next.`; turn.actions = { play: [], queue: [], playlist: null, discover: [], dj: null, dropped: 0, done: [`+ ${add.length} queued`] }; turn.model = 'local engine'; } } catch {} }
   else try { const r = W.AfterhoursOracle.vibe(text); if (r?.tracks?.length) { turn.error = false; turn.content = `The AI models were too slow just now, so the local engine read “${text}” instead and is playing ${r.tracks.length} measured tracks.`; turn.actions = { play: [], queue: [], playlist: null, discover: [], dj: null, dropped: 0, done: ['▶ ' + (r.tracks[0]?.title || 'Playing'), `+ ${r.tracks.length - 1} up next`] }; turn.model = 'local engine'; } } catch {}
  }
  turn.pending = false; turn.status = ''; busy = null; keep(); paint();
 }

 /* ---------- UI ---------- */
 const SUGGEST = [
  ['◐', 'Play something for right now', 'Play something that fits right now — time of day, what I’ve been playing — and queue a 30-minute flow.'],
  ['❝', 'Tell me about this song', 'Tell me the story behind the song that’s playing: the artist, how it was made, what to listen for.'],
  ['⚡', 'Build a 45-min energy arc', 'Build a 45-minute playlist from my library that starts calm, builds to a peak and lands softly. Use measured energy and bpm.'],
  ['✦', 'What should I discover next?', 'Based on my top artists and recent plays, suggest 5 real recordings I don’t have that I’d love, and why.'],
  ['◎', 'Read my taste', 'Describe my listening taste from my recent plays and top artists in a fun, honest way. Any patterns in what I skip?'],
  ['☾', 'Wind down for sleep', 'Queue a slow, soft wind-down from my library for falling asleep.']
 ];
 const css = `
 .brn{position:fixed;inset:0;z-index:92;background:#05050799;backdrop-filter:blur(8px);display:flex;justify-content:flex-end;animation:brnF .2s}
 @keyframes brnF{from{opacity:0}}
 .brn-p{width:min(460px,100%);height:100%;display:flex;flex-direction:column;background:radial-gradient(120% 60% at 100% 0%,#7af0ff1c,transparent 60%),radial-gradient(90% 50% at 0% 100%,#d68cff1f,transparent 60%),#111115f5;border-left:1px solid #ffffff14;box-shadow:-40px 0 120px -30px #000;animation:brnS .35s cubic-bezier(.2,1.2,.4,1);padding-top:env(safe-area-inset-top)}
 @keyframes brnS{from{transform:translateX(40px);opacity:0}}
 .brn-h{display:flex;align-items:center;gap:10px;padding:16px 16px 12px;border-bottom:1px solid #ffffff10}
 .brn-orb{width:34px;height:34px;border-radius:50%;background:conic-gradient(from var(--brn-a,0deg),var(--accent,#c3ef87),#7af0ff,#d68cff,#ffb36b,var(--accent,#c3ef87));animation:brnR 5s linear infinite;box-shadow:0 0 24px #7af0ff55;flex:none}
 .brn.think .brn-orb{animation-duration:1.1s;box-shadow:0 0 34px #d68cffaa}
 @property --brn-a{syntax:'<angle>';inherits:false;initial-value:0deg}@keyframes brnR{to{--brn-a:360deg}}
 .brn-h h2{margin:0;font:700 19px 'Space Grotesk',sans-serif;flex:1}.brn-h h2 small{display:block;font:500 11px system-ui;color:#9999a7;letter-spacing:.02em}
 .brn-h button{width:34px;height:34px;border-radius:10px;color:#c9c9d3;background:#ffffff0a}
 .brn-log{flex:1;overflow:auto;padding:14px 14px 6px;display:flex;flex-direction:column;gap:10px;overscroll-behavior:contain}
 .brn-m{max-width:92%;padding:10px 13px;border-radius:16px;line-height:1.5;font-size:14.5px;word-wrap:break-word}
 .brn-m.u{align-self:flex-end;background:var(--accent,#c3ef87);color:#101013;border-bottom-right-radius:5px;font-weight:600}
 .brn-m.a{align-self:flex-start;background:#ffffff0c;border:1px solid #ffffff12;border-bottom-left-radius:5px;color:#e6e6ee}
 .brn-m.err{border-color:#ef5f7b66;background:#ef5f7b14}
 .brn-m code{background:#ffffff14;padding:1px 5px;border-radius:5px}.brn-li{display:block;padding-left:14px;position:relative}.brn-li:before{content:'•';position:absolute;left:2px;color:var(--accent,#c3ef87)}
 .brn-dots:after{content:'';display:inline-block;width:1.2em;text-align:left;animation:brnD 1s steps(4) infinite}@keyframes brnD{0%{content:''}25%{content:'.'}50%{content:'..'}75%{content:'...'}}
 .brn-act{display:flex;flex-wrap:wrap;gap:6px;margin-top:9px}.brn-act span,.brn-act button{font-size:12px;padding:5px 10px;border-radius:999px;background:#ffffff10;color:#dcdce4}
 .brn-act button{background:#c3ef8722;color:var(--accent,#c3ef87);font-weight:700}.brn-act button:hover{background:#c3ef8740}
 .brn-disc{margin-top:9px;display:grid;gap:6px}.brn-disc button{display:block;width:100%;text-align:left;padding:8px 10px;border-radius:11px;background:#7af0ff10;border:1px solid #7af0ff26;color:#e6e6ee}
 .brn-disc b{display:block}.brn-disc small{color:#9fb6bd}
 .brn-meta{margin-top:7px;font-size:10.5px;color:#7c7c8a}
 .brn-sg{display:grid;grid-template-columns:1fr 1fr;gap:8px;padding:4px 0 8px}.brn-sg button{text-align:left;padding:11px;border-radius:14px;background:#ffffff08;border:1px solid #ffffff10;color:#dcdce4;font-size:13px;line-height:1.3;transition:transform .15s,background .15s}
 .brn-sg button:hover{background:#ffffff12;transform:translateY(-1px)}.brn-sg i{display:block;font-style:normal;font-size:17px;margin-bottom:5px;color:var(--accent,#c3ef87)}
 .brn-hello{padding:6px 2px 10px;color:#c9c9d3;font-size:14px;line-height:1.5}.brn-hello b{font:700 22px 'Space Grotesk',sans-serif;display:block;margin-bottom:4px;background:linear-gradient(90deg,#fff,#7af0ff,#d68cff);-webkit-background-clip:text;background-clip:text;color:transparent}
 .brn-f{display:flex;gap:8px;padding:10px 12px calc(12px + env(safe-area-inset-bottom));border-top:1px solid #ffffff10}
 .brn-f textarea{flex:1;resize:none;max-height:120px;min-height:44px;padding:11px 13px;border-radius:14px;background:#ffffff0c;border:1px solid #ffffff18;color:#fff;font:15px system-ui;outline:none}
 .brn-f textarea:focus{border-color:#7af0ff66}
 .brn-f button{min-width:48px;border-radius:14px;background:var(--accent,#c3ef87);color:#101013;font-weight:800;font-size:17px}
 .brn-k{padding:16px;display:grid;gap:10px;color:#c9c9d3;font-size:14px;line-height:1.5}
 .brn-k input{padding:12px;border-radius:12px;background:#ffffff0c;border:1px solid #ffffff18;color:#fff;font:14px ui-monospace,monospace;-webkit-text-security:disc}
 .brn-k .row{display:flex;gap:8px}.brn-k .row button{flex:1;padding:11px;border-radius:12px;background:#ffffff10;color:#e6e6ee;font-weight:700}.brn-k .row button.go{background:var(--accent,#c3ef87);color:#101013}
 .brn-k small{color:#8b8b98}.brn-k p{margin:0}
 #brainChip{display:inline-flex;align-items:center;gap:6px}#brainChip i{font-style:normal;background:linear-gradient(90deg,#7af0ff,#d68cff);-webkit-background-clip:text;background-clip:text;color:transparent;font-weight:900}
 @media (max-width:600px){.brn-p{width:100%;border-left:0}.brn-sg{grid-template-columns:1fr 1fr}}`;
 function open(prefill) {
  if (root) { if (prefill) ask(prefill); return; }
  if (!$('brn-css')) { const s = D.createElement('style'); s.id = 'brn-css'; s.textContent = css; D.head.appendChild(s); }
  root = D.createElement('div'); root.className = 'brn';
  root.innerHTML = `<section class="brn-p" role="dialog" aria-label="Afterhours Brain"><header class="brn-h"><div class="brn-orb" aria-hidden="true"></div><h2>Brain<small class="brn-sub"></small></h2><button type="button" data-k="new" title="New conversation" aria-label="New conversation">⟲</button><button type="button" data-k="key" title="Gateway token" aria-label="Gateway token settings">⚙</button><button type="button" data-k="x" aria-label="Close">✕</button></header><div class="brn-body"></div></section>`;
  D.body.appendChild(root);
  root.addEventListener('pointerdown', e => { if (e.target === root) close(); });
  root.querySelector('.brn-h').onclick = e => { const k = e.target.closest('[data-k]')?.dataset.k; if (k === 'x') close(); if (k === 'new') { busy?.abort(); chat = []; keep(); paint(); } if (k === 'key') { root.dataset.keys = root.dataset.keys ? '' : '1'; paint(); } };
  root.addEventListener('keydown', e => { if (e.key === 'Escape') { e.preventDefault(); close(); } e.stopPropagation(); });
  W.AfterhoursHub?.pushOverlay?.(root, () => {});
  paint(); if (prefill) ask(prefill);
 }
 function close() { if (!root) return; const n = root; root = null; n.remove(); W.AfterhoursHub?.popOverlay?.(n); }
 function keysView(first) {
  return `<div class="brn-k">${first ? '<p><b>Connect your LLM gateway</b> to make Afterhours think.</p>' : '<p><b>Gateway connection</b></p>'}
  <p>Paste a <b>client token</b> (starts with <code>lgw_</code>) from the Config page of your gateway. It stays on this device and is sent only to <code>llm-gateway.brain-store.workers.dev</code>.</p>
  <input id="brnTok" type="text" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="${token() ? 'Saved · paste to replace' : 'lgw_…'}" aria-label="Gateway client token">
  <input id="brnModel" type="text" autocomplete="off" autocapitalize="none" spellcheck="false" style="-webkit-text-security:none" placeholder="Model (optional — gateway picks the best)" value="${esc(model())}" aria-label="Model override">
  <div class="row"><button type="button" data-k="paste">Paste</button><button type="button" class="go" data-k="save">Save &amp; test</button></div>
  ${token() ? `<div class="row"><button type="button" data-k="forget">Forget token${W.AfterhoursKeychain ? ' on all my devices' : ''}</button></div>` : ''}
  ${kcLine() ? `<small>${esc(kcLine())}</small>` : ''}
  <p class="brn-kst" role="status"></p>
  <small>When you ask the Brain something, your question, library titles/artists, what’s playing and recent plays are sent to your gateway and the model provider it routes to. Nothing is ever downloaded without your OK.</small></div>`;
 }
 function bindKeys(body) {
  const st = body.querySelector('.brn-kst'), inp = body.querySelector('#brnTok');
  body.querySelector('.brn-k').onclick = async e => { const k = e.target.closest('[data-k]')?.dataset.k;
   if (k === 'paste') { try { inp.value = (await navigator.clipboard.readText()).trim(); } catch { st.textContent = 'Clipboard blocked — paste into the box instead.'; } }
   if (k === 'forget') { ls.del(TOKEN_LS); delete root.dataset.keys; paint(); say('Brain token forgotten'); W.AfterhoursKeychain?.sync?.(); }
   if (k === 'save') {
    const tk = inp.value.trim() || token(); ls.set(MODEL_LS, body.querySelector('#brnModel').value.trim());
    if (!tk) { st.textContent = 'Paste a token first.'; return; }
    const prev = token(); ls.set(TOKEN_LS, tk); st.textContent = 'Testing…';
    try { const r = await complete([{ role: 'user', content: 'Reply with just: ready' }], { maxTokens: 400, temperature: 0, retry: false }); W.AfterhoursKeychain?.sync?.(); st.textContent = `Connected${r.meta.model ? ' · ' + r.meta.model : ''}${W.AfterhoursKeychain ? ' · saving to your encrypted keychain' : ''}.`; setTimeout(() => { if (root) { delete root.dataset.keys; paint(); } }, 700); }
    catch (err) { if (err.code === 'auth') { prev && prev !== tk ? ls.set(TOKEN_LS, prev) : dropToken(); st.textContent = 'That token was rejected. Use a client token (not the admin token).'; } else st.textContent = 'Saved, but the test failed: ' + err.message; }
   } };
 }
 function msgHTML(m, i) {
  if (m.role === 'user') return `<div class="brn-m u">${esc(m.content)}</div>`;
  const prose = m.error ? m.content : visible(extract(m.content).prose); let h = m.pending && !prose ? '<span class="brn-dots">Thinking</span>' : md(prose || (m.actions ? '' : m.content));
  const a = m.actions;
  if (a) {
   const bits = (a.done || []).map(d => `<span>${esc(d)}</span>`);
   if (m.undo && (a.play.length || a.queue.length)) bits.push(`<button type="button" data-undo="${i}">Undo queue</button>`);
   if (a.playlist) bits.push(a.saved ? `<span>✓ Saved “${esc(a.playlist.name)}”</span>` : `<button type="button" data-pl="${i}">♫ Save “${esc(a.playlist.name)}” (${a.playlist.ids.length})</button>`);
   if (a.dropped) bits.push(`<span>${a.dropped} unknown pick${a.dropped > 1 ? 's' : ''} ignored</span>`);
   if (bits.length) h += `<div class="brn-act">${bits.join('')}</div>`;
   if (a.discover?.length) h += `<div class="brn-disc">${a.discover.map((x, k) => `<button type="button" data-disc="${i}:${k}"><b>${esc(x.title)} · ${esc(x.artist)}</b>${x.why ? `<small>${esc(x.why)}</small>` : ''}</button>`).join('')}</div>`;
  }
  if (!m.pending && !m.error) h += `<div class="brn-meta">✦ AI · may be wrong${m.model ? ' · ' + esc(m.model) : ''}</div>`;
  if (!m.pending && i === chat.length - 1 && chat[i - 1]?.role === 'user') h += `<div class="brn-act"><button type="button" data-retry="${i}">↻ Retry</button></div>`;
  return `<div class="brn-m a${m.error ? ' err' : ''}">${h}</div>`;
 }
 function paint() {
  if (!root) return; const body = root.querySelector('.brn-body'), sub = root.querySelector('.brn-sub');
  root.classList.toggle('think', !!busy); sub.textContent = token() ? `${all().length} tracks in mind` : 'not connected';
  body.style.cssText = 'flex:1;display:flex;flex-direction:column;min-height:0';
  if (!token() || root.dataset.keys) { body.innerHTML = keysView(!token()); bindKeys(body); return; }
  const cur = g('current');
  const hello = chat.length ? '' : `<div class="brn-hello"><b>What are we feeling?</b>I know your ${all().length} tracks, what’s ${cur ? `playing (“${esc(cur.title)}”)` : 'playing'} and how you’ve been listening. Ask for a vibe, a story, a playlist — or what to discover next.</div><div class="brn-sg">${SUGGEST.map(([ic, l], k) => `<button type="button" data-sg="${k}"><i>${ic}</i>${esc(l)}</button>`).join('')}</div>`;
  body.innerHTML = `<div class="brn-log" aria-live="polite">${hello}${chat.map(msgHTML).join('')}</div><form class="brn-f"><textarea rows="1" placeholder="Ask the Brain…" aria-label="Ask the Brain"></textarea><button type="submit" aria-label="${busy ? 'Stop' : 'Send'}">${busy ? '■' : '↑'}</button></form>`;
  const log = body.querySelector('.brn-log'), ta = body.querySelector('textarea'), form = body.querySelector('form');
  log.scrollTop = log.scrollHeight;
  log.onclick = e => { const t = e.target.closest('button'); if (!t) return; const d = t.dataset;
   if (d.sg) return ask(SUGGEST[+d.sg][2]);
   if (d.retry) { if (busy) return; const q = chat[+d.retry - 1]?.content; chat.splice(+d.retry - 1, 2); keep(); return ask(q); }
   if (d.undo) { const m = chat[+d.undo], Q = g('queue'); if (m?.undo && Q) { AfterhoursQueue.set(m.undo.queue); try { g('persist')?.(); g('renderQueue')?.(); } catch {} m.undo = null; say('Up Next restored'); paint(); } }
   if (d.pl) { const m = chat[+d.pl]; if (m?.actions?.playlist && !m.actions.saved) { savePlaylist(m.actions.playlist); m.actions.saved = true; keep(); paint(); } }
   if (d.disc) { const [mi, k] = d.disc.split(':').map(Number), x = chat[mi]?.actions?.discover?.[k]; if (x) findOutside(x); } };
  ta.oninput = () => { ta.style.height = 'auto'; ta.style.height = Math.min(120, ta.scrollHeight) + 'px'; };
  ta.onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); form.requestSubmit(); } };
  form.onsubmit = e => { e.preventDefault(); if (busy) { busy.abort(); return; } const v = ta.value.trim(); if (v) { ta.value = ''; ask(v); } };
  if (!busy && matchMedia('(pointer:fine)').matches) setTimeout(() => ta.focus(), 0);
 }
 function live(turn) {
  if (!root) return; const log = root.querySelector('.brn-log'), el = log?.lastElementChild; if (!el) return;
  const prose = visible(turn.content, { final: false });
  el.innerHTML = md(prose) || `<span class="brn-dots">${esc(turn.status || 'Thinking')}</span>`; log.scrollTop = log.scrollHeight;
 }

 /* ---------- entry points ---------- */
 D.addEventListener('keydown', e => { if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'i') { if (D.querySelector('dialog[open]') && !root) return; e.preventDefault(); root ? close() : open(); } });
 try { W.AfterhoursHub?.register?.({ id: 'brain', label: 'Brain ✦', icon: '✦', hint: '⌘I · AI music companion', order: 1, open: () => open() }); } catch {}
 function mountChip() {
  if ($('brainChip')) return true; const anchor = $('featuresChip') || $('lyricsChip'); if (!anchor) return false;
  const b = D.createElement('button'); b.id = 'brainChip'; b.type = 'button'; b.className = anchor.className; b.title = 'Brain · AI music companion (⌘I)'; b.setAttribute('aria-label', 'Open Brain, the AI music companion');
  b.innerHTML = '<i aria-hidden="true">✦</i><span>Brain</span>'; b.onclick = () => open(); anchor.before(b); return true;
 }
 if (!mountChip()) { const mo = new MutationObserver(() => { if (mountChip()) mo.disconnect(); }); mo.observe(D.body, { childList: true, subtree: true }); setTimeout(() => mo.disconnect(), 15000); }
 W.addEventListener('afterhours:keychain', () => { if (root) paint(); });
 W.AfterhoursBrain = { open, close, ask, complete, interpret, merge, connected: () => !!token(), context: q => context(q || '') };
})(typeof window === 'undefined' ? globalThis : window);
