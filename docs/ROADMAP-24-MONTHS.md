<!-- Generated from backlog.json by scripts/docs.mjs. Do not edit here. -->
# 24-month roadmap

Updated 2027-01-02. The dates are an order, not a schedule.

**The honest starting point.** Afterhours already has nearly every feature on a premium player’s list: gapless and crossfade on computers, synced lyrics, offline songs, smart rules, mixes, DJ, yearly recap, cross-device resume, encrypted sync. What it lacks is proof on a real phone, a safety net for your data, and fewer overlapping ways to do the same thing. So this plan adds little and strengthens a lot. It replaces neither ROADMAP.md nor ROADMAP-2028.md, but where they add more visual modes, this one wins.

**Owner priority update (2026-12-30):** Apple Watch remote integration is P0; real-device validation is a release gate for native distribution. CarPlay, social features, an own cache server, more visualizers and an iPhone Web Audio equalizer remain out of scope.

## Ranking

Score = impact (1–5) × confidence × 10 ÷ (√days × risk 1–3). Priority, not score, decides ties with data safety and playback. Days are days of one engineer.

| Rank | ID | Enhancement | Priority | Impact | Confidence | Days | Risk | Score | Status |
|---|---|---|---|---|---|---|---|---|---|
| 1 | AH-R07 | Storage protection you can see | P1 | 4 | 0.8 | 0.5 | 1 | 45.3 | done |
| 2 | AH-R02 | Real iPhone acceptance run | P0 | 5 | 0.9 | 1 | 1 | 45 | todo |
| 3 | AH-R01 | One command for every check, and CI | P1 | 4 | 0.95 | 1 | 1 | 38 | done |
| 4 | AH-R34 | Discovery that follows your taste | P2 | 5 | 0.7 | 1 | 1 | 35 | done |
| 5 | AH-R28 | Version stamps by script | P2 | 3 | 0.85 | 1.5 | 1 | 20.8 | done |
| 6 | AH-R37 | Hear a download before it is stored | P1 | 5 | 0.8 | 1 | 2 | 20 | done |
| 7 | AH-R33 | Trending, podcasts and whole albums | P2 | 4 | 0.7 | 2 | 1 | 19.8 | done |
| 8 | AH-R15 | Honest measure of recommendations | P2 | 4 | 0.75 | 3 | 1 | 17.3 | done |
| 9 | AH-R25 | Storage you can see and control | P2 | 3 | 0.8 | 2 | 1 | 17 | done |
| 10 | AH-R26 | Keep a 12,000-song library quick | P2 | 3 | 0.85 | 3 | 1 | 14.7 | todo |
| 11 | AH-R17 | Shortcuts and widget links | P3 | 3 | 0.6 | 2 | 1 | 12.7 | todo |
| 12 | AH-R13 | Home that answers “what now?” | P2 | 3 | 0.7 | 3 | 1 | 12.1 | done |
| 13 | AH-R36 | Fresh songs for you | P2 | 4 | 0.6 | 1 | 2 | 12 | done |
| 14 | AH-R32 | Screenshot comparison | P3 | 2 | 0.7 | 1.5 | 1 | 11.4 | done |
| 15 | AH-R03 | Exact seeking in Safari on Mac | P1 | 4 | 0.8 | 2 | 2 | 11.3 | blocked |
| 16 | AH-R06 | Favourites and playlists survive a lost device | P0 | 5 | 0.85 | 4 | 2 | 10.6 | done |
| 17 | AH-R08 | Weekly health summary on the device | P2 | 2 | 0.7 | 2 | 1 | 9.9 | done |
| 18 | AH-R35 | Covers you can handle on every screen | P2 | 4 | 0.7 | 2 | 2 | 9.9 | done |
| 19 | AH-R20 | Key and token rotation in the app | P1 | 4 | 0.8 | 3 | 2 | 9.2 | in progress |
| 20 | AH-R16 | Offline by habit | P2 | 4 | 0.7 | 3 | 2 | 8.1 | done |
| 21 | AH-R12 | Search that is one box | P1 | 4 | 0.7 | 5 | 2 | 6.3 | in progress |
| 22 | AH-R09 | Smaller, faster start | P2 | 3 | 0.8 | 4 | 2 | 6 | todo |
| 23 | AH-R22 | Ask in words, answered from your library | P3 | 2 | 0.6 | 4 | 1 | 6 | todo |
| 24 | AH-R30 | Large text and VoiceOver | P1 | 3 | 0.8 | 4 | 2 | 6 | in progress |
| 25 | AH-R24 | Equalizer: computers only | P4 | 1 | 0.8 | 2 | 1 | 5.7 | todo |
| 26 | AH-R14 | Smart playlists that keep themselves | P2 | 3 | 0.7 | 4 | 2 | 5.2 | done |
| 27 | AH-R23 | Fix wrong titles and duplicates in place | P2 | 3 | 0.7 | 5 | 2 | 4.7 | todo |
| 28 | AH-R04 | Exact seeking for variable-rate MP3 | P2 | 2 | 0.8 | 3 | 2 | 4.6 | todo |
| 29 | AH-R29 | Remove what nobody uses | P2 | 3 | 0.6 | 6 | 2 | 3.7 | todo |
| 30 | AH-R05 | Seek at once on a song that is still downloading | P1 | 4 | 0.6 | 6 | 3 | 3.3 | todo |
| 31 | AH-R27 | Database growth limit | P3 | 2 | 0.7 | 4 | 3 | 2.3 | todo |
| 32 | AH-R18 | Remote control between your devices | P3 | 2 | 0.5 | 6 | 2 | 2 | todo |
| 33 | AH-R21 | Merge the intelligence engines | P2 | 3 | 0.6 | 10 | 3 | 1.9 | in progress |
| 34 | AH-R10 | Even loudness on iPhone | P2 | 3 | 0.4 | 5 | 3 | 1.8 | todo |
| 35 | AH-R31 | Architecture: explicit modules | P3 | 3 | 0.6 | 15 | 3 | 1.5 | todo |
| 36 | AH-R11 | Gapless albums on iPhone | P2 | 3 | 0.4 | 8 | 3 | 1.4 | todo |

