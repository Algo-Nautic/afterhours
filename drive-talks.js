'use strict';
// drive-talks.js: the pep talks of Drive. You say how you feel and a talk starts, as sound or as video. Sound comes from the public
// feeds of a few motivational podcasts (podcasts.js plays them, so places and offline copies work as always) and, when those have not
// answered, from books read aloud by LibriVox volunteers, which are free of copyright. Videos are those of drive-watch.js.
(function (G) {
 const FEEL = { start: 'Stuck', push: 'Need a push', focus: 'Scattered', back: 'Low', steady: 'Restless', finish: 'Almost there', win: 'On a high', desi: 'Desi mode' };
 const TOPICS = { fit: 'Get fit', wealth: 'Wealth', wisdom: 'Wisdom', happy: 'Happiness', faith: 'Faith' };
 // Apple's numbers of the shows, by feeling and topic. Only feeds of the speakers or makers themselves: many others under famous
 // names are copies by strangers. Who is who: docs/PEP-TALKS.md.
 const SHOWS = {
  start: ['1033048640', '1581058922', '1634106069', '1504184065', '1617543619', '1098413063'],
  push: ['1713209009', '1581058922', '1305631801', '844102142', '1462650675', '1070322219'],
  focus: ['1430315931', '1617543619', '1521068608', '1033048640', '1671622644', '1347973549'],
  back: ['1646101002', '1489061681', '1504184065', '1553377190', '1462650675', '1581058922'],
  steady: ['1430315931', '1067688314', '1450994021', '1494350511'],
  finish: ['1885869028', '1305631801', '1181233130', '1521068608', '1581058922'],
  win: ['1347405249', '1150510297', '928159684', '596047499', '1515385282', '1291423644'],
  desi: ['1479330248', '1542452346', '1557410303', '1573528786', '1561894850'],
  fit: ['1713209009', '1070322219', '1347405249', '582272991', '1305631801'],
  wealth: ['825614458', '928159684', '1150510297', '1181233130', '1557410303', '1291423644'],
  wisdom: ['1430315931', '1521068608', '1515385282', '1191775648', '1347973549', '1025326955'],
  happy: ['1450994021', '1646101002', '1067688314', '1494350511', '160904630'],
  faith: ['137254859', '364682371', '1448489948', '1573528786', '1825089900']
 };
 const ALL = [...new Set(Object.values(SHOWS).flat())];
 const book = (dir, by, name, l) => l.map(([mood, file, title, secs]) => ({ id: 'bk:' + file, mood, title, book: name, by, secs, url: `https://archive.org/download/${dir}/${file}_64kb.mp3`, link: 'https://archive.org/details/' + dir }));
 const BOOKS = [
  ...book('twenty-four_hours_a_day_librivox', 'Arnold Bennett', 'How to Live on 24 Hours a Day', [['start', 'live_on_24_hours_01_bennett', 'The Daily Miracle', 445], ['start', 'live_on_24_hours_03_bennett', 'Precautions Before Beginning', 423], ['focus', 'live_on_24_hours_07_bennett', 'Controlling the Mind', 417], ['steady', 'live_on_24_hours_08_bennett', 'The Reflective Mood', 437]]),
  ...book('as_a_man_thinketh_mc_librivox', 'James Allen', 'As a Man Thinketh', [['push', 'asamanthinketh_5_allen', 'The Thought-Factor in Achievement', 407], ['focus', 'asamanthinketh_4_allen', 'Thought and Purpose', 303], ['back', 'asamanthinketh_6_allen', 'Visions and Ideals', 495], ['steady', 'asamanthinketh_7_allen', 'Serenity', 240], ['win', 'asamanthinketh_1_allen', 'Thought and Character', 311]]),
  ...book('art_of_war_librivox', 'Sun Tzu', 'The Art of War', [['push', 'art_of_war_05-06_sun_tzu', 'Energy. Weak Points and Strong', 636], ['finish', 'art_of_war_03-04_sun_tzu', 'Attack by Stratagem', 465], ['finish', 'art_of_war_07-08_sun_tzu', 'Maneuvering', 530]]),
  ...book('sayings_epictetus_0711_librivox', 'Epictetus', 'The Golden Sayings', [['back', 'goldensayings_02_epictetus', 'Sayings 22 to 40', 873], ['win', 'goldensayings_01_epictetus', 'Sayings 1 to 21', 1038]]),
  ...book('bhagavad-gita_1502_librivox', 'Tr. Edwin Arnold', 'The Song Celestial, or Bhagavad Gita', [['desi', 'songcelestialorbhagavadgita_02_', 'The Book of Doctrines', 1096], ['desi', 'songcelestialorbhagavadgita_03_', 'The Book of Virtue in Work', 572]])
 ];
 const NEAR = 1800;
 // Pure. What to choose from: talks of a length you would start now, not heard lately; when all are heard, all of them again.
 const fit = l => { const s = l.filter(e => !e.dur || e.dur >= 60 && e.dur <= NEAR); return s.length ? s : l; };
 const unheard = (l, heard) => { const n = l.filter(x => !heard.includes(x.id)); return n.length ? n : l; };
 const choose = (l, heard, rnd = Math.random) => { const p = unheard(l, heard); return p[Math.floor(rnd() * p.length)] || null; };
 if (typeof module !== 'undefined' && module.exports) module.exports = { FEEL, TOPICS, SHOWS, BOOKS, fit, choose };
 if (typeof window === 'undefined') return;
 const O = G.AfterhoursOutside, P = G.AfterhoursPodcasts; if (!O || !P) return;
 const KEY = 'drive-talks-v1', OLD = 12 * 36e5, st = { mode: 'audio', on: true, heard: [], loved: [], eps: {}, ...get(KEY, {}) }; if (!Array.isArray(st.loved)) st.loved = []; if (!Array.isArray(st.heard)) st.heard = []; if (!st.eps || typeof st.eps !== 'object') st.eps = {};
 const keep = () => save(KEY, st), offline = () => G.AfterhoursNetwork?.offline() ?? navigator.onLine === false; let mood = '', filling = false, shown = [], tried = 0, last = '', most = 12;
 const style = document.createElement('style');
 style.textContent = '.dt-today{display:flex;align-items:center;gap:var(--s4);padding:var(--s4);border-radius:var(--r3);background:radial-gradient(120% 140% at 0 0,color-mix(in srgb,var(--accent) 30%,transparent),transparent 62%),var(--surface-1)}.dt-today .out-art{width:clamp(96px,26vw,148px);height:clamp(96px,26vw,148px);border-radius:var(--r2)}.dt-today>div{min-width:0}.dt-today b{display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden;margin:2px 0;font:700 clamp(18px,4.6vw,28px)/1.15 var(--display,"Space Grotesk",sans-serif);letter-spacing:-.02em}.dt-today small{display:block;color:var(--ink-2);font-size:var(--t-s)}.dt-today .out-act{margin-top:var(--s3)}.dt-feel{display:grid;grid-template-columns:repeat(4,1fr);gap:var(--s2);margin:0 0 var(--s4)}@media(max-width:720px){.dt-feel{grid-template-columns:1fr 1fr}}.dt-feel button{display:flex;flex-direction:column;justify-content:flex-end;min-height:104px;padding:var(--s3) var(--s4);border:0;border-radius:var(--r2);color:var(--ink);text-align:left;background:radial-gradient(130% 130% at 0 0,hsl(var(--h) 60% 48%/.5),transparent 70%),var(--surface-1)}.dt-feel b{font:700 20px/1.1 var(--display,"Space Grotesk",sans-serif);letter-spacing:-.02em}.dt-feel small{margin-top:4px;font-size:var(--t-s);color:var(--ink-2)}.dt-feel button[aria-pressed=true]{outline:2px solid var(--accent);outline-offset:-2px}';
 document.head.append(style);
 // A few shows in one question, the ones for now first, and each at most twice a day: search needs Apple's answers too.
 const GROUP = 6, EACH = 15;
 async function fill() {
  if (filling || offline() || Date.now() - tried < 60000) return; const old = [...new Set([...(SHOWS[mood] || []), ...ALL])].filter(id => Date.now() - (st.eps[id]?.at || 0) > OLD); if (!old.length) return;
  filling = true; tried = Date.now();
  try { for (let i = 0; i < old.length; i += GROUP) { const ids = old.slice(i, i + GROUP); try { const all = await P.peek(ids), at = Date.now() - (ids.some(id => all[id]?.length) ? 0 : OLD - 36e5); /* nothing at all: again in an hour */ for (const id of ids) st.eps[id] = { at, list: all[id]?.length ? fit(all[id]).slice(0, EACH) : st.eps[id]?.list || [] }; for (const id of Object.keys(st.eps)) if (!ALL.includes(id)) delete st.eps[id]; keep(); G.AfterhoursDrive?.talks(); } catch {} await new Promise(r => setTimeout(r, 500)); } } finally { filling = false; G.AfterhoursDrive?.talks(); }
 }
 const eps = m => (m ? SHOWS[m] : ALL).flatMap(id => fit(st.eps[id]?.list || [])), books = m => { const l = BOOKS.filter(b => !m || b.mood === m); return l.length ? l : BOOKS; };
 const hear = id => { st.heard = [id, ...st.heard.filter(x => x !== id)].slice(0, 120); keep(); };
 const bookItem = b => ({ id: b.id, kind: 'episode', title: b.title, by: b.by, art: '', note: b.book, url: b.url, actions: () => [{ label: 'The whole book', href: b.link }] });
 const key = x => x.book ? x.id : 'pod:' + x.id;
 const play = x => { if (!x) return; last = key(x); hear(x.id); x.book ? O.play(bookItem(x)) : P.play(x); };
 // Everything here runs inside the tap, because a phone only lets a tap start sound. That is why the talks are fetched beforehand.
 function start(m) {
  if (m !== mood) most = 12; mood = m; if (st.mode === 'video') { const v = choose(G.AfterhoursDriveVideos.filter(x => x.mood === m), st.heard); if (v) { hear(v.id); return G.AfterhoursDriveWatch?.start(v); } }
  play(choose(eps(m).length ? eps(m) : books(m), st.heard));
 }
 const mins = s => s ? Math.max(1, Math.round(s / 60)) + ' min' : '', loves = x => st.loved.some(y => y.id === x.id);
 const row = (x, i) => { const on = O.playing(key(x)); return `<div class="o-row${O.on(key(x)) ? ' on' : ''}"><button type="button" class="o-try" data-talk="${i}" aria-label="${on ? 'Pause' : 'Play'} ${esc(x.title)}"><i>${on ? 'Ⅱ' : '▶'}</i>${x.book ? '' : O.cover({ art: x.art, kind: 'show' })}<span><b>${esc(x.title)}</b><small>${esc([x.book ? x.by + ', ' + x.book : x.name, mins(x.dur || x.secs)].filter(Boolean).join(' · '))}</small></span></button><button type="button" class="o-get" data-tlove="${i}" aria-pressed="${loves(x)}" aria-label="${loves(x) ? 'Remove from your talks' : 'Keep in your talks'}: ${esc(x.title)}">${loves(x) ? '♥︎' : '♡'}</button></div>`; };
 // The same talk all day: a short one from the newest of every show.
 const today = () => { const l = ALL.map(id => fit(st.eps[id]?.list || []).find(e => e.dur && e.dur <= NEAR)).filter(Boolean), d = new Date(); return l.length ? l[(d.getFullYear() * 372 + d.getMonth() * 31 + d.getDate()) % l.length] : BOOKS[d.getDate() % BOOKS.length]; };
 // When a talk from here ends, the next one for the same feeling begins. It never interrupts anything else.
 addEventListener('afterhours:outside-ended', e => { if (!st.on || e.detail.id !== last || G.AfterhoursPepRadio?.on()) return; const l = eps(mood), n = choose(l.length ? l : books(mood), st.heard); if (n && key(n) !== last) play(n); });
 function draw() {
  void fill(); const L = G.AfterhoursDriveLines, seen = new Set(), talks = eps(mood).filter(e => !seen.has(e.id) && seen.add(e.id)).sort((a, b) => st.heard.includes(a.id) - st.heard.includes(b.id) || b.at - a.at), more = talks.length > most, old = books(mood).slice(0, 6), day = today(), going = P.going().filter(e => e.url).slice(0, 4), loved = st.loved.slice(0, 30); shown = [...talks.slice(0, most), ...old, day, ...going, ...loved];
  const at = x => shown.indexOf(x), rows = l => l.map(x => row(x, at(x))).join(''), voices = ALL.map(id => ({ id, ...(({ name, art }) => ({ name, art }))(st.eps[id]?.list[0] || {}) })).filter(v => v.name);
  const mode = (k, n) => `<button type="button" data-tmode="${k}" aria-pressed="${st.mode === k}">${n}</button>`;
  return `${G.AfterhoursPepFeed?.card() || ''}${G.AfterhoursPepRadio?.card() || ''}<div class="dt-today">${day.book ? '' : O.cover({ art: day.art, kind: 'show' })}<div><small>Today’s talk</small><b>${esc(day.title)}</b><small>${esc([day.book ? day.by : day.name, mins(day.dur || day.secs)].filter(Boolean).join(' · '))}</small><button type="button" class="out-act dv-go" data-talk="${at(day)}">${O.playing(key(day)) ? 'Ⅱ Pause' : '▶ Play'}</button></div></div><h2>How do you feel?</h2><p class="o-sub">Tap one and a talk starts.</p><div class="o-chips" role="group" aria-label="Sound or video">${mode('audio', 'Audio')}${mode('video', 'Video')}<button type="button" data-tkeep aria-pressed="${st.on}">Keep going</button></div><div class="dt-feel">${L.MOODS.map((m, i) => `<button type="button" data-feel="${m.id}" aria-pressed="${mood === m.id}" style="--h:${i * 45 + 10}"><b>${esc(FEEL[m.id])}</b><small>${m.id === 'desi' ? 'Hindi and Hinglish' : esc(m.name)}</small></button>`).join('')}</div><div class="o-chips" role="group" aria-label="Topics">${Object.entries(TOPICS).map(([k, n]) => `<button type="button" data-feel="${k}" aria-pressed="${mood === k}">${n}</button>`).join('')}</div>${mood ? `<div class="dv-acts"><button type="button" class="out-act dv-go" data-tmore>Another one</button></div>` : ''}`
   + (going.length ? `<h2>Keep listening</h2>${rows(going)}` : '') + (loved.length ? `<h2>Your talks</h2>${rows(loved)}` : '')
   + `<h2>${mood ? 'Talks for this' : 'New talks'}</h2>${talks.length ? rows(talks.slice(0, most)) + (more ? '<p><button type="button" class="out-act" data-tmost>Show more</button></p>' : '') : `<p class="o-sub" role="status">${offline() ? 'You’re offline. Talks need a connection, unless you saved them under Podcasts.' : filling ? 'Getting today’s talks…' : 'No new talks right now. The books below always work.'}</p>`}`
   + (voices.length ? `<h2>Voices</h2><div class="po-grid">${voices.map(v => `<button type="button" class="o-card" data-voice="${v.id}" aria-label="Open ${esc(v.name)}">${O.cover({ art: v.art, kind: 'show' })}<b>${esc(v.name)}</b></button>`).join('')}</div>` : '')
   + `<h2>Old books that still work</h2>${rows(old)}<p class="o-sub" style="margin-top:var(--s3)">Read aloud by LibriVox volunteers.</p>`;
 }
 function click(e) {
  const d = k => e.target.closest('[data-' + k + ']')?.dataset[k]; let v;
  if ((v = d('tmode')) !== undefined) { st.mode = v === 'video' ? 'video' : 'audio'; keep(); return true; } if ((v = d('feel')) !== undefined) { start(v); return true; } if (d('tmore') !== undefined) { start(mood); return true; } if (d('tmost') !== undefined) { most += 20; return true; }
  if (d('radio') !== undefined) { G.AfterhoursPepRadio.open(FEEL[mood] ? mood : 'push'); return true; }
  if (d('tkeep') !== undefined) { st.on = !st.on; keep(); return true; }
  if ((v = d('tlove')) !== undefined) { const x = shown[+v]; if (x) { st.loved = loves(x) ? st.loved.filter(y => y.id !== x.id) : [x, ...st.loved].slice(0, 100); keep(); } return true; }
  if ((v = d('voice')) !== undefined) { const s = st.eps[v]?.list[0]; if (s) P.open({ id: v, name: s.name, by: '', art: s.art }); return true; }
  if ((v = d('talk')) !== undefined) { play(shown[+v]); return true; }
 }
 // For Pep radio: plays a talk for this feeling, a short one when there is one, and says which.
 let now = null;
 const take = m => { mood = m; const l = eps(m), short = l.filter(e => e.dur && e.dur <= 900); now = choose(short.length ? short : l.length ? l : books(m), st.heard); play(now); return now ? key(now) : ''; };
 // Motivation was turned off: a talk from here stops, and no next one comes.
 const hush = () => { if (last && O.on(last)) O.close({ back: false }); last = ''; };
 G.AfterhoursDriveTalks = Object.freeze({ draw, click, hush, take, feel: FEEL, on: () => now });
})(typeof window === 'undefined' ? globalThis : window);
