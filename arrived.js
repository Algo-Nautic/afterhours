'use strict';
// arrived.js: “New songs”, one shelf of covers for each day on which songs came, newest first. The dates are the importer's own,
// from the catalogue, so every device shows the same. Songs from before the importer wrote dates are not listed.
(function (G) {
 const ms = v => { const n = typeof v === 'number' ? v : Date.parse(v || ''); return Number.isFinite(n) && n > 0 ? n : 0; };
 // When a song came. One asked for through its exact recording has only the date of that request, usually minutes earlier.
 const when = r => ms(r?.open?.addedAt) || ms(r?.soulseek?.addedAt) || ms(r?.owned?.addedAt) || ms(r?.discovery?.authorizedAt);
 const day = t => { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); };
 // Pure. [{day, songs}] newest first; only songs that are really here, each once.
 function byDay(requests, songOf) {
  const seen = new Set(), days = new Map();
  for (const x of (requests || []).map(r => ({ at: when(r), r })).filter(x => x.at).sort((a, b) => b.at - a.at)) { const t = songOf(x.r); if (!t || seen.has(t.id)) continue; seen.add(t.id); const d = day(x.at); days.has(d) ? days.get(d).push(t) : days.set(d, [t]); }
  return [...days].map(([day, songs]) => ({ day, songs }));
 }
 function label(d, now = Date.now()) {
  const n = Math.round((day(now) - d) / 864e5); if (n === 0) return 'Today'; if (n === 1) return 'Yesterday'; const x = new Date(d);
  return x.toLocaleDateString(undefined, { ...(n < 7 ? { weekday: 'long' } : {}), day: 'numeric', month: 'long', ...(x.getFullYear() === new Date(now).getFullYear() ? {} : { year: 'numeric' }) });
 }
 if (typeof module !== 'undefined' && module.exports) module.exports = { when, byDay, label };
 if (typeof window === 'undefined') return;
 const O = G.AfterhoursOutside, D = document; if (!O) return;
 const style = D.createElement('style'); style.textContent = '.nw-day,.nw-picked{margin-top:var(--s5)}:is(.nw-day,.nw-picked) h2{display:flex;align-items:baseline;gap:var(--s2);margin:0 0 var(--s3)}.nw-day h2 small{font-weight:400;color:var(--ink-2);font-size:var(--t-s)}'; D.head.append(style);
 let days = [], sig = '';
 const requests = () => G.AfterhoursVault?.getRequests?.() || [];
 function read() { const by = new Map(); for (const t of tracks) if (t.vault?.requestNumber && playable(t) && !by.has(Number(t.vault.requestNumber))) by.set(Number(t.vault.requestNumber), t); return byDay(requests(), r => by.get(Number(r.number))); }
 // What the daily picker is doing, in one line.
 function line() {
  const s = G.AfterhoursStock?.status?.(); if (!s) return ''; if (!s.choice) return 'Daily songs are off. Turn them on in Settings, under Fresh songs for you.';
  const n = requests().filter(r => r.open?.addedAt && day(r.open.addedAt) === day(Date.now())).length, more = s.perDay - n;
  return s.going ? 'Getting ' + s.going.title + ' by ' + s.going.artist + '.' : more > 0 ? 'Up to ' + more + ' more today, while Afterhours is open.' : 'All ' + n + ' songs picked for today are here.';
 }
 function draw(el) {
  G.AfterhoursPicked?.refresh(); days = read(); const text = line(), P = G.AfterhoursPicked, now = JSON.stringify([text, P?.sign(), day(Date.now()), days.map(d => [d.day, d.songs.map(t => [t.id, t.title, t.artist])])]); if (el.firstChild && sig === now) return; sig = now;
  const ROWS = '.jb-row,.o-cards', at = [...el.querySelectorAll(ROWS)].map(r => r.scrollLeft);
  el.innerHTML = '<h1>New songs</h1><p class="o-sub">' + esc(text) + '</p>' + (P?.html() || '') + (days.length ? days.map((d, i) => '<section class="nw-day" aria-labelledby="nw' + i + '"><h2 id="nw' + i + '">' + esc(label(d.day)) + '<small>' + d.songs.length + (d.songs.length === 1 ? ' song' : ' songs') + '</small></h2><div class="jb-row">'
   + d.songs.map(t => '<div class="jb-card"><button type="button" class="jb-open" data-arrived="' + esc(t.id) + '" aria-label="Play ' + esc(t.title) + ' by ' + esc(t.artist || '') + '">' + art(t) + '<b>' + esc(t.title) + '</b><small>' + esc(t.artist || '') + '</small></button></div>').join('') + '</div></section>').join('') : '<p class="o-sub">No new songs yet.</p>');
  if (at.length) el.querySelectorAll(ROWS).forEach((r, i) => { r.scrollLeft = at[i] || 0; });
 }
 // A tap plays that song, then the ones that came before it.
 function click(e) { if (e.target.closest('.nw-picked')) return G.AfterhoursPicked.click(e); const b = e.target.closest('[data-arrived]'); if (!b) return; const all = days.flatMap(d => d.songs), i = all.findIndex(t => t.id === b.dataset.arrived); if (i < 0) return; AfterhoursQueue.set(all.slice(i + 1).map(t => t.id)); persist(); renderQueue(); playTrack(all[i]); }
 O.page('new', { title: () => 'New songs', draw, click });
 D.querySelector('.sidebar [data-view="trending"]')?.insertAdjacentHTML('beforebegin', '<button class="nav" data-view="new" title="New songs"><i>✦</i><span>New songs</span></button>');
 setInterval(() => { if (!D.hidden && view === 'new') O.paint(); }, 5000);
})(typeof window === 'undefined' ? globalThis : window);
