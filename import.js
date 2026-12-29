'use strict';
// import.js — "Add music you own" (Claude-owned).
// Drop in files you bought or ripped: tags are read on this device, you can fix them, and each file goes to
// your own importer (ops-render /v1/owned), which checks it and stores it encrypted in your private vault.
// It never searches for or downloads audio.
(() => {
  if (window.AfterhoursImport) return;
  const W = window, doc = document, q = s => doc.querySelector(s);
  const BASE = 'https://afterhours-https-import.onrender.com', KEY = 'afterhours:importer-key-v1';
  const MAX = 200 * 1024 * 1024, TYPES = /\.(flac|mp3|m4a|aac|alac|wav|aiff?)$/i;
  const E = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const key = () => { try { return JSON.parse(localStorage.getItem(KEY) || '""'); } catch { return ''; } };

  // ---------- tags (only the needed bytes are read, never the whole file) ----------
  const bytes = async (f, a, n) => new Uint8Array(await f.slice(a, a + n).arrayBuffer());
  const ascii = (b, a, n) => String.fromCharCode(...b.subarray(a, a + n));
  const u32 = (b, i) => ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0;
  const synch = (b, i) => (b[i] << 21) | (b[i + 1] << 14) | (b[i + 2] << 7) | b[i + 3];
  async function id3(f) {
    const h = await bytes(f, 0, 10), out = {}; if (ascii(h, 0, 3) !== 'ID3') return out;
    const v = h[3], b = await bytes(f, 10, Math.min(synch(h, 6), 4 << 20));
    const want = v === 2 ? { TT2: 'title', TP1: 'artist', TAL: 'album' } : { TIT2: 'title', TPE1: 'artist', TALB: 'album' };
    const head = v === 2 ? 6 : 10;
    let p = h[5] & 0x40 ? (v === 4 ? synch(b, 0) : u32(b, 0) + 4) : 0;
    while (p + head <= b.length && b[p]) {
      const id = ascii(b, p, v === 2 ? 3 : 4), n = v === 2 ? (b[p + 3] << 16) | (b[p + 4] << 8) | b[p + 5] : v === 4 ? synch(b, p + 4) : u32(b, p + 4);
      if (n <= 0) break;
      if (want[id]) {
        const d = b.subarray(p + head + 1, p + head + n), enc = ['windows-1252', 'utf-16', 'utf-16be', 'utf-8'][b[p + head]] || 'utf-8';
        out[want[id]] = new TextDecoder(enc).decode(d).split('\0').filter(Boolean).join(', ');
      }
      p += head + n;
    }
    return out;
  }
  async function flac(f) {
    const out = {}; let p = 4;
    for (let i = 0; i < 64; i++) {
      const h = await bytes(f, p, 4); if (h.length < 4) break;
      const n = (h[1] << 16) | (h[2] << 8) | h[3];
      if ((h[0] & 127) === 4) {
        const b = await bytes(f, p + 4, n), dv = new DataView(b.buffer), all = {}; let o = 4 + dv.getUint32(0, true); let count = dv.getUint32(o, true); o += 4;
        while (count-- > 0 && o + 4 <= b.length) { const len = dv.getUint32(o, true), s = new TextDecoder().decode(b.subarray(o + 4, o + 4 + len)), eq = s.indexOf('='), k = s.slice(0, eq).toLowerCase(); (all[k] ||= []).push(s.slice(eq + 1)); o += 4 + len; }
        for (const k of ['title', 'artist', 'album']) if (all[k]) out[k] = all[k].join(', ');
        break;
      }
      if (h[0] & 128) break; p += 4 + n;
    }
    return out;
  }
  async function mp4(f) {
    const out = {}; let p = 0, moov = null;
    while (p + 8 <= f.size) {
      const h = await bytes(f, p, 16); let n = u32(h, 0); if (n === 1) n = u32(h, 8) * 2 ** 32 + u32(h, 12); if (n === 0) n = f.size - p; if (n < 8) break;
      if (ascii(h, 4, 4) === 'moov') { moov = await bytes(f, p + 8, Math.min(n - 8, 32 << 20)); break; } p += n;
    }
    if (!moov) return out;
    const kids = function* (b) { let i = 0; while (i + 8 <= b.length) { const n = u32(b, i); if (n < 8) return; yield [ascii(b, i + 4, 4), b.subarray(i + 8, i + n)]; i += n; } };
    const child = (b, name) => { for (const [k, v] of kids(b)) if (k === name) return v; return new Uint8Array(0); };
    for (const [k, v] of kids(child(child(child(moov, 'udta'), 'meta').subarray(4), 'ilst'))) {
      const name = { '\xa9nam': 'title', '\xa9ART': 'artist', '\xa9alb': 'album' }[k]; if (name) out[name] = new TextDecoder().decode(child(v, 'data').subarray(8));
    }
    return out;
  }
  async function readTags(f) {
    let t = {};
    try { const h = await bytes(f, 0, 12); t = ascii(h, 0, 4) === 'fLaC' ? await flac(f) : ascii(h, 4, 4) === 'ftyp' ? await mp4(f) : await id3(f); } catch {}
    const clean = s => String(s || '').replace(/\0/g, '').trim();
    // Untagged files: "01 - Artist - Title.wav", "Artist - Title.wav" or "01 Title.wav".
    const name = f.name.replace(/\.[^.]+$/, '').replace(/_/g, ' ').replace(/^\s*\d{1,3}\s*[-.]\s*|^\s*0\d\s+/, '').trim(), i = name.indexOf(' - ');
    return { title: clean(t.title) || (i > 0 ? name.slice(i + 3).trim() : name), artist: clean(t.artist) || (i > 0 ? name.slice(0, i).trim() : ''), album: clean(t.album) };
  }

  // ---------- zip files (Bandcamp and most shops send an album as one) ----------
  // Reads the list at the end of the file and takes out only the songs. Nothing is unpacked until the size is known to be fair.
  async function unzip(zip) {
    const le = (b, o, n) => { let v = 0; for (let i = n - 1; i >= 0; i--) v = v * 256 + b[o + i]; return v; }, bad = m => { throw Error(m); };
    const from = Math.max(0, zip.size - 65557), tail = await bytes(zip, from, zip.size - from); let e = tail.length - 22;
    while (e >= 0 && le(tail, e, 4) !== 0x06054b50) e--; if (e < 0) bad('not a complete zip file');
    const count = le(tail, e + 10, 2), size = le(tail, e + 12, 4), start = le(tail, e + 16, 4); if (count === 0xffff || start === 0xffffffff || size > 32 << 20) bad('too big to open here; unzip it first');
    const dir = await bytes(zip, start, size), out = []; let o = 0, big = 0;
    for (let i = 0; i < count && o + 46 <= dir.length && le(dir, o, 4) === 0x02014b50; i++) {
      const flags = le(dir, o + 8, 2), how = le(dir, o + 10, 2), packed = le(dir, o + 20, 4), real = le(dir, o + 24, 4), n = le(dir, o + 28, 2), at = le(dir, o + 42, 4), path = new TextDecoder().decode(dir.subarray(o + 46, o + 46 + n));
      o += 46 + n + le(dir, o + 30, 2) + le(dir, o + 32, 2); const name = path.split(/[\\/]/).pop();
      if (!TYPES.test(name) || name.startsWith('.') || /(^|\/)__MACOSX\//.test(path)) continue; if (flags & 1) bad('locked with a password'); if (real > MAX) { big++; continue; } if (how !== 0 && how !== 8) bad('packed in a way this browser can’t open');
      const h = await bytes(zip, at, 30); if (le(h, 0, 4) !== 0x04034b50) bad('damaged'); const s = at + 30 + le(h, 26, 2) + le(h, 28, 2); let part = zip.slice(s, s + packed);
      if (how === 8) { const parts = [], r = part.stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(); let got = 0; for (;;) { const { done, value } = await r.read(); if (done) break; got += value.length; if (got > real) { r.cancel().catch(() => {}); bad('damaged'); } parts.push(new Blob([value])); } part = new Blob(parts); }
      if (part.size !== real) bad('damaged'); out.push(new File([part], name, { lastModified: zip.lastModified }));
    }
    return { files: out, big };
  }
  // Everything inside dropped folders.
  async function walk(entries) {
    const out = [], look = async e => { if (!e) return; if (e.isFile) return out.push(await new Promise((y, n) => e.file(y, n))); const r = e.createReader(); for (;;) { const l = await new Promise((y, n) => r.readEntries(y, n)); if (!l.length) break; for (const x of l) await look(x); } };
    for (const e of entries) try { await look(e); } catch {} return out;
  }

  // ---------- upload ----------
  const b64 = s => btoa(String.fromCharCode(...new TextEncoder().encode(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
  const post = (route, body, headers = {}) => fetch(BASE + route, { method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer', headers: { Authorization: 'Bearer ' + key(), ...headers }, body });
  // The free importer sleeps; the first call can take about a minute.
  async function call(route, body, headers, tries = 6) {
    for (let n = 1; ; n++) {
      let r = null; try { r = await post(route, body, headers); } catch {}
      if (r && r.status !== 429 && r.status < 500) return { status: r.status, data: await r.json().catch(() => ({})) };
      if (n >= tries) throw Error('Your importer didn’t answer. Check the connection and try again');
      await wait(Math.min(15000, 2500 * n));
    }
  }
  let items = [], running = false, seq = 0;
  const waiting = () => items.filter(x => x.state === 'ready' || x.state === 'fail');
  async function send(x) {
    x.state = 'sending'; x.note = 'Uploading and checking…'; paint(x);
    try {
      const r = await call('/v1/owned', x.file, { 'Content-Type': 'application/octet-stream', 'X-Afterhours-SHA256': x.sha, 'X-Afterhours-License': 'owned', 'X-Afterhours-Meta': b64(JSON.stringify(x.meta)) });
      if (r.status === 200) { x.state = 'done'; x.meta = { title: r.data.title, artist: r.data.artist, album: r.data.album }; x.note = (r.data.status === 'in_library' ? 'Already in your library' : 'In your vault') + ' · ' + r.data.quality; }
      else throw Error(r.status === 401 ? 'The importer key was rejected. Connect it again on the Requests page' : r.status === 404 ? 'Your importer needs an update before it can take files' : r.data.error || 'Import failed');
    } catch (e) { x.state = 'fail'; x.note = e.message; }
    paint(x);
  }
  async function start() {
    if (running) return;
    if (!key()) { say('Connect your importer first: open Requests and enter the importer key.'); return; }
    const todo = waiting(), missing = todo.find(x => !x.meta.title.trim() || !x.meta.artist.trim());
    if (!todo.length) return;
    if (missing) { say('Add a title and an artist to every song first.'); q(`[data-iv="${missing.id}"] input[data-k="${missing.meta.title.trim() ? 'artist' : 'title'}"]`)?.focus(); return; }
    running = true; buttons(); say('Waking your importer… the first time can take a minute.');
    let added = 0;
    try {
      for (const x of todo) { x.state = 'sending'; x.note = 'Waiting…'; paint(x); }
      for (const x of todo) x.sha ||= hex(await crypto.subtle.digest('SHA-256', await x.file.arrayBuffer()));
      const have = new Set();
      for (let i = 0; i < todo.length; i += 400) {
        const r = await call('/v1/owned-check', JSON.stringify({ hashes: todo.slice(i, i + 400).map(x => x.sha) }), { 'Content-Type': 'application/json' });
        if (r.status === 401) throw Error('The importer key was rejected. Connect it again on the Requests page.');
        if (r.status === 404) throw Error('Your importer needs an update before it can take files.');
        if (r.status !== 200) throw Error(r.data.error || 'Your importer couldn’t read the vault.');
        if (!r.data.publishingEnabled) throw Error('Saving to the vault is turned off on your importer.');
        r.data.have.forEach(h => have.add(h));
      }
      for (const x of todo) if (have.has(x.sha)) { x.state = 'done'; x.note = 'Already in your library'; paint(x); }
      // Two lanes: one song uploads while the previous one is encrypted and published.
      const line = todo.filter(x => x.state !== 'done'); let at = 0, seen = 0; const total = line.length;
      const lane = async () => { while (at < line.length) { const x = line[at++]; say(`Adding ${total} song${total === 1 ? '' : 's'}… keep this page open.`); await send(x); if (x.state === 'done') added++; if (++seen % 5 === 0) refresh(); } };
      await Promise.all([lane(), lane()]);
      const bad = todo.filter(x => x.state === 'fail').length, had = todo.length - bad - added;
      say([added && `${added} added`, had && `${had} already there`, bad && `${bad} failed (press Add to retry)`].filter(Boolean).join(' · '));
    } catch (e) { for (const x of todo) if (x.state === 'sending') { x.state = 'ready'; x.note = ''; paint(x); } say(e.message); }
    finally { running = false; buttons(); if (added) await refresh(); items.forEach(paint); }
  }
  let refreshing = null;
  const refresh = () => refreshing ||= (async () => { try { await W.AfterhoursRefreshLibrary?.(); } catch {} finally { refreshing = null; } })();

  // ---------- screen (inside the existing Add music dialog) ----------
  const libTrack = x => { try { return W.AfterhoursAcquire?.libraryTrack?.(x.meta) || null; } catch { return null; } };
  function say(m) { const s = q('#ivStatus'); if (s) s.textContent = m; }
  function buttons() { const b = q('#ivGo'); if (!b) return; const n = waiting().length; b.disabled = running || !n; b.textContent = running ? 'Adding…' : n ? `Add ${n} song${n === 1 ? '' : 's'} to my vault` : 'Add to my vault'; b.hidden = !items.length; }
  function rowHTML(x) {
    const edit = x.state === 'ready' || x.state === 'fail', f = (k, l) => `<input data-k="${k}" maxlength="299" aria-label="${l}" placeholder="${l}" value="${E(x.meta[k])}">`;
    return (edit ? `<div class="iv-f">${f('title', 'Title')}${f('artist', 'Artist')}${f('album', 'Album (optional)')}</div>` : `<div class="iv-t"><strong>${E(x.meta.title)}</strong><small>${E(x.meta.artist)}${x.meta.album ? ' · ' + E(x.meta.album) : ''}</small></div>`)
      + (x.state === 'done' && libTrack(x) ? '<button type="button" data-play aria-label="Play">▶</button>' : edit && !running ? '<button type="button" data-drop aria-label="Take off the list">✕</button>' : '<i></i>')
      + (x.note ? `<small class="iv-n">${E(x.note)}</small>` : '');
  }
  function paint(x) { const el = q(`[data-iv="${x.id}"]`); if (el) { el.className = 'iv-row ' + x.state; el.innerHTML = rowHTML(x); } }
  async function add(files) {
    const list = [], zips = [], trouble = []; let big = 0, skipped = 0;
    // A bought album also holds its cover and a booklet: those are left out without a word.
    for (const f of files) if (TYPES.test(f.name) && !f.name.startsWith('.')) list.push(f); else if (/\.zip$/i.test(f.name)) zips.push(f); else if (!/\.(jpe?g|png|gif|pdf|txt|cue|log|m3u8?|nfo|lrc|url|ini|db)$/i.test(f.name) && !f.name.startsWith('.')) skipped++;
    for (const z of zips) { say('Opening ' + z.name + '…'); try { const r = await unzip(z); list.push(...r.files); big += r.big; if (!r.files.length && !r.big) trouble.push(z.name + ' has no songs in it'); } catch (e) { trouble.push(z.name + ': ' + e.message); } }
    list.sort((a, b) => (a.webkitRelativePath || a.name).localeCompare(b.webkitRelativePath || b.name, undefined, { numeric: true }));
    for (const file of list) {
      if (file.size > MAX) { big++; continue; }
      if (items.some(x => x.file.name === file.name && x.file.size === file.size && x.file.lastModified === file.lastModified)) continue;
      const x = { id: ++seq, file, meta: await readTags(file), state: 'ready', note: '' }; items.push(x);
      const el = doc.createElement('div'); el.dataset.iv = x.id; q('#ivList').append(el); paint(x);
    }
    buttons();
    say([skipped && `${skipped} file${skipped === 1 ? '' : 's'} skipped (not a supported audio format)`, big && `${big} skipped (over 200 MB)`, ...trouble].filter(Boolean).join(' · '));
    if (key() && items.length) post('/v1/status', '{}', { 'Content-Type': 'application/json' }).catch(() => {});   // wake it while you check the names
  }
  const dlg = q('#importDialog');
  if (dlg) {
    const style = doc.createElement('style');
    style.textContent = `#importDialog input{max-width:100%;box-sizing:border-box}#ivDrop{display:block;border:1.5px dashed var(--line,#444);border-radius:14px;padding:20px;text-align:center;cursor:pointer}#ivDrop.over,#ivDrop:focus-within{border-color:var(--accent,#c3ef87)}#ivDrop input{position:absolute;opacity:0;width:1px;height:1px}
#ivList{max-height:42vh;overflow:auto;margin:10px 0}.iv-row{display:grid;grid-template-columns:minmax(0,1fr) 36px;gap:2px 8px;align-items:center;padding:8px 0;border-bottom:1px solid var(--line,#282830)}
.iv-f{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}#ivList .iv-f input{width:100%;margin:0;padding:8px;box-sizing:border-box;min-width:0}.iv-t strong,.iv-t small{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.iv-t small,.iv-n{color:var(--muted,#9999a7);font-size:12px}.iv-n{grid-column:1/-1}.iv-row.fail .iv-n{color:#ffb3b3}.iv-row.done .iv-n{color:var(--accent,#c3ef87)}.iv-row button{background:none;border:0;color:inherit;cursor:pointer;height:36px}#ivGo[hidden],#ivDirGo[hidden]{display:none}#ivDirGo{display:block;width:100%;min-height:44px;margin-top:8px;border:1px solid var(--line,#444);border-radius:12px;font-weight:600}#ivGo:disabled{opacity:.5}
@media(max-width:600px){.iv-f{grid-template-columns:1fr}}`;
    doc.head.append(style);
    const box = doc.createElement('div'); box.id = 'ivBox';
    box.innerHTML = `<h2>Add music you own</h2><p>Songs you bought or ripped from your own CDs. They’re stored encrypted in your private vault and play on all your devices.</p>
<label id="ivDrop"><input id="ivFiles" type="file" multiple accept="audio/*,.flac,.mp3,.m4a,.aac,.alac,.wav,.aif,.aiff,.zip,application/zip"><b>Choose files</b> or drop files, folders or zips here<br><small>FLAC, ALAC, WAV, AIFF, MP3, AAC, or an album as a zip · up to 200 MB a song</small></label>
<button type="button" id="ivDirGo" hidden>Choose a whole folder</button><input id="ivDir" type="file" webkitdirectory multiple hidden aria-label="Choose a whole folder">
<div id="ivList"></div><button id="ivGo" class="green" type="button" hidden>Add to my vault</button><p id="ivStatus" role="status"></p><hr>`;
    const old = dlg.querySelector('h2'); old.before(box); old.textContent = 'Keep on this device only';
    const drop = q('#ivDrop');
    q('#ivFiles').onchange = async e => { const f = [...e.target.files]; e.target.value = ''; await add(f); };
    const dir = q('#ivDir'); q('#ivDirGo').hidden = !('webkitdirectory' in dir) || !matchMedia('(hover:hover)').matches; q('#ivDirGo').onclick = () => dir.click();
    dir.onchange = async e => { const f = [...e.target.files]; e.target.value = ''; await add(f); };
    q('#ivGo').onclick = start;
    q('#ivList').addEventListener('input', e => { const x = items.find(i => i.id === +e.target.closest('[data-iv]')?.dataset.iv); if (x && e.target.dataset.k) x.meta[e.target.dataset.k] = e.target.value; });
    q('#ivList').addEventListener('click', e => {
      const el = e.target.closest('[data-iv]'), x = items.find(i => i.id === +el?.dataset.iv); if (!x) return;
      if (e.target.closest('[data-drop]') && !running) { items = items.filter(i => i !== x); el.remove(); buttons(); }
      if (e.target.closest('[data-play]')) { const t = libTrack(x); if (t) playTrack(t); }
    });
    // Dropping audio anywhere in the window opens the screen with those files.
    const hasFiles = e => [...(e.dataTransfer?.types || [])].includes('Files');
    W.addEventListener('dragover', e => { if (hasFiles(e)) { e.preventDefault(); drop.classList.add('over'); } });
    W.addEventListener('dragleave', e => { if (!e.relatedTarget) drop.classList.remove('over'); });
    W.addEventListener('drop', e => { if (!hasFiles(e)) return; e.preventDefault(); drop.classList.remove('over'); const f = [...e.dataTransfer.files], en = [...(e.dataTransfer.items || [])].map(i => i.webkitGetAsEntry?.()).filter(Boolean), dirs = en.some(x => x.isDirectory); if (!dirs && !f.some(x => TYPES.test(x.name) || /\.zip$/i.test(x.name))) return; if (!dlg.open && !q('dialog[open]')) dlg.showModal(); dirs ? walk(en).then(add) : add(f); });
    W.addEventListener('beforeunload', e => { if (running) e.preventDefault(); });
  }
  W.AfterhoursImport = { add, start, items: () => items.slice(), _tags: readTags, _unzip: unzip };
})();
