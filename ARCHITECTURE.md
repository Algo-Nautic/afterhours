# Playback architecture

Afterhours is a static web app. There is **no playback server**: the browser streams encrypted audio from your private GitHub vault and decrypts it on the device. The playback modules form one modular program inside the page, plus one service worker.

## Before

```mermaid
flowchart LR
  UI[Tap a song] --> P[playTrack in app.js]
  P --> A[single audio element]
  A --> SW[service worker: byte ranges]
  SW --> V[vault.js]
  V -->|cached| C[(Cache Storage)]
  V -->|miss, no retry| G[GitHub API]
  I[instant.js prefetch] --> V
  PF[perf.js prefetch] --> V
  B[background.js prefetch, iOS] --> V
```

Every launch downloaded the library index before anything could play, three modules prefetched without knowing about each other, a dropped connection failed the song, and the app did not open offline.

## Now

```mermaid
flowchart TD
  UI[Tap, Next, end of song] --> P[playTrack in app.js]
  P -->|1 decrypted in memory| A[audio element]
  P -->|2 stream| SW[service worker: 206 byte ranges]
  SW --> V[vault.js]
  V -->|encrypted, on this device| C[(Cache Storage)]
  V -->|authorized vault, retries, one request per file| G[GitHub API]
  Q[queue, shuffle, repeat, history] --> F[prefetch.js P0 to P4]
  F -->|one at a time, cancellable| V
  S[playback.js sessions, availability, transitions, tabs] --- A
  S --- T[second player for gapless and crossfade, computers only]
  D[diag.js] --- S & F & V
  SH[(App shell cache)] --- SW
```

| Module | Responsibility |
| --- | --- |
| `vault.js` | Retrieval, decryption, retries, encrypted cache, eviction, offline pins, saved encrypted index, counters |
| `vault-stream-sw.js` | `Accept-Ranges`, `206`, `Content-Range`, `416`, seeking and cancellation for decrypted audio; app shell for offline launches |
| `prefetch.js` | The only background download queue |
| `playback.js` | Play sessions with correlation ids, availability, measurements, gapless/crossfade, smooth volume, one playing tab |
| `background.js` | iPhone background and lock-screen path (unchanged) |
| `diag.js` | Playback settings, Keep offline, diagnostics page, keyboard shortcuts |

## Where audio comes from

1. **Memory**: at most two decrypted songs (the current and the next).
2. **This device**: encrypted segments in Cache Storage, 400 MB by default. Eviction is least-recently-used, with up to five extra days for segments played often. The playing song, the next song and offline songs are never evicted. AES-GCM checks every segment; a damaged one is deleted and fetched again.
3. **Your vault**: the permanent, encrypted library on GitHub. Its API ignores byte ranges, so a retry skips the bytes already received. Segments (512 KB, then 4 MB) are what makes seeking possible without a whole-file download.

A server disk cache was **not** built: there is no playback server, and the free importer has no persistent disk, sleeps, and has a small transfer allowance. Routing audio through it would be slower and would let a server see decrypted music.

## Prefetch order

`P0` rest of the current song, `P1` next song, `P2` the two after it, offline downloads, `P3` likely next from listening history, `P4` openings of frequent songs while idle. Work pauses while a song is starting or short of data. A queue, shuffle or repeat change replaces the plan and cancels downloads nobody needs. Save-Data, cellular and slow connections reduce it to the next song.

## Limits

- **iPhone and iPad:** no crossfade or second player. iOS ignores volume set by a page and stops pages with two players.
- **Effects on:** FX Rack routes one player through its effects, so transitions use the ordinary switch.
- **Loudness:** Auto-Level uses the app's own measured energy, not LUFS metadata, because the vault holds none.
- Stored audio is encrypted, but anyone who can unlock your remembered device can play it.

## Rollback

`git revert -m 1 <merge commit>` and push `main`; GitHub Pages redeploys. No stored data was migrated: the cache name and record format are backward compatible, extra fields are ignored by the older version, and playlists, history and the vault are untouched. The older service worker ignores the `afterhours-shell-v1` cache. To turn off prefetching without a rollback, use Settings → Playback and storage.
