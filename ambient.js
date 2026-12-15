'use strict';
(() => {
  // Afterhours Ambient: the whole UI breathes with the music via CSS variables on :root.
  const KEY = 'afterhours:ambient';
  const root = document.documentElement;
  const reduce = window.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  const lsGet = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  const cur = () => { try { return typeof current !== 'undefined' ? current : null; } catch { return null; } };
  let on = lsGet(KEY, true) !== false;

  const style = document.createElement('style');
  style.textContent = `
:root{--sonic-hue:90;--sonic-energy:0;--sonic-beat:0;--sonic-bass:0}
html.sonic-on #nowArt .art,html.sonic-on #miniArt .art{
  box-shadow:0 0 calc(14px + 44px*var(--sonic-beat)) calc(2px*var(--sonic-beat)) hsl(var(--sonic-hue) 80% 60% / calc(.10 + .38*var(--sonic-beat)*(.4 + .6*var(--sonic-energy))));
  transform:scale(calc(1 + .028*var(--sonic-beat)*var(--sonic-energy) + .01*var(--sonic-bass)))}
html.sonic-on #play{box-shadow:0 0 0 calc(2px + 9px*var(--sonic-beat)) hsl(var(--sonic-hue) 80% 65% / calc(.32*var(--sonic-beat)))}
html.sonic-on .main{background-image:radial-gradient(900px 520px at 50% -8%,hsl(var(--sonic-hue) 70% 52% / calc(.035 + .09*var(--sonic-energy))),transparent 70%),radial-gradient(700px 420px at 100% 100%,hsl(calc(var(--sonic-hue) + 40) 70% 50% / calc(.02 + .05*var(--sonic-bass))),transparent 70%)}
html.sonic-on.sonic-calm #nowArt .art,html.sonic-on.sonic-calm #miniArt .art{transform:none}
html.sonic-on.sonic-calm #play{box-shadow:none}`;
  document.head.appendChild(style);

  const set = (k, v) => root.style.setProperty(k, v);
  let hueNow = null, lastSet = { e: -1, b: -1, s: -1 }, accentOn = false, running = false, lastTs = 0, lastHueKey = null, lastHueApplied = -1;

  function applyOff() {
    root.classList.remove('sonic-on');
    ['--sonic-energy', '--sonic-beat', '--sonic-bass', '--accent'].forEach(p => root.style.removeProperty(p));
    accentOn = false; lastSet = { e: -1, b: -1, s: -1 }; lastHueApplied = -1;
  }

  function tick(ts) {
    running = false;
    if (!on || document.hidden) { return; }
    const S = window.AfterhoursSonic, a = document.getElementById('audio'), t = cur();
    if (!S || !t) { if (accentOn) applyOff(); return; }
    if (ts - lastTs < 32) { running = true; requestAnimationFrame(tick); return; }
    const dt = Math.min(0.2, (ts - lastTs) / 1000 || 0.033); lastTs = ts;
    const f = S.frame(), calm = reduce.matches;
    root.classList.add('sonic-on'); root.classList.toggle('sonic-calm', calm);
    // hue: eased along the shortest arc over ~1.5s
    const target = S.hue(t);
    if (hueNow == null) hueNow = target;
    let d = ((target - hueNow + 540) % 360) - 180;
    hueNow = (hueNow + d * (1 - Math.exp(-dt / 0.5)) + 360) % 360;
    if (Math.abs(d) < 0.3) hueNow = target;
    const hr = Math.round(hueNow * 10) / 10;
    if (hr !== lastHueApplied) { set('--sonic-hue', hr); set('--accent', `hsl(${hr} 78% 72%)`); lastHueApplied = hr; accentOn = true; }
    const q = v => Math.round(v * 100) / 100;
    const e = q(calm ? f.energy * 0.5 : f.energy), b = calm ? 0 : q(f.beatPulse), s = calm ? 0 : q(f.bass);
    if (e !== lastSet.e) { set('--sonic-energy', e); lastSet.e = e; }
    if (b !== lastSet.b) { set('--sonic-beat', b); lastSet.b = b; }
    if (s !== lastSet.s) { set('--sonic-bass', s); lastSet.s = s; }
    const settled = a.paused && f.energy < 0.004 && f.beatPulse < 0.004 && hueNow === target;
    if (!settled) { running = true; requestAnimationFrame(tick); }
  }
  const wake = () => { if (on && !running && !document.hidden) { running = true; requestAnimationFrame(tick); } };

  function setEnabled(v) {
    on = !!v; lsSet(KEY, on);
    const cb = document.getElementById('ambientToggle'); if (cb) cb.checked = on;
    if (on) wake(); else applyOff();
  }

  function injectToggle() {
    const anchor = document.getElementById('sonicLiveRow') || document.getElementById('autoNext')?.closest('label');
    if (!anchor || document.getElementById('ambientRow')) return;
    const row = document.createElement('div'); row.id = 'ambientRow'; row.style.cssText = 'margin:10px 0';
    row.innerHTML = '<label><input type="checkbox" id="ambientToggle"> Ambient colour from music</label>';
    anchor.insertAdjacentElement('afterend', row);
    const cb = row.querySelector('input'); cb.checked = on; cb.onchange = () => setEnabled(cb.checked);
  }

  function init() {
    injectToggle();
    const a = document.getElementById('audio');
    ['play', 'playing', 'pause', 'loadstart', 'ended'].forEach(ev => a && a.addEventListener(ev, wake));
    document.addEventListener('visibilitychange', wake);
    const S = window.AfterhoursSonic; S && S.on && S.on('features', wake);
    reduce.addEventListener && reduce.addEventListener('change', wake);
    setInterval(() => { const k = cur()?.id; if (k !== lastHueKey) { lastHueKey = k; wake(); } }, 500);
    wake();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();

  window.AfterhoursAmbient = { enabled: () => on, setEnabled };
})();
