'use strict';
// flow/study.js: lessons. A problem shows its statement and lets you try inputs, and nothing more: hints, the pattern, the steps and the
// code each open only when you ask, and only after you have said you tried. Designs are simulations you change.
(function (G) {
 const C = G.AfterhoursFlowCore, { h, set, board } = G.AfterhoursFlowViz, A = () => G.AfterhoursFlowApp, NOW = () => Date.now(), still = matchMedia('(prefers-reduced-motion:reduce)');
 const word = (...a) => A().btn && A().word(...a), para = (t, cl) => h('p', cl ? { class: cl } : null, t), list = l => h('ul', null, l.map(x => h('li', null, x)));
 const lab = l => { const b = A().st().lab; return b && l.lab ? `${b}/#/${/^hld-/.test(l.lab) ? 'hld' : 'lesson'}/${l.lab}` : ''; };
 const count = (k, n = 1) => { A().today()[k] += n; }, later = d => { const n = Math.max(1, Math.round((d - NOW()) / C.DAY)); return n === 1 ? 'tomorrow' : 'in ' + n + ' days'; };

 // ---------- steps of an algorithm ----------
 // {el, line}: line is what the bar at the bottom of Flow can drag.
 function steps(l, args, onmove) {
  const b = board(), say = h('p', { class: 'ff-say', role: 'status' }); let frames = [], at = 0, timer = 0;
  const draw = () => { const f = frames[at]; if (!f) return; b.draw(f); set(say, f.say); line.at = at; onmove?.(); }, stop = () => { clearInterval(timer); timer = 0; }, to = n => { at = Math.max(0, Math.min(frames.length - 1, Math.round(n))); draw(); };
  const line = { at: 0, max: 1, step: 1, to: n => { stop(); to(n); }, text: n => 'Step ' + (Math.round(n) + 1) + ' of ' + frames.length };
  const play = () => { if (timer) { stop(); return onmove?.(); } if (at >= frames.length - 1) to(0); timer = setInterval(() => { if (!b.el.isConnected || at >= frames.length - 1) stop(); else to(at + 1); onmove?.(); }, 1500); onmove?.(); };
  const use = a => { stop(); frames = l.frames(...structuredClone(a)); line.max = frames.length - 1; at = 0; requestAnimationFrame(draw); }; use(args); return { el: h('div', { class: 'ff-steps' }, b.el, say), line, play, playing: () => !!timer, by: n => line.to(at + n), use, end() { stop(); b.end(); } };
 }
 const stepBar = s => { const p = word('Play', () => s.play(), 'ff-main'), r = h('input', { type: 'range', class: 'ff-range', min: '0', step: '1', 'aria-label': 'Step', oninput: () => s.line.to(+r.value) }), t = h('span', { class: 'ff-small' }); return { el: h('div', { class: 'ff-stepbar' }, h('button', { type: 'button', class: 'ff-b', onclick: () => s.by(-1) }, 'Back'), p, h('button', { type: 'button', class: 'ff-b', onclick: () => s.by(1) }, 'Next'), t, r), paint() { set(p, s.playing() ? 'Pause' : 'Play'); r.max = s.line.max; r.value = s.line.at; r.style.setProperty('--p', 100 * s.line.at / Math.max(1, s.line.max) + '%'); set(t, s.line.text(s.line.at)); r.setAttribute('aria-valuetext', t.textContent); } }; };

 // ---------- a question ----------
 function quiz(q, l, done) {
  const out = h('div', { class: 'ff-after', role: 'status' }), answer = (right, chosen) => {
   const st = A().st(), a = st.quiz[q.id] ||= { h: [], at: 0 }; a.h = [...a.h, right ? 1 : 0].slice(-6); a.at = NOW(); count('asked'); if (right) count('right'); const s = A().session(); if (s) { s.asked++; if (right) s.right++; } C.grade(st, l.id, right ? 2 : 0, NOW()); A().keep();
   out.replaceChildren(h('p', { class: right ? 'ok' : 'no' }, chosen ?? (right ? 'Right' : 'Not quite')), para(q.why), para('This comes back ' + later(st.srs[l.id].due) + '.', 'ff-small')); done?.(right); };
  let body; if (q.type === 'explain') { const t = h('textarea', { rows: '4', 'aria-label': 'Your answer', placeholder: 'In your own words' }), b = word('Compare with an answer', () => { if (t.value.trim().length < 15) { out.replaceChildren(para('Write a sentence or two first.')); return t.focus(); } b.disabled = t.readOnly = true; const judge = h('div', { class: 'ff-row' }, word('I had it', () => { judge.remove(); answer(true, 'Good'); }, 'ff-main'), word('I missed something', () => { judge.remove(); answer(false, 'It will come back'); })); out.replaceChildren(para(q.model), judge); }, 'ff-main'); body = [t, b]; }
  else if (q.type === 'estimate') { const i = h('input', { type: 'text', inputmode: 'decimal', 'aria-label': 'Your estimate in ' + q.unit, autocomplete: 'off' }), b = h('button', { class: 'ff-b ff-main' }, 'Check'); body = h('form', { class: 'ff-num', onsubmit: e => { e.preventDefault(); const m = /^([\d.]+)\s*([kmbt]?)/i.exec(i.value.replace(/[,\s_]/g, '')), v = m ? +m[1] * ({ k: 1e3, m: 1e6, b: 1e9, t: 1e12 }[m[2].toLowerCase()] || 1) : NaN; if (!(v > 0)) { out.replaceChildren(para('Type a number, for example 1200 or 1.2k.')); return; } i.disabled = b.disabled = true; const r = Math.max(v / q.answer, q.answer / v) <= q.factor; answer(r, (r ? 'Close enough. ' : 'Not quite. ') + 'About ' + q.answer.toLocaleString() + ' ' + q.unit); } }, i, h('span', null, q.unit), b); }
  else { const bs = q.options.map((o, i) => h('button', { type: 'button', class: 'ff-opt', onclick: () => { bs.forEach((b, k) => { b.disabled = true; if (k === q.answer) b.classList.add('ok'); else if (k === i) b.classList.add('no'); }); answer(i === q.answer); } }, o)); body = h('div', { class: 'ff-opts' }, bs); }
  return h('div', { class: 'ff-quiz' }, h('h3', null, q.q), q.code ? h('pre', null, h('code', null, q.code)) : null, body, out);
 }

 // ---------- a problem, on your own first ----------
 const LADDER = ['none', 'hints', 'pattern', 'solution'], deeper = (a, b) => LADDER[Math.max(LADDER.indexOf(a), LADDER.indexOf(b))];
 const lc = l => h('a', { class: 'ff-b', href: 'https://leetcode.com/problems/' + l.lc.slug + '/', target: '_blank', rel: 'noopener noreferrer' }, 'LeetCode ' + l.lc.n);
 const tryOf = l => A().st().tried[l.id];
 function statement(l, short) { return [para(l.problem, 'ff-problem'), h('dl', { class: 'ff-ex' }, l.examples.slice(0, short ? 1 : 3).map(e => h('div', null, h('dt', null, l.args.map((a, i) => a.label + ': ' + (C.show(a.type, e.args[i]).replace(/\n/g, ' / ') || 'empty')).join('; ')), h('dd', null, e.out)))), short ? null : h('p', { class: 'ff-small' }, l.limits.join(' · '))]; }
 // Your own input: say what comes out, then see whether it does. It shows answers, never the way to them.
 function playground(l, tell) {
  const out = h('p', { role: 'status', class: 'ff-after' }), ins = l.args.map(a => h(a.type === 'matrix' ? 'textarea' : 'input', { rows: '4', type: 'text', autocomplete: 'off', spellcheck: 'false', value: C.show(a.type, a.value) })), guess = h('input', { type: 'text', autocomplete: 'off', spellcheck: 'false' });
  const read = () => { const a = l.args.map((x, i) => C.parse(x.type, ins[i].value)), no = l.check(...a); if (no) throw Error(no); return a; };
  const f = h('form', { class: 'ff-try', onsubmit: e => { e.preventDefault(); let a; try { a = read(); } catch (x) { return set(out, x.message); } if (!guess.value.trim()) { set(out, 'Say first what you think comes out.'); return guess.focus(); } const right = l.solve(...structuredClone(a)), ok = C.norm(guess.value) === C.norm(right); set(out, ok ? 'Yes, ' + right + '.' : 'It gives ' + right + '. Look at why before you go on.'); tell(ok); } }, l.args.map((a, i) => h('label', null, a.label, ins[i])), h('label', null, 'You expect', guess), h('button', { class: 'ff-b' }, 'Check'), out); return { el: f, read };
 }
 function bench(l) {
  const st = A().st(), t = tryOf(l) || {}, base = st.srs[l.id], root = h('div', { class: 'ff-bench' }), body = h('div', { class: 'ff-ladder' }); let s = null, bar = null, checked = false, since = NOW(), words = t.words || '';
  // Back for review: everything is closed again, so you remember it instead of reading it.
  if (t.mark && C.isDue(base, NOW()) && !t.again) Object.assign(t, { open: [], help: 'none', again: true }), A().keep();
  const own = h('textarea', { rows: '4', 'aria-label': 'Your approach', placeholder: 'How would you do it? What does it cost?', value: words, oninput: () => { words = own.value; } }), pg = playground(l, ok => { checked ||= ok; });
  const tell = h('p', { class: 'ff-after', role: 'status' }), record = help => { const was = tryOf(l); st.tried[l.id] = { at: NOW(), n: 0, ...was, words: words.slice(0, 4000), help: deeper(was?.help || 'none', help) }; delete st.tried[l.id].again; if (!was) count('tried'); A().keep(); };
  const attempted = () => { if (!(words.trim().length >= 20 || checked || NOW() - since > 3 * 6e4)) { set(tell, 'Give it a go first: write your idea in a sentence or two, work out one example above, or think for three minutes.'); return; } set(tell, ''); record('none'); paint(); };
  // Each rung is one more tap, and the one after it is not there until this one is open.
  const rung = (name, help, make, key) => ({ name, help, make, key }), opened = new Set(t.open || []);
  const rungs = [...l.hints.map((x, i) => rung('Hint ' + (i + 1), 'hints', () => para(x), 'h' + i)), rung('Show the pattern', 'pattern', () => [h('h3', null, l.pattern), para(l.best.idea)], 'pattern'),
   rung('Show the solution', 'solution', () => { const at = pg.read.bind(pg); let a; try { a = at(); } catch { a = l.args.map(x => x.value); } s?.end(); s = steps(l, a, () => bar?.paint()); bar = stepBar(s); bar.paint(); const use = word('Use my input from above', () => { try { s.use(at()); set(tell2, ''); } catch (e) { set(tell2, e.message); } }), tell2 = h('p', { class: 'ff-small', role: 'status' });
    return [h('h3', null, 'Simple way'), para(l.brute.idea), para('Time ' + l.brute.time + ', space ' + l.brute.space, 'ff-small'), h('h3', null, 'Better way'), h('ol', null, l.best.steps.map(x => h('li', null, x))), s.el, bar.el, use, tell2, para('Time ' + l.best.time + ', space ' + l.best.space + '. ' + l.best.why), h('h3', null, 'Java'), h('pre', { tabindex: '0', 'aria-label': 'Java solution' }, h('code', null, l.java)), h('h3', null, 'Watch out for'), list(l.edges), h('h3', null, 'Check yourself'), l.quiz.map(q => quiz(q, l))]; }, 'solution')];
  function paint() {
   const mine = tryOf(l); body.replaceChildren(); if (!mine || mine.again) return void body.append(word('I’ve had a go', attempted, 'ff-main'), tell, para('Hints and the solution open after this, one at a time.', 'ff-small'));
   for (const r of rungs) { if (opened.has(r.key)) { body.append(h('section', null, /^h/.test(r.key) ? h('h3', null, r.name) : null, r.make())); continue; } body.append(h('button', { type: 'button', class: 'ff-rung', onclick: () => { opened.add(r.key); record(r.help); st.tried[l.id].open = [...opened]; A().keep(); paint(); } }, r.name)); if (r.key !== 'h2' && r.key !== 'h0' && r.key !== 'h1') break; if (/^h/.test(r.key)) { body.append(h('button', { type: 'button', class: 'ff-rung quiet', onclick: () => { for (const x of rungs) if (/^h/.test(x.key)) opened.add(x.key); opened.add('pattern'); record('pattern'); st.tried[l.id].open = [...opened]; A().keep(); paint(); } }, 'Skip the hints')); break; } }
   body.append(h('div', { class: 'ff-mark', role: 'group', 'aria-label': 'How did it go?' }, h('h3', null, 'How did it go?'), h('div', { class: 'ff-row' }, [['solved', 'Solved'], ['revisit', 'Revisit'], ['struggling', 'Struggling']].map(([k, n]) => h('button', { type: 'button', class: 'ff-b', 'aria-pressed': String(mine.mark === k), onclick: () => mark(k) }, n))), mine.mark && st.srs[l.id] ? para('It comes back ' + later(st.srs[l.id].due) + '.', 'ff-small') : null));
  }
  function mark(k) { const m = st.tried[l.id], was = m.mark, first = was !== 'solved', g = k === 'solved' ? ({ none: 3, hints: 2, pattern: 1, solution: 1 })[m.help] : 0; m.mark = k; m.at = NOW(); m.n++; if (k === 'solved' && first) count('solved'); st.srs[l.id] = base && g && !first && !C.isDue(base, NOW()) ? base : C.review(base, g, NOW()); if (k === 'revisit') { st.srs[l.id].ival = 3; st.srs[l.id].due = NOW() + 3 * C.DAY; } A().keep(); paint(); }
  root.append(...[statement(l)].flat().filter(Boolean), h('h3', null, 'Try an input'), pg.el, h('h3', null, 'Your approach'), own, h('div', { class: 'ff-row' }, lc(l)), body); paint(); A().show(l.title, root, { end: () => { s?.end(); if (words !== (tryOf(l)?.words || '') && tryOf(l)) { st.tried[l.id].words = words.slice(0, 4000); A().keep(); } } });
 }

 // ---------- a design, as a simulation ----------
 function simulation(l, onmove) {
  const S = l.sim, c = Object.fromEntries(S.controls.map(x => [x.id, x.value])), b = board(), why = h('p', { class: 'ff-say', role: 'status' }), nums = h('dl', { class: 'ff-nums' }), more = h('div', { class: 'ff-more2' }); let tick = 0, timer = 0, seen = '';
  const draw = () => { const v = S.run({ ...c }, tick); b.draw(v); if (why.textContent !== v.why) set(why, v.why); nums.replaceChildren(...v.metrics.map(m => h('div', { class: 'l-' + (m.state || 'ok') }, h('dt', null, m.label), h('dd', null, String(m.value))))); const k = v.cost + v.fix; if (k !== seen) { seen = k; more.replaceChildren(h('p', null, h('b', null, 'The price: '), v.cost), h('p', null, h('b', null, 'What to do: '), v.fix)); } line.at = tick; onmove?.(); };
  const stop = () => { clearInterval(timer); timer = 0; }, run = () => { stop(); if (S.live) timer = setInterval(() => { if (tick >= 20 || !b.el.isConnected) return stop(); tick++; draw(); }, 700); }, line = { at: 0, max: 20, step: 1, to: n => { stop(); tick = Math.max(0, Math.min(20, Math.round(n))); draw(); }, text: n => 'Moment ' + Math.round(n) };
  const change = (id, v) => { c[id] = v; tick = 0; draw(); run(); };
  const ctl = S.controls.map(x => { if (x.type === 'toggle') { const e = h('button', { type: 'button', class: 'ff-b', 'aria-pressed': String(!!x.value), onclick: () => { const v = !c[x.id]; e.setAttribute('aria-pressed', String(v)); change(x.id, v); } }, x.label); return e; } if (x.type === 'choice') { const bs = x.options.map(([k, n]) => h('button', { type: 'button', 'aria-pressed': String(k === x.value), onclick: e => { bs.forEach(q => q.setAttribute('aria-pressed', String(q === e.currentTarget))); change(x.id, k); } }, n)); return h('div', { class: 'ff-choice', role: 'group', 'aria-label': x.label }, h('span', null, x.label), h('div', null, bs)); }
   const out = h('b'), text = v => set(out, (+v).toLocaleString() + (x.unit ? ' ' + x.unit : '')), r = h('input', { type: 'range', class: 'ff-range', min: String(x.min), max: String(x.max), step: String(x.step), value: String(x.value), 'aria-label': x.label, oninput: () => { r.style.setProperty('--p', 100 * (r.value - x.min) / (x.max - x.min) + '%'); text(r.value); change(x.id, +r.value); } }); r.value = x.value; r.style.setProperty('--p', 100 * (x.value - x.min) / (x.max - x.min) + '%'); text(x.value); return h('label', { class: 'ff-slider' }, h('span', null, x.label, out), r); });
  return { el: h('div', { class: 'ff-sim' }, b.el, h('div', { class: 'ff-ctl' }, ctl), nums, why), more, draw, run, stop, line: S.live ? line : null, toggle: () => { if (!S.live) return; if (timer) stop(); else { if (tick >= 20) tick = 0; run(); } }, end() { stop(); b.end(); } };
 }
 function detail(l, m) {
  const st = A().st(), link = lab(l), finish = () => { const s = st.seen[l.id] ||= { n: 1, at: NOW() }; if (!s.read) { s.read = NOW(); if (!st.srs[l.id]) C.grade(st, l.id, 1, NOW()); A().keep(); } }; finish();
  A().show(l.title, h('div', { class: 'ff-bench' }, para(l.idea, 'ff-problem'), m ? h('div', { class: 'ff-now' }, [...m.childNodes].map(x => x.cloneNode(true))) : null, l.points.map(p => [h('h3', null, p.h), para(p.p)]), h('h3', null, 'What you give and get'), h('ul', { class: 'ff-trade' }, l.tradeoffs.map(t => h('li', null, h('b', null, t.choose), h('span', null, t.gain), h('span', null, t.cost)))), h('h3', null, 'How to fix it'), h('ul', { class: 'ff-trade' }, l.fixes.map(t => h('li', null, h('b', null, 'When ' + t.when.replace(/^when /i, '')), h('span', null, t.then)))), link ? h('a', { class: 'ff-b', href: link, target: '_blank', rel: 'noopener noreferrer' }, 'Go deeper in LLD Lab') : null, h('h3', null, 'Check yourself'), l.quiz.map(q => quiz(q, l))));
 }

 // ---------- what stands in the feed ----------
 function slide(x, e, actions) {
  const info = (...k) => h('div', { class: 'ff-lesson' }, x.why ? para(x.why, 'ff-why') : null, ...k);
  if (x.kind === 'quiz') { e.append(info(A().kicker(x.lesson), quiz(x.q, x.lesson), h('button', { type: 'button', class: 'ff-b', onclick: () => x.lesson.kind === 'dsa' ? bench(x.lesson) : detail(x.lesson) }, 'Open the lesson'))); return {}; }
  if (x.kind === 'dsa') {
   let s = null, had = null; const l = A().LESSON.get(x.id) || x, room = h('div', { class: 'ff-room' }), act = h('div', { class: 'ff-row' }), open = word('Work on it', () => bench(l), 'ff-main'), p = word('Play', () => s?.play()); act.append(open, lc(l)); e.append(info(h('h2', null, x.title), A().kicker(x), room, act), actions(x));
   // The moving picture gives the answer away, so it is here only when you have opened the solution yourself.
   const paint = () => { const t = tryOf(l), now = (t?.open || []).includes('solution') && !C.isDue(A().st().srs[l.id], NOW()); if (now === had) return; had = now; s?.end(); s = null; if (now) { s = steps(l, l.args.map(a => a.value), () => { set(p, s?.playing() ? 'Pause' : 'Play'); sync(); }); room.replaceChildren(s.el); act.append(p); } else { room.replaceChildren(...statement(l, true).filter(Boolean)); p.remove(); } }; let busy = false; const sync = () => { if (busy) return; busy = true; requestAnimationFrame(() => { busy = false; if (s && A().state().item === x.id) A().again(); }); }; paint();
   return { line: () => s?.line, update: paint, toggle: () => s?.play(), end: () => s?.end() };
  }
  const l = A().LESSON.get(x.id) || x; let q = false; const m = simulation(l, () => { if (q) return; q = true; requestAnimationFrame(() => { q = false; if (m.line && A().state().item === x.id) A().again(); }); });
  e.append(info(h('h2', null, x.title), A().kicker(x), para(l.ask, 'ff-ask'), m.el, h('div', { class: 'ff-row' }, word('Why, and what it costs', () => detail(l, m.more), 'ff-main'), h('span', { class: 'ff-small' }, 'Simulated numbers'))), actions(x)); requestAnimationFrame(m.draw);
  return { live: m.run, line: () => m.line, sleep: m.stop, toggle: m.toggle, end: m.end };
 }

 // ---------- notes, with the moment they belong to ----------
 function notes(x) {
  const st = A().st(), timed = x.kind === 'video', at = timed ? Math.floor(A().where()) : 0, t = h('textarea', { rows: '3', 'aria-label': 'Note', placeholder: timed ? 'What is worth keeping here?' : 'What do you want to remember?' }), l = h('ul', { class: 'ff-notes' });
  const paint = () => l.replaceChildren(...(st.notes[x.id] || []).map(n => h('li', null, timed ? h('button', { type: 'button', class: 'ff-b', 'aria-label': 'Go to ' + A().clock(n.t), onclick: () => { A().sheet.close(); A().jumpTo(n.t); } }, A().clock(n.t)) : null, h('span', null, n.text), A().btn('Delete this note', 'close', () => { st.notes[x.id] = st.notes[x.id].filter(y => y !== n); if (!st.notes[x.id].length) delete st.notes[x.id]; A().keep(); paint(); }))));
  paint(); A().show('Notes', [h('form', { class: 'ff-form', onsubmit: e => { e.preventDefault(); const v = t.value.trim().slice(0, 2000); if (!v) return t.focus(); st.notes[x.id] = [...(st.notes[x.id] || []), { t: at, text: v, made: NOW() }].sort((a, b) => a.t - b.t).slice(0, 200); t.value = ''; A().keep(); paint(); } }, t, h('button', { class: 'ff-b ff-main' }, timed ? 'Keep at ' + A().clock(at) : 'Keep')), l], { small: true });
 }
 G.AfterhoursFlowStudy = Object.freeze({ slide, notes, bench, detail, quiz });
})(window);