# M1 Reliability (months 1–3)

## AH-R01 One command for every check, and CI

*Epic: Quality gates · P1 · done in e3e2ed1*

- **Problem:** Regressions reach the phone because checks are run by hand
- **Solution:** tests/run.mjs runs syntax, unit, playback, injection and screen checks; a GitHub Actions file runs them on every branch
- **Impact:** 4/5 · **Complexity:** low · **Effort:** 1 days · **Risk:** 1/3
- **Depends on:** none
- **Risks:** Timing checks can be flaky on slow runners
- **Accepted when:** One command runs everything; CI file runs the same command
- **Tested by:** Run it locally; CI proves itself on first push
- **Platform limits:** CI has no iPhone Safari
- **Success:** No merge with a failing check
- **Tasks:** 1. Runner 2. CI file 3. Start and simulator scripts
- **Evidence:** Runs locally. The CI file is valid YAML but has never run: that needs a push

## AH-R02 Real iPhone acceptance run

*Epic: Playback reliability · P0 · todo*

- **Problem:** A simulator is not a phone: locking, Bluetooth, calls and memory pressure behave differently
- **Solution:** A ten-minute checklist, and the in-app rewind log as proof
- **Impact:** 5/5 · **Complexity:** low · **Effort:** 1 days · **Risk:** 1/3
- **Depends on:** none · **Blocked by:** Needs the owner’s phone, and a deployment or local network address
- **Risks:** Needs the owner
- **Accepted when:** Two hours locked over Bluetooth with no entry in “Jumped back by itself”; Checklist filled in
- **Tested by:** docs/TEST-RESULTS.md checklist
- **Platform limits:** Physical device only
- **Success:** 0 unwanted rewinds in 2 h
- **Tasks:** 1. Write checklist 2. Run on iPhone 16e 3. File findings

## AH-R03 Exact seeking in Safari on Mac

*Epic: Playback reliability · P1 · blocked*

- **Problem:** Safari on Mac uses the same Apple player and probably makes the same seek errors
- **Solution:** Use the exact copy on desktop Safari too
- **Impact:** 4/5 · **Complexity:** medium · **Effort:** 2 days · **Risk:** 2/3
- **Depends on:** none · **Blocked by:** Needs Safari on the owner’s Mac for a few minutes, silenced
- **Risks:** Whole song in memory; second player for crossfade uses its own source
- **Accepted when:** Seeks within 0.4 s of the clock in Safari
- **Tested by:** Heard-versus-clock check in Safari
- **Platform limits:** Not testable in Chromium
- **Success:** Seek error p99 < 0.4 s
- **Tasks:** 1. Measure Safari 2. Reuse background.js seek path 3. Regression check

## AH-R04 Exact seeking for variable-rate MP3

*Epic: Playback reliability · P2 · todo*

- **Problem:** VBR MP3 seeks are up to 3 s off on iPhone
- **Solution:** Scan MP3 frames as flac-index.js does and wrap them the same way
- **Impact:** 2/5 · **Complexity:** medium · **Effort:** 3 days · **Risk:** 2/3
- **Depends on:** none
- **Risks:** Encoder delay handling
- **Accepted when:** VBR MP3 seeks within 0.4 s
- **Tested by:** Unit test against ffmpeg frame table; iPhone check
- **Platform limits:** iOS and Safari only
- **Success:** Seek error p99 < 0.4 s
- **Tasks:** 1. MP3 frame scanner 2. MP4 wrapper 3. Checks

