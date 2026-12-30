// A second view of the existing player. Browsing never replaces the playback list.
(() => {
  const panel = document.createElement('dialog');
  panel.id = 'vxRoom';
  panel.setAttribute('aria-label', 'Vinyl player and record crate');
  panel.innerHTML = `
    <header><strong>Afterhours</strong><button data-jump>Now playing ↑</button><button data-close aria-label="Close vinyl player">×</button></header>
    <div class="vx-layout">
      <section class="vx-player">
        <div class="vx-wheel" aria-hidden="true"><div class="vx-disc"><div class="vx-label"></div></div></div>
        <div class="vx-clock"><span></span><small>Turn record to seek</small><span></span></div>
        <input type="range" min="0" max="1000" value="0" aria-label="Playback position">
        <h2></h2><p></p>
        <div class="vx-controls">
          <button data-back aria-label="Previous track"><svg viewBox="0 0 24 24"><path d="M4 4h3v16H4zM20 4 8 12l12 8z"/></svg></button>
          <button data-toggle aria-label="Play"><svg viewBox="0 0 24 24"><path/></svg></button>
          <button data-forward aria-label="Next track"><svg viewBox="0 0 24 24"><path d="M17 4h3v16h-3zM4 4l12 8-12 8z"/></svg></button>
        </div>
      </section>
      <section class="vx-crate">
        <div class="vx-tabs"><button data-library>Crate</button><button data-queue>Up next</button><button data-undo>Undo</button></div>
        <input type="search" placeholder="Find in this collection" aria-label="Find in this collection">
        <div role="status"></div><div class="vx-results"></div>
      </section>
    </div>`;
  document.body.append(panel);
  const el = selector => panel.querySelector(selector);
  const wheel = el('.vx-wheel'), slider = el('[type=range]'), find = el('[type=search]');
  const results = el('.vx-results'), status = el('[role=status]');
  let queued = false, shown = 24, rows = [], drag, displayed, messageTimer;
  function note(message) {
    clearTimeout(messageTimer);
    status.textContent = message;
    messageTimer = setTimeout(summary, 2300);
  }
  function summary() {
    status.textContent = queued ? (rows.length ? 'Queued tracks' : 'Your queue is empty') :
      rows.length ? rows.length + (rows.length === 1 ? ' playable track' : ' playable tracks') : 'No playable matches';
  }
  function refresh() {
    if (!panel.open) return;
    clearTimeout(messageTimer);
    const q = foldText(find.value.trim());
    rows = queued ? queue.map(trackBy) : list().filter(t => playable(t) &&
      (!q || foldText([t.title,t.artist,t.album].join(' ')).includes(q)));
    el('[data-queue]').textContent = 'Up next · ' + queue.length;
    el('[data-undo]').disabled = !AfterhoursQueue.canUndo;
    el('[data-library]').setAttribute('aria-pressed', !queued);
    el('[data-queue]').setAttribute('aria-pressed', queued);
    find.hidden = queued;
    summary();
    const focus = document.activeElement;
    const index = focus.closest('[data-index]')?.dataset.index;
    results.innerHTML = rows.slice(0, shown).map((t, i) => {
      const title = esc(t?.title || 'Unavailable');
      return `<div data-index="${i}">
        <button data-play ${!t || !playable(t) ? 'disabled' : ''} aria-label="Play ${title}">
          ${art(t)}<span><b>${title}</b><small>${esc(t?.artist)}</small></span></button>
        <button data-action-vx aria-label="${queued ? 'Remove' : 'Play next'} ${title}">${queued ? 'Remove' : 'Play next'}</button>
      </div>`;
    }).join('') + (shown < rows.length ? '<button data-more>Show more</button>' : '');
    if (index != null) {
      const i = Math.min(+index, rows.length - 1);
      (el(`[data-index="${i}"] ${focus.matches('[data-play]') ? '[data-play]' : '[data-action-vx]'}`) || el('[data-queue]')).focus({preventScroll:true});
    }
    highlight();
  }
  function highlight() {
    for (const row of results.querySelectorAll('[data-index]'))
      row.classList.toggle('vx-current', !!current && rows[row.dataset.index]?.id === current.id);
  }
  function tab(value) {
    queued = value;
    el('.vx-crate').classList.toggle('vx-grid',!value);
    shown = 24;
    refresh();
    results.scrollTop = 0;
  }
  el('[data-queue]').onclick = () => tab(true);
  el('[data-library]').onclick = find.oninput = () => tab(false);
  el('[data-undo]').onclick = () => AfterhoursQueue.undo();
  results.onclick = e => {
    if (e.target.closest('[data-more]')) {
      const start = shown;
      shown += 24;
      refresh();
      el(`[data-index="${start}"] button`)?.focus();
      return;
    }
    const row = e.target.closest('[data-index]');
    if (!row) return;
    const i = Number(row.dataset.index), t = rows[i];
    if (e.target.closest('[data-action-vx]')) {
      if (queued) AfterhoursQueue.removeAt(i);
      else {
        AfterhoursQueue.first(t.id);
        queueMicrotask(() => note('Next · ' + t.title));
      }
    } else if (t && playable(t)) {
      if (queued) AfterhoursQueue.take(i);
      playTrack(t);
      panel.scrollTop = 0;
      el('[data-toggle]').focus({preventScroll:true});
    }
  };
  window.addEventListener('afterhours:queue', () => {
    if (!panel.open) return;
    if (queued) refresh();
    else {
      el('[data-queue]').textContent = 'Up next · ' + queue.length;
      el('[data-undo]').disabled = !AfterhoursQueue.canUndo;
    }
  });

  function paint(time, duration) {
    const fraction = duration ? time / duration : 0;
    wheel.style.setProperty('--played', fraction * 360 + 'deg');
    slider.value = Math.round(fraction * 1000);
    slider.setAttribute('aria-valuetext', fmt(time) + ' of ' + fmt(duration));
    el('.vx-clock span').textContent = fmt(time);
    el('.vx-clock span:last-child').textContent = fmt(duration);
  }
  function sync() {
    if (!panel.open) return;
    const t = loadingTrack || current;
    if (displayed !== t || !el('.vx-label').firstChild) {
      displayed = t;
      drag = null;
      el('.vx-label').innerHTML = art(t);
      el('h2').textContent = t?.title || 'Pick a record';
      el('p').textContent = t?.artist || 'Browse the crate';
      highlight();
    }
    const playing = !audio.paused && !audio.ended;
    wheel.classList.toggle('vx-running', playing);
    const label = playing ? 'Pause' : 'Play';
    if (el('[data-toggle]').getAttribute('aria-label') !== label)
      el('[data-toggle]').setAttribute('aria-label', label);
    const path = playing ? 'M5 4h5v16H5zM14 4h5v16h-5z' : 'M6 3v18l15-9z';
    if (el('[data-toggle] path').getAttribute('d') !== path) el('[data-toggle] path').setAttribute('d', path);
    const duration = Number.isFinite(audio.duration) ? audio.duration : 0;
    slider.disabled = !duration || !current || !!loadingTrack;
    if (!drag) paint(audio.currentTime, duration);
  }
  for (const event of ['play','pause','timeupdate','durationchange','emptied','loadedmetadata']) audio.addEventListener(event, sync);
  new MutationObserver(sync).observe($('nowTitle'), {childList:true});
  slider.oninput = () => AfterhoursPlayer.seek(audio.duration * slider.value / 1000);
  el('[data-toggle]').onclick = () => toggle();
  el('[data-forward]').onclick = () => next();
  el('[data-back]').onclick = () => previous();
  // Unwrap angles across twelve o'clock. Commit once, even for encrypted streams.
  function angle(e) {
    const x = e.clientX - drag.x, y = e.clientY - drag.y;
    return Math.hypot(x,y) < drag.dead ? null : Math.atan2(x,-y);
  }
  wheel.onpointerdown = e => {
    if (slider.disabled || drag || e.button !== 0) return;
    const r = wheel.getBoundingClientRect();
    drag = {x:r.left+r.width/2, y:r.top+r.height/2, dead:r.width*.1,
      id:e.pointerId, state:AfterhoursPlayer.state(), time:audio.currentTime};
    drag.last = angle(e);
    wheel.setPointerCapture(e.pointerId);
  };
  wheel.onpointermove = e => {
    if (drag?.id !== e.pointerId) return;
    const a = angle(e), last = drag.last;
    drag.last = a;
    if (a == null || last == null) return;
    const delta = Math.atan2(Math.sin(a-last), Math.cos(a-last));
    drag.time = Math.max(0, Math.min(audio.duration, drag.time + audio.duration * delta / (2*Math.PI)));
    paint(drag.time, audio.duration);
  };
  wheel.onpointerup = e => {
    if (drag?.id !== e.pointerId) return;
    const {time,state} = drag;
    drag = null;
    if (state.session === AfterhoursPlayer.state().session && time !== state.at)
      AfterhoursPlayer.seek(time,{only:state.id});
    sync();
  };
  wheel.onlostpointercapture = wheel.onpointercancel = e => {
    if (drag?.id === e.pointerId) { drag = null; sync(); }
  };
  el('[data-jump]').onclick = () => {
    panel.scrollTop = 0;
    el('[data-toggle]').focus({preventScroll:true});
  };
  panel.onkeydown = e => e.stopPropagation();
  el('[data-close]').onclick = () => panel.close();
  panel.onclose = () => { drag = null; clearTimeout(messageTimer); results.replaceChildren(); rows = []; };
  function entry(parent, crate) {
    const button = document.createElement('button');
    button.className = 'vx-open';
    button.textContent = crate ? 'Crate' : 'Vinyl';
    button.setAttribute('aria-haspopup','dialog');
    button.onclick = () => {
      find.value = '';
      panel.showModal();
      tab(false);
      sync();
      panel.scrollTop = 0;
      if (crate && matchMedia('(max-width:740px)').matches)
        el('.vx-crate').scrollIntoView({block:'start'});
    };
    parent.append(button);
  }
  const library = $('listTitle').parentElement;
  entry(library, true);
  // Album, artist and playlist headers replace the standard library heading.
  $('libraryListing').addEventListener('click', e => {
    if (e.target.closest('[data-open-crate]')) library.querySelector('.vx-open').click();
  });
  const desktop = $('right').querySelector('.experience-now-head');
  if (desktop) entry(desktop, false);
  entry($('right').querySelector('.right-title'), false);
})();
