'use strict';
// panel.js: settings and the sleep timer as things you handle.
//  - on a phone the parts of Settings stand as record spines: tap one and it opens out, its settings come in from its side. The parts
//    themselves are made by quiet.js; here they only get their spine;
//  - the sleep timer is a dial: turn the record to the minutes you want. One turn is an hour, two at most. 15, 30, 45 and 60 stand on
//    the rim and start at once. Setting the timer stays in studio.js: every button here is one it already listens to (data-sleep).
(function (G) {
 // Pure. Minutes after turning by d radians from m: held between 0 and 120. The dial itself shows steps of five, never less than 5.
 const turned = (m, d) => Math.max(0, Math.min(120, m + d / (2 * Math.PI) * 60)), shownAs = m => Math.max(5, Math.round(m / 5) * 5);
 // Pure. The short way round from angle a to b.
 const between = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
 if (typeof module !== 'undefined' && module.exports) module.exports = { turned, shownAs, between };
 if (typeof window === 'undefined') return;
 const D = document, $ = id => D.getElementById(id), still = matchMedia('(prefers-reduced-motion:reduce)'), small = matchMedia('(max-width:720px)'), tick = () => G.AfterhoursIOS?.haptic?.();

 // ---------- settings: spines ----------
 const set = $('settings');
 if (set) {
  const shelf = D.createElement('div'); shelf.className = 'st-spines'; shelf.setAttribute('role', 'tablist'); shelf.setAttribute('aria-label', 'Settings'); const parts = () => [...set.querySelectorAll(':scope>.qt-part')]; let made = '';
  function mark() { for (const b of shelf.children) { const on = !!parts().find(d => d.dataset.name === b.dataset.name)?.open; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; } }
  function open(name, focus) {
   const l = parts(), was = l.findIndex(d => d.open), i = l.findIndex(d => d.dataset.name === name), d = l[i]; if (!d) return; if (i !== was) { for (const x of l) x.open = x === d; set.scrollTop = 0; }
   mark(); if (focus) shelf.children[i]?.focus({ preventScroll: true }); if (was >= 0 && was !== i && !still.matches) for (const [k, x] of [...d.children].filter(x => !x.matches('summary')).slice(0, 8).entries()) x.animate([{ opacity: 0, translate: Math.sign(i - was) * 46 + 'px 0' }, { opacity: 1, translate: '0 0' }], { duration: 360, delay: k * 28, easing: 'cubic-bezier(.2,.9,.25,1)', fill: 'backwards' });
  }
  function build() {
   if (!set.open) return; const l = parts(), s = l.map(d => d.dataset.name).join('|'); if (!l.length) return; if (!shelf.isConnected) set.querySelector(':scope>h2')?.after(shelf);
   if (s !== made) { made = s; shelf.replaceChildren(...l.map(d => { const b = D.createElement('button'), t = D.createElement('span'); b.type = 'button'; b.dataset.name = d.dataset.name; b.setAttribute('role', 'tab'); t.textContent = d.dataset.name; b.append(t); return b; })); }
   if (small.matches && !l.some(d => d.open)) l[0].open = true; mark();
  }
  shelf.onclick = e => { const b = e.target.closest('button'); if (b) { tick(); open(b.dataset.name); } };
  shelf.onkeydown = e => { const l = [...shelf.children], i = l.indexOf(D.activeElement), n = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: l.length - 1 }[e.key]; if (n === undefined || !l[n]) return; e.preventDefault(); open(l[n].dataset.name, true); };
  set.addEventListener('toggle', mark, true); new MutationObserver(build).observe(set, { attributes: true, attributeFilter: ['open'], childList: true }); small.addEventListener('change', build);
 }

 // ---------- the sleep dial ----------
 const dialog = $('sleepDialog'), options = dialog?.querySelector('.sleep-options'); if (!options) return;
 let minutes = +get('sleep-dial', 30) || 30, hold = null; const box = D.createElement('div'); box.className = 'sd';
 box.innerHTML = '<div class="sd-dial"><i class="sd-disc"></i><i class="sd-arc"></i><i class="sd-knob"></i><div class="sd-say"><b></b><small></small></div></div><input type="range" min="5" max="120" step="5" aria-label="Minutes until the music stops">'; options.before(box);
 const start = D.createElement('button'); start.type = 'button'; start.className = 'sd-go'; box.after(start);
 for (const m of ['15', '30', '45', '60']) { const b = options.querySelector(`[data-sleep="${m}"]`); if (b) { b.setAttribute('aria-label', m + ' minutes'); b.textContent = m; b.className = 'sd-rim'; box.append(b); } }
 const dial = box.querySelector('.sd-dial'), line = box.querySelector('input'); let last = 0;
 function show() {
  const m = shownAs(minutes); box.style.setProperty('--a', m * 6 + 'deg'); box.classList.toggle('sd-two', m > 60); box.querySelector('b').textContent = m; const at = new Date(Date.now() + m * 60000).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  box.querySelector('small').textContent = 'min'; line.value = m; line.setAttribute('aria-valuetext', m + ' minutes, until ' + at); start.dataset.sleep = m; start.textContent = 'Stop at ' + at; if (last && last !== m) tick(); last = m;
 }
 const angle = e => { const r = dial.getBoundingClientRect(); return Math.atan2(e.clientX - r.left - r.width / 2, -(e.clientY - r.top - r.height / 2)); };
 dial.addEventListener('pointerdown', e => { if (e.button || !e.isPrimary) return; hold = { id: e.pointerId, a: angle(e) }; minutes = shownAs(minutes); try { dial.setPointerCapture(e.pointerId); } catch {} box.classList.add('sd-held'); });
 dial.addEventListener('pointermove', e => { if (!hold || e.pointerId !== hold.id) return; const a = angle(e); minutes = turned(minutes, between(hold.a, a)); hold.a = a; show(); });
 for (const n of ['pointerup', 'pointercancel']) dial.addEventListener(n, () => { hold = null; box.classList.remove('sd-held'); });
 line.addEventListener('input', () => { minutes = +line.value; show(); }); start.addEventListener('click', () => save('sleep-dial', shownAs(minutes)));
 new MutationObserver(() => { if (dialog.open) { last = 0; show(); } }).observe(dialog, { attributes: true, attributeFilter: ['open'] }); show();
})(typeof window === 'undefined' ? globalThis : window);
