// Use the existing player for every output and seek, including indexed streaming seeks.
(() => {
  const $ = id => document.getElementById(id);
  const audio = $('audio'), ms = navigator.mediaSession;
  if (!audio) return;
  const silent = () => window.AfterhoursBackground?.state?.().silent;
  const ready = () => !silent() && Number.isFinite(audio.duration) && audio.duration > 0;
  let last = -Infinity;
  function report(force = true) {
    if (!ms || silent()) return;
    if (!force && performance.now() - last < 1000) return;
    last = performance.now();
    try {
      if (!ready()) {
        if (!audio.readyState) ms.setPositionState?.();
        return;
      }
      ms.playbackState = audio.paused || audio.ended ? 'paused' : 'playing';
      ms.setPositionState?.({
        duration: audio.duration, playbackRate: audio.playbackRate || 1,
        position: Math.min(audio.duration, Math.max(0, audio.currentTime))
      });
    } catch {} // Some browsers implement only a subset of Media Session.
  }
  function jump(seconds) {
    if (!ready() || !Number.isFinite(seconds)) return;
    const target = Math.max(0, Math.min(audio.duration, seconds));
    try {
      window.AfterhoursPlaylog?.asked?.(target);
      audio.currentTime = target;
      report();
    } catch {}
  }
  for (const event of ['loadedmetadata','durationchange','playing','pause','ratechange','seeked','ended','emptied'])
    audio.addEventListener(event, () => report());
  audio.addEventListener('timeupdate', () => report(false));
  window.addEventListener('pageshow', () => report());
  document.addEventListener('visibilitychange', () => report());
  let step = 10, skips = false;
  try {
    const prefs = JSON.parse(localStorage.getItem('afterhours:devices'));
    if ([5,10,15,30].includes(prefs?.step)) step = prefs.step;
    skips = prefs?.skips === true;
  } catch {}
  function bind() {
    const set = (name, handler) => { try { ms?.setActionHandler(name, handler); } catch {} };
    set('seekto', d => jump(d.seekTime));
    for (const direction of [-1,1]) {
      set(direction < 0 ? 'seekbackward' : 'seekforward', skips ? d => {
        const offset = Number.isFinite(d?.seekOffset) && d.seekOffset > 0 ? d.seekOffset : step;
        jump(audio.currentTime + direction * offset);
      } : null);
    }
  }
  window.AfterhoursDevices = Object.freeze({ bind, report });
  bind();
  // Preview the drag without starting a new stream request on every finger movement.
  const preview = document.createElement('output');
  preview.hidden = true;
  preview.style.cssText = 'position:fixed;pointer-events:none;z-index:9999;background:#111;color:#fff;padding:7px 13px;border-radius:16px;font:600 14px monospace;transform:translate(-50%,-100%);box-shadow:0 2px 12px #0006';
  document.body.append(preview);
  for (const slider of [$('seek'), $('expandedSeek')].filter(Boolean)) {
    slider.style.touchAction = 'none';
    let drag;
    const move = e => {
      if (!drag || e.pointerId !== drag.pointer) return;
      const r = slider.getBoundingClientRect();
      const fraction = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
      drag.at = fraction * drag.duration;
      slider.value = fraction * Number(slider.max);
      slider.style.setProperty('--progress', fraction * 100 + '%');
      const t = Math.floor(drag.at);
      preview.textContent = Math.floor(t / 60) + ':' + String(t % 60).padStart(2,'0');
      preview.style.left = Math.max(40, Math.min(innerWidth - 40, e.clientX)) + 'px';
      preview.style.top = Math.max(44, r.top - 5) + 'px';
      preview.hidden = false;
    };
    slider.addEventListener('pointerdown', e => {
      if (!ready() || e.button !== 0 || !e.isPrimary || !slider.setPointerCapture) return;
      slider.setPointerCapture(e.pointerId);
      e.preventDefault();
      drag = {pointer:e.pointerId, duration:audio.duration, source:audio.currentSrc};
      move(e);
    });
    slider.addEventListener('pointermove', move);
    const cancel = () => {
      if (!drag) return;
      drag = null;
      preview.hidden = true;
      if (slider.id === "seek" && window.AfterhoursPocket) slider.style.removeProperty("--progress");
      if (ready()) {
        slider.value = audio.currentTime / audio.duration * Number(slider.max);
        if (!window.AfterhoursPocket) slider.style.setProperty('--progress', audio.currentTime / audio.duration * 100 + '%');
      }
    };
    slider.addEventListener('pointerup', e => {
      if (!drag || e.pointerId !== drag.pointer) return;
      move(e);
      if (drag.source === audio.currentSrc) jump(drag.at);
      cancel();
    });
    for (const event of ['lostpointercapture','pointercancel']) slider.addEventListener(event, cancel);
    audio.addEventListener('emptied', cancel);
    slider.addEventListener('input', e => { if (drag) e.stopImmediatePropagation(); }, true);
  }
  document.addEventListener('keydown', e => {
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey ||
        document.querySelector('dialog[open]') || e.target.isContentEditable ||
        e.target.closest?.('input,textarea,select,button,[role="slider"],[role="textbox"]')) return;
    const sign = {j:-1,l:1}[e.key.toLowerCase()];
    if (sign && ready()) { e.preventDefault(); jump(audio.currentTime + sign * step); }
  });
  const panel = document.createElement('section');
  panel.id = 'deviceControls';
  panel.innerHTML = `<h3>Devices &amp; playback</h3>
    <p>Use the system player or your headset for playback and track changes. Available buttons depend on your device.</p>
    <label>Jump length <select id="jumpSeconds" style="background:#222;color:white;padding:8px;border-radius:10px">
    <option value="5">5 seconds</option><option value="10">10 seconds</option><option value="15">15 seconds</option><option value="30">30 seconds</option></select></label>
    <div style="display:flex;gap:8px;margin:10px 0;flex-wrap:wrap"><button type="button" id="jumpBack"></button><button type="button" id="jumpAhead"></button></div>
    <label><input type="checkbox" id="deviceSkips"> Request jump buttons on the lock screen</label>
    <p>Some devices replace track buttons or choose their own interval. On a keyboard, J jumps back and L jumps ahead.</p>
    <div id="routes" style="display:flex;gap:8px;flex-wrap:wrap"></div>
    <p id="routeStatus" role="status">For Bluetooth headphones or AirPods, use your device’s audio output menu.</p>`;
  const settings = $('settings');
  if (!settings) return;
  settings.querySelector('h2')?.after(panel);
  if (!panel.isConnected) settings.append(panel);
  $('deviceSkips').checked = skips;
  $('jumpSeconds').value = String(step);
  const paint = () => {
    $('jumpBack').textContent = '↶ Back ' + step + 's';
    $('jumpAhead').textContent = 'Ahead ' + step + 's ↷';
  };
  paint();
  $('jumpBack').onclick = () => jump(audio.currentTime - step);
  $('jumpAhead').onclick = () => jump(audio.currentTime + step);
  $('deviceSkips').onchange = $('jumpSeconds').onchange = () => {
    skips = $('deviceSkips').checked;
    step = Number($('jumpSeconds').value);
    paint(); bind();
    try { localStorage.setItem('afterhours:devices', JSON.stringify({step,skips})); } catch {}
  };
  function route(label, fn) {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = label;
    b.onclick = async () => {
      try { await fn(); }
      catch { $('routeStatus').textContent = 'Output unchanged. Use the system audio menu to switch devices.'; }
    };
    $('routes').append(b);
  }
  if (audio.webkitShowPlaybackTargetPicker) {
    route('AirPlay', () => audio.webkitShowPlaybackTargetPicker());
    audio.addEventListener('webkitcurrentplaybacktargetiswirelesschanged', () => {
      $('routeStatus').textContent = audio.webkitCurrentPlaybackTargetIsWireless ? 'AirPlay connected' : 'Using device audio';
    });
  }
  if (navigator.mediaDevices?.selectAudioOutput && audio.setSinkId) {
    route('Choose output', async () => {
      const out = await navigator.mediaDevices.selectAudioOutput();
      await audio.setSinkId(out.deviceId);
      $('routeStatus').textContent = out.label || 'Output selected';
    });
    route('System default', async () => {
      await audio.setSinkId('');
      $('routeStatus').textContent = 'Using system default';
    });
  }
})();
