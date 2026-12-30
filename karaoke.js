'use strict';
// Karaoke (Claude-owned): plays the song on with every voice taken out, over the word-by-word lyrics page.
// karaoke-model.js (a trained network, in a worker) makes a copy of the song without voices, in memory, and the player moves to it at the
// same place. The part you are listening to is done first, so the copy starts after a few seconds and is replaced by the whole one later.
// The next song is made ahead and starts without voices (ready(), asked by playTrack).
// iOS and browsers without WebGPU get the basic filter in karaoke-dsp.js, which only turns down what is in the middle of the stereo picture:
// live in Sonic's Web Audio chain on computers and Android, as a copy on iPhone (Web Audio goes silent there when the phone locks).
// Nothing is uploaded or saved. Karaoke stays on from song to song and is off again when the app is opened anew.
(() => {
 const W = window, $ = id => document.getElementById(id), a = $('audio'); if (!a) return;
 const IOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
 const KEY = 'afterhours:karaoke-guide', LONGEST = 12 * 60, S = () => W.AfterhoursSonic, V = () => W.AfterhoursVault, cur = () => (typeof current !== 'undefined' ? current : null);
 let on = false, state = 'off', turn = 0, guide = 0; // guide: how much of the singer stays, 0 to 1
 try { guide = Math.max(0, Math.min(1, +localStorage.getItem(KEY) || 0)); } catch {}
 const TEXT = { off: '', working: 'Taking the vocals out…', on: 'Vocals removed', basic: IOS ? 'Stereo filter active. Some vocals may remain.' : 'Basic filter: this browser can’t run the full vocal remover, so some of the voice stays and some of the music drops', mono: 'Mono recording: this browser can’t separate the vocals, so it plays as it is', long: 'Too large for karaoke on this device: playing as it is', failed: 'Couldn’t remove the vocals from this song', unsupported: 'Karaoke isn’t available in this browser' };
 let detail = ''; const set = (s, d = '') => { state = s; detail = d; paint(); };
 // Can this browser run the network? Asked once. null: not known yet.
 let full = null, asked = null; const able = () => asked ||= (async () => { try { full = !IOS && !!await navigator.gpu?.requestAdapter(); } catch { full = false; } return full; })();
 const copying = () => IOS || full;

 // ---------- live ----------
 let node = null, module = null;
 async function liveOn(my) {
  const g = S()?.graph?.(true); if (!g?.ctx.audioWorklet || !S().setVocal) return set('unsupported');
  set('working');
  try { await (module ||= g.ctx.audioWorklet.addModule('karaoke-dsp.js')); } catch { module = null; if (my === turn) set('failed'); return; }
  if (my !== turn) return;
  node = new AudioWorkletNode(g.ctx, 'afterhours-karaoke', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2], channelCount: 2, channelCountMode: 'explicit', processorOptions: { amount: 1 - guide } });
  node.port.onmessage = e => { if (on && 'mono' in e.data) set(e.data.mono ? 'mono' : 'basic'); };
  node.onprocessorerror = () => { liveOff(); if (on) set('failed'); };
  S().setVocal(node); set('basic');
 }
 function liveOff() { if (!node) return; S().setVocal(null); node.port.postMessage({ stop: true }); node = null; }

 // ---------- in memory ----------
 // WebKit may terminate the page under memory pressure before a GPU error can be caught.
 // Serialize non-cancellable decodes and release the worker immediately on skip or stop.
 let pending = Promise.resolve(), cancelCut = null, url = null, served = false;
 const onCopy = () => { const s = a.currentSrc || a.src; return !!s && (s === url || served && s === objectURL); }; // our swap, or the copy playTrack started with
 // The player moves to another copy of the song it is on, at the same place. background.js does it on iPhone.
 function use(blob) {
  if (W.AfterhoursBackground?.use) { url = W.AfterhoursBackground.use(blob); return; }
  const old = url; url = W.AfterhoursPlayback.swap(blob);
  if (old) setTimeout(() => URL.revokeObjectURL(old), 15000); // the gapless player may still be ending on it
 }
 const original = async t => t.vault ? V().holdBlob(t.vault) : t.blob || (await fetch(t.src)).blob();
 function cut(L, R, rate) {
  return new Promise((resolve, reject) => {
   const worker = new Worker('karaoke-dsp.js');
   const finish = (error, wav) => {
    worker.terminate();
    if (cancelCut === cancel) cancelCut = null;
    if (error) reject(error);
    else resolve(wav && new Blob([wav], { type: 'audio/wav' }));
   };
   const cancel = cancelCut = () => finish(Error('cancelled'));
   worker.onmessage = ({ data }) => finish(data.error, data.wav);
   worker.onerror = worker.onmessageerror = () => finish(Error('karaoke worker'));
   try { worker.postMessage({ id: 1, L, R, rate }, [L.buffer, R.buffer]); } catch (e) { finish(e); }
  });
 }
 async function copy(t, same) {
  if (!same()) return;
  const blob = await original(t);
  if (!same()) return;
  if (!blob) throw Error('no audio');
  if (blob.size > 48 * 1024 * 1024) throw RangeError('size');
  const bytes = await blob.arrayBuffer();
  if (!same()) return;
  let b = await new OfflineAudioContext(2, 1, 24000).decodeAudioData(bytes);
  if (!same() || b.numberOfChannels < 2) return null;
  if (b.duration > LONGEST) throw RangeError('duration');
  const L = b.getChannelData(0).slice(), R = b.getChannelData(1).slice(), rate = b.sampleRate;
  b = null;
  return cut(L, R, rate);
 }

 // ---------- the network ----------
 let net = null, rest = 0, tries = 0; const made = new Map(); // song id -> { wav, whole }; wav is the copy at the present guide level
 function engine() {
  clearTimeout(rest); if (net) return net; const w = net = new Worker('karaoke-model.js'); made.clear(); w.postMessage({ guide });
  w.onmessage = ({ data: d }) => {
   if (net !== w) return; const t = cur(), now = d.id && t?.id === d.id;
   if ('error' in d) return broken();
   if ('loading' in d) { if (on && state === 'working') set('working', 'Getting the vocal remover, first time only… ' + Math.round(d.loading * 100) + '%'); return; }
   if ('done' in d) { const m = made.get(d.id); if (m) m.done = d.done; if (on && now) { point(); if (!m?.wav) set('working', 'Taking the vocals out… ' + Math.round(d.done * 100) + '%'); } return; }
   const m = made.get(d.id); if (!m) return; tries = 0; m.wav = new Blob([d.wav], { type: 'audio/wav' }); m.whole = d.whole;
   if (on && now && !skipping()) { use(m.wav); set('on'); } if (d.whole) ahead();
  };
  w.onerror = e => { e.preventDefault?.(); if (net === w) broken(); }; return w;
 }
 const close = () => { net?.terminate(); net = null; made.clear(); };
 // The graphics chip can be taken away (a locked phone, a sleeping computer): once more from the start, then say so.
 function broken() { close(); if (!on) return; if (tries++ < 1 && !document.hidden) netOn(++turn); else set('failed'); }
 const point = () => { const t = cur(); if (net && t) net.postMessage({ want: t.id, at: a.currentTime }); };
 async function make(t) {
  if (made.has(t.id)) return; const m = { wav: null, whole: false, done: 0 }, w = engine(); made.set(t.id, m);
  for (const id of made.keys()) if (made.size > 2 && id !== t.id && id !== cur()?.id) { made.delete(id); w.postMessage({ drop: id }); } // this song and the next
  try {
   const blob = await original(t); if (!blob) throw Error('no audio');
   const b = await new OfflineAudioContext(2, 1, 44100).decodeAudioData(await blob.arrayBuffer()); if (net !== w || made.get(t.id) !== m) return;
   const L = b.getChannelData(0).slice(), R = b.numberOfChannels > 1 ? b.getChannelData(1).slice() : L.slice(); w.postMessage({ id: t.id, L, R }, [L.buffer, R.buffer]);
  } catch (e) { if (made.get(t.id) === m) made.delete(t.id); throw e; }
 }
 async function netOn(my) {
  const t = cur(); if (!t) return set('working'); if (long(t)) { set('long'); return ahead(); }
  const m = made.get(t.id); if (onCopy()) { set('on'); point(); return ahead(); }
  if (m?.wav) { point(); if (skipping()) return; use(m.wav); set('on'); return ahead(); }
  set('working'); engine(); point(); try { await make(t); point(); } catch { if (my === turn && cur()?.id === t.id) set('failed'); }
 }
 function ahead() { // only now, so the song you hear comes first
  const t = cur(); if (!on || !t || made.has(t.id) && !made.get(t.id).whole) return; let n = null; try { n = upcoming(1)[0]; } catch {}
  if (n?.vault && n.id !== t.id && !long(n)) make(n).catch(() => {});
 }
 // playTrack asks before every song: the finished copy to start with, or null for the song itself.
 function ready(t, plain) { const m = !plain && on && full && made.get(t?.id); served = !!m?.whole; return served ? m.wav : null; }
 const long = t => (t.duration || a.duration || 0) > LONGEST;
 const skipping = () => !!W.AfterhoursSkip?.loading?.(); // on the lock screen the silent clip plays while the next song loads: the old one is still “current”
 async function memoryOn(my) {
  cancelCut?.();
  const t = cur(); busy = t?.id;
  if (!t) return set('working');
  if (onCopy()) return set('basic');
  if (long(t)) return set('long');
  set('working');
  const same = () => my === turn && cur()?.id === t.id;
  const task = pending.then(() => copy(t, same));
  pending = task.then(() => {}, () => {});
  try {
   const b = await task;
   if (!same()) return;
   if (skipping()) { busy = null; return; }
   if (b && !onCopy()) use(b);
   set(b ? 'basic' : 'mono');
  } catch (e) {
   if (same()) set(e instanceof RangeError ? 'long' : 'failed');
  }
 }
 async function memoryOff() {
  cancelCut?.(); busy = null; clearTimeout(rest); rest = setTimeout(close, 60000); const t = cur(), my = turn; if (!t || !onCopy()) return;
  try { const b = await original(t); if (b && my === turn && cur()?.id === t.id && onCopy()) { use(b); served = false; plain = url; url = null; } } catch { toast('Couldn’t bring the vocals back. Play the song again.'); }
 }

 function setOn(v) {
  v = !!v; if (v === on) return on; on = v; const my = ++turn;
  if (on) { set('working'); able().then(yes => { if (my !== turn) return; if (yes) { tries = 0; netOn(my); } else if (!IOS) liveOn(my); else if (W.AfterhoursBackground?.use) memoryOn(my); else set('unsupported'); }); }
  else { set('off'); if (copying()) memoryOff(); else liveOff(); }
  return on;
 }
 function setGuide(v) { guide = Math.max(0, Math.min(1, +v || 0)); try { localStorage.setItem(KEY, guide); } catch {} node?.port.postMessage({ amount: 1 - guide }); paint();
  if (net) { net.postMessage({ guide }); clearTimeout(mixing); mixing = setTimeout(() => { for (const [id, m] of made) if (m.wav) net?.postMessage({ blend: id }); }, 250); } }
 let mixing = 0, plain = null;
 // Another song: judge it afresh. The copy's own start is not another song.
 a.addEventListener('loadedmetadata', () => { if (!on || !node) return; node.port.postMessage({ song: true }); if (state === 'mono') set('basic'); });
 a.addEventListener('loadstart', () => { if (!IOS && url && (a.currentSrc || a.src) !== url) { const old = url; url = null; setTimeout(() => URL.revokeObjectURL(old), 15000); } if (plain && (a.currentSrc || a.src) !== plain) { if (!IOS) URL.revokeObjectURL(plain); plain = null; } });
 a.addEventListener('seeking', () => { if (on && full) point(); });
 // Browsers stop graphics work for a page that is not on screen (a locked phone, a tab behind another): go on when it is back.
 document.addEventListener('visibilitychange', () => { if (document.hidden || !on || !full || state !== 'failed') return; tries = 0; netOn(++turn); });
 a.addEventListener('playing', () => { if (on && full) { const t = cur(); if (t && !skipping() && (!onCopy() || heard !== t.id) && !(made.has(t.id) && !made.get(t.id).wav)) { heard = t.id; netOn(++turn); } return; }
  if (on && IOS && !onCopy() && !skipping() && cur() && !(state === 'working' && busy === cur().id)) { busy = cur().id; memoryOn(++turn); } });
 let busy = null, heard = null;

 // ---------- screen ----------
 const css = '.kara-side{margin-left:auto;margin-right:6px}@media(max-width:720px){.kara-side{display:none!important}}.kara-btn{min-width:42px;height:42px;padding:0 14px;margin-right:8px;border-radius:999px;border:1px solid #ffffff24;background:#ffffff0d;color:inherit;font:inherit;font-weight:700;cursor:pointer;white-space:nowrap}.kara-btn[aria-pressed=true],[data-karaoke][aria-pressed=true]{background:var(--accent,#c3ef87)!important;border-color:var(--accent,#c3ef87)!important;color:#111412!important}'
  + '.lyr-head .kara-btn{margin-right:-4px}.kara-bar{position:relative;z-index:1;display:flex;align-items:center;gap:8px 18px;flex-wrap:wrap;padding:0 22px 10px;font-size:13px;color:var(--muted,#9da9a0)}.kara-bar[hidden],.kara-bar label[hidden]{display:none}.kara-bar label{display:flex;align-items:center;gap:10px;min-height:44px}.kara-bar input{width:130px;accent-color:var(--accent,#c3ef87)}'
  + '.lyr-page.kara .lyr-meta:before{content:"KARAOKE"}@media(max-width:760px){.lyr-head .kara-btn{min-width:44px;height:44px;padding:0}.lyr-head .kara-btn span{display:none}}';
 let bar = null;
 function mount() {
  if (!$('kara-css')) { const s = document.createElement('style'); s.id = 'kara-css'; s.textContent = css; document.head.append(s); }
  // On a computer the row above is hidden: the button sits beside Visualize in the side panel.
  const header = document.querySelector('#right .right-title');
  if (header && !header.querySelector('.kara-direct')) {
   const shortcut = document.createElement('button');
   shortcut.type = 'button'; shortcut.className = 'kara-direct'; shortcut.dataset.karaoke = '';
   shortcut.textContent = 'Karaoke'; shortcut.setAttribute('aria-label', 'Karaoke: remove the vocals');
   header.append(shortcut); paint();
  }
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
  bar.hidden = !on; const s = bar.querySelector('span'); const m = detail || TEXT[state]; if (s.textContent !== m) s.textContent = m;
  bar.querySelector('label').hidden = !(state === 'on' || state === 'basic' && !IOS); const r = bar.querySelector('input'); if (+r.value !== Math.round(guide * 100)) r.value = Math.round(guide * 100);
 }
 function toggle() { if (setOn(!on)) W.AfterhoursLyrics?.open(); }
 document.addEventListener('click', e => { const b = e.target.closest?.('[data-karaoke]'); if (!b) return; e.stopPropagation(); b.dataset.karaoke === 'here' ? setOn(!on) : toggle(); }, true);
 const start = () => { mount(); let due = 0; new MutationObserver(() => { due ||= requestAnimationFrame(() => { due = 0; mount(); }); }).observe(document.body, { childList: true, subtree: true });
  W.AfterhoursHub?.register({ id: 'karaoke', label: 'Karaoke', icon: '🎤', hint: 'Sing along without the vocals', order: 66, open: toggle }); };
 if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
 W.AfterhoursKaraoke = Object.freeze({ set: setOn, toggle, ready, guide: setGuide, state: () => ({ on, state, guide, full, copy: onCopy(), whole: !!made.get(cur()?.id)?.whole, next: (() => { try { return !!made.get(upcoming(1)[0]?.id)?.whole; } catch { return false; } })() }) });
})();
