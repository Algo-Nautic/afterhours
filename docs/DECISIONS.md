# Architecture decision, 26 December 2026

**Afterhours stays a web app at the same address.** The owner ruled out native apps and wrappers. Everything inside the browser was open to change.

**Decision: B, modernise in place, starting with one owner for the player.** No framework, no rewrite, no media server.

## What the measurements say

| Question | Measured | Meaning |
|---|---|---|
| Is playback slow? | Cached start 48 ms on the iPhone simulator, remote 1.13 s in Chromium | Already within the targets |
| Is the app slow with many songs? | 10,000 songs: search 47 ms, library 46 ms, home 26 ms. 100,000: search 397 ms | A framework would not help; search needs an index only at extreme sizes |
| Does random use break it? | 264 random commands with outages, cut downloads and quick switching: no rule broken | A new engine would have to earn this again |
| Where do faults come from? | **11 files move the playback position, 6 press play, 8 pause** | No single owner. This is the real weakness |
| What broke on iPhone? | Apple's player guesses positions in streamed FLAC | No framework changes that; the exact in-memory copy does |

Measured in Chromium on a busy Mac unless stated. Repeat with `tests/e2e/scale.mjs` and `tests/e2e/chaos.e2e.mjs`.

## The three options

| | A. Keep improving | **B. Modernise in place** | C. Start again |
|---|---|---|---|
| Shape | Globals, many writers | One player owner, then typed modules, screen by screen | TypeScript, Svelte or React, Vite, new engine |
| Playback reliability | Good, but any file can break it | **Best: one place to get right, enforced by a test** | Unknown for months; every iPhone finding must be rebuilt |
| Start time and streaming | Same | Same | Same: limited by GitHub's response time |
| Audio quality | Lossless | Lossless | Lossless |
| Battery and memory | Same | Slightly better | Framework adds code to load and run |
| Background and offline | Works | Works | Must be proven again on a real iPhone |
| Development effort | Low now, rising | Medium, in small steps | Very high |
| Maintainability | Poor | Good | Best, once finished |
| Cost and privacy | Unchanged | Unchanged | Unchanged |
| Scale | 10,000 songs | 100,000 with an index | 100,000 |
| Migration risk | None | Low: each step can be undone | High: the only working version is replaced |

## The shape we are moving to

```mermaid
flowchart LR
  UI[Screens, lyrics, gestures, lock screen] -->|play, pause, seek, next| P[player.js: the only door]
  P --> E[Engine: app.js, background.js, playback.js]
  E --> A[(one audio element)]
  A -->|events| L[playlog.js: rewind alarm]
  P -->|state| UI
  V[vault.js: decrypts] --> E
  SW[service worker: byte ranges] --> A
```

Screens ask; only the engine touches the audio element. A request can name the song it is for, and is dropped when another song has started.

## Question by question

| Would we choose it again today? | Answer |
|---|---|
| JavaScript without a build step | Yes for shipping: what is tested is what runs. Add type checking from comments later |
| A framework | No. Lists are already fast and the hard parts are audio, not rendering |
| One persistent audio element | Yes. It is what keeps the lock screen working |
| Web Audio or Media Source for iPhone playback | No. Web Audio stops with the screen locked |
| Encrypted songs in private repositories | Yes for now: free and private. The first byte costs about a second, hidden by loading ahead |
| D1 and small encrypted documents | Yes |
| The Mac mini as a media server | Not needed. It would add a machine that must stay on and a door into the home network, to save about a second on songs that were not loaded ahead. Worth another look if the library outgrows GitHub |
| Global variables and wrapped functions | **No.** Being replaced, player first |

## Order of work

1. Random-failure test that catches planted faults. **Done**: it finds a late answer, a double player and a self-made rewind.
2. `player.js` as the only door, with a test that fails if any other file touches the audio element.
3. Queue and history in one tested module.
4. Screens in turn, sharing one set of design tokens.
5. Type checking, beginning with the player.

Each step is a separate local commit and must pass every check. Not possible in a browser, so not planned: CarPlay, a Watch app, Live Activities, and sound processing with the iPhone locked.

# Design decision, 27 December 2026: one lamp in a dark room

**The playing cover is the only source of colour on the phone.** Accent, wall and player take their colour from it. One inline SVG icon set, a title bar that folds, a tools shelf, and the small player and Now Playing as one sheet that moves on a spring and follows the finger (`room.js`, `room.css`, abd50b2 and 8147946).

| Alternative | Why not |
|---|---|
| Keep fixed accent colours and boxed controls | Colour and lines competed with the covers |
| Make up a colour for songs not yet measured | It would invent a look. Such covers stay grey until analysed on purpose |
| Keep two separate players with a slide animation | It cannot follow the finger or be caught in mid-air |

**Cost.** A second style and script layer loaded after the others; other modules' text icons are swapped at run time; the sheet needs its own tests, and a review found six faults in it (fixed in 8147946). Tested in Chromium only; the iPhone check is not done yet.
