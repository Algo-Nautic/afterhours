# Architecture

The playback design, with diagrams, is in [ARCHITECTURE.md](../ARCHITECTURE.md) at the root. This page covers the whole app and what the reliability work changed.

## Parts

| Part | Where | Runs on |
|---|---|---|
| App: plain JavaScript, no build step | root `*.js`, `*.css`, `index.html` | GitHub Pages, then the device |
| Audio decryption and byte ranges | `vault.js`, `vault-stream-sw.js` | The device only |
| Encrypted library | private GitHub repositories | GitHub |
| Encrypted sync, statistics, music facts | `stats-worker/` | Cloudflare Worker and D1 |
| Importer | `ops-render/` | Render |

Scripts are ordinary globals loaded in the order of `index.html`. `app.js` owns `tracks`, `playlists`, `favorites`, `queue`, `current` and the one `#audio` element. Other modules read these and wrap functions such as `playTrack` and `next`. This is the main structural weakness (AH-R31).

## Playing on iPhone

1. A song starts as a stream from the service worker, so it starts quickly.
2. Meanwhile `background.js` collects the whole song in memory. `flac-index.js` wraps the FLAC in an MP4 header with an exact table of positions. The audio itself is not changed.
3. A seek, hiding the app or locking the phone moves playback to that copy. **Never trust the clock after a seek inside a streamed FLAC:** iOS guesses the position.
4. iOS reports a cut stream as a normal ending, or only waits. `background.js` compares the time with the song's length and waits for the rest.
5. `playlog.js` records playback events on the device and saves an entry when the position jumps back without a request.

## Phone look

`room.js` and `room.css`, loaded last: icons, colour from the playing cover, the folding title bar, the tools shelf, and the one sheet that is both the small player and Now Playing. It does not touch the audio element.

## Synced data

`syncdoc.js` keeps small encrypted documents in step through `/v1/state`. Users of it: removed songs, sound measurements, activity, and favourites and playlists (`library-sync.js`). The Worker accepts 60,000 characters per document and returns the 20 newest when no id is given.

## Rules that are easy to break

- After changing a script or style, run `node scripts/stamp.mjs`. It updates the versions in `index.html`; without that, phones keep the old copy. The checks fail if you forget.
- The content security policy allows scripts from files only: no inline scripts or `onclick="…"` attributes.
- Escape every title and artist before it goes into HTML; `inject.e2e.mjs` checks this.
- Do not set a changing style value on the page root, and do not use page-wide `:has()`: both restyle every element.
- On iPhone the main player must not go through Web Audio: that stops lock-screen playback.

## Decisions

| Decision | Why |
|---|---|
| Wrap FLAC in MP4 instead of converting it | Exact seeks, no quality loss, no extra files |
| Seeks go only to memory on iPhone | Streamed FLAC was up to 46 s away from the clock |
| Merge playlists from both devices | “Newest wins” would drop one side's edits |
| No framework or build step; one owner for the player | Compared and measured in [DECISIONS.md](DECISIONS.md) |
| Colour comes only from the playing cover | Recorded with alternatives in [DECISIONS.md](DECISIONS.md) |
| No CarPlay or Watch app | Not possible for web apps (AH-R19) |
