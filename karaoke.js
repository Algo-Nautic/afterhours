'use strict';
// Karaoke (Claude-owned): plays the song on with the lead vocal taken out, over the word-by-word lyrics page.
// The sound work is in karaoke-dsp.js. Two ways in, one switch:
//  - computers and Android: live, as the first stop of Sonic's Web Audio chain (AfterhoursSonic.setVocal), ahead of the FX Rack;
//  - iPhone and iPad: Web Audio goes silent there when the phone locks, so a voice-free copy of the whole song is made in memory
//    and the player moves to it at the same place (AfterhoursBackground.use). The next song's copy is made ahead.
// Nothing is uploaded or saved. Karaoke stays on from song to song and is off again when the app is opened anew.
(() => {
 const W = window, $ = id => document.getElementById(id), a = $('audio'); if (!a) return;
 const IOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
 const KEY = 'afterhours:karaoke-guide', LONGEST = 12 * 60, S = () => W.AfterhoursSonic, V = () => W.AfterhoursVault, cur = () => (typeof current !== 'undefined' ? current : null);
 let on = false, state = 'off', turn = 0, guide = 0; // guide: how much of the singer stays, 0 to 1
 try { guide = Math.max(0, Math.min(1, +localStorage.getItem(KEY) || 0)); } catch {}
 const TEXT = { off: '', working: 'Taking the vocals out…', on: 'Vocals removed', mono: 'Mono recording: the vocals can’t be separated, so it plays as it is', long: 'Too long for karaoke on this device: playing as it is', failed: 'Couldn’t remove the vocals from this song', unsupported: 'Karaoke isn’t available in this browser' };
 const set = s => { state = s; paint(); };

 // ---------- live ----------
 let node = null, module = null;
 async function liveOn(my) {
  const g = S()?.graph?.(true); if (!g?.ctx.audioWorklet || !S().setVocal) return set('unsupported');
  set('working');
  try { await (module ||= g.ctx.audioWorklet.addModule('karaoke-dsp.js')); } catch { module = null; if (my === turn) set('failed'); return; }
  if (my !== turn) return;
  node = new AudioWorkletNode(g.ctx, 'afterhours-karaoke', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2], channelCount: 2, channelCountMode: 'explicit', processorOptions: { amount: 1 - guide } });
  node.port.onmessage = e => { if (on && 'mono' in e.data) set(e.data.mono ? 'mono' : 'on'); };
  node.onprocessorerror = () => { liveOff(); if (on) set('failed'); };
  S().setVocal(node); set('on');
 }
 function liveOff() { if (!node) return; S().setVocal(null); node.port.postMessage({ stop: true }); node = null; }

 // ---------- in memory ----------
 let worker = null, job = 0, url = null; const jobs = new Map(), copies = new Map(); // song id -> promise of the voice-free copy (null: mono)
 const onCopy = () => !!url && (a.currentSrc || a.src) === url;
 const original = async t => t.vault ? V().holdBlob(t.vault) : t.blob || (await fetch(t.src)).blob();
 function cut(L, R, rate) {
  if (!worker) { worker = new Worker('karaoke-dsp.js');
   worker.onmessage = ({ data: d }) => { const j = jobs.get(d.id); jobs.delete(d.id); d.error ? j?.no(Error(d.error)) : j?.ok(d.wav && new Blob([d.wav], { type: 'audio/wav' })); };
   worker.onerror = () => { worker.terminate(); worker = null; for (const j of jobs.values()) j.no(Error('karaoke worker')); jobs.clear(); }; }
  return new Promise((ok, no) => { const id = ++job; jobs.set(id, { ok, no }); worker.postMessage({ id, L, R, rate }, [L.buffer, R.buffer]); });
 }
 function copy(t) {
  let p = copies.get(t.id); if (p) return p;
  p = (async () => {
   const blob = await original(t); if (!blob) throw Error('no audio');
   let b = await new OfflineAudioContext(2, 1, 44100).decodeAudioData(await blob.arrayBuffer()); if (b.numberOfChannels < 2) return null;
   const L = b.getChannelData(0).slice(), R = b.getChannelData(1).slice(), rate = b.sampleRate; b = null; return cut(L, R, rate);
  })();
  copies.set(t.id, p); p.catch(() => { if (copies.get(t.id) === p) copies.delete(t.id); });
  while (copies.size > 2) copies.delete(copies.keys().next().value); // this song and the next
  return p;
 }
 const long = t => (t.duration || a.duration || 0) > LONGEST;
 const skipping = () => !!W.AfterhoursSkip?.loading?.(); // on the lock screen the silent clip plays while the next song loads: the old one is still “current”
 async function memoryOn(my) {
  const t = cur(); if (!t) return set('working'); if (onCopy()) return set('on'); if (long(t)) return set('long');
  set('working'); let b; const same = () => my === turn && cur()?.id === t.id;
  try { b = await copy(t); } catch { if (same()) set('failed'); return; }
  if (!same()) return; if (skipping()) { busy = null; return; }
  if (b && !onCopy()) url = W.AfterhoursBackground.use(b);
  set(b ? 'on' : 'mono');
  let n = null; try { n = upcoming(1)[0]; } catch {} // only now, so the song you hear comes first
  if (n?.vault && n.id !== t.id && !long(n)) copy(n).catch(() => {});
 }
 async function memoryOff() {
  copies.clear(); const t = cur(), my = turn; if (!t || !onCopy()) return;
  try { const b = await original(t); if (b && my === turn && cur()?.id === t.id && onCopy()) { W.AfterhoursBackground.use(b); url = null; } } catch { toast('Couldn’t bring the vocals back. Play the song again.'); }
 }

 function setOn(v) {
  v = !!v; if (v === on) return on; on = v; const my = ++turn;
  if (on) { if (!IOS) liveOn(my); else if (W.AfterhoursBackground?.use) memoryOn(my); else set('unsupported'); }
  else { set('off'); if (IOS) memoryOff(); else liveOff(); }
  return on;
 }
 function setGuide(v) { guide = Math.max(0, Math.min(1, +v || 0)); try { localStorage.setItem(KEY, guide); } catch {} node?.port.postMessage({ amount: 1 - guide }); paint(); }
 // Another song: judge it afresh. The copy's own start is not another song.
 a.addEventListener('loadedmetadata', () => { if (!on || IOS || !node) return; node.port.postMessage({ song: true }); if (state === 'mono') set('on'); });
 a.addEventListener('playing', () => { if (on && IOS && !onCopy() && !skipping() && cur() && !(state === 'working' && busy === cur().id)) { busy = cur().id; memoryOn(++turn); } });
 let busy = null;

 // ---------- screen ----------
 const css = '.kara-side{margin-left:auto;margin-right:6px}@media(max-width:720px){.kara-side{display:none!important}}.kara-btn{min-width:42px;height:42px;padding:0 14px;margin-right:8px;border-radius:999px;border:1px solid #ffffff24;background:#ffffff0d;color:inherit;font:inherit;font-weight:700;cursor:pointer;white-space:nowrap}.kara-btn[aria-pressed=true],[data-karaoke][aria-pressed=true]{background:var(--accent,#c3ef87)!important;border-color:var(--accent,#c3ef87)!important;color:#111412!important}'
  + '.lyr-head .kara-btn{margin-right:-4px}.kara-bar{position:relative;z-index:1;display:flex;align-items:center;gap:8px 18px;flex-wrap:wrap;padding:0 22px 10px;font-size:13px;color:var(--muted,#9da9a0)}.kara-bar[hidden],.kara-bar label[hidden]{display:none}.kara-bar label{display:flex;align-items:center;gap:10px;min-height:44px}.kara-bar input{width:130px;accent-color:var(--accent,#c3ef87)}'
  + '.lyr-page.kara .lyr-meta:before{content:"KARAOKE"}@media(max-width:760px){.lyr-head .kara-btn{min-width:44px;height:44px;padding:0}.lyr-head .kara-btn span{display:none}}';
 let bar = null;
 function mount() {
  if (!$('kara-css')) { const s = document.createElement('style'); s.id = 'kara-css'; s.textContent = css; document.head.append(s); }
  // On a computer the row above is hidden: the button sits beside Visualize in the side panel.
  const side = document.querySelector('.experience-now-head');
  if (side && !side.querySelector('[data-karaoke]')) { const b = document.createElement('button'); b.type = 'button'; b.className = 'kara-side'; b.dataset.karaoke = ''; b.setAttribute('aria-label', 'Karaoke: remove the vocals'); b.setAttribute('aria-pressed', 'false'); b.innerHTML = '<span aria-hidden="true">🎤</span> Karaoke'; side.lastElementChild.before(b); paint(); }
  const lyr = document.querySelector('.expanded-actions [data-cx="np-lyrics"]');
  if (lyr && !document.querySelector('.expanded-actions [data-karaoke]')) { lyr.insertAdjacentHTML('afterend', '<button type="button" data-karaoke aria-pressed="false"><span class="ah-ic" aria-hidden="true">🎤</span> <span class="ah-lb">Karaoke</span></button>'); paint(); }
  const page = $('lyricsPage');
  if (page && !page.querySelector('.kara-btn')) {
   page.querySelector('.lyr-close').insertAdjacentHTML('beforebegin', '<button type="button" class="kara-btn" data-karaoke="here" aria-label="Karaoke: remove the vocals" aria-pressed="false">🎤<span> Karaoke</span></button>');
   bar = document.createElement('div'); bar.className = 'kara-bar'; bar.hidden = true; bar.innerHTML = '<span role="status"></span><label>Singer <input type="range" min="0" max="100" step="5" aria-label="How much of the singer to keep"></label>';
   page.querySelector('.lyr-head').after(bar); bar.querySelector('input').oninput = e => setGuide(e.target.value / 100); paint();
  }
 }
 function paint() {
  document.querySelectorAll('[data-karaoke]').forEach(b => { const v = String(on); if (b.getAttribute('aria-pressed') !== v) b.setAttribute('aria-pressed', v); });
  $('lyricsPage')?.classList.toggle('kara', on); if (!bar) return;
  bar.hidden = !on; const s = bar.querySelector('span'); if (s.textContent !== TEXT[state]) s.textContent = TEXT[state];
  bar.querySelector('label').hidden = IOS || state !== 'on'; const r = bar.querySelector('input'); if (+r.value !== Math.round(guide * 100)) r.value = Math.round(guide * 100);
 }
 function toggle() { if (setOn(!on)) W.AfterhoursLyrics?.open(); }
 document.addEventListener('click', e => { const b = e.target.closest?.('[data-karaoke]'); if (!b) return; e.stopPropagation(); b.dataset.karaoke === 'here' ? setOn(!on) : toggle(); }, true);
 const start = () => { mount(); let due = 0; new MutationObserver(() => { due ||= requestAnimationFrame(() => { due = 0; mount(); }); }).observe(document.body, { childList: true, subtree: true });
  W.AfterhoursHub?.register({ id: 'karaoke', label: 'Karaoke', icon: '🎤', hint: 'Sing along without the vocals', order: 66, open: toggle }); };
 if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
 W.AfterhoursKaraoke = Object.freeze({ set: setOn, toggle, guide: setGuide, state: () => ({ on, state, guide, copy: onCopy() }) });
})();
