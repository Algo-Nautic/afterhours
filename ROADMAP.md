# Afterhours intelligence roadmap — December 2026 to November 2027

> Two-year plan (Jan 2027 → Dec 2028), including the shipped "Instrument" release: [ROADMAP-2028.md](ROADMAP-2028.md).

## Product north star

A private music operating system that learns from real listening, explains recommendations, improves playback and discovery, and never requires a subscription or external disclosure of personal history. Design: one compact listening surface with optional, deeper tools under ✦ Intelligence. Keep the music experience quick and familiar; the intelligence should be useful, explainable and reversible.

## Rolling 12-month sequence

| Month | System | Outcome / acceptance criteria |
|---|---|---|
| Dec 2026 | **Memory + learning foundation** | Existing encrypted event archive is queryable without timestamp gaps; date-range listening report, real session grouping, trend comparison, quality, latency, capsule replay, and adaptive ranking. Shipped: Memory v1. |
| Jan 2027 | **Taste control** | Explicit More/Less like this, dismissible recommendations, rule-based exclusions and undo. Feedback v1 shipped: reversible More/Less/Hide and encrypted last-write-wins synchronization. Next: recommendation feedback quality and undo history. |
| Feb | **Personal music graph** | Artist–writer–composer–recording graph with provenance and at least one verifiable reason for each edge; distinguish evidence from estimates. **Claude v1 shipped (Dec 2026):** `graph.js`. Every edge carries provenance (library metadata, MusicBrainz work credits, back-to-back plays, shared writers, separately labelled measured similarity); Connections in track options and Now Playing; Galaxy Graph layout. |
| Mar | **Soundprint** | Optional on-device audio analysis with confidence and versioned features. No fabricated audio descriptors, no analysis that disrupts iPhone background playback. **Claude v1 shipped (Dec 2026):** versioned analysis (algo 2), key confidence gating, iOS-safe opt-in library analysis, `soundprint.js` finish/skip context model. |
| Apr | **Journey engine** | Flow queues with measured harmonic compatibility, transitions learned from real consecutive sessions, energy continuity and diversity; user can pin or remove tracks. **Claude v1 shipped (Dec 2026):** `journey.js` + beam-search `buildFlow` v2. Learned transitions from real consecutive plays, energy arc, artist/writer spacing, pins, shape control and undo in Up next; same-multiset guarantee kept. |
| May | **Discovery radar** | New releases and related recordings through permitted public metadata; recommendations ranked locally; exact recording license approval before every new acquisition. **Claude v1 shipped (Dec 2026):** Worker `/v1/releases` + Radar "New releases" lane and Library banner; exact-recording authorization before every request. |
| Jun | **Smart library** | Smart rules v1 shipped: encrypted saved rules, quality, verified-credit and listening-history filters. Next: automatic playlist maintenance, version and duplicate audit, and quality-upgrade suggestions. |
| Jul | **Memory 2.0** | Monthly and seasonal capsules, year-to-date comparison, first/last heard, replay a historical session and export a private playlist without fabricating missing events. |
| Aug | **Performance intelligence** | P50/P90 startup latency, quality-aware streaming diagnosis, bounded encrypted prefetch, device-specific network adaptation; test battery, storage and mobile performance. **Claude v1 shipped (Dec 2026):** `perf.js` P50/P90 by quality/window, playback health on the quality tag, bounded ciphertext-only prefetch of the next track, network-aware skips. |
| Sep | **Personal DJ** | Natural-language requests through the local Oracle engine, real metadata and confidence labels; context-aware suggestions with explicit session controls. **Claude v1 shipped (Dec 2026):** `dj.js` explicit DJ sessions with steer chips, confidence labels (measured / learned / history-based) and honest coverage notes; no autoplay beyond the session. |
| Oct | **Device continuity** | Encrypted cross-device listening history, preferences, queue and resume position with opt-in and conflict handling; no duplicate event inflation. |
| Nov | **Yearbook + reliability** | Private annual replay from actual recorded events; export/backup and deletion controls; restore test, privacy audit and real iPhone verification. |

These are delivery milestones, not claims that unshipped systems already exist. Already deployed: adaptive sessions, encrypted event collection, public writer discovery and approval gate, artist constellation, listening signals, and Claude's Oracle/Flow, Galaxy, Soundprint and Void modules. Memory v1 combines those capabilities with period-aware analytics and historical capsules. Taste rules v1 provides reversible preference signals and saved, dynamically evaluated filters; later milestones deepen their intelligence.

## Shared foundations

- Use exact recording IDs and versioned features; only count real playback, audible duration, finished/early-skip, measured buffering and startup. Prefer verified source credits and distinguish inferred or missing features.
- Process and rank privately on the device. Keep public metadata queries free of private listening history. Encrypted data remains in the existing authenticated store.
- Model confidence should rise with actual observations (e.g., few events means limited evidence). Avoid interpreting listening as an emotional/medical state.
- Prioritize quick playback, accessibility, reduced motion, private access, and mobile battery. Ship independent components under the shared hub instead of cluttering the home screen.
- Evaluate feature success with deduped events, recommendation acceptance, skipped vs completed sessions, actual startup quantiles and verified audio coverage. Keep A/B experiments optional, local and reversible.
- Cloud migration is deferred until Jai approves a destination; do not modify the Mac import pipeline while implementing UI features.
- ChatGPT owns private encrypted history and operational controls; Claude's existing sonic/visual modules remain untouched. Coordinate shared interfaces and integrate every tested release on main.
