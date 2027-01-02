<!-- Generated from backlog.json by scripts/docs.mjs. Do not edit here. -->
# Bug tracker

Updated 2027-01-02. 31 fixed, 0 open. “Fixed” means fixed on this branch; nothing is deployed until it is pushed.

| ID | Priority | Status | Problem | Commit |
|---|---|---|---|---|
| AH-B01 | P0 | done | Songs jump back or forward and repeat | 05ad208 |
| AH-B02 | P0 | done | Song reloaded when the browser restarts the service worker | 05ad208 |
| AH-B03 | P0 | done | A thumb resting on the cover replayed the song | 05ad208 |
| AH-B04 | P0 | done | Songs skipped when the connection dropped mid-song | cd2ee71 |
| AH-B05 | P1 | done | Closing Now Playing with Reduce Motion froze the page | e3e2ed1 |
| AH-B06 | P1 | done | A damaged file stopped the music | e3e2ed1 |
| AH-B07 | P2 | done | “Audio cannot be played” shown while switching songs | 05ad208 |
| AH-B08 | P1 | done | The page restyled itself constantly while playing | cd2ee71 |
| AH-B09 | P2 | done | Duplicate filtering compared every song with every other | cd2ee71 |
| AH-B10 | P2 | done | Phone pages slid sideways; Home menu button squeezed the search box | 2521970 |
| AH-B11 | P2 | done | Player and close buttons were read out as symbols | 2521970 |
| AH-B12 | P1 | done | No content security policy | 2521970 |
| AH-B13 | P2 | done | Accented text could be corrupted on its way to the importer | 2521970 |
| AH-B14 | P2 | done | Clock can run ahead when the sound stalls | – |
| AH-B27 | P1 | done | Safari says offline when it is not, and songs are refused | – |
| AH-B28 | P1 | done | A song you queued can be missing from Up next after a refresh | – |
| AH-B29 | P2 | done | Short silence between songs on a slow computer | – |
| AH-B15 | P0 | done | A broken stream left the song waiting for ever | – |
| AH-B16 | P0 | done | Seeking in a streaming song left the phone working for ever | – |
| AH-B17 | P3 | done | Now Playing slider and buttons sat inside the title’s edges | – |
| AH-B18 | P1 | done | Sync of a very large library could exceed the server limit | – |
| AH-B19 | P1 | done | A broken stream came back silent | this commit |
| AH-B20 | P1 | done | Next did nothing when browser storage was full | this commit |
| AH-B21 | P2 | done | Very long lists took more than half a minute to draw | this commit |
| AH-B22 | P2 | done | A second quick Next sometimes waited for the network | this commit |
| AH-B23 | P1 | done | Search jumped while typing on a phone | this commit |
| AH-B24 | P1 | done | Letting go after holding a song could start it | this commit |
| AH-B25 | P2 | done | Flow took a song you queued out again | this commit |
| AH-B26 | P1 | done | Letting go after holding a song could open the artist or album under the finger | abd50b2 |
| AH-B30 | P1 | done | A first visit stays half drawn for up to 20 seconds | agent/claude/first-load |
| AH-B31 | P1 | done | The browser’s Back leaves the app | agent/claude/first-load |

## AH-B01 Songs jump back or forward and repeat

- **Severity:** P0 · **Component:** background.js, vault.js, flac-index.js · **Status:** done
- **Reproduce:** iPhone: seek in a streamed FLAC, or lock the phone after seeking
- **Expected:** The sound is always at the time the clock shows
- **Actual:** After a seek the sound was 9 to 46 s away from the clock; moving to the in-memory copy then jumped and repeated audio
- **Root cause:** iOS guesses byte positions when seeking in FLAC, so the clock and the sound disagree; the app trusted the clock when it changed player source
- **Evidence:** Original app: 5 of 7 iPhone checks failed. Raw player test: FLAC up to 31 s off, MP4 with a sample table 0.05 s off
- **Fix:** FLAC is wrapped, without re-encoding, in an MP4 header with an exact index; seeks are answered only from that copy
- **Regression test:** tests/flac-index.test.cjs, tests/background.test.cjs, tests/e2e/continuity.ios.mjs
- **Verified:** simulator-tested (iPhone 17e simulator, iOS 27.2); physical iPhone required

