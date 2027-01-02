'use strict';
// Afterhours Yearbook: a private, story-style replay of the year from REAL recorded events, plus the
// user-initiated backup / restore / verify / deletion controls. Nothing here is sent anywhere except the
// explicit, triple-confirmed cloud delete (to the user's own Worker). Reuses AfterhoursMemory + AfterhoursStats
// public APIs lazily (they load after this file).
(function (root) {
 const PREFIX = 'afterhours:';

 /* ------------------------------------------------------------------------------------------------
  * localStorage key classification. Every key the app writes is listed explicitly (grep audit of
  * app.js get/save, stats.js, and each module's KEY constant). Anything NOT listed is "unclassified"
  * and is EXCLUDED from backups by default (fail closed), but still removed by "delete local data".
  * mode: 'include' (in backup) | 'exclude'.  merge: how a restore combines it with local data.
  * No credential is stored in localStorage at all (vault token + passphrase live only in memory or in the
  * AES-GCM-wrapped IndexedDB record 'afterhours-device-credentials'; the stats secret lives in the
  * encrypted vault catalogue and in memory). The CRED_RE guard below is a second line of defence.
  * ---------------------------------------------------------------------------------------------- */
 const KEYS = {
  // --- user data (include) ---
  'afterhours:favorites': ['include', 'union', 'Your favourites'],
  'afterhours:playlists': ['include', 'playlists', 'Your playlists'],
  'afterhours:recent': ['include', 'union', 'Recently played list'],
  'afterhours:settings': ['include', 'replace', 'Playback settings (volume, shuffle, repeat, autoplay-next, hide demo)'],
  'afterhours:listening-journal-v1': ['include', 'journal', 'Local listening journal: plays, days, events, taste feedback'],
  'afterhours:imported-metadata': ['include', 'replace', 'Imported playlist/library metadata you added'],
  'afterhours:sonic-features-v1': ['include', 'replace', 'Claude: measured sonic features (BPM/key/energy), expensive to recompute'],
  'afterhours:soundprint-v1': ['include', 'replace', 'Claude: soundprint snapshots'],
  'afterhours:radar-feedback-v1': ['include', 'replace', 'Claude: radar taste feedback (your likes/dismissals)'],
  'afterhours:journey-pins': ['include', 'replace', 'Claude: journey pins you set'],
  'afterhours:journey-shape': ['include', 'replace', 'Claude: journey shape preference'],
  'afterhours:stage-mode': ['include', 'replace', 'Claude: stage mode (Vivid/Calm) preference'],
  'afterhours:ambient': ['include', 'replace', 'Claude: ambient UI preference'],
  'afterhours:void-scene': ['include', 'replace', 'Claude: Void scene preference'],
  'afterhours:sonic-live': ['include', 'replace', 'Claude: live sonic analysis preference'],
  'afterhours:galaxy-seen-v1': ['include', 'replace', 'Claude: galaxy "seen" markers'],
  'afterhours:oracle-seen-v1': ['include', 'replace', 'Claude: oracle "seen" markers'],
  'afterhours:acquire-seen-v1': ['include', 'replace', 'Claude: acquire "seen" markers'],
  'radar-banner-v1': ['include', 'replace', 'Claude: dismissed radar banner (legacy un-prefixed key)'],
  'afterhours:taste-history-v1': ['include', 'replace', 'Taste history: your accepted/undone taste-rule changes'],
  'afterhours:taste-dismiss-v1': ['include', 'replace', 'Taste suggestions you dismissed (with expiry)'],
  'afterhours:taste-quality-v1': ['include', 'replace', 'Taste quality preference'],
  'afterhours:lyrics-offsets-v1': ['include', 'replace', 'Lyric timing you set for single songs'],
  // --- excluded ---
  'afterhours:rewinds-v1': ['exclude', null, 'Playback faults seen on this device, for diagnosis'],
  'afterhours:offline-lists-v1': ['exclude', null, 'Which playlists this device keeps offline'],
  'afterhours:jump-back-v1': ['exclude', null, 'Last playlists and albums on this device, for Home'],
  'afterhours:week-health-v1': ['exclude', null, 'Daily playback counts of this device, for the weekly note'],
  'afterhours:library-sync-v1': ['exclude', null, 'What was last synced of your favourites and playlists; rebuilt from them'],
  'afterhours:library-audit-sync': ['exclude', null, 'Library-audit sync bookkeeping, regenerated from the vault'],
  'afterhours:stats-device-v1': ['exclude', null, 'This device\'s sync identity (UUID). Restoring it onto another device would merge two devices into one history'],
  'afterhours:stats-revision-v1': ['exclude', null, 'Sync revision counter, meaningless on another device'],
  'afterhours:event-archive-pending-v1': ['exclude', null, 'Unsynced upload queue; the events themselves are in the journal'],
  'afterhours:event-archive-ack-v1': ['exclude', null, 'Upload acknowledgement bookkeeping'],
  'afterhours:person': ['exclude', null, 'Who is listening in this browser'],
  'afterhours:pass-v1': ['exclude', null, 'The still-encrypted pass of the person listening here; fetched again with their passphrase'],
  'afterhours:queue': ['exclude', null, 'Transient playback queue'],
  'afterhours:last': ['exclude', null, 'Transient last-track/position state'],
  'afterhours:starred-playlists': ['include', 'replace', 'Playlists you starred for the side menu'],
  'afterhours:pins-v1': ['include', 'replace', 'Playlists, albums and artists you pinned to Home'],
  'afterhours:podcasts-v1': ['include', 'replace', 'Podcasts you follow and your place in episodes'],
  'afterhours:drive-v1': ['include', 'replace', 'Pep talks: wins, letters, kept lines, missions'],
  'afterhours:drive-talks-v1': ['include', 'replace', 'Pep talks you kept and heard'],
  'afterhours:drive-watch-v1': ['include', 'replace', 'Places in TED videos'],
  'afterhours:pep-feed-v1': ['include', 'replace', 'Motivation videos you liked and saw'],
  'afterhours:motivation': ['include', 'replace', 'Motivation on or off'],
  'afterhours:podcast-rate': ['include', 'replace', 'Podcast speed'],
  'afterhours:want-v1': ['include', 'replace', 'Songs you want to buy'],
  'afterhours:rest-v1': ['include', 'replace', 'Songs you are resting, and the date each comes back'],
  'afterhours:onthisday-v1': ['include', 'replace', 'The most played songs of each day, for the look back on Home'],
  'afterhours:sleep-v1': ['exclude', null, 'Transient sleep-timer state'],
  'afterhours:habit-v1': ['exclude', null, 'Which songs this device keeps because you play them'],
  'afterhours:dj-settings': ['exclude', null, 'Transient DJ session state (end time)'],
  'afterhours:manifest': ['exclude', null, 'Media-server URL cache; may embed access tokens in the URL'],
  'afterhours:remote': ['exclude', null, 'Cached remote library; may reference access-tokened URLs'],
  'afterhours:radar-v1': ['exclude', null, 'Regenerable radar cache'],
  'afterhours:radar-rels-v1': ['exclude', null, 'Regenerable MusicBrainz relationship cache'],
  'afterhours:graph-v1': ['exclude', null, 'Regenerable graph cache'],
  'afterhours:perf-v1': ['exclude', null, 'Diagnostic timing measurements'],
  'afterhours:sonic-library': ['exclude', null, 'Regenerable analysis-queue state'],
  'afterhours:sonic-failed-v1': ['exclude', null, 'Analysis retry list'],
 };
 const LEGACY_UNPREFIXED = ['radar-banner-v1'];
 const CRED_RE = /token|secret|pass(word|phrase)?\b|credential|bearer|apikey|api-key/i;
 const DEVICE_ID_KEY = 'afterhours:stats-device-v1';
 // Kept by "delete local data": the device id is an identifier (not a credential) and is needed to delete this
 // device's cloud history afterwards. Credentials never live in localStorage.
 const KEEP_ON_DELETE = [DEVICE_ID_KEY];
 const FORMAT = 'afterhours-backup', VERSION = 1;

 const enc = new TextEncoder();
 const sha256hex = async s => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(s))), x => x.toString(16).padStart(2, '0')).join('');
 const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
 const parse = s => { try { return { ok: true, v: JSON.parse(s) }; } catch { return { ok: false }; } };
 const dateStamp = (d = new Date()) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
 const fileName = d => 'afterhours-backup-' + dateStamp(d) + '.json';

 function memStorage(seed = {}) {
  const m = new Map(Object.entries(seed));
  return { get length() { return m.size; }, key: i => [...m.keys()][i] ?? null, getItem: k => m.has(k) ? m.get(k) : null, setItem: (k, v) => { m.set(k, String(v)); }, removeItem: k => { m.delete(k); }, _map: m };
 }
 const ours = k => k.startsWith(PREFIX) || LEGACY_UNPREFIXED.includes(k);
 const storageKeys = st => { const out = []; for (let i = 0; i < st.length; i++) { const k = st.key(i); if (k && ours(k)) out.push(k); } return out.sort(); };
 const classify = k => { const e = KEYS[k]; if (CRED_RE.test(k)) return { mode: 'exclude', merge: null, why: 'Looks like a credential; never exported' }; return e ? { mode: e[0], merge: e[1], why: e[2] } : { mode: 'exclude', merge: null, why: 'Unclassified key: excluded by default (fail closed)', unclassified: true }; };

 /* ------------------------------------------------------------------------------------------------ backup */
 function inventory(st) {
  return storageKeys(st).map(k => { const raw = st.getItem(k) || ''; return { key: k, bytes: raw.length, ...classify(k) }; });
 }
 async function buildBackup(st = root.localStorage, now = new Date()) {
  const keys = {}, excluded = [];
  for (const row of inventory(st)) {
   if (row.mode !== 'include') { excluded.push({ key: row.key, reason: row.why }); continue; }
   const raw = st.getItem(row.key), p = parse(raw);
   keys[row.key] = p.ok ? p.v : { __raw: raw };
  }
  return { format: FORMAT, version: VERSION, createdAt: now.toISOString(), note: 'Local Afterhours data for one device. Contains no vault token, passphrase, remembered-device secret or stats secret.', keys, excluded, checksum: await sha256hex(JSON.stringify(keys)) };
 }
 const rawOf = v => isObj(v) && Object.keys(v).length === 1 && typeof v.__raw === 'string' ? v.__raw : JSON.stringify(v);

 /* ------------------------------------------------------------------------------------------------ verify */
 const SHAPES = {
  'afterhours:favorites': v => Array.isArray(v) && v.every(x => typeof x === 'string'),
  'afterhours:playlists': v => Array.isArray(v) && v.every(p => isObj(p) && typeof p.id === 'string' && typeof p.name === 'string' && Array.isArray(p.ids)),
  'afterhours:recent': v => Array.isArray(v),
  'afterhours:settings': v => isObj(v),
  'afterhours:listening-journal-v1': v => isObj(v),
 };
 async function toObject(input) {
  if (typeof input === 'string') return JSON.parse(input);
  if (input && typeof input.text === 'function') return JSON.parse(await input.text());
  return input;
 }
 // Round-trips a backup in memory (never touches real storage): parse -> restore into an empty in-memory storage
 // -> rebuild a backup from that -> compare. Reports OK or a list of problems.
 async function verifyBackup(input) {
  const problems = [], warnings = [];
  let b;
  try { b = await toObject(input); } catch (e) { return { ok: false, problems: ['Not valid JSON: ' + (e?.message || e)], warnings, summary: null }; }
  if (!isObj(b) || b.format !== FORMAT) return { ok: false, problems: ['Not an Afterhours backup (format marker missing).'], warnings, summary: null };
  if (b.version !== VERSION) problems.push('Unsupported backup version ' + b.version + ' (this build reads version ' + VERSION + ').');
  if (!isObj(b.keys)) return { ok: false, problems: [...problems, 'Backup has no keys object.'], warnings, summary: null };
  let bytes = 0;
  for (const [k, v] of Object.entries(b.keys)) {
   const c = classify(k);
   if (CRED_RE.test(k)) problems.push('Contains a credential-like key (' + k + '); refusing.');
   else if (!ours(k)) problems.push('Foreign key not in the Afterhours namespace: ' + k);
   else if (c.mode !== 'include') problems.push('Key is not restorable: ' + k + (c.unclassified ? ' (unknown to this version)' : ' (' + c.why + ')'));
   const shape = SHAPES[k];
   if (shape && !shape(v)) problems.push('Unexpected structure in ' + k + '.');
   try { bytes += JSON.stringify(v).length; } catch { problems.push('Unserialisable value in ' + k); }
   if (JSON.stringify(parse(JSON.stringify(v)).v) !== JSON.stringify(v)) problems.push('Value does not round-trip through JSON: ' + k);
  }
  if (typeof b.checksum !== 'string') warnings.push('No checksum present, so integrity cannot be confirmed.');
  else if (b.checksum !== await sha256hex(JSON.stringify(b.keys))) problems.push('Checksum mismatch: the file was edited or corrupted.');
  if (!problems.length) {
   try {
    const mem = memStorage();
    await applyRestore(b, mem, { skipVerify: true });
    const rebuilt = await buildBackup(mem, new Date(b.createdAt || Date.now()));
    for (const k of Object.keys(b.keys)) if (JSON.stringify(rebuilt.keys[k]) !== JSON.stringify(b.keys[k])) problems.push('Round-trip changed ' + k + '.');
    for (const k of Object.keys(rebuilt.keys)) if (!(k in b.keys)) problems.push('Round-trip produced extra key ' + k + '.');
   } catch (e) { problems.push('Round-trip failed: ' + (e?.message || e)); }
  }
  return { ok: !problems.length, problems, warnings, summary: { createdAt: b.createdAt || null, keys: Object.keys(b.keys).length, bytes, excluded: Array.isArray(b.excluded) ? b.excluded.length : 0 } };
 }

 /* ------------------------------------------------------------------------------------------------ restore */
 const arr = (st, k) => { const p = parse(st.getItem(k)); return p.ok && Array.isArray(p.v) ? p.v : []; };
 function planRestore(b, st = root.localStorage) {
  const items = [], next = {};
  for (const [k, v] of Object.entries(b.keys || {})) {
   const c = classify(k), have = st.getItem(k) !== null, rawNew = rawOf(v);
   if (c.mode !== 'include') continue;
   if (c.merge === 'union') {
    const cur = arr(st, k), seen = new Set(cur.map(x => JSON.stringify(x))), add = (Array.isArray(v) ? v : []).filter(x => !seen.has(JSON.stringify(x)));
    // favourites keep local order first; "recent" puts backed-up items after the local ones
    next[k] = JSON.stringify([...cur, ...add].slice(0, k.endsWith('recent') ? 200 : undefined));
    items.push({ key: k, action: add.length ? 'merge' : 'keep', detail: add.length ? '+' + add.length + ' new (' + cur.length + ' already here)' : 'nothing new' });
   } else if (c.merge === 'playlists') {
    const cur = arr(st, k), ids = new Set(cur.map(p => p?.id)), add = (Array.isArray(v) ? v : []).filter(p => !ids.has(p.id));
    next[k] = JSON.stringify([...cur, ...add]);
    items.push({ key: k, action: add.length ? 'merge' : 'keep', detail: add.length ? '+' + add.length + ' playlist' + (add.length === 1 ? '' : 's') + ' (' + add.map(p => p.name).slice(0, 3).join(', ') + (add.length > 3 ? '…' : '') + '); existing playlists untouched' : 'nothing new' });
   } else if (c.merge === 'journal') {
    const p = parse(st.getItem(k)), localStarts = p.ok ? Number(p.v?.starts) || 0 : 0, newStarts = Number(v?.starts) || 0;
    if (!have || newStarts > localStarts) { next[k] = rawNew; items.push({ key: k, action: have ? 'replace' : 'add', detail: newStarts + ' plays in backup vs ' + localStarts + ' here' }); }
    else items.push({ key: k, action: 'keep', detail: 'kept: this device already has ' + localStarts + ' plays (backup has ' + newStarts + ')' });
   } else {
    if (have && st.getItem(k) === rawNew) items.push({ key: k, action: 'keep', detail: 'already identical' });
    else { next[k] = rawNew; items.push({ key: k, action: have ? 'replace' : 'add', detail: have ? 'replaced by the backup' : 'added' }); }
   }
  }
  return { items, next };
 }
 async function applyRestore(b, st = root.localStorage, opts = {}) {
  if (!opts.skipVerify) { const v = await verifyBackup(b); if (!v.ok) throw Error('Backup failed verification: ' + v.problems.join(' ')); }
  const plan = planRestore(b, st);
  for (const [k, raw] of Object.entries(plan.next)) st.setItem(k, raw);
  return { written: Object.keys(plan.next), items: plan.items };
 }
 async function restore(input, opts = {}) {
  const b = await toObject(input), v = await verifyBackup(b);
  if (!v.ok) throw Error('Backup failed verification: ' + v.problems.join(' '));
  const st = opts.storage || root.localStorage;
  if (opts.dryRun) return { dryRun: true, ...planRestore(b, st), verification: v };
  if (opts.confirmed !== true) throw Error('Restore needs explicit confirmation (opts.confirmed === true).');
  return { dryRun: false, ...(await applyRestore(b, st, { skipVerify: true })), verification: v };
 }

 /* ------------------------------------------------------------------------------------------------ deletion */
 async function deleteLocal(opts = {}) {
  const st = opts.storage || root.localStorage, removed = [], kept = [];
  for (const k of storageKeys(st)) { if (KEEP_ON_DELETE.includes(k)) kept.push(k); else { st.removeItem(k); removed.push(k); } }
  let forgotDevice = false;
  if (opts.forgetDevice === true) { const dev = opts.device || root.AfterhoursDevice; if (dev?.forget) { await dev.forget(); forgotDevice = true; } }
  return { removed, kept, forgotDevice };
 }
 const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
 async function deleteCloud(opts = {}) {
  const st = opts.storage || root.localStorage, f = opts.fetch || root.fetch.bind(root);
  const id = st.getItem(DEVICE_ID_KEY);
  if (!id || !UUID.test(id)) throw Error('This device has no sync id, so nothing was synced from it.');
  const c = opts.config || root.AfterhoursVault?.getStatsSync?.();
  if (!c || typeof c.secret !== 'string' || !/^[a-f0-9]{64}$/i.test(c.secret) || typeof c.endpoint !== 'string') throw Error('Unlock your private library first so Afterhours can authenticate to your sync Worker.');
  let u; try { u = new URL(c.endpoint); } catch { throw Error('Sync endpoint is invalid.'); }
  if (u.protocol !== 'https:' || !u.hostname.endsWith('.workers.dev')) throw Error('Sync endpoint is not a workers.dev HTTPS address; refusing.');
  const url = new URL('/v1/device', u); url.searchParams.set('id', id);
  const r = await f(url.href, { method: 'DELETE', headers: { Authorization: 'Bearer ' + await sha256hex('auth:' + c.secret), 'X-Afterhours-Confirm': 'delete-device' }, cache: 'no-store' });
  let body = null; try { body = await r.json(); } catch { }
  if (r.status === 404 || r.status === 405) throw Error('Your Worker does not support device deletion yet. Deploy the updated Worker, then try again.');
  if (!r.ok) throw Error('The Worker refused the request (' + r.status + ').');
  return { ok: true, id, counts: body?.deleted ?? body?.counts ?? null };
 }

 /* ------------------------------------------------------------------------------------------------ year report */
 const DAY = 86400000;
 const keyOf = t => t?.vault?.requestNumber ? 'req-' + t.vault.requestNumber : t?.requestedNumber ? 'req-' + t.requestedNumber : t?.id;
 function yearRange(year) { return [new Date(year, 0, 1).getTime(), new Date(year + 1, 0, 1).getTime()]; }
 function computeYear(events, year, library = [], now = Date.now()) {
  const M = root.AfterhoursMemory; if (!M) throw Error('Memory engine is not loaded.');
  const all = M.dedup(events), [a, b] = yearRange(year), inYear = all.filter(e => e.startedAt >= a && e.startedAt < b && e.startedAt <= now);
  const r = M.report(inYear, { now: Math.min(now, b - 1), days: 0, library });
  const months = Array(12).fill(0), firstSeen = new Map();
  for (const e of all) if (!firstSeen.has(e.trackKey)) firstSeen.set(e.trackKey, e.startedAt);
  for (const e of inYear) months[new Date(e.startedAt).getMonth()] += Number(e.listenedSeconds) || 0;
  const bestMonth = months.some(x => x > 0) ? months.indexOf(Math.max(...months)) : -1;
  const earliestAll = all[0]?.startedAt ?? null;
  const fresh = r.topTracks.filter(t => (firstSeen.get(t.key) ?? 0) >= a && (firstSeen.get(t.key) ?? 0) < b);
  const longest = r.sessions.slice().sort((x, y) => y.seconds - x.seconds)[0] || null;
  return { year, count: inYear.length, report: r, months, bestMonth, firstFavourite: fresh[0] || null, firstFavouriteFirstAt: fresh[0] ? firstSeen.get(fresh[0].key) : null, longest, earliest: earliestAll, coverageStartsInYear: earliestAll !== null && earliestAll >= a, years: [...new Set(all.map(e => new Date(e.startedAt).getFullYear()))].sort() };
 }

 const api = { KEYS, classify, inventory, buildBackup, verifyBackup, planRestore, restore, deleteLocal, deleteCloud, computeYear, fileName, dateStamp, memStorage };
 if (typeof document === 'undefined') { if (typeof module !== 'undefined' && module.exports) module.exports = api; return; }

 /* ================================================================================================ UI */
 const $ = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
 const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
 const num = n => Number(n || 0).toLocaleString();
 const MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
 const fmtDate = ms => ms ? new Date(ms).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '-';
 const hour12 = h => (h % 12 || 12) + (h < 12 ? ' am' : ' pm');
 const hashHue = s => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) % 360; return h; };
 const library = () => { try { const rows = typeof requestedRows !== 'undefined' ? requestedRows.filter(playable) : []; return rows.length ? rows : (typeof tracks !== 'undefined' ? tracks.filter(playable) : []); } catch { return []; } };
 const findTrack = (key, title, artist) => library().find(t => keyOf(t) === key) || { id: key, title: title || 'Untitled', artist: artist || '' };
 const hueOf = t => { try { const h = root.AfterhoursSonic?.hue?.(t); if (Number.isFinite(h)) return h; } catch { } return hashHue((t?.title || '') + (t?.artist || '')); };

 const CSS = `
.yb{position:fixed;inset:0;width:100vw;height:100vh;height:100dvh;max-width:none;max-height:none;margin:0;padding:0;border:0;background:#07070a;color:#fff;overflow:hidden;font-family:'DM Sans',system-ui,sans-serif}
.yb::backdrop{background:#000}.yb *{box-sizing:border-box}
.yb-bg{position:absolute;inset:-12%;background:radial-gradient(60% 50% at 25% 20%,hsl(var(--h) 85% 48%/.65),transparent 70%),radial-gradient(55% 50% at 80% 85%,hsl(calc(var(--h) + 55) 80% 42%/.55),transparent 70%),#07070a;transition:background .6s;animation:ybDrift 18s ease-in-out infinite alternate}
.yb-bg img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;filter:blur(60px) saturate(1.4);opacity:.45;transform:scale(1.2)}
.yb-grain{position:absolute;inset:0;background:linear-gradient(180deg,rgba(0,0,0,.35),transparent 30%,transparent 55%,rgba(0,0,0,.65));pointer-events:none}
@keyframes ybDrift{from{transform:translate3d(-2%,-1%,0) scale(1)}to{transform:translate3d(2%,2%,0) scale(1.08)}}
.yb-top{position:absolute;z-index:3;top:0;left:0;right:0;padding:max(12px,env(safe-area-inset-top)) 16px 0}
.yb-bars{display:flex;gap:4px}.yb-bars i{flex:1;height:3px;border-radius:3px;background:rgba(255,255,255,.22);overflow:hidden}.yb-bars i b{display:block;height:100%;width:0;background:#fff}.yb-bars i.done b{width:100%}.yb-bars i.on b{width:100%;animation:ybFill .5s ease-out}
@keyframes ybFill{from{width:0}}
.yb-bar2{display:flex;align-items:center;gap:8px;margin-top:10px}.yb-years{display:flex;gap:6px;overflow-x:auto;flex:1;scrollbar-width:none}.yb-years::-webkit-scrollbar{display:none}
.yb button{font:inherit;color:inherit;cursor:pointer;-webkit-tap-highlight-color:transparent}
.yb-years button,.yb-x{border:1px solid rgba(255,255,255,.28);background:rgba(0,0,0,.28);border-radius:999px;padding:7px 14px;min-height:36px;font-weight:600;backdrop-filter:blur(8px)}
.yb-years button[aria-pressed=true]{background:#fff;color:#111}.yb-x{width:44px;height:44px;padding:0;flex:none;font-size:16px}
.yb-stage{position:absolute;z-index:2;inset:0;display:flex;flex-direction:column;justify-content:center;padding:96px 24px max(92px,env(safe-area-inset-bottom));max-width:760px;margin:0 auto;pointer-events:none}.yb-stage button,.yb-stage a{pointer-events:auto}
.yb-zones{position:absolute;inset:0;z-index:1;display:flex}.yb-zones button{border:0;background:none;height:100%}.yb-zones button:first-child{flex:1}.yb-zones button:last-child{flex:2}
.yb-card{animation:ybIn .55s cubic-bezier(.2,.8,.2,1) both}@keyframes ybIn{from{opacity:0;transform:translateY(22px) scale(.98)}to{opacity:1;transform:none}}
.yb-kick{font-size:13px;letter-spacing:.16em;text-transform:uppercase;opacity:.8;font-weight:700}
.yb-big{font:700 clamp(68px,22vw,176px)/.92 'Space Grotesk','DM Sans',system-ui,sans-serif;letter-spacing:-.05em;margin:10px 0 4px;font-variant-numeric:tabular-nums;text-shadow:0 8px 60px hsl(var(--h) 90% 55%/.55);word-break:break-word}
.yb-big.md{font-size:clamp(40px,12vw,96px);line-height:1}.yb-label{font-size:clamp(18px,4.4vw,26px);font-weight:600;opacity:.92;margin:0 0 14px}
.yb-sub{opacity:.78;font-size:15px;line-height:1.45;max-width:520px;margin:6px 0 0}
.yb-sleeve{width:min(46vw,260px);aspect-ratio:1;border-radius:14px;box-shadow:0 24px 70px rgba(0,0,0,.6),0 0 90px hsl(var(--h) 90% 55%/.4);background:rgba(255,255,255,.08) center/cover;margin:0 0 18px;transform:rotate(-3deg)}
.yb-rows{list-style:none;margin:10px 0 0;padding:0;display:flex;flex-direction:column;gap:10px}.yb-rows li{display:flex;align-items:center;gap:12px;animation:ybIn .5s both;animation-delay:calc(var(--i) * 70ms)}
.yb-rows .n{font:700 28px 'Space Grotesk',system-ui,sans-serif;width:30px;opacity:.7}.yb-rows .s{width:52px;height:52px;border-radius:9px;background:rgba(255,255,255,.1) center/cover;flex:none}
.yb-rows .t{min-width:0;flex:1}.yb-rows strong{display:block;font-size:17px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.yb-rows span{display:block;font-size:13px;opacity:.7;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.yb-rows em{font-style:normal;font-weight:700;font-size:12px;opacity:.9;flex:none;max-width:76px;text-align:right;line-height:1.25}
.yb-months{display:flex;align-items:flex-end;gap:5px;height:130px;margin-top:18px}.yb-months i{flex:1;background:rgba(255,255,255,.28);border-radius:5px 5px 2px 2px;min-height:3px;transform-origin:bottom;animation:ybGrow .7s both}.yb-months i.top{background:#fff;box-shadow:0 0 30px hsl(var(--h) 90% 60%)}
@keyframes ybGrow{from{transform:scaleY(0)}}
.yb-clock{width:min(78vw,340px);height:auto;margin:6px 0}.yb-clock line{stroke:rgba(255,255,255,.4);stroke-width:7;stroke-linecap:round}.yb-clock line.top{stroke:#fff}
.yb-foot{position:absolute;z-index:3;left:0;right:0;bottom:0;padding:12px 20px max(14px,env(safe-area-inset-bottom));font-size:12px;opacity:.72;text-align:center;pointer-events:none;background:linear-gradient(0deg,rgba(0,0,0,.55),transparent)}
.yb-link{pointer-events:auto;text-decoration:underline;background:none;border:0;padding:0;font-size:12px}
.yb-chip{margin-left:8px;border:1px solid rgba(255,255,255,.22);background:linear-gradient(135deg,#7a4dff,#ff5fa2);color:#fff;border-radius:999px;padding:9px 16px;min-height:40px;font-weight:700;cursor:pointer;touch-action:manipulation}
.yb-data{max-width:640px;width:calc(100vw - 24px);max-height:92dvh;overflow:auto;background:#17171c;color:#f3f1f4;border:1px solid #282830;border-radius:18px;padding:20px}
.yb-data::backdrop{background:rgba(0,0,0,.7)}.yb-data h2{margin:0 0 4px}.yb-data h3{margin:22px 0 4px;font-size:16px}.yb-data p{color:#b9b6c4;font-size:14px;line-height:1.45;margin:6px 0}
.yb-data button{font:inherit;min-height:44px;padding:9px 16px;border-radius:10px;border:1px solid #50505a;background:#2d2d33;color:#f3f1f4;font-weight:600;cursor:pointer;margin:6px 8px 6px 0;touch-action:manipulation}
.yb-data button.go{background:#c3ef87;color:#111;border-color:#c3ef87}.yb-data button.danger{background:#5c1d28;border-color:#a33c4e}.yb-data .x{position:absolute;right:12px;top:12px;margin:0}
.yb-out{font-size:13px;background:#101013;border:1px solid #282830;border-radius:10px;padding:10px;margin:8px 0;white-space:pre-wrap;word-break:break-word;max-height:240px;overflow:auto}.yb-out.bad{border-color:#a33c4e}.yb-out.good{border-color:#4d8a4d}
.yb-data label.chk{display:flex;gap:8px;align-items:flex-start;font-size:14px;margin:8px 0;color:#d6d3de}.yb-data input[type=text]{font:inherit;width:100%;min-height:44px;padding:8px 12px;border-radius:10px;border:1px solid #50505a;background:#101013;color:#fff}
.yb-ask{max-width:460px;width:calc(100vw - 32px);background:#1d1d24;color:#f3f1f4;border:1px solid #a33c4e;border-radius:16px;padding:20px}.yb-ask::backdrop{background:rgba(0,0,0,.78)}.yb-ask h3{margin:0 0 8px}.yb-ask p{font-size:14px;line-height:1.45;color:#d0cdd8}.yb-ask button{font:inherit;min-height:44px;padding:9px 16px;border-radius:10px;border:1px solid #50505a;background:#2d2d33;color:#fff;font-weight:600;margin:8px 8px 0 0;cursor:pointer}.yb-ask button.danger{background:#8a2a3a;border-color:#c0495d}.yb-ask input{font:inherit;width:100%;min-height:44px;margin-top:8px;padding:8px 12px;border-radius:10px;border:1px solid #50505a;background:#101013;color:#fff}
.yb.hidden-tab .yb-bg,.yb.hidden-tab *{animation-play-state:paused!important}
@media (prefers-reduced-motion:reduce){.yb *,.yb-card{animation:none!important;transition:none!important}}
@media (max-width:420px){.yb-stage{padding:92px 18px 86px}}`;
 let styled = false;
 function addStyle() { if (styled) return; styled = true; const s = document.createElement('style'); s.id = 'yearbookStyle'; s.textContent = CSS; document.head.append(s); }

 /* ---- data gathering (real events only) ---- */
 let archive = [], archiveGen = null, archiveNote = '', loadingArchive = null;
 async function loadArchive() {
  const S = root.AfterhoursStats, gen = String(S?.archiveGeneration?.() ?? 0);
  if (archiveGen === gen && !loadingArchive) return;
  if (loadingArchive) return loadingArchive;
  loadingArchive = (async () => {
   const M = root.AfterhoursMemory; let got = [], note = '', unreadable = 0;
   try {
    let cursor = null;
    for (let i = 0; i < 400; i++) { const p = await S.readArchivePage(cursor); got = got.concat(p.events); unreadable += p.unreadable || 0; cursor = p.next; if (p.complete || !cursor) break; }
    if (unreadable) note = unreadable + ' archive records could not be decrypted.';
    archiveGen = gen;
   } catch (e) { note = 'Encrypted history not read (' + (e?.message || 'unavailable') + '). Showing this device only.'; }
   archive = M ? M.dedup(got) : got; archiveNote = note;
  })().finally(() => { loadingArchive = null; });
  return loadingArchive;
 }
 const allEvents = () => { const M = root.AfterhoursMemory, local = root.AfterhoursStats?.getAggregate?.()?.events || []; return M.dedup([...local, ...archive]); };

 /* ---- the story ---- */
 let dlg, year = new Date().getFullYear(), idx = 0, cards = [], data = null, touchX = null, paintToken = 0;
 function countUp(el, n) {
  if (reduce() || document.hidden || n < 20) { el.textContent = num(n); return; }
  const t0 = performance.now(), dur = 900; const step = t => { const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3); el.textContent = num(Math.round(n * e)); if (k < 1 && dlg?.open) requestAnimationFrame(step); }; requestAnimationFrame(step);
 }
 const setSleeve = (el, t, size) => { try { root.AfterhoursSleeves?.url?.(t, size)?.then(u => { if (u && el.isConnected) { if (el.tagName === 'IMG') el.src = u; else el.style.backgroundImage = 'url("' + u + '")'; } }).catch(() => { }); } catch { } };
 function buildCards(d) {
  const r = d.report, out = [], lib = library();
  const topT = r.topTracks.slice(0, 5), topA = r.topArtists.slice(0, 5);
  const heroTrack = topT[0] ? findTrack(topT[0].key, topT[0].title, topT[0].artist) : null;
  const baseHue = heroTrack ? hueOf(heroTrack) : 280;
  if (!d.count) return [{ hue: baseHue, kicker: String(d.year), big: '0', bigLabel: 'plays recorded in ' + d.year, body: n => n.append($('p', 'yb-sub', d.year === new Date().getFullYear() ? 'Play something and it will appear here. Only real, recorded listening is ever counted.' : 'Nothing was recorded this year, and Afterhours will never invent it.')) }];
  const mins = Math.round(r.seconds / 60);
  out.push({ hue: baseHue, track: heroTrack, kicker: 'Your year in Afterhours · ' + d.year, count: mins, bigLabel: 'minutes of music', body: n => n.append($('p', 'yb-sub', (r.seconds >= 3600 ? (r.seconds / 3600).toFixed(1) + ' hours' : mins + ' minutes') + ' across ' + r.activeDays + ' day' + (r.activeDays === 1 ? '' : 's') + ' and ' + num(r.unique) + ' different recording' + (r.unique === 1 ? '' : 's') + '.')) });
  out.push({ hue: baseHue + 40, kicker: 'Sessions', count: r.sessions.length, bigLabel: r.sessions.length === 1 ? 'listening session' : 'listening sessions', body: n => n.append($('p', 'yb-sub', num(r.starts) + ' plays, grouped when you stopped for 30 minutes or more.')) });
  out.push({ hue: baseHue + 80, kicker: 'On repeat', bigLabel: 'Your top songs', bodyList: topT.map(t => ({ t: findTrack(t.key, t.title, t.artist), title: t.title, sub: t.artist, val: (t.seconds >= 3600 ? (t.seconds / 3600).toFixed(1) + 'h' : Math.round(t.seconds / 60) + ' min') + ' · ' + t.starts + (t.starts === 1 ? ' play' : ' plays') })) });
  out.push({ hue: baseHue + 120, kicker: 'Voices', bigLabel: 'Your top artists', bodyList: topA.map(([a, s]) => ({ t: { id: 'artist:' + a, title: a, artist: a }, title: a, sub: '', val: s >= 3600 ? (s / 3600).toFixed(1) + 'h' : Math.round(s / 60) + ' min' })) });
  // Your sound: only from measured features
  let P = null; try { P = root.AfterhoursSound?.profile?.(); } catch { }
  out.push({ hue: baseHue + 160, kicker: 'Your sound', body: n => {
   if (P && P.coverage?.analysed > 0 && P.bpm) {
    const b = $('div', 'yb-big md', P.bpm.median + ' BPM'); const tags = (P.tags || []).slice(0, 3).map(x => x[0]); const bits = [];
    if (P.modeMinorShare != null) bits.push(Math.round(P.modeMinorShare * 100) + '% in minor keys');
    if (P.energyAvg != null) bits.push('average energy ' + Math.round(P.energyAvg * 100) + '/100');
    n.append(b, $('p', 'yb-label', 'is the heartbeat of your library'), $('p', 'yb-sub', (bits.join(' · ') || 'Measured from your own files') + (tags.length ? '. Leaning ' + tags.join(', ') + '.' : '.')), $('p', 'yb-sub', 'Measured on ' + P.coverage.analysed + ' of ' + P.coverage.total + ' tracks. Not a year total: this is your whole library profile, as of today.'));
   } else n.append($('div', 'yb-big md', 'Not measured'), $('p', 'yb-sub', 'Afterhours has not analysed enough of your tracks yet' + (P ? ' (' + (P.coverage?.analysed || 0) + ' of ' + (P.coverage?.total || 0) + ')' : '') + '. Open Sound to analyse them; nothing is estimated here.'));
  } });
  if (d.bestMonth >= 0) { const top = Math.max(...d.months); out.push({ hue: baseHue + 200, kicker: 'Biggest month', big: MON[d.bestMonth], bigMd: true, bigLabel: Math.round(top / 60).toLocaleString() + ' minutes', body: n => { const c = $('div', 'yb-months'); d.months.forEach((v, i) => { const b = $('i', i === d.bestMonth ? 'top' : ''); b.style.height = Math.max(3, 100 * v / top) + '%'; b.style.animationDelay = i * 40 + 'ms'; b.title = MON[i] + ': ' + Math.round(v / 60) + ' min'; c.append(b); }); n.append(c, $('p', 'yb-sub', 'Jan to Dec, by time actually listened.')); } }); }
  if (d.firstFavourite) { const f = d.firstFavourite, t = findTrack(f.key, f.title, f.artist); out.push({ hue: hueOf(t), track: t, kicker: 'Found this year', big: f.title, bigMd: true, bigLabel: f.artist, body: n => n.append($('p', 'yb-sub', 'First recorded ' + fmtDate(d.firstFavouriteFirstAt) + ', then ' + Math.round(f.seconds / 60) + ' minutes and ' + f.starts + ' plays. ' + (d.coverageStartsInYear ? 'Recording began ' + fmtDate(d.earliest) + ', so this means "a favourite since recording began".' : ''))) }); }
  if (d.longest) { const l = d.longest, lt = l.events[0] ? findTrack(l.events[0].trackKey, l.events[0].title, l.events[0].artist) : null; out.push({ hue: baseHue + 260, track: lt, kicker: 'Longest session', count: Math.round(l.seconds / 60), bigLabel: 'minutes in one sitting', body: n => n.append($('p', 'yb-sub', fmtDate(l.start) + ' · ' + l.events.length + ' plays, starting with ' + (l.events[0]?.title || 'a track') + '.')) }); }
  out.push({ hue: baseHue + 300, kicker: 'Your listening clock', body: n => {
   const hs = r.hours, max = Math.max(1, ...hs), peak = hs.indexOf(max), svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.setAttribute('viewBox', '-110 -110 220 220'); svg.setAttribute('class', 'yb-clock'); svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', 'Listening by hour of day. Peak at ' + hour12(peak));
   hs.forEach((v, h) => { const a = (h / 24) * Math.PI * 2 - Math.PI / 2, r0 = 38, r1 = 38 + 12 + 56 * v / max, ln = document.createElementNS(svg.namespaceURI, 'line'); ln.setAttribute('x1', Math.cos(a) * r0); ln.setAttribute('y1', Math.sin(a) * r0); ln.setAttribute('x2', Math.cos(a) * r1); ln.setAttribute('y2', Math.sin(a) * r1); if (h === peak && v > 0) ln.setAttribute('class', 'top'); svg.append(ln); });
   n.append(svg, $('div', 'yb-big md', max > 0 && hs.some(x => x > 0) ? hour12(peak) : 'Not enough data'), $('p', 'yb-label', hs.some(x => x > 0) ? 'is when you listen most' : 'Hours were not recorded for these plays'), $('p', 'yb-sub', 'Midnight at the top, clockwise. Based on the recorded local hour of each play.'));
  } });
  return out;
 }
 function coverageText(d) {
  if (!d.count) return 'No plays recorded in ' + d.year + (d.earliest ? '. Recording began ' + fmtDate(d.earliest) + '.' : '.');
  return 'Based on ' + num(d.count) + ' play' + (d.count === 1 ? '' : 's') + ' recorded since ' + fmtDate(Math.max(d.earliest || 0, yearRange(d.year)[0])) + '. ' + (archiveNote || '');
 }
 function ensureDialog() {
  if (dlg) return; addStyle();
  dlg = $('dialog', 'yb'); dlg.setAttribute('aria-label', 'Your year in Afterhours');
  dlg.innerHTML = '<div class="yb-bg"><img alt="" hidden></div><div class="yb-grain"></div><div class="yb-top"><div class="yb-bars"></div><div class="yb-bar2"><div class="yb-years" role="group" aria-label="Year"></div><button class="yb-x" type="button" aria-label="Close">✕</button></div></div><div class="yb-stage" aria-live="polite"></div><div class="yb-zones"><button type="button" aria-label="Previous"></button><button type="button" aria-label="Next"></button></div><div class="yb-foot"></div>';
  document.body.append(dlg);
  dlg.querySelector('.yb-x').onclick = () => dlg.close();
  const z = dlg.querySelectorAll('.yb-zones button'); z[0].onclick = () => go(-1); z[1].onclick = () => go(1);
  dlg.addEventListener('keydown', e => { if (e.key === 'ArrowRight' || e.key === ' ') { e.preventDefault(); go(1); } else if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1); } });
  dlg.addEventListener('touchstart', e => { touchX = e.touches[0].clientX; }, { passive: true });
  dlg.addEventListener('touchend', e => { if (touchX == null) return; const dx = e.changedTouches[0].clientX - touchX; touchX = null; if (Math.abs(dx) > 50) { go(dx < 0 ? 1 : -1); e.preventDefault(); } });
  document.addEventListener('visibilitychange', () => dlg.classList.toggle('hidden-tab', document.hidden));
 }
 function go(dir) { const n = idx + dir; if (n < 0) return; if (n >= cards.length) { if (dir > 0) dlg.close(); return; } idx = n; paintCard(); }
 function paintBars() { const bars = dlg.querySelector('.yb-bars'); bars.replaceChildren(...cards.map((_, i) => $('i', i < idx ? 'done' : i === idx ? 'on' : '')).map(i => { i.append($('b')); return i; })); }
 function paintCard() {
  const c = cards[idx]; if (!c) return; const stage = dlg.querySelector('.yb-stage'); stage.replaceChildren(); dlg.style.setProperty('--h', String(((Math.round(c.hue) % 360) + 360) % 360)); dlg.querySelector('.yb-bg').style.setProperty('--h', dlg.style.getPropertyValue('--h'));
  const card = $('div', 'yb-card'); if (c.kicker) card.append($('div', 'yb-kick', c.kicker));
  const bg = dlg.querySelector('.yb-bg img'); bg.hidden = !c.track;
  if (c.track) { const sl = $('div', 'yb-sleeve'); card.append(sl); setSleeve(sl, c.track, 640); bg.hidden = false; bg.removeAttribute('src'); setSleeve(bg, c.track, 640); }
  if (c.count != null) { const big = $('div', 'yb-big', '0'); card.append(big); countUp(big, c.count); }
  else if (c.big) card.append($('div', 'yb-big' + (c.bigMd ? ' md' : ''), c.big));
  if (c.bigLabel) card.append($('p', 'yb-label', c.bigLabel));
  if (c.bodyList) { const ul = $('ul', 'yb-rows'); c.bodyList.forEach((it, i) => { const li = $('li'); li.style.setProperty('--i', i); const s = $('div', 's'), t = $('div', 't'); t.append($('strong', '', it.title), ...(it.sub ? [$('span', '', it.sub)] : [])); li.append($('span', 'n', String(i + 1)), s, t, $('em', '', it.val)); ul.append(li); setSleeve(s, it.t, 160); }); card.append(ul); if (!c.bodyList.length) card.append($('p', 'yb-sub', 'Not enough recorded plays yet.')); }
  if (c.body) c.body(card);
  stage.append(card); paintBars();
  const foot = dlg.querySelector('.yb-foot'); foot.replaceChildren(document.createTextNode(coverageText(data) + ' '));
  if (idx === cards.length - 1) { const b = $('button', 'yb-link', 'Backup, restore & delete your data'); b.type = 'button'; b.onclick = () => { dlg.close(); openData(); }; foot.append(b); }
 }
 async function open(y) {
  ensureDialog(); if (!root.AfterhoursMemory) { (root.toast || console.warn)('Memory engine is not ready yet.'); return; }
  if (Number.isInteger(y)) year = y;
  const token = ++paintToken; idx = 0;
  if (!dlg.open) dlg.showModal(); dlg.classList.toggle('hidden-tab', document.hidden);
  dlg.querySelector('.yb-stage').replaceChildren($('p', 'yb-sub', 'Reading your recorded history…'));
  await loadArchive(); if (token !== paintToken) return;
  data = computeYear(allEvents(), year, library()); cards = buildCards(data);
  const yrs = [...new Set([...data.years, new Date().getFullYear()])].sort((a, b) => b - a), box = dlg.querySelector('.yb-years');
  box.replaceChildren(...yrs.map(v => { const b = $('button', '', String(v)); b.type = 'button'; b.setAttribute('aria-pressed', String(v === year)); b.onclick = () => open(v); return b; }));
  paintCard(); dlg.focus();
 }

 /* ---- confirmation helper: N sequential confirmations, last may require typing a word ---- */
 function ask(steps) {
  return new Promise(resolve => {
   addStyle(); const d = $('dialog', 'yb-ask'); let i = 0;
   const finish = v => { d.close(); d.remove(); resolve(v); };
   const paint = () => {
    const s = steps[i]; d.replaceChildren($('h3', '', s.title), ...s.lines.map(l => $('p', '', l)));
    let inp = null; if (s.typed) { inp = $('input'); inp.type = 'text'; inp.autocomplete = 'off'; inp.setAttribute('aria-label', 'Type ' + s.typed + ' to confirm'); inp.placeholder = 'Type ' + s.typed; d.append(inp); }
    const yes = $('button', 'danger', s.confirm); yes.type = 'button'; const no = $('button', '', 'Cancel'); no.type = 'button';
    if (inp) { yes.disabled = true; inp.oninput = () => { yes.disabled = inp.value.trim() !== s.typed; }; }
    yes.onclick = () => { if (i + 1 < steps.length) { i++; paint(); } else finish(true); }; no.onclick = () => finish(false);
    d.append(no, yes); if (inp) inp.focus();
   };
   d.addEventListener('cancel', () => finish(false)); document.body.append(d); paint(); d.showModal();
  });
 }

 /* ---- data dialog ---- */
 let ddlg;
 // Stored data was just changed underneath the running app: block further writes (so in-memory state can't overwrite it), stop audio and reload.
 function reloadFresh() {
  try { root.Storage.prototype.setItem = () => { }; } catch { }
  try { AfterhoursPlayer.pause(); } catch { }
  setTimeout(() => root.location.reload(), 300);
 }
 const say = (box, text, cls) => { box.className = 'yb-out' + (cls ? ' ' + cls : ''); box.textContent = text; box.hidden = false; };
 const pickFile = () => new Promise(res => { const i = document.createElement('input'); i.type = 'file'; i.accept = 'application/json,.json'; i.onchange = () => res(i.files[0] || null); i.click(); });
 async function backup() {
  const b = await buildBackup(root.localStorage), blob = new Blob([JSON.stringify(b, null, 1)], { type: 'application/json' }), a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = fileName(); document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
  return { file: a.download, keys: Object.keys(b.keys).length, excluded: b.excluded.length };
 }
 async function deleteLocalUI(box) {
  const forget = ddlg.querySelector('#ybForget').checked;
  const ok = await ask([
   { title: 'Delete this device\'s local data?', lines: ['This removes your favourites, playlists, history, listening journal, settings and Claude module preferences stored in this browser.', 'It does NOT touch the cloud copy, other devices, or your music vault.' + (forget ? '' : ' The remembered-device login stays.'), forget ? 'You also chose to forget the remembered device: you will need your passphrase and token to unlock again.' : ''].filter(Boolean), confirm: 'Continue' },
   { title: 'Last check', lines: ['Local data cannot be recovered unless you saved a backup file. Delete it now?'], confirm: 'Yes, delete local data' }]);
  if (!ok) return say(box, 'Cancelled. Nothing was deleted.');
  const r = await deleteLocal({ forgetDevice: forget });
  say(box, 'Deleted ' + r.removed.length + ' local keys' + (r.forgotDevice ? ' and forgot the remembered device' : '') + '. Kept: ' + (r.kept.join(', ') || 'nothing') + ' (a non-secret sync id, so you can still delete the cloud copy). Reloading…', 'good'); reloadFresh();
 }
 async function deleteCloudUI(box) {
  const ok = await ask([
   { title: 'Delete this device\'s synced history?', lines: ['This asks your private sync Worker to erase the encrypted history this device uploaded (its snapshot and event archive).', 'It does NOT delete other devices\' data, your music vault, or anything on this device.'], confirm: 'Continue' },
   { title: 'This cannot be undone', lines: ['Once deleted from the cloud, the only remaining copy is whatever is on this device. Memory and Yearbook on your other devices will no longer see these plays.', 'Tip: delete this device\'s local data first and reload, otherwise the next sync will upload it again.'], confirm: 'I understand, continue' },
   { title: 'Type DELETE to confirm', lines: ['Final step.'], typed: 'DELETE', confirm: 'Delete cloud history' }]);
  if (!ok) return say(box, 'Cancelled. Nothing was deleted.');
  try { const r = await deleteCloud(); say(box, 'Deleted this device\'s synced history. Server reported: ' + JSON.stringify(r.counts) + '. Other devices and the music vault are untouched.', 'good'); } catch (e) { say(box, 'Not deleted: ' + (e?.message || e), 'bad'); }
 }
 function ensureData() {
  if (ddlg) return; addStyle();
  ddlg = $('dialog', 'yb-data'); ddlg.setAttribute('aria-labelledby', 'ybDataTitle');
  ddlg.innerHTML = `<button class="x" type="button" aria-label="Close">✕</button><h2 id="ybDataTitle">Your data</h2><p>Everything here is started by you. Nothing is uploaded except the cloud delete request to your own Worker.</p>
<h3>Backup</h3><p>Downloads one JSON file of this device's favourites, playlists, history journal, settings and Claude module preferences. It never contains your vault token, passphrase, remembered-device secret or sync secret.</p><button class="go" id="ybBackup" type="button">Download backup</button><div class="yb-out" id="ybBackupOut" hidden></div>
<h3>Verify a backup</h3><p>Checks a backup file and round-trips it in memory without changing anything.</p><button id="ybVerify" type="button">Verify a file…</button><button id="ybVerifyNow" type="button">Verify a fresh backup of this device</button><div class="yb-out" id="ybVerifyOut" hidden></div>
<h3>Restore</h3><p>Merges favourites and playlists, replaces settings and preferences. You will see a preview and confirm before anything changes.</p><button id="ybRestore" type="button">Choose backup to preview…</button><div class="yb-out" id="ybRestoreOut" hidden></div><button class="go" id="ybRestoreGo" type="button" hidden>Confirm restore</button>
<h3>Delete this device's local data</h3><p>Removes Afterhours data stored in this browser. Not deleted: the cloud copy, other devices, your music vault. The sync id stays so you can still delete the cloud copy.</p><label class="chk"><input type="checkbox" id="ybForget"> Also forget the remembered device (you will need your passphrase and token again)</label><button class="danger" id="ybDelLocal" type="button">Delete local data…</button><div class="yb-out" id="ybLocalOut" hidden></div>
<h3>Delete this device's synced history from the cloud</h3><p>Erases only what this device uploaded to your Worker. Not deleted: other devices' data, your music vault, or local data here. Needs your library unlocked.</p><button class="danger" id="ybDelCloud" type="button">Delete cloud history…</button><div class="yb-out" id="ybCloudOut" hidden></div>`;
  document.body.append(ddlg);
  const q = id => ddlg.querySelector('#' + id); let pending = null;
  ddlg.querySelector('.x').onclick = () => ddlg.close();
  q('ybBackup').onclick = async () => { try { const r = await backup(); say(q('ybBackupOut'), 'Saved ' + r.file + ': ' + r.keys + ' keys included, ' + r.excluded + ' excluded (credentials, sync identity, caches).', 'good'); } catch (e) { say(q('ybBackupOut'), 'Backup failed: ' + (e?.message || e), 'bad'); } };
  const report = (box, v) => say(box, (v.ok ? 'OK: backup is valid and round-trips cleanly.\n' + v.summary.keys + ' keys, ' + v.summary.bytes + ' bytes, made ' + (v.summary.createdAt || 'unknown') + '.' : 'PROBLEMS:\n- ' + v.problems.join('\n- ')) + (v.warnings.length ? '\nWarnings: ' + v.warnings.join(' ') : ''), v.ok ? 'good' : 'bad');
  q('ybVerify').onclick = async () => { const f = await pickFile(); if (f) report(q('ybVerifyOut'), await verifyBackup(f)); };
  q('ybVerifyNow').onclick = async () => report(q('ybVerifyOut'), await verifyBackup(await buildBackup(root.localStorage)));
  q('ybRestore').onclick = async () => {
   const f = await pickFile(); if (!f) return; const box = q('ybRestoreOut'), go = q('ybRestoreGo'); go.hidden = true; pending = null;
   try { const obj = await toObject(f), v = await verifyBackup(obj); if (!v.ok) return report(box, v); const plan = planRestore(obj, root.localStorage); pending = obj; say(box, 'Preview (nothing changed yet):\n' + plan.items.map(i => '- ' + i.key.replace(PREFIX, '') + ': ' + i.action + ', ' + i.detail).join('\n') + '\n\nNot touched: credentials, sync identity, caches, other devices.'); go.hidden = !plan.items.some(i => i.action !== 'keep'); if (go.hidden) box.textContent += '\nNothing would change.'; } catch (e) { say(box, 'Cannot read backup: ' + (e?.message || e), 'bad'); }
  };
  q('ybRestoreGo').onclick = async () => { if (!pending) return; const box = q('ybRestoreOut'); if (!(await ask([{ title: 'Restore this backup?', lines: ['Favourites and playlists are merged; settings and preferences are replaced by the backup\'s. Afterhours reloads to apply.'], confirm: 'Restore' }]))) return; try { const r = await restore(pending, { confirmed: true }); pending = null; q('ybRestoreGo').hidden = true; say(box, 'Restored ' + r.written.length + ' keys. Reloading…', 'good'); reloadFresh(); } catch (e) { say(box, 'Restore failed: ' + (e?.message || e), 'bad'); } };
  q('ybDelLocal').onclick = () => deleteLocalUI(q('ybLocalOut'));
  q('ybDelCloud').onclick = () => deleteCloudUI(q('ybCloudOut'));
 }
 function openData() { ensureData(); if (!ddlg.open) ddlg.showModal(); }

 /* ---- entry points (idempotent) ---- */
 function inject() {
  const mem = document.getElementById('experienceMemory');
  if (mem && !document.getElementById('yearbookChip') && mem.parentNode) { addStyle(); const b = $('button', 'yb-chip', ''); b.innerHTML = '<span>Your year</span><strong>' + new Date().getFullYear() + ' in Afterhours<span class="yb-star" aria-hidden="true"> ✦</span></strong><small>Replay your year →</small>'; b.id = 'yearbookChip'; b.type = 'button'; b.setAttribute('aria-label', 'Your year in Afterhours'); b.onclick = () => open(); mem.after(b); }
  const st = document.getElementById('settings');
  if (st && !st.querySelector('#yearbookSettings')) { addStyle(); const w = $('div'); w.id = 'yearbookSettings'; w.append($('hr'), $('h3', '', 'Your year & your data'), $('p', '', 'A private replay of your year, plus backup, restore and deletion controls.')); const a = $('button', 'green', 'Your year in Afterhours'), b = $('button', 'green', 'Backup, restore & delete…'); a.type = b.type = 'button'; a.onclick = () => { st.close?.(); open(); }; b.onclick = () => openData(); w.append(a, document.createTextNode(' '), b); st.append(w); }
 }
 let raf = 0; const schedule = () => { if (raf) return; raf = requestAnimationFrame(() => { raf = 0; inject(); }); };
 const start = () => { inject(); new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true }); try { root.AfterhoursHub?.register({ id: 'yearbook', label: 'Your year', icon: '✦', hint: 'Yearly replay & your data', order: 19, open: () => open() }); } catch { } };
 if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();

 root.AfterhoursYearbook = { open, backup, verifyBackup, restore, deleteLocal, deleteCloud, openData, _core: api };
})(typeof window === 'undefined' ? globalThis : window);