## AH-R05 Seek at once on a song that is still downloading

*Epic: Playback reliability · P1 · todo*

- **Problem:** A seek right after a cold start waits for the whole song (30–40 MB)
- **Solution:** Build the exact index for the pieces needed first: fetch from the target piece, keep the old sound until ready
- **Impact:** 4/5 · **Complexity:** high · **Effort:** 6 days · **Risk:** 3/3
- **Depends on:** AH-R02
- **Risks:** The index needs earlier frame sizes; may need a per-song index stored in the vault
- **Accepted when:** Cold seek under 2 s at 40 Mbit/s
- **Tested by:** iPhone check with slow network
- **Platform limits:** iOS needs a complete index before playing
- **Success:** Cold seek p95 < 2 s
- **Tasks:** 1. Prototype index in the vault catalogue 2. Player path 3. Checks

## AH-R06 Favourites and playlists survive a lost device

*Epic: Data integrity · P0 · done in a245f10*

- **Problem:** Favourites and your own playlists existed only in one browser. Clearing website data or losing the phone lost them unless you had saved a backup file by hand
- **Solution:** They travel through the existing end-to-end encrypted sync, with a three-way merge, deletions that travel, and protection against a wiped device deleting everything. File backup and restore already existed
- **Impact:** 5/5 · **Complexity:** medium · **Effort:** 4 days · **Risk:** 2/3
- **Depends on:** none
- **Risks:** Each of six documents may hold 60,000 characters; a test covers 2,000 favourites and 40 playlists of 100 songs. If two devices save within the same second, one side's edit to the same playlist can lose; a fix needs a compare-and-set in the Worker
- **Accepted when:** A wiped browser gets favourites and playlists back; Two devices editing one playlist apart keep both edits; The server sees only ciphertext
- **Tested by:** tests/library-sync.test.cjs; playback.e2e.mjs (synced)
- **Platform limits:** Uses existing Worker storage; no new cost
- **Success:** 0 lost playlists
- **Tasks:** 1. Merge rules 2. Wiring 3. Two-browser check 4. Later: undo a deleted playlist from Settings
- **Evidence:** 300 random three-device histories lose nothing; two real browsers and a wipe in playback.e2e.mjs. Tested against a stand-in for the sync service, not the live one

## AH-R07 Storage protection you can see

*Epic: Data integrity · P1 · done*

- **Problem:** iOS can remove website data after weeks without use
- **Solution:** Protection was already requested after unlock. Settings now shows the browser’s answer, the space in use, and what helps
- **Impact:** 4/5 · **Complexity:** low · **Effort:** 0.5 days · **Risk:** 1/3
- **Depends on:** none
- **Risks:** iOS may refuse
- **Accepted when:** Requested once after unlock; State visible in diagnostics
- **Tested by:** Unit with a fake storage manager
- **Platform limits:** iOS decides; installed app has the best odds
- **Success:** Persistence granted on the owner’s phone
- **Tasks:** 1. Ask 2. Show 3. Check
- **Evidence:** playback.e2e.mjs (settings say whether…). The answer on a real iPhone is unknown

## AH-R08 Weekly health summary on the device

*Epic: Diagnostics · P2 · done*

- **Problem:** Problems are only visible if you open diagnostics
- **Solution:** A quiet note when rewinds, failed starts or slow starts rise
- **Impact:** 2/5 · **Complexity:** low · **Effort:** 2 days · **Risk:** 1/3
- **Depends on:** none
- **Risks:** Noise
- **Accepted when:** Shown only when a threshold is crossed
- **Tested by:** Unit on the thresholds
- **Platform limits:** none
- **Success:** Owner notices a regression within a week
- **Tasks:** 1. Thresholds 2. Note 3. Check
- **Evidence:** tests/weekhealth.test.cjs; playback.e2e.mjs (a bad week)

## AH-R32 Screenshot comparison

*Epic: Quality gates · P3 · done in this commit*

- **Problem:** Layout faults such as the wide menu button are easy to miss
- **Solution:** Compare the 75 audit screenshots with an approved set
- **Impact:** 2/5 · **Complexity:** low · **Effort:** 1.5 days · **Risk:** 1/3
- **Depends on:** AH-R01
- **Risks:** False alarms from fonts and generated art
- **Accepted when:** A 5 px shift of a control is reported
- **Tested by:** Self-test with a shifted control
- **Platform limits:** Local only: fonts differ in CI
- **Success:** Layout faults found before release
- **Tasks:** 1. Mask art 2. Compare 3. Approve command
- **Evidence:** tests/e2e/looks.e2e.mjs: 7 screens, repeats at 0.0%, catches a moved row and a changed colour

