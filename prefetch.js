'use strict';
// prefetch.js — one engine decides what to fetch ahead, in priority order (Claude-owned). Everything stays encrypted.
//   P0 rest of the song that is playing · P1 next song · P2 the two after it · offline downloads you asked for
//   P3 likely next from your listening history · P4 songs you play often (openings only, while idle)
//   P5 whole songs you play most, only if you turned that on (habit.js chooses them)
// One download at a time, paused while a song is starting or short of data; the plan is redone when the queue changes
// and downloads that are no longer wanted are cancelled. vault.js shares one download between everything that asks.
(() => {
  if (window.AfterhoursPrefetch) return;
  const W = window, D = document, a = D.getElementById('audio'), V = () => W.AfterhoursVault, P = () => W.AfterhoursPlayback;
  const IOS = P() ? !P().instantSwitch : true, read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };
  const cur = () => { try { return current; } catch { return null; } }, by = id => { try { return trackBy(id); } catch { return null; } }, wait = ms => new Promise(r => setTimeout(r, ms));
  const sec = 1000, HEAD_BUDGET = 60, MODES = { off: null, saver: { next: 2, after: 0, heads: 0 }, auto: { next: 99, after: 2, heads: 6 }, max: { next: 99, after: 99, heads: 14 } };
  const MK = 'afterhours:prefetch-mode-v1', OK = 'afterhours:offline-v1';
  let mode = MODES[read(MK, 'auto')] !== undefined ? read(MK, 'auto') : 'auto', offline = read(OK, []), starting = false, startedAt = 0, running = false, active = null, headsUsed = 0, plan = [], again = false, planned = 0;
  const failed = new Map();   // file -> { until, n }
  const metered = () => { const c = navigator.connection; return !!(c && (c.saveData || c.type === 'cellular' || /^(slow-2g|2g|3g)$/.test(c.effectiveType || ''))); };
  const depth = () => (mode === 'auto' && metered() ? MODES.saver : MODES[mode]);
  const has = (t, i) => V().isCached(t.vault, i), parts = t => t?.vault?.parts?.length || 0;

  // ---------- history ----------
  let histAt = 0, histFor = null, likely = [], often = [];
  function history() {
    const c = cur(); if (histFor === c?.id && Date.now() - histAt < 120 * sec) return; histFor = c?.id; histAt = Date.now(); likely = []; often = [];
    try {
      const j = read('afterhours:listening-journal-v1', {}), key = typeof tokenOf === 'function' ? tokenOf : t => t.id, ix = new Map(); for (const t of tracks) if (t.vault && !ix.has(key(t))) ix.set(key(t), t);
      const ev = j.events || [], me = c && key(c), after = new Map(); // events are newest first
      for (let i = ev.length - 1; i > 0; i--) if (ev[i].trackKey === me && ev[i - 1].trackKey !== me) after.set(ev[i - 1].trackKey, (after.get(ev[i - 1].trackKey) || 0) + (ev[i - 1].earlySkip ? -.5 : 1));
      likely = [...after].filter(x => x[1] > 0).sort((x, y) => y[1] - x[1]).map(x => ix.get(x[0])).filter(Boolean);
      often = Object.entries(j.tracks || {}).sort((x, y) => (y[1].count || 0) - (x[1].count || 0)).slice(0, 30).map(x => ix.get(x[0])).filter(Boolean);
    } catch {}
  }

  // ---------- plan ----------
  function build() {
    const d = depth(), out = [], seen = new Set(), c = cur(), push = (p, t, i, head) => { const f = t.vault.parts[i]?.file; if (!f || seen.has(f)) return; seen.add(f); if (head ? V().hasHead(t.vault, i) : has(t, i)) return; const x = failed.get(f); if (x && x.until > Date.now()) return; out.push({ p, t, i, head }); };
    const whole = (p, t, max) => { for (let i = 0; i < Math.min(max, parts(t)); i++) push(p, t, i); };
    const playing = c?.vault && !a.paused; let next = [];
    if (playing) { const at = Math.floor((a.currentTime / (a.duration || c.duration || 1)) * parts(c)) || 0; for (let i = at; i < parts(c); i++) push(0, c, i); }
    try { if (c || (typeof loadingTrack !== 'undefined' && loadingTrack)) next = upcoming(3).filter(t => t.vault); } catch {}
    if (d && next[0]) { whole(1, next[0], d.next); }
    if (d) { const rest = next.slice(1); rest.forEach(t => push(2, t, 0, d.after === 0)); if (d.after) rest.forEach(t => whole(2, t, d.after)); }
    V().protect([c?.vault, next[0]?.vault].filter(Boolean));
    for (const id of offline) { const t = by(id); if (t?.vault) whole(2.5, t, 999); }
    if (d?.heads && headsUsed < HEAD_BUDGET) {
      history(); likely.slice(0, d.heads).forEach(t => push(3, t, 0, true));
      const rows = (W.AfterhoursRows?.near() || [...D.querySelectorAll('#rows [data-id]')]).slice(0, d.heads).map(e => by(e.dataset.id)), rec = (() => { try { return recent.slice(0, 4).map(by); } catch { return []; } })();
      [...rec, ...rows, ...often.slice(0, d.heads)].forEach(t => t?.vault && push(4, t, 0, true));
    }
    // Last: songs kept by habit. A part whose opening is already here still counts as missing.
    let habit = []; try { habit = W.AfterhoursHabit?.want() || []; } catch {}
    for (const { t, i } of habit) { const f = t.vault.parts[i].file, x = failed.get(f); if (!out.some(s => !s.head && s.t.vault.parts[s.i].file === f) && !(x && x.until > Date.now())) out.push({ p: 5, t, i }); }
    const urgent = out.some(s => s.p <= 2.5); // a habit download is called off when playback needs the line
    return { steps: out, keep: [c, ...next, ...offline.map(by), ...(urgent ? [] : habit.map(h => h.t))].filter(t => t?.vault).map(t => t.vault), next: next[0] };
  }
  const busy = () => starting || (!a.paused && a.readyState < 3) || Date.now() - startedAt < 700;
  async function pump() {
    if (running) { again = true; return; } running = true;
    try {
      for (;;) {
        again = false; let ready = false; try { ready = tracks.some(t => t.vault); } catch {} if (!ready || (globalThis.AfterhoursNetwork?.offline() ?? navigator.onLine === false) || !V()?.cached) return;
        if (busy()) { await wait(250); continue; }
        const b = build(); plan = b.steps; planned = Date.now(); const s = plan[0]; if (!s) { hold(b.next); return; }
        if (s.p >= 3 && !D.hidden && 'requestIdleCallback' in W) await new Promise(r => requestIdleCallback(r, { timeout: 2000 }));
        if (s.p > 1) hold(b.next);
        active = s; const f = s.t.vault.parts[s.i].file, done = s.head ? await V().warmHead(s.t.vault, s.i) : await V().prefetch(s.t.vault, s.i, { background: s.p > 0 });
        active = null; if (s.head) headsUsed++;
        if (done === null) continue; // called off because you skipped: nothing is wrong with it, and it may be the very next song
        if (done === undefined && s.p === 5) W.AfterhoursHabit?.got(s.t, s.i);
        if (!done && !again) { const x = failed.get(f) || { n: 0 }; failed.set(f, { n: x.n + 1, until: Date.now() + Math.min(300, 5 * 2 ** x.n) * sec }); clearTimeout(retryT); retryT = setTimeout(pump, 6000); }
        else if (done) { failed.delete(f); if (offline.includes(s.t.id)) changed(); if (s.p === 5) W.AfterhoursHabit?.got(s.t, s.i); }
        await wait(s.p >= 3 ? 150 : 0);
      }
    } finally { running = false; active = null; if (again) setTimeout(pump, 0); }
  }
  let retryT = 0, planT = 0;
  function replan(ms = 120) { clearTimeout(planT); planT = setTimeout(() => { try { if (!V()?.cancelPrefetch) return; const b = build(); plan = b.steps; if (V().cancelPrefetch(b.keep)) P()?.note('prefetch-cancelled'); if (heldFor && b.next?.id !== heldFor) heldFor = null; } catch {} pump(); }, ms); }
  // Computers: keep this song and the next decrypted in memory, so the change of song is immediate (iPhone: background.js does it).
  let heldFor = null;
  function hold(n) {
    const c = cur(); if (IOS || !n?.vault || !c || a.paused || heldFor === n.id || (navigator.deviceMemory || 8) <= 2 || !V().cached(n.vault).full) return;
    const big = (c.vault?.bytes || 0) + n.vault.bytes > 400 * 1048576; if (big) return; heldFor = n.id;
    (async () => { try { if (c.vault && V().cached(c.vault).full) await V().holdBlob(c.vault); if (cur()?.id !== c.id) return; await V().holdBlob(n.vault); P()?.note('next-ready', { id: n.id }); } catch { if (heldFor === n.id) heldFor = null; } })();
  }

  a.addEventListener('waiting', () => { if (active?.p === 5) V().cancelPrefetch([cur()?.vault].filter(Boolean)); });
  addEventListener('afterhours:loadstart', () => { starting = true; startedAt = Date.now(); heldFor = null; setTimeout(() => { if (Date.now() - startedAt >= 19000) starting = false; }, 20000); });
  addEventListener('afterhours:loadfail', () => { starting = false; replan(500); });
  addEventListener('afterhours:loaded', () => { starting = false; startedAt = Date.now(); replan(750); });
  addEventListener('afterhours:state', () => replan()); addEventListener('online', () => { failed.clear(); replan(400); }); a.addEventListener('playing', () => { if (Date.now() - planned > 5000) replan(800); });
  a.addEventListener('timeupdate', () => { if (Date.now() - planned > 20000) { planned = Date.now(); replan(0); } });
  D.getElementById('shuffle')?.addEventListener('click', () => replan()); D.getElementById('repeat')?.addEventListener('click', () => replan());
  let viewT = 0; const rows = D.getElementById('rows'); if (rows) new MutationObserver(() => { clearTimeout(viewT); viewT = setTimeout(() => replan(0), 1200); }).observe(rows, { childList: true });
  let tries = 0; const boot = setInterval(() => { let ok = false; try { ok = tracks.some(t => t.vault); } catch {} if (ok) { clearInterval(boot); navigator.storage?.persist?.().catch(() => {}); restorePins(); setTimeout(() => replan(0), 1500); } else if (++tries > 600) clearInterval(boot); }, 1000);

  // ---------- offline downloads ----------
  const files = t => (t?.vault?.parts || []).map(p => p.file), changed = () => dispatchEvent(new Event('afterhours:offline'));
  function restorePins() { for (const id of offline) V().pinFiles(files(by(id)), true); changed(); }
  function setOffline(ids, on) {
    let n = 0; for (const id of ids) { const t = by(id); if (!t?.vault) continue; const k = offline.indexOf(t.id); if (on && k < 0) { offline.push(t.id); n++; } else if (!on && k >= 0) { offline.splice(k, 1); n++; } V().pinFiles(files(t), on); }
    write(OK, offline); changed(); replan(0); return n;
  }
  const offlineState = t => { if (!t?.vault) return 'none'; const on = offline.includes(t.id), full = V().cached(t.vault).full; return on ? (full ? 'saved' : 'saving') : 'none'; };
  async function room(ids) { const need = ids.map(by).filter(t => t?.vault).reduce((n, t) => n + Math.max(0, t.vault.bytes - V().cached(t.vault).bytes), 0); try { const e = await navigator.storage.estimate(); return { need, free: e.quota - e.usage, ok: need < (e.quota - e.usage) * .9 }; } catch { return { need, free: null, ok: true }; } }
  async function saveOffline(ids, quiet) {
    const say = m => { try { toast(m); } catch {} }, r = await room(ids); if (!r.ok) { say('Not enough space on this device: ' + Math.ceil(r.need / 1048576) + ' MB needed.'); return false; }
    const n = setOffline(ids, true); if (n && !quiet) say(n === 1 ? 'Saving for offline…' : 'Saving ' + n + ' songs for offline…'); return true;
  }
  function setMode(v) { if (MODES[v] === undefined) return mode; mode = v; write(MK, v); replan(0); return mode; }
  W.AfterhoursPrefetch = Object.freeze({
    mode: () => mode, setMode, replan, metered, saveOffline, removeOffline: ids => setOffline(ids, false), offlineState, offline: () => offline.slice(),
    clearOffline() { setOffline(offline.slice(), false); }, state: () => ({ mode, metered: metered(), active: active && step(active), waiting: plan.filter(s => s !== active).map(step), nextReady: heldFor }),
  });
  const step = s => ({ priority: s.p === 2.5 ? 'Offline' : s.p === 5 ? 'Habit' : 'P' + s.p, title: s.t.title, part: s.i + 1, of: parts(s.t), opening: !!s.head });
})();
