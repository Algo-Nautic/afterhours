'use strict';
// Encrypted cloud keychain: keeps app keys (Brain gateway token + model, Render importer key) in step
// across the owner's devices so they are pasted once, ever.
// • Encrypted on the device with AES-256-GCM. The key is derived from the stats-sync secret that
//   only exists inside the passphrase-encrypted vault index, so a device must unlock the library first.
// • Stored as one opaque row in the stats Worker's existing encrypted /v1/state table. The Worker
//   and Cloudflare only ever see ciphertext; the row id and key are derived separately from the secret.
// • Newest change wins per key; clearing a key on one device clears it everywhere (a rejected token
//   is dropped only on that device).
(function (G) {
 const FIELDS = { brain: 'afterhours:brain-token-v1', brainModel: 'afterhours:brain-model-v1', importer: 'afterhours:importer-key-v1' };
 const LABELS = { brain: 'Brain token', brainModel: 'Brain model', importer: 'importer key' };

 /* ---------- pure helpers (tests/keychain.test.cjs) ---------- */
 // FNV-1a hash, only for noticing local changes (the values already live in this browser's storage).
 function fp(s) { let h = 0x811c9dc5; for (const c of String(s)) { h ^= c.codePointAt(0); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(16) + ':' + String(s).length; }
 // local/remote: {field: {v, at}} — newest wins; equal timestamps keep local.
 function reconcile(local, remote, fields = Object.keys(FIELDS)) {
  const out = {}, apply = [], push = []; remote = remote || {};
  for (const f of fields) {
   const l = local[f] || { v: '', at: 0 }, r = remote[f] && typeof remote[f] === 'object' ? { v: String(remote[f].v ?? ''), at: Number(remote[f].at) || 0 } : null;
   if (r && r.at > l.at) { out[f] = r; if (r.v !== l.v) apply.push(f); }
   else { out[f] = l; if (l.at > 0 && (!r || l.at > r.at)) push.push(f); }
  }
  return { out, apply, push };
 }
 function uuidFrom(bytes) { const h = Array.from(bytes.slice(0, 16), b => b.toString(16).padStart(2, '0')).join(''); return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`; }
 if (typeof module !== 'undefined' && module.exports) module.exports = { reconcile, fp, uuidFrom, FIELDS };
 if (typeof window === 'undefined') return;

 /* ---------- device side ---------- */
 const W = window, enc = new TextEncoder(), dec = new TextDecoder(), META_LS = 'afterhours:keychain-meta-v1';
 const raw = k => { try { return localStorage.getItem(k) || ''; } catch { return ''; } };
 const put = (k, v) => { try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k); } catch {} };
 const sha = s => crypto.subtle.digest('SHA-256', enc.encode(s)), hex = b => Array.from(new Uint8Array(b), x => x.toString(16).padStart(2, '0')).join('');
 const b64 = a => { let s = ''; for (let i = 0; i < a.length; i += 0x6000) s += String.fromCharCode(...a.subarray(i, i + 0x6000)); return btoa(s); }, unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
 let meta = (() => { try { return JSON.parse(raw(META_LS) || '{}') || {}; } catch { return {}; } })();
 let cfgId = null, key = null, bearer = null, base = null, rowId = null, busy = false, lastPull = 0, lastPush = 0, remoteAt = 0, status = 'locked', dirty = false, fails = 0, retryAt = 0;
 const saveMeta = () => put(META_LS, JSON.stringify(meta));

 // Notice keys changed on this device (any module may write them) and stamp them with the time.
 function scan() {
  for (const [f, k] of Object.entries(FIELDS)) {
   const v = raw(k), h = fp(v), m = meta[f];
   if (!m) { meta[f] = { h, at: v ? 1 : 0 }; if (v) dirty = true; }
   else if (m.h !== h) { meta[f] = { h, at: Date.now() }; dirty = true; }
  }
  saveMeta();
 }
 const localView = () => Object.fromEntries(Object.entries(FIELDS).map(([f, k]) => { const v = raw(k); return [f, { v, at: meta[f]?.at || 0 }]; }));

 async function ensureConfig() {
  const c = W.AfterhoursVault?.getStatsSync?.();
  if (!c || typeof c.secret !== 'string' || !/^[a-f0-9]{64}$/i.test(c.secret) || typeof c.endpoint !== 'string') return false;
  let u; try { u = new URL(c.endpoint); } catch { return false; }
  if (u.protocol !== 'https:' || !u.hostname.endsWith('.workers.dev') || u.username || u.password) return false;
  const ident = u.origin + ':' + c.secret; if (cfgId === ident) return true;
  const [a, e, r] = await Promise.all([sha('auth:' + c.secret), sha('keychain-key-v1:' + c.secret), sha('keychain-row-v1:' + c.secret)]);
  bearer = hex(a); key = await crypto.subtle.importKey('raw', e, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
  rowId = uuidFrom(new Uint8Array(r)); base = u.origin; cfgId = ident; lastPull = 0; return true;
 }
 const aad = () => ({ additionalData: enc.encode('afterhours-keychain-v1:' + rowId) });
 async function pull() {
  const r = await fetch(new URL('/v1/state', base), { headers: { Authorization: 'Bearer ' + bearer }, cache: 'no-store' });
  if (!r.ok) throw Error('keychain ' + r.status);
  const row = ((await r.json()).devices || []).find(d => d.id === rowId); if (!row) return { fields: null, at: 0 };
  const p = row.payload, data = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(p.iv), ...aad() }, key, unb64(p.ciphertext));
  const o = JSON.parse(dec.decode(data)); return { fields: o?.v === 1 ? o.fields : null, at: row.updatedAt || 0 };
 }
 async function push(fields) {
  const iv = crypto.getRandomValues(new Uint8Array(12)), data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, ...aad() }, key, enc.encode(JSON.stringify({ v: 1, fields })));
  const r = await fetch(new URL('/v1/state', base), { method: 'PUT', headers: { Authorization: 'Bearer ' + bearer, 'Content-Type': 'application/json' }, body: JSON.stringify({ id: rowId, revision: Date.now(), payload: { v: 1, iv: b64(iv), ciphertext: b64(new Uint8Array(data)) } }) });
  if (!r.ok) throw Error('keychain ' + r.status); lastPush = Date.now();
 }
 async function sync(force) {
  if (busy || (!force && Date.now() < retryAt)) return; busy = true;
  try {
   if (!await ensureConfig()) { status = 'locked'; return; }
   scan(); if (G.AfterhoursNetwork?.offline() ?? G.navigator?.onLine === false) return;
   if (!force && !dirty && Date.now() - lastPull < 60000) return;
   const remote = await pull(); lastPull = Date.now(); remoteAt = remote.at;
   const { out, apply, push: mine } = reconcile(localView(), remote.fields);
   for (const f of apply) { put(FIELDS[f], out[f].v); meta[f] = { h: fp(out[f].v), at: out[f].at }; }
   saveMeta();
   // Re-store weekly so the row stays among the newest rows the Worker lists.
   if (mine.length || (remote.fields && Date.now() - remote.at > 7 * 864e5) || (!remote.fields && Object.values(out).some(x => x.at > 0))) await push(out);
   dirty = false; status = 'synced'; fails = 0; retryAt = 0;
   const restored = apply.filter(f => out[f].v);
   if (restored.length) { W.dispatchEvent(new CustomEvent('afterhours:keychain', { detail: { restored } })); try { typeof toast === 'function' && toast('☁ Restored ' + restored.map(f => LABELS[f]).join(' & ') + ' from your encrypted keychain'); } catch {} }
  } catch { status = 'error'; retryAt = Date.now() + Math.min(300000, 4000 * 2 ** fails++); } finally { busy = false; }
 }
 // Drop a key on this device only (e.g. the server rejected it) without clearing it elsewhere.
 function reject(f) { if (!FIELDS[f]) return; put(FIELDS[f], ''); meta[f] = { h: fp(''), at: meta[f]?.at || 0 }; saveMeta(); }

 setInterval(() => { if (!document.hidden) sync(); }, 4000);
 document.addEventListener('visibilitychange', () => { if (!document.hidden) sync(true); });
 W.addEventListener('online', () => sync(true));
 W.addEventListener('storage', e => { if (Object.values(FIELDS).includes(e.key)) sync(); });
 W.AfterhoursKeychain = { sync: () => sync(true), reject, status: () => ({ status, lastPull, lastPush, remoteAt }), fields: Object.keys(FIELDS) };
 setTimeout(() => sync(true), 1500);
})(typeof window === 'undefined' ? globalThis : window);