## AH-R33 Trending, podcasts and whole albums

*Epic: Quality gates · P2 · done in agent/claude/new-music*

- **Problem:** Nothing in the app showed what is new outside the library, and there were no podcasts
- **Solution:** outside.js: a second audio element for sound from outside the library; trending.js: Apple's chart with previews and free songs from Audius; podcasts.js: search, follow, stream, go on, save; import.js: folders and zips
- **Impact:** 4/5 · **Complexity:** medium · **Effort:** 2 days · **Risk:** 1/3
- **Depends on:** none
- **Risks:** Apple or Audius may change or close their public feeds; the rows then stay hidden or show the last copy
- **Accepted when:** Only one of the two players sounds at a time; Previews and podcasts never enter the listening history or the queue
- **Tested by:** tests/outside.test.cjs, tests/e2e/outside.e2e.mjs
- **Platform limits:** Lock screen and background play of podcasts on an iPhone: physical device required
- **Success:** New songs tried and podcast episodes finished each week
- **Tasks:** 1. Player 2. Trending 3. Podcasts 4. Albums
- **Evidence:** 45 browser checks with stand-ins; real Apple, Audius and podcast hosts played once in Chromium

# M2 Premium playback (4–6)

## AH-R09 Smaller, faster start

*Epic: Performance · P2 · todo*

- **Problem:** 65 scripts are parsed at start; the longest task was about 0.4 s on a slowed CPU
- **Solution:** Load immersive modes only when opened
- **Impact:** 3/5 · **Complexity:** medium · **Effort:** 4 days · **Risk:** 2/3
- **Depends on:** AH-R01
- **Risks:** Order-dependent globals
- **Accepted when:** Longest start task under 200 ms at 4x slowdown
- **Tested by:** vitals.mjs before and after
- **Platform limits:** none
- **Success:** Library shown p50 < 500 ms at 4x slowdown
- **Tasks:** 1. Hub loader 2. Move void, galaxy, lucid, lens, warp, dna, yearbook 3. Measure

## AH-R10 Even loudness on iPhone

*Epic: Premium playback · P2 · todo*

- **Problem:** Loud and quiet songs follow each other; Auto-Level needs Web Audio, which breaks the lock screen on iPhone
- **Solution:** Measure loudness once and store it; apply where volume can be set
- **Impact:** 3/5 · **Complexity:** high · **Effort:** 5 days · **Risk:** 3/3
- **Depends on:** none
- **Risks:** iOS ignores volume set by a page
- **Accepted when:** Honest per-platform behaviour
- **Tested by:** Loudness unit test against ffmpeg
- **Platform limits:** No volume control for web pages on iOS
- **Success:** Spread between songs < 2 LU on computers
- **Tasks:** 1. Measure 2. Store 3. Apply on computers

## AH-R11 Gapless albums on iPhone

*Epic: Premium playback · P2 · todo*

- **Problem:** There is a short gap between songs on iPhone
- **Solution:** Join the next song of the same album into one MP4 timeline
- **Impact:** 3/5 · **Complexity:** high · **Effort:** 8 days · **Risk:** 3/3
- **Depends on:** AH-R02
- **Risks:** Lock-screen metadata and position mapping
- **Accepted when:** Gap under 50 ms on a phone
- **Tested by:** Heard-versus-clock across the join
- **Platform limits:** Needs ManagedMediaSource, iOS 17.1+
- **Success:** Gap p95 < 50 ms
- **Tasks:** 1. Prototype 2. Decide 3. Build

## AH-R12 Search that is one box

*Epic: Daily use · P1 · in progress*

- **Problem:** Ask, Oracle, Brain and search overlap, so it is unclear where to type
- **Solution:** Built: the main search offers commands, moods and questions in a row above the songs (onebox.js); return runs a command only when it cannot be a song’s name. To do: look at it on the iPhone, and decide with the owner whether the separate Ask button can go
- **Impact:** 4/5 · **Complexity:** medium · **Effort:** 5 days · **Risk:** 2/3
- **Depends on:** none
- **Risks:** Muscle memory for shortcuts
- **Accepted when:** Every current query still works from the one box
- **Tested by:** Table of 40 queries and expected routes
- **Platform limits:** none
- **Success:** Fewer than one zero-result search in ten
- **Tasks:** 1. Query table (done) 2. Router (done) 3. iPhone check 4. Remove duplicate entry points
- **Evidence:** tests/onebox.test.cjs (45 queries), playback.e2e.mjs (one search box); seen at phone size in Chromium only

# M3 Personalization (7–9)

## AH-R13 Home that answers “what now?”

*Epic: Personalization · P2 · done*

