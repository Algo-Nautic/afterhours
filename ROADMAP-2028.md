# Afterhours — two-year roadmap, January 2027 → December 2028

> Goal: the most intelligent private music app, with the most alive interface — and still honest. Every model runs on the device, every insight cites real evidence, every automated change can be undone. This extends [ROADMAP.md](ROADMAP.md) (the 12-month intelligence plan); it does not replace it.

## Design pillars

1. **Perceive** — the app should *hear* music, not just index it: measured key, tempo, energy, structure, loudness.
2. **Predict** — learn what you'll finish, skip, replay and love next, from your own plays only, with confidence that grows with evidence.
3. **Converse** — anything can be asked in plain language; every answer shows what it understood.
4. **Perform** — the player is an instrument: draw a queue, bend the sound, fly through your history.
5. **Spectacle** — every surface reacts to the music in real time; reduced-motion and battery modes are first-class.
6. **Trust** — no network disclosure of listening, no fabricated features, explicit undo, private by default.

## Phase 1 — "Instrument" (Dec 2026 – Mar 2027) · shipped in this release

| Module | Hub id | What it does | Intelligence | Status |
|---|---|---|---|---|
| **Ask Afterhours** | `ask` | ⌘K / "/" command palette over tracks, modules and natural-language intents ("more like this", "calmer", "what did I play last night", "sleep in 20") | Local intent parser + Oracle parse fallback; answers only from real events | ✅ v1 |
| **Vibe Pad** | `vibepad` | Draw a path across energy × valence; the queue follows your line | Nearest-feature path planning with harmonic compatibility and artist spacing | ✅ v1 |
| **Lucid** | `lucid` | Fullscreen shader dreamscapes (Nebula, Tunnel, Kaleido, Liquid chrome) | Driven by live/synth bass-mid-treble, beat and track hue | ✅ v1 |
| **Lyric Lens** | `lens` | Kinetic synced lyrics — Fly, Typewriter, Gravity — with line-scrubbing | Beat-pulsed typography from LRC timing | ✅ v1 |
| **FX Rack** | `fx` | Slowed + reverb, nightcore, 8D orbit, lo-fi tape, bass boost, underwater, concert hall, radio | Web Audio insert on Sonic's graph; procedural impulse responses | ✅ v1 |
| **Foresight** | `foresight` | Skip-risk river for Up Next, "tune up queue" with confirmable swaps, Auto-Level loudness | Soundprint finish/skip model + per-track history; measured loudness | ✅ v1 |
| **Taste DNA** | `dna` | Rotating helix of your top tracks + exportable 1080×1920 poster | Real play stats, completion, night-owl index, key and energy centroids with coverage | ✅ v1 |
| **Time Warp** | `warp` | Fly through a 3D tunnel of every recorded play; tap a star to replay it | Event timeline by day/hour | ✅ v1 |
| Shared APIs | — | `AfterhoursSonic.graph()/setInsert()`, `AfterhoursHub.items()` | Lets effects and palettes compose | ✅ |

## Phase 2 — "Perception" (Apr – Sep 2027)

| Month | Feature | Acceptance criteria |
|---|---|---|
| Apr 2027 | **Structure map** — detect intro/verse/drop/outro boundaries from novelty curves; waveform seekbar shows sections; "skip intro" and "jump to drop" | Boundaries within ±2 s on a hand-labelled set of 30 tracks; shown with confidence; never on estimated tracks |
| Apr | **Smart crossfade** — dual-element playback, crossfade length chosen from outro/intro structure and tempo; optional beat-matched fade for compatible BPM | No gap > 50 ms on desktop; iOS falls back to standard gapless; per-transition reason shown |
| May | **Hum to find** — mic pitch tracking (on device, opt-in) → contour matched against measured chroma sequences | Top-5 hit rate measured on own library before release; mic never recorded or uploaded |
| May | **Loudness 2.0** — EBU R128-style integrated loudness per track, album-mode, true-peak safe gain via Web Audio | Measured LUFS stored with algo version; no clipping |
| Jun | **Moment memory** — tap ♥ at a timestamp to save a *moment*; moments become chapters, previews and Lucid triggers | Moments synced encrypted; preview starts within 300 ms on cached tracks |
| Jul | **Similarity engine v2** — compact on-device embedding (chroma + MFCC + rhythm histogram) with nearest-neighbour index | "More like this" precision judged ≥ 70 % acceptance on own sessions; model versioned |
| Aug | **Lucid scenes from audio structure** — scene changes on detected sections; scene packs; user-saved shader presets | 60 fps on M-series, ≥ 30 fps on iPhone 13 at 0.5 scale; auto-throttle on battery |
| Sep | **Vibe Pad 2** — 3D pad (energy × valence × tempo), record a path and loop it as a station; share a path (no track data) as a URL | Path-only links carry no listening history |

