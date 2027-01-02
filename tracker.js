'use strict';
// Afterhours Tracker (Claude-owned):
//  1. Request tracker page — opens automatically after you request a song, shows every
//     authorized request with a live stepper, elapsed time and the pipeline's real status.
//     The pipeline publishes counts only (privacy), so the stage shown is pipeline-wide and
//     labelled as such; "In your library" is the only per-song fact and comes from the vault.
//  2. Arrival notifications — system notification (when permitted) + in-app banner when a
//     requested song lands. acquire.js detects arrivals and calls AfterhoursTracker.arrived().
//  3. Load timer — a live "Loading 1.2 s" chip in the player that becomes "Loaded in 1.84 s".
//     app.js emits afterhours:loadstart / afterhours:loaded / afterhours:loadfail.
//  4. Features page — everything Afterhours can do, searchable, with Open buttons.
(() => {
  if (window.AfterhoursTracker) return;
  const W = window, doc = document, q = s => doc.querySelector(s);
  const E = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const N = s => (typeof norm === 'function' ? norm(s) : String(s ?? '').normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]/gu, ''));
  const keyOf = t => N(t.title) + '|' + N(t.artist);
  const ARR_KEY = 'afterhours:tracker-arrivals-v1';
  const lsGet = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  const ago = ms => { if (!Number.isFinite(ms)) return '—'; const s = Math.max(0, Math.round(ms / 1000)); if (s < 60) return s + 's'; const m = Math.floor(s / 60); if (m < 60) return m + 'm ' + (s % 60) + 's'; const h = Math.floor(m / 60); if (h < 48) return h + 'h ' + (m % 60) + 'm'; return Math.floor(h / 24) + 'd ' + (h % 24) + 'h'; };
  const secs = ms => ms < 1000 ? Math.round(ms) + ' ms' : (ms / 1000).toFixed(ms < 10000 ? 2 : 1) + ' s';

  const css = doc.createElement('style');
  css.textContent = `
.trk{position:fixed;inset:0;z-index:90;background:radial-gradient(1200px 600px at 80% -10%,color-mix(in srgb,var(--accent,#c3ef87) 16%,transparent),transparent 60%),radial-gradient(900px 500px at -10% 110%,#7af0ff1c,transparent 60%),#0c0c10f7;backdrop-filter:blur(20px);-webkit-backdrop-filter:blur(20px);color:var(--text,#f3f1f4);font-family:'DM Sans',system-ui,sans-serif;overflow-y:auto;overscroll-behavior:contain;padding:max(22px,env(safe-area-inset-top)) 16px calc(40px + env(safe-area-inset-bottom));animation:trkIn .35s cubic-bezier(.2,1,.3,1)}
@keyframes trkIn{from{opacity:0;transform:translateY(18px)}}
.trk-wrap{max-width:860px;margin:0 auto}
.trk-top{display:flex;align-items:center;gap:12px;margin-bottom:18px}
.trk-top h2{margin:0;font:700 clamp(26px,5vw,38px)/1.05 'Space Grotesk','DM Sans',sans-serif;letter-spacing:-.5px;flex:1}
.trk-top h2 span{background:linear-gradient(90deg,var(--accent,#c3ef87),#7af0ff,#d68cff);-webkit-background-clip:text;background-clip:text;color:transparent}
.trk-x,.trk-btn{text-decoration:none;display:inline-flex;align-items:center;border:1px solid #ffffff24;background:#ffffff0d;color:inherit;border-radius:999px;padding:9px 14px;font:600 13px 'DM Sans',sans-serif;cursor:pointer;min-height:40px}
.trk-x{width:42px;padding:0;font-size:18px}
.trk-btn.go{border-color:var(--accent,#c3ef87);color:#111;background:var(--accent,#c3ef87)}
.trk-pipe{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:10px;margin-bottom:16px}
.trk-stat{border:1px solid #ffffff17;border-radius:16px;padding:12px 14px;background:#ffffff08}
.trk-stat b{display:block;font:700 22px 'Space Grotesk',sans-serif}
.trk-stat small{color:var(--muted,#9999a7);font-size:12px}
.trk-live{display:flex;align-items:center;gap:9px;flex-wrap:wrap;padding:12px 14px;border-radius:16px;border:1px solid #ffffff17;background:#ffffff06;margin-bottom:16px;font-size:13px}
.trk-dot{width:10px;height:10px;border-radius:50%;background:#777;flex:none}
.trk-dot.on{background:var(--accent,#c3ef87);box-shadow:0 0 0 0 var(--accent,#c3ef87);animation:trkPulse 1.8s infinite}
.trk-dot.off{background:#ff7a7a}
@keyframes trkPulse{70%{box-shadow:0 0 0 9px transparent}}
.trk-live .muted{color:var(--muted,#9999a7)}
#requestsNav .req-badge{margin-left:auto;min-width:20px;height:20px;padding:0 6px;border-radius:999px;background:var(--accent,#c3ef87);color:#111;font:700 11px/20px 'DM Sans',sans-serif;text-align:center}
.trk-key{display:flex;gap:8px;flex:1 1 100%}.trk-key input{flex:1;min-width:0;border-radius:999px;border:1px solid #ffffff24;background:#0000004d;color:inherit;padding:9px 14px;font-size:16px}
.trk-h{font:700 12px 'DM Sans',sans-serif;letter-spacing:1.6px;text-transform:uppercase;color:var(--muted,#9999a7);margin:22px 4px 10px}
.trk-card{position:relative;border:1px solid #ffffff17;border-radius:20px;padding:16px;background:linear-gradient(160deg,#ffffff0d,#ffffff04);margin-bottom:12px;overflow:hidden}
.trk-card.new{border-color:var(--accent,#c3ef87);animation:trkGlow 2.4s ease-out 2}
@keyframes trkGlow{0%{box-shadow:0 0 0 0 color-mix(in srgb,var(--accent,#c3ef87) 60%,transparent)}100%{box-shadow:0 0 0 18px transparent}}
.trk-card .row{display:flex;gap:12px;align-items:flex-start;justify-content:space-between}
.trk-card strong{font:700 17px 'Space Grotesk','DM Sans',sans-serif;display:block}
.trk-card small{color:var(--muted,#9999a7);font-size:12.5px;display:block;margin-top:3px}
.trk-time{text-align:right;font:600 13px 'DM Sans',sans-serif;white-space:nowrap}
.trk-time small{font-weight:500}
.trk-steps{display:grid;grid-template-columns:repeat(5,1fr);gap:6px;margin-top:16px}
.trk-step{position:relative;text-align:center;font-size:11px;color:var(--muted,#9999a7);line-height:1.25}
.trk-step i{display:grid;place-items:center;width:28px;height:28px;margin:0 auto 6px;border-radius:50%;border:2px solid #ffffff26;font-style:normal;font-size:13px;background:#0c0c10;position:relative;z-index:1}
.trk-step:not(:last-child)::after{content:'';position:absolute;top:14px;left:calc(50% + 16px);right:calc(-50% + 16px);height:2px;background:#ffffff1f}
.trk-step.done{color:var(--text,#f3f1f4)}.trk-step.done i{border-color:var(--accent,#c3ef87);background:var(--accent,#c3ef87);color:#111}
.trk-step.done:not(:last-child)::after{background:var(--accent,#c3ef87)}
.trk-step.now{color:var(--text,#f3f1f4);font-weight:700}.trk-step.now i{border-color:var(--accent,#c3ef87);color:var(--accent,#c3ef87);animation:trkPulse 1.8s infinite;box-shadow:0 0 0 0 var(--accent,#c3ef87)}
.trk-note{margin-top:12px;font-size:12.5px;color:var(--muted,#9999a7);display:flex;gap:8px;align-items:center}
.trk-bar{height:3px;border-radius:3px;background:#ffffff14;margin-top:12px;overflow:hidden}
.trk-bar span{display:block;height:100%;background:linear-gradient(90deg,var(--accent,#c3ef87),#7af0ff);transition:width .6s}
.trk-bar.scan span{width:35%!important;animation:trkScan 1.6s ease-in-out infinite}
@keyframes trkScan{0%{transform:translateX(-100%)}100%{transform:translateX(290%)}}
.trk-empty{padding:28px;text-align:center;color:var(--muted,#9999a7);border:1px dashed #ffffff22;border-radius:20px}
.trk-foot{margin-top:18px;font-size:12px;color:var(--muted,#9999a7);line-height:1.5}
.trk-notif{display:flex;gap:10px;align-items:center;justify-content:space-between;flex-wrap:wrap;padding:12px 14px;border-radius:16px;border:1px solid color-mix(in srgb,var(--accent,#c3ef87) 45%,transparent);background:color-mix(in srgb,var(--accent,#c3ef87) 8%,transparent);margin-bottom:16px;font-size:13px}
.trk-land{position:fixed;left:50%;top:max(16px,env(safe-area-inset-top));transform:translateX(-50%);z-index:95;display:flex;gap:12px;align-items:center;padding:12px 12px 12px 16px;border-radius:18px;background:#16161cf5;border:1px solid var(--accent,#c3ef87);box-shadow:0 18px 50px #000a,0 0 40px color-mix(in srgb,var(--accent,#c3ef87) 25%,transparent);font:14px 'DM Sans',sans-serif;color:var(--text,#f3f1f4);max-width:calc(100vw - 24px);animation:trkDrop .5s cubic-bezier(.2,1.4,.4,1)}
.trk-land small{display:block;color:var(--muted,#9999a7);font-size:12px}
@keyframes trkDrop{from{opacity:0;transform:translate(-50%,-30px) scale(.95)}}
.ldt{display:inline-flex;align-items:center;gap:5px;font:600 11px 'DM Sans',sans-serif;letter-spacing:.2px;color:var(--muted,#9999a7);font-variant-numeric:tabular-nums;white-space:nowrap}
.ldt[hidden]{display:none}
.ldt.loading{color:var(--accent,#c3ef87)}
.ldt.loading::before{content:'';width:9px;height:9px;border-radius:50%;border:2px solid currentColor;border-right-color:transparent;animation:ldtSpin .7s linear infinite}
.ldt.done::before{content:'⚡'}
.ldt.fail{color:#ff8a8a}
@keyframes ldtSpin{to{transform:rotate(360deg)}}
.mini-text .ldt{display:flex;margin-top:2px}
.mini-text .ldt[hidden]{display:none}
.right-title .ldt{margin-left:auto;margin-right:8px}
.feat-search{width:100%;padding:13px 16px;border-radius:14px;border:1px solid #ffffff24;background:#ffffff0a;color:inherit;font:15px 'DM Sans',sans-serif;margin-bottom:8px;box-sizing:border-box}
.feat-chips{display:flex;gap:8px;flex-wrap:wrap;margin:6px 0 4px}
.feat-chips button{border:1px solid #ffffff22;background:#ffffff08;color:inherit;border-radius:999px;padding:7px 12px;font:600 12px 'DM Sans',sans-serif;cursor:pointer}
.feat-chips button[aria-pressed=true]{background:var(--accent,#c3ef87);color:#111;border-color:transparent}
.feat-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:10px}
.feat{border:1px solid #ffffff17;border-radius:18px;padding:14px;background:linear-gradient(160deg,#ffffff0d,#ffffff03);display:flex;flex-direction:column;gap:6px}
.feat summary{cursor:pointer;color:var(--accent,#c3ef87);font-size:13px;padding:9px 0;font-weight:650}.feat details[open]{border-top:1px solid #ffffff1f}.feat header{display:flex;gap:10px;align-items:center}
.feat header i{font-style:normal;width:34px;height:34px;flex:none;border-radius:11px;display:grid;place-items:center;background:linear-gradient(135deg,color-mix(in srgb,var(--accent,#c3ef87) 30%,transparent),#7af0ff22);font-size:16px}
.feat header b{font:700 15px 'Space Grotesk','DM Sans',sans-serif}
.feat p{margin:0;font-size:13px;line-height:1.45;color:#d6d4da}
.feat footer{display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-top:auto;padding-top:4px}
.feat kbd,.feat .tag2{font:600 11px 'DM Sans',sans-serif;padding:3px 8px;border-radius:7px;background:#ffffff12;color:var(--muted,#9999a7)}
.feat .tag2.ai{background:linear-gradient(90deg,var(--accent,#c3ef87),#7af0ff);color:#111}
.feat footer button{margin-left:auto;border:1px solid var(--accent,#c3ef87);background:none;color:var(--accent,#c3ef87);border-radius:999px;padding:5px 12px;font:600 12px 'DM Sans',sans-serif;cursor:pointer}
.feat-sec{grid-column:1/-1;font:700 12px 'DM Sans',sans-serif;letter-spacing:1.6px;text-transform:uppercase;color:var(--muted,#9999a7);margin:16px 4px 2px}
.feat-chip{display:flex;align-items:center;justify-content:center;gap:7px;min-height:43px;padding:0 14px;border-radius:12px;border:1px solid #455b43;background:#263226;color:#d3f4ae;font:700 14px 'DM Sans',system-ui,sans-serif;white-space:nowrap;cursor:pointer}.feat-chip i{font-style:normal;font-size:17px}.feat-chip:hover{border-color:var(--accent,#c3ef87)}
@media(max-width:760px){.feat-chip{padding:0 10px;min-width:43px}.feat-chip span{display:none}}
@media(max-width:560px){.trk-steps{gap:2px}.trk-step{font-size:10px}.trk-step i{width:24px;height:24px;font-size:11px}.trk-step:not(:last-child)::after{top:12px;left:calc(50% + 13px);right:calc(-50% + 13px)}.trk-card .row{flex-direction:column}.trk-time{text-align:left}}
@media(prefers-reduced-motion:reduce){.trk,.trk-land,.trk-card.new,.trk-dot.on,.trk-step.now i,.trk-bar.scan span,.ldt.loading::before{animation:none}}`;
  doc.head.appendChild(css);

  // ---------- shared overlay helper ----------
  let openEl = null;
  function overlay(build) {
    closeOverlay();
    const root = doc.createElement('div');
    root.className = 'trk'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true');
    root.innerHTML = '<div class="trk-wrap"></div>';
    doc.body.appendChild(root);
    openEl = root;
    W.AfterhoursHub?.pushOverlay?.(root, () => {});
    build(root.firstChild);
    root.querySelector('.trk-x')?.focus();
    return root;
  }
  function closeOverlay() {
    if (!openEl) return;
    const n = openEl; openEl = null; clearInterval(tick); tick = null;
    W.AfterhoursHub?.popOverlay?.(n); n.remove();
  }
  doc.addEventListener('keydown', e => { if (e.key === 'Escape' && openEl) { e.stopPropagation(); closeOverlay(); } }, true);

  // ---------- data ----------
  const reqs = () => { try { return (W.AfterhoursDiscovery?.requests?.() || []).filter(x => x && x.licenseConfirmed !== false); } catch { return []; } };
  const allRows = () => { let a = [], b = []; try { a = tracks || []; } catch {} try { b = requestedRows || []; } catch {} return a.concat(b); };
  const isPlayable = t => { try { return playable(t); } catch { return !!(t?.src || t?.blob || t?.vault) && !t.missing; } };
  // Another version of a song you own has the same name as the one you have: only its request number tells them apart.
  const numberOf = x => { const n = sentMap()[x.id]?.number; if (n) return Number(n); try { return Number(AfterhoursVault.getRequests().find(r => r.discovery?.id === x.id)?.number) || 0; } catch { return 0; } };
  const markOf = x => x.another ? x.id : keyOf(x);
  const inLibrary = t => { if (t.another) { const n = numberOf(t); return n && allRows().find(x => isPlayable(x) && Number(x.vault?.requestNumber) === n) || null; } const k = keyOf(t); return allRows().find(x => isPlayable(x) && (W.AfterhoursNames?.faces(x) || [x]).some(f => keyOf(f) === k)) || null; };
  let pipe = null, pipeAt = 0, lastVault = 0, tick = null, highlight = null;
  // The always-on Mac pipeline was retired (Dec 2026); acquisition now runs on demand on Render.
  // A Mac heartbeat older than this is treated as "retired", not as "Soulseek disconnected".
  const RENDER = 'https://afterhours-https-import.onrender.com/';

  // ---------- cloud downloads: every in-app request goes straight to the Render importer ----------
  // The importer key stays on this device (localStorage) and is sent only to the importer.
  const KEY_LS = 'afterhours:importer-key-v1', SENT_LS = 'afterhours:cloud-requests-v1';
  const importerKey = () => lsGet(KEY_LS, '');
  let cloud = null, cloudAt = 0, cloudErr = '', sending = false, polling = false;
  const sentMap = () => lsGet(SENT_LS, {});
  const reqId = x => x.id || (x.recordingId && x.releaseId ? x.recordingId + ':' + x.releaseId : keyOf(x));
  async function cloudPost(route, body) {
    const res = await fetch(RENDER + route.replace(/^\//, ''), { method: 'POST', headers: { Authorization: 'Bearer ' + importerKey(), 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) });
    let data = {}; try { data = await res.json(); } catch {}
    return { status: res.status, data };
  }
  async function sendRequest(x) {
    const r = await cloudPost('/v1/request', { recordingId: x.recordingId, releaseId: x.releaseId, title: x.title, artist: x.artist, album: x.album, duration: x.duration, licenseConfirmed: x.licenseConfirmed, licenseBasis: x.licenseBasis, updatedAt: x.updatedAt });
    const map = sentMap();
    if (r.status === 401) { cloudErr = 'The importer key was rejected. Enter it again.'; return false; }
    if (r.status === 200 || r.status === 202) map[reqId(x)] = { number: r.data.requestNumber, at: Date.now() };
    else if (r.status === 422) map[reqId(x)] = { error: r.data.error || 'Request refused', at: Date.now() };
    else { cloudErr = r.data.error || 'Cloud importer unavailable (' + r.status + ')'; return false; }
    lsSet(SENT_LS, map); cloudErr = ''; return true;
  }
  async function sendPending() {
    if (sending || !importerKey()) return;
    const map = sentMap(), todo = reqs().filter(x => x.recordingId && x.releaseId && !map[reqId(x)] && !inLibrary(x));
    if (!todo.length) return;
    sending = true;
    try { for (const x of todo) if (!(await sendRequest(x))) break; await pollCloud(true); }
    catch { cloudErr = 'Waking the cloud importer… it can take about a minute.'; }
    finally { sending = false; repaint(); }
  }
  // While a one-tap "Get" is waiting (findall.js), poll every tick so the song plays the moment it lands.
  let hotUntil = 0;
  async function pollCloud(force) {
    if (polling || !importerKey() || (!force && Date.now() - cloudAt < (Date.now() < hotUntil ? 2500 : 15000))) return;
    polling = true;
    try {
      const r = await cloudPost('/v1/status');
      if (r.status === 200) { const was = cloud?.job; cloud = r.data; cloudAt = Date.now(); cloudErr = '';
        if (cloud.job?.phase === 'published' && (was?.phase !== 'published' || was?.requestNumber !== cloud.job.requestNumber)) refresh(true).then(repaint); }
      else if (r.status === 401) cloudErr = 'The importer key was rejected. Enter it again.';
    } catch { cloudErr = 'Waking the cloud importer… it can take about a minute.'; }
    finally { polling = false; repaint(); }
  }
  // Retry: send the same request again (the importer re-queues it).
  async function retry(id) { const map = sentMap(); delete map[id]; lsSet(SENT_LS, map); await sendPending(); }
  let repaintFn = null; const repaint = () => { try { repaintFn?.(); } catch {} };
  const inFlight = () => { const map = sentMap(); return reqs().some(x => map[reqId(x)]?.number && !inLibrary(x)) || !!W.AfterhoursFind?.grabbing?.(); };
  // A sent request the idle importer has no record of (not queued, not running, no recent attempt) was lost,
  // e.g. by a restart before its auto-download flag was saved. Re-send it; the importer re-queues it.
  const resent = {};
  function resendLost() {
    if (!cloud || cloud.busy || cloud.queue?.length || Date.now() - cloudAt > 20000) return;
    const map = sentMap(), seen = new Set((cloud.recentAttempts || []).map(a => a.requestNumber));
    for (const x of reqs()) {
      const id = reqId(x), s = map[id];
      const r = resent[id] || { at: 0, n: 0 };
      if (!s?.number || inLibrary(x) || seen.has(s.number) || Date.now() - (s.at || 0) < 120000 || Date.now() - r.at < 60000 || r.n >= 3) continue;
      resent[id] = { at: Date.now(), n: r.n + 1 }; retry(id); return;
    }
  }
  // Local check every 4 s (no network unless a new request is waiting); progress poll while downloads are in flight.
  setInterval(() => { if (doc.hidden || !importerKey()) return; sendPending(); if (inFlight()) { pollCloud(false); resendLost(); } }, 4000);
  // Fast lane for findall.js: send right away, poll every 2.5 s, and wake Render (+ log Soulseek in) before the tap.
  setInterval(() => { if (Date.now() < hotUntil && !doc.hidden && importerKey() && inFlight()) pollCloud(false); }, 2500);
  async function kick() { hotUntil = Date.now() + 20 * 60000; await sendPending(); await pollCloud(true); }
  let warmAt = 0;
  function warm() {
    if (!importerKey() || Date.now() - warmAt < 120000) return;
    warmAt = Date.now();
    // /v1/warm starts the Soulseek login; on an older importer it 404s, but the request still wakes Render.
    cloudPost('/v1/warm').catch(() => {});
  }
  // Opening the app, or coming back to it, is the earliest sign of a search: the login is usually done before the first tap.
  const warmSoon = () => setTimeout(() => { if (!doc.hidden) warm(); }, 2500);
  warmSoon(); doc.addEventListener('visibilitychange', () => { if (!doc.hidden) warmSoon(); });
  // One look at a free-text Soulseek search: the first starts it, the next ones read what it has found so far.
  const soulseek = text => cloudPost('/v1/search', { text });
  // Songs that have these words in their lyrics: {items} (ops-render/lyrics.mjs).
  const lyrics = text => cloudPost('/v1/lyrics', { text });
  // What a country plays most: {items}, or null without an importer or with an older one (ops-render/charts.mjs).
  const chart = async country => { if (!importerKey()) return null; const r = await cloudPost('/v1/chart', { country }); return r.status === 200 && Array.isArray(r.data?.items) ? r.data.items : null; };
  // One song exactly as listed there, or one that has no exact MusicBrainz recording. The answer's number names it in /v1/status.
  const grab = body => cloudPost('/v1/grab', body);
  // A song asked for with `hold` waits at the importer until you have heard it: where to hear it, and your answer.
  const hearUrl = at => /^\/v1\/hear\/[0-9a-f]{64}$/.test(at) ? RENDER + at.slice(1) : '';
  const keep = (requestNumber, yes) => cloudPost('/v1/keep', { requestNumber, keep: !!yes });
  // Creative Commons songs by style, and how the importer is doing (stock.js).
  const free = styles => cloudPost('/v1/free', { styles }), status = () => cloudPost('/v1/status');
  const cloudState = () => ({ connected: !!importerKey(), cloud, error: cloudErr, sent: sentMap(), reqId });
  const PHASE_STEP = p => /publish|encrypt|reserv|verif|check/.test(p) ? 3 : /search|soulseek|transfer|download|candidate|client/i.test(p) ? 2 : 1;
  // arrived: a song is known to be stored. One fetched from the Soulseek list is not among the requests, so they are not asked.
  async function refresh(force, arrived = false) {
    if (W.AfterhoursVault?.refresh && (force || Date.now() - lastVault > 60000) && (arrived || reqs().some(x => !inLibrary(x)))) {
      lastVault = Date.now();
      try { if (W.AfterhoursRefreshLibrary) await W.AfterhoursRefreshLibrary(); else { await AfterhoursVault.refresh(); try { render(); } catch {} } } catch {}
    }
    if (force || Date.now() - pipeAt > 30000) {
      pipeAt = Date.now();
      try { pipe = (await W.AfterhoursStats?.pipeline?.()) || null; } catch { pipe = null; }
    }
    // acquire.js owns arrival detection; nudge it so banners/notifications fire promptly.
    try { W.AfterhoursAcquire?.poll?.(); } catch {}
  }

  // Honest, pipeline-wide stage. Index into STEPS.
  const STEPS = ['Authorized', 'In pipeline queue', 'Finding on Soulseek', 'Verify & encrypt', 'In your library'];
  function stage(x) {
    if (!importerKey()) return { i: 0, note: 'Connect cloud downloads above and this song starts downloading straight away.', scan: false };
    const s = sentMap()[reqId(x)];
    if (!s) return { i: 0, note: cloudErr || 'Sending to the cloud importer…', scan: true };
    if (s.error) return { i: 0, note: 'Not accepted: ' + s.error, scan: false, retry: true };
    const job = cloud?.job, n = s.number;
    if (job && job.requestNumber === n && cloud.busy) {
      const pct = Number.isFinite(job.transferPercent) ? ' · ' + job.transferPercent.toFixed(0) + '%' : '';
      return { i: PHASE_STEP(job.phase), note: 'Downloading now · ' + job.phase + pct, scan: true };
    }
    if (job && job.requestNumber === n && job.phase === 'published') return { i: 3, note: 'Published ' + (job.quality || '') + ' · adding to your library…', scan: true };
    const pos = (cloud?.queue || []).indexOf(n);
    if (pos >= 0) return { i: 1, note: 'Queued in the cloud · ' + (pos === 0 ? 'next up' : pos + ' ahead of it'), scan: true };
    const last = (cloud?.recentAttempts || []).find(a => a.requestNumber === n);
    if (last?.error) return { i: 1, note: 'Last try failed: ' + last.error, scan: false, retry: true };
    if (cloudErr) return { i: 1, note: cloudErr, scan: true };
    return { i: 1, note: cloud ? 'Sent to the cloud importer · waiting for an update' : 'Sent · checking the cloud importer…', scan: true, retry: !!cloud && !polling };
  }

  function stepsHTML(cur, done) {
    return '<div class="trk-steps">' + STEPS.map((s, i) => {
      const cls = done || i < cur ? 'done' : i === cur ? 'now' : '';
      return `<div class="trk-step ${cls}"><i>${done || i < cur ? '✓' : i + 1}</i>${s}</div>`;
    }).join('') + '</div>';
  }

  function paintTracker(wrap) {
    const typing = [...wrap.querySelectorAll('input,textarea')].some(i => i === doc.activeElement || i.value);
    if (typing) return;
    const items = reqs().slice().sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    const pending = items.filter(x => !inLibrary(x)), arrived = items.filter(x => inLibrary(x));
    const arrivals = lsGet(ARR_KEY, {});
    const now = Date.now();
    const notifState = !('Notification' in W) ? 'unsupported' : Notification.permission;
    const job = cloud?.job, active = cloud?.busy && job?.requestNumber ? (cloud.activeRecording?.title ? cloud.activeRecording.title + ' · ' : '') + job.phase : '';
    const live = !importerKey()
      ? `<span class="trk-dot"></span><b>Cloud downloads not connected</b><span class="muted">· paste your importer key once and every request downloads on its own</span><form class="trk-key" data-trk-key><input type="password" autocomplete="off" placeholder="Importer key" aria-label="Importer key" required><button class="trk-btn go">Connect</button></form>`
      : `<span class="trk-dot ${cloudErr ? 'off' : 'on'}"></span><b>Cloud downloads on</b><span class="muted">· ${E(cloudErr || (active ? 'downloading: ' + active : cloud ? 'idle' : 'checking…'))}${cloud?.queue?.length ? ' · ' + cloud.queue.length + ' queued' : ''}</span><button class="trk-btn" data-trk-forget>Forget key</button>`;
    const stat = (v, l) => `<div class="trk-stat"><b>${v ?? '—'}</b><small>${l}</small></div>`;
    wrap.innerHTML = `
<div class="trk-top"><h2>Your <span>requests</span></h2><button class="trk-btn" data-trk-refresh>↻ Refresh</button><button class="trk-x" aria-label="Close">✕</button></div>
<div class="trk-live" aria-live="polite">${live}</div>
<form class="trk-live trk-yt" data-trk-yt><span style="font-size:18px">◉</span><b>Inhale from YouTube</b><span class="muted">· paste a video link and we fetch that song in full quality</span><div class="trk-key"><input type="url" inputmode="url" placeholder="https://youtu.be/…" aria-label="YouTube link"><button class="trk-btn go">Inhale</button></div></form>
${notifState === 'default' ? '<div class="trk-notif"><span>Get a notification the moment a song lands in your library.</span><button class="trk-btn go" data-trk-notify>Turn on</button></div>' : notifState === 'denied' ? '<div class="trk-notif"><span>Notifications are blocked for this site — you will still see an in-app banner. Enable them in browser settings to get alerts.</span></div>' : ''}
<div class="trk-pipe">${stat(pending.length, 'waiting for you')}${stat(arrived.length, 'arrived')}${stat(cloud ? (cloud.queue?.length || 0) : null, 'queued in cloud')}${stat(cloud ? (cloud.busy ? 1 : 0) : null, 'downloading now')}${stat(cloud?.catalogue?.tracks, 'songs in cloud')}</div>
<div class="trk-h">In progress · ${pending.length}</div>
${pending.length ? pending.map(x => {
      const since = x.updatedAt ? now - x.updatedAt : NaN;
      const st = stage(x);
      const isNew = highlight ? x.id === highlight : (x.updatedAt && now - x.updatedAt < 20000);
      return `<div class="trk-card${isNew ? ' new' : ''}"><div class="row"><div><strong>${E(x.title)}</strong><small>${E(x.artist)}${x.album ? ' · ' + E(x.album) : ''}${x.duration ? ' · ' + (typeof fmt === 'function' ? fmt(x.duration) : Math.round(x.duration) + 's') : ''}</small></div><div class="trk-time">⏱ <span data-since="${x.updatedAt || ''}">${ago(since)}</span><small>since requested</small></div></div>${stepsHTML(st.i, false)}<div class="trk-bar${st.scan ? ' scan' : ''}"><span style="width:${(st.i / (STEPS.length - 1)) * 100}%"></span></div><div class="trk-note">${E(st.note)}${st.retry ? ` <button class="trk-btn" data-trk-retry="${E(reqId(x))}">↻ Try again</button>` : ''}</div></div>`;
    }).join('') : '<div class="trk-empty">Nothing in flight. Search for any song — if it’s not in your library, tap <b>Get</b> and it will show up here.</div>'}
${arrived.length ? `<div class="trk-h">Arrived · ${arrived.length}</div>` + arrived.slice(0, 30).map(x => {
      const at = arrivals[markOf(x)], took = at && x.updatedAt ? at - x.updatedAt : NaN;
      return `<div class="trk-card"><div class="row"><div><strong>${E(x.title)}</strong><small>${E(x.artist)}${x.album ? ' · ' + E(x.album) : ''}</small></div><div class="trk-time">${Number.isFinite(took) ? '✓ took ' + ago(took) : '✓ in library'}<small>${at ? 'landed ' + ago(now - at) + ' ago' : ''}</small></div></div>${stepsHTML(4, true)}<div class="trk-note"><button class="trk-btn go" data-trk-play="${E(reqId(x))}">▶ Play</button></div></div>`;
    }).join('') : ''}
<p class="trk-foot">Requests go straight to your cloud importer, which downloads them one after another (no daily limit) and publishes each to your encrypted vault. The pipeline only shares counts (never titles or peers) for privacy, so the active stage is pipeline-wide. “In your library” is confirmed per song from your encrypted vault. This page refreshes itself every 15 seconds.</p>`;
  }

  function openTracker(id) {
    highlight = id || null;
    const el = overlay(wrap => {
      const paint = () => { if (openEl) paintTracker(wrap); };
      paint();
      wrap.addEventListener('click', async e => {
        if (e.target.closest('.trk-x')) return closeOverlay();
        if (e.target.closest('[data-trk-refresh]')) { const b = e.target.closest('button'); b.textContent = '↻ Refreshing…'; await refresh(true); paint(); return; }
        if (e.target.closest('[data-trk-notify]')) { await askNotify(); paint(); return; }
        if (e.target.closest('[data-trk-forget]')) { localStorage.removeItem(KEY_LS); cloud = null; paint(); return; }
        const rt = e.target.closest('[data-trk-retry]');
        if (rt) { rt.textContent = 'Sending…'; await retry(rt.dataset.trkRetry); paint(); return; }
        const p = e.target.closest('[data-trk-play]');
        if (p) { const x = reqs().find(x => reqId(x) === p.dataset.trkPlay && inLibrary(x)), t = x && inLibrary(x); if (t) { try { playTrack(t); } catch {} closeOverlay(); } }
      });
      wrap.addEventListener('submit', e => {
        const y = e.target.closest('[data-trk-yt]'); if (y) { e.preventDefault(); const v = y.querySelector('input').value.trim(); closeOverlay(); W.AfterhoursInhale?.open?.(v); return; }
        const f = e.target.closest('[data-trk-key]'); if (!f) return;
        e.preventDefault(); const v = f.querySelector('input').value.trim(); if (!v) return;
        lsSet(KEY_LS, v); cloudErr = ''; f.querySelector('input').value = ''; f.querySelector('input').blur(); paint(); sendPending().then(() => pollCloud(true)).then(paint);
      });
      repaintFn = paint;
      refresh(true).then(paint); pollCloud(true);
      let n = 0;
      tick = setInterval(() => {
        if (!openEl) return;
        wrap.querySelectorAll('[data-since]').forEach(el => { const t = Number(el.dataset.since); if (t) el.textContent = ago(Date.now() - t); });
        if (++n % 15 === 0 && !doc.hidden) refresh(false).then(paint);
      }, 1000);
    });
    if (el) el.dataset.kind = 'tracker';
  }

  // ---------- notifications ----------
  async function askNotify() {
    if (!('Notification' in W)) return 'unsupported';
    if (Notification.permission !== 'default') return Notification.permission;
    try { return await Notification.requestPermission(); } catch { return 'default'; }
  }
  async function systemNotify(title, body, onclick) {
    if (!('Notification' in W) || Notification.permission !== 'granted') return false;
    const opts = { body, icon: 'icon-192.png', badge: 'icon-192.png', tag: 'afterhours-arrival-' + title };
    try { const n = new Notification(title, opts); n.onclick = () => { W.focus(); onclick?.(); n.close(); }; return true; } catch {}
    try { const reg = await navigator.serviceWorker?.ready; if (reg?.showNotification) { await reg.showNotification(title, opts); return true; } } catch {}
    return false;
  }
  function banner(t, lib) {
    doc.querySelectorAll('.trk-land').forEach(n => n.remove());
    const d = doc.createElement('div');
    d.className = 'trk-land'; d.setAttribute('role', 'status');
    d.innerHTML = `<span style="font-size:22px">🎉</span><div><b>${E(t.title)}</b> just landed<small>${E(t.artist)} · now in your library</small></div><button class="trk-btn go">▶ Play</button><button class="trk-x" aria-label="Dismiss" style="width:36px;min-height:36px">✕</button>`;
    d.querySelector('.go').onclick = () => { try { playTrack(lib || t); } catch {} d.remove(); };
    d.querySelector('.trk-x').onclick = () => d.remove();
    doc.body.appendChild(d);
    setTimeout(() => d.remove(), 15000);
  }
  function arrived(t, request = t) {
    const lib = isPlayable(t) ? t : inLibrary(t) || t, map = lsGet(ARR_KEY, {}), k = markOf(request);
    if (!map[k]) { map[k] = Date.now(); lsSet(ARR_KEY, map); }
    banner(t, lib);
    if (doc.hidden || !doc.hasFocus?.()) systemNotify('🎶 ' + t.title + ' is ready', (t.artist || '') + ' · now in your Afterhours library. Tap to play.', () => { try { playTrack(lib); } catch {} });
    if (openEl && openEl.dataset.kind === 'tracker') paintTracker(openEl.firstChild);
  }

  // After a request is saved: ask for notification permission (user gesture) and open the tracker.
  q('#saveDiscoveryRequest')?.addEventListener('click', () => {
    const before = new Set(reqs().map(x => x.id));
    const licensed = q('#discoveryLicense')?.checked;
    if (licensed && 'Notification' in W && Notification.permission === 'default') askNotify();
    setTimeout(() => {
      const added = reqs().find(x => !before.has(x.id));
      if (added || (licensed && !q('#discoveryDialog')?.open)) openTracker(added?.id);
    }, 60);
  });

  // ---------- load timer chip ----------
  const chips = [];
  function mountChips() {
    const spots = [[q('#miniArtist'), 'after'], [q('#nowQuality'), 'before']];
    for (const [el, where] of spots) {
      if (!el || el.parentNode.querySelector(':scope > .ldt')) continue;
      const c = doc.createElement('span'); c.className = 'ldt'; c.hidden = true; c.setAttribute('aria-live', 'off');
      el[where](c); chips.push(c);
    }
  }
  mountChips();
  let load = null, loadRaf = 0;
  const loadHist = [];
  const setChips = (cls, text, title) => chips.forEach(c => { c.hidden = false; c.className = 'ldt ' + cls; c.textContent = text; c.title = title || ''; });
  function loadingFrame() {
    if (!load || load.done) return;
    setChips('loading', 'Loading ' + ((performance.now() - load.start) / 1000).toFixed(1) + ' s', 'Time since you pressed play');
    loadRaf = setTimeout(loadingFrame, 100);
  }
  W.addEventListener('afterhours:loadstart', e => {
    const d = e.detail || {};
    clearTimeout(loadRaf);
    load = { id: d.id, start: Number.isFinite(d.start) ? d.start : performance.now(), done: false };
    loadingFrame();
  });
  W.addEventListener('afterhours:loaded', e => {
    const d = e.detail || {};
    if (!load || (d.id && load.id && d.id !== load.id)) load = { id: d.id };
    load.done = true; clearTimeout(loadRaf);
    const ms = Number(d.ms);
    if (!Number.isFinite(ms)) return;
    setChips('done', 'Loaded in ' + secs(ms), 'Measured from pressing play to audio starting');
    loadHist.unshift(ms); loadHist.length = Math.min(loadHist.length, 20);
  });
  W.addEventListener('afterhours:loadfail', () => { if (load) load.done = true; clearTimeout(loadRaf); setChips('fail', 'Couldn’t load'); });

  // ---------- features page ----------
  const F = [
    ["Music DNA", [
      ["✦", "Taste Journal", "Explore monthly and yearly listening, replay your top tracks, and keep dated notes.", "guide-Journal", null, null, "Open each finding to see recorded plays. Manual entries stay in local storage. Encrypt a portable backup to restore them on this same site."],
      ["◎", "Music DNA", "Your profile combines listening records with sound measurements. Fixed rules assign the labels. No AI prompt or mood prediction is involved.", "music-profile", null, null, "The player merges synced and local journal entries, counts each event once and keeps the longer listening time when copies differ. Only available events with positive listening time count. Older plays may still appear in lifetime totals."],
      ["◷", "Listening time and top songs", "Tracks and artists rank by total listening time. Ten seconds before a skip adds ten seconds. A full four-minute listen adds four minutes.", "music-profile", null, null, "Choose 7, 30, 90 or 365 days to compare with the preceding period of equal length. A jump from 2 hours to 3 hours is +50%. All uses every available event. Missing older history can distort comparisons."],
      ["↻", "Repeat starts · On repeat", "Count the starts beyond the first for each track in the selected period. Divide by all starts.", "music-profile", null, null, "10 starts across 6 different tracks give 4 repeat starts, or 40%. That earns On repeat. The repeat button itself has no effect on the calculation. All listening labels need at least 5 starts."],
      ["☾", "Night share · Night owl", "Night runs from 10 pm up to 5 am local time. Night owl appears when at least half of listening time falls in that group, after 5 starts.", "music-profile", null, null, "Each play contributes all its seconds to the hour when it started. A song started at 9.59 pm counts toward the 9 pm bar even if it ends after 10. The tallest bar is your peak start hour."],
      ["✓", "80% heard · Full-track listener", "A play qualifies if you heard at least 80% of the track and the journal did not flag an early skip. Plays without a known duration are excluded.", "music-profile", null, null, "A five-minute track qualifies at four minutes. Full-track listener needs 5 or more plays with known durations and at least 80% qualifying plays. Four qualifying plays out of five meet both thresholds."],
      ["✦", "Wide explorer", "The player divides the number of distinct artist names by total starts. A ratio of 60% or more earns this label after 5 starts.", "music-profile", null, null, "Six different artists in ten starts meet the threshold. Missing artist names still add starts. You can earn several labels together. Learning your sound means fewer than 5 starts. Mixed listening means no label matched."],
      ["∿", "Sound signature · BPM, energy and key", "Listening time weights the tempo and energy averages. The key with the most listening time wins. Each metric uses only tracks with that measurement.", "music-profile", null, null, "One minute at 90 BPM plus three at 130 BPM gives 120 BPM. Energy reflects audio intensity. It cannot tell how you felt. Beat detection can return half or double the tempo."],
      ["◌", "Why is my score blank?", "A dash means the player lacks a usable measurement. Coverage is the share of listening time with at least one sound measurement.", "music-profile", null, null, "Music DNA uses measured Sonic DNA features and skips placeholder estimates. Uncertain keys stay blank. Analyze local library covers demos and local files. For streams, check Live audio analysis in Settings. On iPhone this can interrupt playback when the screen locks."],
      ["↓", "Wrapped poster", "Select a time window, press Refresh and save a poster with your listening time, labels and top tracks.", "music-profile", null, null, "The totals update while music plays. Refresh recalculates the rankings and labels. The helix is decorative, with brighter lines for busier hours. The downloaded image contains track and artist names."]
    ]],
    ["Listening tools", [
      ["∿", "Energy arc", "Set three energy targets, choose a tempo and pin your favorite transitions.", "guide-Arc", null, null, "Rebuild changes unpinned slots. Each transition shows its tempo change when both tracks have measured tempos. Pins last for this visit."],
      ["◷", "Listening eras", "Revisit a month, see which artists rose and save a past session.", "guide-Eras", null, null, "Listening time names each era. Album suggestions exclude tracks in the available history. Notes stay in local browser storage without encryption."],
      ["▦", "Pulse · Listening calendar", "Tap a day to replay it or save its songs. Top tracks and Lost rotation cover the selected six-week window.", "guide-Pulse", null, null, "Days use local start times. Compare the final seven days with the previous seven. Lost rotation collects songs from the first five weeks that you did not start in the last week. Play and save use the first 50 available tracks."],
      ["◉", "Daily Radio", "Choose Your hour, Sunday reads, Deep work, Training or After midnight. Tune discovery, snooze a pick until tomorrow or save a playlist.", "guide-Radio", null, 1, "The last 90 days of listening, favorites, early skips and measured energy shape your station. Familiar, Blend and Explore aim for 0%, 35% and 75% tracks with no recent plays that are outside your favorites. The rest of your library fills gaps."],
      ["◉", "Listening room", "Tap the vinyl to play or pause. Drag across the waveform or timeline to seek. Tap a synced lyric to jump to that line.", "listening-room", null, null, "Mark saves a position on this browser. Set A and B at least half a second apart to repeat a passage. Seeking outside clears the loop. Track-end sleep and A–B looping cancel each other. Streams use a timeline."],
      ["⇄", "Mix lab", "Alternates favorites with tracks outside your recent history and tries to vary the artist. Remix makes a new selection.", "mix-lab", null, null, "The mix uses up to 20 unique tracks. Recently played songs fill remaining spaces. If personal tracks are available, demos drop out. Save playlist keeps the selection. Manual queue items keep priority."],
      ["↶", "Replay · Time machine", "Pick a date to see starts in chronological order. Replay day plays available tracks in that order.", "guide-Replay", null, null, "A memory capsule belongs to the selected song. Notes and photos stay in local browser storage without separate encryption. Clearing site data can erase them."],
      ["✧", "Music map", "Tempo sets the angle, energy sets distance from the center and musical key sets color. Gray dots lack analysis.", "guide-Map", null, 1, "The map shows up to 1,200 tracks. Drag to rotate and tap a dot to play. Perspective changes apparent distances. Gray dots use placeholder positions."],
      ["∞", "Infinite DJ", "Builds a set of up to 40 tracks with energy measurements. Each next pick favors similar tempo, energy and compatible keys.", "guide-DJ", null, 1, "Tap cadence to set a workout BPM. The DJ gives closer tempos extra weight and leaves out tracks without BPM. It orders songs without changing their recorded speed."],
      ["✺", "Worlds", "Swipe or select a scene. Freeze pauses the motion while the music keeps playing.", "guide-Worlds", null, null, "The streaming player supplies live energy when available. Otherwise it can animate from tempo estimates. Motion alone does not prove live analysis is running."],
      ["♫", "Studio · Karaoke and pitch", "Render mix applies temporary effects to supported local audio. Center cut reduces sound shared by both stereo channels, including some instruments.", "guide-Studio", null, null, "Use headphones and choose a target note. The microphone score measures pitch closeness to that note across octaves. It does not compare your entire performance to the singer. Word timing is estimated from synced lines."],
      ["◴", "Sessions · Focus and drive", "Deep work runs for 25 minutes and Sunday ritual for 45. Lower-energy tracks go first and playback pauses at the end.", "guide-Sessions", null, null, "Background tabs can delay timers. Drive mode offers large controls. Set it up while stationary. Optional voice recognition may use your browser provider’s servers."],
      ["⇆", "Connect · Duet and Blend", "Pair two trusted devices on the same network. The host creates an offer. The guest answers it. The host applies the answer.", "guide-Connect", null, null, "In Duet, each person gets one vote per song. Only the host adds picks to the queue and can enable guest controls. Both can opt in to compare up to 30 favorites each. Overlap counts shared title and artist pairs divided by all distinct pairs. Listen along matches local titles and artists, so timing can drift. Blend shares up to 100 favorite titles and artists when requested. Keep codes private and disconnect when finished."]
    ]],
    ['Brain', [
      ['✦', 'Brain — AI music companion', 'Chat with an AI that knows your library, what’s playing, Up Next and your recorded listening. It plays and queues from your library, builds playlists from measured energy and tempo, tells the story behind a song, reads your taste and suggests real recordings to find (which still go through Search → Get for your OK). ⌘I, the ✦ Brain chip, or “Ask Brain” in ⌘J. Runs through your own LLM gateway.', 'brain', null, 1],
      ['◎', 'Brain-powered DJ', 'With Brain connected, the DJ reads your request in your own words and you can steer it by typing (“darker”, “90s only”, “build to a peak”). The Brain turns words into measured targets; the DJ still picks real measured tracks. Ask the Brain chat to “be my DJ” and it starts a session.', null, null, 1],
      ['⌘', 'Brain in Oracle', 'Oracle (⌘K) gets a ✦ Brain row: the AI reads the whole request, then Oracle builds a harmonically ordered flow from measured tracks.', 'oracle', null, 1],
      ['⟲', 'Last played on every device', 'The app opens on the song you last played on any of your devices, paused where you left it, instead of a demo track. Synced end-to-end encrypted with your vault key; it never autoplays or replaces a song you already started.', null, null],
      ['☁', 'Encrypted keychain', 'Paste the Brain token and importer key once. They are encrypted on your device with a key that only exists inside your passphrase-locked vault, stored as ciphertext, and restored automatically on every device where you unlock your library.', null, null]
    ]],
    ['Getting music', [
      ['⇣', 'Search → Get', 'Search any song. If it isn’t in your library you get ranked MusicBrainz matches (originals first, karaoke/covers filtered) and a Get button that asks for your explicit authorization.', null, null],
      ['⌕', 'Search everything, one-tap play', 'Type in the search box and see every song, artist and album out there (Apple Music catalogue, with cover art), not only your library. Tap a song you don’t have: it is matched to the exact MusicBrainz recording, sent to the cloud importer at once, and plays the moment it lands. Typing wakes the importer and logs Soulseek in ahead of time.', null, null, 1],
      ['◉', 'Inhale from YouTube', 'Paste a YouTube link (⌘V anywhere, the search box, or the Requests page). It finds the exact recording on MusicBrainz; tap Get and the cloud importer fetches it from Soulseek (FLAC when available).', 'inhale', '⌘V'],
      ['◷', 'Request tracker', 'Opens right after you request a song: live stepper, time since requested, real pipeline status (online, queue, downloading, disk) and every arrival with how long it took.', 'requests', null, 1],
      ['🔔', 'Arrival notifications', 'A banner — and a system notification when allowed — the moment a requested song lands in your library, with a one-tap Play.', null, null, 1],
      ['◎', 'Discovery Radar', 'New music picked for you from public metadata and your taste, ready to request.', 'radar', null, 1],
      ['✎', 'Beyond your library', 'Explore by artist or songwriter, read verified writing credits and jump between writers (For you → Beyond your library).', null, null],
      ['⬆', 'Lossless upgrades', 'A careful pass replaces compressed copies with verified FLACs when an exact match appears; nothing is ever downgraded or deleted unverified.', null, null],
      ['▮', 'Incoming tray', 'A floating pill shows how many requests are on the way. Tap it to open the request tracker.', null, null]
    ]],
    ['Playback', [
      ['⚡', 'Load timer', 'The player shows a live “Loading 1.2 s” counter while a song starts and then “Loaded in X s” — measured, never estimated.', null, null],
      ['♫', 'Encrypted cloud streaming', 'Original lossless or verified 320 kbps audio streamed in bounded encrypted segments, decrypted on your device, with an automatic compatibility fallback.', null, null],
      ['⏭', 'Smart prefetch', 'The next songs are loaded ahead in the order they will really play, shuffle included, and dropped when you change the queue. Set how much in Settings → Playback and storage.', null, null, 1],
      ['∞', 'Gapless and crossfade', 'On computers songs follow each other without a gap, or blend over 1–12 seconds. Same-album neighbours are never blended.', null, null, 1],
      ['⤓', 'Keep offline', 'Keep songs from your vault on this device from a song’s ··· sheet. They stay encrypted, and the app itself opens offline.', null, null, 1],
      ['◷', 'Playback diagnostics', 'Measured start times, cache use, prefetch queue, retries and an event log, in Settings → Playback and storage.', null, null, 1],
      ['⚡', 'Instant start', 'Songs you replay, touch, or are likely to play next are kept encrypted on this device (up to 400 MB), so they start in milliseconds instead of downloading first.', null, null, 1],
      ['↻', 'Queue, shuffle, repeat, favorites', 'Everything you expect, plus playlists, a playback queue and a sleep timer (15–60 min or end of track).', null, null],
      ['❝', 'Synced lyrics', 'Import .lrc files or opt in to automatic LRCLIB lyrics verified by duration, cached on device. “Wrong lyrics?” and paste-your-own.', null, null],
      ['🎤', 'Karaoke', 'Takes every voice out of the song that is playing and keeps the music, on your device, and fills in the lyrics word by word. The first time it gets the vocal remover, about 37 MB. Keep a little of the singer as a guide with the Singer slider. Older browsers get a basic filter.', 'karaoke', null, 1],
      ['◍', 'FX Rack', 'Slowed + reverb, nightcore, 8D orbit, lo-fi tape, bass boost, underwater, concert hall and radio with rotary knobs.', 'fx', null],
      ['⏭', 'Lock-screen skip buttons', 'Lock screen, Control Center, AirPods and CarPlay show previous/next track (not ±10 s) with a live scrubber.', null, null],
      ['⇆', 'Swipe the mini player', 'Swipe ← for next, → for previous, ↑ to open Now Playing. Hold ▶ to talk.', 'pocket', null],
      ['♥︎', 'Double-tap to love', 'Double-tap the Now Playing cover to favorite it, with a heart burst.', null, null],
      ['◎', 'Hold & spin to scratch', 'Hold the Now Playing cover, then spin it like a record to scrub (one turn = 12 s).', null, null],
      ['✋', 'Gesture Deck', 'Full-screen eyes-free pad: tap play/pause, swipe skip/love/close, hold to hear what’s playing, two fingers for voice. Keeps the screen awake.', 'pocket', null],
      ['🎙', 'Voice control', '“next”, “play Arijit”, “skip 30 seconds”, “what’s playing”, plus everything Ask understands (“calmer”, “sleep in 20”).', 'pocket', null, 1],
      ['⤓', 'Flip to pause', 'Opt-in: put the phone face down to pause; pick it up to resume.', 'pocket', null],
      ['🎲', 'Shake to shuffle', 'Opt-in: three sharp shakes jump to a random song.', 'pocket', null],
      ['👟', 'Tempo Sync', 'Opt-in: counts your steps and queues the next track whose measured BPM matches your pace. Never uses estimated BPM.', 'pocket', null, 1],
      ['⟲', 'Resume long mixes', 'Tracks over 10 minutes pick up where you stopped.', null, null, 1],
      ['📱', 'Installable app', 'Add to Home Screen for a full-screen app with lock-screen controls, safe areas, thumb-friendly nav and no accidental zoom.', null, null]
    ]],
    ['Intelligence', [
      ['⌘', 'Ask Oracle', 'Fuzzy search plus natural-language vibes (“chill late night 30 min”, “120 bpm hype”). Shows how it read you, then builds a Flow-ordered queue.', 'oracle', '⌘K', 1],
      ['⌥', 'Ask Afterhours', 'Command palette: “more like this”, “calmer”, “sleep in 20”, “what did I play last night”, “top artists this month”, “dj <request>”.', 'ask', '⌘J', 1],
      ['∞', 'Flow ∞ next-song doors', 'Up next opens four doors — Stay in it, Lift/Ease, Story thread (lyrics), Rediscover — scored on measured key/tempo/energy, lyric themes and shared words, ✦ Brain mood reads, tags, and what you finish or played next before. Type a thought (“rain”, “gym”) to steer; a “What’s next?” card appears 30 s before a song ends. Learns from every door you pick.', null, null, 1],
      ['〜', 'Flow ordering', 'Queues move by harmonic Camelot neighbours, tempo proximity and an energy arc so transitions feel mixed.', null, null, 1],
      ['◐', 'Sonic DNA', 'On-device analysis of tempo, key/mode, energy, brightness and danceability. Unanalysed tracks show “—”, never guesses.', null, null, 1],
      ['◑', 'Your Sound', 'Explore the sound of your listening history. Music DNA explains your habits over a chosen period. Sonic DNA describes each recording. Taste DNA visualizes the tracks you play most.', 'sound', null, 1],
      ['✳︎', 'Soundprint', 'Privately learns which tempo/energy/key moves you finish versus skip by hour and session momentum; powers smart shuffle, Oracle and Radar.', null, null, 1],
      ['◬', 'Foresight', 'Predicted finish chance for every Up Next track, “Tune up queue” with confirm-first swaps, risk dots and Auto-Level. On supported browsers, Auto-Level reduces louder measured tracks toward −18 dBFS RMS without boosting quiet songs. Change it in Settings. iPhone and iPad use device volume.', 'foresight', null, 1],
      ['〰', 'Vibe Pad', 'Draw a line across energy × mood and the queue follows it with harmonic steps and artist spacing.', 'vibepad', null, 1],
      ['🎧', 'Personal DJ', 'DJ sessions you can steer, with confidence labels on every pick.', null, null, 1],
      ['⤳', 'Journey engine', 'Learned transitions, pins and session shape in Up next.', null, null, 1],
      ['⚖', 'Adaptive sessions & Mixes', 'Balanced / Explore / Rediscover sessions and Fresh finds, Heavy rotation, Lost in the stacks, Wild card mixes — explainable, reroll, save as playlist.', null, null, 1],
      ['📻', 'Artist Radio', 'Queues related artists and tracks from your shared playlists.', null, null, 1],
      ['✣', 'Taste rules', 'More / Less / Hide / Reset per recording plus saved dynamic rules by quality, history, credits and favorites. Fully reversible with taste undo.', 'taste-rules', null, 1],
      ['⧉', 'Connections graph', 'Your personal music graph with provenance on every edge.', null, null, 1],
      ['🩺', 'Library audit', 'Library health checks and upgrade suggestions.', null, null, 1],
      ['⇄', 'Connected flows', 'Every song links to its artist, album, playlists and queue: one ··· sheet (Play next, queue, favorite, add to or create playlists), playlist pages with play/shuffle/rename/delete, drag to reorder or add, “Playing from” that next/previous follow, a full Up next, search shortcuts and Undo on every removal.', null, null, 1]
      ['▦', 'Playlists page & editing', 'A Playlists page (phone tab and sidebar) with Favorites, Recently played, sorting and Import; Add songs with search and suggestions; Select (long-press on phone) to add, queue, move up/down or remove many songs at once; Duplicate playlists.', null, null, 1],
      ['⌫', 'Remove songs from the app', 'Hide any song from Afterhours from its ··· menu or a selection, with Undo. Restore from Settings → Removed songs. Your private vault copy is never deleted.', null, null, 1],
    ]],
    ['New music & podcasts', [
      ['↗', 'Trending', 'What people play most where you live, with artists you play first and songs that are new or climbing marked. Famous now on Home shows the ones you do not have. Without your importer it shows what people buy most. Hear 30 seconds, put it on your list, buy the file and add it to your vault. Also full free songs from independent artists on Audius.', null, null],
      ['◉', 'Podcasts', 'Search and follow shows, stream any episode, change the speed, save for offline, and go on where you stopped on any device. New episodes come by themselves.', null, null],
      ['⇪', 'Add whole albums', 'Drop files, a folder or the zip from Bandcamp into Add music. They are stored encrypted in your vault.', null, null]
    ]],
    ['Memory & stats', [
      ['◴', 'Memory', 'Real listening across 7/30/90/365 days: minutes, starts, completion, skips, FLAC time, P50/P90 startup, listening hours, writer/genre affinity. Replay sessions.', 'memory', null, 1],
      ['✦', 'Your year', 'Yearly replay, backup/restore and deletion controls for your data.', 'yearbook', null],
      ['⧖', 'Taste DNA', 'Each rung represents a track ranked by play count. Drag the helix and tap a rung for details. Dimmed tracks are unplayed previews. For rankings by time heard, open Music DNA.', 'dna', null, 1],
      ['⟲', 'Time Warp', 'Fly through a tunnel of every recorded play — depth is time, angle is hour — and replay any star.', 'warp', null],
      ['📓', 'Listening Journal', 'Encrypted minutes, starts and daily rhythm synced between your devices; seven-day chart, artist constellation, Learning Signals.', null, null],
      ['⇆', 'Continuity', 'Opt-in encrypted cross-device resume — pick up where you left off.', null, null]
    ]],
    ['Immersive', [
      ['◉', 'The Void', 'Fullscreen audio-reactive WebGL scenes (Nebula, Warp Tunnel, Liquid Chrome, Kaleido) with kinetic lyrics.', 'void', 'V'],
      ['✺', 'Sonic Galaxy', 'Your library as a 3D star map by sound, artist or time, with the queue as a flight path.', 'galaxy', 'G'],
      ['❂', 'Lucid', 'Aurora, Synth grid, Crystal and Ink shader dreamscapes driven by bass, mids, treble and beat.', 'lucid', null],
      ['❝', 'Lyric Lens', 'Lyrics-first kinetic modes (Fly, Typewriter, Gravity) with a line scrubber.', 'lens', null],
      ['▦', 'Living sleeves', 'Every cover is generative art drawn from the track’s measured sound.', null, null, 1],
      ['◌', 'Living stage & ambient colour', 'Audio-reactive ink backdrop and an interface accent that follows the playing track. Vivid or Calm.', null, null]
    ]],
    ['Privacy & security', [
      ['🔒', 'Encrypted vault', 'AES-GCM encrypted audio and index; your passphrase (PBKDF2, 600k iterations) never leaves the device.', null, null],
      ['🔑', 'Passphrase-only login', 'The GitHub read token ships inside the app, sealed with your passphrase. A new device only asks for the passphrase; "Use a different token" is still there if you rotate it.', null, null],
      ['📌', 'Remember this device', 'Credentials saved encrypted on this browser only; lock & forget any time in Settings.', null, null],
      ['🛡', 'Counts-only pipeline status', 'The pipeline publishes encrypted counts — never titles, peers or paths.', null, null],
      ['✋', 'Authorization first', 'Nothing is downloaded without your explicit per-recording authorization and exact metadata.', null, null]
    ]]
  ];
  function openFeatures() {
    overlay(wrap => {
      let filter = '', cat = 'All';
      const cats = ['All', 'Smart', ...F.map(s => s[0])];
      const hubIds = new Set((W.AfterhoursHub?.items?.() || []).map(x => x.id));
      wrap.innerHTML = `<div class="trk-top"><h2>Everything <span>Afterhours</span> can do</h2><button class="trk-x" aria-label="Close">✕</button></div><input class="feat-search" type="search" placeholder="Search features…" aria-label="Search features"><div class="feat-chips">${cats.map(c => `<button data-cat="${E(c)}" aria-pressed="${c === 'All'}">${c === 'Smart' ? '✦ Intelligent' : E(c)}</button>`).join('')}</div><div class="feat-grid"></div><p class="trk-foot">${F.reduce((n, s) => n + s[1].length, 0)} features · ✦ marks smart tools. Brain uses your configured gateway. Music DNA calculates your profile in this browser.</p>`;
      const grid = wrap.querySelector('.feat-grid');
      const paint = () => {
        const f = filter.toLowerCase();
        grid.innerHTML = F.map(([sec, list]) => {
          const rows = list.filter(([, name, desc, , , ai, more = '']) => (cat === 'All' || cat === sec || (cat === 'Smart' && ai)) && (!f || f.split(/\s+/).every(word => (sec + ' ' + name + ' ' + desc + ' ' + more).toLowerCase().includes(word))));
          if (!rows.length) return '';
          return `<div class="feat-sec">${E(sec)}</div>` + rows.map(([icon, name, desc, id, key, ai, more]) => `<article class="feat"><header><i>${icon}</i><b>${E(name)}</b></header><p>${E(desc)}</p>${more ? `<details${f ? ' open' : ''}><summary>How it works</summary><p>${E(more)}</p></details>` : ''}<footer>${ai ? '<span class="tag2 ai">✦ smart</span>' : ''}${key ? `<kbd>${E(key)}</kbd>` : ''}${id && (hubIds.has(id) || id === 'requests' || (id.startsWith('guide-') && doc.getElementById('go'+id.slice(6)))) ? `<button data-open="${E(id)}">Open</button>` : ''}</footer></article>`).join('');
        }).join('') || '<div class="trk-empty" style="grid-column:1/-1">No feature matches that.</div>';
      };
      paint();
      wrap.querySelector('.feat-search').addEventListener('input', e => { filter = e.target.value; paint(); });
      wrap.addEventListener('click', e => {
        if (e.target.closest('.trk-x')) return closeOverlay();
        const c = e.target.closest('[data-cat]');
        if (c) { cat = c.dataset.cat; wrap.querySelectorAll('[data-cat]').forEach(b => b.setAttribute('aria-pressed', String(b === c))); return paint(); }
        const o = e.target.closest('[data-open]');
        if (o) { const id = o.dataset.open; closeOverlay(); if (id === 'requests') return openTracker(); if (id.startsWith('guide-')) return doc.getElementById('go'+id.slice(6))?.click(); W.AfterhoursHub?.items?.().find(x => x.id === id)?.open?.(); }
      });
    });
  }

  // ---------- Requests entry in the left sidebar (also the mobile library drawer) ----------
  function mountSideNav() {
    if (q('#requestsNav')) return true;
    const anchor = q('.sidebar .nav[data-view="studio"]') || [...doc.querySelectorAll('.sidebar .nav[data-view]')].pop();
    if (!anchor) return false;
    const b = doc.createElement('button');
    b.className = 'nav'; b.id = 'requestsNav'; b.type = 'button'; b.title = 'Requests';
    b.innerHTML = '<i>⇣</i><span>Requests</span><b class="req-badge" hidden></b>';
    b.onclick = () => { try { q('#closeLibraryDrawer')?.click(); } catch {} openTracker(); };
    anchor.insertAdjacentElement('afterend', b);
    return true;
  }
  function updateBadge() {
    const badge = q('#requestsNav .req-badge'); if (!badge) return;
    const n = reqs().filter(x => !inLibrary(x)).length;
    badge.hidden = !n; badge.textContent = n;
  }
  if (!mountSideNav()) { const mo = new MutationObserver(() => { if (mountSideNav()) { mo.disconnect(); updateBadge(); } }); mo.observe(doc.body, { childList: true, subtree: true }); setTimeout(() => mo.disconnect(), 15000); }
  setInterval(() => { if (!doc.hidden) updateBadge(); }, 4000);
  setTimeout(updateBadge, 1500);

  try { W.AfterhoursHub?.register?.({ id: 'requests', label: 'Requests', icon: '⇣', hint: 'Track songs on the way', order: 4, open: () => openTracker() }); } catch {}
  try { W.AfterhoursHub?.register?.({ id: 'features', label: 'All features', icon: 'ⓘ', hint: 'Everything Afterhours can do', order: 99, open: openFeatures }); } catch {}

  // The DNA module builds its controls after the classic scripts have loaded.
  function mountRadio() {
    const row = q('#home .dna-launch'), radio = q('#goRadio');
    if (!row || !radio || q('#dailyRadioLaunch')) return;
    const open = () => radio.click();
    const shortcut = doc.createElement('button');
    shortcut.id = 'dailyRadioLaunch';
    shortcut.type = 'button';
    shortcut.textContent = 'Daily Radio';
    shortcut.onclick = open;
    row.insertBefore(shortcut, q('#dna')?.nextSibling || null);
    W.AfterhoursHub?.register?.({id:'daily-radio', label:'Daily Radio', icon:'◉', hint:'Five stations tuned to your listening', order:5, open});
  }
  if (doc.readyState === 'complete') mountRadio();
  else doc.addEventListener('DOMContentLoaded', mountRadio, {once:true});

  // Top-bar ⓘ Features button, next to Ask / Lyrics.
  function mountFeatChip() {
    if (q('#featuresChip')) return true;
    const anchor = q('#lyricsChip') || q('#djChip') || q('#experienceAsk');
    if (!anchor) return false;
    const b = doc.createElement('button');
    b.id = 'featuresChip'; b.type = 'button'; b.className = 'feat-chip'; b.title = 'All features'; b.setAttribute('aria-label', 'All features');
    b.innerHTML = '<i aria-hidden="true">ⓘ</i><span>Features</span>';
    b.onclick = openFeatures;
    anchor.insertAdjacentElement('afterend', b);
    return true;
  }
  if (!mountFeatChip() || !q('#lyricsChip')) { const mo = new MutationObserver(() => { if (q('#lyricsChip') && q('#featuresChip') && q('#lyricsChip').nextElementSibling !== q('#featuresChip')) q('#lyricsChip').after(q('#featuresChip')); if (mountFeatChip() && q('#lyricsChip')) mo.disconnect(); }); mo.observe(doc.body, { childList: true, subtree: true }); setTimeout(() => mo.disconnect(), 15000); }

  W.AfterhoursTracker = { open: openTracker, features: openFeatures, close: closeOverlay, arrived, inLibrary, notify: askNotify, loadHistory: () => loadHist.slice(), kick, warm, soulseek, lyrics, chart, grab, keep, hearUrl, free, status, retry, cloudState, refreshLibrary: () => refresh(true, true) };
})();