- **Problem:** Home shows statistics before music
- **Solution:** A pile of sleeves: the song you stopped or today’s first pick on top, Play goes on down the pile; then jump back in, new this week, stations; numbers last
- **Impact:** 3/5 · **Complexity:** low · **Effort:** 3 days · **Risk:** 1/3
- **Depends on:** none
- **Risks:** Taste
- **Accepted when:** Playing something takes one tap from Home
- **Tested by:** Screen audit and screenshots
- **Platform limits:** none
- **Success:** Share of plays started from Home rises
- **Tasks:** 1. Order 2. Remove low-value cards 3. Measure
- **Evidence:** pile.js; tests/pile.test.cjs; playback.e2e.mjs (Home: the pile)

## AH-R14 Smart playlists that keep themselves

*Epic: Personalization · P2 · done*

- **Problem:** Rules exist but the result is not a normal playlist
- **Solution:** The switch is on the rule and travels with it, so each device builds the same playlist. Smart playlists cannot be edited by hand; any playlist can be kept offline and follows its changes
- **Impact:** 3/5 · **Complexity:** medium · **Effort:** 4 days · **Risk:** 2/3
- **Depends on:** none
- **Risks:** Large offline downloads: asks first above 500 MB
- **Accepted when:** Rule list behaves like a playlist everywhere
- **Tested by:** Unit on rule results; e2e play and offline
- **Platform limits:** none
- **Success:** At least two used weekly
- **Tasks:** 1. Model 2. Playlist page 3. Offline
- **Evidence:** tests/smart-playlists.test.cjs; playback.e2e.mjs (a smart rule)

## AH-R15 Honest measure of recommendations

*Epic: Personalization · P2 · done*

- **Problem:** Nine modules pick music; nobody knows which picks are good
- **Solution:** Each play records who picked the song: you, your list, shuffle, Flow, DJ, a mix, Ask or Vibe Pad. For you shows how often each was heard to the end, with the number of plays, and does not rank anything below 20 plays
- **Impact:** 4/5 · **Complexity:** medium · **Effort:** 3 days · **Risk:** 1/3
- **Depends on:** none
- **Risks:** Small samples
- **Accepted when:** Finish rate per source, with sample size
- **Tested by:** tests/insight.test.cjs; playback.e2e.mjs (who picked)
- **Platform limits:** On the device only
- **Success:** Finish rate of automatic picks +10 points
- **Tasks:** 1. Tag 2. Record 3. Show 4. Later, with AH-R21: drop the weakest
- **Evidence:** tests/insight.test.cjs and playback.e2e.mjs. The ranking needs weeks of real listening before it says anything

## AH-R16 Offline by habit

*Epic: Offline · P2 · done in this commit*

- **Problem:** You must choose songs to keep offline
- **Solution:** Opt-in: keep heavy rotation and next up within a size limit, on Wi-Fi
- **Impact:** 4/5 · **Complexity:** medium · **Effort:** 3 days · **Risk:** 2/3
- **Depends on:** AH-R07
- **Risks:** Storage pressure
- **Accepted when:** Stays under the limit; never evicts chosen songs
- **Tested by:** Unit on selection; e2e offline
- **Platform limits:** iOS does not tell Wi-Fi from mobile data
- **Success:** Nine of ten starts need no network
- **Tasks:** 1. Selector 2. Limit 3. Checks
- **Evidence:** habit.test, four habit checks in playback.e2e

## AH-R34 Discovery that follows your taste

*Epic: Personalization · P2 · done in agent/claude/discovery-taste*

- **Problem:** The Radar ranked artists by raw starts: skips, hearts and More, Less and Hide did not count, one artist could fill a row, and “related” meant band members
- **Solution:** taste-engine.js, shared by radar.js and trending.js; similar artists from ListenBrainz through the Worker; seeds and finds rotate by day; best-known songs first; at most two songs an artist
- **Impact:** 5/5 · **Complexity:** medium · **Effort:** 1 days · **Risk:** 1/3
- **Depends on:** none
- **Risks:** ListenBrainz may change its address; the Radar then uses MusicBrainz links as before
- **Accepted when:** An artist you keep skipping is never a starting point; Hide, Less, More and hearts change what is found; Every pick says why
- **Tested by:** tests/taste-engine.test.cjs; tests/similar-artists.test.mjs; tests/e2e/radar.e2e.mjs
- **Platform limits:** Needs some listening history
- **Success:** More requests and fewer “Not for me” per scan
- **Tasks:** 1. Taste 2. Similar artists 3. Radar 4. Trending
- **Evidence:** Automated-tested with a made-up history; not measured on the owner's real listening

## AH-R35 Covers you can handle on every screen

*Epic: Personalization · P2 · done in agent/claude/discovery-taste*

