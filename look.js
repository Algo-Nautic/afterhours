'use strict';
// look.js: gives the player the colour of the cover that is on, keeps its tools to one row, and shows shortcuts on Home only.
(function (G) {
 // The colour a cover is remembered by: hues weighed by how vivid they are, so a black sleeve with a red title is red. Pure.
 // px: r,g,b,a,...  Returns {h: 0-359, s: 0-46}. Grey covers give a low s, whatever the hue.
 function tint(px) {
  const bins = new Float64Array(24), sx = new Float64Array(24), sy = new Float64Array(24); let n = 0, all = 0;
  for (let i = 0; i + 3 < px.length; i += 4) {
   if (px[i + 3] < 128) continue; n++;
   const r = px[i] / 255, g = px[i + 1] / 255, b = px[i + 2] / 255, hi = Math.max(r, g, b), c = hi - Math.min(r, g, b); if (c < .06) continue;
   const h = ((hi === r ? (g - b) / c : hi === g ? (b - r) / c + 2 : (r - g) / c + 4) * 60 + 360) % 360, w = c * c, k = Math.floor(h / 15) % 24, a = h * Math.PI / 180;
   bins[k] += w; sx[k] += Math.cos(a) * w; sy[k] += Math.sin(a) * w; all += w;
  }
  if (!n || !all) return { h: 38, s: 0 }; // a grey cover gives lamp light
  let best = 0, top = -1; for (let k = 0; k < 24; k++) { const v = bins[k] + .5 * (bins[(k + 1) % 24] + bins[(k + 23) % 24]); if (v > top) { top = v; best = k; } }
  let x = 0, y = 0; for (const k of [best, (best + 1) % 24, (best + 23) % 24]) { x += sx[k]; y += sy[k]; }
  return { h: Math.round((Math.atan2(y, x) * 180 / Math.PI + 360) % 360) % 360, s: Math.round(Math.min(46, Math.sqrt(top / n) * 110)) };
 }
 if (typeof module !== 'undefined' && module.exports) module.exports = { tint };
 if (typeof window === 'undefined') return;
 const $ = id => document.getElementById(id), root = document.documentElement, right = $('right'), cover = $('nowArt');
 const cv = document.createElement('canvas'); cv.width = cv.height = 16; const cx = cv.getContext('2d', { willReadFrequently: true });
 let hue = 128;
 function paint(t) {
  hue += ((t.h - hue) % 360 + 540) % 360 - 180;   // the short way round the wheel, so blue to red does not pass through green
  root.style.setProperty('--tint-h', hue); root.style.setProperty('--tint-s', t.s + '%');
 }
 function read(img) { try { if (!img?.naturalWidth) return; cx.clearRect(0, 0, 16, 16); cx.drawImage(img, 0, 0, 16, 16); paint(tint(cx.getImageData(0, 0, 16, 16).data)); } catch { paint({ h: 38, s: 14 }); } }
 function of(img) { try { if (!img?.naturalWidth) return null; cx.clearRect(0, 0, 16, 16); cx.drawImage(img, 0, 0, 16, 16); return tint(cx.getImageData(0, 0, 16, 16).data); } catch { return null; } }
 cover?.addEventListener('load', e => { if (e.target.tagName === 'IMG' && !e.target.closest('.sv-out,.sv-under')) read(e.target); }, true); // not from a cover on its way out, or the next one under it
 for (const i of cover?.querySelectorAll('img') || []) if (i.complete) read(i);

 // Until Now Playing is opened its cover has no size and is never drawn: the small one gives the same light.
 $('miniArt')?.addEventListener('load', e => { if (e.target.tagName === 'IMG' && !e.target.closest('.sv-out') && !cover?.offsetWidth) read(e.target); }, true);
 for (const i of $('miniArt')?.querySelectorAll('img') || []) if (i.complete) read(i);

 const row = right?.querySelector('.expanded-actions');
 if (row) {
  const b = document.createElement('button'); b.type = 'button'; b.id = 'lkMore'; b.setAttribute('aria-expanded', 'false'); b.setAttribute('aria-label', 'More tools'); b.className = 'mobile-only';
  b.innerHTML = '<span class="ah-ic" aria-hidden="true">⋯</span><span class="ah-lb">Tools</span>'; row.append(b);
  b.onclick = () => b.setAttribute('aria-expanded', String(right.classList.toggle('lk-more')));
 }
 G.AfterhoursLook = Object.freeze({ of, page: (view, q) => root.classList.toggle('lk-inner', view !== 'home' || !!q) });
 try { G.AfterhoursLook.page(view, $('search').value.trim()); } catch {}
})(typeof window === 'undefined' ? globalThis : window);
