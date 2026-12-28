// Keep the existing Music DNA buttons and their callbacks as the navigation source.
(() => {
  function mount() {
    const nav = document.getElementById('plusNav');
    const hub = document.getElementById('plus');
    if (!hub || !nav || !nav.querySelector('#goDNA') || nav.querySelector('#dnaMore')) return;
    const compact = matchMedia('(max-width: 740px)');
    const primary = new Set(['goDNA', 'goJournal', 'goRadio']);
    const secondary = [...nav.querySelectorAll('button')].filter(b => !primary.has(b.id));
    if (!secondary.length) return;
    const names = {
      goArc: 'Energy Arc', goMap: 'Music map', goDJ: 'Infinite DJ', goConnect: 'Duet & Connect',
      goWorlds: 'Visual worlds', goSessions: 'Focus sessions'
    };
    const style = document.createElement('style');
    style.textContent = `
      #plus #plusNav #dnaMore {display:none}
      @media (max-width:740px) {
        #plus .plusTop {gap:6px;padding-inline:8px}
        #plus #plusNav {flex:1;display:grid;grid-template-columns:1fr 1.2fr 1fr 1.1fr;gap:2px;
          padding:2px;background:#09090c;border-radius:16px;overflow:hidden}
        #plus #plusNav button.dna-extra {display:none}
        #plus #plusNav button, #plus #plusNav #dnaMore {
          display:flex;width:100%;border:0;padding:0 2px;min-height:44px;
          background:none;border-radius:14px;color:#c5c4ce;font:600 clamp(12px,3.4vw,15px) system-ui}
        #plus #plusNav button[aria-pressed=true], #plus #plusNav #dnaMore[aria-pressed=true] {
          color:#ffbc9e;background:#322622;box-shadow:inset 0 0 0 1px #ffc3ad1f}
        #plus #plusClose {width:44px;min-height:44px;padding:0}
        #plus #plusNav button:focus-visible {outline:2px solid #ffb899;outline-offset:-3px}
      }
      #dnaSheet {box-sizing:border-box;width:100%;max-width:520px;max-height:85dvh;
        margin:auto auto 0;border:1px solid #ffffff20;border-radius:26px 26px 0 0;padding:18px;
        padding-bottom:calc(20px + env(safe-area-inset-bottom));background:#18181c;color:#fff;
        overflow:auto;overscroll-behavior:contain}
      #dnaSheet::backdrop {background:#000a}
      #dnaSheet h2 {margin:0;font:700 21px/1.2 system-ui;letter-spacing:-.5px}
      #dnaSheet .dna-title {display:flex;align-items:center;justify-content:space-between;margin-bottom:12px}
      #dnaSheet .dna-grid {display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
      #dnaSheet button {font:600 14px/1.25 system-ui;background:#ffffff0b;border:1px solid #ffffff10;
        border-radius:14px;padding:12px;color:#f5f5f7;min-height:52px;cursor:pointer;text-align:left;
        white-space:normal;display:flex;align-items:center;justify-content:space-between;gap:4px}
      #dnaSheet #dnaDone {min-height:44px;background:none;color:#ffbc9e;border:0}
      #dnaSheet button[aria-current=page] {background:#ffad8a;color:#25120c}
      #dnaSheet button[aria-current=page]::after {content:'';width:6px;height:6px;
        border-radius:50%;background:currentColor;flex-shrink:0}
      #dnaSheet button:focus-visible {outline:2px solid #ffbc9e;outline-offset:2px}
      @media (prefers-reduced-motion:no-preference) {
        #dnaSheet[open] {animation:dna-rise .18s ease-out}
        @keyframes dna-rise {from {transform:translateY(28px);opacity:.4}}
      }`;
    document.head.append(style);
    nav.setAttribute('role', 'navigation');
    nav.setAttribute('aria-label', 'Music DNA');
    const more = document.createElement('button');
    more.type = 'button';
    more.id = 'dnaMore';
    more.textContent = 'More';
    more.setAttribute('aria-haspopup', 'dialog');
    more.setAttribute('aria-controls', 'dnaSheet');
    more.setAttribute('aria-expanded', 'false');
    nav.append(more);
    const sheet = document.createElement('dialog');
    sheet.id = 'dnaSheet';
    sheet.setAttribute('aria-labelledby', 'dnaSheetTitle');
    sheet.innerHTML = '<div class="dna-title"><h2 id="dnaSheetTitle">More in Music DNA</h2><button type="button" id="dnaDone">Done</button></div><div class="dna-grid"></div>';
    document.body.append(sheet);
    const grid = sheet.querySelector('.dna-grid');
    const items = secondary.map(source => {
      source.classList.add('dna-extra');
      const link = document.createElement('button');
      link.type = 'button';
      link.textContent = names[source.id] || source.textContent;
      link.onclick = () => { sheet.close(); source.click(); };
      grid.append(link);
      return { source, link };
    });
    function sync() {
      let current = '';
      for (const {source, link} of items) {
        if (source.getAttribute('aria-pressed') === 'true') {
          current = link.textContent;
          link.setAttribute('aria-current', 'page');
        } else link.removeAttribute('aria-current');
      }
      more.setAttribute('aria-pressed', String(!!current));
      more.setAttribute('aria-label', current ? 'More, viewing ' + current : 'More');
    }
    // Ignore changes to the More button itself so synchronization cannot retrigger itself.
    const observer = new MutationObserver(sync);
    for (const source of secondary) observer.observe(source, {attributes:true, attributeFilter:['aria-pressed']});
    sync();
    more.onclick = () => {
      sync();
      more.setAttribute('aria-expanded', 'true');
      sheet.showModal();
      (grid.querySelector('[aria-current]') || grid.firstElementChild).focus();
    };
    sheet.querySelector('#dnaDone').onclick = () => sheet.close();
    sheet.onclose = () => more.setAttribute('aria-expanded', 'false');
    sheet.onclick = e => {
      if (e.target !== sheet) return;
      const r = sheet.getBoundingClientRect();
      if (e.clientY < r.top || e.clientX < r.left || e.clientX > r.right) sheet.close();
    };
    hub.addEventListener('close', () => sheet.close());
    compact.addEventListener('change', () => {
      if (!compact.matches) sheet.close();
      const active = nav.querySelector('button[aria-pressed=true]');
      if (hub.open && active) {
        const visible = compact.matches && active.classList.contains('dna-extra') ? more : active;
        visible.scrollIntoView({block:'nearest',inline:'nearest'});
      }
    });
  }
  // Both players initialize their hub from deferred modules.
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount, {once:true});
  else mount();
})();