## AH-B02 Song reloaded when the browser restarts the service worker

- **Severity:** P0 · **Component:** vault-stream-sw.js, vault.js · **Status:** done
- **Reproduce:** Stop the service worker while a song streams
- **Expected:** Playback continues
- **Actual:** The worker forgot the stream and answered 404; the player reloaded the song
- **Root cause:** Stream details lived only in worker memory
- **Evidence:** New Chromium check fails on the original, passes now
- **Fix:** The worker asks the page for the details again
- **Regression test:** tests/stream-sw.test.cjs, playback.e2e.mjs
- **Verified:** automated-tested

## AH-B03 A thumb resting on the cover replayed the song

- **Severity:** P0 · **Component:** pocket.js · **Status:** done
- **Reproduce:** Hold the Now Playing cover without turning it
- **Expected:** Nothing happens until the cover is really turned
- **Actual:** The song was sought back repeatedly to where the hold began
- **Root cause:** Hold-to-scratch sought on every tiny movement, from the start position
- **Evidence:** New Chromium check fails on the original, passes now
- **Fix:** Only a real turn seeks, counted from the current position
- **Regression test:** playback.e2e.mjs
- **Verified:** automated-tested

## AH-B04 Songs skipped when the connection dropped mid-song

- **Severity:** P0 · **Component:** background.js · **Status:** done
- **Reproduce:** iPhone: later pieces of a song fail to download for 25 s
- **Expected:** The song waits and goes on from the same place
- **Actual:** iOS reported a normal ending after about 17 s and the next song started
- **Root cause:** iOS treats a cut stream as a complete file
- **Evidence:** Two simulators side by side: old app skipped, new app resumed at 18.3 s
- **Fix:** An early ending keeps the place, retries for up to a minute, goes on from memory
- **Regression test:** tests/background.test.cjs, continuity.ios.mjs
- **Verified:** simulator-tested (iPhone 17e simulator, iOS 27.2); physical iPhone required

## AH-B05 Closing Now Playing with Reduce Motion froze the page

- **Severity:** P1 · **Component:** ios.js · **Status:** done
- **Reproduce:** Turn on Reduce Motion, open and close Now Playing
- **Expected:** The sheet closes
- **Actual:** An exception left the page behind it unresponsive
- **Root cause:** A timer variable was read before it was initialised
- **Evidence:** New check fails on the original, passes now
- **Fix:** Variable declared first
- **Regression test:** playback.e2e.mjs
- **Verified:** automated-tested

## AH-B06 A damaged file stopped the music

- **Severity:** P1 · **Component:** app.js · **Status:** done
- **Reproduce:** Play a file the browser cannot decode
- **Expected:** The next song plays
- **Actual:** “Couldn’t load” and silence
- **Root cause:** Only download failures moved on, decode failures did not
- **Evidence:** New check fails on the original, passes now
- **Fix:** Moves on after 1.2 s, at most three times in a row
- **Regression test:** playback.e2e.mjs
- **Verified:** automated-tested

## AH-B07 “Audio cannot be played” shown while switching songs

- **Severity:** P2 · **Component:** app.js · **Status:** done
- **Reproduce:** Press Play while a song is loading
- **Expected:** No error
- **Actual:** A false error message
- **Root cause:** A normal AbortError was reported as a failure
- **Evidence:** Seen in the simulator
- **Fix:** AbortError ignored
- **Regression test:** manual
- **Verified:** code-reviewed

## AH-B08 The page restyled itself constantly while playing

- **Severity:** P1 · **Component:** ambient.js, sonic.js, acquire.js, ios.css · **Status:** done
- **Reproduce:** Play a song with the library open
- **Expected:** Little work while playing
- **Actual:** 76% of one processor core with 2,000 songs
- **Root cause:** Beat values were set on the page root 30 times a second, a hidden card rewrote its text at the same rate, and page-wide :has() rules re-checked every element each time
- **Evidence:** Profile before and after: 76% to 14%
- **Fix:** Values go only to the elements that use them; text written on change; class instead of :has()
- **Regression test:** playback.e2e.mjs (restyle check), vitals.mjs
- **Verified:** automated-tested in Chromium; battery effect on a phone not measured

## AH-B09 Duplicate filtering compared every song with every other

