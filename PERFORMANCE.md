# Playback performance

Measured 25 December 2026 with `tests/e2e/bench.mjs`: real Chromium on the owner's Mac, the real app, synthetic FLAC in an encrypted test vault, and a local stand-in for the GitHub API. Each time is from the action until the media clock moves on the new song. **Before** is commit `f8c7e32`; **after** is this branch. Two "after" runs are shown. A second "before" run overlapped a simulator starting up and was discarded as noise.

| Scenario | Simulated network | Before p50 / p95 / p99 | After, run 1 | After, run 2 | Target | Met |
| --- | --- | --- | --- | --- | --- | --- |
| Library ready on reopen (n=8) | 1.1 s response | 1369 / 1522 / 1522 ms | 267 / 478 / 478 | 303 / 789 / 789 | – | **about 5× faster** |
| Song ends → next sounds (n=6) | 0.3 s, 100 Mbit/s | 40 / 60 / 60 ms | 22 / 41 / 41 | 28 / 32 / 32 | <100 ms | yes |
| Next button (n=15) | 0.6 s, 100 Mbit/s | 24 / 44 / 44 ms | 19 / 31 / 31 | 19 / 593 / 593 | <100 ms | 29 of 30 |
| Cached start (n=24) | 0.3 s | 25 / 41 / 41 ms | 23 / 40 / 49 | 20 / 29 / 40 | <150 ms | yes, as before |
| Seek in cached song (n=24) | 0.3 s | 5 / 9 / 10 ms | 3 / 8 / 8 | 5 / 8 / 8 | <200 ms | yes, as before |
| Cold start, nothing cached (n=20) | 1.1 s, 40 Mbit/s | 1131 / 1148 / 1148 ms | 1129 / 1144 / 1144 | 1126 / 1142 / 1184 | <1.5 s | yes, **not faster** |
| 20 rapid skips: data fetched | 1.1 s, 40 Mbit/s | 1.3 MB | 0.5 MB | 0.5 MB | less waste | yes |
| Duplicate segment downloads | – | 0 | 0 | 0 | 0 | yes |

Reading these honestly:

- Starting a cached song was already fast. The gains are in opening the app, changing songs and wasted data, and in reliability, which the table does not show.
- A cold start is almost entirely the vault's response time (about 1.1 s in earlier measurements of the real API). Only fetching earlier can beat it, which is what prefetch does.
- The one slow Next (593 ms) was a song that had not been fetched ahead in time.
- "Song ends" is the longest moment without a moving media clock, sampled every 4 ms. It includes the clock's own update interval, so real silence is at most this long.
- "Local server start <300 ms" does not apply: there is no playback server ([why](ARCHITECTURE.md)).
- "UI response <100 ms" was not measured separately.

## iPhone

iOS 27.2 Simulator, Safari, 0.3 s simulated response, from the in-app diagnostics (one run, 55 plays): started from this device p50 48 / p95 79 / p99 93 ms; from the vault p50 349 / p95 362 ms. A simulator is not a phone: real devices and mobile networks still need measuring, with Settings → Playback and storage → Diagnostics.

## Behaviour checks

`npm test` in `tests/e2e` covers 20 cases in real Chromium: rapid skips, repeated clicks, queue and shuffle prefetch, repeat, gapless, crossfade, pausing during a crossfade, sleep timer, dropped connections, server errors, going offline, offline launch, damaged cache, full storage, slow network, refresh, two tabs, a 12,000-song library and the diagnostics page. `ios.mjs` covers 10 on iOS. Not covered: Firefox, desktop Safari, a physical iPhone, Bluetooth device switching, and long listening sessions.
