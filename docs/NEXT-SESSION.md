# Next session

Updated 29 December 2026. Everything is on `main`: the playback fixes, the player and queue with one owner each, the phone redesign (`room.js`, `room.css`), waveforms, moments and A–B loops (`passages.js`), karaoke, Black Studio, Daily Radio, Music DNA, trending and podcasts. The Render importer runs `e9fcee2`; nothing it uses has changed since.

## State

- The owner approved commit, push and deploy at every checkpoint.
- AH-B14 is closed: a clean two-hour run on 29 December. The long test now also fails on any jump it did not make itself. Nothing tested on a real iPhone.
- `network.js` decides whether there is a connection. Never read `navigator.onLine` directly: Safari can be wrong.
- Branch `agent/claude/new-music`, on top of `387b369`: Trending, podcasts, albums as folder or zip (`outside.js`, `trending.js`, `podcasts.js`). Automated-tested; on an iPhone: physical device required.
- Branch `agent/claude/fifty-repos`, on top of it: the app and importer know 50 private song repos (`OVERFLOW` in `ops-lite/publisher.mjs`, `allowedRepos` in `vault.js`; a test keeps them equal). The importer opens only the repos that hold songs plus the next with room.
- **29 of the 50 repos exist** (`afterhours-stream` to `-27`, `afterhours-media`, `-2`). GitHub blocked repo creation twice on 27 December 2026, each time after 10; 5 on 29 December went through. Make `-28` to `-48` on later days, no more than 5 a day, private, with a README so `main` exists. The code works without them.
- Before songs go past `afterhours-stream-2`: give both GitHub tokens access to the new repos. The app and the importer are released, and `GITHUB_OVERFLOW_REPOS` is not set on Render. The new importer has read the vault and downloaded, but has not published a song yet: check the first one.
- `node scripts/vault-backup.mjs` copies every encrypted file to `~/Afterhours-Vault-Backup`; `--check` re-reads them all. R2 was considered and turned down by the owner: storage must stay free.

