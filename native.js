'use strict';
// Afterhours native feel (web app): makes the installed/Safari web app behave like an app on iPhone.
// - No zooming: no double-tap zoom, no pinch zoom, no auto-zoom when focusing text fields.
// - No app-breaking browser chrome: no rubber-band pull on the page, no grey tap flash,
//   no long-press callout/text selection on controls (lyrics and text fields stay selectable).
// It stays a web app; nothing here needs the App Store or native code.
(() => {
  const css = `
  /* touch-action: manipulation removes double-tap-to-zoom on iOS Safari while keeping taps fast
     and leaving scrolling and in-app gestures (swipes, drags, our own double-tap actions) intact. */
  html, body { touch-action: manipulation; -webkit-text-size-adjust: var(--ah-text, 100%); text-size-adjust: var(--ah-text, 100%); }
  *, *::before, *::after { -webkit-tap-highlight-color: transparent; }
  button, a, [role="button"], .experience-pick, .art, nav, .mobile-bottom-nav, .mini, #mobileMiniOpen,
  .hub-orb, .row, [data-view], [data-mobile-nav], label {
    -webkit-touch-callout: none; -webkit-user-select: none; user-select: none; touch-action: manipulation;
  }
  /* Keep the page itself from rubber-banding/pull-to-refresh like a web page; inner lists still scroll. */
  html, body { overscroll-behavior: none; }
  /* iOS zooms into any focused field whose text is under 16px. Keep fields at 16px on phones. */
  @media (max-width: 820px) {
    input, select, textarea, [contenteditable="true"] { font-size: 16px !important; }
  }`;
  const style = document.createElement('style');
  style.id = 'afterhours-native-feel';
  style.textContent = css;
  document.head.appendChild(style);

  // Pinch-zoom: iOS Safari ignores user-scalable=no in normal tabs since iOS 10, but it still lets
  // pages cancel its proprietary gesture events. Canvas/visual layers that want two-finger input
  // (none today) can opt out with data-allow-pinch.
  const allowPinch = e => e.target?.closest?.('[data-allow-pinch]');
  for (const type of ['gesturestart', 'gesturechange', 'gestureend']) {
    document.addEventListener(type, e => { if (!allowPinch(e)) e.preventDefault(); }, { passive: false });
  }
  // Deliberately NO non-passive touchmove/touchend handlers: they slow scrolling and a
  // "fast second tap" fallback can mistake two quick scroll flicks for a tap and start a song.
  // touch-action: manipulation (above) is what reliably stops double-tap zoom on iOS 13+.

  // Follow the phone's text size (Settings → Display → Text Size). Every size in the app is a fixed number of pixels, which iOS
  // leaves alone; a page may ask it to enlarge them all. The system's body font tells the chosen size: 17 px is standard.
  // Between 100% and 130%: beyond that, rows and the player no longer fit a phone.
  let textScale = 1;
  function followTextSize() {
    if (!window.CSS?.supports?.('font', '-apple-system-body') || !matchMedia('(hover:none) and (pointer:coarse)').matches) return;
    const p = document.createElement('span'); p.style.cssText = 'font:-apple-system-body;position:absolute;visibility:hidden'; document.documentElement.append(p);
    const px = parseFloat(getComputedStyle(p).fontSize); p.remove(); const s = Math.min(1.3, Math.max(1, px / 17)) || 1;
    if (Math.abs(s - textScale) < .01) return; textScale = s; document.documentElement.style.setProperty('--ah-text', Math.round(s * 100) + '%');
  }
  followTextSize(); document.addEventListener('visibilitychange', () => { if (!document.hidden) followTextSize(); });

  window.AfterhoursNative = { version: 1, textScale: () => textScale };
})();
