<!-- Generated from scorecard.json by scripts/docs.mjs. Do not edit here. -->

# Scorecard

Updated 27 December 2026. **19 before, 70 now, out of 100.** Each score is the share of its criteria that are shown to be true, so it can only rise when something is proven. Not proven counts as no. It measures this list, not taste. The target is 100 everywhere except where a browser cannot do it.

| Area | Before | Now | Missing |
|---|---|---|---|
| Playback reliability | 0 | **67** | Two hours without a repeat, stall or stop (88 clean minutes, then faults on an overloaded Mac; no clean two-hour run since, AH-B14); Confirmed on a real iPhone (owner, AH-R02) |
| Startup | 25 | **50** | No start task over 200 ms on a slow processor (1014 to 393 ms); Under 40 scripts at start (about 80, AH-R09) |
| Streaming | 75 | **75** | Seek at once in a song still downloading (AH-R05) |
| Audio continuity | 50 | **50** | Gapless albums on iPhone (AH-R11); Even loudness on iPhone (AH-R10) |
| Responsiveness | 0 | **60** | Search under 100 ms with 100,000 songs (109 ms); 60 frames per second measured on a phone (Chromium only) |
| Visual quality | 0 | **75** | One set of colours, sizes and motion for all screens (main phone screens done, full-screen modes not) |
| Accessibility | 0 | **80** | VoiceOver run through (AH-R30) |
| Offline | 25 | **75** | Checked as an installed app on an iPhone (not run) |
| Architecture | 0 | **75** | Explicit modules instead of globals (AH-R31) |
| Maintainability | 0 | **50** | Types checked (not started); Code readable without reformatting (app.js has very long lines) |
| Test coverage | 40 | **80** | Checks run on GitHub for each change (written, never run) |
| Resource efficiency | 0 | **67** | Battery measured on a phone (not possible here) |
| Privacy | 50 | **75** | Connections limited to known addresses (any https address allowed) |
| Error recovery | 0 | **100** | none |
| Feature completeness | 25 | **75** | Control one device from another (AH-R18) |

## Evidence

**Playback reliability**

- Yes: No jump or repeat after a seek on iPhone. 12 iPhone checks: original failed 8, now 0
- Yes: A lost connection waits instead of skipping the song. playback.e2e, iPhone suite
- Yes: Random use with failures breaks no rule. chaos.e2e; it cannot run on the original
- Yes: Only the engine touches the player. player.test
- No: Two hours without a repeat, stall or stop. 88 clean minutes, then faults on an overloaded Mac; no clean two-hour run since, AH-B14
- No: Confirmed on a real iPhone. owner, AH-R02

**Startup**

- Yes: First paint under 0.5 s. 368 to 272 ms
- Yes: Library shown under 1 s on a slow processor. 1327 to 727 ms
- No: No start task over 200 ms on a slow processor. 1014 to 393 ms
- No: Under 40 scripts at start. about 80, AH-R09

**Streaming**

- Yes: Loaded song starts under 300 ms (p95). bench
- Yes: Remote song starts under 1.5 s (p95). bench, simulated network
- Yes: No song downloaded twice. bench
- No: Seek at once in a song still downloading. AH-R05

**Audio continuity**

- Yes: Gapless on computers. playback.e2e
- Yes: Next song under 100 ms after the last (p95). bench
- No: Gapless albums on iPhone. AH-R11
- No: Even loudness on iPhone. AH-R10

**Responsiveness**

- Yes: Search under 100 ms with 10,000 songs. 31 ms; original not measured
- No: Search under 100 ms with 100,000 songs. 109 ms
- Yes: Pages open under 100 ms with 10,000 songs. 28 to 29 ms; original not measured
- Yes: Library open while playing uses under a fifth of a core. 76% to 14%
- No: 60 frames per second measured on a phone. Chromium only

**Visual quality**

- Yes: No overflow or clipping on 5 sizes. ui-audit
- No: One set of colours, sizes and motion for all screens. main phone screens done, full-screen modes not
- Yes: Songs visible without two rows of tools above them. playback.e2e, look.css
- Yes: Screenshot comparison guards the look. looks.e2e, 7 screens

**Accessibility**

- Yes: Every control has a readable name. ui-audit
- Yes: Text follows the phone's size. seen on the simulator
- Yes: Works with Reduce Motion. playback.e2e
- Yes: Main controls at least 40 px. ui-audit; smaller ones remain in dialogs
- No: VoiceOver run through. AH-R30

**Offline**

- Yes: Saved songs play without a connection. playback.e2e
- Yes: A playlist can be kept offline. offline-lists.test, e2e
- Yes: You see whether storage is protected. playback.e2e
- No: Checked as an installed app on an iPhone. not run

**Architecture**

- Yes: One owner for the player. player.test
- Yes: Queue in one tested module. queue.js; queue.test finds any other writer
- No: Explicit modules instead of globals. AH-R31
- Yes: Decisions written down with alternatives. DECISIONS.md

**Maintainability**

- Yes: One command runs every check. tests/run.mjs
- Yes: Versions stamped by script. stamp.mjs
- No: Types checked. not started
- No: Code readable without reformatting. app.js has very long lines

**Test coverage**

- Yes: Pure logic covered by unit suites. 52 suites
- Yes: Real browser playback covered. 72 checks
- Yes: What is heard is measured on iPhone. continuity.ios
- Yes: Random and failure testing. chaos.e2e
- No: Checks run on GitHub for each change. written, never run

**Resource efficiency**

- Yes: Memory flat over 80 songs. 6.4 to 7.2 MB; original not compared
- Yes: Idle phone does no work. 134% to 22% of a core
- No: Battery measured on a phone. not possible here

**Privacy**

- Yes: Songs and history encrypted before they leave. code review
- Yes: Injected scripts blocked. inject.e2e
- Yes: No tracking or advertising. code review
- No: Connections limited to known addresses. any https address allowed

**Error recovery**

- Yes: Damaged file does not stop the music. playback.e2e
- Yes: Favourites and playlists survive a lost device. library-sync.test; live service not tested
- Yes: Deleted playlists can be brought back. e2e
- Yes: Full storage and killed app simulated. playback.e2e

**Feature completeness**

- Yes: Lyrics, queue, history, statistics. feature inventory
- Yes: Smart playlists that stay current. smart-playlists.test
- Yes: One search box for songs and commands. onebox.test
- No: Control one device from another. AH-R18
