// Restrict dragging to the grabber so scrolling, charts and sliders keep their gestures.
(() => {
  function install() {
    const sheet = document.querySelector('dialog#plus');
    const top = sheet?.querySelector('.plusTop');
    if (!top || top.querySelector('.dna-grip')) return;
    const phone = matchMedia('(max-width:740px)');
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const grip = document.createElement('div');
    grip.className = 'dna-grip';
    grip.setAttribute('aria-hidden', 'true');
    top.append(grip);
    const close = sheet.querySelector('#plusClose');
    if (close) close.setAttribute('aria-label', 'Close Music DNA');
    const style = document.createElement('style');
    style.textContent = `
      #plus .dna-grip { display:none }
      @media (max-width:740px) {
        #plus .plusTop { position:relative; padding-top:calc(28px + env(safe-area-inset-top)) !important }
        #plus .dna-grip {
          display:grid; place-items:center; position:absolute; top:env(safe-area-inset-top);
          inset-inline:0; height:28px; touch-action:none; user-select:none;
          -webkit-user-select:none; cursor:grab;
        }
        #plus .dna-grip::before { content:""; width:40px; height:5px; border-radius:6px; background:#ffffff59 }
        #plus .dna-grip:active { cursor:grabbing }
        #plus .dna-grip:active::before { background:#fff9 }
        #plus .dna-grip.ready::before { background:#ffa583 }
        #plus #surface { overscroll-behavior-y:contain }
      }`;
    document.head.append(style);
    let drag, animation;
    function reset() {
      animation?.cancel();
      animation = null;
      drag = null;
      grip.classList.remove('ready');
      sheet.style.removeProperty('translate');
    }
    function finish(dismiss) {
      const distance = drag.distance;
      reset();
      const done = () => {
        reset();
        if (dismiss && sheet.open) sheet.close();
      };
      if (!distance || reduced.matches || !sheet.animate) return done();
      animation = sheet.animate([
        { translate: '0 ' + distance + 'px' },
        { translate: dismiss ? '0 100%' : '0 0' }
      ], { duration: dismiss ? 170 : 210, easing: 'cubic-bezier(.22,.85,.3,1)', fill:'forwards' });
      const current = animation;
      animation.onfinish = () => { if (animation === current) done(); };
    }
    grip.addEventListener('pointerdown', e => {
      if (!phone.matches || !e.isPrimary || e.button !== 0 || animation || drag) return;
      grip.setPointerCapture(e.pointerId);
      drag = { id:e.pointerId, x:e.clientX, y:e.clientY, start:e.timeStamp, distance:0, threshold:Math.min(112,sheet.clientHeight * .19) };
    });
    grip.addEventListener('pointermove', e => {
      if (drag?.id !== e.pointerId) return;
      const dy = e.clientY - drag.y;
      if (!drag.distance && Math.abs(e.clientX - drag.x) > Math.max(10, dy)) return reset();
      drag.distance = Math.max(0,dy);
      grip.classList.toggle('ready', dy >= drag.threshold);
      if (!reduced.matches) sheet.style.translate = '0 ' + drag.distance + 'px';
    });
    grip.addEventListener('pointerup', e => {
      if (drag?.id !== e.pointerId) return;
      const fast = drag.distance >= 52 && drag.distance > .7 * (e.timeStamp - drag.start);
      finish(drag.distance >= drag.threshold || fast);
    });
    for (const type of ['lostpointercapture','pointercancel']) {
      grip.addEventListener(type, e => { if (drag?.id === e.pointerId) finish(false); });
    }
    sheet.addEventListener('close', reset);
    phone.addEventListener('change',reset);
  }
  // Streaming inserts its dialog in a module. Both versions are ready by DOMContentLoaded.
  if (document.readyState === 'complete') install();
  else document.addEventListener('DOMContentLoaded', install, {once:true});
})();
