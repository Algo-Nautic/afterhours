'use strict';
// drive.js: Drive, the place for getting going. Words for the moment, missions (your own songs fitted to a goal and a time), the
// walk-out (your anthem with words on its beat), a jar of your wins and letters to yourself. Everything you write stays in this
// browser. No streaks and no scores, on purpose. The words are in drive-lines.js, the videos in drive-watch.js.
(function (G) {
 const day = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
 // Pure. The same line all day, another one tomorrow.
 const ofDay = (lines, date) => { let h = 7; for (const c of day(date)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return lines[h % lines.length]; };
 // Pure. Where the energy should be at x (0 at the start, 1 at the end).
 const SHAPES = {
  push: { name: 'Build up', at: x => x < .85 ? .45 + .6 * x : .8 },
  focus: { name: 'Steady', at: () => .45 },
  ease: { name: 'Wind down', at: x => .6 - .4 * x }
 };
 // Pure. Songs for that many minutes, following the shape. songs: [{id, artist, secs, e: measured energy or null, fav}].
 // Ends with the song that comes closest to the time. Never a song twice, and no artist twice in a row when it can be helped.
 function arc(songs, minutes, shape, rnd = Math.random) {
  const goal = minutes * 60, left = songs.slice(), out = []; let t = 0; const at = (SHAPES[shape] || SHAPES.push).at;
  while (left.length && t < goal) {
   let best = -1, score = Infinity;
   left.forEach((s, i) => { const len = s.secs || 210, want = at(Math.min(1, (t + len / 2) / goal)), over = t + len - goal;
    const v = (s.e == null ? .3 : Math.abs(s.e - want)) + (out.at(-1)?.artist === s.artist ? .5 : 0) - (s.fav ? .06 : 0) + rnd() * .12 + (over > 60 ? over / 600 : 0); if (v < score) { score = v; best = i; } });
   const s = left.splice(best, 1)[0], len = s.secs || 210; if (out.length && t + len - goal > goal - t) break; out.push(s); t += len;
  }
  return out;
 }
 // Pure. Milliseconds a word stays: on the beat, never quicker than twice a second, so nothing flickers.
 const beatMs = bpm => { let b = Number(bpm) > 0 ? +bpm : 100; while (b > 120) b /= 2; while (b < 55) b *= 2; return Math.round(60000 / b); };
 if (typeof module !== 'undefined' && module.exports) module.exports = { day, ofDay, SHAPES, arc, beatMs };
 if (typeof window === 'undefined') return;
 const O = G.AfterhoursOutside, L = G.AfterhoursDriveLines; if (!O || !L) return;
 const $id = id => document.getElementById(id), reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches, pick = l => l[Math.floor(Math.random() * l.length)];
 const KEY = 'drive-v1', st = { kept: [], wins: [], letters: [], done: [], anthem: null, mission: null, ...get(KEY, {}) };
 for (const k of ['kept', 'wins', 'letters', 'done']) if (!Array.isArray(st[k])) st[k] = [];
 const keep = () => save(KEY, st);
 let tab = 'pep', mood = '', line = ofDay(L.LINES, new Date()), mins = 25, shape = 'push', goalText = '';
 const pool = () => mood === 'kept' ? L.LINES.filter(l => st.kept.includes(l.text)) : mood ? L.LINES.filter(l => l.mood === mood) : L.LINES;
 const another = () => { const l = pool().filter(x => x !== line); line = l.length ? pick(l) : line; };
 const songFor = id => tracks.find(t => t.id === id), ready = t => playable(t) && !G.AfterhoursRest?.resting(t.id) && !(typeof blocked === 'function' && blocked(t));
 const energy = t => { const S = G.AfterhoursSonic; try { return S?.isReal(t) ? S.features(t).energy : null; } catch { return null; } };
 // The demo songs only count while there is nothing else.
 const own = () => { const l = tracks.filter(ready), mine = l.filter(t => !t.demo); return mine.length ? mine : l; };
 const songs = () => own().map(t => ({ id: t.id, artist: t.artist, secs: +t.duration || 0, e: energy(t), fav: favorites.has(t.id) }));

 const style = document.createElement('style');
 style.textContent = '.dv-reel{overflow-y:auto;scroll-snap-type:y mandatory;min-height:0;scrollbar-width:none;outline:0}.dv-reel section{height:100%;display:flex;flex-direction:column;justify-content:center;padding:0 clamp(20px,8vw,120px);scroll-snap-align:start;scroll-snap-stop:always}.dv-reel q{quotes:none;font:700 clamp(36px,9vw,104px)/1.04 var(--display,"Space Grotesk",sans-serif);letter-spacing:-.035em;text-wrap:balance}.dv-reel cite{margin-top:18px;font-style:normal;color:#ffffffb8}.out-act.dv-go{background:var(--accent);color:#14180f;border-color:transparent}.dv-hero{display:flex;flex-direction:column;justify-content:center;min-height:min(46vh,360px);padding:var(--s5) var(--s4);border-radius:var(--r3);background:radial-gradient(120% 120% at 0 0,color-mix(in srgb,var(--accent) 34%,transparent),transparent 62%),var(--surface-1);margin:0 0 var(--s3)}'
  + '.dv-hero q{quotes:none;font:700 clamp(28px,6.4vw,58px)/1.06 var(--display,"Space Grotesk",sans-serif);letter-spacing:-.03em;text-wrap:balance;overflow-wrap:anywhere}.dv-hero cite{font-style:normal;color:var(--ink-2);font-size:var(--t-m);margin-top:var(--s3)}'
  + '.dv-acts{display:flex;flex-wrap:wrap;gap:var(--s2);margin:0 0 var(--s4)}#outPage .o-chips.dv-tabs{margin-bottom:var(--s4)}.dv-field{display:block;margin:0 0 var(--s3);font-size:var(--t-m);font-weight:600}.dv-field :is(input,textarea){display:block;width:100%;margin-top:var(--s2);min-height:48px;padding:12px var(--s4);border-radius:var(--r2);border:1px solid var(--edge);background:var(--surface-1);color:var(--ink);font:16px/1.4 inherit;font-family:inherit}.dv-field textarea{min-height:110px;resize:vertical}'
  + '.dv-item{display:flex;align-items:center;gap:var(--s3);min-height:60px;border-bottom:1px solid var(--edge)}.dv-item>span{flex:1;min-width:0;overflow-wrap:anywhere}.dv-item small{display:block;color:var(--ink-2);font-size:var(--t-s)}.dv-item button{flex:none;min-width:44px;min-height:44px}.dv-x{border:0;background:none;color:var(--ink-2)}'
  + '.dv-home[hidden]{display:none!important}.dv-home{margin:var(--s4) 0 0;padding:var(--s4);border-radius:var(--r3);background:radial-gradient(120% 140% at 0 0,color-mix(in srgb,var(--accent) 26%,transparent),transparent 60%),var(--surface-1)}.dv-home p{font:700 clamp(20px,5vw,30px)/1.15 var(--display,"Space Grotesk",sans-serif);letter-spacing:-.02em;margin:0 0 var(--s3);text-wrap:balance}.dv-home .dv-acts{margin:0}'
  + '.dv-full{width:100vw;height:100dvh;max-width:none;max-height:none;margin:0;padding:0;border:0;color:#fff;background:#08080a;overflow:hidden}.dv-full[open]{display:grid;grid-template-rows:auto 1fr auto}.dv-full::before{content:"";position:absolute;inset:-20%;background:radial-gradient(45% 45% at 30% 30%,hsl(var(--tint-h,24) 70% 42%/.55),transparent),radial-gradient(40% 50% at 75% 75%,hsl(calc(var(--tint-h,24) + 60) 70% 38%/.45),transparent);animation:dv-drift 24s ease-in-out infinite alternate}@keyframes dv-drift{to{transform:translate3d(6%,-5%,0) scale(1.15)}}@media(prefers-reduced-motion:reduce){.dv-full::before{animation:none}}'
  + '.dv-full>*{position:relative}.dv-bar{display:flex;align-items:center;justify-content:space-between;gap:var(--s3);padding:calc(14px + env(safe-area-inset-top)) 16px 8px;font-size:var(--t-m)}.dv-bar span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.dv-full button{min-width:48px;min-height:48px;padding:0 18px;border:0;border-radius:99px;background:#ffffff1f;color:#fff;font-size:14px;font-weight:700}.dv-full button.dv-go{background:#fff;color:#111}'
  + '.dv-mid{display:grid;place-content:center;justify-items:center;text-align:center;padding:0 20px;min-height:0}.dv-clock{font:700 clamp(72px,24vw,220px)/.9 var(--display,"Space Grotesk",sans-serif);letter-spacing:-.05em;font-variant-numeric:tabular-nums}.dv-say{max-width:24ch;min-height:3.4em;margin:18px 0 0;font:600 clamp(20px,5vw,34px)/1.15 var(--display,"Space Grotesk",sans-serif);text-wrap:balance}.dv-foot{padding:8px 16px calc(20px + env(safe-area-inset-bottom));display:grid;gap:14px;justify-items:center}.dv-foot>p{margin:0;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#ffffffc4;font-size:14px}.dv-row{display:flex;flex-wrap:wrap;justify-content:center;gap:10px}'
  + '.dv-arc{display:flex;align-items:flex-end;gap:4px;width:min(520px,100%);height:44px}.dv-arc i{flex:1;min-width:2px;border-radius:4px;background:#ffffff38}.dv-arc i.past{background:#ffffff80}.dv-arc i.on{background:#fff}.dv-word{font:700 clamp(54px,19vw,230px)/.95 var(--display,"Space Grotesk",sans-serif);letter-spacing:-.05em;max-width:94vw;overflow-wrap:anywhere}.dv-word.long{font-size:clamp(38px,11.5vw,150px)}@media(prefers-reduced-motion:no-preference){.dv-word b{display:inline-block;animation:dv-hit .28s cubic-bezier(.2,1.4,.4,1)}}@keyframes dv-hit{from{transform:scale(1.22);opacity:.2}}@media(max-height:480px){.dv-clock{font-size:30vh}.dv-say{min-height:0;margin-top:6px}.dv-arc{display:none}}';
 document.head.append(style);

 // ---------- share a line as a poster ----------
 async function poster(l) {
  const c = document.createElement('canvas'), W = c.width = 1080, H = c.height = 1350, x = c.getContext('2d'), hue = (parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--tint-h')) || 24);
  x.fillStyle = '#0b0b0e'; x.fillRect(0, 0, W, H);
  for (const [cx, cy, h] of [[200, 200, hue], [900, 1150, hue + 60]]) { const g = x.createRadialGradient(cx, cy, 0, cx, cy, 900); g.addColorStop(0, `hsl(${h} 70% 42% / .75)`); g.addColorStop(1, 'transparent'); x.fillStyle = g; x.fillRect(0, 0, W, H); }
  x.fillStyle = '#fff'; let size = 132, rows;
  do { size -= 6; x.font = `700 ${size}px "Space Grotesk",system-ui,sans-serif`; rows = ['']; for (const w of l.text.split(' ')) { const n = (rows.at(-1) + ' ' + w).trim(); x.measureText(n).width > W - 180 && rows.at(-1) ? rows.push(w) : rows[rows.length - 1] = n; } } while (size > 48 && (rows.length * size * 1.1 > H - 420 || rows.some(r => x.measureText(r).width > W - 180)));
  let y = (H - rows.length * size * 1.1) / 2 + size * .8; for (const r of rows) { x.fillText(r, 90, y); y += size * 1.1; }
  x.font = '500 34px "DM Sans",system-ui,sans-serif'; x.fillStyle = '#ffffffb8'; if (l.by) x.fillText(l.by, 90, y + 10, W - 180); x.fillText('Afterhours', 90, H - 90);
  const blob = await new Promise(r => c.toBlob(r, 'image/png')); if (!blob) return toast('Couldn’t make the poster');
  const file = new File([blob], 'afterhours-line.png', { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file] }); return; } catch (e) { if (e?.name === 'AbortError') return; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 20000); toast('Poster saved');
 }

 // ---------- mission: a goal, a time and songs that fit ----------
 const full = (id, label) => { const d = document.createElement('dialog'); d.id = id; d.className = 'dv-full'; d.setAttribute('aria-label', label); document.body.append(d); return d; };
 const mis = full('driveMission', 'Mission'), clock = s => { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
 const shapeMood = { push: 'push', focus: 'focus', ease: 'steady' }; let timer = 0, tickAt = 0, wasOn = false, said = 0, lock = null;
 const awake = async on => { try { if (on && !lock) { lock = await navigator.wakeLock?.request('screen'); lock?.addEventListener('release', () => { lock = null; }); } else if (!on) { await lock?.release(); lock = null; } } catch { lock = null; } };
 function begin() {
  const list = arc(songs(), mins, shape); if (!list.length) return toast('No songs are ready to play yet. Add some music first.');
  O.close({ back: false }); const first = songFor(list[0].id);
  st.mission = { text: goalText.trim().slice(0, 120), mins, shape, left: mins * 60, ids: list.map(s => s.id), es: list.map(s => s.e), at: Date.now() }; keep();
  AfterhoursQueue.set(list.slice(1).map(s => s.id)); playTrack(first); said = 0; openMission();
 }
 // The clock follows the music: pause the song and the mission waits with you.
 function tick() {
  const m = st.mission; if (!m) return stop(); const now = Date.now(), on = !audio.paused; if (on && wasOn && tickAt) m.left -= (now - tickAt) / 1000; tickAt = now; wasOn = on;
  if (Math.floor(now / 5000) !== Math.floor(m.kept / 5000)) { m.kept = now; keep(); }
  if (m.left <= 0) return finish(); if (mis.open) paintMission();
 }
 const run = () => { if (!timer) { tickAt = 0; wasOn = false; timer = setInterval(tick, 500); } }, stop = () => { clearInterval(timer); timer = 0; };
 function openMission() {
  const m = st.mission; if (!m) return; run(); const hi = Math.max(.01, ...m.es.map(e => e ?? .5));
  mis.innerHTML = `<div class="dv-bar"><span>${esc(m.text || SHAPES[m.shape]?.name || 'Mission')}</span><button type="button" data-dm="hide" aria-label="Hide the mission, it goes on">✕</button></div><div class="dv-mid"><div class="dv-clock" role="timer" aria-label="Time left"></div><p class="dv-say"></p></div><div class="dv-foot"><div class="dv-arc" aria-hidden="true">${m.ids.map((id, i) => `<i data-i="${i}" style="height:${Math.round(25 + 75 * (m.es[i] ?? .5) / hi)}%"></i>`).join('')}</div><p></p><div class="dv-row"><button type="button" class="dv-go" data-dm="toggle"></button><button type="button" data-dm="next">Next song</button><button type="button" data-dm="done">Finish now</button></div></div>`;
  if (!mis.open) mis.showModal(); awake(true); paintMission();
 }
 function paintMission() {
  const m = st.mission, q = s => mis.querySelector(s), set = (e, v) => { if (e && e.textContent !== v) e.textContent = v; }; if (!m || !q('.dv-clock')) return; set(q('.dv-clock'), clock(m.left));
  if (Date.now() - said > 40000) { said = Date.now(); set(q('.dv-say'), pick(L.LINES.filter(l => l.mood === (m.left < 120 ? 'finish' : shapeMood[m.shape]) && !l.by)).text); }
  set(q('.dv-foot>p'), current ? current.title + (current.artist ? ' · ' + current.artist : '') : ''); set(q('[data-dm=toggle]'), audio.paused ? 'Go on' : 'Pause');
  const at = m.ids.indexOf(current?.id); mis.querySelectorAll('.dv-arc i').forEach((b, i) => { b.className = i === at ? 'on' : at >= 0 && i < at ? 'past' : ''; });
 }
 function finish() {
  const m = st.mission; if (!m) return; stop(); const spent = Math.round((m.mins * 60 - Math.max(0, m.left)) / 60); st.mission = null;
  st.done = [{ text: m.text, mins: spent, at: Date.now() }, ...st.done].slice(0, 100); keep(); again();
  if (!mis.open) return toast('Mission done' + (m.text ? ': ' + m.text : ''));
  mis.innerHTML = `<div class="dv-bar"><span></span><button type="button" data-dm="hide" aria-label="Close">✕</button></div><div class="dv-mid"><div class="dv-word"><b>Done.</b></div><p class="dv-say">${esc(pick(L.LINES.filter(l => l.mood === 'win')).text)}</p></div><div class="dv-foot"><p>${spent ? spent + (spent === 1 ? ' minute' : ' minutes') + ', all yours' : 'You showed up'}</p><div class="dv-row"><button type="button" class="dv-go" data-dm="win">Put it in the jar</button><button type="button" data-dm="hide">Close</button></div></div>`;
  mis.__win = m.text || spent + ' minutes of ' + (SHAPES[m.shape]?.name || 'work').toLowerCase();
 }
 mis.addEventListener('click', e => { const k = e.target.closest('[data-dm]')?.dataset.dm; if (k === 'hide') mis.close(); else if (k === 'toggle') { audio.paused ? G.AfterhoursPlayer.resume() : G.AfterhoursPlayer.pause(); setTimeout(paintMission, 60); } else if (k === 'next') next(); else if (k === 'done') finish(); else if (k === 'win') { addWin(mis.__win); mis.close(); } });
 mis.addEventListener('close', () => { awake(false); again(); });
 document.addEventListener('visibilitychange', () => { if (!document.hidden && (mis.open || walk.open)) awake(true); });

 // ---------- walk-out: your anthem, with words on its beat ----------
 const walk = full('driveWalk', 'Walk-out'); let beat = 0;
 function anthem() { const t = st.anthem && songFor(st.anthem); if (t && ready(t)) return t; const l = songs(), top = l.filter(s => s.e != null).sort((a, b) => b.e - a.e).slice(0, 8), s = pick(top.length ? top : l.filter(x => x.fav).length ? l.filter(x => x.fav) : l); return s && songFor(s.id); }
 function walkOut() {
  const t = anthem(); if (!t) return toast('No songs are ready to play yet. Add some music first.');
  O.close({ back: false }); playTrack(t); // inside the tap: a phone only lets a tap start sound
  walk.innerHTML = `<div class="dv-bar"><span>${esc(t.title)}${t.artist ? ' · ' + esc(t.artist) : ''}</span><button type="button" data-dw="close" aria-label="Close">✕</button></div><div class="dv-mid"><div class="dv-word" aria-hidden="true"></div><p class="dv-say" aria-live="polite" style="min-height:0"></p></div><div class="dv-foot"><div class="dv-row"><button type="button" class="dv-go" data-dw="mission">Start a mission</button><button type="button" data-dw="close">I’m ready</button></div></div>`;
  walk.showModal(); awake(true); const word = walk.querySelector('.dv-word'), say = walk.querySelector('.dv-say');
  let f = null; try { f = G.AfterhoursSonic?.isReal(t) ? G.AfterhoursSonic.features(t) : null; } catch {}
  const ms = beatMs(f?.bpm), lines = L.LINES.filter(l => !l.by && /push|start/.test(l.mood)), show = w => { word.className = 'dv-word' + (w.length > 7 ? ' long' : ''); word.innerHTML = '<b>' + esc(w) + '</b>'; };
  clearInterval(beat); if (reduced()) { const one = () => { say.textContent = pick(lines).text; }; word.textContent = ''; one(); beat = setInterval(one, 7000); return; }
  let words = ['3', '2', '1'], i = 0; const step = () => { if (i >= words.length) { const l = pick(lines).text; words = [...l.split(' '), '']; i = 0; } const w = words[i++]; w ? show(w) : word.innerHTML = ''; }; step(); beat = setInterval(step, ms);
 }
 walk.addEventListener('click', e => { const k = e.target.closest('[data-dw]')?.dataset.dw; if (!k) return; walk.close(); if (k === 'mission') { tab = 'mission'; G.AfterhoursConnect?.go('drive'); again(); } });
 walk.addEventListener('close', () => { clearInterval(beat); beat = 0; awake(false); });

 // ---------- lines one after another, a full screen each ----------
 const reelBox = full('driveReel', 'Lines'); let reelLines = [];
 const shuffled = l => { const o = l.slice(); for (let i = o.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; } return o; };
 const reelAt = () => { const s = reelBox.querySelector('.dv-reel'); return reelLines[Math.round(s.scrollTop / Math.max(1, s.clientHeight))] || reelLines[0]; };
 const paintReel = () => { const l = reelAt(), b = reelBox.querySelector('[data-dr=keep]'); line = l; b.textContent = st.kept.includes(l.text) ? '♥︎ Kept' : '♡ Keep'; };
 function reel() {
  reelLines = [line, ...shuffled(pool().filter(l => l !== line))].slice(0, 60);
  reelBox.innerHTML = `<div class="dv-bar"><span></span><button type="button" data-dr="close" aria-label="Close">✕</button></div><div class="dv-reel" tabindex="0" aria-label="Lines, scroll for the next">${reelLines.map(l => `<section><q>${esc(l.text)}</q>${l.by ? `<cite>${esc(l.by)}</cite>` : ''}</section>`).join('')}</div><div class="dv-foot"><div class="dv-row"><button type="button" data-dr="keep"></button><button type="button" data-dr="poster">Make a poster</button><button type="button" class="dv-go" data-dr="next">Next</button></div></div>`;
  reelBox.showModal(); const s = reelBox.querySelector('.dv-reel'); s.addEventListener('scroll', paintReel, { passive: true }); s.focus({ preventScroll: true }); paintReel();
 }
 reelBox.addEventListener('click', e => { const k = e.target.closest('[data-dr]')?.dataset.dr; if (k === 'close') reelBox.close(); else if (k === 'keep') { does.keep(); paintReel(); } else if (k === 'poster') does.poster(); else if (k === 'next') { const s = reelBox.querySelector('.dv-reel'); s.scrollBy({ top: s.clientHeight, behavior: reduced() ? 'instant' : 'smooth' }); } });
 reelBox.addEventListener('close', () => again());

 // ---------- yours: wins and letters ----------
 const nice = at => new Date(at).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
 function addWin(text) { text = String(text || '').trim().slice(0, 200); if (!text) return; st.wins = [{ text, at: Date.now() }, ...st.wins].slice(0, 500); keep(); toast('In the jar'); again(); }
 const due = l => l.open <= day(new Date());
 const arrived = () => st.letters.filter(l => due(l) && !l.read);
 const item = (html, act, label, i) => `<div class="dv-item"><span>${html}</span>${act}<button type="button" class="dv-x" data-dx="${label}:${i}" aria-label="Delete">✕</button></div>`;

 // ---------- the page ----------
 const chip = (k, v, label, on) => `<button type="button" data-${k}="${esc(v)}" aria-pressed="${!!on}">${esc(label)}</button>`, act = (k, label, main) => `<button type="button" class="out-act${main ? ' dv-go' : ''}" data-do="${k}">${label}</button>`;
 const views = {
  pep: () => G.AfterhoursDriveTalks.draw()
   + `<h2>Find more podcasts</h2><div class="o-chips">${['Motivation', 'Discipline', 'Running', 'Gym', 'Mindfulness', 'Startup stories', 'Hindi motivation', 'Sports stories'].map(x => chip('pod', x, x)).join('')}</div>`,
  words: () => `<div class="o-chips" role="group" aria-label="What do you need">${chip('mood', '', 'Anything', !mood)}${L.MOODS.map(m => chip('mood', m.id, m.name, mood === m.id)).join('')}${st.kept.length ? chip('mood', 'kept', 'Kept · ' + st.kept.length, mood === 'kept') : ''}</div>`
   + `<div class="dv-hero" aria-live="polite"><q>${esc(line.text)}</q>${line.by ? `<cite>${esc(line.by)}</cite>` : ''}</div><div class="dv-acts">${act('another', 'Another', true)}${act('keep', st.kept.includes(line.text) ? '♥︎ Kept' : '♡ Keep')}${act('reel', 'Full screen')}${act('poster', 'Make a poster')}${act('walk', '⚡︎ Walk-out')}</div>`
   + (st.wins.length && /back|steady/.test(mood) ? `<p class="o-sub">From your jar: “${esc(st.wins[new Date().getDate() % st.wins.length].text)}”</p>` : ''),
  mission: () => (st.mission ? `<div class="dv-acts">${act('open', '▶ Back to your mission · ' + clock(st.mission.left) + ' left', true)}</div>` : '')
   + `<p class="o-sub">Say what, say how long. Your own songs are queued to fit, and the clock follows the music.</p><label class="dv-field">What are you doing?<input data-goal maxlength="120" placeholder="Leg day, chapter 4, the dishes" value="${esc(goalText)}"></label><div class="o-chips" role="group" aria-label="Minutes">${[10, 25, 45, 60, 90].map(n => chip('mins', n, n + ' min', mins === n)).join('')}</div><div class="o-chips" role="group" aria-label="Energy">${Object.entries(SHAPES).map(([k, s]) => chip('shape', k, s.name, shape === k)).join('')}</div><div class="dv-acts">${act('begin', 'Start the mission', true)}${act('walk', '⚡︎ Walk-out first')}</div>`
   + `<h2>Your anthem</h2><p class="o-sub">${st.anthem && songFor(st.anthem) ? esc(songFor(st.anthem).title) + ' plays at your walk-out.' : 'Until you pick one, the walk-out takes one of your most energetic songs.'}</p><div class="dv-acts">${current && current.id !== st.anthem ? act('anthem', 'Use “' + esc(current.title) + '”') : ''}${st.anthem ? act('noanthem', 'Clear') : ''}</div>`
   + (st.done.length ? '<h2>Finished</h2>' + st.done.slice(0, 20).map((d, i) => item(`${esc(d.text || 'Mission')}<small>${d.mins} min · ${nice(d.at)}</small>`, '', 'done', i)).join('') : ''),
  yours: () => { const read = st.letters.find(l => l.id === st.reading);
   return (read ? `<div class="dv-hero"><q style="font-size:clamp(20px,4.6vw,30px);line-height:1.3;white-space:pre-line;letter-spacing:-.01em">${esc(read.text)}</q><cite>You, ${nice(read.at)}</cite></div>` : '')
   + `<h2>The jar</h2><p class="o-sub">Small wins count. They come back to you when you ask for “Bring me back”.</p><form data-form="win"><label class="dv-field">Something that went well<input name="win" maxlength="200" autocomplete="off"></label><div class="dv-acts"><button class="out-act dv-go">Put it in</button></div></form>${st.wins.slice(0, 50).map((w, i) => item(`${esc(w.text)}<small>${nice(w.at)}</small>`, '', 'wins', i)).join('')}`
   + `<h2>Letters to yourself</h2><p class="o-sub">Write it now, open it later. The song that is playing goes with it. Letters and wins stay in this browser only.</p><form data-form="letter"><label class="dv-field">Dear future me<textarea name="text" maxlength="4000"></textarea></label><label class="dv-field">Open it on<input type="date" name="open" min="${day(new Date(Date.now() + 864e5))}" value="${day(new Date(Date.now() + 30 * 864e5))}"></label><div class="dv-acts"><button class="out-act dv-go">Seal it</button></div></form>`
   + st.letters.map((l, i) => item(due(l) ? `A letter from ${nice(l.at)}` : `Sealed<small>Opens ${nice(l.open + 'T12:00')}</small>`, due(l) ? `<button type="button" class="out-act" data-letter="${esc(l.id)}">Open</button>` : '', 'letters', i)).join(''); }
 };
 function draw(el) {
  const W = G.AfterhoursDriveWatch, tabs = [...(G.AfterhoursDriveTalks ? [['pep', 'Talks']] : []), ...(W ? [['watch', 'Watch']] : []), ['words', 'Words'], ['mission', 'Mission'], ['yours', 'Yours']];
  const f = el.contains(document.activeElement) ? document.activeElement : null, had = f && ['tab', 'mood', 'mins', 'shape', 'do', 'feel', 'tmode', 'talk', 'tlove', 'tkeep'].find(k => f.dataset[k] !== undefined), val = had && f.dataset[had];
  const xs = el.dataset.dtab === tab ? [...el.querySelectorAll('.o-chips')].map(c => c.scrollLeft) : []; el.dataset.dtab = tab;
  el.innerHTML = `<h1>Pep talks</h1><p class="o-sub">A talk when you need one.</p><div class="o-chips dv-tabs" role="group" aria-label="Show">${tabs.map(([k, n]) => chip('tab', k, n + (k === 'yours' && arrived().length ? ' · 1 new' : ''), tab === k)).join('')}</div><div class="dv-body"></div>`;
  const body = el.querySelector('.dv-body'); tab === 'watch' ? W.draw(body) : body.innerHTML = views[tab](); el.querySelectorAll('.o-chips').forEach((c, i) => { if (xs[i]) c.scrollLeft = xs[i]; });
  if (had) [...el.querySelectorAll('[data-' + had + ']')].find(b => b.dataset[had] === val)?.focus({ preventScroll: true });
 }
 const does = {
  another, keep: () => { st.kept = st.kept.includes(line.text) ? st.kept.filter(x => x !== line.text) : [line.text, ...st.kept]; keep(); if (mood === 'kept' && !st.kept.length) mood = ''; }, poster: () => void poster(line).catch(() => toast('Couldn’t make the poster')),
  walk: walkOut, reel, begin, open: openMission, anthem: () => { st.anthem = current?.id || null; keep(); }, noanthem: () => { st.anthem = null; keep(); }
 };
 function click(e, el) {
  const d = k => e.target.closest('[data-' + k + ']')?.dataset[k]; let v;
  if ((v = d('tab')) !== undefined) { tab = v; st.reading = null; } else if ((v = d('mood')) !== undefined) { mood = v; another(); } else if ((v = d('pod')) !== undefined) return G.AfterhoursPodcasts?.find(v);
  else if ((v = d('mins')) !== undefined) mins = +v; else if ((v = d('shape')) !== undefined) shape = v; else if ((v = d('do')) !== undefined) { does[v]?.(); }
  else if ((v = d('letter')) !== undefined) { const l = st.letters.find(x => x.id === v); if (!l || !due(l)) return; l.read = true; st.reading = v; keep(); const t = l.song && songFor(l.song); if (t && ready(t)) { O.close({ back: false }); playTrack(t); } scrollTo({ top: 0 }); }
  else if ((v = d('dx')) !== undefined) { const [k, i] = v.split(':'); if (!confirm('Delete this? It can’t be brought back.')) return; st[k].splice(+i, 1); keep(); }
  else if (tab === 'pep' && G.AfterhoursDriveTalks.click(e)) ; else { if (tab === 'watch') G.AfterhoursDriveWatch?.click(e, el); return; }
  again();
 }
 function submit(e, el) {
  const k = e.target.dataset.form, f = new FormData(e.target); if (k === 'win') return addWin(f.get('win')); if (k !== 'letter') return G.AfterhoursDriveWatch?.submit(e, el);
  const text = String(f.get('text') || '').trim(), open = String(f.get('open') || ''); if (!text) return toast('Write something first'); if (!/^\d{4}-\d\d-\d\d$/.test(open) || open <= day(new Date())) return toast('Pick a day after today');
  st.letters.push({ id: Date.now().toString(36), text, open, at: Date.now(), song: current?.id || null }); keep(); toast('Sealed until ' + nice(open + 'T12:00')); again();
 }
 // All of this can be turned off in Settings, in this browser. What you wrote and kept stays.
 const on = () => get('motivation', true) !== false;
 const page = el => { if (on()) return draw(el); el.innerHTML = '<h1>Pep talks</h1><p class="o-sub">Motivation is turned off. Your wins, letters and talks are kept.</p><div class="dv-acts"><button type="button" class="out-act dv-go" data-do="motivate">Turn it on</button></div>'; };
 O.page('drive', { title: () => 'Pep talks', draw: page, click: (e, el) => e.target.closest('[data-do=motivate]') ? turn(true) : click(e, el), submit, input: (e, el) => { if (e.target.dataset.goal !== undefined) goalText = e.target.value; else G.AfterhoursDriveWatch?.input?.(e, el); } });
 document.querySelector('.sidebar [data-view="trending"]')?.insertAdjacentHTML('beforebegin', '<button class="nav" data-view="drive" title="Pep talks"><i>⚡︎</i><span>Pep talks</span></button>');

 // ---------- Home: the line of the day ----------
 const box = document.createElement('section'); box.className = 'dv-home'; box.setAttribute('aria-label', 'Pep talks'); let sig = '';
 $id('experienceHome')?.append(box); // pile.js puts Home in order
 function paint() {
  box.hidden = !on(); if (view !== 'home' || !on()) return; const l = ofDay(L.LINES, new Date()), s = [l.text, !!st.mission, arrived().length].join('|'); if (s === sig) return; sig = s;
  box.innerHTML = `<p>${esc(l.text)}</p><div class="dv-acts"><button type="button" class="out-act dv-go" data-dh="feed">▶ Videos</button><button type="button" class="out-act" data-dh="radio">Pep radio</button><button type="button" class="out-act" data-dh="pep">Talks</button><button type="button" class="out-act" data-dh="mission">${st.mission ? 'Back to your mission' : 'Start a mission'}</button>${arrived().length ? '<button type="button" class="out-act" data-dh="yours">A letter arrived</button>' : ''}</div>`;
 }
 box.addEventListener('click', e => { const k = e.target.closest('[data-dh]')?.dataset.dh; if (!k) return; if (k === 'feed') return G.AfterhoursPepFeed?.open(); if (k === 'radio') return G.AfterhoursPepRadio?.open(); if (k === 'mission' && st.mission) return openMission(); tab = k; G.AfterhoursConnect.go('drive'); again(); });
 function again() { try { paint(); if (view === 'drive') O.paint(); } catch (e) { console.warn('drive', e); } }
 if (st.mission && on()) { if (Date.now() - st.mission.at > 12 * 36e5) { st.mission = null; keep(); } else run(); }
 const talks = () => { if (view === 'drive' && tab === 'pep' && !document.getElementById('search').value.trim()) O.paint(); };
 let heard = ''; addEventListener('afterhours:outside', e => { const s = e.detail.id + e.detail.playing; if (s !== heard) { heard = s; talks(); } });
 // For Pep radio: songs that fit a feeling, none of those in `not` while there are others.
 const loud = { push: .85, start: .7, win: .8, desi: .75, focus: .45, finish: .6, back: .5, steady: .25 };
 const songsFor = (m, n, not = []) => { const l = songs(), rest = l.filter(s => !not.includes(s.id)), want = loud[m] ?? .6; return (rest.length ? rest : l).map(s => ({ id: s.id, v: (s.e == null ? .3 : Math.abs(s.e - want)) - (s.fav ? .08 : 0) + Math.random() * .2 })).sort((a, b) => a.v - b.v).slice(0, n).map(s => s.id); };
 G.AfterhoursDrive = Object.freeze({ paint, again, talks, songsFor, walkOut, on, turn, open: k => { tab = k; G.AfterhoursConnect.go('drive'); again(); }, state: () => structuredClone(st) }); paint();
 G.AfterhoursHub?.register?.({ id: 'drive', label: 'Walk-out', icon: '⚡︎', hint: 'Your anthem, words on the beat', order: 6, on, open: walkOut });

 // ---------- Settings: with or without ----------
 const set = $id('settings'), row = document.createElement('div'); row.id = 'motivationSettings';
 row.innerHTML = '<h3>Motivation</h3><label><input type="checkbox" id="motivationOn"> Pep talks, videos, radio and missions</label><p><small>Off leaves only the music. Your wins, letters and kept talks stay and come back when you turn it on.</small></p>'; set?.append(row);
 row.querySelector('input').onchange = e => turn(e.target.checked);
 const nav = document.querySelector('.sidebar [data-view="drive"]');
 const show = () => { const v = on(); row.querySelector('input').checked = v; if (nav) nav.disabled = !v; box.hidden = !v; G.AfterhoursHub?.refresh?.(); }; // More leaves out what is disabled
 function turn(v) {
  save('motivation', !!v); if (!v) { G.AfterhoursPepFeed?.close(); G.AfterhoursPepRadio?.stop(); G.AfterhoursDriveTalks?.hush(); if (st.mission) { stop(); st.mission = null; keep(); } for (const d of [mis, walk]) if (d.open) d.close(); if (view === 'drive') G.AfterhoursConnect.go('home'); }
  sig = ''; show(); again();
 }
 show();
})(typeof window === 'undefined' ? globalThis : window);