- **Severity:** P2 · **Component:** studio.js · **Status:** done
- **Reproduce:** Open a library of 12,000 songs
- **Expected:** Linear work
- **Actual:** About 72 million comparisons each time
- **Root cause:** findIndex inside filter
- **Evidence:** Profile of the 2,000-song library
- **Fix:** A Set, same result
- **Regression test:** playback.e2e.mjs (12,000 songs)
- **Verified:** automated-tested

## AH-B10 Phone pages slid sideways; Home menu button squeezed the search box

- **Severity:** P2 · **Component:** ios.css, connect.css · **Status:** done
- **Reproduce:** Open any page on a phone
- **Expected:** No sideways scroll, wide search box
- **Actual:** Pages 8 px too wide; the menu button was 131 pt wide on Home
- **Root cause:** Mismatched margins and an ID rule that beat the intended one
- **Evidence:** 75 screenshots before and after
- **Fix:** Margins matched, one rule with enough weight
- **Regression test:** ui-audit.mjs
- **Verified:** simulator-tested and automated-tested

## AH-B11 Player and close buttons were read out as symbols

- **Severity:** P2 · **Component:** index.html, app.js · **Status:** done
- **Reproduce:** VoiceOver on the player
- **Expected:** Words
- **Actual:** “⏮”, “Ⅱ”, “✕”
- **Root cause:** No accessible names
- **Evidence:** iPhone accessibility tree
- **Fix:** Labels, and Play/Pause follows the state
- **Regression test:** ui-audit.mjs (symbol rule)
- **Verified:** simulator-tested (accessibility tree); VoiceOver itself not run

## AH-B12 No content security policy

- **Severity:** P1 · **Component:** index.html · **Status:** done
- **Reproduce:** Inject an inline script
- **Expected:** It is refused
- **Actual:** It ran; the page holds a GitHub token in memory
- **Root cause:** No policy
- **Evidence:** inject.e2e.mjs fails on the original
- **Fix:** script-src self, no frames, objects or base; the font handler moved into app.js
- **Regression test:** inject.e2e.mjs
- **Verified:** automated-tested and simulator-tested

## AH-B13 Accented text could be corrupted on its way to the importer

- **Severity:** P2 · **Component:** ops-render/server.mjs · **Status:** done
- **Reproduce:** A request whose é is split between two packets
- **Expected:** Text unchanged
- **Actual:** Replacement characters
- **Root cause:** Each packet was decoded on its own
- **Evidence:** Code review
- **Fix:** Packets joined before decoding
- **Regression test:** render-request.test.mjs
- **Verified:** code-reviewed; takes effect only after the importer is deployed

## AH-B14 Clock can run ahead when the sound stalls

- **Severity:** P2 · **Component:** iOS media player · **Status:** done
- **Reproduce:** Overload the Mac while the simulator plays
- **Expected:** Clock and sound stop together
- **Actual:** Once in 22 min: sound stopped at 47.3 s, clock ran to 49.9 s, then returned. Heard as a gap, not a repeat
- **Root cause:** Overload of the simulator is the likely cause, not proven. A page without any Afterhours code gave the same short repeats (0.45, 1.05 and 2.17 s in 10 minutes) under the same load. On a calmer Mac that page stayed exact for over an hour and then through 560 seeks, pauses and plain readings
- **Evidence:** soaks of 26 December, tests/e2e/bare.ios.mjs with QUIET and with REPEATS. Since abd50b2 the soak counts only time when the Mac had room to play sound (tests/lib/spare.cjs); no clean two-hour run yet.; soak of 29 December: 120 counted minutes, 532 readings, 139 songs, 0 repeats, 0 out of step, 0 stuck, largest gap 0.26 s, 57 readings left out because the Mac was busy. Its first hour was untouched, the second full of seeks, pauses, skips and hiding
- **Fix:** No app change. The two-hour test of 29 December (d901eac, iPhone 18 Pro simulator, quiet Mac) decided it
- **Regression test:** continuity.ios.mjs (SOAK)
- **Verified:** simulator-tested

## AH-B27 Safari says offline when it is not, and songs are refused