- **Problem:** Home felt good under the finger; the player and the other pages were lists and buttons that only changed
- **Solution:** deck.js: a rail of covers in Now Playing; riffle.js: a crate in Library and shelves; panel.js: settings spines and a sleep dial
- **Impact:** 4/5 · **Complexity:** medium · **Effort:** 2 days · **Risk:** 2/3
- **Depends on:** none
- **Risks:** 3D covers may drop frames on an old iPhone; only the covers near the middle are in the page
- **Accepted when:** The rail follows the finger one to one and plays the song you were heading for; Every gesture also has a button or a key; The list does not move while you type a search; Reduce Motion works
- **Tested by:** tests/hands.test.cjs; tests/e2e/hands.e2e.mjs; tests/e2e/playback.e2e.mjs
- **Platform limits:** Safari on iPhone has no vibration for web pages
- **Success:** The owner uses the rail and the crate on the phone
- **Tasks:** 1. Rail 2. Crate and shelves 3. Spines and dial 4. Home gestures
- **Evidence:** Automated-tested; feel and frame rate on a real iPhone: physical device required

## AH-R36 Fresh songs for you

*Epic: Personalization · P2 · done in agent/claude/better-recs*

- **Problem:** New music came only when you searched for it
- **Solution:** stock.js picks by taste from Jamendo; the importer stores them one at a time, in “Fresh for you”, never through Soulseek and with at most half of the monthly allowance
- **Impact:** 4/5 · **Complexity:** medium · **Effort:** 1 days · **Risk:** 2/3
- **Depends on:** none
- **Risks:** Jamendo has few songs in some styles
- **Accepted when:** Only songs with a Creative Commons licence and downloads allowed; What plays is never interrupted; Off is one tap
- **Tested by:** tests/stock.test.cjs; tests/render-grab.test.mjs
- **Platform limits:** Needs the importer key on the device and the app open or playing
- **Success:** Fresh songs finished as often as the rest of the library
- **Tasks:** 1. Styles 2. Importer route 3. Settings
- **Evidence:** Automated-tested with mocks

## AH-R37 Hear a download before it is stored

*Epic: Personalization · P1 · done in agent/claude/hear-first*

- **Problem:** Get could bring the wrong song or version into the library, and you only found out afterwards
- **Solution:** The importer holds the checked file, plays it at a random address, and stores it on “Keep it”; “Wrong song” deletes it and the next try skips that copy
- **Impact:** 5/5 · **Complexity:** medium · **Effort:** 1 days · **Risk:** 2/3
- **Depends on:** none
- **Risks:** Render forgets waiting songs when it sleeps or restarts; listening uses monthly traffic
- **Accepted when:** Nothing reaches the vault before a yes; A song that is playing is never interrupted; A copy that was turned down does not come back
- **Tested by:** tests/render-grab.test.mjs; tests/e2e/playback.e2e.mjs
- **Platform limits:** An iPhone may refuse to start the sound by itself; then one tap on Listen does it
- **Success:** Fewer songs removed right after they arrived
- **Tasks:** 1. Importer 2. Search rows 3. Player window
- **Evidence:** Automated-tested with a stand-in for the importer

# M4 Ecosystem (10–12)

## AH-R17 Shortcuts and widget links

*Epic: Ecosystem · P3 · todo*

- **Problem:** Starting music needs several taps
- **Solution:** Links such as ?play=mix that Shortcuts, Siri and a home-screen icon can open
- **Impact:** 3/5 · **Complexity:** low · **Effort:** 2 days · **Risk:** 1/3
- **Depends on:** none
- **Risks:** iOS needs one tap before sound
- **Accepted when:** Links open the right song or mix
- **Tested by:** E2e per link
- **Platform limits:** A web app cannot start sound without a tap, and links may open Safari instead of the installed app
- **Success:** Owner uses one daily
- **Tasks:** 1. Links 2. Guide

## AH-R18 Remote control between your devices

*Epic: Ecosystem · P3 · todo*

- **Problem:** The phone cannot control the Mac
- **Solution:** Encrypted commands through the existing state service
- **Impact:** 2/5 · **Complexity:** medium · **Effort:** 6 days · **Risk:** 2/3
- **Depends on:** none
- **Risks:** Polling cost and delay
- **Accepted when:** Command acts within 3 s
- **Tested by:** Two-page e2e
- **Platform limits:** No push without a new service
- **Success:** Used weekly or removed
- **Tasks:** 1. Decide by interviewing the owner 2. Prototype

## AH-R19 CarPlay and Apple Watch: do not build

*Epic: Ecosystem · P4 · rejected*

- **Problem:** Wish for native surfaces
- **Solution:** Neither is open to web apps. Standard media keys already give titles and skip buttons in the car. A native shell needs a paid developer account and a second app to maintain
- **Impact:** 1/5 · **Complexity:** high · **Effort:** 0 days · **Risk:** 1/3
- **Depends on:** none
- **Risks:** Large lasting cost
- **Accepted when:** Decision recorded
- **Tested by:** None
- **Platform limits:** Requires a native app
- **Success:** None
- **Tasks:** 1. Recorded

