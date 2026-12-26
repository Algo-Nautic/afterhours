# Performance baseline

26 December 2026 on the owner's Mac. Chromium with a synthetic library of 2,000 songs. The scenes run side by side, so p95 is noisy. Before is `755cf87`, after is `cd2ee71`. Repeat: `node tests/e2e/vitals.mjs [folder]`.

| Measure | Before | After |
|---|---|---|
| Library open while playing, share of one core | 76% | 13.6% |
| Library shown, 4× slower processor, p50 | 1327 ms | 727 ms |
| Main thread blocked at start, 4× slower | 1953 ms | 533 ms |
| Longest start task, 4× slower | 1014 ms | 393 ms |
| First paint p50 | 368 ms | 272 ms |
| Memory over 80 song changes | not compared | 6.4 to 7.2 MB, elements and listeners flat |

Against the brief's targets. Start and seek times are from 25 December ([PERFORMANCE.md](../PERFORMANCE.md)); `bench.mjs` was **not** rerun after the reliability changes.

| Target | Result | Where |
|---|---|---|
| Cached start < 300 ms | p50 20–23, p99 40–49 ms | Chromium |
| | p50 48, p95 79, p99 93 ms | iPhone simulator, one run |
| Remote start < 1.5 s | p50 1.13, p99 1.18 s | Chromium, 1.1 s response, 40 Mbit/s |
| Cached seek < 250 ms | p50 3–5, p99 8 ms | Chromium. **iPhone not measured** |
| Seek in a song still downloading | waits for the whole song | Known limit, AH-R05 |
| 60 frames per second | 16.7 ms per frame when scrolling | Chromium. Phone not measured |
| No unwanted rewinds | see [TEST-RESULTS.md](TEST-RESULTS.md) | Simulator |
