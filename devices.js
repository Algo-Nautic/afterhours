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
      AfterhoursPlayer.seek(target);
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
      const pad = slider.id === 'expandedSeek' && matchMedia('(max-width:720px)').matches ? 22 : 0; // half the thumb of room.css: its line starts there
      // Now Playing: slide the finger away from the line and the same movement goes slower, for finding an exact place.
      const away = pad ? Math.max(r.top - e.clientY, e.clientY - r.bottom, 0) : 0, rate = away > 130 ? .12 : away > 60 ? .4 : 1;
      if (rate !== drag.rate) { if (drag.rate || rate < 1) { drag.from = {x:e.clientX, f:drag.at / drag.duration}; window.AfterhoursIOS?.haptic?.(); } drag.rate = rate; if (pad) document.getElementById('right')?.classList.toggle('rm-fine', rate < 1); }
      const fraction = Math.max(0, Math.min(1, drag.from ? drag.from.f + (e.clientX - drag.from.x) * rate / (r.width - 2 * pad) : (e.clientX - r.left - pad) / (r.width - 2 * pad)));
      drag.at = fraction * drag.duration;
      slider.value = fraction * Number(slider.max);
      slider.style.setProperty('--progress', fraction * 100 + '%');
      const t = Math.floor(drag.at);
      preview.textContent = Math.floor(t / 60) + ':' + String(t % 60).padStart(2,'0');
      preview.style.left = Math.max(40, Math.min(innerWidth - 40, e.clientX)) + 'px';
      preview.style.top = Math.max(44, r.top - 5) + 'px';
      preview.hidden = pad > 0; // Now Playing on a phone shows the time large by itself (room.js)
      slider.dispatchEvent(new Event('scrub'));
    };
    slider.addEventListener('pointerdown', e => {
      if (!ready() || e.button !== 0 || !e.isPrimary || !slider.setPointerCapture) return;
      slider.setPointerCapture(e.pointerId);
      e.preventDefault();
      drag = {pointer:e.pointerId, duration:audio.duration, source:audio.currentSrc, rate:1, at:audio.currentTime};
      slider.classList.add('sk-held'); // the finger has it: app.js and mobile.js do not write the playing position into it
      move(e);
    });
    slider.addEventListener('pointermove', move);
    const cancel = () => {
      if (!drag) return;
      drag = null; slider.classList.remove('sk-held');
      document.getElementById('right')?.classList.remove('rm-fine');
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
    // The active headset profile stores these preferences.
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
  // Profiles name preferences only. They never infer a Bluetooth identity.
  const gearKey = 'afterhours:headsets:1';
  const profiles = ['System', 'AirPods Pro 2', 'Bose QC Ultra'];
  let active = 0, custom = false, saved = {};
  try {
    const data = JSON.parse(localStorage.getItem(gearKey));
    if (profiles[data?.active] && Number.isInteger(data.active)) active = data.active;
    if (data?.saved && typeof data.saved === 'object') saved = data.saved;
  } catch {}
  const base = {step, skips, custom:false};
  const shell = document.createElement('div');
  shell.innerHTML = `<style>
  #hpOpen,#hpDeck button,#hpDeck select{font:600 15px system-ui;border:1px solid #ffffff24;background:#232328;color:#fafafa;border-radius:16px;min-height:46px;padding:11px}
  #hpOpen{width:100%;background:#ede6ff;color:#1a1127}
  #hpDeck{color:white;background:radial-gradient(ellipse at top right,#392544,transparent 48%),#0c0c0e;border:1px solid #ffffff25;border-radius:26px;padding:20px;width:min(440px,94vw);max-width:94vw;max-height:90dvh;overflow:auto;box-sizing:border-box;margin:auto}
  #hpDeck::backdrop{background:#000c}
  #hpDeck header,#hpDeck .hp-row{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:12px 0}
  #hpDeck header{font:700 11px system-ui;letter-spacing:.18em;color:#ddbbff}
  #hpDeck .hp-row button{flex:1;min-width:0}
  #hpDeck #hpToggle{background:#f0e7ff;color:#18101d;min-height:74px;font-size:19px;flex:1.4}
  #hpDeck #hpSong{font:750 26px/1.1 system-ui;letter-spacing:-.04em;overflow-wrap:anywhere;margin:18px 0 6px}
  #hpDeck p,#hpDeck label{font:14px/1.5 system-ui;color:#d0cad7;overflow-wrap:anywhere}
  #hpDeck select{width:100%;font-size:16px}
  #hpDeck input[type=range]{width:100%;height:32px;accent-color:#e6c7ff}
  #hpDeck input[type=checkbox]{width:20px;height:20px;vertical-align:middle;accent-color:#e6c7ff}
  #hpDeck #hpTime{font:600 13px monospace;color:#e7c6ff}
  #hpDeck #hpRemote{font-size:12px;color:#e7c6ff}
  </style><button type="button" id="hpOpen">Open Headphone Deck</button>`;
  panel.querySelector('h3').after(shell);
  const deck = document.createElement('dialog');
  deck.id='hpDeck';
  deck.innerHTML=`<header>AFTERHOURS / HEADPHONES <button id="hpClose">Done</button></header>
    <select id="hpProfile" aria-label="Headphone profile">${profiles.map((name,i)=>'<option value="'+i+'">'+name+'</option>').join('')}</select>
    <p>Choose a preset manually. Connect Bluetooth and change noise cancellation on your device.</p>
    <div id="hpSong"></div><p id="hpBy"></p>
    <input id="hpSeek" aria-label="Song position" type="range" min="0" max="1000" value="0"><div id="hpTime"></div>
    <div class="hp-row"><button id="hpPrev">Prev</button><button id="hpToggle">Play</button><button id="hpNext">Next</button></div>
    <div class="hp-row"><button id="hpBack"></button><button id="hpTalk">Talk break</button><button id="hpAhead"></button></div>
    <p id="hpHint" role="status">Talk break pauses the song. Resume here to hear the last five seconds again.</p>
    <label>Jump length<select id="hpStep">${$('jumpSeconds').innerHTML}</select></label>
    <p><label><input id="hpMap" type="checkbox"> Turn remote Previous / Next into time jumps</label></p>
    <p>Applies to headset, lock screen and keyboard media commands sent to this app. The buttons above still change tracks.</p>
    <p id="hpRemote" role="status">Try a headset track command to test it here.</p>
    <label id="hpLightRow"><input type="checkbox" id="hpLight"> Keep screen awake while this deck is open</label>
    <p id="hpWakeStatus" role="status"></p>`;
  document.body.append(deck);
  function storeGear(){
    saved[active]={step,skips,custom};
    try {localStorage.setItem(gearKey,JSON.stringify({active,saved}));}
    catch {$('hpHint').textContent='These settings will last for this session only.'}
  }
  function refreshGear(){
    $('hpProfile').value=String(active);
    $('hpStep').value=$('jumpSeconds').value=String(step);
    $('deviceSkips').checked=skips;
    $('hpMap').checked=custom;
    $('hpBack').textContent='−'+step+'s';
    $('hpAhead').textContent='+'+step+'s';
    $('hpOpen').textContent='Headphone Deck · '+profiles[active];
    paint();bind();
  }
  function loadGear(){
    const prefs=saved[active] || (active===0 ? base : {step:active===1?10:15});
    step=[5,10,15,30].includes(prefs.step)?prefs.step:10;
    skips=prefs.skips===true;
    custom=prefs.custom===true;
    refreshGear();
  }
  $('hpProfile').onchange=e=>{active=Number(e.target.value);loadGear();storeGear()};
  $('hpStep').onchange=e=>{step=Number(e.target.value);refreshGear();storeGear()};
  $('hpMap').onchange=e=>{custom=e.target.checked;storeGear()};
  for(const id of ['jumpSeconds','deviceSkips'])$(id).addEventListener('change',()=>{refreshGear();storeGear()});
  loadGear();
  function remote(action){
    const sign=action==='nexttrack'?1:-1;
    const msg=sign>0?'Next':'Previous';
    $('hpRemote').textContent='Received '+msg+' · '+(custom?(sign>0?'+':'−')+step+'s':'Normal track control');
    if(!custom)return false;
    if(ready())jump(audio.currentTime+sign*step);
    else $('hpRemote').textContent='Wait for the track to load before jumping.';
    return true;
  }
  window.AfterhoursDevices=Object.freeze({bind,report,remote});
  const clock=n=>Math.floor(n/60)+':'+String(Math.floor(n%60)).padStart(2,'0');
  let pauseAt=null,dragging=false;
  function resetTalk(){
    pauseAt=null;
    $('hpTalk').textContent='Talk break';
  }
  function renderDeck(){
    if(!deck.open)return;
    $('hpSong').textContent=$('miniTitle')?.textContent||'Choose a song';
    $('hpBy').textContent=$('miniArtist')?.textContent||'';
    $('hpToggle').textContent=audio.paused?'Play':'Pause';
    $('hpSeek').disabled=!ready();
    if(!dragging){
      $('hpSeek').value=ready()?1000*audio.currentTime/audio.duration:0;
      $('hpTime').textContent=ready()?clock(audio.currentTime)+' / '+clock(audio.duration):'Waiting for audio';
    }
    $('hpTalk').disabled=!ready()||(pauseAt===null&&audio.paused);
  }
  $('hpSeek').oninput=e=>{dragging=true;$('hpTime').textContent=clock(audio.duration*Number(e.target.value)/1000)};
  $('hpSeek').onchange=e=>{dragging=false;resetTalk();jump(audio.duration*Number(e.target.value)/1000);renderDeck()};
  $('hpSeek').onpointercancel=()=>{dragging=false;renderDeck()};
  for(const [id,target] of [['hpPrev','prev'],['hpNext','next'],['hpToggle','play']])
    $(id).onclick=()=>{resetTalk();$(target).click()};
  $('hpBack').onclick=()=>{resetTalk();jump(audio.currentTime-step)};
  $('hpAhead').onclick=()=>{resetTalk();jump(audio.currentTime+step)};
  $('hpTalk').onclick=()=>{
    if(!ready())return;
    if(pauseAt!==null){
      const at=pauseAt;resetTalk();
      if(audio.paused && Math.abs(at-audio.currentTime)<.5){
        jump(at-5);
        AfterhoursPlayer.resume();
      }
    }else if(!audio.paused){
      pauseAt=audio.currentTime;
      AfterhoursPlayer.pause();
      $('hpTalk').textContent='Resume −5s';
    }
    renderDeck();
  };
  for(const event of ['playing','emptied','seeking','ended']){
    audio.addEventListener(event,()=>{resetTalk();dragging=false;renderDeck()});
  }
  for(const event of ['pause','timeupdate','loadedmetadata'])audio.addEventListener(event,renderDeck);
  let wake,revision=0;
  $('hpLightRow').hidden=!navigator.wakeLock;
  async function light(){
    const token=++revision;
    const old=wake;wake=null;
    if(old)await old.release().catch(()=>{});
    if(token!==revision||!deck.open||document.hidden||!$('hpLight').checked)return;
    try{
      const lock=await navigator.wakeLock.request('screen');
      if(revision!==token){await lock.release();return}
      wake=lock;
      lock.addEventListener('release',()=>{if(wake===lock){wake=null;$('hpWakeStatus').textContent='Screen lock released.'}});
    }catch{$('hpWakeStatus').textContent='Screen wake is unavailable right now.'}
  }
  $('hpLight').onchange=()=>{$('hpWakeStatus').textContent='';light()};
  document.addEventListener('visibilitychange',()=>{if(deck.open)light()});
  $('hpClose').onclick=()=>deck.close();
  deck.onclose=()=>{dragging=false;resetTalk();$('hpLight').checked=false;$('hpWakeStatus').textContent='';light()};
  $('hpOpen').onclick=()=>{deck.showModal();renderDeck()};
})();
