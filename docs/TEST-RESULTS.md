# Test results

26 and 27 December 2026. Only checks that were really run are listed.

## Two-hour listening test and a false "offline", 29 December

**Two hours, iPhone 18 Pro simulator, `d901eac`: passed.** 120 counted minutes (145 in all), 532 readings, 139 songs: 0 repeats, 0 out of step, 0 stuck, largest gap 0.26 s. 57 readings were left out because the Mac was busy. The first hour was untouched; the second was full of seeks, skips, pauses and hiding. The app's log also held 30 different jumps back, all in the second hour: 23 were "previous" (to 0) and 7 carried the mark that a deliberate seek in a stream leaves (repeated three times to be sure). The test now knows its own seeks and fails on any other jump.

**Found on the way:** Safari kept saying "offline" while the server answered, and the app refused every song that was not saved. Fixed in `network.js`; the new check fails on `d901eac` and passes now.

**Also found:** a song you queued could be missing after a refresh, when Flow had lined up the same one (AH-B28). It showed as a rare failure of "refresh keeps queue". Fixed; the new check fails without the change.

**iPhone simulator with `network.js`:** 12 of 12 playback checks passed, before and after merging the new karaoke and search (`4fc61fb`). A planted jump makes the two-hour test fail at once.

**Still open (AH-B29):** on a slow processor the next song comes 0.3 to 0.5 s late on the desktop; about 0.04 s at full speed. GitHub's gapless check fails at random because of it. On `4fc61fb` the karaoke check "skipping with the phone locked" also failed once there; it passes 3 of 3 on the Mac.

**GitHub:** the playback checks now run one browser at a time on four machines, with the same limits. All of them passed on `9ab7b65`, plus karaoke and podcasts, which GitHub did not run before.

Real iPhone: physical device required.

## Sheet that could stay half open, 29 December

Found by hand on the iPhone 18 Pro simulator: touch Now Playing while it is still moving, slide sideways, let go, and it stayed part-way. Cause: a drawing still due from the finger kept the movement from starting again (`release` in `room.js`). The new check in "the sheet: …" fails on `2bb95d4` and passes with the fix. On the simulator the same gestures now end shut, pulling up from the scrub line opens the sheet without moving the song, and sideways scrubs. The 12 iPhone playback checks passed on `2bb95d4`. Real iPhone: physical device required.

## Everything combined, 29 December (`78de204`, live)

| Check | Result |
|---|---|
| Syntax, 57 unit suites, 75 screens, random histories, hostile names, karaoke | passed |
| Browser playback checks in three parallel parts, on `02f5421` | 6 failed on a Mac with a load above 200. 5 passed alone; the 6th expected main's ··· button and now looks in the drawer, where it passed |
| iPhone 17e simulator, 12 playback checks, on `cb8f4a5` | passed, no unwanted rewind |
| GitHub, on `78de204` | 2 failed: For you 14 px too wide with a wider font (real, fixed: the mix buttons wrap), and a check that gave a restarted page 0.6 s to start playing (now up to 5 s) |
| Two-hour listening test | not done: the Mac is too busy for the time to count |
| Real iPhone | physical device required |

## Automated

All suites of `tests/run.mjs` on the version that fixed AH-B15 and AH-B16: **all passed.** 66 scripts, 33 unit suites, 28 browser playback checks, hostile names on 59 screens, 75 screens (15 pages on 5 sizes).

The new checks were also run on the original app to prove that they can fail: damaged file, Reduce Motion, constant restyling and the injected script all fail there. Removing the escaping produces 23 injection failures.

## Redesign, 27 December (`abd50b2`, `8147946`)

| Check | Result |
|---|---|
| Browser checks, 72 | 71 passed in the combined run; the reorder check failed once on a loaded Mac and passed 3 of 3 alone |
| Random histories and hostile names | passed |
| Screen audit, 15 screens on 5 sizes | passed |
| Unit suites, 52 | passed |
| Six findings of an independent review | fixed: sheet stuck when the song changed under the finger, second finger, quick second tap, swipes with Reduce Motion, scrolled lyrics dragging the sheet, artist and album names losing signs. A new browser test fails on the old code |
| iPhone simulator check of the redesign | not checked yet |
| Real iPhone | not tested |

## iPhone simulator, iOS 27.2

Each test song carries its own time in its sound, so the check compares what is heard with what the clock shows.

| Run | Result |
|---|---|
| Original app, all 12 checks | **8 failed**; sound up to 80 s from the clock |
| iPhone 17e, `2521970` | 11 of 11 passed |
| iPhone 17e, `cd2ee71`, only the interrupted-download check | passed; the original skips to the next song |
| Same check, later run | **failed**: iOS only waited instead of reporting an ending (AH-B15) |
| All 12 checks, with AH-B15 and AH-B16 fixed | 12 passed. The run before it had 2 failures: a false alarm of the new seek path (fixed) and a check that assumed the song was not in memory (corrected) |
| Processor use of the media process afterwards, idle | original 134%, before AH-B16 217%, now 22% of a core |
| First soak, `05ad208` | 21 minutes clean, then one 2.3 s stall while the Mac was overloaded (AH-B14) |
| Second soak, `a245f10` | 16 minutes clean, stopped to test the newer version |
| Two-hour soak, `a0e69b0` | First 60 minutes untouched: clean. Then, with scripted interruptions, sound about 1.07 s behind the clock in 4 readings (AH-B14). Stopped at 69 minutes, **not passed** |
| Two-hour soak, `01a3675` | 88 minutes clean, half of them with interruptions. Then 7 short repeats and 1 late reading while the Mac was overloaded (load over 50). Stopped at about 100 minutes, **not passed** |
| Bare page, no Afterhours code, calmer Mac | exact for over an hour, then through 560 readings after seeks and pauses |
| Bare page, same check for repeats, overloaded Mac | short repeats of 0.45, 1.05 and 2.17 s in 10 minutes, so overload alone is enough to cause them |

Since `abd50b2` the soak counts only time when the Mac had room to play sound (`tests/lib/spare.cjs`). No clean two-hour run yet (AH-B14).

The measuring tool was corrected on 26 December: it took the click of a starting player for a repeat. `tests/heard.test.cjs` proves that it still catches real repeats from 0.3 s, and the original app still fails.

## Not tested

Everything under “Not covered” in [AUDIT.md](AUDIT.md). “Hidden” is simulated in the iPhone checks, because iOS stops the measuring tool in a page that is really in the background.

## Checklist for the real iPhone (AH-R02)

About ten minutes, plus listening. Look at Settings → Playback and storage → diagnostics → “Jumped back by itself” before and after.

- [ ] Play a song and seek to the middle at once: the sound follows within a few seconds and does not jump.
- [ ] Lock the phone for three songs. No gap longer than a second, no repeat.
- [ ] Skip and seek from the lock screen.
- [ ] Take a call or start Siri: the song continues where it stopped.
- [ ] Switch Bluetooth headphones off and on.
- [ ] Turn on Airplane Mode for 20 s in a new song: it waits and goes on.
- [ ] Turn on VoiceOver: every player button says what it does.
- [ ] Favourite a song on the phone: it appears on the Mac within about two minutes.
- [ ] Two hours locked over Bluetooth: no new entry in “Jumped back by itself”.
