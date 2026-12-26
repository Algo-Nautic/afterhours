# Test results

26 December 2026. Only checks that were really run are listed.

## Automated

`node tests/run.mjs` on `a245f10`: **all passed.** 66 scripts, 31 unit suites, 26 browser playback checks, hostile names on 59 screens, 75 screens (15 pages on 5 sizes).

The new checks were also run on the original app to prove that they can fail: damaged file, Reduce Motion, constant restyling and the injected script all fail there. Removing the escaping produces 23 injection failures.

## iPhone simulator, iOS 27.2

Each test song carries its own time in its sound, so the check compares what is heard with what the clock shows.

| Run | Result |
|---|---|
| Original app | **5 of 7 failed**; sound up to 46 s from the clock |
| iPhone 17e, `2521970` | 11 of 11 passed |
| iPhone 17e, `cd2ee71`, only the interrupted-download check | passed; the original skips to the next song |
| All 12 checks on the current version | **not run yet** |
| First soak, `05ad208` | 21 minutes clean, then one 2.3 s stall while the Mac was overloaded (AH-B14) |
| Two-hour soak, `a245f10` | **running, no result yet** |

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