## AH-R20 Key and token rotation in the app

*Epic: Security · P1 · in progress*

- **Problem:** access-seal.json is public: whoever guesses the passphrase offline gets the read token and the library
- **Solution:** Built: sealing refuses a weak passphrase, and Settings says so when yours is weak. To do: a versioned, stronger key function and a written rotation routine
- **Impact:** 4/5 · **Complexity:** medium · **Effort:** 3 days · **Risk:** 2/3
- **Depends on:** none · **Blocked by:** Changing real credentials needs the owner
- **Risks:** Locking yourself out
- **Accepted when:** Weak passphrases are refused for a new seal; Rotation tested on a copy
- **Tested by:** Unit on seal versions; e2e unlock with old and new
- **Platform limits:** none
- **Success:** Passphrase of at least 5 random words
- **Tasks:** 1. Strength check (done) 2. Versioned key function 3. Rotation guide
- **Evidence:** tests/sealed-access.test.cjs

# M5 Intelligence (13–15)

## AH-R21 Merge the intelligence engines

*Epic: Consolidation · P2 · in progress in agent/claude/better-recs*

- **Problem:** Flow, Journey, DJ, Foresight, Soundprint, Intelligence and Taste each rank songs in their own way
- **Solution:** One scoring service, several faces
- **Impact:** 3/5 · **Complexity:** high · **Effort:** 10 days · **Risk:** 3/3
- **Depends on:** AH-R15
- **Risks:** Behaviour changes
- **Accepted when:** Same or better finish rate; less code
- **Tested by:** Replay of recorded sessions
- **Platform limits:** none
- **Success:** Three fewer modules, finish rate not lower
- **Tasks:** 1. Replay harness 2. Shared features 3. Move one engine at a time
- **Evidence:** 2 January 2027: picks.js scores Home, the mixes and DJ, and gives Flow its memory of a song; its replay() is the harness. Replayed on the owner's device (0.5 is a coin): 0.71 against 0.65 for the old For you, 0.58 for DJ's history and 0.46 for play counts. Small sample. Left: Journey, Foresight, Soundprint and Daily Radio

## AH-R22 Ask in words, answered from your library

*Epic: Intelligence · P3 · todo*

- **Problem:** The Brain needs a gateway and a token
- **Solution:** On-device parser first; the gateway only when asked
- **Impact:** 2/5 · **Complexity:** medium · **Effort:** 4 days · **Risk:** 1/3
- **Depends on:** AH-R12
- **Risks:** Weak answers offline
- **Accepted when:** 40 example queries answered without network
- **Tested by:** Query table
- **Platform limits:** No on-device model for web apps on iOS
- **Success:** 80% answered locally
- **Tasks:** 1. Examples 2. Parser 3. Fallback

## AH-R23 Fix wrong titles and duplicates in place

*Epic: Library quality · P2 · todo*

- **Problem:** Library health lists problems but fixing is elsewhere
- **Solution:** Edit title, artist and album in the app; merge duplicates with undo
- **Impact:** 3/5 · **Complexity:** medium · **Effort:** 5 days · **Risk:** 2/3
- **Depends on:** none
- **Risks:** The catalogue is shared state
- **Accepted when:** Edits sync, survive refresh and can be undone
- **Tested by:** Unit on overlay; e2e
- **Platform limits:** Local overlay first; the vault itself is not changed
- **Success:** No known duplicate left
- **Tasks:** 1. Overlay 2. Edit sheet 3. Merge

# M6 Power user (16–18)

## AH-R24 Equalizer: computers only

*Epic: Power user · P4 · todo*

- **Problem:** Wish for an equalizer
- **Solution:** FX Rack already has the graph; add five bands there
- **Impact:** 1/5 · **Complexity:** low · **Effort:** 2 days · **Risk:** 1/3
- **Depends on:** none
- **Risks:** Low use
- **Accepted when:** Five bands, remembered
- **Tested by:** Unit on filter values
- **Platform limits:** Web Audio breaks lock-screen playback on iPhone
- **Success:** Used or removed
- **Tasks:** 1. Bands

## AH-R25 Storage you can see and control

*Epic: Power user · P2 · done*

- **Problem:** It is unclear what uses space
- **Solution:** Settings → Playback and storage already had cache use, clear and offline controls; total use was added with AH-R07. A per-playlist view was dropped as low value
- **Impact:** 3/5 · **Complexity:** low · **Effort:** 2 days · **Risk:** 1/3
- **Depends on:** AH-R07
- **Risks:** none known
- **Accepted when:** Total use is the browser’s own estimate; Cache and offline songs can be cleared separately
- **Tested by:** playback.e2e.mjs
- **Platform limits:** none
- **Success:** No “storage full” surprise
- **Tasks:** 1. Total use
- **Evidence:** Found already built during this work

