# Audit

26 December 2026, starting from `755cf87`. Every fault with its cause and test is in [BUG-TRACKER.md](BUG-TRACKER.md). This page is the judgement.

**Verdict:** a very capable player that had a serious fault on its main device. Seeking on iPhone made the clock and the sound disagree, and the app then acted on the wrong clock. That is fixed in the simulator. It is **not production-proven** until it has run on a real iPhone (AH-R02).

| Area | State | Main points |
|---|---|---|
| Playback | Was poor, now good in the simulator | Rewinds, skipped songs on a weak connection and lost streams fixed. A seek in a song that is not downloaded yet still waits for the whole song (AH-R05). |
| Data safety | Was weak, now good | Favourites and playlists existed in one browser only. They now sync encrypted. Not yet tested against the live service. |
| Performance | Good | Library playing: 76% to 14% of a core. Start on a slow processor is still heavy: 65 scripts (AH-R09). |
| Interface | Good | Phone layout faults fixed on five sizes. Too many entry points for the same thing. |
| Accessibility | Fair | Names added, text follows the phone's size. VoiceOver not run (AH-R30). |
| Architecture | Fair | Shared globals and wrapped functions; workable, fragile. |
| Backend | Good | Constant-time token check, input limits, prepared statements, confirmed deletes. |
| Security | Fair | See below. |

## Security

- **Vault protection rests on the passphrase.** The sealed access token is part of the public site, as designed. PBKDF2 with 600,000 rounds slows guessing but does not stop it for a short passphrase. Use at least five random words; Settings now warns about a weak one (AH-R20).
- A content security policy now blocks injected scripts. `connect-src` still allows any https address, because the sync address comes from the encrypted library.
- Hostile titles were tried on 59 screens: the existing escaping held.
- No secret was found in the current files. The git history was not searched.
- All devices share one sync key, so any device can delete another's history if it knows its id.

## Not covered

Real iPhone, real lock screen, calls, Bluetooth and AirPlay; installed (home-screen) mode; older iOS versions (none installed here); Safari on Mac; VoiceOver; 96 kHz FLAC on iPhone; the live Worker and importer.