- Discovery (AH-R34): `taste-engine.js` is the one taste for the Discovery Radar and Trending. The Worker's `/v1/related` also returns `similar` artists from ListenBrainz; its popularity address has a bot check, so do not use it. Songs you own are ranked by `picks.js` (Home, mixes, DJ, part of Flow); before changing its weights, compare `AfterhoursPicks.replay()` before and after. Daily Radio, Journey, Foresight and Soundprint still rank in their own way (AH-R21).
- 2 January 2027: `stock.js` fetches Creative Commons songs every day (by default “5 or more”: `daily()` spreads what is left of the allowance, `AfterhoursVault.getUsage()`, over the month) from Jamendo (`/v1/free`, then `/v1/grab` with its own licence basis). They never go to Soulseek and use at most half of the monthly allowance. Songs from Soulseek come only when asked for.
- 2 January 2027: on a phone ☰ opens the whole left menu again (`quiet.js`, `quiet.css`), with More inside it. Automated-tested; physical device required for the feel of the swipe.
- 2 January 2027: Picked for you (`picked.js`) on New songs: ListenBrainz similar artists, Apple charts and catalogue, once a day on opening the page. Never downloads by itself. The stats worker's own `similar` list came back empty, so the page asks ListenBrainz directly.
- 2 January 2027: daily songs (`stock.js` `choose`) are sung only, in styles with a real share of the plays, styles take turns by that share, and skipping or finishing one teaches the next pick. Automated-tested; whether they please more is not known yet.
- 2 January 2027: New songs (`arrived.js`, More → New songs, or See all on Home's “New this week”) lists what came, by day, from the dates the importer writes into the catalogue. Automated-tested.
- 2 January 2027: songs can be renamed (··· → More options → Rename, `names.js`). The name lies over the song and is kept by its number in the synced document `song-names`. Code that asks “do I have this song?” must use `AfterhoursNames.faces()`, so that its own name still counts. Automated-tested.
- 30 December 2026: a song you own has “Get another” in search and “Get another version” in its menu (`findall.js`). Such a request carries `another: true`, and only its request number says it has arrived, never its name. Trending and its Home shelf have a download button for chart songs. Automated-tested; no real Soulseek download was made in the tests.
- 30 December 2026: “Search Soulseek” stands above every search, also for songs you own (`findall.js`). It asks the importer (`POST /v1/search`, `searchSoulseek` in `ops-render/pilot.mjs`) for the typed words; peers are counted, never named, and nothing is downloaded until you tap Get. It needs the importer from this commit or later. Automated-tested with mocks; no real Soulseek search was made in the tests.
- 31 December 2026: the hands (AH-R35). Now Playing on a phone is a rail of covers (`deck.js`), Library has a crate of albums and artists (`riffle.js`), settings are record spines and the sleep timer is a dial (`panel.js`); styles in `hands.css`. The crate is put away while the search box has the focus, so the list does not jump. Automated-tested (`tests/e2e/hands.e2e.mjs`); how it feels on an iPhone: physical device required. Two older faults were fixed with it: the playing position pulled the scrubber's thumb from under the finger, and Undo in Up next could bring a cleared queue back in another order when Flow had picked one of its songs.

- 31 December 2026: every audio format on Soulseek is listed and can be downloaded, without a MusicBrainz recording (`POST /v1/grab`), and the Internet Archive is the second source (`ops-render/archive.mjs`). The app works with an older importer, but both need the importer from this commit. Automated-tested with real audio files and a mocked network; the Archive was also searched live.
- 31 December 2026: Audius is a source too, beside the Internet Archive, and Jamendo once `JAMENDO_CLIENT_ID` is set on Render (`ops-render/open.mjs`, `sources.mjs`). Automated-tested; files from both were also fetched live, on the Mac. The importer needs this commit; the app works with an older one.
- 31 December 2026: a song from an open source plays at once from there (`stream`) while the importer stores it. `outside.js` buffers up to four likely songs (`ready`); a buffered element replaces the playing one (`adopt`). Storing a 26 MB FLAC on Render took 72 s on 31 December: 15 to download, 8 to check, 49 to publish. Publishing now sends three pieces at a time (`inOrder`, `tests/publish-speed.test.mjs`): 40 s to 15 s against a stand-in for GitHub.
- 1 January 2027: search knows when the typed words name an artist, also begun or slightly misspelled (`artistOf` in `findall.js`): the artist stands first, with up to 200 songs and their albums. When Soulseek has nothing for the name, a button leads there. “AI artists” lists six acts the press reported as made with AI (`AI_ACTS`); the list is kept by hand. Automated-tested.
- 1 January 2027: Drive (`drive.js`) opens on pep talks: say how you feel and a talk starts, as sound (43 official podcast shows by Apple number, listed in docs/PEP-TALKS.md; Settings → This device → Motivation turns all of it off, asked at most twice a day; LibriVox chapters when they have not answered) or as video (`drive-talks.js`). Pep videos (`pep-feed.js`, over 700 in `pep-videos.js`) plays YouTube's own player (youtube-nocookie.com, the only address `frame-src` allows) by messages, without any of its script here; a phone that refuses sound gets YouTube's own play button once. Sound on a real iPhone: physical device required. Pep radio (`drive-radio.js`) plays a talk, two of your songs, a talk, and so on; whether an iPhone with a locked screen goes from one to the other by itself: physical device required. Also over 200 motivational lines by mood, missions that fit your own songs to a goal and a time, a walk-out with words on the beat, a jar of wins and sealed letters (kept in this browser only, not synced), and 76 TED talks and live performances from the Internet Archive with a search in that collection only. Other Archive uploads are left out on purpose: wrong licences and adult material. No streaks, as decided in IDEAS. Automated-tested (`tests/e2e/drive.e2e.mjs`); on an iPhone: physical device required.
- 2 January 2027: music videos on the cover in Now Playing (`song-video.js`), from Apple’s public catalogue: silent, 30 seconds, repeated. Automated-tested with a stand-in; that the sound goes on beside the silent video on a real iPhone: physical device required.
- 2 January 2027: the same video full screen in the visuals (“Video” in `void.js`, its own saved choice, apart from the cover's switch and the scenes). On a wide screen the scene under it is not drawn. Automated-tested with a stand-in; on a real iPhone: physical device required.
- 2 January 2027: the full music video (`full-video.js`) behind a YouTube icon on the cover and in the visuals; Apple’s clip stays the default. YouTube refuses music videos on a page opened at `127.0.0.1` (error 150); use `localhost` to try them. In a small test the free lookups knew 7 of 12 songs, and none of the newer Punjabi ones; a pasted link covers the rest. Ads are YouTube’s and must not be blocked. Automated-tested with stand-ins; that sound starts by itself on a real iPhone: physical device required.
- 2 January 2027: Search finds a song by a line of its lyrics (“By lyrics”, `findall.js`). Lyrics on this device are searched from two words on (`AfterhoursLyrics.search`); from four words on the importer is asked (`POST /v1/lyrics`, `ops-render/lyrics.mjs`), so it needs the importer from this commit or later. An older one leaves that part out. Automated-tested with mocks.
- 2 January 2027: Flow (`flow-door.js`, `flow/`, docs/FLOW.md): a full-screen feed of Drive's videos, 22 LeetCode problems and 34 system-design lessons, with reviews, progress and your own sources. `audio-focus.js` decides who has the sound; Drive's videos use it too. Automated-tested with stand-ins for YouTube and the Internet Archive; sound hand-over, AirPods, Watch and lock screen on a real iPhone: physical device required.
- 2 January 2027: one swipe for both video feeds (`reel.js`, `tests/reel.test.cjs`, suite `reel`). Measured with real touches: over the YouTube player 1 of 7 flicks worked in Flow, and of five quick flicks 3 counted in both feeds; now all do. Fingers go through Flow's YouTube player to the feed; More → “Use YouTube’s own buttons” gives them back. Automated-tested and simulator-tested (iOS 27.2 Safari, real YouTube); how it feels at 120 Hz: physical device required.
- 2 January 2027: AH-B29 done: on computers the next song is opened early and waits at its first moment (speed 0) until the old one ends (`hold` in `playback.js`). If GitHub’s gapless check still fails at random, reopen it.
- 2 January 2027: a song you get from a search is heard before it is stored (`hold` in `findall.js`, `held` and `/v1/keep` in `ops-render/server.mjs`): it waits at the importer, plays from there, and “Keep it” stores it; “Wrong song” deletes it and the next Get skips that copy. Such songs no longer go through MusicBrainz; that way stays for importers without `/v1/grab`, and for Trending. It needs the importer from this commit: an older one stores at once, as before. Automated-tested with a stand-in; starting by itself on a real iPhone: physical device required.
- 2 January 2027: every screen has an address (`address.js`, `#/library`), so the browser's Back moves between screens; views reach it through `onRender` in `connect.js`. `scripts/stamp.mjs` also lists every script in the head (`<!--preload-->`), because Chrome stops looking ahead for scripts behind a `<meta>` security policy: a first visit took 13 to 20 s, now about 1 s. Automated-tested (`tests/e2e/address.e2e.mjs`).

## Next

1. The best open ideas in [IDEAS.md](IDEAS.md); AH-R09 smaller, faster start.

## Waiting for the owner

- Ten minutes with a real iPhone: the checklist in [TEST-RESULTS.md](TEST-RESULTS.md).
- Safari on the Mac for a few minutes, for AH-R03.
- Access for both GitHub tokens to the new repos.

## Resume

```sh
git status && git log --oneline -5
node tests/run.mjs
```

## Remember

- Never trust the iPhone's clock after a seek in a streamed FLAC. Seeks go to the copy in memory and must never reach the stream: Apple's parser then keeps a core busy for ever.
- iPhone checks need a new port each run; `scripts/iphone.sh` takes care of it.
- Keep the Mac quiet during a soak: overload causes false alarms.