# M7 Scale (19–21)

## AH-R26 Keep a 12,000-song library quick

*Epic: Scale · P2 · todo*

- **Problem:** Work that grows with the library runs often
- **Solution:** Budgets checked in CI: open, search and plan at 12,000 songs
- **Impact:** 3/5 · **Complexity:** medium · **Effort:** 3 days · **Risk:** 1/3
- **Depends on:** AH-R01
- **Risks:** none known
- **Accepted when:** Search under 50 ms, plan under 50 ms
- **Tested by:** large-library checks
- **Platform limits:** none
- **Success:** p95 under budget
- **Tasks:** 1. Budgets 2. Fix what exceeds them

## AH-R27 Database growth limit

*Epic: Backend · P3 · todo*

- **Problem:** play_events grows without end
- **Solution:** Monthly encrypted roll-ups; keep raw events for 18 months
- **Impact:** 2/5 · **Complexity:** medium · **Effort:** 4 days · **Risk:** 3/3
- **Depends on:** AH-R06 · **Blocked by:** Production database change needs approval
- **Risks:** Deleting data by mistake
- **Accepted when:** Totals unchanged after roll-up
- **Tested by:** Unit on a copy of the schema
- **Platform limits:** Needs a production migration
- **Success:** Free tier for 5 years
- **Tasks:** 1. Measure size first 2. Roll-up 3. Migration

## AH-R28 Version stamps by script

*Epic: Operations · P2 · done*

- **Problem:** Cache versions are bumped by hand and easily forgotten
- **Solution:** scripts/stamp.mjs gives each script and style a version from its contents; the checks fail when one is out of date. Rollback stays git revert (ARCHITECTURE.md)
- **Impact:** 3/5 · **Complexity:** low · **Effort:** 1.5 days · **Risk:** 1/3
- **Depends on:** AH-R01
- **Risks:** none known
- **Accepted when:** A changed file cannot pass the checks with an old version
- **Tested by:** Unit on the stamper
- **Platform limits:** none
- **Success:** 0 stale files after a release
- **Tasks:** 1. Stamper 2. Check in run.mjs
- **Evidence:** tests/stamp.test.mjs

# M8 Excellence (22–24)

## AH-R29 Remove what nobody uses

*Epic: Consolidation · P2 · todo*

- **Problem:** Seven full-screen modes overlap; each costs upkeep
- **Solution:** Count opens on the device; merge Void and Lucid, Warp into Memory; retire the rest with notice
- **Impact:** 3/5 · **Complexity:** medium · **Effort:** 6 days · **Risk:** 2/3
- **Depends on:** AH-R09 · **Blocked by:** Each removal is the owner’s choice
- **Risks:** Losing a favourite
- **Accepted when:** The owner confirms each removal
- **Tested by:** Screen audit
- **Platform limits:** none
- **Success:** 20% less code
- **Tasks:** 1. Counters 2. Proposal 3. Removal

## AH-R30 Large text and VoiceOver

*Epic: Accessibility · P1 · in progress*

- **Problem:** Text sizes are fixed and pinch zoom is blocked
- **Solution:** Built: text follows the phone’s text size, up to 130%. To do: VoiceOver order, and a check at large sizes. Pinch zoom stays off: a deliberate choice of the owner
- **Impact:** 3/5 · **Complexity:** medium · **Effort:** 4 days · **Risk:** 2/3
- **Depends on:** none
- **Risks:** Layouts break at large sizes
- **Accepted when:** No loss at the largest standard text size; Every control has a name
- **Tested by:** ui-audit.mjs at 200%
- **Platform limits:** Safari’s text size does not reach every fixed size
- **Success:** 0 hard findings at 130%
- **Tasks:** 1. Follow the text size (done) 2. VoiceOver 3. Automatic check
- **Evidence:** Home, Library, Now Playing, For you, Settings and the unlock screen viewed at the largest standard size on iPhone 17e

## AH-R31 Architecture: explicit modules

*Epic: Architecture · P3 · todo*

- **Problem:** Modules share globals and patch each other
- **Solution:** Move to ES modules one owner area at a time, starting with playback
- **Impact:** 3/5 · **Complexity:** high · **Effort:** 15 days · **Risk:** 3/3
- **Depends on:** AH-R01; AH-R21
- **Risks:** Large change for little visible gain
- **Accepted when:** No behaviour change; each step ships alone
- **Tested by:** All checks
- **Platform limits:** none
- **Success:** No global writes from outside the owner
- **Tasks:** 1. Map of globals 2. Playback 3. Library 4. Intelligence
