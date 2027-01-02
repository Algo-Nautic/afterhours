# Feature inventory

Taken from the in-app feature list, the module headers and the screens, 26 December 2026, look added 27 December. **Tests** says what really checks a feature: *unit* (`tests/`), *browser* (Chromium), *iPhone* (simulator), *screen* (layout and injection audit only, not behaviour), *none*.

| Area | Feature | Module | Tests |
|---|---|---|---|
| Playback | Start, next, queue, shuffle, repeat, prefetch | `app.js`, `playback.js`, `prefetch.js` | unit, browser |
| | iPhone background and lock screen | `background.js` | unit, iPhone (hiding simulated) |
| | Gapless and crossfade (computers) | `playback.js` | browser |
| | Offline songs, cache, diagnostics | `vault.js`, `diag.js` | browser |
| | Sleep timer | `app.js`, `playback.js` | browser |
| | Lock-screen lyrics and covers | `widget-lyrics.js` | unit |
| | Continue on another device | `resume.js`, `continuity.js` | partly unit |
| | Effects, Auto-Level | `fx.js`, `foresight.js` | screen |
| Library | Search, artist, album, playlist pages | `app.js`, `connect.js` | browser, screen |
| | Favourites and playlists on every device | `library-sync.js` | unit, browser |
| | Remove and restore songs | `connect.js` | unit (merge) |
| | Library health | `library-audit.js` | screen |
| Search | One box: songs, commands, moods, questions | `onebox.js` (with `ask.js`, `oracle.js`, `brain.js`) | unit, e2e |
| Playlists | Smart playlists; any playlist kept offline | `library-audit.js`, `taste-rules.js`, `offline-lists.js` | unit, e2e |
| Getting music | Search everywhere, one-tap play | `findall.js`, `acquire.js` | partly unit |
| | YouTube links, bought files | `inhale.js`, `import.js` | partly unit |
| | Requests and arrivals | `tracker.js` | screen |
| | Discovery radar | `radar.js`, `discovery.js` | screen |
| | Trending, Famous now, previews, songs to buy | `trending.js`, `outside.js`, `ops-render/charts.mjs` | unit, browser |
| | Music video on the cover in Now Playing | `song-video.js` | unit, browser |
| | Full music video behind the YouTube icon | `full-video.js` | unit, browser |
| | Albums as a folder or zip | `import.js` | browser |
| Podcasts | Search, follow, stream, go on, save offline | `podcasts.js`, `outside.js` | unit, browser |
| Choosing music | Flow, Journey, DJ, mixes, Soundprint, Foresight, Vibe Pad | same names | partly unit |
| | Sound analysis | `sonic.js` | partly browser |
| | Taste rules and undo | `taste-rules.js`, `taste.js` | partly unit |
| | Ask, Oracle, Brain | `ask.js`, `oracle.js`, `brain.js` | screen, partly unit |
| Statistics | Memory, Your year, Taste DNA, Time Warp, Insight | same names | partly unit |
| Phone look | Now Playing sheet that follows the finger, colour from the cover, one icon set, folding title bar, tools shelf | `room.js`, `room.css` | unit, browser; iPhone not checked yet |
| Visual | Void, Galaxy, Lucid, Lyric Lens, Stage, Sleeves | same names | screen |
| People | A passphrase per person, separate taste and history, shared songs and importer | `people.js`, `stats-worker/people.js` | `tests/people-worker.test.mjs`, `tests/people.test.cjs`, `tests/e2e/people.e2e.mjs` |
| Security | Unlock, remembered device, sealed token, app keys | `sealed-access.js`, `device-vault.js`, `keychain.js` | unlocking used by every browser check |
| Data | Backup file, restore, delete | `yearbook.js` | unit |

## Overlap worth removing

- Three places to ask in words (Ask, Oracle, Brain) beside the search box: AH-R12.
- Seven or more engines that rank songs: AH-R21, after AH-R15 measures them.
- Several full-screen visual modes: AH-R29, only with the owner's agreement.