- **Severity:** P1 · **Component:** Connection · **Status:** done
- **Reproduce:** Drop the connection, bring it back, open the app: Safari can go on reporting offline
- **Expected:** A song that can be reached plays
- **Actual:** "Unable to play this file" for every song that is not saved
- **Root cause:** blocked() in playback.js, and the downloads, trusted navigator.onLine without testing it
- **Evidence:** The browser check fails on d901eac and passes with network.js. Real iPhone: physical device required
- **Fix:** network.js owns the answer: when Safari says offline, a tiny uncached request that the service worker never answers decides; asked again every 10 s while that lasts
- **Regression test:** tests/network.test.cjs; playback.e2e.mjs "Safari says offline"
- **Verified:** automated-tested

## AH-B28 A song you queued can be missing from Up next after a refresh

- **Severity:** P1 · **Component:** Queue · **Status:** done
- **Reproduce:** Flow lines up a song; set a list that contains it (Ask, memory replay, a mix); refresh
- **Expected:** The whole list is back
- **Actual:** That song is gone
- **Root cause:** persist() in app.js left out Flow's own pick without asking AfterhoursQueue.yours()
- **Evidence:** The check fails for set() before the change and passes after it. First seen as a rare failure of "refresh keeps queue"
- **Fix:** persist() keeps every song that is yours
- **Regression test:** playback.e2e.mjs "the song Flow lined up"
- **Verified:** automated-tested

## AH-B29 Short silence between songs on a slow computer

- **Severity:** P2 · **Component:** Desktop playback · **Status:** done
- **Reproduce:** The gapless check with Emulation.setCPUThrottlingRate 6; at random on GitHub
- **Expected:** No gap to hear
- **Actual:** 270 to 480 ms of silence
- **Root cause:** The next player is started 45 ms before the end. On a slow processor the browser needs several hundred ms to start it. The profile shows no single long task; sleeves.js and sonic.js keep working all the time
- **Evidence:** 2 January 2027, on a busy Mac, main and this change side by side. 6x slower processor: 3-112 ms (main: 297-780). Normal speed: 5-37 ms. The old song is no longer faded out early. Earlier: Silence between songs, 4x slower processor: 0-80 ms; 6x: 95-210 ms (was 240-340, first change 460-680); normal speed 0-20 ms. The next song starts as early as this device needs, measured at each change and kept, at most 0.35 s; if it starts sooner than expected the old song fades out, so both sound for under 0.2 s. Flow works in slices (flow.js) and the journal redraws once (studio.js): with 12,000 songs the longest task at a change went from 0.9 s to 0.15 s at 4x
- **Fix:** The next song is opened as early as this device needs (measured at each change, up to 1.5 s) and held at its first moment by a playback speed of 0 until the old song is over (hold in playback.js). Resting the cover and wave drawing around a change was tried and measured: no gain, so it was left out
- **Regression test:** the gapless check, also slowed
- **Verified:** automated-tested on a computer; GitHub’s gapless check to be watched

## AH-B15 A broken stream left the song waiting for ever

- **Severity:** P0 · **Component:** background.js · **Status:** done
- **Reproduce:** iPhone: later pieces of a song fail to download for 25 s. Sometimes iOS reports an ending (AH-B04), sometimes only “waiting”
- **Expected:** The song goes on from the same place once it can be downloaded
- **Actual:** The sound stopped at 17 s and a spinner stayed, although the whole song was in memory
- **Root cause:** Playback moved to the copy in memory only after a seek, a hidden page or a reported ending. iOS does not ask a broken stream again
- **Evidence:** The iPhone check that had passed on cd2ee71 failed in a later run; the player log ended with “waiting”
- **Fix:** A stream that waits longer than 1.5 s is replaced by the copy in memory as soon as there is one; after 20 s it is treated as cut off
- **Regression test:** tests/background.test.cjs, continuity.ios.mjs
- **Verified:** simulator-tested (iPhone 17e, iOS 27.2); physical iPhone required

## AH-B16 Seeking in a streaming song left the phone working for ever

