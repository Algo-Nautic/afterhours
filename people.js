'use strict';
// people.js: one passphrase per person. Everyone shares the library and the importer; taste, history, favourites, playlists and sync are their own.
// • A pass is an encrypted envelope on the people Worker (stats-worker/people.js): the library key, the read token, the importer key
//   and that person's own sync key. The passphrase gives both the id it is found by and the key that opens it; neither is sent as the passphrase.
// • Two people on one browser: what the browser remembers of one is put away before the other comes in.
(function (G) {
 const WORDS = ('apple arrow autumn bacon badge bamboo banjo barley basket beacon berry birch blanket blossom bottle branch breeze bridge bronze brush bubble bucket butter button cabin cactus camel candle canoe canvas carbon carpet castle cedar cellar cement cherry chimney cinema circle clover cobalt coffee comet copper coral corner cotton cousin cradle crayon cricket crystal cupboard curtain daisy dancer desert diamond dinner dolphin donkey dragon drawer eagle easel echo elbow ember engine falcon feather fiddle finger flame flute forest fossil fountain garden garlic ginger giraffe glacier glove golden granite grape gravel guitar hammer harbor harvest hazel helmet heron hollow honey horizon island ivory jacket jasmine jelly jigsaw jungle kettle kitten ladder lagoon lantern laurel lemon lentil library lily linen lizard lobster locket magnet mango maple marble market meadow melon meteor mirror mitten monkey mosaic mountain mustard napkin nectar needle nickel noodle nutmeg oak ocean olive onion opal orange orchard otter oyster paddle paper parrot peach peanut pebble pencil pepper piano pillow pilot planet plum pocket pony poplar potato prairie pumpkin puzzle quartz quilt rabbit radish raven ribbon river robin rocket saddle saffron sailor salmon sandal satin scarf shadow shell silver sketch slipper sparrow spider spinach spoon spruce squash stable starfish stone summer sunset swallow sweater table tailor teapot temple thimble thunder ticket tiger timber toffee tomato towel tractor trumpet tulip tunnel turtle umbrella valley vanilla velvet vessel village violet violin waffle wagon walnut walrus water weaver whistle willow window winter wizard wooden yellow yogurt zebra zipper anchor almond amber acorn').split(' ');
 // Typed on a phone: capitals, hyphens and spare spaces do not matter.
 const tidy = p => String(p || '').normalize('NFKC').trim().toLowerCase().replace(/[\s\-–—]+/g, ' ');
 function suggest(n = 6) { const max = 2 ** 32 - 2 ** 32 % WORDS.length, out = []; while (out.length < n) { const [x] = crypto.getRandomValues(new Uint32Array(1)); if (x < max && !out.includes(WORDS[x % WORDS.length])) out.push(WORDS[x % WORDS.length]); } return out.join(' '); }
 const enc = new TextEncoder(), dec = new TextDecoder(), hex = b => Array.from(new Uint8Array(b), x => x.toString(16).padStart(2, '0')).join('');
 const b64 = b => btoa(String.fromCharCode(...new Uint8Array(b))), un64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0)), sha = async s => hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));
 // One slow step, then two values that say nothing about each other: an id (or an owner's key) and an encryption key.
 async function derive(secret, salt) {
  const raw = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(salt), iterations: 600000 }, await crypto.subtle.importKey('raw', enc.encode(secret), 'PBKDF2', false, ['deriveBits']), 256), h = await crypto.subtle.importKey('raw', raw, 'HKDF', false, ['deriveBits', 'deriveKey']);
  const how = info => ({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(0), info: enc.encode(info) });
  return { id: hex(await crypto.subtle.deriveBits(how('id'), h, 256)), key: await crypto.subtle.deriveKey(how('box'), h, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']) };
 }
 async function seal(key, aad, value) { const iv = crypto.getRandomValues(new Uint8Array(12)); return { iv: b64(iv), ciphertext: b64(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(aad) }, key, enc.encode(JSON.stringify(value)))) }; }
 async function unseal(key, aad, box) { return JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: un64(box.iv), additionalData: enc.encode(aad) }, key, un64(box.ciphertext)))); }
 const PASS_SALT = 'afterhours-pass-v1', OWNER_SALT = 'afterhours-people-owner-v1', NOTE = 'afterhours-people-note-v1:';
 // What a person's envelope must hold to be used at all.
 function passOf(o) {
  if (o?.v !== 1 || !/^[0-9a-f]{16}$/.test(o.pid) || typeof o.token !== 'string' || !o.token || !/^[0-9a-f]{64}$/.test(o.sync?.secret) || typeof o.sync.endpoint !== 'string') throw Error('Invalid pass.');
  const key = un64(o.key); if (key.length !== 32) throw Error('Invalid pass.');
  return { pid: o.pid, name: String(o.name || '').slice(0, 40), key, token: o.token, importer: typeof o.importer === 'string' ? o.importer : '', sync: { secret: o.sync.secret, endpoint: o.sync.endpoint } };
 }
 // Everything the browser remembers belongs to whoever is listening, except what belongs to the browser itself.
 const PERSON = 'afterhours:person', PASS = 'afterhours:pass-v1', STAYS = new Set([PERSON, PASS, 'afterhours:cipher-lru-v1', 'afterhours:cipher-mb']);
 const moves = k => !STAYS.has(k) && /^(afterhours|radar-banner)/.test(k);
 function swap(store, from, to, kept) { const out = {}; for (let i = 0; i < store.length; i++) { const k = store.key(i); if (moves(k)) out[k] = store.getItem(k); } for (const k of Object.keys(out)) store.removeItem(k); for (const [k, v] of Object.entries(kept || {})) if (moves(k)) store.setItem(k, v); store.setItem(PERSON, to); return out; }
 if (typeof module !== 'undefined' && module.exports) module.exports = { WORDS, tidy, suggest, derive, seal, unseal, passOf, swap, moves, PASS_SALT };
 if (typeof window === 'undefined') return;

 const BASE = 'https://afterhours-people.brain-store.workers.dev', D = document, LS = localStorage;
 const get = k => { try { return LS.getItem(k); } catch { return null; } }, json = k => { try { return JSON.parse(get(k)); } catch { return null; } };
 // null for the owner, or before anyone has unlocked.
 const current = () => { const p = get(PERSON); return p && p !== 'owner' ? p : null; };
 let here = null; // the pass in use
 async function ask(path, { key, method = 'GET', body, headers } = {}) { const r = await fetch(BASE + path, { method, cache: 'no-store', headers: { ...(key ? { Authorization: 'Bearer ' + key } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}), ...headers }, ...(body ? { body: JSON.stringify(body) } : {}) }); return { status: r.status, ok: r.ok, data: await r.json().catch(() => ({})) }; }
 async function load(id) { const r = await ask('/v1/pass?id=' + id); if (r.status === 404) return null; if (!r.ok || !r.data.envelope) throw Error('People service ' + r.status); return r.data.envelope; }

 /* ---------- coming in ---------- */
 // The pass this passphrase opens, or null when there is none. Throws when that cannot be found out.
 async function open(passphrase) {
  const d = await derive(tidy(passphrase), PASS_SALT), envelope = await load(d.id); if (!envelope) return null;
  const pass = passOf(await unseal(d.key, PASS_SALT, envelope)); return { ...pass, kept: { id: d.id, ...envelope } };
 }
 // At launch: from the copy on this device, also offline. The service is asked afterwards whether the pass still counts.
 async function restore(passphrase) {
  const kept = json(PASS); if (!kept?.ciphertext) return current() ? open(passphrase) : null;
  const d = await derive(tidy(passphrase), PASS_SALT); if (d.id !== kept.id) return open(passphrase);
  return { ...passOf(await unseal(d.key, PASS_SALT, kept)), kept };
 }
 const forgetPass = () => { here = null; try { LS.removeItem(PASS); } catch {} };
 const hasPass = () => !!json(PASS)?.ciphertext || !!current();
 const profiles = (mode, fn) => new Promise((ok, no) => { const r = indexedDB.open('afterhours-profiles', 1); r.onupgradeneeded = () => r.result.createObjectStore('people'); r.onerror = () => no(r.error); r.onsuccess = () => { const db = r.result, tx = db.transaction('people', mode), q = fn(tx.objectStore('people')); tx.oncomplete = () => { db.close(); ok(q.result); }; tx.onerror = tx.onabort = () => { db.close(); no(tx.error); }; }; });
 // Called once the library has opened, before anything of it is shown. True when the page starts again as somebody else.
 async function enter(pass, remember) {
  const to = pass ? pass.pid : 'owner', known = get(PERSON), from = known || (['library-sync-v1', 'library-audit-sync', 'importer-key-v1'].some(k => get('afterhours:' + k)) ? 'owner' : null);
  if (from && from !== to) {
   const theirs = await profiles('readonly', s => s.get(to)), now = {}; for (let i = 0; i < LS.length; i++) if (moves(LS.key(i))) now[LS.key(i)] = LS.getItem(LS.key(i));
   await profiles('readwrite', s => s.put(now, from)); // put away first: nothing is taken out before it is safe
   try { await remember(); } catch {}
   swap(LS, from, to, theirs); settle(pass); try { sessionStorage.clear(); } catch {}
   // The scripts on this page still hold the other person's lists: they may not write them any more.
   Storage.prototype.setItem = Storage.prototype.removeItem = () => {}; location.reload(); return true;
  }
  LS.setItem(PERSON, to); settle(pass); paint(); return false;
 }
 function settle(pass) { here = pass; if (!pass) { forgetPass(); return; } LS.setItem(PASS, JSON.stringify(pass.kept)); if (pass.importer) LS.setItem('afterhours:importer-key-v1', JSON.stringify(pass.importer)); }
 // A pass the owner took back closes the library here; one they renewed is used from the next start.
 async function check() {
  if (!here || (G.AfterhoursNetwork?.offline() ?? navigator.onLine === false)) return; const kept = here.kept; let now; try { now = await load(kept.id); } catch { return; } if (here?.kept !== kept) return;
  if (!now) { try { await G.AfterhoursDevice?.forget(); } catch {} forgetPass(); G.AfterhoursVault?.lock(); location.reload(); }
  else if (now.ciphertext !== kept.ciphertext) { here.kept = { id: kept.id, ...now }; LS.setItem(PASS, JSON.stringify(here.kept)); }
 }
 setTimeout(check, 6000); setInterval(() => { if (!D.hidden) check(); }, 30 * 60000);
 G.addEventListener('storage', e => { if (e.key === PERSON && e.oldValue && e.newValue && e.oldValue !== e.newValue) location.reload(); });

 /* ---------- the owner's list ---------- */
 let owner = null, list = [];
 async function asOwner(passphrase) {
  const key = await G.AfterhoursVault.keyFor(passphrase), d = await derive(passphrase, OWNER_SALT), token = await G.AfterhoursSealed.open(passphrase); owner = { key, token, admin: d.id, box: d.key }; try { await refresh(); } catch (e) { owner = null; throw e; }
 }
 async function refresh() {
  const r = await ask('/v1/people', { key: owner.admin }); if (r.status === 401) throw Error('This is not the passphrase the list was started with.'); if (!r.ok) throw Error('The people service did not answer. Try again.');
  list = await Promise.all(r.data.people.map(async p => { try { return { pid: p.pid, ...await unseal(owner.box, NOTE + p.pid, p.note) }; } catch { return { pid: p.pid, name: 'Unknown', broken: true }; } }));
 }
 const importer = () => { const k = json('afterhours:importer-key-v1'); return typeof k === 'string' ? k : ''; };
 async function store(p) {
  const d = await derive(tidy(p.pass), PASS_SALT), envelope = await seal(d.key, PASS_SALT, { v: 1, pid: p.pid, name: p.name, key: b64(owner.key), token: owner.token, importer: importer(), sync: { secret: p.secret, endpoint: BASE + '/v1/listening' } });
  const r = await ask('/v1/people', { key: owner.admin, method: 'PUT', body: { pid: p.pid, lookup: await sha('lookup:' + d.id), bearer: await sha('bearer:' + await sha('auth:' + p.secret)), envelope, note: await seal(owner.box, NOTE + p.pid, { name: p.name, pass: p.pass, secret: p.secret }) } });
  if (!r.ok) throw Error(r.data.error === 'passphrase_in_use' ? 'Somebody already has this passphrase.' : r.data.error === 'too_many_people' ? 'The list is full.' : 'This could not be saved. Try again.');
 }
 const random = n => hex(crypto.getRandomValues(new Uint8Array(n)));
 async function add(name, pass) { name = String(name || '').trim().slice(0, 40); pass = tidy(pass); if (!name) throw Error('Give them a name.'); if (!G.AfterhoursSealed.strong(pass)) throw Error('Use at least five random words.'); await store({ pid: random(8), secret: random(32), name, pass }); await refresh(); }
 async function renew() { for (const p of list) if (!p.broken) await store(p); }
 async function remove(pid) { const r = await ask('/v1/people?pid=' + pid, { key: owner.admin, method: 'DELETE', headers: { 'X-Afterhours-Confirm': 'delete-person' } }); if (!r.ok) throw Error('This could not be removed. Try again.'); await refresh(); }

 /* ---------- Settings > People ---------- */
 const el = (tag, props = {}, ...kids) => { const n = Object.assign(D.createElement(tag), props); n.append(...kids); return n; };
 let note = '', shown = new Set(), sure = null, draft = '';
 const row = 'display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:8px 0', button = (text, run, green) => el('button', { type: 'button', textContent: text, className: green ? 'green' : '', onclick: run });
 async function act(run, done) { note = 'One moment…'; paint(); try { await run(); note = done || ''; } catch (e) { note = e?.message || 'That did not work. Try again.'; } paint(); }
 function paint() {
  const face = D.getElementById('profile'); if (face && here?.name) face.textContent = [...here.name][0].toUpperCase();
  const set = D.getElementById('settings'); if (!set) return; let box = D.getElementById('peopleSettings'); if (!box) { box = el('div', { id: 'peopleSettings' }); set.append(box); }
  const body = [el('h3', { textContent: 'People' })];
  if (here) body.push(el('p', { textContent: `You are listening as ${here.name}. The library is shared; your taste, history, favourites and playlists are your own.` }));
  else if (get(PERSON) !== 'owner') body.push(el('p', { textContent: 'Unlock your library first.' }));
  else if (!owner) {
   const field = el('input', { type: 'password', id: 'peopleOwner', autocomplete: 'current-password', placeholder: 'Your passphrase' }); field.setAttribute('aria-label', 'Your passphrase');
   const form = el('form', { onsubmit: e => { e.preventDefault(); const v = field.value; act(() => asOwner(v)); } }, field, el('button', { type: 'submit', className: 'green', textContent: 'Show people' }));
   form.style.cssText = row; body.push(el('p', { textContent: 'Give somebody a passphrase of their own. They hear your whole library and can add songs to it. Their taste, history, favourites and playlists stay apart from yours.' }), form);
  } else {
   for (const p of list) {
    const line = el('div', { className: 'people-row' }, el('strong', { textContent: p.name })); line.style.cssText = row; line.dataset.pid = p.pid;
    if (!p.broken) line.append(button(shown.has(p.pid) ? 'Hide' : 'Show passphrase', () => { shown.has(p.pid) ? shown.delete(p.pid) : shown.add(p.pid); paint(); }));
    line.append(button(sure === p.pid ? 'Remove, with their history' : 'Remove', () => { if (sure !== p.pid) { sure = p.pid; return paint(); } sure = null; act(() => remove(p.pid), p.name + ' can no longer come in.'); }));
    if (shown.has(p.pid)) { const c = el('code', { textContent: p.pass }); c.style.cssText = 'flex-basis:100%;user-select:all;-webkit-user-select:all'; line.append(c); } body.push(line);
   }
   const name = el('input', { id: 'peopleName', maxLength: 40, placeholder: 'Name', autocomplete: 'off' }), pass = el('input', { id: 'peoplePass', value: draft ||= suggest(), autocomplete: 'off', spellcheck: false }); name.setAttribute('aria-label', 'Name'); pass.setAttribute('aria-label', 'Their passphrase'); pass.style.minWidth = 'min(100%,22em)'; pass.oninput = () => { draft = pass.value; }; pass.autocapitalize = 'none';
   const form = el('form', { onsubmit: e => { e.preventDefault(); const n = name.value, v = pass.value; act(async () => { await add(n, v); draft = ''; shown.add(list.at(-1)?.pid); }, 'Added. Send them the address of this page and their passphrase.'); } }, name, pass, el('button', { type: 'submit', className: 'green', textContent: 'Add' })); form.style.cssText = row; body.push(form);
   if (!importer()) body.push(el('p', { textContent: 'Cloud downloads are not connected on this device, so new people cannot add songs yet. Connect them on the Requests page first.' }));
   if (list.length) body.push(button('Update everyone’s access', () => act(renew, 'Everyone has the newest access.')), el('p', { textContent: 'Needed after you change the library token or the importer key. Passphrases stay the same.' }));
  }
  body.push(el('p', { id: 'peopleStatus', role: 'status', textContent: note })); box.replaceChildren(...body);
 }
 G.AfterhoursPeople = Object.freeze({ open, restore, enter, forgetPass, hasPass, current, check, name: () => here?.name || '' });
 paint(); const set = D.getElementById('settings'); if (set) new MutationObserver(() => { if (!set.open && owner) { owner = null; list = []; shown = new Set(); sure = null; note = ''; draft = ''; paint(); } else if (set.open && !owner) paint(); }).observe(set, { attributes: true, attributeFilter: ['open'] });
})(typeof window === 'undefined' ? globalThis : window);
