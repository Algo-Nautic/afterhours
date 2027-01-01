'use strict';
// Afterhours Flow ∞ (Claude-owned): picks the next song from everything it can read about a song —
// measured sound (key, tempo, energy), lyrics (themes, shared words, mood, intensity, language), the
// ✦ Brain's read of each song's vibe, metadata (tags, writers, year), your history (what you finish,
// what you played after what, More/Less), and the thought you type right now.
// It shows four "doors" in Up next (Stay in it · Lift/Ease · Story thread · Rediscover), a flow river
// of the planned path, and a "What's next?" prompt in the last 30 s of a song. With Flow on and an empty
// queue, the best door is queued (so it's prefetched) and swapped if you pick another one.
// Every reason shown is backed by data; estimated sonic features (sonic.js "estimated") are never used.
(function (root) {
 /* ---------------- pure core (unit-tested in tests/flow.test.cjs) ---------------- */
 const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
 const THEMES = {
  love: 'love lover loving kiss kisses heart hearts baby darling hold forever together yours mine pyaar pyar ishq mohabbat dil jaan sanam mehboob prem प्यार इश्क़ इश्क मोहब्बत दिल जान सनम प्रेम ਪਿਆਰ ਇਸ਼ਕ ਦਿਲ ਜਾਨ',
  heartbreak: 'goodbye leave left leaving gone broken break tears cry crying over lost lose ex bewafa juda judaa alvida toota tuta टूटा जुदा बेवफ़ा अलविदा आंसू आँसू ਟੁੱਟਾ ਜੁਦਾ',
  night: 'night tonight midnight moon stars dark late lights neon city 2am 3am raat raatein shab chaand chand रात रातें चाँद चांद ਰਾਤ ਚੰਨ',
  dance: 'dance dancing party floor club move body shake bounce drop beat music nach nachle naach thumka dj नाच नाचो ਨੱਚ ਭੰਗੜਾ bhangra',
  memory: 'remember memory memories yesterday back then used old young childhood again photograph yaad yaadein purani याद यादें ਯਾਦ',
  freedom: 'free freedom fly flying run away escape wings sky open wild ride azaad udd udna आज़ाद उड़ ਉਡ',
  hurt: 'pain hurt hurting bleed scars alone lonely cold empty die dying knife dard zakhm gham tanha दर्द ज़ख्म ग़म तन्हा ਦਰਦ',
  hope: 'hope light sun sunrise morning rise shine better tomorrow believe new begin umeed roshni subah उम्मीद रोशनी सुबह ਸਵੇਰ',
  hustle: 'money cash grind hustle work boss rich paper dollars rent chase top ambition paisa पैसा ਪੈਸਾ',
  home: 'home mother mom mama father dad family town village roots ghar maa ghar घर माँ माँ गाँव ਘਰ ਮਾਂ ਪਿੰਡ',
  faith: 'god lord pray prayer heaven soul angel holy rab khuda maula allah ishwar रब ख़ुदा खुदा मौला ਰੱਬ ਵਾਹਿਗੁਰੂ',
  rain: 'rain raining storm thunder clouds monsoon barish baarish sawan बारिश सावन बादल ਮੀਂਹ',
  road: 'road drive driving car highway miles wheels gaadi safar raah raasta सफ़र सफर रास्ता राह ਸਫ਼ਰ',
  summer: 'summer sunshine beach ocean waves sea heat july garmi samandar समंदर ਸਮੁੰਦਰ',
  longing: 'miss missing waiting wait wish want need dream away far intezaar intezar door doori तेरा इंतज़ार इंतजार दूर ਉਡੀਕ',
  defiance: 'fight fighter war rebel never stand against fire burn rise loud shout ladna jung लड़ जंग ਜੰਗ',
  solitude: 'alone myself silence quiet lonely nobody room walls akela akeli tanhai अकेला अकेली तन्हाई ਇਕੱਲਾ',
  dreams: 'dream dreams dreaming sleep wake sapna sapne khwab khwaab सपना सपने ख़्वाब ਸੁਪਨਾ'
 };
 const THEME_LABEL = { love: 'love', heartbreak: 'heartbreak', night: 'late nights', dance: 'dancing', memory: 'memories', freedom: 'breaking free', hurt: 'hurt', hope: 'hope', hustle: 'the grind', home: 'home', faith: 'faith', rain: 'rain', road: 'the road', summer: 'summer', longing: 'longing', defiance: 'defiance', solitude: 'solitude', dreams: 'dreams' };
 const LEX = new Map(); for (const [k, ws] of Object.entries(THEMES)) for (const w of ws.split(/\s+/)) if (w && !LEX.has(w)) LEX.set(w, k);
 const POS = new Set('love happy smile laugh joy alive good beautiful best sweet light shine free gold sun dance fun celebrate yes bright heaven better high warm khush khushi hasna muskaan खुश खुशी मुस्कान ਖੁਸ਼'.split(' '));
 const NEG = new Set('cry tears pain hurt sad alone lonely broken die dead cold lost dark empty hate scared fear sorry never goodbye bleed gone wrong dard gham tanha rona आंसू दर्द ग़म रोना ਦਰਦ'.split(' '));
 const STOP = new Set(('the a an and or but i im i\'m you your yours me my we our us he she it its they them their this that these those to of in on at for with from by is are was were be been being am do does did done have has had not no yes oh ooh ah yeah hey na la da so just like what when where who why how all can could would should will wont don\'t dont can\'t cant ain\'t gonna wanna gotta got get let make made one up down out into over then than there here now too very more some any every each only own same such let\'s it\'s that\'s there\'s you\'re we\'re they\'re i\'ll you\'ll i\'ve i\'d ' +
  'hai hain ho hoon tha thi the ke ki ka ko se mein main mai tu tum tujhe mujhe mera meri mere tera teri tere hum ye yeh woh wo na nahi nahin bhi jo kya kyun aur to toh hi ab jab tab koi kuch sab de le ae aa ja re ve ni nu di da ne te है हैं हो था थी के की का को से में मैं तू तुम तुझे मुझे मेरा मेरी मेरे तेरा तेरी तेरे हम ये वो ना नहीं भी जो क्या और तो ही अब जब कोई कुछ सब').split(/\s+/));
 const stem = w => w.length > 5 ? w.replace(/(ing|ed|es)$/, '') : w.length > 3 ? w.replace(/s$/, '') : w;
 const lex = w => LEX.get(w) || LEX.get(stem(w)) || (w.length > 4 ? LEX.get(w.replace(/(y|ly|ies|s)$/, '')) || LEX.get(w.replace(/(ing|in')$/, '')) || LEX.get(w.replace(/(ing|ed)$/, 'e')) : undefined);
 const tokens = s => (String(s || '').toLowerCase().replace(/\[[^\]]*\]/g, ' ').match(/[\p{L}\p{M}\p{N}']+/gu) || []).map(w => w.replace(/^'+|'+$/g, '')).filter(Boolean);

 // Lyrics → profile. Only numbers and words leave this function; the lyric text itself is never stored.
 function lyricProfile(text, duration) {
  const raw = String(text || ''), lines = raw.split(/\n/).map(l => l.replace(/\[[^\]]*\]/g, '').trim()).filter(Boolean);
  const tk = tokens(raw); if (tk.length < 12) return null;
  const themes = {}, freq = new Map(); let pos = 0, neg = 0, hits = 0;
  for (const w0 of tk) {
   const w = LEX.has(w0) ? w0 : stem(w0), th = lex(w0);
   if (th) { themes[th] = (themes[th] || 0) + 1; hits++; }
   if (POS.has(w0) || POS.has(w)) pos++; if (NEG.has(w0) || NEG.has(w)) neg++;
   if (w0.length >= 3 && !STOP.has(w0) && !/^\d+$/.test(w0)) freq.set(w0, (freq.get(w0) || 0) + 1);
  }
  const tot = Object.values(themes).reduce((a, b) => a + b, 0) || 1; for (const k in themes) themes[k] = +(themes[k] / tot).toFixed(3);
  const keywords = [...freq.entries()].sort((a, b) => b[1] - a[1]).slice(0, 14).map(x => x[0]);
  const uniq = new Set(lines.map(l => l.toLowerCase())).size, rep = lines.length ? 1 - uniq / lines.length : 0;
  const wps = Number.isFinite(duration) && duration > 30 ? tk.length / duration : null;
  let script = 'Latin', ind = 0, lat = 0; for (const ch of raw) { const c = ch.codePointAt(0); if (c >= 0x0900 && c <= 0x0DFF) ind++; else if (/[a-z]/i.test(ch)) lat++; }
  if (ind > lat * .25 && ind > 8) script = /[਀-੿]/.test(raw) ? 'Gurmukhi' : 'Devanagari';
  const roman = script === 'Latin' && /\b(hai|tera|mera|dil|nahi|kya|tujhe|mujhe|sajna|ve|yaar)\b/i.test(raw);
  return { themes, keywords, valence: +clamp(.5 + .5 * (pos - neg) / (pos + neg + 3)).toFixed(3), intensity: wps == null ? null : +clamp((wps - .7) / 2.3).toFixed(3), rep: +rep.toFixed(3), lang: roman ? 'Hinglish' : script, hits };
 }
 function cosine(a, b) { if (!a || !b) return 0; let d = 0, na = 0, nb = 0; for (const k in a) { na += a[k] * a[k]; if (b[k]) d += a[k] * b[k]; } for (const k in b) nb += b[k] * b[k]; return na && nb ? d / Math.sqrt(na * nb) : 0; }
 function sharedThemes(a, b) { if (!a || !b) return []; return Object.keys(a).filter(k => b[k]).sort((x, y) => (b[y] + a[y]) - (b[x] + a[x])); }
 function camelotStep(a, b) {
  if (!a || !b) return null; const na = parseInt(a), nb = parseInt(b), la = String(a).slice(-1), lb = String(b).slice(-1); if (!na || !nb) return null;
  const d = Math.min((na - nb + 12) % 12, (nb - na + 12) % 12);
  return d === 0 && la === lb ? 1 : (d === 1 && la === lb) || (d === 0 && la !== lb) ? .85 : d === 1 ? .55 : d === 2 && la === lb ? .5 : Math.max(.1, .4 - .06 * d);
 }
 function tempoFit(a, b) { if (!a || !b) return null; let best = 9; for (const m of [1, 2, .5]) best = Math.min(best, Math.abs(Math.log2(a / b * m))); return clamp(1 - best * 6); }
 const mergeThemes = (...ms) => { const o = {}; let n = 0; for (const [m, w] of ms) if (m) { n += w; for (const k in m) o[k] = (o[k] || 0) + m[k] * w; } return n ? o : null; };
 const ago = ms => { const d = ms / 864e5; return d >= 60 ? Math.round(d / 30) + ' months' : d >= 14 ? Math.round(d / 7) + ' weeks' : Math.round(d) + ' days'; };

 // Doors: each is a weighting of the same components, plus an energy arc.
 const DOORS = {
  flow: { label: 'Stay in it', glyph: '≈', arc: 0, w: { sonic: 1.3, energy: 1.1, mood: 1, theme: .9, meta: .9, memory: 1, thought: 1.4 } },
  lift: { label: 'Lift it', glyph: '↑', arc: .2, w: { sonic: .9, energy: 2.2, mood: .7, theme: .5, meta: .5, memory: .8, thought: 1 } },
  ease: { label: 'Ease down', glyph: '↓', arc: -.2, w: { sonic: .9, energy: 2.2, mood: .7, theme: .5, meta: .5, memory: .8, thought: 1 } },
  twist: { label: 'Story thread', glyph: '❝', arc: 0, w: { sonic: .35, energy: .5, mood: .9, theme: 2.6, meta: .15, memory: .5, thought: 1.4 }, far: true },
  wild: { label: 'Wild card', glyph: '✶', arc: 0, w: { sonic: .5, energy: .5, mood: .6, theme: 1, meta: .6, memory: 1, thought: 1.4 }, far: true },
  rediscover: { label: 'Rediscover', glyph: '↺', arc: 0, w: { sonic: .6, energy: .6, mood: .7, theme: .6, meta: .5, memory: 2.4, thought: 1 }, old: true }
 };
 // Profiles: {key, artist, album, year, tags[], writers[], e:{v,c,src}, val:{v,c,src}, bpm, cam, lyr, vibe:{themes,words}, st:{n,comp,skips,last}, fb}
 function components(c, x, door, ctx) {
  const out = {}, D = DOORS[door] || DOORS.flow, put = (k, v, conf, why) => { if (conf > 0 && Number.isFinite(v)) out[k] = { v: clamp(v), c: clamp(conf), why: why || null }; };
  // sonic: measured only
  if (c.bpm && x.bpm) {
   const k = camelotStep(c.cam, x.cam), t = tempoFit(c.bpm, x.bpm), v = (k ?? .5) * .55 + t * .45;
   put('sonic', v, 1, k >= .85 ? `key ${c.cam} → ${x.cam}` : t > .8 ? `${Math.round(c.bpm)} → ${Math.round(x.bpm)} bpm` : null);
  }
  // energy arc
  if (c.e && x.e) {
   const target = clamp(c.e.v + D.arc, .05, .98), diff = x.e.v - c.e.v, v = 1 - Math.abs(x.e.v - target) * 2.4;
   const src = x.e.src === 'sound' && c.e.src === 'sound' ? '' : ' (' + (x.e.src === 'brain' ? 'Brain read' : 'from lyrics') + ')';
   put('energy', v, Math.min(c.e.c, x.e.c), D.arc > 0 && diff > .06 ? 'energy ↑' + src : D.arc < 0 && diff < -.06 ? 'softer' + src : !D.arc && Math.abs(diff) < .08 ? 'same energy' + src : null);
  }
  if (c.val && x.val) { const d = Math.abs(c.val.v - x.val.v); put('mood', 1 - d * 2, Math.min(c.val.c, x.val.c), d < .1 && c.val.c > .5 ? (c.val.v < .4 ? 'same melancholy' : c.val.v > .62 ? 'same bright mood' : null) : null); }
  // themes: lyrics + Brain vibe words
  const ct = mergeThemes([c.lyr?.themes, 1], [c.vibe?.themes, .7]), xt = mergeThemes([x.lyr?.themes, 1], [x.vibe?.themes, .7]);
  if (ct && xt) {
   let v = cosine(ct, xt), why = null; const sh = sharedThemes(ct, xt);
   if (sh.length && v > .35) why = 'both about ' + THEME_LABEL[sh[0]] + (sh[1] && v > .6 ? ' & ' + THEME_LABEL[sh[1]] : '');
   if (c.lyr?.keywords && x.lyr?.keywords) {
    const df = ctx.df || new Map(), n = ctx.dfN || 50; const words = x.lyr.keywords.filter(w => c.lyr.keywords.includes(w) && (df.get(w) || 1) <= Math.max(2, n * .08));
    if (words.length) { v = Math.min(1, v + .18 * words.length); why = `both sing “${words[0]}”` + (why ? ' · ' + why.replace('both ', '') : ''); }
   }
   if (c.lyr?.lang && x.lyr?.lang && c.lyr.lang === x.lyr.lang && c.lyr.lang !== 'Latin') v = Math.min(1, v + .1);
   put('theme', v, (c.lyr && x.lyr ? 1 : .6), why);
  }
  // metadata
  {
   const tagsC = new Set((c.tags || []).map(s => s.toLowerCase())), sh = (x.tags || []).filter(t => tagsC.has(t.toLowerCase()));
   const jac = tagsC.size && x.tags?.length ? sh.length / (new Set([...tagsC, ...x.tags.map(s => s.toLowerCase())]).size) : null;
   const sameArtist = c.artist && x.artist && c.artist.toLowerCase() === x.artist.toLowerCase(), wr = (x.writers || []).find(w => (c.writers || []).includes(w));
   const yr = c.year && x.year ? 1 - Math.min(1, Math.abs(c.year - x.year) / 15) : null;
   const parts = [jac, sameArtist ? .8 : null, wr ? .9 : null, yr].filter(v => v != null);
   if (parts.length) {
    let v = parts.reduce((a, b) => a + b, 0) / parts.length; if (D.far) v = 1 - v;
    put('meta', v, Math.min(1, .35 * parts.length + (jac != null ? .3 : 0)), D.far ? null : wr ? 'same writer: ' + wr : sh.length ? 'both ' + sh[0] : sameArtist ? 'more ' + x.artist : yr > .85 && x.year ? 'also ' + x.year : null);
   }
  }
  // memory: transitions you made before, completion, feedback
  {
   const tr = ctx.trans?.get(c.key + '>' + x.key) || 0, st = x.st || {}, n = st.n || 0, comp = st.comp || 0;
   const fin = (comp + 1) / (n + 2), fbv = x.fb === 'more' ? .25 : x.fb === 'less' ? -.35 : 0;
   let v = (x.chance ?? fin) * .55 + (1 - Math.exp(-tr / 1.5)) * .45 + fbv, why = tr >= 2 ? `you've played it after this ${tr}×` : n >= 4 && fin >= .75 ? `you finish it ${comp}/${n}` : x.fb === 'more' ? 'you asked for more' : null;
   if (D.old) {
    const since = st.last ? (ctx.now - st.last) : 0, loved = comp >= 2 && fin > .6;
    v = loved && since > 10 * 864e5 ? clamp(.6 + Math.min(.4, since / (90 * 864e5))) * (fin + .2) : loved ? .25 : .05;
    if (loved && since > 10 * 864e5) why = `loved, not heard in ${ago(since)}`;
   }
   put('memory', v, Math.min(1, .3 + (n + tr * 2) / 8), why);
   if (x.sp && Number.isFinite(x.sp.value) && x.sp.confidence > .2) put('soundprint', .5 + x.sp.value * .5, x.sp.confidence * .8, null);
  }
  // the thought you typed
  if (ctx.thought) {
   const T = ctx.thought, parts = []; let why = null;
   if (T.themes && xt) { const v = cosine(T.themes, xt); parts.push(v); const sh = sharedThemes(T.themes, xt); if (v > .3 && sh.length) why = `fits “${T.text}”`; }
   if (T.energy != null && x.e) parts.push(1 - Math.abs(T.energy - x.e.v) * 2);
   if (T.valence != null && x.val) parts.push(1 - Math.abs(T.valence - x.val.v) * 2);
   if (T.words?.length && x.lyr?.keywords) { const hit = T.words.find(w => x.lyr.keywords.includes(w)); if (hit) { parts.push(1); why = `sings “${hit}”`; } }
   if (parts.length) put('thought', parts.reduce((a, b) => a + b, 0) / parts.length, .9, why);
  }
  return out;
 }
 function scoreWith(comp, door, learn) {
  const D = DOORS[door] || DOORS.flow; let num = 0, den = 0;
  for (const [k, r] of Object.entries(comp)) { const w = (D.w[k] ?? .6) * (learn?.[k] ?? 1) * r.c; num += w * r.v; den += w; }
  if (!den) return .4; const mean = num / den, ev = Math.min(1, den / 3.2);
  return .45 + (mean - .45) * ev; // little evidence → stays near neutral
 }
 // Scoring a large library takes real time. The *…Steps versions can stop between songs (yield); the plain ones run to the end.
 const atOnce = steps => { for (;;) { const r = steps.next(); if (r.done) return r.value; } };
 const rank = (...a) => atOnce(rankSteps(...a)), doors = (...a) => atOnce(doorSteps(...a)), plan = (...a) => atOnce(planSteps(...a));
 function* rankSteps(c, pool, door, ctx) {
  const D = DOORS[door] || DOORS.flow, out = []; let n = 0;
  for (const x of pool) {
   if (!(++n & 63)) yield;
   if (!x || x.key === c.key || x.fb === 'hide') continue;
   if (D.far && x.artist && c.artist && x.artist.toLowerCase() === c.artist.toLowerCase()) continue;
   const comp = components(c, x, door, ctx); let s = scoreWith(comp, door, ctx.learn);
   const r = ctx.recent?.get(x.key); if (r != null) s -= r < 8 ? 1.5 : r < 25 ? .3 : .08; // don't loop
   if (ctx.recentArtists?.get((x.artist || '').toLowerCase()) < 2 && !D.far) s -= .08;
   s += ((hash(c.key + x.key + (ctx.salt || '')) % 1000) / 1000 - .5) * .04; // gentle variety
   out.push({ x, s, comp, door });
  }
  return out.sort((a, b) => b.s - a.s);
 }
 function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
 function reasons(r, max = 2) { const order = ['thought', 'theme', 'memory', 'sonic', 'energy', 'mood', 'meta']; return order.map(k => r.comp[k]).filter(c => c?.why && c.v > .5).sort((a, b) => b.v * b.c - a.v * a.c).slice(0, max).map(c => c.why); }
 function* doorSteps(c, pool, ctx) {
  const used = new Set(), res = [];
  const shift = ctx.shift || (c.e ? (c.e.v > .66 ? 'ease' : c.e.v < .36 ? 'lift' : ctx.lateNight ? 'ease' : 'lift') : ctx.lateNight ? 'ease' : 'lift');
  for (const d of ['flow', shift, 'twist', 'rediscover']) {
   const r = (yield* rankSteps(c, pool, d, ctx)).find(r => !used.has(r.x.key) && (d !== 'twist' || (r.comp.theme?.v > .3 || r.comp.thought?.v > .5)) && (d !== 'rediscover' || r.comp.memory?.why) && ((d !== 'lift' && d !== 'ease') || r.comp.energy?.why));
   if (r) { used.add(r.x.key); res.push({ ...r, why: reasons(r) }); }
  }
  if (res.length < 3) for (const r of yield* rankSteps(c, pool, 'wild', ctx)) { if (res.length >= 3) break; if (!used.has(r.x.key)) { used.add(r.x.key); res.push({ ...r, why: reasons(r).length ? reasons(r) : ['a different artist'] }); } }
  return res;
 }
 function* planSteps(c, pool, ctx, n = 5) {
  const path = [], seen = new Set([c.key]); let cur = c;
  for (let i = 0; i < n; i++) { const r = (yield* rankSteps(cur, pool.filter(p => !seen.has(p.key)), 'flow', ctx))[0]; if (!r) break; path.push(r); seen.add(r.x.key); cur = r.x; }
  return path;
 }
 // Online learning: nudge component weights toward what made the chosen door different from the others.
 function learnFrom(learn, chosen, others, rate = .18) {
  const L = { ...(learn || {}) }, ks = new Set([...Object.keys(chosen.comp || {}), ...others.flatMap(o => Object.keys(o.comp || {}))]);
  for (const k of ks) { const a = chosen.comp?.[k]?.v ?? .5, b = others.length ? others.reduce((s, o) => s + (o.comp?.[k]?.v ?? .5), 0) / others.length : .5; L[k] = +clamp((L[k] ?? 1) * Math.exp(rate * (a - b)), .5, 2.2).toFixed(3); }
  return L;
 }
 function readThought(text) {
  const tk = tokens(text), themes = {}; let pos = 0, neg = 0, e = null;
  for (const w0 of tk) { const th = lex(w0); if (th) themes[th] = (themes[th] || 0) + 1; if (POS.has(w0)) pos++; if (NEG.has(w0)) neg++; }
  if (/\b(gym|workout|run|running|hype|pump|party|energy|loud|fast|dance|drive)\b/i.test(text)) e = .82;
  if (/\b(sleep|calm|chill|slow|soft|tired|study|focus|quiet|relax|rain)\b/i.test(text)) e = e == null ? .3 : e;
  if (/\b(sad|cry|miss|hurt|alone|lonely|heartbroken)\b/i.test(text)) neg += 2;
  if (/\b(happy|good|great|excited|celebrate|win|won)\b/i.test(text)) pos += 2;
  const words = tk.filter(w => w.length >= 3 && !STOP.has(w));
  return { text: String(text).trim().slice(0, 40), themes: Object.keys(themes).length ? themes : null, energy: e, valence: pos + neg ? clamp(.5 + .5 * (pos - neg) / (pos + neg + 1)) : null, words, at: Date.now() };
 }
 const core = { lyricProfile, cosine, camelotStep, tempoFit, components, scoreWith, rank, doors, plan, learnFrom, readThought, DOORS, THEME_LABEL };
 if (typeof module !== 'undefined' && module.exports) module.exports = core;
 if (typeof window === 'undefined') return;

 /* ---------------- browser ---------------- */
 const W = window, $ = id => document.getElementById(id), LS = 'afterhours:flow-v1', LYR = 'afterhours:flow-lyrics-v1', VIBE = 'afterhours:flow-vibes-v1';
 // app.js top-level bindings (classic-script globals, not window properties)
 const GL = { queue: () => queue, current: () => current, tracks: () => tracks, audio: () => audio, playable: () => playable, persist: () => persist, renderQueue: () => renderQueue, playTrack: () => playTrack, toast: () => toast, art: () => art };
 const g = n => { try { return GL[n](); } catch { return undefined; } };
 const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
 const ls = { get: (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} } };
 const S = () => W.AfterhoursSonic, TA = () => W.AfterhoursTasteAdapter, SP = () => W.AfterhoursSoundprint, LY = () => W.AfterhoursLyrics, BR = () => W.AfterhoursBrain;
 const keyOf = t => { try { return TA()?.key?.(t) || t?.id; } catch { return t?.id; } };
 let st = { on: true, learn: {}, thought: null, chosen: 0, ...ls.get(LS, {}) };
 const lyrC = ls.get(LYR, {}), vibeC = ls.get(VIBE, {});
 const save = () => ls.set(LS, st);
 let lastDoors = [], lastPlan = [], forId = null, flowPick = null, userPick = null /* a door you tapped: yours, not Flow's */, asked = null, startedAt = 0, prevWasAuto = null, dirty = false;

 // The demo songs are for a library that is still empty.
 function library() { try { const l = (TA()?.library?.() || g('tracks') || []).filter(t => { try { return g('playable')(t); } catch { return true; } }); return l.some(t => !t.demo) ? l.filter(t => !t.demo) : l; } catch { return []; } }
 function journal() { try { return TA()?.journal?.() || {}; } catch { return {}; } }
 let picks = null;
 function profile(t, j) {
  const k = keyOf(t), r = j.tracks?.[k] || {}, f = (() => { try { return S()?.isReal?.(t) ? S().features(t) : null; } catch { return null; } })();
  const lyr = lyrC[k] && lyrC[k] !== 0 ? lyrC[k] : null, vb = vibeC[k] && !vibeC[k].x ? vibeC[k] : null;
  let e = null, val = null;
  if (f) { e = { v: f.energy, c: 1, src: 'sound' }; val = { v: f.valence, c: .7, src: 'sound' }; }
  if (vb) { if (!e) e = { v: vb.e, c: .6, src: 'brain' }; if (!val) val = { v: vb.m, c: .6, src: 'brain' }; else val = { v: val.v * .5 + vb.m * .5, c: .8, src: 'mix' }; }
  if (lyr) { if (!val) val = { v: lyr.valence, c: .4, src: 'lyrics' }; if (!e && lyr.intensity != null) e = { v: .25 + lyr.intensity * .6, c: .3, src: 'lyrics' }; }
  let sp = null; try { sp = SP()?.score?.(t) || null; } catch {}
  const fbv = j.tasteFeedback?.[k]?.value; let chance; try { chance = picks?.chance(t).p; } catch {}
  return { t, chance, key: k, artist: t.artist, album: t.album, year: +t.year || null, tags: t.vault?.features?.tags || [], writers: (t.vault?.features?.writers || []).map(w => w?.name).filter(Boolean), e, val, bpm: f?.bpm || null, cam: f?.keyConfident !== false ? f?.camelot : null, lyr, vibe: vb ? { themes: vb.th } : null, st: { n: r.count || 0, comp: r.completions || 0, skips: r.skips || 0, last: r.last || 0 }, fb: fbv, sp };
 }
 function context(j, lib) {
  const evs = (j.events || []).slice().sort((a, b) => (a.startedAt || 0) - (b.startedAt || 0)), trans = new Map(), recent = new Map(), recentArtists = new Map();
  for (let i = 1; i < evs.length; i++) { const a = evs[i - 1], b = evs[i]; if (!a.trackKey || !b.trackKey || (b.startedAt - (a.endedAt || a.startedAt)) > 9e4 || b.earlySkip) continue; const k = a.trackKey + '>' + b.trackKey; trans.set(k, (trans.get(k) || 0) + (b.completed ? 1 : .5)); }
  const tail = evs.slice(-40).reverse(); tail.forEach((e, i) => { if (!recent.has(e.trackKey)) recent.set(e.trackKey, i); });
  const byKey = new Map(lib.map(t => [keyOf(t), t])); tail.slice(0, 6).forEach((e, i) => { const a = (byKey.get(e.trackKey)?.artist || '').toLowerCase(); if (a && !recentArtists.has(a)) recentArtists.set(a, i); });
  const df = new Map(); let dfN = 0; for (const v of Object.values(lyrC)) if (v && v.keywords) { dfN++; for (const w of v.keywords) df.set(w, (df.get(w) || 0) + 1); }
  const h = new Date().getHours(); let thought = st.thought && Date.now() - st.thought.at < 90 * 6e4 ? st.thought : null; if (!thought && st.thought) { st.thought = null; save(); }
  return { trans, recent, recentArtists, df, dfN, now: Date.now(), lateNight: h >= 23 || h < 5, learn: st.learn, thought, salt: String(Math.floor(Date.now() / 36e5)) };
 }
 const compute = () => { job++; return atOnce(computeSteps()); };
 // The same in slices of a few milliseconds, so a song can start and a finger can scroll in between. A newer call replaces it.
 // MessageChannel, not setTimeout: timers slow down to one a second while the screen is off.
 let job = 0, step = null; const line = new MessageChannel(); line.port1.onmessage = () => step?.();
 function computeSoon(then, wait = 0) {
  const mine = ++job; let steps = null;
  step = () => { if (mine !== job) return; steps ||= computeSteps(); const end = performance.now() + 5; for (;;) { const r = steps.next(); if (r.done) { step = null; return then(); } if (performance.now() > end) return line.port2.postMessage(0); } };
  setTimeout(() => { if (mine === job) step(); }, wait);
 }
 function* computeSteps() {
  const cur = g('current'); if (!cur) { lastDoors = []; lastPlan = []; return; }
  try { picks = W.AfterhoursPicks?.now() || null; } catch { picks = null; } // one shared model for the whole pass
  const j = journal(), lib = library(), ctx = context(j, lib), c = profile(cur, j);
  const qset = new Set((g('queue') || []).filter(id => id !== flowPick)), pool = []; let n = 0;
  for (const t of lib) { if (!(++n & 63)) yield; if (!qset.has(t.id) && !W.AfterhoursRest?.resting(t.id)) pool.push(profile(t, j)); }
  const d = yield* doorSteps(c, pool, ctx), p = yield* planSteps(c, pool, ctx, 5);
  lastDoors = d; lastPlan = p; forId = cur.id; dirty = false;
  return { c, pool, ctx };
 }
 /* --------- queue integration: one auto pick, only when your queue is empty --------- */
 function syncPick() {
  const Q = g('queue'); if (!Q) return;
  if (flowPick && flowPick !== userPick && Q.includes(flowPick) && AfterhoursQueue.yours(flowPick)) flowPick = null;
  if (flowPick && Q.includes(flowPick) && Q.length > 1) { if (flowPick !== userPick) AfterhoursQueue.unfeed([flowPick]); flowPick = null; commit(false); return; } // you're steering
  // A playlist, album or artist you started plays through first; Flow takes over when it runs out (like autoplay).
  if (inContext()) { if (flowPick && Q.length === 1 && Q[0] === flowPick && flowPick !== userPick) { AfterhoursQueue.unfeed([flowPick]); flowPick = null; commit(); } return; }
  if (!st.on || !lastDoors.length) return;
  const want = lastDoors[0].x.t.id;
  if (!Q.length) { AfterhoursQueue.feed([want]); flowPick = want; userPick = null; W.AfterhoursInsight?.picked(want, 'flow'); commit(); }
  else if (Q.length === 1 && Q[0] === flowPick && flowPick !== want && !chosenFor && flowPick !== userPick) { AfterhoursQueue.unfeed([Q[0]]); AfterhoursQueue.feed([want]); flowPick = want; userPick = null; W.AfterhoursInsight?.picked(want, 'flow'); commit(); }
 }
 function inContext() {
  try {
   const C = W.AfterhoursConnect, cx = C?.context?.(), src = C?.source?.(), cur = g('current');
   if (!cx || !/^(pl:|album:|artist:)/.test(cx.v || '') || cx.q || !src || !cur) return false;
   const i = src.findIndex(t => t.id === cur.id), sh = typeof settings !== 'undefined' && settings.shuffle, rep = typeof settings !== 'undefined' && settings.repeat;
   return i >= 0 && (sh || rep ? src.length > 1 : i < src.length - 1);
  } catch { return false; }
 }
 let chosenFor = null, painting = false;
 function commit(paint = true) { try { g('persist')(); } catch {} if (paint) { try { painting = true; g('renderQueue')(); } catch {} finally { painting = false; } } }
 function choose(i, how = 'tap') {
  const d = lastDoors[i], Q = g('queue'); if (!d || !Q) return;
  const id = d.x.t.id;
  const rest = Q.filter((x, k) => x !== id && !(k === 0 && x === flowPick));
  W.AfterhoursInsight?.picked(id, null); AfterhoursQueue.set([id, ...rest]); flowPick = Q.length === 1 ? id : null; userPick = flowPick; chosenFor = forId;
  st.learn = core.learnFrom(st.learn, d, lastDoors.filter((_, k) => k !== i)); st.chosen++; save();
  commit(); hideAsk();
  toast(`${DOORS[d.door].glyph} Next: ${d.x.t.title}` + (d.why[0] ? ' — ' + d.why[0] : ''));
  if (how === 'now') { try { AfterhoursQueue.take(0); flowPick = null; commit(); g('playTrack')(d.x.t); } catch {} }
 }
 function toast(m) { try { g('toast')(m); } catch {} }
 /* --------- enrichment: lyrics (LRCLIB, same opt-in as lyrics.js) and ✦ Brain vibes --------- */
 let lyrBusy = false, lyrCount = 0, lyrHour = 0;
 async function idbLyrics(id) {
  try { if (indexedDB.databases && !(await indexedDB.databases()).some(d => d.name === 'afterhours-lyrics')) return null;
   const db = await new Promise((res, rej) => { const r = indexedDB.open('afterhours-lyrics'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
   if (!db.objectStoreNames.contains('lyrics')) { db.close(); return null; }
   return await new Promise(r => { const q = db.transaction('lyrics').objectStore('lyrics').get(id); q.onsuccess = () => r(q.result || null); q.onerror = () => r(null); });
  } catch { return null; }
 }
 async function readLyrics(t) {
  const k = keyOf(t); if (k in lyrC) return false;
  const c = await idbLyrics(t.id); let text = c && c.source !== 'none' ? (c.synced || c.plain || '') : '';
  if (!text && c?.instrumental) { lyrC[k] = 0; return true; }
  if (!text) {
   const L = LY(); if (!L?.optedIn?.() || !L._core) return false;
   if (Date.now() - lyrHour > 36e5) { lyrHour = Date.now(); lyrCount = 0; } if (lyrCount >= 45) return false; lyrCount++;
   const q = new URLSearchParams({ track_name: L._core.stripTitle(t.title) || t.title, artist_name: L._core.artists(t.artist)[0] || t.artist });
   try { const r = await fetch('https://lrclib.net/api/search?' + q, { credentials: 'omit', referrerPolicy: 'no-referrer' }); if (!r.ok) return false; const rec = L._core.pick(t, await r.json(), Number(t.duration) || NaN, []); if (!rec) { lyrC[k] = 0; return true; } if (rec.instrumental) { lyrC[k] = 0; return true; } text = rec.syncedLyrics || rec.plainLyrics || ''; } catch { return false; }
  }
  const p = text ? lyricProfile(text, Number(t.duration) || null) : null; lyrC[k] = p || 0;
  const keys = Object.keys(lyrC); if (keys.length > 1500) delete lyrC[keys[0]]; ls.set(LYR, lyrC); return true;
 }
 async function enrichLyrics() {
  if (lyrBusy || document.hidden) return; lyrBusy = true;
  try {
   const cur = g('current'); const want = [cur, ...lastDoors.map(d => d.x.t), ...lastPlan.map(p => p.x.t)].filter(Boolean);
   // then a slow sweep of the library, most-played first
   const j = journal(); want.push(...library().sort((a, b) => (j.tracks?.[keyOf(b)]?.count || 0) - (j.tracks?.[keyOf(a)]?.count || 0)).slice(0, 120));
   let changed = 0; for (const t of want) { if (keyOf(t) in lyrC) continue; if (await readLyrics(t)) changed++; await new Promise(r => setTimeout(r, 1800)); if (changed >= 6 || document.hidden) break; }
   if (changed) { dirty = true; refresh(); }
  } finally { lyrBusy = false; }
 }
 let vibeAt = 0;
 async function enrichVibes() {
  const B = BR(); if (!B?.connected?.() || Date.now() - vibeAt < 12e4 || document.hidden) return; vibeAt = Date.now();
  const cur = g('current'), j = journal();
  const cand = [cur, ...lastDoors.map(d => d.x.t), ...lastPlan.map(p => p.x.t), ...library().sort((a, b) => (j.tracks?.[keyOf(b)]?.count || 0) - (j.tracks?.[keyOf(a)]?.count || 0))].filter(t => t && !vibeC[keyOf(t)]);
  const batch = [...new Map(cand.map(t => [keyOf(t), t])).values()].slice(0, 16); if (batch.length < 3) return;
  const list = batch.map((t, i) => `${i}|${t.title}|${t.artist}`).join('\n');
  const sys = 'You rate songs you know. For each line "i|title|artist" output one JSON line {"i":i,"e":0-9 energy,"m":0-9 mood sad→euphoric,"th":[up to 3 of: ' + Object.keys(THEMES).join(',') + ']}. Unknown song → {"i":i,"x":1}. Output only the lines.';
  try {
   const r = await B.complete([{ role: 'system', content: sys }, { role: 'user', content: list }], { maxTokens: 700, temperature: .1, retry: false });
   let n = 0; for (const line of String(r?.text || '').split(/\n/)) { const m = line.match(/\{.*\}/); if (!m) continue; try { const o = JSON.parse(m[0]), t = batch[o.i]; if (!t) continue; if (o.x) { vibeC[keyOf(t)] = { x: 1 }; continue; } if (!Number.isFinite(+o.e) || !Number.isFinite(+o.m)) continue; const th = {}; (o.th || []).filter(k => THEMES[k]).forEach((k, idx) => th[k] = 1 / (idx + 1)); vibeC[keyOf(t)] = { e: clamp(+o.e / 9), m: clamp(+o.m / 9), th: Object.keys(th).length ? th : null }; n++; } catch {} }
   if (n) { for (const k in vibeC) if (vibeC[k]?.x) delete vibeC[k].e; ls.set(VIBE, vibeC); dirty = true; refresh(); }
  } catch {}
 }
 for (const k in vibeC) if (vibeC[k]?.x) delete vibeC[k]; // unknown ones get retried later
 async function thoughtBrain(text) {
  const B = BR(); if (!B?.connected?.()) return;
  try {
   const r = await B.complete([{ role: 'system', content: 'Map a listener\'s current thought to music targets. Reply one JSON: {"e":0-9 energy,"m":0-9 mood sad→euphoric,"th":[up to 3 of: ' + Object.keys(THEMES).join(',') + ']}' }, { role: 'user', content: text }], { maxTokens: 120, temperature: .1, retry: false });
   const m = String(r?.text || '').match(/\{[\s\S]*\}/); if (!m) return; const o = JSON.parse(m[0]); if (!st.thought || st.thought.text !== text.slice(0, 40)) return;
   const th = { ...(st.thought.themes || {}) }; (o.th || []).filter(k => THEMES[k]).forEach(k => th[k] = (th[k] || 0) + 1);
   st.thought = { ...st.thought, themes: Object.keys(th).length ? th : null, energy: Number.isFinite(+o.e) ? clamp(+o.e / 9) : st.thought.energy, valence: Number.isFinite(+o.m) ? clamp(+o.m / 9) : st.thought.valence, brain: true }; save(); dirty = true; refresh();
  } catch {}
 }
 /* --------- UI: crossroads in Up next --------- */
 const artOf = t => { try { return g('art')(t); } catch { return '<div class="art"></div>'; } };
 function coverage() { const lib = library(); let sound = 0, lyr = 0, vb = 0; for (const t of lib) { const k = keyOf(t); try { if (S()?.isReal?.(t)) sound++; } catch {} if (lyrC[k]) lyr++; if (vibeC[k]?.th !== undefined || vibeC[k]?.e != null) vb++; } return { n: lib.length, sound, lyr, vb }; }
 function river() {
  const cur = g('current'); if (!cur || !lastPlan.length) return '';
  const j = journal(), recent = (j.events || []).slice(1, 4).reverse().map(e => library().find(t => keyOf(t) === e.trackKey)).filter(Boolean);
  const nextId = (g('queue') || [])[0], nodes = [...recent.map(t => ({ t, kind: 'past' })), { t: cur, kind: 'now' }];
  const nt = nextId && library().find(t => t.id === nextId); if (nt) nodes.push({ t: nt, kind: 'next' });
  for (const p of lastPlan) if (nodes.length < 10 && !nodes.some(n => n.t.id === p.x.t.id)) nodes.push({ t: p.x.t, kind: 'plan' });
  const Wd = 320, H = 70, n = nodes.length, pts = nodes.map((nd, i) => { const p = profile(nd.t, j); const e = p.e ? p.e.v : null; return { ...nd, x: 14 + i * (Wd - 28) / Math.max(1, n - 1), y: e == null ? H / 2 : H - 10 - e * (H - 20), known: e != null, hue: (() => { try { return S()?.isReal?.(nd.t) ? S().hue(nd.t) : (hash(nd.t.artist || '') % 360); } catch { return 200; } })() }; });
  const d = pts.map((p, i) => (i ? 'L' : 'M') + p.x.toFixed(1) + ' ' + p.y.toFixed(1)).join(' ');
  return '<div class="fl-river" role="img" aria-label="Flow path: energy of recent, now and planned songs"><svg viewBox="0 0 ' + Wd + ' ' + H + '" preserveAspectRatio="none"><path d="' + d + '" class="fl-line"/>' +
   pts.map(p => '<circle cx="' + p.x.toFixed(1) + '" cy="' + p.y.toFixed(1) + '" r="' + (p.kind === 'now' ? 7 : p.kind === 'next' ? 5.5 : 4) + '" class="fl-dot fl-' + p.kind + (p.known ? '' : ' fl-unk') + '" style="--h:' + p.hue + '"><title>' + esc(p.t.title + ' — ' + p.t.artist + (p.known ? '' : ' (energy unknown)')) + '</title></circle>').join('') +
   '</svg><div class="fl-river-cap"><span>before</span><span>● now</span><span>ahead →</span><button type="button" data-fl="lock" title="Queue this whole path">Queue path ⤓</button></div></div>';
 }
 function card(d, i) {
  const t = d.x.t, D = DOORS[d.door], next = (g('queue') || [])[0] === t.id, pct = Math.round(clamp(d.s) * 100);
  return '<button type="button" class="fl-door fl-d-' + d.door + (next ? ' fl-on' : '') + '" data-fl-i="' + i + '" style="--fl-p:' + pct + '%"><span class="fl-dl"><b>' + D.glyph + '</b>' + esc(D.label) + (next ? '<em>up next</em>' : '') + '</span>' + artOf(t) +
   '<span class="fl-tt">' + esc(t.title) + '</span><span class="fl-ar">' + esc(t.artist || '') + '</span><span class="fl-why">' + (d.why.length ? d.why.map(w => '<i>' + esc(w) + '</i>').join('') : '<i class="fl-faint">fits your flow</i>') + '</span><span class="fl-meter" aria-hidden="true"></span></button>';
 }
 function paint() {
  const panel = $('queuePanel'); if (!panel) return;
  let box = $('flowBox'); if (!box) { box = document.createElement('section'); box.id = 'flowBox'; box.className = 'fl'; }
  if (panel.firstElementChild !== box) panel.prepend(box);
  const cv = coverage(), T = st.thought && Date.now() - st.thought.at < 90 * 6e4 ? st.thought : null, cur = g('current');
  box.innerHTML = '<header class="fl-h"><div><b>Flow ∞</b><small>' + (st.on ? 'choosing your next song from sound, lyrics, mood &amp; history' : 'off — songs follow your list') + '</small></div><button type="button" class="fl-sw" data-fl="toggle" aria-pressed="' + st.on + '">' + (st.on ? 'On' : 'Off') + '</button><button type="button" class="fl-more" data-fl="more" aria-label="More about what comes next" aria-expanded="' + panel.classList.contains('qt-flow') + '">···</button></header>' +
   '<form class="fl-thought" data-fl="thought"><input id="flowThought" maxlength="80" autocomplete="off" placeholder="' + (T ? '' : 'What’s on your mind? rain · gym · missing home · 3am drive') + '" value="' + esc(T ? T.text : '') + '" aria-label="Steer the flow with a thought">' + (T ? '<button type="button" data-fl="clear" aria-label="Clear thought">✕</button>' : '<button type="submit">Steer</button>') + '</form>' +
   (cur ? river() + '<div class="fl-doors" role="group" aria-label="Choose what plays next">' + (lastDoors.length ? lastDoors.map(card).join('') : '<p class="fl-empty">Reading your library…</p>') + '</div>' : '<p class="fl-empty">Play something and Flow will open four doors for what comes next.</p>') +
   '<footer class="fl-f">Reading: <span title="Songs with on-device measured key, tempo and energy">◐ sound ' + cv.sound + '</span> · <span title="Songs whose lyrics were read for themes and words">❝ lyrics ' + cv.lyr + '</span> · <span title="Songs the ✦ Brain rated for energy, mood and themes">✦ vibe ' + cv.vb + '</span> of ' + cv.n + (st.chosen ? ' · tuned by ' + st.chosen + ' choices' : '') + (BR()?.connected?.() ? '' : ' · connect ✦ Brain for vibe reads') + '</footer>';
 }
 function onClick(e) {
  const b = e.target.closest('[data-fl],[data-fl-i]'); if (!b || !b.closest('#flowBox,#flowAsk')) return; e.stopPropagation();
  if (b.dataset.flI != null) return choose(+b.dataset.flI, b.closest('#flowAsk') && e.detail === 2 ? 'now' : 'tap');
  const a = b.dataset.fl;
  if (a === 'more') { const on = $('queuePanel').classList.toggle('qt-flow'); b.setAttribute('aria-expanded', String(on)); }
  else if (a === 'toggle') { st.on = !st.on; save(); if (!st.on && flowPick && flowPick !== userPick) { AfterhoursQueue.unfeed([flowPick]); flowPick = null; } else syncPick(); commit(); }
  else if (a === 'clear') { st.thought = null; save(); dirty = true; refresh(); }
  else if (a === 'lock') { const Q = g('queue'); if (!Q) return; if (flowPick && Q[0] === flowPick) { AfterhoursQueue.unfeed([flowPick]); flowPick = null; } const add = lastPlan.map(p => p.x.t.id).filter(id => !Q.includes(id)); AfterhoursQueue.add(add); W.AfterhoursInsight?.picked(add, 'flow'); chosenFor = forId; commit(); toast('Flow path queued · ' + add.length + ' songs'); }
  else if (a === 'ask-x') hideAsk();
 }
 function onSubmit(e) {
  if (!e.target.matches?.('[data-fl="thought"]')) return; e.preventDefault();
  const v = $('flowThought')?.value.trim(); if (!v) return;
  st.thought = readThought(v); save(); chosenFor = null; userPick = null; dirty = true; refresh(); thoughtBrain(v);
  toast('Flow steering toward “' + st.thought.text + '”');
 }
 /* --------- "What's next?" prompt near the end of a song --------- */
 function showAsk() {
  if (!lastDoors.length) return; let el = $('flowAsk');
  if (!el) { el = document.createElement('div'); el.id = 'flowAsk'; el.className = 'fl-ask'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'What plays next?'); document.body.append(el); }
  const nextId = (g('queue') || [])[0];
  el.innerHTML = '<div class="fl-ask-h"><b>What’s next?</b><span id="flowAskT"></span><button type="button" data-fl="ask-x" aria-label="Close">✕</button></div><div class="fl-ask-row">' +
   lastDoors.slice(0, 4).map((d, i) => '<button type="button" data-fl-i="' + i + '" class="fl-mini' + (d.x.t.id === nextId ? ' fl-on' : '') + '"><kbd>' + (i + 1) + '</kbd>' + artOf(d.x.t) + '<span><small>' + DOORS[d.door].glyph + ' ' + esc(DOORS[d.door].label) + '</small><b>' + esc(d.x.t.title) + '</b><i>' + esc(d.why[0] || d.x.t.artist || '') + '</i></span></button>').join('') + '</div>';
  el.classList.add('fl-show'); asked = forId;
 }
 function hideAsk() { $('flowAsk')?.classList.remove('fl-show'); }
 function tick() {
  const a = g('audio'), cur = g('current'); if (!a || !cur || !st.on) return;
  const left = a.duration - a.currentTime, el = $('flowAsk');
  if (el?.classList.contains('fl-show')) { const s = $('flowAskT'); if (s) s.textContent = Number.isFinite(left) ? Math.max(0, Math.ceil(left)) + 's' : ''; }
  if (!Number.isFinite(left) || a.duration < 60 || a.paused) return;
  const Q = g('queue') || [], free = !Q.length || (Q.length === 1 && Q[0] === flowPick);
  if (left <= 30 && left > 2 && asked !== cur.id && free && chosenFor !== cur.id) { asked = cur.id; if (forId !== cur.id || dirty) computeSoon(showAsk); else showAsk(); }
 }
 /* --------- lifecycle --------- */
 let refreshT = 0, trackId = null;
 function refresh() { clearTimeout(refreshT); refreshT = setTimeout(() => computeSoon(() => { syncPick(); if (!painting) { paint(); if ($('flowAsk')?.classList.contains('fl-show')) showAsk(); } }), 60); }
 function onTrack() {
  const cur = g('current'); if (!cur || cur.id === trackId) return; trackId = cur.id;
  // a Flow auto-pick skipped within 20 s teaches the engine too
  if (prevWasAuto && Date.now() - startedAt < 2e4 && prevWasAuto.id !== cur.id) { const d = prevWasAuto.d; st.learn = core.learnFrom(st.learn, { comp: {} }, [d], .1); save(); }
  prevWasAuto = flowPick && cur.id === flowPick && chosenFor !== forId && cur.id !== userPick ? { id: cur.id, d: lastDoors.find(d => d.x.t.id === cur.id) || { comp: {} } } : null;
  if (cur.id === flowPick) flowPick = null; if (cur.id === userPick) userPick = null;
  startedAt = Date.now(); chosenFor = null; asked = null; hideAsk();
  // Until the new song is worked out, Up next holds the song planned after it, if there is one.
  const at = lastPlan.findIndex(p => p.x.t.id === cur.id), after = at >= 0 ? lastPlan[at + 1] : null; lastDoors = after ? [{ ...after, why: reasons(after) }] : []; syncPick();
  computeSoon(() => { syncPick(); paint(); }, 150);
  setTimeout(enrichLyrics, 2500); setTimeout(enrichVibes, 6000);
 }
 function boot() {
  const panel = $('queuePanel'); if (!panel || !g('audio')) return setTimeout(boot, 400);
  document.addEventListener('click', onClick, true); document.addEventListener('submit', onSubmit, true);
  const a = g('audio'); a.addEventListener('playing', onTrack); a.addEventListener('timeupdate', tick);
  new MutationObserver(() => { if (painting) return; const Q = g('queue') || []; if (flowPick && Q.length > 1 && Q.includes(flowPick)) { syncPick(); return; } if (panel.firstElementChild !== $('flowBox')) paint(); }).observe(panel, { childList: true });
  document.addEventListener('keydown', e => { const el = $('flowAsk'); if (!el?.classList.contains('fl-show') || /input|textarea/i.test(e.target.tagName)) return; const n = +e.key; if (n >= 1 && n <= lastDoors.length) { e.preventDefault(); choose(n - 1); } else if (e.key === 'Escape') hideAsk(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { enrichLyrics(); } });
  W.addEventListener('afterhours:loaded', () => setTimeout(onTrack, 50));
  if (g('current')) onTrack(); else paint();
  setInterval(() => { if (g('current') && !g('audio').paused) { enrichLyrics(); enrichVibes(); } }, 45e3);
 }
 W.AfterhoursFlow = { ...core, doors: () => lastDoors, plan: () => lastPlan, choose, ask: () => { compute(); showAsk(); }, refresh: () => { dirty = true; refresh(); }, state: () => ({ on: st.on, learn: st.learn, thought: st.thought, flowPick: flowPick === userPick ? null : flowPick, lyrics: Object.keys(lyrC).length, vibes: Object.keys(vibeC).length }), _core: core };
 if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})(typeof window !== 'undefined' ? window : globalThis);