- **Severity:** P0 · **Component:** background.js · **Status:** done
- **Reproduce:** iPhone: seek in songs that are not downloaded yet, then stop. Watch the processor use of WebKit’s GPU process
- **Expected:** No work when nothing plays
- **Actual:** After seeks in streamed songs, the media process used 134 to 226% of a core and did not stop, even with the music finished
- **Root cause:** Apple’s FLAC parser searches the stream for the place. When the player then moves to another source, that search never ends; each such seek can leave a thread running
- **Evidence:** Samples of the media process: the parser in 2 to 3 threads before, none after. Idle load 217% before, 22% after, on the simulator
- **Fix:** Seeks no longer reach the stream. The clock shows the requested place and the copy in memory answers. If the song cannot be downloaded, it plays on where it was and says so
- **Regression test:** tests/background.test.cjs (the stream is not asked to seek)
- **Verified:** simulator-tested; battery effect on a physical iPhone not measured

## AH-B17 Now Playing slider and buttons sat inside the title’s edges

- **Severity:** P3 · **Component:** ios.css · **Status:** done
- **Reproduce:** Phone, open Now Playing
- **Expected:** One left and right edge
- **Actual:** Slider, buttons and header were about 20 pt narrower on each side than the title
- **Root cause:** Centred margins shrink a block to its contents in a flex column
- **Evidence:** Simulator screenshots before and after
- **Fix:** Full width for these blocks in portrait
- **Regression test:** playback.e2e.mjs (line up)
- **Verified:** simulator-tested and automated-tested

## AH-B18 Sync of a very large library could exceed the server limit

- **Severity:** P1 · **Component:** library-sync.js · **Status:** done
- **Reproduce:** 2,000 favourites, 40 playlists of 100 songs
- **Expected:** Every document fits
- **Actual:** One document is refused and stops syncing
- **Root cause:** Entries are spread by chance over too few documents
- **Evidence:** A unit test that failed now and then
- **Fix:** Six documents: worst of 60 was 52,325
- **Regression test:** library-sync.test.cjs
- **Verified:** automated-tested; never deployed with the fault

## AH-B19 A broken stream came back silent

- **Severity:** P1 · **Component:** app.js · **Status:** done
- **Reproduce:** Chromium 1260 or later: stop the service worker during a song, or break the stream any other way
- **Expected:** The song plays on, or stays paused if you had paused it
- **Actual:** Silence until you press play
- **Root cause:** Chromium says “paused” before it reports the error, so the recovery took the fault for a pause by the listener
- **Evidence:** Old version fails both new checks; gap under 30 ms after the fix
- **Fix:** The app remembers what the listener last asked for (wantsSound) instead of asking the broken player
- **Regression test:** playback.e2e.mjs (3 checks)
- **Verified:** automated-tested in Chromium 1248 and 1260

## AH-B20 Next did nothing when browser storage was full

- **Severity:** P1 · **Component:** app.js · **Status:** done
- **Reproduce:** Fill localStorage, then press Next or let a song end
- **Expected:** The music goes on and you are told that changes cannot be kept
- **Actual:** Next and the automatic change to the next song stopped working
- **Root cause:** save() was not protected and next() saves the queue before it changes the song
- **Evidence:** The version before fails the new check
- **Fix:** save() reports failure once instead of throwing
- **Regression test:** playback.e2e.mjs
- **Verified:** automated-tested

## AH-B21 Very long lists took more than half a minute to draw

- **Severity:** P2 · **Component:** app.js, connect.js, sleeves.js · **Status:** done
- **Reproduce:** Open All tracks with 12,000 songs
- **Expected:** The first screen at once, the rest within seconds
- **Actual:** 7,760 rows after 15.6 s, all of them after more than 30 s
- **Root cause:** Row links, cover pictures and song lookups each scanned the whole list for every part
- **Evidence:** Phone size 1.8 s, longest pause 140 ms. Desktop size 7 s with one pause of 1.3 s, which remains; drawing only the visible rows would remove it
- **Fix:** Each row is handled once; song lookups remember the position; parts grow with the list
- **Regression test:** playback.e2e.mjs, Back in a list of 12,000
- **Verified:** automated-tested

## AH-B22 A second quick Next sometimes waited for the network

- **Severity:** P2 · **Component:** prefetch.js, vault.js · **Status:** done
- **Reproduce:** Press Next while the following song is being fetched, then press it again within 5 seconds
- **Expected:** The second song starts at once
- **Actual:** It waited for the network, about 0.6 s in the benchmark; its opening arrived after 7.0 s
- **Root cause:** A download called off by Next was counted as a failed one
- **Evidence:** The version before fails the new check; 30 presses with none over 150 ms, before 1 to 2 in 30
- **Fix:** A called-off download is tried again at once
- **Regression test:** playback.e2e.mjs
- **Verified:** automated-tested

