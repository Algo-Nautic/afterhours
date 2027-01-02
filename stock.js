'use strict';
// stock.js: “Fresh songs for you”. A few times a day the app looks for songs that fit your taste among those whose artists publish them
// under Creative Commons and allow downloads (Jamendo), and asks your importer to store one. The download runs on the importer, not here,
// so what you hear is never interrupted and nothing starts to play by itself. Never Soulseek: those songs only ever come when you ask.
(function (G) {
 const DAY = 864e5, FIT = 'fit', SIZES = [0, 1, 3, 5, FIT], KEY = 'afterhours:stock-v1', BASIS = 'creative_commons_download_allowed_by_artist', N = s => String(s ?? '').normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
 // Jamendo's own names for styles that are written in many ways.
 const STYLES = [[/hiphop|rap|trap|boombap/, 'hiphop'], [/rb$|rnb|randb/, 'rnb'], [/soul/, 'soul'], [/reggae|dancehall/, 'reggae'], [/blues/, 'blues'], [/jazz/, 'jazz'], [/house/, 'house'], [/techno/, 'techno'], [/drumandbass|dnb/, 'drumnbass'], [/edm|electro|synth/, 'electronic'], [/ambient/, 'ambient'], [/lofi|chill|downtempo/, 'chillout'], [/metal/, 'metal'], [/punk/, 'punk'], [/folk|singersongwriter|acoustic/, 'folk'], [/country/, 'country'], [/funk/, 'funk'], [/disco|dance/, 'dance'], [/latin|salsa|reggaeton/, 'latin'], [/classical|orchestra/, 'classical'], [/indie/, 'indie'], [/poprock/, 'poprock'], [/rock|grunge/, 'rock'], [/bollywood|filmi|desi|bhangra|punjabi|indian/, 'world'], [/pop/, 'pop']];
 const styleOf = tag => { const k = N(tag); return STYLES.find(([re]) => re.test(k))?.[1] || ''; };
 // Pure. Your styles with their weight, 1 for the strongest.
 function styles(T) { const m = new Map(); for (const t of T?.tags || []) { const s = styleOf(t.name); if (s) m.set(s, (m.get(s) || 0) + t.w); } const top = Math.max(0, ...m.values()); return new Map([...m].map(([k, w]) => [k, w / top]).sort((a, b) => b[1] - a[1])); }
 // Which to ask for today: the strongest two always, two others in turn.
 function ask(S, day) { const all = [...S.keys()], rest = all.slice(2, 10).filter(s => S.get(s) >= GOOD), out = all.slice(0, 2); for (let i = 0; i < 2 && i < rest.length; i++) out.push(rest[(day * 2 + i) % rest.length]); return [...new Set(out)]; }
 // Versions of other people's songs are not the artist's to give away, whatever the page says.
 const BORROWED = /\b(?:remix|cover|bootleg|mash-?up|karaoke|tribute|type beat|instrumental version|soundtrack|episode)\b/i;
 // Music made to stand behind a video or a shop, not to be listened to. Who makes it makes little else, so the artist is left out with it.
 const BEHIND = /^(?:instrumental|background|backgroundmusic|corporate|advertising|commercial|presentation|vlog|cinematic|trailer|soundtrack|film|documentary|meditation|relaxation|chillhop|lofi|lounge|ambient)$/, SUNG = /^(?:voice|vocals?|singing|rap|singersongwriter)$/, PLAIN = /^(?:voice|vocals?|acoustic|neutral|new)$/;
 // What you did with a song it brought you: 1 liked, -1 turned down, 0 not heard yet.
 const opinion = (r, say, heart) => say === 'hide' || say === 'less' ? -1 : say === 'more' || heart ? 1 : (r?.completions || 0) >= Math.max(1, r?.skips || 0) ? 1 : r?.skips > 0 ? -1 : 0;
 // The songs offered, best for you first: sung, in a style you really play, by an artist you have not turned down. Among those, the ones most
 // like what you kept of earlier songs and least like what you skipped, then what others play most. told: idOf(song) -> opinion.
 // Not what you have, were given before, hid or keep skipping.
 const GOOD = .25;
 const main = (tags, S) => (tags || []).map(styleOf).filter(Boolean).sort((a, b) => (S.get(b) || 0) - (S.get(a) || 0))[0] || '';
 function choose(items, { S, T, log = {}, told = new Map(), have = () => false }) {
  const all = (items || []).filter(x => x?.title && x.artist), given = new Map(); for (const x of Object.values(log)) given.set(N(x.a), (given.get(N(x.a)) || 0) + 1);
  const quiet = ['ambient', 'classical', 'chillout'].includes([...S.keys()][0]), behind = new Set(all.filter(x => (x.tags || []).some(g => BEHIND.test(N(g)))).map(x => N(x.artist)));
  const offered = new Map(all.map(x => [idOf(x), x])), who = new Map(), learnt = new Map();
  for (const [id, y] of told) { if (!y) continue; const a = id.slice(id.indexOf('|') + 1); who.set(a, (who.get(a) || 0) + y); for (const g of new Set((log[id]?.g || offered.get(id)?.tags || []).map(N))) if (g && !PLAIN.test(g)) { const c = learnt.get(g) || [0, 0]; c[0] += y; c[1]++; learnt.set(g, c); } }
  const taught = x => { const l = [...new Set((x.tags || []).map(N))].filter(g => g && !PLAIN.test(g)).map(g => learnt.get(g) || [0, 0]).map(([y, n]) => y / (n + 2)); return l.length ? l.reduce((a, b) => a + b, 0) / l.length : 0; };
  // Each style its share, as you play it: after a few songs of one it is another's turn.
  const lately = Object.entries(log).sort((a, b) => b[1].at - a[1].at).slice(0, 8).map(([id, l]) => main(l.g || offered.get(id)?.tags, S)).filter(Boolean), sum = [...S.values()].filter(w => w >= GOOD).reduce((a, b) => a + b, 0) || 1;
  const turn = x => { const m = main(x.tags, S); return lately.length < 3 ? 0 : 2 * Math.min(0, (S.get(m) || 0) / sum - lately.filter(s => s === m).length / lately.length); };
  return all.filter(x => x.duration >= 75 && x.duration <= 600 && /^https?:\/\/creativecommons\.org\/licenses\//.test(x.licence || '') && !BORROWED.test(x.title) && !log[idOf(x)] && !told.has(idOf(x)) && !have(x) && (T?.am?.get(N(x.artist))?.score || 0) >= 0 && (who.get(N(x.artist)) || 0) >= 0
    && (quiet || !behind.has(N(x.artist)) && (x.tags || []).some(g => SUNG.test(N(g)))))
   .map(x => { const own = [...new Set((x.tags || []).map(styleOf).filter(Boolean))].map(s => S.get(s) || 0).sort((a, b) => b - a), bad = Math.max(0, ...(x.tags || []).map(g => T?.badTags?.get(N(g)) || 0));
    return { ...x, own: own[0] || 0, fit: (own[0] || 0) + .4 * (own[1] || 0) + .2 * (own[2] || 0) + .3 * (1 - Math.min(100, x.rank || 100) / 100) - .5 * (given.get(N(x.artist)) || 0) - Math.min(1, bad / 2) + 2 * Math.min(.5, T?.am?.get(N(x.artist))?.score || 0), learnt: 1.5 * taught(x) + Math.min(1, .5 * (who.get(N(x.artist)) || 0)) }; })
   .filter(x => x.own >= GOOD && x.fit > .3).map(x => ({ ...x, fit: x.fit + x.learnt + turn(x) })).sort((a, b) => b.fit - a.fit || (a.title < b.title ? -1 : 1));
 }
 // “5 or more”: what is left of the month's half for these songs, spread over its remaining days. An ordinary one is about 6 MB.
 // Never under 5: the importer itself stops when the half is used up, and the songs you ask for keep the rest.
 function daily(usage, now = new Date()) {
  const month = now.toISOString().slice(0, 7), max = Number(usage?.maxRawBytes) || 0, used = usage?.month === month ? Number(usage.rawBytesReserved) || 0 : 0, days = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0)).getUTCDate() - now.getUTCDate() + 1;
  return Math.max(5, Math.min(12, Math.floor((max / 2 - used) / days / 6e6)));
 }
 const idOf = x => N(x.title) + '|' + N(x.artist);
 if (typeof module !== 'undefined' && module.exports) module.exports = { styles, ask, choose, opinion, styleOf, idOf, daily, BASIS };
 if (typeof window === 'undefined') return;
 const D = document, TR = () => G.AfterhoursTracker, TA = () => G.AfterhoursTasteAdapter, E = () => G.AfterhoursTasteEngine;
 const today = (d = new Date()) => d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
 const load = () => { let v = null; try { v = JSON.parse(localStorage.getItem(KEY)); } catch {} return { n: SIZES.includes(v?.n) && (v.set || v.n !== 3) ? v.n : FIT, set: !!v?.set, /* 3 was the default until “5 or more” came, not a choice */ day: v?.day || '', done: v?.done || 0, tries: v?.tries || 0, going: v?.going || null, log: v?.log && typeof v.log === 'object' ? v.log : {}, last: v?.last || null }; };
 const st = load(), save = () => { const old = Object.entries(st.log).sort((a, b) => b[1].at - a[1].at); if (old.length > 600) st.log = Object.fromEntries(old.slice(0, 600)); try { localStorage.setItem(KEY, JSON.stringify(st)); } catch {} };
 let busy = false, wait = 0, note = ''; const perDay = () => st.n === FIT ? daily(G.AfterhoursVault?.getUsage?.()) : st.n;
 const playing = () => { const a = D.getElementById('audio'); return !!a && !a.paused; };
 const offline = () => globalThis.AfterhoursNetwork?.offline() ?? navigator.onLine === false;
 const pause = (ms, why) => { wait = Date.now() + ms; note = why; paint(); };
 const body = x => ({ title: x.title, artist: x.artist, album: x.album || '', duration: x.duration, text: '', origin: 'Jamendo', licenseConfirmed: true, licenseBasis: BASIS });
 // One small step at a time: find a song, or look how the one on its way is doing.
 // Songs picked on your other devices count too: the catalogue says when each came.
 const came = () => { const t = today(); try { return (G.AfterhoursVault?.getRequests?.() || []).filter(r => r.open?.addedAt && today(new Date(r.open.addedAt)) === t).length; } catch { return 0; } };
 // The library is shared: songs nobody asked for come for its owner. Anyone else turns this on themselves.
 const guest = () => { if (!st.set && G.AfterhoursPeople?.current()) st.n = 0; };
 async function step() {
  guest();
  const t = today(); if (st.day !== t) { Object.assign(st, { day: t, done: 0, tries: 0 }); save(); }
  if (busy || Date.now() < wait || offline() || D.hidden && !playing() || !TR()?.cloudState?.().connected || !st.going && (!st.n || Math.max(st.done, came()) >= perDay() || st.tries >= perDay() + 4)) return;
  const lib = TA()?.library?.() || []; if (!lib.some(x => x.vault)) return;
  busy = true;
  try { await (st.going ? follow() : find(lib)); } catch { pause(3e5, 'Waiting for the importer.'); } finally { busy = false; paint(); }
 }
 // What became of the songs it brought, from your plays on every device. The names in the catalogue, not the ones you gave them.
 function verdicts(lib) {
  const by = new Map(lib.filter(t => t.vault?.requestNumber).map(t => [Number(t.vault.requestNumber), t])), j = TA().journal(), m = new Map();
  for (const r of G.AfterhoursVault?.getRequests?.() || []) { if (!r.open?.addedAt) continue; const t = by.get(Number(r.number)), k = t && TA().key(t); m.set(idOf(r), t ? opinion(j.tracks?.[k], j.tasteFeedback?.[k]?.value, TA().favorite(t)) : 0); } return m;
 }
 async function find(lib) {
  const T = E().build({ library: lib, journal: TA().journal(), key: TA().key, liked: TA().favorite }), S = styles(T);
  if (!S.size) return pause(36e5, 'Play a few more songs first, so it knows your styles.');
  const r = await TR().free(ask(S, Math.floor(Date.now() / DAY)));
  if (r.status === 404) return pause(6 * 36e5, 'Your importer needs an update for this.'); if (r.status !== 200) return pause(9e5, 'The music source did not answer. Trying again later.');
  const have = x => { try { return !!(G.AfterhoursFind?.have({ title: x.title, artist: x.artist, album: x.album })); } catch { return false; } }, x = choose(r.data.items, { S, T, log: st.log, told: verdicts(lib), have })[0];
  if (!x) return pause(6 * 36e5, 'Nothing new fits your taste right now.');
  st.tries++; st.log[idOf(x)] = { a: x.artist, at: Date.now(), g: (x.tags || []).slice(0, 12) }; save();
  const g = await TR().grab(body(x)); if (g.status !== 200 && g.status !== 202) return pause(9e5, g.status === 409 ? 'The importer does not store songs now.' : 'The importer could not take a song. Trying again later.');
  st.going = { x, number: g.data.requestNumber, at: Date.now(), again: 0 }; save(); note = ''; wait = Date.now() + 2e4;
 }
 async function follow() {
  const w = st.going; wait = Date.now() + 2e4;
  const r = await TR().status(); if (r.status !== 200) return pause(12e4, 'Waiting for the importer.');
  const c = r.data, had = (c.recentAttempts || []).find(a => a.requestNumber === w.number);
  if (had?.phase === 'published') {
   st.going = null; st.done++; st.last = { title: w.x.title, artist: w.x.artist, at: Date.now() }; save(); await TR().refreshLibrary?.();
   try { toast('New for you: ' + w.x.title + ' · ' + w.x.artist); } catch {} return pause(6e4, '');
  }
  if (had?.phase === 'failed') { st.going = null; save(); return /budget/.test(had.error || '') ? pause(DAY / 2, 'This month’s share for new songs is used up.') : pause(3e5, ''); }
  if (c.job?.requestNumber === w.number && c.busy || (c.queue || []).includes(w.number)) return;
  // The importer restarted and forgot it: ask again, twice at most.
  if (Date.now() - w.at < 6e4) return; if (w.again >= 2) { st.going = null; save(); return pause(9e5, ''); }
  w.again++; w.at = Date.now(); save(); await TR().grab(body(w.x));
 }
 function set(n) { n = n === FIT ? n : +n; if (!SIZES.includes(n)) return; st.n = n; st.set = true; wait = 0; note = ''; save(); paint(); }
 function section() {
  const box = D.getElementById('dgSettings'), before = D.getElementById('dgStore')?.parentElement; if (!box || !before || D.getElementById('skBox')) return;
  const w = D.createElement('div'); w.id = 'skBox'; w.className = 'hb';
  w.innerHTML = '<h3 id="skTitle">Fresh songs for you</h3><div class="hb-sizes" role="radiogroup" aria-labelledby="skTitle">' + SIZES.map(n => '<button type="button" role="radio" data-sk="' + n + '" aria-label="' + (n === FIT ? 'Five or more a day, as the monthly limit allows' : n ? 'Up to ' + n + ' a day' : 'Off') + '">' + (n === FIT ? '5 or more' : n ? n + ' a day' : 'Off') + '</button>').join('') + '</div><p class="hb-state" id="skState" aria-live="polite"></p><p>Free songs in your styles from Jamendo, where artists allow downloads. Songs with singing only, and skipping one teaches it what not to bring. They join your library in “Fresh for you” while you listen.</p>';
  box.insertBefore(w, before); w.addEventListener('click', e => { const b = e.target.closest('[data-sk]'); if (b) set(b.dataset.sk); });
 }
 function paint() {
  guest();
  if (!D.getElementById('settings')?.open) return; section(); const w = D.getElementById('skBox'); if (!w) return;
  for (const b of w.querySelectorAll('[data-sk]')) b.setAttribute('aria-checked', String(b.dataset.sk === String(st.n)));
  const s = !st.n ? 'Off.' : !TR()?.cloudState?.().connected ? 'Connect cloud downloads on the Requests page first.' : st.going ? 'Getting ' + st.going.x.title + ' by ' + st.going.x.artist + '.' : st.done >= perDay() && st.day === today() ? 'Done for today: ' + st.done + (st.done === 1 ? ' new song.' : ' new songs.') : note || (st.last ? 'Last: ' + st.last.title + ' by ' + st.last.artist + '.' : 'Looking for the first one.');
  const p = D.getElementById('skState'); if (p.textContent !== s) p.textContent = s;
 }
 function start() { section(); const s = D.getElementById('settings'); if (s) new MutationObserver(paint).observe(s, { attributes: true, attributeFilter: ['open'] }); setTimeout(() => { step(); setInterval(step, 15000); }, 20000); } // the library and the first song go first
 G.AfterhoursStock = Object.freeze({ set, step, status: () => (guest(), { perDay: perDay(), choice: st.n, done: st.done, going: st.going?.x || null, last: st.last, note }) });
 D.readyState === 'loading' ? D.addEventListener('DOMContentLoaded', start) : setTimeout(start, 0);
})(typeof window === 'undefined' ? globalThis : window);
