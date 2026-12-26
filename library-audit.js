'use strict';
/* Afterhours Library health: duplicate / version audit, quality report, FLAC-upgrade
   suggestions and opt-in playlist maintenance for smart rules.
   Frontend analysis only. It never edits the catalogue, vault or pipeline, never triggers
   acquisition, and only modifies playlists that this module created after explicit opt-in. */
(function (root) {
  const SYNC_KEY = 'afterhours:library-audit-sync';
  const VERSION_WORDS = [
    ['karaoke', /\bkaraoke\b/i], ['made popular by', /\b(made popular|popularized|popularised) by\b/i],
    ['originally performed by', /\boriginally (performed|recorded|by)\b/i], ['in the style of', /\bin the style of\b/i],
    ['backing track', /\b(backing track|minus one|sing[- ]?along)\b/i], ['tribute', /\btribute\b/i],
    ['cover', /\bcovers?\b|\bcover version\b/i], ['sped up', /\b(sped|speed(ed)?)[ -]?up\b|\bnightcore\b/i],
    ['slowed', /\bslowed( \+ reverb|\b)|\breverb(ed)?\b/i], ['instrumental', /\binstrumental\b/i],
    ['acoustic', /\bacoustic\b/i], ['live', /\blive (at|from|in|on|version|session)\b|\(live\)|\[live\]|\blive\b$/i],
    ['remix', /\bre-?mix(ed)?\b|\bbootleg\b|\bmashup\b|\bedit\b$/i]
  ];
  const norm = s => String(s || '').normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
  const stripFeat = s => String(s || '').replace(/[\(\[]\s*(feat|ft|with)\.?[^\)\]]*[\)\]]/ig, '').replace(/\s+(feat|ft)\.?\s.*$/i, '');
  const primaryArtist = s => stripFeat(s).split(/\s*(?:,|&|\band\b|\bx\b|;|\/|\bwith\b)\s*/i)[0];
  const plainKey = t => norm(stripFeat(t.title)) + '|' + norm(primaryArtist(t.artist));
  const qualityOf = t => { const q = String(t.quality || '').toUpperCase(); return q === 'FLAC' ? 'FLAC' : q.startsWith('MP3') ? 'MP3' : 'other'; };
  const isPlayable = t => typeof root.playable === 'function' ? root.playable(t) : !!(t && (t.src || t.blob || t.vault) && !t.missing);
  const adapter = () => root.AfterhoursTasteAdapter;
  const tokenOf = t => adapter()?.key ? adapter().key(t) : (t?.vault?.requestNumber ? 'req-' + t.vault.requestNumber : t?.id);
  const fmtMin = s => Math.round((s || 0) / 60);

  /* ---------- analysis ---------- */
  function entries(lib) {
    const reqs = new Map();
    try { for (const r of root.AfterhoursVault?.getRequests?.() || []) reqs.set(Number(r.number), r); } catch (e) {}
    const out = [], seenIds = new Set(), seenTok = new Set();
    for (const t of lib.requestedRows || []) {
      if (!t) continue;
      const ref = t.requestedNumber != null ? 'req-' + t.requestedNumber : t.id;
      out.push({ t, requested: true, ref, number: t.requestedNumber, intended: reqs.get(Number(t.requestedNumber)) || null });
      seenIds.add(t.id); if (t.vault?.requestNumber) seenTok.add('req-' + t.vault.requestNumber);
    }
    for (const t of lib.tracks || []) {
      if (!t || t.demo || t.missing || seenIds.has(t.id)) continue;
      const tok = t.vault?.requestNumber ? 'req-' + t.vault.requestNumber : null; // metadata copies of a vault file are the same file
      if (tok && seenTok.has(tok)) continue; if (tok) seenTok.add(tok);
      out.push({ t, requested: false, ref: t.id, intended: null });
    }
    return out;
  }
  const brief = e => ({ title: e.t.title, artist: e.t.artist, album: e.t.album || '', quality: String(e.t.quality || ''), playable: isPlayable(e.t), requestNumber: e.number ?? e.t.vault?.requestNumber ?? null, id: e.t.id, duration: e.t.duration || null });

  function versionHits(e) {
    const hits = [], want = e.intended ? [e.intended.title, e.intended.artist].join(' ') : '';
    for (const [word, re] of VERSION_WORDS) {
      for (const field of ['title', 'album', 'artist']) {
        const v = String(e.t[field] || '');
        if (!re.test(v) || (field === 'album' && word === 'live' && !/live/i.test(v))) continue;
        hits.push({ keyword: word, field, text: v, inRequest: !!(want && re.test(want)) });
        break;
      }
    }
    return hits;
  }

  function audit(lib) {
    lib = lib || { requestedRows: typeof requestedRows !== 'undefined' ? requestedRows : [], tracks: typeof tracks !== 'undefined' ? tracks : [], journal: adapter()?.journal?.() || {}, favorite: t => !!(adapter()?.favorite?.(t)), key: tokenOf };
    const list = entries(lib), fav = lib.favorite || (() => false), key = lib.key || tokenOf, journal = lib.journal || {};
    // exact duplicates
    const groups = new Map();
    for (const e of list) { const k = plainKey(e.t); if (k.length < 3) continue; (groups.get(k) || groups.set(k, []).get(k)).push(e); }
    const duplicates = [], formatPairs = [];
    for (const [k, g] of groups) {
      if (g.length > 1) {
        const sameFile = new Set(g.map(e => e.t.id)).size < g.length;
        duplicates.push({
          kind: 'exact-duplicate', key: k, title: g[0].t.title, artist: g[0].t.artist, count: g.length,
          playable: g.filter(e => isPlayable(e.t)).length, qualities: g.map(e => qualityOf(e.t)),
          note: sameFile ? 'Several requests resolve to the same file.' : '', entries: g.map(brief),
          evidence: 'Same normalised title "' + norm(stripFeat(g[0].t.title)) + '" and artist "' + norm(primaryArtist(g[0].t.artist)) + '" in ' + g.length + ' entries.'
        });
      }
      const flac = g.filter(e => isPlayable(e.t) && qualityOf(e.t) === 'FLAC'), mp3 = g.filter(e => isPlayable(e.t) && qualityOf(e.t) === 'MP3');
      if (flac.length && mp3.length && !versionHits(flac[0]).length) formatPairs.push({
        kind: 'mp3+flac', title: flac[0].t.title, artist: flac[0].t.artist, flac: flac.map(brief), mp3: mp3.map(brief),
        evidence: 'The same song by the same artist is playable as FLAC (' + flac.length + ') and MP3 (' + mp3.length + ').'
      });
    }
    // alternate versions
    const versionIssues = [];
    for (const e of list) {
      const hits = versionHits(e); if (!hits.length) continue;
      const i = e.intended;
      versionIssues.push({
        kind: e.requested ? 'requested-wrong-version' : 'alternate-version', title: e.t.title, artist: e.t.artist, album: e.t.album || '',
        requested: e.requested, playable: isPlayable(e.t), quality: String(e.t.quality || ''), requestNumber: e.number ?? e.t.vault?.requestNumber ?? null,
        intended: i ? { title: i.title, artist: i.artist } : null, hits,
        evidence: hits.map(h => 'matched "' + h.keyword + '" in ' + h.field + ' "' + h.text + '"').join('; ') + ' (artist: ' + (e.t.artist || 'unknown') + ')' + (i ? '; request #' + e.number + ' is "' + i.title + '" by ' + i.artist + (hits.every(h => h.inRequest) ? ' (the request itself names this version; confirm it is the one you want)' : ' (the request did not ask for this version)') : '')
      });
    }
    // quality + upgrades
    const quality = { FLAC: 0, MP3: 0, other: 0, unavailable: 0, total: list.length };
    for (const e of list) { if (!isPlayable(e.t)) quality.unavailable++; else quality[qualityOf(e.t)]++; }
    const flacKeys = new Set(list.filter(e => isPlayable(e.t) && qualityOf(e.t) === 'FLAC').map(e => plainKey(e.t)));
    const upgrades = [], seen = new Set();
    for (const e of list) {
      if (!isPlayable(e.t) || qualityOf(e.t) !== 'MP3' || flacKeys.has(plainKey(e.t))) continue;
      const id = key(e.t); if (!id || seen.has(id)) continue; seen.add(id);
      const r = journal.tracks?.[id] || {}, plays = Number(r.count) || 0, minutes = fmtMin(r.listenedSeconds), f = !!fav(e.t);
      if (!plays && !minutes && !f) continue;
      upgrades.push({ ...brief(e), plays, minutes, favorite: f, score: plays * 2 + minutes + (f ? 12 : 0), label: 'Suggestion: upgrade to FLAC (handled by the library pipeline)' });
    }
    upgrades.sort((a, b) => b.score - a.score || b.plays - a.plays);
    const otherMp3 = quality.MP3 - upgrades.length;
    return {
      generatedAt: new Date().toISOString(), counts: { duplicates: duplicates.length, versionIssues: versionIssues.length, formatPairs: formatPairs.length, upgradeSuggestions: upgrades.length, entries: list.length },
      quality, duplicates, versionIssues, formatPairs, upgrades, unplayedMp3: Math.max(0, otherMp3)
    };
  }

  /* ---------- report outputs ---------- */
  function reportText(a) {
    const L = ['Afterhours library health, ' + a.generatedAt.slice(0, 10), '',
      'Entries: ' + a.counts.entries + ' | FLAC ' + a.quality.FLAC + ' | MP3 ' + a.quality.MP3 + ' | other ' + a.quality.other + ' | unavailable ' + a.quality.unavailable, '',
      'Duplicates (' + a.duplicates.length + ')'];
    for (const d of a.duplicates) L.push('- ' + d.title + ' / ' + d.artist + ': ' + d.count + ' entries, ' + d.playable + ' playable (' + d.qualities.join(', ') + ')');
    L.push('', 'Version issues (' + a.versionIssues.length + ')');
    for (const v of a.versionIssues) L.push('- ' + v.title + ' / ' + v.artist + ': ' + v.evidence);
    L.push('', 'MP3 + FLAC of the same song (' + a.formatPairs.length + ')');
    for (const p of a.formatPairs) L.push('- ' + p.title + ' / ' + p.artist);
    L.push('', 'Suggestion: upgrade to FLAC (handled by the library pipeline) (' + a.upgrades.length + ')');
    a.upgrades.slice(0, 50).forEach((u, i) => L.push((i + 1) + '. ' + u.title + ' / ' + u.artist + ' - ' + u.plays + ' plays, ' + u.minutes + ' min' + (u.favorite ? ', favourite' : '')));
    return L.join('\n');
  }
  function exportPayload(a) {
    return { schema: 'afterhours.library-audit/1', generatedAt: a.generatedAt, advisory: true, note: 'Suggestions only. Nothing has been changed; the library pipeline decides what to act on.', counts: a.counts, quality: a.quality,
      duplicates: a.duplicates, versionIssues: a.versionIssues, formatPairs: a.formatPairs, upgradeSuggestions: a.upgrades };
  }

  /* ---------- playlist maintenance (opt-in) ---------- */
  const store = () => { try { return JSON.parse(localStorage.getItem(SYNC_KEY) || '{}') || {}; } catch (e) { return {}; } };
  const saveStore = s => { try { localStorage.setItem(SYNC_KEY, JSON.stringify(s)); } catch (e) {} };
  const syncName = r => '⟳ ' + (r.name || 'Untitled rule');
  const liveRules = j => Object.entries(j?.smartRules || {}).filter(([, r]) => r && !r.deleted).sort((a, b) => (b[1].updatedAt || 0) - (a[1].updatedAt || 0));

  // ctx (tests): {playlists, rules, enabled, library, journal, key, favorite, matchRules}; a supplied ctx is never persisted.
  function syncRules(ctx) {
    const stub = !!ctx, a = adapter(), M = ctx?.matchRules || root.AfterhoursTasteRules?.matchRules;
    const res = { updated: [], created: [], released: [], skipped: [] };
    if (!M) { res.skipped.push('smart rules unavailable'); return res; }
    const pls = ctx?.playlists || (typeof playlists !== 'undefined' ? playlists : null), enabled = ctx?.enabled || store();
    const journal = ctx?.journal || a?.journal?.(), library = ctx?.library || a?.library?.();
    if (!pls || !journal || !library) { res.skipped.push('library not ready'); return res; }
    const rules = ctx?.rules || journal.smartRules || {}, key = ctx?.key || a.key, fav = ctx?.favorite || a.favorite;
    let changed = false;
    for (const [rid, st] of Object.entries(enabled)) {
      if (!st || !st.playlistId) continue;
      const pl = pls.find(p => p.id === st.playlistId), rule = rules[rid];
      if (!pl || pl.autoSync !== rid) { if (!stub) delete enabled[rid]; res.released.push(rid); changed = true; continue; } // never touch playlists we do not own
      if (!rule) { res.skipped.push(rid); continue; } // not synced to this device yet: keep the opt-in
      if (rule.deleted) { delete pl.autoSync; if (!stub) delete enabled[rid]; res.released.push(rid); changed = true; continue; } // rule gone: leave static
      const ids = M(library, journal, key, rule, fav).map(t => t.id), name = syncName(rule);
      if (!ids.length && (pl.ids || []).length) { res.skipped.push(rid); continue; } // library not unlocked yet: don't empty it
      if (ids.join('\u001f') !== (pl.ids || []).join('\u001f') || pl.name !== name) { pl.ids = ids; pl.name = name; res.updated.push(pl.id); changed = true; }
    }
    if (changed && !stub) { saveStore(enabled); try { root.persist?.(); root.render?.(); } catch (e) {} }
    return res;
  }
  function setSync(rid, on, ctx) {
    const stub = !!ctx, a = adapter(), journal = ctx?.journal || a?.journal?.(), rule = (ctx?.rules || journal?.smartRules || {})[rid];
    const pls = ctx?.playlists || (typeof playlists !== 'undefined' ? playlists : null), enabled = ctx?.enabled || store();
    if (!pls || !rule) return null;
    const id = 'sync-' + rid;
    let pl = pls.find(p => p.id === id);
    if (on) {
      if (!pl) { pl = { id, name: syncName(rule), ids: [], autoSync: rid }; pls.push(pl); } else pl.autoSync = rid;
      enabled[rid] = { playlistId: id, since: Date.now() };
      if (!stub) saveStore(enabled);
      syncRules(ctx ? { ...ctx, enabled } : undefined);
      if (!stub) { try { root.persist?.(); root.render?.(); } catch (e) {} }
    } else {
      if (pl && pl.autoSync === rid) delete pl.autoSync;
      delete enabled[rid];
      if (!stub) { saveStore(enabled); try { root.persist?.(); root.render?.(); } catch (e) {} }
    }
    return pl || null;
  }

  /* ---------- UI ---------- */
  if (typeof document === 'undefined') { root.AfterhoursLibraryAudit = { audit, syncRules, setSync, reportText, exportPayload }; return; }
  const E = (tag, text, cls) => { const e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; };
  let dialog, cache = null, cacheSig = '', chips = [];
  const sigNow = () => (typeof requestedRows !== 'undefined' ? requestedRows.length : 0) + ':' + (typeof tracks !== 'undefined' ? tracks.length : 0) + ':' + (() => { try { const j = adapter()?.journal?.(); let n = 0; for (const r of Object.values(j?.tracks || {})) n += (r.count || 0) + Math.round((r.listenedSeconds || 0) / 60); return n + ':' + Object.keys(j?.smartRules || {}).length + ':' + (typeof favorites !== 'undefined' ? favorites.size : 0); } catch (e) { return ''; } })();
  function current() { const s = sigNow(); if (!cache || s !== cacheSig) { cache = audit(); cacheSig = s; } return cache; }
  const chipText = a => { const c = a.counts, n = (x, one, many) => x ? [x + ' ' + (x === 1 ? one : many)] : []; // only what needs attention; nothing to fix is just "Library health"
  return [...n(c.duplicates, 'duplicate', 'duplicates'), ...n(c.versionIssues, 'version issue', 'version issues'), ...n(c.upgradeSuggestions, 'upgrade suggestion', 'upgrade suggestions')].join(' · ') || 'Library health'; };

  const css = '.audit-chip-wrap{margin:8px 0 6px}.audit-chip{display:inline-flex;align-items:center;gap:8px;min-height:40px;border:1px solid #39393f;border-radius:999px;background:#1b1b20;color:var(--text,#f3f1f4);padding:8px 14px;font-size:13px;max-width:100%;text-align:left}.audit-chip:hover{border-color:var(--accent,#c3ef87)}.audit-chip i{font-style:normal;color:var(--accent,#c3ef87)}'
    + '.audit-dialog{width:min(760px,calc(100% - 20px));max-height:calc(100dvh - 24px);overflow:auto;border:1px solid var(--line,#282830);border-radius:16px;background:var(--panel,#17171c);color:var(--text,#f3f1f4);padding:0}.audit-dialog::backdrop{background:rgba(5,5,8,.7)}'
    + '.audit-shell{padding:22px}.audit-shell header{display:flex;justify-content:space-between;gap:12px}.audit-shell header span{font-size:11px;letter-spacing:.12em;color:var(--accent,#c3ef87)}.audit-shell h2{margin:6px 0 4px;font-family:"Space Grotesk",sans-serif;font-size:26px}.audit-shell h3{margin:24px 0 6px;font-family:"Space Grotesk",sans-serif;font-size:17px}.audit-shell p{color:var(--muted,#9999a7);margin:4px 0 10px;font-size:13px}'
    + '.audit-close{min-width:44px;min-height:44px}.audit-stats{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}.audit-stats div{background:var(--card,#1d1d24);border:1px solid var(--line,#282830);border-radius:12px;padding:10px}.audit-stats b{display:block;font-size:22px;font-variant-numeric:tabular-nums}.audit-stats small{color:var(--muted,#9999a7)}'
    + '.audit-item{background:var(--card,#1d1d24);border:1px solid var(--line,#282830);border-radius:12px;padding:10px 12px;margin:6px 0}.audit-item strong{display:block;overflow-wrap:anywhere}.audit-item small{display:block;color:var(--muted,#9999a7);margin-top:3px;overflow-wrap:anywhere}.audit-item .ev{color:#d9d6a8}.audit-tag{display:inline-block;font-size:11px;border:1px solid #50505a;border-radius:99px;padding:1px 8px;margin-right:6px;color:var(--accent,#c3ef87)}.audit-sug{color:var(--accent,#c3ef87)}'
    + '.audit-actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:18px}.audit-actions button,.audit-more{min-height:44px;border:1px solid #50505a;background:#2d2d33;border-radius:10px;padding:9px 14px;font-weight:600}.audit-more{width:100%;margin-top:6px}.audit-sync{display:flex;gap:12px;align-items:center;min-height:48px;padding:6px 0;border-bottom:1px solid var(--line,#282830)}.audit-sync input{width:22px;height:22px;accent-color:var(--accent,#c3ef87);flex:0 0 22px}.audit-sync div{flex:1;min-width:0}.audit-sync small{display:block;color:var(--muted,#9999a7)}.audit-empty{color:var(--muted,#9999a7);font-size:13px;padding:8px 0}'
    + '@media(max-width:520px){.audit-shell{padding:16px}.audit-stats{grid-template-columns:repeat(2,1fr)}.audit-chip{font-size:12px;border-radius:14px}}';
  const style = document.createElement('style'); style.textContent = css; document.head.append(style);

  function list(parent, items, make, limit = 8, empty) {
    if (!items.length) { parent.append(E('p', empty, 'audit-empty')); return; }
    const draw = n => { parent.querySelectorAll('.audit-row').forEach(x => x.remove()); items.slice(0, n).forEach(i => { const r = make(i); r.classList.add('audit-row'); moreBtn ? parent.insertBefore(r, moreBtn) : parent.append(r); }); if (moreBtn) { moreBtn.hidden = n >= items.length; moreBtn.textContent = 'Show more (' + (items.length - n) + ')'; } };
    let moreBtn = null;
    if (items.length > limit) { moreBtn = E('button', '', 'audit-more'); moreBtn.type = 'button'; let n = limit; moreBtn.onclick = () => draw(n += 20); parent.append(moreBtn); }
    draw(limit);
  }
  const item = (title, sub, evidence, tag) => { const d = E('div', '', 'audit-item'); const s = E('strong', title); if (tag) { const t = E('span', tag, 'audit-tag'); s.prepend(t); } d.append(s); if (sub) d.append(E('small', sub)); if (evidence) d.append(E('small', 'Evidence: ' + evidence, 'ev')); return d; };

  function ensure() {
    if (dialog) return;
    dialog = document.createElement('dialog'); dialog.className = 'audit-dialog'; dialog.setAttribute('aria-labelledby', 'auditTitle');
    dialog.innerHTML = '<div class="audit-shell"><header><div><span>AFTERHOURS / LIBRARY HEALTH</span><h2 id="auditTitle">Library health</h2><p>Read-only analysis of your library. Nothing here changes, deletes or downloads music.</p></div><button class="audit-close" type="button" aria-label="Close Library health">✕</button></header><div id="auditBody"></div><div class="audit-actions"><button id="auditCopy" type="button">Copy report</button><button id="auditExport" type="button">Export for pipeline</button></div><p id="auditStatus" role="status"></p></div>';
    document.body.append(dialog);
    dialog.querySelector('.audit-close').onclick = () => dialog.close();
    dialog.addEventListener('click', e => { if (e.target === dialog) dialog.close(); });
    dialog.querySelector('#auditCopy').onclick = async () => {
      const t = reportText(current()), s = dialog.querySelector('#auditStatus');
      try { await navigator.clipboard.writeText(t); s.textContent = 'Report copied to the clipboard.'; } catch (e) { s.textContent = 'Clipboard blocked by the browser; use Export for pipeline instead.'; }
    };
    dialog.querySelector('#auditExport').onclick = () => {
      const blob = new Blob([JSON.stringify(exportPayload(current()), null, 2)], { type: 'application/json' }), u = URL.createObjectURL(blob), a = E('a'); a.href = u; a.download = 'afterhours-library-audit-' + new Date().toISOString().slice(0, 10) + '.json';
      document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000);
      dialog.querySelector('#auditStatus').textContent = 'Exported a JSON file. It contains suggestions only; hand it to the library pipeline.';
    };
  }
  function paint() {
    const a = cache = audit(); cacheSig = sigNow(); const body = dialog.querySelector('#auditBody'); body.replaceChildren();
    const stats = E('div', '', 'audit-stats');
    for (const [n, l] of [[a.quality.FLAC, 'FLAC'], [a.quality.MP3, 'MP3'], [a.quality.other, 'Other formats'], [a.quality.unavailable, 'Not available']]) { const d = E('div'); d.append(E('b', String(n)), E('small', l)); stats.append(d); }
    body.append(E('h3', 'Quality'), E('p', a.counts.entries + ' entries across your requested list and library.'), stats);
    const sec = (title, sub) => { const s = document.createElement('section'); s.append(E('h3', title), E('p', sub)); body.append(s); return s; };
    list(sec('Duplicates (' + a.duplicates.length + ')', 'The same normalised title and artist appearing more than once.'), a.duplicates, d => item(d.title + ' · ' + d.artist, d.count + ' entries, ' + d.playable + ' playable: ' + d.entries.map(e => (e.quality || '?') + (e.playable ? '' : ' (unavailable)') + (e.album ? ' on ' + e.album : '')).join(' | ') + (d.note ? ' ' + d.note : ''), d.evidence, 'Duplicate'), 6, 'No exact duplicates found.');
    list(sec('Version issues (' + a.versionIssues.length + ')', 'Entries that look like live, karaoke, tribute, cover or other alternate versions.'), a.versionIssues, v => item(v.title + ' · ' + v.artist, (v.requested ? 'Requested row' : 'Library track') + (v.playable ? ', playable ' + v.quality : ', unavailable'), v.evidence, v.hits[0].keyword), 8, 'No alternate-version entries found.');
    list(sec('Same song as MP3 and FLAC (' + a.formatPairs.length + ')', 'You already hold both formats, so the MP3 is redundant.'), a.formatPairs, p => item(p.title + ' · ' + p.artist, null, p.evidence, 'MP3+FLAC'), 5, 'No songs are held in both formats.');
    const up = sec('Upgrade suggestions (' + a.upgrades.length + ')', 'MP3s you play or favourite most, ranked. ' + a.unplayedMp3 + ' other MP3s have no listening evidence yet. Suggestions only, no acquisition is triggered here.');
    list(up, a.upgrades, u => { const d = item(u.title + ' · ' + u.artist, u.plays + ' plays · ' + u.minutes + ' min listened' + (u.favorite ? ' · favourite' : '') + ' · ' + u.quality); const s = E('small', u.label, 'audit-sug'); d.append(s); return d; }, 8, 'No MP3s with listening evidence yet.');
    const sy = sec('Keep a playlist in sync', 'Opt in per smart rule. Afterhours then maintains a playlist named "⟳ rule name". Only playlists created here are ever changed; turning it off leaves a normal static playlist.');
    const j = adapter()?.journal?.(), rules = liveRules(j), en = store();
    if (!rules.length) sy.append(E('p', 'No saved smart rules yet. Create one in Smart rules.', 'audit-empty'));
    for (const [rid, r] of rules) {
      const row = E('label', '', 'audit-sync'), cb = E('input'); cb.type = 'checkbox'; cb.checked = !!en[rid];
      const d = E('div'); d.append(E('span', r.name || 'Untitled rule'), E('small', cb.checked ? 'Playlist "' + syncName(r) + '" is kept up to date.' : 'Off. Enabling creates the playlist "' + syncName(r) + '".'));
      cb.onchange = () => { setSync(rid, cb.checked); paint(); refreshChips(); };
      row.append(cb, d); sy.append(row);
    }
  }
  function open() { ensure(); paint(); if (!dialog.open) dialog.showModal(); }

  function refreshChips() { const t = chipText(current()); for (const c of document.querySelectorAll('.audit-chip')) { const s = c.querySelector('span'); if (s && s.textContent !== t) s.textContent = t; } }
  function inject() {
    const tabs = document.getElementById('availabilityTabs');
    if (tabs && !document.getElementById('auditChipWrap')) {
      const w = E('div', '', 'audit-chip-wrap'); w.id = 'auditChipWrap';
      const b = E('button', '', 'audit-chip'); b.type = 'button'; b.setAttribute('aria-haspopup', 'dialog'); b.append(E('i', '✚'), E('span', 'Library health')); b.onclick = open;
      w.append(b); const tools = document.getElementById('experienceLibraryTools'); if (tools) tools.append(w); else tabs.before(w); refreshChips();
    }
    const st = document.getElementById('settings');
    if (st && !st.querySelector('#auditSettingsRow')) {
      const row = E('div'); row.id = 'auditSettingsRow'; const h = E('h3', 'Library health'), p = E('p', 'Find duplicates, wrong versions and MP3s worth upgrading. Read-only.'), b = E('button', 'Open Library health', 'green'); b.type = 'button'; b.onclick = () => { st.close(); open(); };
      row.append(E('hr'), h, p, b); const anchor = st.querySelector('#clearDemo'); anchor ? anchor.after(row) : st.append(row);
    }
  }
  let injT = 0; const kick = () => { clearTimeout(injT); injT = setTimeout(() => { inject(); refreshChips(); }, 400); };
  new MutationObserver(kick).observe(document.documentElement, { childList: true, subtree: true });

  // debounced membership maintenance: runs when library or listening signature changes
  let lastSyncSig = '', syncT = 0;
  const maybeSync = () => { if (document.hidden) return; const s = sigNow(); if (s === lastSyncSig) return; lastSyncSig = s; if (Object.keys(store()).length) syncRules(); refreshChips(); };
  const schedule = () => { clearTimeout(syncT); syncT = setTimeout(maybeSync, 2500); };
  document.addEventListener('visibilitychange', schedule);
  document.addEventListener('DOMContentLoaded', () => { inject(); schedule(); });
  document.addEventListener('ended', schedule, true);
  setInterval(() => { if (!document.hidden) schedule(); }, 30000);
  if (document.readyState !== 'loading') { inject(); schedule(); }

  root.AfterhoursLibraryAudit = { audit: () => current(), open, syncRules, setSync, reportText, exportPayload, _audit: audit };
})(typeof window === 'undefined' ? globalThis : window);