## Phase 3 — "Prediction" (Oct 2027 – Mar 2028)

| Month | Feature | Acceptance criteria |
|---|---|---|
| Oct 2027 | **Foresight 2** — calibrated per-context skip model (hour, device, session position, previous track); reliability chart in Memory | Brier score reported locally; auto-tune only when calibrated; always undoable |
| Nov | **Yearbook 2027** (with ChatGPT lane) — Taste DNA poster + Time Warp flythrough as the annual replay | Built from real events only; export stays local |
| Dec | **Session autopilot** — DJ learns your session arcs (warm-up → peak → cool-down) from real sessions and proposes them | Arcs shown with the sessions they were learned from |
| Jan 2028 | **Rediscovery** — "forgotten loves": tracks you finished repeatedly and haven't heard in months, timed to when you used to play them | Each suggestion cites the historical plays |
| Feb | **Mood-free context** — contexts are named by measured behaviour ("late, low-energy, long sessions"), never inferred emotions or health | Copy review against the no-emotion/no-medical rule |
| Mar | **Ask 2** — multi-step intents ("an hour that starts like X and ends like Y, no repeats from last week") compiled into a visible plan you can edit before playing | Plan always previewable; failures explained |

## Phase 4 — "Stage" (Apr – Sep 2028)

| Month | Feature | Acceptance criteria |
|---|---|---|
| Apr 2028 | **Live remix** — performance pads: loop a bar, filter sweeps, echo throws, tape stop — over the FX Rack graph | Beat-quantised from measured tempo; latency < 30 ms desktop |
| May | **Stems (on-device, optional)** — WebGPU source separation for vocals/instrumental on demand, cached encrypted | Only runs when plugged in or user-forced; quality score shown |
| Jun | **Karaoke + Lens 2** — vocal-reduced playback with kinetic lyrics and pitch guide | Uses stems when available, mid/side otherwise (labelled) |
| Jul | **Spatial room** — HRTF placement of stems / 8D scenes, head-tracking where the device exposes orientation | Opt-in; graceful fallback to stereo |
| Aug | **Listening rooms** — end-to-end encrypted shared sessions between your own devices or invited friends: synced playback, no history disclosure | Keys never leave devices; host can revoke |
| Sep | **Watch & car surfaces** — glanceable controls, Ask by voice on device | Voice transcription local where supported |

## Phase 5 — "Atlas" (Oct – Dec 2028)

| Month | Feature | Acceptance criteria |
|---|---|---|
| Oct 2028 | **Music Atlas** — Galaxy + Graph + Warp merged into one zoomable universe: library, credits, history and discovery in one space | Every edge still carries provenance |
| Nov | **Personal model export** — your taste model as an encrypted, portable file; delete-all with verification | Restore test passes on a clean device |
| Dec | **Yearbook 2028 + reliability audit** | Privacy audit, real-iPhone verification, battery budget report |

## How we measure

Acceptance of suggestions, skip rate after Foresight tune-ups vs. control sessions (local, optional), startup P50/P90, frame-time budgets for each visual, verified-feature coverage, and undo usage (high undo = bad automation). All measured locally; nothing reported off device.

## Ownership

Claude lane: sonic/visual/immersive modules and the Phase 1–5 features above. ChatGPT lane (per CONTRIBUTING): encrypted history, memory, taste rules, continuity, yearbook data. Shared contracts (`AfterhoursHub`, `AfterhoursSonic`, `AfterhoursTasteAdapter`) change only with a documented interface note in README.
