'use strict';
// diag.js — playback settings, offline saving and the diagnostics page (Claude-owned). Every figure is measured on this
// device by vault.js, playback.js and prefetch.js; anything not measured yet shows as “–”.
(() => {
  if (window.AfterhoursDiag) return;
  const W = window, D = document, $d = id => D.getElementById(id), P = () => W.AfterhoursPlayback, F = () => W.AfterhoursPrefetch, V = () => W.AfterhoursVault;
  const E = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const mb = b => (b > 1073741824 ? (b / 1073741824).toFixed(1) + ' GB' : (b / 1048576).toFixed(b < 10485760 ? 1 : 0) + ' MB'), ms = v => (v == null ? '–' : v < 1000 ? Math.round(v) + ' ms' : (v / 1000).toFixed(2) + ' s'), pc = (a, b) => (b ? Math.round(a / b * 100) + '%' : '–');
  const by = id => { try { return trackBy(id); } catch { return null; } }, say = m => { try { toast(m); } catch {} };
  const SRC = { memory: 'Memory', device: 'This device', started: 'Opening on device', library: 'Your cloud library', server: 'Server file', unavailable: 'Not available' };
  const css = D.createElement('style'); css.textContent = `
.dg-row{display:flex;justify-content:space-between;align-items:center;gap:12px;margin:10px 0;flex-wrap:wrap}.dg-row label{flex:1;min-width:150px}.dg-row input[type=range]{max-width:100%;min-height:44px}
.dg-modes{display:grid;gap:var(--s1,4px);margin:0 0 var(--s2,8px);border:0;padding:0;min-width:0}.dg-modes label{display:flex;align-items:flex-start;gap:var(--s3,12px);min-height:44px;padding:var(--s2,8px) var(--s3,12px);border:1px solid var(--edge,#ffffff17);border-radius:var(--r1,10px);background:var(--surface-1,#ffffff0a);text-align:left;cursor:pointer}
.dg-modes label:has(input:checked){border-color:var(--accent);background:var(--surface-2,#ffffff14)}#dgSettings .dg-modes input{flex:none;width:20px!important;height:20px;min-height:0;margin:1px 0 0;padding:0;accent-color:var(--accent)}.dg-modes span{flex:1;min-width:0}.dg-modes b{display:block;font-size:14px}.dg-modes small{display:block;margin-top:2px;font-size:12px;color:var(--ink-2,#b3bdb2)}.dg-note{color:var(--muted,#9a9d92);font-size:12px;margin:4px 0 10px}
#diagDialog{width:min(760px,calc(100vw - 24px));max-width:none;max-height:88dvh;overflow:auto}#diagDialog h3{margin:18px 0 8px;font-size:13px;letter-spacing:.04em}
.dg-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(148px,1fr));gap:8px}.dg-grid div{border:1px solid rgba(255,255,255,.1);border-radius:10px;padding:9px 11px;min-width:0}.dg-grid small{display:block;color:var(--muted,#9a9d92);font-size:11px}.dg-grid b{font-size:15px;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
.dg-table{width:100%;border-collapse:collapse;font-size:12px;font-variant-numeric:tabular-nums}.dg-table th,.dg-table td{text-align:left;padding:5px 8px 5px 0;border-bottom:1px solid rgba(255,255,255,.08)}.dg-log{font:11px/1.5 ui-monospace,Menlo,monospace;max-height:190px;overflow:auto;white-space:pre-wrap;overflow-wrap:anywhere;border:1px solid rgba(255,255,255,.1);border-radius:10px;padding:8px}
.dg-acts{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}.dg-acts button,.dg-row button{min-height:44px;border:1px solid rgba(255,255,255,.18);border-radius:12px;padding:0 14px}`; D.head.append(css);

  // ---------- figures ----------
  function snapshot() { return { at: new Date().toISOString(), session: P().session(), metrics: P().metrics(), cache: V().stats(), prefetch: F().state(), offline: F().offline().length, online: navigator.onLine }; }
  const chosenBytes = c => Math.max(0, c.pinned - (W.AfterhoursHabit?.bytes() || 0)); // vault.js pins both kinds
  const card = (k, v) => '<div><small>' + E(k) + '</small><b>' + E(v) + '</b></div>';
  function body() {
    const s = snapshot(), m = s.metrics, c = s.cache, f = s.prefetch, n = s.session, t = n && by(n.id), ahead = c.prefetched;
    const line = (name, x) => '<tr><td>' + E(name) + '</td><td>' + x.n + '</td><td>' + ms(x.p50) + '</td><td>' + ms(x.p95) + '</td><td>' + ms(x.p99) + '</td></tr>';
    return '<h3>Now</h3><div class="dg-grid">' + card('Song', t?.title || 'Nothing playing') + card('Source', n ? SRC[n.source] || n.source : '–') + card('Time to first audio', ms(n?.ms)) + card('Buffered ahead', n ? Math.round(n.buffered) + ' s' : '–') + card('Next song', f.nextReady ? 'Ready in memory' : 'Not in memory') + card('Connection', s.online ? (f.metered ? 'Online, saving data' : 'Online') : 'Offline') + '</div>'
      + '<h3>Start times on this device</h3><table class="dg-table"><thead><tr><th>From</th><th>Plays</th><th>p50</th><th>p95</th><th>p99</th></tr></thead><tbody>' + line('All', m.starts) + Object.entries(m.bySource).map(([k, x]) => line(SRC[k] || k, x)).join('') + line('Gap between songs', m.gaps) + '</tbody></table>'
      + '<h3>Reliability</h3><div class="dg-grid">' + card('Pauses to buffer', m.rebuffers + (m.rebuffers ? ' · ' + ms(m.rebufferMs) : '')) + card('Failed plays', m.failures) + card('Download retries', c.retries) + card('Failed downloads', c.failures) + card('Damaged cache repaired', c.corrupt) + card('Jumped back by itself', W.AfterhoursPlaylog ? (n => n ? n + (n === 1 ? ' time' : ' times') : 'Never')(W.AfterhoursPlaylog.rewinds().length) : '–') + '</div>'
      + '<h3>Cache</h3><div class="dg-grid">' + card('Hit ratio (this visit)', pc(c.hits, c.hits + c.misses)) + card('Stored, encrypted', mb(c.bytes - c.pinned) + ' of ' + mb(c.max)) + card('Offline songs', s.offline + ' · ' + mb(chosenBytes(c))) + card('Kept by habit', mb(W.AfterhoursHabit?.bytes() || 0)) + card('Songs in memory', c.held) + card('Evicted this visit', c.evicted) + '</div>'
      + '<h3>Downloads this visit</h3><div class="dg-grid">' + card('Received', mb(c.netBytes)) + card('Average speed', c.netMs ? (c.netBytes * 8 / c.netMs / 1000).toFixed(1) + ' Mbit/s' : '–') + card('Active now', c.active.length) + card('Duplicate requests avoided', c.shared) + card('Fetched ahead', mb(ahead)) + card('Fetched ahead, wasted', mb(c.prefetchWasted) + (ahead ? ' · ' + pc(c.prefetchWasted, ahead + c.prefetchWasted) : '')) + '</div>'
      + '<h3>Prefetch queue</h3>' + (f.active || f.waiting.length ? '<table class="dg-table"><tbody>' + [f.active, ...f.waiting].filter(Boolean).slice(0, 12).map((x, i) => '<tr><td>' + E(x.priority) + '</td><td>' + E(x.title) + '</td><td>' + (x.opening ? 'opening' : 'part ' + x.part + ' of ' + x.of) + '</td><td>' + (f.active && !i ? 'downloading' : 'waiting') + '</td></tr>').join('') + '</tbody></table>' : '<p class="dg-note">Nothing waiting.</p>')
      + '<h3>Event log</h3><div class="dg-log">' + (P().log().slice(-60).reverse().map(x => { const { at, cid, event, ...r } = x; return E(at.slice(11, 23) + '  ' + (cid || '-') + '  ' + event + (Object.keys(r).length ? '  ' + JSON.stringify(r) : '')); }).join('\n') || 'No events yet.') + '</div>';
  }
  let timer = 0;
  function dialog() {
    let d = $d('diagDialog'); if (d) return d; d = D.createElement('dialog'); d.className = 'modal'; d.id = 'diagDialog'; d.setAttribute('aria-label', 'Playback diagnostics');
    d.innerHTML = '<button class="close" type="button" aria-label="Close">✕</button><h2>Playback diagnostics</h2><div id="diagBody"></div><div class="dg-acts"><button type="button" data-dg="copy">Copy report</button><button type="button" data-dg="reset">Reset measurements</button></div><p class="dg-note">The report has timings and song ids, no titles or keys. It stays on this device unless you share it.</p>';
    D.body.append(d); d.addEventListener('close', () => clearInterval(timer));
    d.addEventListener('click', async e => {
      if (e.target.closest('.close')) return d.close(); const b = e.target.closest('[data-dg]')?.dataset.dg;
      if (b === 'reset') { P().resetMetrics(); W.AfterhoursPlaylog?.clear(); W.AfterhoursWeek?.clear(); paint(); }
      if (b === 'copy') { const s = snapshot(); s.prefetch.waiting.forEach(x => delete x.title); if (s.prefetch.active) delete s.prefetch.active.title; try { await navigator.clipboard.writeText(JSON.stringify({ ...s, log: P().log(), rewinds: W.AfterhoursPlaylog?.rewinds(), player: W.AfterhoursPlaylog?.log().slice(-200) }, null, 1)); say('Report copied'); } catch { say('Could not copy the report'); } }
    }); return d;
  }
  function paint() { const b = $d('diagBody'); if (!b || b.matches(':hover') && getSelection()?.toString()) return; const y = b.querySelector('.dg-log')?.scrollTop || 0; b.innerHTML = body(); const l = b.querySelector('.dg-log'); if (l) l.scrollTop = y; }
  function open() { const d = dialog(); paint(); if (!d.open) d.showModal(); clearInterval(timer); timer = setInterval(paint, 1000); }

  // ---------- settings ----------
  // What each choice in prefetch.js (MODES) really fetches.
  const MODES = [['off', 'Only this song', 'Least data. The next song may take a moment to start.'], ['saver', 'Data saver', 'Also the next song and the start of the two after it.'],
    ['auto', 'Balanced', 'The next songs get ready. Saves more by itself when the browser says the connection is metered.'], ['max', 'Most', 'Whole next songs and the start of songs you may pick. Uses the most data.']];
  function section() {
    const s = $d('settings'); if (!s || $d('dgSettings')) return; const at = $d('perfHealthRow') || [...s.querySelectorAll('h3')].find(h => /Remembered device/.test(h.textContent)), w = D.createElement('div'); w.id = 'dgSettings';
    w.innerHTML = '<h3>Playback and storage</h3>' + (P().supportsCrossfade ? '<div class="dg-row"><label for="dgFade">Crossfade <b id="dgFadeV"></b></label><input id="dgFade" type="range" min="0" max="12" step="1"></div><p class="dg-note">At 0, songs follow each other without a gap. Songs in a row from the same album are never blended.</p><label><input id="dgSmartFade" type="checkbox"> Smart transitions</label><p class="dg-note">Uses measured BPM, compatible keys and energy to choose a blend (up to the slider limit, or 6 s when off). Unknown or incompatible pairs stay gapless. Does not beat-sync or change track speed.</p>' : '')
      + '<h3 id="dgModeH">Data use while you listen</h3><fieldset class="dg-modes" id="dgMode" role="radiogroup" aria-labelledby="dgModeH">' + MODES.map(([v, n, d]) => '<label><input type="radio" name="dgMode" value="' + v + '" aria-label="' + n + '"><span><b>' + n + '</b><small>' + d + '</small></span></label>').join('') + '</fieldset><p id="dgData" class="dg-note"></p>'
      + '<div class="dg-row"><span id="dgStore" class="dg-note"></span></div><p id="dgKeep" class="dg-note"></p><div class="dg-acts"><button type="button" id="dgOpen">Diagnostics</button><button type="button" id="dgClear">Clear cache</button><button type="button" id="dgUnpin">Remove offline songs</button></div><hr>';
    at ? s.insertBefore(w, at) : s.append(w);
    const r = $d('dgFade'); if (r) { const show = () => { $d('dgFadeV').textContent = +r.value ? r.value + ' s' : 'Off'; }; r.value = P().crossfade(); show(); r.oninput = show; r.onchange = () => { P().setCrossfade(r.value); show(); }; }
    const smart = $d('dgSmartFade'); if (smart) { smart.checked = P().smartTransitions(); smart.onchange = () => { smart.checked = P().setSmartTransitions(smart.checked); }; }
    const pick = w.querySelector('#dgMode input[value="' + F().mode() + '"]'); if (pick) pick.checked = true; $d('dgMode').onchange = e => { F().setMode(e.target.value); dispatchEvent(new Event('afterhours:habit')); }; $d('dgOpen').onclick = () => { s.close(); open(); };
    $d('dgClear').onclick = async () => { await V().clearCache(true); F().replan(); store(); say('Cache cleared. Offline songs were kept.'); }; $d('dgUnpin').onclick = () => { W.AfterhoursOfflineLists?.clear(); F().clearOffline(); store(); say('Offline songs removed'); };
    new MutationObserver(() => { if (s.open) store(); }).observe(s, { attributes: true, attributeFilter: ['open'] }); store();
  }
  function store() { const e = $d('dgStore'); if (!e || !V()?.stats) return; const c = V().stats(), n = F().offline().length; $d('dgData').textContent = 'Downloaded since you opened the app: ' + mb(c.netBytes) + '.'; e.textContent = mb(c.bytes - c.pinned) + ' of ' + mb(c.max) + ' cache used' + (n ? ' · ' + n + (n === 1 ? ' song' : ' songs') + ' kept offline (' + mb(chosenBytes(c)) + ')' : '') + '. Everything is stored encrypted.'; $d('dgUnpin').hidden = !n; keep(); }
  // Will the browser throw stored data away by itself? It decides; prefetch.js has asked. Say what it answered.
  async function keep() {
    const e = $d('dgKeep'), st = navigator.storage; if (!e || !st?.persisted) return;
    try {
      const [safe, u] = await Promise.all([st.persisted(), st.estimate?.()]), home = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
      e.textContent = (safe ? 'Protected: this browser will not remove Afterhours data by itself.' : 'Not protected: this browser may remove Afterhours data when space is short or after weeks without use. ' + (home ? 'Opening the app often helps.' : 'Adding Afterhours to the Home Screen helps.')) + (u?.usage ? ' In use altogether: ' + mb(u.usage) + '.' : '');
    } catch { e.textContent = ''; }
  }

  // ---------- offline, as a secondary action in the song sheet and on list pages ----------
  const label = t => ({ none: '⤓ Keep offline', saving: '⤓ Saving… tap to cancel', saved: '✓ Offline. Remove' }[F().offlineState(t)]);
  function sheet() {
    const box = $d('cxSheetActions'); let t = null; try { t = chosen; } catch {} if (!box || !t?.vault) return; let b = box.querySelector('[data-dg-off]');
    if (!b) { b = D.createElement('button'); b.type = 'button'; b.dataset.dgOff = '1'; box.append(b); b.onclick = e => { e.stopPropagation(); let x = null; try { x = chosen; } catch {} if (!x) return; F().offlineState(x) === 'none' ? F().saveOffline([x.id]) : (F().removeOffline([x.id]), say('Removed from offline songs')); sheet(); }; }
    const l = label(t); if (b.textContent !== l) b.textContent = l;
  }
  function start() {
    if (!P() || !F()) return; section(); const d = $d('trackDialog'); if (d) new MutationObserver(sheet).observe(d, { childList: true, subtree: true }); addEventListener('afterhours:offline', () => { sheet(); store(); });
    // Keyboard: ←/→ seek 5 s, Shift+←/→ change song, M mutes. Space is in connect.js.
    D.addEventListener('keydown', e => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || !['ArrowLeft', 'ArrowRight', 'm', 'M'].includes(e.key)) return;
      if (e.target.closest?.('input,textarea,select,button,a,[contenteditable="true"],[role="button"],[role="slider"],[role="tab"],dialog[open]') || D.querySelector('dialog[open]') || D.documentElement.classList.contains('hub-overlay-open')) return;
      const a = $d('audio'), k = e.key === 'ArrowRight' ? 1 : -1; if (!a.currentSrc) return; e.preventDefault();
      if (/^m$/i.test(e.key)) { a.muted = !a.muted; say(a.muted ? 'Muted' : 'Sound on'); } else if (e.shiftKey) k > 0 ? next() : previous(); else AfterhoursPlayer.seek(Math.min((a.duration || 1e9) - .5, a.currentTime + 5 * k));
    });
  }
  D.readyState === 'loading' ? D.addEventListener('DOMContentLoaded', start) : setTimeout(start, 0);
  W.AfterhoursDiag = Object.freeze({ open, snapshot });
})();
