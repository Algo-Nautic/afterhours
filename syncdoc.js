'use strict';
// Afterhours synced documents (Claude-owned): small encrypted documents kept in step across the owner's
// devices — removed songs, pre-calculated sonic analysis, activity statistics.
// • Same scheme as keychain.js: AES-256-GCM on the device with a key derived from the stats-sync secret that
//   only exists inside the passphrase-encrypted vault index. The Worker only ever stores ciphertext.
// • One /v1/state row per document; the row id and key are derived from the secret and the document name.
// • Large documents are deflated before encryption (first plaintext byte 1 = deflate-raw, '{' = plain JSON).
// Usage: AfterhoursSync.doc(name, { local(): object, merge(local, remote): {value, changed}, apply(value) })
(function (G) {
 function uuidFrom(bytes) { const h = Array.from(bytes.slice(0, 16), b => b.toString(16).padStart(2, '0')).join(''); return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`; }
 // Newest-wins merge for {id: {at, ...}} maps (used by several documents; tested in tests/syncdoc.test.cjs).
 function mergeStamped(local, remote) {
  const out = { ...(local || {}) }; let pull = false, push = false;
  for (const [k, r] of Object.entries(remote || {})) { if (!r || typeof r !== 'object') continue; const l = out[k]; if (!l || (Number(r.at) || 0) > (Number(l.at) || 0)) { out[k] = r; pull = true } }
  for (const [k, l] of Object.entries(local || {})) { const r = remote?.[k]; if (!r || (Number(l.at) || 0) > (Number(r.at) || 0)) push = true }
  return { value: out, pull, push };
 }
 if (typeof module !== 'undefined' && module.exports) module.exports = { uuidFrom, mergeStamped };
 if (typeof window === 'undefined') return;

 const enc = new TextEncoder(), dec = new TextDecoder();
 const sha = s => crypto.subtle.digest('SHA-256', enc.encode(s)), hex = b => Array.from(new Uint8Array(b), x => x.toString(16).padStart(2, '0')).join('');
 const b64 = a => { let s = ''; for (let i = 0; i < a.length; i += 0x6000) s += String.fromCharCode(...a.subarray(i, i + 0x6000)); return btoa(s); }, unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
 const docs = new Map(); let cfg = null, cfgId = null;
 async function stream(bytes, T) { const s = new Blob([bytes]).stream().pipeThrough(new T('deflate-raw')); return new Uint8Array(await new Response(s).arrayBuffer()); }
 const canZip = typeof CompressionStream === 'function' && typeof DecompressionStream === 'function';
 async function config() {
  const c = G.AfterhoursVault?.getStatsSync?.();
  if (!c || typeof c.secret !== 'string' || !/^[a-f0-9]{64}$/i.test(c.secret) || typeof c.endpoint !== 'string') return null;
  let u; try { u = new URL(c.endpoint) } catch { return null }
  if (u.protocol !== 'https:' || !u.hostname.endsWith('.workers.dev') || u.username || u.password) return null;
  const ident = u.origin + ':' + c.secret; if (cfgId === ident) return cfg;
  cfg = { base: u.origin, secret: c.secret, bearer: hex(await sha('auth:' + c.secret)) }; cfgId = ident; for (const d of docs.values()) { d.key = null; d.lastPull = 0 } return cfg;
 }
 async function keys(d, c) {
  if (d.key) return;
  const [k, r] = await Promise.all([sha('syncdoc-key-v1:' + d.name + ':' + c.secret), sha('syncdoc-row-v1:' + d.name + ':' + c.secret)]);
  d.key = await crypto.subtle.importKey('raw', k, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']); d.row = uuidFrom(new Uint8Array(r));
 }
 const aad = d => ({ additionalData: enc.encode('afterhours-syncdoc-v1:' + d.name + ':' + d.row) });
 async function pull(d, c) {
  const u = new URL('/v1/state', c.base); u.searchParams.set('id', d.row);
  const r = await fetch(u, { headers: { Authorization: 'Bearer ' + c.bearer }, cache: 'no-store' }); if (!r.ok) throw Error('sync ' + r.status);
  const row = ((await r.json()).devices || []).find(x => x.id === d.row); if (!row) return null;
  let bytes = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(row.payload.iv), ...aad(d) }, d.key, unb64(row.payload.ciphertext)));
  if (bytes[0] === 1) bytes = await stream(bytes.subarray(1), DecompressionStream);
  const o = JSON.parse(dec.decode(bytes)); return o?.v === 1 ? o.data : null;
 }
 async function push(d, c, data) {
  let bytes = enc.encode(JSON.stringify({ v: 1, data }));
  if (canZip && bytes.length > 2000) { const z = await stream(bytes, CompressionStream), out = new Uint8Array(z.length + 1); out[0] = 1; out.set(z, 1); bytes = out }
  const iv = crypto.getRandomValues(new Uint8Array(12)), ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, ...aad(d) }, d.key, bytes));
  if (Math.ceil(ct.byteLength / 3) * 4 > 60000) throw Error('sync doc too large: ' + d.name); // the Worker's own limit
  const body = JSON.stringify({ id: d.row, revision: Date.now(), payload: { v: 1, iv: b64(iv), ciphertext: b64(ct) } });
  const r = await fetch(new URL('/v1/state', c.base), { method: 'PUT', headers: { Authorization: 'Bearer ' + c.bearer, 'Content-Type': 'application/json' }, body });
  if (!r.ok) throw Error('sync ' + r.status);
 }
 async function sync(d, force) {
  if (d.busy) { d.again = true; return } d.busy = true;
  try {
   const c = await config(); if (!c) { d.status = 'locked'; return }
   if (!force && !d.dirty && Date.now() - d.lastPull < d.every) return;
   await keys(d, c);
   const remote = await pull(d, c); d.lastPull = Date.now();
   const m = d.merge(d.local(), remote);
   if (m.pull) d.apply(m.value);
   if (m.push || !remote) await push(d, c, m.value);
   d.dirty = false; d.status = 'synced'; d.syncedAt = Date.now();
  } catch (e) { d.status = 'error'; d.error = String(e?.message || e) } finally { d.busy = false; if (d.again) { d.again = false; setTimeout(() => sync(d, true), 500) } }
 }
 function doc(name, opts) {
  if (docs.has(name)) return docs.get(name).api;
  const d = { name, every: opts.every || 60000, local: opts.local, merge: opts.merge || mergeStamped, apply: opts.apply, dirty: true, lastPull: 0, status: 'locked', key: null, row: null, timer: 0 };
  d.api = { changed() { d.dirty = true; clearTimeout(d.timer); d.timer = setTimeout(() => sync(d, true), 2500) }, sync: () => sync(d, true), status: () => ({ status: d.status, syncedAt: d.syncedAt || 0, error: d.error || '' }) };
  docs.set(name, d); setTimeout(() => sync(d, true), 1800); return d.api;
 }
 setInterval(() => { if (!document.hidden) for (const d of docs.values()) sync(d) }, 15000);
 document.addEventListener('visibilitychange', () => { if (!document.hidden) for (const d of docs.values()) sync(d, true) });
 G.AfterhoursSync = { doc, mergeStamped, statuses: () => Object.fromEntries([...docs].map(([k, d]) => [k, d.api.status()])) };
})(typeof window === 'undefined' ? globalThis : window);