## AH-B23 Search jumped while typing on a phone

- **Severity:** P1 · **Component:** mobile.js, connect.js, look.css · **Status:** done
- **Reproduce:** Phone width, Home, tap the search box, type a few letters
- **Expected:** Nothing moves while you type
- **Actual:** The box jumped 42 px, the page changed under the keyboard, rows above the list came and went
- **Root cause:** The search page only opened once there was text, and the chips and filters above the list had no fixed place
- **Evidence:** The live version fails the new check
- **Fix:** The page opens at the tap; the space above the results keeps its height; closing the keyboard moves nothing
- **Regression test:** playback.e2e.mjs
- **Verified:** automated-tested

## AH-B24 Letting go after holding a song could start it

- **Severity:** P1 · **Component:** ios.js · **Status:** done
- **Reproduce:** On a phone hold a song in the middle of the screen, then let go
- **Expected:** The options stay open, nothing else happens
- **Actual:** The options closed again, and with Play under the finger the song started
- **Root cause:** Only a lift over a song row was ignored, not one over the sheet that had just opened
- **Evidence:** The check fails on e027dc4 and passes now
- **Fix:** The lift that ends a hold presses nothing; the next touch works as usual
- **Regression test:** playback.e2e.mjs
- **Verified:** automated-tested

## AH-B25 Flow took a song you queued out again

- **Severity:** P2 · **Component:** flow.js, queue.js · **Status:** done
- **Reproduce:** Let Flow pick the next song, then queue a list that contains it
- **Expected:** The whole list stays
- **Actual:** That song disappeared from the list
- **Root cause:** Flow recognised its pick only by its id, so your copy looked like its own
- **Evidence:** The check fails with the old flow.js
- **Fix:** queue.js remembers which songs came from a list you set; Flow leaves those alone
- **Regression test:** playback.e2e.mjs
- **Verified:** automated-tested

## AH-B26 Letting go after holding a song could open the artist or album under the finger

- **Severity:** P1 · **Component:** ios.js, connect.js · **Status:** done
- **Reproduce:** On a phone hold a song on its artist or album name, then let go
- **Expected:** The options stay open, nothing else happens
- **Actual:** The artist or album page opened
- **Root cause:** connect.js handled the tap before the guard in ios.js; both listened on document
- **Evidence:** Root cause read in the code; fixed in abd50b2
- **Fix:** The guard listens on window, so it runs first
- **Regression test:** playback.e2e.mjs hold check
- **Verified:** automated-tested (Chromium); not checked on a real iPhone

## AH-B30 A first visit stays half drawn for up to 20 seconds

- **Severity:** P1 · **Component:** index.html, scripts/stamp.mjs · **Status:** done
- **Reproduce:** Open the site with an empty cache, or after its files were kept for 10 minutes
- **Expected:** The page is complete in about a second
- **Actual:** The page is drawn, but empty and without covers, for 13 to 20 s; a reload is fast
- **Root cause:** Chrome stops looking ahead for scripts behind a <meta> Content-Security-Policy, so about 120 scripts were fetched one after another
- **Evidence:** Live site, empty cache: 13.2 to 20.3 s before; the same page with the list 1.2 s
- **Fix:** The head names every script (preload), made by scripts/stamp.mjs; the order they run in is the same
- **Regression test:** tests/stamp.test.mjs, tests/e2e/address.e2e.mjs
- **Verified:** automated-tested

## AH-B31 The browser’s Back leaves the app

- **Severity:** P1 · **Component:** address.js, connect.js · **Status:** done
- **Reproduce:** Open Library, then press Back in Chrome
- **Expected:** Back shows the screen before, and a reload stays on the same screen
- **Actual:** Back left the site, or closed the tab
- **Root cause:** Screens were never written to the browser’s history
- **Evidence:** All six browser checks fail on the version before
- **Fix:** Every screen has an address after #, and the arrow in the app is the same step as the browser’s Back
- **Regression test:** tests/address.test.cjs, tests/e2e/address.e2e.mjs
- **Verified:** automated-tested
