'use strict';
// flow/core.js: the thinking behind Flow, without a screen: what you know, what to review when, and what comes next. Everything is a
// plain rule that can be read and tested; no AI service is asked. Watching a video never counts as knowing something.
(function (G) {
 const DAY = 864e5, clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
 const key = t => { const d = new Date(t); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
 const TOPICS = {
  dsa: { arrays: 'Arrays & hashing', 'two-pointers': 'Two pointers', 'sliding-window': 'Sliding window', 'binary-search': 'Binary search', 'linked-lists': 'Linked lists', 'stacks-queues': 'Stacks & queues', trees: 'Trees & BST', heaps: 'Heaps', graphs: 'Graphs', backtracking: 'Backtracking', greedy: 'Greedy', dp: 'Dynamic programming', tries: 'Tries', 'union-find': 'Union find', advanced: 'Advanced patterns' },
  hld: { 'load-balancing': 'Load balancing', caching: 'Caching', 'consistent-hashing': 'Consistent hashing', indexing: 'Indexing', sharding: 'Sharding', replication: 'Replication', cap: 'CAP', queues: 'Queues & Kafka', 'rate-limiting': 'Rate limiting', 'distributed-locking': 'Distributed locks', idempotency: 'Idempotency', 'eventual-consistency': 'Eventual consistency', cdn: 'CDN', 'distributed-transactions': 'Transactions', 'capacity-estimation': 'Capacity & failure' },
  case: { 'url-shortener': 'URL shortener', whatsapp: 'WhatsApp', instagram: 'Instagram', youtube: 'YouTube', ticketmaster: 'Ticketmaster', uber: 'Uber', scheduler: 'Job scheduler', payments: 'Payments', notifications: 'Notifications', 'music-streaming': 'Music streaming' },
  lld: { solid: 'SOLID', patterns: 'Design patterns', uml: 'UML', concurrency: 'Concurrency', 'parking-lot': 'Parking lot', elevator: 'Elevator', splitwise: 'Splitwise', 'movie-booking': 'BookMyShow', 'vending-machine': 'Vending machine' }
 };
 const AREA = {}, NAME = {}; for (const [a, l] of Object.entries(TOPICS)) for (const [k, n] of Object.entries(l)) { AREA[k] = a; NAME[k] = n; }
 // What helps to know first. Only used to put things in a good order, never to lock anything.
 const AFTER = { 'two-pointers': ['arrays'], 'sliding-window': ['two-pointers'], 'binary-search': ['arrays'], 'stacks-queues': ['arrays'], trees: ['linked-lists'], heaps: ['trees'], graphs: ['trees', 'stacks-queues'], backtracking: ['trees'], greedy: ['arrays'], dp: ['backtracking'], tries: ['trees'], 'union-find': ['graphs'], advanced: ['stacks-queues', 'dp'],
  caching: ['load-balancing'], cdn: ['caching'], sharding: ['indexing'], 'consistent-hashing': ['sharding'], replication: ['indexing'], cap: ['replication'], 'eventual-consistency': ['cap'], 'distributed-locking': ['replication'], 'distributed-transactions': ['idempotency'], idempotency: ['queues'],
  'url-shortener': ['caching', 'capacity-estimation'], whatsapp: ['queues'], instagram: ['caching', 'sharding'], youtube: ['cdn', 'queues'], ticketmaster: ['distributed-locking'], uber: ['sharding'], scheduler: ['distributed-locking', 'queues'], payments: ['idempotency', 'distributed-transactions'], notifications: ['queues', 'rate-limiting'], 'music-streaming': ['cdn'],
  patterns: ['solid'], uml: ['solid'], 'parking-lot': ['uml'], elevator: ['patterns'], splitwise: ['uml'], 'movie-booking': ['concurrency'], 'vending-machine': ['patterns'] };
 const PEP = { discipline: 'Discipline', gym: 'Gym', confidence: 'Confidence', comeback: 'Comeback', focus: 'Focus', resilience: 'Mental resilience', career: 'Career motivation', desi: 'Desi mode', music: 'Live music' };
 const MODES = { open: { name: 'Keep going', mins: 0 }, quick: { name: 'Quick learn', mins: 2 }, break: { name: 'Short break', mins: 5 }, sprint: { name: 'Learning sprint', mins: 15 }, deep: { name: 'Deep dive', mins: 45 }, pep: { name: 'Motivation only', mins: 0 }, review: { name: 'Revision only', mins: 0 } };

 // ---------- what is remembered ----------
 const fresh = () => ({ v: 1, channel: 'pep', mode: 'open', mix: { dsa: 40, design: 40, pep: 20 }, every: 4, sound: true, rate: 1, captions: true, hideWatched: false, interests: [], pepTopic: '', lab: '', saved: {}, hidden: {}, seen: {}, tried: {}, quiz: {}, srs: {}, days: {}, notes: {}, added: [], packs: [] });
 const obj = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {};
 // Anything read from storage or a file, made safe: a wrong part is replaced, the rest is kept.
 function clean(raw) {
  const f = fresh(), r = obj(raw), o = { ...f }; for (const k of ['saved', 'hidden', 'seen', 'tried', 'quiz', 'srs', 'days', 'notes']) o[k] = Object.fromEntries(Object.entries(obj(r[k])).filter(([id, v]) => id !== '__proto__' && (k === 'saved' || k === 'hidden' ? Number.isFinite(v) : k === 'notes' ? Array.isArray(v) : v && typeof v === 'object')));
  for (const [id, x] of Object.entries(o.quiz)) if (!Array.isArray(x.h)) delete o.quiz[id]; for (const [id, x] of Object.entries(o.srs)) if (!Number.isFinite(x.due)) delete o.srs[id];
  for (const k of ['sound', 'captions', 'hideWatched']) if (typeof r[k] === 'boolean') o[k] = r[k];
  if (['foryou', 'pep', 'dsa', 'design'].includes(r.channel)) o.channel = r.channel; if (MODES[r.mode]) o.mode = r.mode; if (r.rate >= .5 && r.rate <= 2) o.rate = r.rate; if (Number.isInteger(r.every) && r.every >= 0 && r.every <= 20) o.every = r.every; if (PEP[r.pepTopic]) o.pepTopic = r.pepTopic;
  const m = obj(r.mix), w = ['dsa', 'design', 'pep'].map(k => Number.isFinite(m[k]) && m[k] >= 0 ? m[k] : f.mix[k]); if (w.some(Boolean)) o.mix = { dsa: w[0], design: w[1], pep: w[2] };
  o.interests = (Array.isArray(r.interests) ? r.interests : []).filter(t => NAME[t]); o.added = (Array.isArray(r.added) ? r.added : []).map(video).filter(Boolean).slice(0, 2000); o.lab = labUrl(r.lab);
  o.packs = (Array.isArray(r.packs) ? r.packs : []).filter(p => p && packUrl(p.url)).slice(0, 20).map(p => ({ url: packUrl(p.url), name: String(p.name || 'Source').slice(0, 80), at: +p.at || 0, items: (Array.isArray(p.items) ? p.items : []).map(video).filter(Boolean).slice(0, 500) })); return o;
 }

 // ---------- sources from outside ----------
 const https = u => { try { const x = new URL(String(u)); return x.protocol === 'https:' && !x.username && !x.password ? x : null; } catch { return null; } };
 const packUrl = u => https(u)?.href || '', labUrl = u => { const x = https(u); return x ? x.origin + x.pathname.replace(/\/+$/, '') : ''; };
 // {yt} a video, {list} a playlist or {url} a video file; null for anything else.
 function link(text) {
  const s = String(text || '').trim(); if (/^[\w-]{11}$/.test(s)) return { yt: s }; if (/^(?!https?:\/\/)[a-z][a-z+.-]*:/i.test(s)) return null; const u = https(/^https?:\/\//.test(s) ? s.replace(/^http:/, 'https:') : 'https://' + s); if (!u) return null; const h = u.hostname.replace(/^(www|m|music)\./, '');
  if (/^(youtube\.com|youtube-nocookie\.com|youtu\.be)$/.test(h)) { const v = h === 'youtu.be' ? u.pathname.slice(1) : u.searchParams.get('v') || /^\/(?:embed|shorts|live)\/([^/]+)/.exec(u.pathname)?.[1]; if (/^[\w-]{11}$/.test(v || '')) return { yt: v }; const l = u.searchParams.get('list'); return /^[\w-]{12,60}$/.test(l || '') ? { list: l } : null; }
  return /\.(mp4|m4v|webm|mov)$/i.test(u.pathname) ? { url: u.href } : null;
 }
 // One video from a pack, a file or storage; null when it is not one.
 function video(x) {
  if (!x || typeof x !== 'object') return null; const at = x.own ? { own: String(x.own) } : link(x.yt || x.list && 'https://www.youtube.com/playlist?list=' + x.list || x.url); if (!at || at.own && !/^[\w-]{1,40}$/.test(at.own)) return null;
  const channel = ['pep', 'dsa', 'design'].includes(x.channel) ? x.channel : 'design', topic = String(x.topic || ''), good = channel === 'pep' ? PEP[topic] : NAME[topic] && (AREA[topic] === 'dsa') === (channel === 'dsa');
  return { id: at.yt ? 'yt:' + at.yt : at.list ? 'pl:' + at.list : at.own ? 'own:' + at.own : 'url:' + at.url, kind: 'video', channel, topic: good ? topic : '', ...at, title: String(x.title || 'Video').slice(0, 200), by: String(x.by || '').slice(0, 100), level: [1, 2, 3].includes(x.level) ? x.level : 2, secs: x.secs > 0 && x.secs < 1e6 ? Math.round(x.secs) : 0, mine: true };
 }
 const pack = d => ({ name: String(d?.name || 'Source').slice(0, 80), items: (Array.isArray(d?.items) ? d.items : []).map(video).filter(Boolean).slice(0, 500) });

 // ---------- what you know ----------
 const HELP = { none: 1, hints: .7, pattern: .5, solution: .3 };
 // 0 to 1 for a topic, from questions answered and problems tried; less when it is long ago. {score, proof: how much there is to go by}
 function mastery(topic, st, lessons, now) {
  let sum = 0, w = 0; const add = (v, weight, at) => { const old = Math.pow(.5, Math.max(0, now - at) / (90 * DAY)); sum += v * weight * old; w += weight * old; };
  for (const l of lessons) { if (l.topic !== topic) continue; for (const q of l.quiz) { const a = st.quiz[q.id]; if (a) a.h.slice(-3).forEach((v, i, h) => add(v ? 1 : 0, .6 + .4 * (i + 1) / h.length, a.at)); } const t = st.tried[l.id]; if (t?.mark) add(t.mark === 'solved' ? HELP[t.help || 'none'] : t.mark === 'revisit' ? .4 : .1, 2.5, t.at); }
  return { score: w ? sum / (w + 2) : 0, proof: w }; // the 2 is doubt: one right answer is not mastery
 }
 const level = m => m < .3 ? 1 : m < .6 ? 2 : 3;

 // ---------- review at the right time ----------
 // grade: 0 forgot, 1 hard, 2 good, 3 easy. The gap grows with what you remember and starts over when you forget.
 function review(c, grade, now) {
  const o = { ival: 0, ease: 2.3, reps: 0, lapses: 0, ...c }; let { ival, ease, reps, lapses } = o;
  if (grade <= 0) { lapses += reps ? 1 : 0; reps = 0; ival = 1; ease = Math.max(1.4, ease - .25); } else { ease = clamp(ease + (grade === 3 ? .12 : grade === 1 ? -.15 : 0), 1.4, 2.8); const late = c?.due && now > c.due ? Math.min(ival, (now - c.due) / DAY) / 2 : 0; ival = reps === 0 ? [1, 1, 2, 4][grade] : reps === 1 ? [1, 3, 5, 8][grade] : Math.max(ival + 1, (ival + late) * (grade === 1 ? 1.25 : ease)); reps++; }
  ival = Math.min(180, Math.round(ival)); return { ival, ease: +ease.toFixed(2), reps, lapses, at: now, due: now + ival * DAY };
 }
 const isDue = (c, now) => !!c && key(c.due) <= key(now);
 // An early extra look does not push the next review further away; only forgetting brings it closer.
 const grade = (st, id, g, now) => { const c = st.srs[id]; if (c && !isDue(c, now) && g > 0) return c; return st.srs[id] = review(c, g, now); };

 // ---------- what comes next ----------
 const rnd = seed => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
 const long = x => x.kind === 'video' ? (x.secs || (x.brief ? 60 : x.channel === 'pep' ? 600 : 900)) / 60 : x.minutes || 5;
 const open = (st, x) => x.kind !== 'dsa' || !!st.tried[x.id]; // questions about a problem wait until you have tried it
 // One item's worth now, with the reason that counted most. Never names the topic of a problem you have not tried: that gives it away.
 function worth(x, c) {
  const { st, now, know, mode } = c, seen = st.seen[x.id], tried = st.tried[x.id], why = []; let v = 1; const add = (n, text) => { v += n; if (n > 0 && text) why.push([n, text]); };
  if (x.channel === 'pep') { if (seen?.done) v -= .9; else if (seen?.pos) add(.5, 'You were watching this'); if (st.pepTopic && c.channel === 'pep') add(x.topic === st.pepTopic ? 3 : -3); if (st.saved[x.id]) add(.15, 'You saved this'); }
  else {
   const m = know(x.topic), secret = x.kind === 'dsa' && !tried, due = isDue(st.srs[x.id], now), fit = Math.abs(x.level - level(m.score));
   if (due) add(2.2 + Math.min(1, (now - st.srs[x.id].due) / (7 * DAY)), 'Time to review this'); else if (st.srs[x.id] && x.kind !== 'video') v -= 1.6;
   if (m.proof > .5 && m.score < .5) add(.9 * (1 - m.score), secret ? 'Practice where you need it' : 'To make ' + (NAME[x.topic] || 'this') + ' stronger');
   if (tried?.mark === 'struggling') add(.5, 'You wanted another go'); if (st.interests.includes(x.topic)) add(.8, secret ? 'You asked for this kind' : 'You follow ' + NAME[x.topic]);
   add(fit === 0 ? .5 : -.35 * fit, m.proof > .5 ? 'The right next step' : ''); const first = (AFTER[x.topic] || []).filter(t => know(t).score < .25).length; v -= .3 * first; if (!first && m.proof <= .5) add(.2, 'A good place to start');
   if (x.kind === 'video') { v -= .25; if (seen?.done) v -= 1.2; else if (seen?.pos) add(.6, 'You were watching this'); } else if (seen?.n && !tried && !due) v -= Math.min(.8, .25 * seen.n); if (st.saved[x.id]) add(.3, 'You saved this'); if (x.mine) add(.25, 'You added this');
  }
  if (mode === 'deep') add(x.level === 3 || long(x) > 12 ? .5 : 0);
  if (seen?.at) v -= .8 * Math.pow(.5, (now - seen.at) / (2 * 36e5)); return { v, why: why.sort((a, b) => b[0] - a[0])[0]?.[1] || '' };
 }
 // A question worth asking now: due first, then weak, then not asked yet. Only about lessons you met (and problems you tried).
 function ask(c, not = new Set()) {
  const { st, now, lessons } = c; let best = null; for (const l of lessons) { if (!open(st, l) || st.hidden[l.id] || c.only && !c.only(l)) continue; const met = st.seen[l.id] || st.tried[l.id] || c.shown?.has(l.id) || isDue(st.srs[l.id], now) || c.mode === 'quick' && l.kind !== 'dsa'; if (!met) continue;
   for (const q of l.quiz) { if (not.has(q.id)) continue; const a = st.quiz[q.id], lastRight = a?.h.at(-1), v = (isDue(st.srs[l.id], now) ? 2 : 0) + (a ? lastRight ? -1.5 + Math.min(1, (now - a.at) / (14 * DAY)) : 1 : .8) + (1 - c.know(l.topic).score) * .5 + c.r() * .2; if (a && now - a.at < 6e5) continue; if (!best || v > best.v) best = { v, q, l }; } }
  return best && { id: 'quiz:' + best.q.id, kind: 'quiz', channel: best.l.channel, topic: best.l.topic, q: best.q, lesson: best.l, why: isDue(st.srs[best.l.id], now) ? 'Time to review this' : 'A quick check' };
 }
 // The next n things. o: {items, state, channel, mode, now, seed, n, before: [what is already in the feed]}. Same input, same feed.
 function plan(o) {
  const { items, now } = o, st = o.state, n = o.n || 12, mode = MODES[o.mode] ? o.mode : 'open', channel = mode === 'pep' ? 'pep' : o.channel, r = rnd(o.seed || 1), before = o.before || [], used = new Set(before.map(x => x.id)), lessons = items.filter(x => x.kind !== 'video'), memo = new Map();
  const know = t => { if (!memo.has(t)) memo.set(t, mastery(t, st, lessons, now)); return memo.get(t); }, c = { st, now, know, mode, channel, lessons, r, shown: new Set(before.filter(x => x.kind !== 'quiz').map(x => x.id)) };
  const max = MODES[mode].mins && MODES[mode].mins < 45 ? Math.max(6, MODES[mode].mins * 1.2) : 0;
  // A video that solves a problem waits until you have tried that problem yourself.
  const allowed = x => !st.hidden[x.id] && !(x.spoils && !st.tried[x.spoils]) && (channel === 'foryou' || x.channel === channel) && !(st.hideWatched && x.kind === 'video' && st.seen[x.id]?.done) && (mode !== 'review' || x.kind !== 'video' && isDue(st.srs[x.id], now));
  let pool = items.filter(allowed); if (max) for (const k of ['dsa', 'design', 'pep']) { const l = pool.filter(x => x.channel === k), s = l.filter(x => long(x) <= max); pool = [...pool.filter(x => x.channel !== k), ...(s.length ? s : l.sort((a, b) => long(a) - long(b)).slice(0, 6))]; } const out = [], mix = channel === 'foryou' && mode !== 'review' ? { ...st.mix } : { [channel]: 1 }, got = { dsa: 0, design: 0, pep: 0 }; if (channel === 'foryou' && mode === 'review') Object.assign(mix, { dsa: 1, design: 1 });
  if (o.pep === false) { pool = pool.filter(x => x.channel !== 'pep'); mix.pep = 0; } for (const x of before) if (x.kind !== 'quiz' && got[x.channel] !== undefined) got[x.channel]++;
  let learned = 0; for (const x of before) learned = x.kind === 'quiz' ? 0 : learned + (x.channel !== 'pep'); const every = mode === 'review' ? 1 : mode === 'quick' ? 1 : st.every; c.only = channel === 'foryou' ? null : x => x.channel === channel;
  while (out.length < n) {
   if (every && learned >= every && channel !== 'pep') { learned = 0; const q = ask(c, new Set([...used].filter(x => x.startsWith('quiz:')).map(x => x.slice(5)))); if (q) { used.add(q.id); out.push(q); continue; } }
   const left = pool.filter(x => !used.has(x.id)), ch = Object.keys(mix).filter(k => mix[k] > 0 && left.some(x => x.channel === k)); if (!ch.length) break;
   // The channel that is furthest behind its share goes next, so any stretch of the feed has the mix you chose.
   const total = ch.reduce((a, k) => a + mix[k], 0), all = ch.reduce((a, k) => a + got[k], 0) + 1, next = ch.map(k => [k, mix[k] / total * all - got[k]]).sort((a, b) => b[1] - a[1])[0][0], near = [...before, ...out].filter(x => x.kind !== 'quiz').slice(-4);
   let best = null; for (const x of left) { if (x.channel !== next) continue; const w = worth(x, c); let v = w.v + r() * .35; for (const [i, y] of near.entries()) { if (x.topic && y.topic === x.topic) v -= .25 * (i + 1); if (x.by && y.by === x.by && x.channel !== 'pep') v -= .12 * (i + 1); if (y.channel === next && y.kind === x.kind) v -= x.kind === 'video' ? .3 : .05; } if (!best || v > best.v) best = { x, v, why: w.why }; }
   got[next]++; used.add(best.x.id); c.shown.add(best.x.id); out.push({ ...best.x, why: best.why }); if (next !== 'pep') learned++;
  }
  return out;
 }

 // ---------- your picture ----------
 const totals = (st, from, to) => { const t = { secs: 0, learn: 0, asked: 0, right: 0, solved: 0, tried: 0, days: 0 }; for (const [d, x] of Object.entries(st.days)) if (d >= from && d <= to) { for (const k of ['secs', 'learn', 'asked', 'right', 'solved', 'tried']) t[k] += +x[k] || 0; if (x.learn >= 60 || x.asked || x.tried) t.days++; } return t; };
 // Days in a row with something learned. Today does not break it until it is over.
 function streak(st, now) { const did = t => { const x = st.days[key(t)]; return !!x && (x.learn >= 60 || x.asked > 0 || x.tried > 0); }; let d = new Date(now), n = 0; d.setHours(12); if (!did(d)) d.setDate(d.getDate() - 1); while (did(d)) { n++; d.setDate(d.getDate() - 1); } return n; }
 function picture(st, items, now) {
  const lessons = items.filter(x => x.kind !== 'video'), has = new Set(lessons.map(l => l.topic)), topics = Object.keys(NAME).filter(t => has.has(t)).map(id => ({ id, name: NAME[id], area: AREA[id], ...mastery(id, st, lessons, now) })), d = n => { const x = new Date(now); x.setDate(x.getDate() + n); return key(x); };
  // Ready: how much of an area you have shown you know. A topic counts in full from 0.7 on, because nobody is at 1.
  const ready = a => { const l = topics.filter(t => a.includes(t.area)); return l.length ? Math.round(100 * l.reduce((n, t) => n + Math.min(1, t.score / .7), 0) / l.length) : 0; }, due = lessons.filter(l => st.srs[l.id]).map(l => ({ l, due: st.srs[l.id].due })).sort((a, b) => a.due - b.due), probs = lessons.filter(l => l.kind === 'dsa');
  return { topics, today: totals(st, d(0), d(0)), week: totals(st, d(-6), d(0)), before: totals(st, d(-13), d(-7)), streak: streak(st, now), due, tried: probs.filter(l => st.tried[l.id]).length, solved: probs.filter(l => st.tried[l.id]?.mark === 'solved').length, problems: probs.length,
   weak: topics.filter(t => t.proof > .5 && t.score < .5).sort((a, b) => a.score - b.score), ready: { dsa: ready(['dsa']), hld: ready(['hld', 'case']), lld: ready(['lld']) }, path: topics.filter(t => t.score < .5 && (AFTER[t.id] || []).every(p => !has.has(p) || mastery(p, st, lessons, now).score >= .25)).sort((a, b) => b.proof - a.proof).slice(0, 4) };
 }
 const norm = s => String(s).toLowerCase().replace(/["'\s]/g, '').replace(/^\[|\]$/g, '');
 // What was typed for a problem's input, as a value; throws in plain words.
 function parse(type, s) {
  s = String(s).trim(); if (type === 'string') return s.replace(/^"(.*)"$/, '$1'); const num = x => { if (!/^[-+]?\d+$/.test(x.trim())) throw Error('“' + x.trim() + '” is not a whole number'); return +x; }, list = x => x.replace(/^\[|\]$/g, '').split(/[,\s]+/).filter(Boolean);
  if (type === 'int') return num(s); if (type === 'ints') return list(s).map(num); if (type === 'strings') return list(s).map(x => x.replace(/^["']|["']$/g, '')); return s.replace(/^\[\s*\[|\]\s*\]$/g, '').split(/\]\s*,\s*\[|\n|;/).map(list).filter(x => x.length).map(l => l.map(num));
 }
 const show = (type, v) => type === 'matrix' ? v.map(r => r.join(' ')).join('\n') : Array.isArray(v) ? v.join(', ') : String(v);
 const api = { DAY, TOPICS, NAME, AREA, AFTER, PEP, MODES, HELP, key, fresh, clean, link, video, pack, packUrl, labUrl, mastery, level, review, isDue, grade, plan, ask, picture, streak, totals, norm, parse, show, open, long };
 if (typeof module !== 'undefined' && module.exports) module.exports = api; if (typeof window !== 'undefined') G.AfterhoursFlowCore = Object.freeze(api);
})(typeof window === 'undefined' ? globalThis : window);
