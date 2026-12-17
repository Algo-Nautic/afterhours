'use strict';
// Lyrics on the phone's Now Playing widget (lock screen, Control Center) (Claude-owned).
// iOS has no lyrics field for web media, so the widget's second line (normally the artist) shows the current lyric
// line while the song plays, and the artist again before the first line. The song title stays the same.
// Uses the same synced lines as the in-app lyrics (lyricLines: .lrc imports and lyrics.js lookups).
// On by default on phones; Settings → "Lyrics on the lock screen" turns it off.
(() => {
  const PHONE = /iPad|iPhone|iPod|Android/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const KEY = 'afterhours:widget-lyrics';
  const a = document.getElementById('audio');
  if (!PHONE || !a || !('mediaSession' in navigator)) return;
  const on = () => { try { return localStorage.getItem(KEY) !== '0'; } catch { return true; } };
  const cur = () => { try { return typeof current !== 'undefined' ? current : null; } catch { return null; } };
  const lines = () => { try { return Array.isArray(lyricLines) ? lyricLines : []; } catch { return []; } };

  // The line playing at time t (seconds), or null before the first one.
  function lineAt(L, t) {
    let lo = 0, hi = L.length - 1, i = -1;
    while (lo <= hi) { const m = (lo + hi) >> 1; if (L[m] && Number.isFinite(L[m].time) && L[m].time <= t + 0.25) { i = m; lo = m + 1; } else hi = m - 1; }
    return i >= 0 ? String(L[i].text || '').trim() || null : null;
  }

  let shown = null;
  function sync() {
    const ms = navigator.mediaSession, md = ms.metadata, c = cur();
    if (!md || !c || md.title !== (c.title || 'Afterhours')) return; // no song, or another song is loading
    if (window.AfterhoursSkip?.loading?.()) return;
    const L = on() ? lines().filter(l => l && Number.isFinite(l.time)) : [];
    const line = L.length ? lineAt(L, a.currentTime) : null;
    const want = line ? '♪ ' + line : (c.artist || '');
    if (md.artist === want) { shown = want; return; }
    try { md.artist = want; } catch { try { ms.metadata = new MediaMetadata({ title: md.title, artist: want, album: md.album, artwork: [...(md.artwork || [])] }); } catch {} }
    shown = want;
  }
  a.addEventListener('timeupdate', sync);
  a.addEventListener('seeked', sync);
  a.addEventListener('play', sync);

  function injectSettings() {
    const st = document.getElementById('settings'); if (!st || st.querySelector('#widgetLyricsRow')) return;
    const w = document.createElement('div'); w.id = 'widgetLyricsRow';
    w.innerHTML = '<label><input type="checkbox" id="widgetLyrics"> Lyrics on the lock screen</label><p><small>While a song with synced lyrics plays, the lock screen and Control Center show the current line under the song title, in place of the artist.</small></p>';
    const after = st.querySelector('#lyricsSettings'); if (after) after.append(w); else st.append(w);
    const cb = w.querySelector('#widgetLyrics'); cb.checked = on();
    cb.onchange = () => { try { localStorage.setItem(KEY, cb.checked ? '1' : '0'); } catch {} sync(); };
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', injectSettings); else injectSettings();
  setTimeout(injectSettings, 1500); // after lyrics.js adds its Lyrics section

  window.AfterhoursWidgetLyrics = Object.freeze({ lineAt, sync, shown: () => shown });
})();
