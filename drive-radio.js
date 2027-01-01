'use strict';
// drive-radio.js: Pep radio. A real talk, two of your own songs that fit how you feel, the next talk, and so on until you stop it.
// The talks play in outside.js and the songs in your player, one at a time, so the lock screen always shows the one you hear.
(function (G) {
 const SONGS = 2, NEAR_END = .4;
 // Pure. What comes after what. s: {phase: 'talk' | 'song', left: songs still to come in this round}
 const after = s => s.phase === 'talk' ? { phase: 'song', left: SONGS - 1 } : s.left > 0 ? { phase: 'song', left: s.left - 1 } : { phase: 'talk', left: 0 };
 // Pure. Is this song about to end by itself? Unknown lengths never are.
 const ending = (at, dur) => Number.isFinite(dur) && dur > 5 && dur - at <= NEAR_END;
 if (typeof module !== 'undefined' && module.exports) module.exports = { after, ending, SONGS };
 if (typeof window === 'undefined') return;
 const O = G.AfterhoursOutside, D = G.AfterhoursDrive, T = G.AfterhoursDriveTalks, L = G.AfterhoursDriveLines; if (!O || !D || !T || !L) return;
 const HUE = Object.fromEntries(L.MOODS.map((m, i) => [m.id, i * 45 + 10]));
 let s = null, mood = 'push', want = '', recent = [], closeTo = false, heard = false, timer = 0;
 const style = document.createElement('style');
 style.textContent = '#pepRadio::before{background:radial-gradient(48% 48% at 28% 26%,hsl(var(--h) 78% 46%/.75),transparent),radial-gradient(46% 54% at 78% 78%,hsl(calc(var(--h) + 70) 78% 42%/.6),transparent)}.pr-mid{display:grid;align-content:center;justify-items:center;gap:20px;padding:0 20px;text-align:center;min-height:0}.pr-art{width:min(38vh,62vw);height:min(38vh,62vw)}.pr-art>*{width:100%!important;height:100%!important;border-radius:28px!important;display:grid;place-items:center;font-size:72px;box-shadow:0 30px 90px #000a;object-fit:cover}'
  + '.pr-kind{display:inline-flex;align-items:center;gap:10px;font-size:14px;font-weight:700}.pr-eq{display:inline-flex;align-items:flex-end;gap:3px;height:16px}.pr-eq i{width:4px;height:100%;border-radius:2px;background:#fff;transform-origin:bottom;transform:scaleY(.3)}#pepRadio.on .pr-eq i{animation:pr-eq .9s ease-in-out infinite alternate}.pr-eq i:nth-child(2){animation-delay:-.5s!important}.pr-eq i:nth-child(3){animation-delay:-.25s!important}@keyframes pr-eq{from{transform:scaleY(.25)}to{transform:scaleY(1)}}@media(prefers-reduced-motion:reduce){#pepRadio.on .pr-eq i{animation:none}}'
  + '.pr-title{margin:0;padding-bottom:.14em;max-width:20ch;font:700 clamp(28px,6.4vw,68px)/1.04 var(--display,"Space Grotesk",sans-serif);letter-spacing:-.035em;text-wrap:balance;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere}.pr-by{margin:0;color:#ffffffc4;font-size:16px}.pr-line{width:min(520px,86vw);height:4px;border-radius:2px;background:#ffffff30;overflow:hidden}.pr-line i{display:block;height:100%;background:#fff;transform-origin:left;transform:scaleX(0)}.pr-next{margin:0;color:#ffffffb0;font-size:14px}'
  + '.pr-moods{display:flex;gap:8px;max-width:100%;overflow-x:auto;scrollbar-width:none}.pr-moods button{flex:none}.pr-moods button[aria-pressed=true]{background:#fff;color:#111}@media(max-height:560px){.pr-art,.pr-next{display:none}}'
  + '.pr-card{display:flex;align-items:center;justify-content:space-between;gap:var(--s4);width:100%;min-height:120px;margin:0 0 var(--s3);padding:var(--s4);border:0;border-radius:var(--r3);color:#fff;text-align:left;background:radial-gradient(90% 160% at 0 0,hsl(14 85% 50%/.9),transparent 70%),radial-gradient(90% 160% at 100% 100%,hsl(320 75% 45%/.9),transparent 70%),#1a1016}.pr-card b{display:block;font:700 clamp(28px,7vw,46px)/1 var(--display,"Space Grotesk",sans-serif);letter-spacing:-.035em}.pr-card small{display:block;margin-top:8px;font-size:var(--t-m);color:#ffffffe0}.pr-card i{flex:none;display:grid;place-items:center;width:60px;height:60px;border-radius:50%;background:#fff;color:#111;font-style:normal;font-size:20px}';
 document.head.append(style);
 const box = document.createElement('dialog'); box.id = 'pepRadio'; box.className = 'dv-full'; box.setAttribute('aria-label', 'Pep radio'); document.body.append(box);

 const talking = () => s?.phase === 'talk';
 function go(to) {
  s = to; closeTo = heard = false;
  if (talking()) { want = T.take(mood); if (!want) return songs({ phase: 'song', left: SONGS - 1 }); } else return songs(to);
  paint();
 }
 function songs(to) {
  s = to; const id = D.songsFor(mood, 1, recent)[0], t = id && tracks.find(x => x.id === id);
  if (!t) { if (want && T.take) { s = { phase: 'talk', left: 0 }; want = T.take(mood); } if (!want) stop('Nothing to play right now'); return paint(); }
  recent = [id, ...recent].slice(0, 40); want = id; O.close({ back: false }); playTrack(t); paint();
 }
 function start(m) { mood = m || mood; recent = []; if (!timer) timer = setInterval(tick, 500); go({ phase: 'talk', left: 0 }); if (!box.open) { draw(); box.showModal(); } D.again(); }
 function stop(why) { if (!s) return; s = null; want = ''; clearInterval(timer); timer = 0; if (box.open) box.close(); if (why) toast(why); D.again(); }
 const next = () => s && go(after(s)), playing = () => talking() ? O.playing(want) : !audio.paused;
 function toggle() { if (talking()) O.playing() ? O.pause() : O.resume(); else audio.paused ? G.AfterhoursPlayer.resume() : G.AfterhoursPlayer.pause(); }

 addEventListener('afterhours:outside-ended', e => { if (talking() && e.detail.id === want) next(); });
 // You put something else on, or closed the talk: the radio leaves.
 addEventListener('afterhours:outside', e => { const id = e.detail.id; if (!s) return; if (talking() ? id !== want : !!id) queueMicrotask(() => { if (s && (talking() ? !O.on(want) : O.on())) stop(); }); else paint(); });
 audio.addEventListener('timeupdate', () => { if (!s || talking() || current?.id !== want) return;
  // While a song changes, the new one is already named and the clock is still the old one's: its end counts only after its beginning.
  if (!heard) { if (audio.currentTime < 5) heard = true; return; } closeTo = audio.duration - audio.currentTime < 3; if (ending(audio.currentTime, audio.duration)) next(); });
 // A locked phone reports the clock only now and then: a song that ended unseen still ended by itself.
 audio.addEventListener('ended', () => { if (!s || talking() || current?.id !== want) return; closeTo = true; const was = s; setTimeout(() => { if (s === was) next(); }, 0); }, true); // also when the player has nothing of its own to go on with
 audio.addEventListener('loadedmetadata', () => { if (s && !talking() && current?.id === want) heard = true; }); // from here the clock is this song's
 audio.addEventListener('play', () => { if (audio.paused) return; if (!s || talking() || !current || current.id === want) return paint(); closeTo ? next() : stop(); }); // the player was quicker than we were, or it was you

 function draw() {
  box.innerHTML = `<div class="dv-bar"><span>Pep radio</span><button type="button" data-pr="hide" aria-label="Hide, the radio goes on">✕</button></div><div class="pr-mid"><div class="pr-art"></div><span class="pr-kind"><span class="pr-eq" aria-hidden="true"><i></i><i></i><i></i></span><span data-kind></span></span><h2 class="pr-title"></h2><p class="pr-by"></p><div class="pr-line" aria-hidden="true"><i></i></div><p class="pr-next"></p></div><div class="dv-foot"><div class="pr-moods" role="group" aria-label="How do you feel">${L.MOODS.map(m => `<button type="button" data-prm="${m.id}">${esc(T.feel[m.id])}</button>`).join('')}</div><div class="dv-row"><button type="button" class="dv-go" data-pr="toggle"></button><button type="button" data-pr="next"></button><button type="button" data-pr="stop">Stop</button></div></div>`;
  box.dataset.at = ''; paint();
 }
 function paint() {
  if (!s || !box.firstChild) return; const q = x => box.querySelector(x), set = (e, v) => { if (e.textContent !== v) e.textContent = v; }, t = talking() ? T.on() : current, k = s.phase + (t?.id || '');
  box.style.setProperty('--h', HUE[mood]); box.classList.toggle('on', playing());
  if (t && box.dataset.at !== k) { box.dataset.at = k; q('.pr-art').innerHTML = talking() ? O.cover({ art: t.art, kind: 'show' }) : art(t); set(q('.pr-title'), t.title); set(q('.pr-by'), (talking() ? t.by || t.name : t.artist) || ''); set(q('[data-kind]'), talking() ? 'Talk' : 'Your song'); }
  const o = O.state(), at = talking() ? o.at : audio.currentTime, dur = talking() ? o.duration : audio.duration; q('.pr-line i').style.transform = `scaleX(${dur > 0 ? Math.min(1, at / dur) : 0})`;
  set(q('.pr-next'), after(s).phase === 'talk' ? 'A talk comes next' : 'One of your songs comes next'); set(q('[data-pr=toggle]'), playing() ? 'Pause' : 'Play'); set(q('[data-pr=next]'), after(s).phase === 'talk' ? 'Skip to a talk' : talking() ? 'Skip to a song' : 'Next song');
  for (const b of box.querySelectorAll('[data-prm]')) b.setAttribute('aria-pressed', String(b.dataset.prm === mood));
 }
 const tick = () => { if (box.open) paint(); };
 box.addEventListener('click', e => { const k = e.target.closest('[data-pr]')?.dataset.pr, m = e.target.closest('[data-prm]')?.dataset.prm; if (m) { mood = m; go({ phase: 'talk', left: 0 }); } else if (k === 'hide') box.close(); else if (k === 'toggle') { toggle(); setTimeout(paint, 60); } else if (k === 'next') next(); else if (k === 'stop') { const was = talking(); stop(); was ? O.close({ back: false }) : G.AfterhoursPlayer.pause(); } });
 box.addEventListener('close', () => D.again());
 const show = () => { if (!s) return; draw(); if (!box.open) box.showModal(); };
 const card = () => `<button type="button" class="pr-card" data-radio aria-label="${s ? 'Show Pep radio' : 'Start Pep radio'}"><span><b>Pep radio</b><small>${s ? 'On now. Tap to see it.' : 'Real talks, then your own songs, until you stop it.'}</small></span><i aria-hidden="true">${s ? '≋' : '▶'}</i></button>`;
 G.AfterhoursPepRadio = Object.freeze({ start, stop, show, card, on: () => !!s, open: m => s ? show() : start(m), state: () => s && { ...s, mood, want } });
 D.again();
 G.AfterhoursHub?.register?.({ id: 'pepradio', label: 'Pep radio', icon: '≋', hint: 'Talks and your songs, in turn', order: 6, on: () => D.on(), open: () => s ? show() : start() });
})(typeof window === 'undefined' ? globalThis : window);
