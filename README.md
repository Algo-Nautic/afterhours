# Afterhours

**Jai's personal listening room** — an installable, mobile-first web music player with encrypted private cloud streaming, built with HTML, CSS and vanilla JavaScript.

[Open Afterhours](https://algo-nautic.github.io/afterhours/)

## What you can do

- Browse, search and filter the requested catalogue into available, FLAC-only and unavailable tracks, with live counts.
- Stream original lossless files when supported or verified 320 kbps MP3 streaming copies, using bounded encrypted audio segments and a compatibility playback fallback. The player shows a live “Loading 1.2 s” counter while a song starts, then “Loaded in X s” (measured from pressing play to audio).
- Play, pause, seek, skip, shuffle, repeat, favorite and queue songs. Import playlists and matching authorized LRC files for synchronized lyrics, with automatic lyrics lookup for everything else (LRCLIB, verified by duration, cached on device).
- Swipe through Flow (More → Find music → Flow): pep talks, LeetCode problems that never give the answer away, and system-design simulations, silent beside your music until you want the sound. See [docs/FLOW.md](docs/FLOW.md).
- On mobile, use a thumb-friendly navigation bar, a playlist drawer, live rotating playback artwork and an expanded full-screen player. Supported browsers can expose lock-screen media controls.
- Open **Mixes** to create local smart sessions: Fresh finds prioritizes unplayed tracks, Heavy rotation favors liked/most-played tracks, Lost in the stacks prioritizes least-recently-played tracks, and Wild card randomly selects tracks. Choose 8, 16 or 24 songs, reroll, play, queue or save the result as a playlist.
- The Listening Journal synchronizes encrypted listening minutes, track starts, unique songs and daily activity between devices using a private Cloudflare Worker + D1 database. A seven-day rhythm chart, interactive artist constellation and personalized recommendations use the combined history. Artist Radio queues related artists and tracks from shared playlists. Recommendations run on-device using your synced listening history, completion/skip signals, artist affinity, and verified public genre/songwriter credits. The app does not send private listening history to external recommendation services.
- Listen events include start time, audible listening duration, completion/early skip, pauses, source format and actual measured startup time; an encrypted event archive retains them for future analytics. Time Capsule shows recent plays across devices and Learning Signals summarize completed vs skipped sessions, typical startup speed and peak listening window. Beyond your Library searches MusicBrainz public recording and songwriting credits; only a user-authorized, exact recording request can be imported. The expanded mobile player includes a sleep timer (15, 30, 45, 60 minutes, or end of track). It pauses playback on expiry; mobile operating systems may suspend background tabs and delay timer events.

### Sonic intelligence and immersive modes

Open the ✦ orb (or the **Intelligence** section in the sidebar) for:

- **Ask Oracle** (⌘K / Ctrl+K or `/`): fuzzy search across tracks, artists and playlists, app commands (prefix `>`), and local natural-language vibes such as "chill late night 30 min" or "120 bpm hype". Oracle shows how it read the request, then builds a queue with **Flow** ordering (harmonic Camelot neighbours, tempo proximity and an energy arc). Its "For right now" suggestions come from time of day and your own listening pattern. "New arrivals" surfaces tracks that recently landed from the private library pipeline. "Find more by <artist>" opens the existing discovery screen, where each exact recording still needs your explicit authorization; Oracle never requests downloads itself.
- **Sonic DNA**: on-device analysis of tempo, key/mode (Camelot), energy, brightness and danceability. Demo/local files are analysed in idle time; streamed tracks are analysed live while they play. Values appear only after real analysis; unanalysed tracks show "—". Results stay in this browser's local storage and are never uploaded.
- **The Void** (`V`): fullscreen audio-reactive WebGL scenes with kinetic synced lyrics. Swipe up or down, use ↑ / ↓ or tap a dot to switch between Nebula, Warp Tunnel, Liquid Chrome, Kaleido, Sunfall, Silk, Event Horizon, Night Train, Tidepool and Vinyl Bloom. Your choice is saved on this device. It shows the current and next lyric line; tap either (or ❝ / `Y`) to see all lyrics.
- **Sonic Galaxy** (`G`): the library as a 3D star map positioned by sound, artist or listening time, with the queue drawn as a flight path and new arrivals blooming in as the library grows.
- **Ambient colour**: the interface accent, glow and beat pulse follow the playing track.

Live audio analysis routes playback through Web Audio. On iPhone this can stop audio when the screen locks, so it is off by default there (Settings → Live audio analysis); visuals then follow analysed tempo instead of the live signal.

### Living player (round 3)

- **Living sleeves:** every cover is generative art drawn from the track's measured sound. Key sets the hue family, minor/major sets cool/warm, tempo sets rhythm density, and energy sets contrast. Tracks not yet analysed show a quiet graphite sleeve and never fake traits.
- **Living stage:** Now Playing has an audio-reactive ink-flow backdrop tinted by the track's key, kinetic synced lyrics, and track-change transitions. Settings → Living player switches between Vivid (default) and Calm. It is automatically Calm with reduced motion or data saver.
- **Soundprint:** learns privately which tempo/energy/key moves you finish versus skip by time of day and session flow, and feeds Oracle vibes, Flow, smart shuffle and Radar. It stays silent until there is enough real evidence.
- **Fast search:** library search matches words in any order across title, artist and album (accents ignored), best match first. Catalogue answers are cached on the device for 3 days, and songs from earlier answers show instantly while a new search loads.
- **Add music you own:** Add music (or drop files anywhere) takes FLAC, ALAC, WAV, AIFF, MP3 and AAC files you bought or ripped. Tags are read on the device and can be edited, then each file goes to your own importer, which checks it and stores it encrypted in the private vault. Imports appear in the "My imports" playlist and never start a download.
- **Search by lyrics:** type a line you remember. Songs you own whose lyrics are on this device show at once, then any other song with those words, each with the line that matched.
- **Search → Soulseek:** searching for a song you do not have shows ranked MusicBrainz matches. "Get" asks for explicit authorization for that exact recording before the private pipeline acquires it.
- **Lyrics page:** tap any lyric (Now Playing or over the artwork) to open the scrollable page. The current line fills word by word, karaoke-style; word timing is spread across the line's synced time.
- **Request tracker:** saving a request opens a tracking page (also ✦ → Requests, or tap the Incoming pill) with a live stepper, time since requested, real counts-only pipeline status and every arrival with how long it took. When a song lands you get a banner and, if allowed, a system notification.
- **Pocket controls (`pocket.js`):** the iPhone lock screen, Control Center, AirPods and CarPlay show ⏮ ⏭ track buttons instead of ±10 s. Swipe the mini player (← next, → previous, ↑ Now Playing), hold ▶ to talk, double-tap the cover to love, hold the cover and spin it to scratch-seek. Gesture Deck is a full-screen eyes-free pad. Voice control handles next/previous/play X/skip 30 seconds/what's playing and hands everything else to Ask. Opt-in motion features: flip face-down to pause, shake to shuffle, and Tempo Sync, which queues the next track whose measured BPM matches your step cadence. Tracks over 10 minutes resume where you stopped. ✦ → Pocket controls has the toggles.
- **All features:** the ⓘ Features button in the top bar (also ✦ → All features) lists everything Afterhours can do, searchable, with Open buttons.

## Install on iPhone

1. Open the site in Safari and unlock the library. If prompted, use your vault passphrase and a fine-grained, read-only GitHub token with **Contents: Read-only** to both designated private media repositories.
2. In Safari, tap **Share → Add to Home Screen**. Open the new Afterhours icon for a standalone app-like experience.
3. Select **Remember this device** if desired. Remembering stores credentials encrypted on this browser/device; it does not sync them between devices. Never share the token or passphrase.
4. If the site shows partial library access, ensure your token includes both private media repositories, then tap **Check again** or refresh.

The app needs internet access for private cloud audio. Listening stats continue locally when the sync server is unavailable and retry later. It is not an offline music subscription and does not store the entire audio catalogue on your device.

## Storage and security

This **public** repository contains frontend code, app icons and original instrumental demo audio only. Do not commit private recordings, lyrics, passphrases, access tokens, or decrypted personal manifests here.

The private media repositories hold AES-GCM authenticated encrypted audio parts and an encrypted vault index. The browsing device retrieves them using the read-only token and decrypts them locally. A passphrase is used with PBKDF2-SHA256 to derive the key; choose a strong unique passphrase. The current library uses a combined encrypted index to route each segment to its designated private repository. A separate encrypted configuration distributes a random scoped stats-sync key to authorized devices, and all listening snapshots are encrypted client-side before being written to D1. The Worker accepts only its scoped bearer credential, not the GitHub token or vault passphrase. The database stores per-device encrypted snapshots with monotonic revisions, avoiding double-counting when multiple devices sync. GitHub Pages hosts the app, not the private music. Never use write or broad account-level token permissions for playback.

GitHub storage and bandwidth are subject to its policies and limits. Free hosting is not guaranteed forever. Keep account recovery and any legally required backup in a safe place. If you choose to delete original FLACs after uploading only their MP3 derivatives, the original lossless quality cannot be recovered from those derivatives.

## Local development

```sh
python3 -m http.server 8766 --bind 127.0.0.1
```

Open `http://127.0.0.1:8766/` from the repository root. The public demo uses original instrumental audio; personal cloud content requires valid access. Check syntax with `node --check app.js`, `node --check mobile.js`, `node --check studio.js`, `node --check vault.js`, and each intelligence module (`hub.js`, `sonic.js`, `ambient.js`, `oracle.js`, `void.js`, `galaxy.js`). Test the app in desktop and phone-sized browser viewports, particularly search, queue, lyrics, mix playback, sleep timer and remembered access. GitHub Pages automatically deploys changes pushed to `main`.

### Instrument release (Phase 1 of [ROADMAP-2028.md](ROADMAP-2028.md))

All on-device, all reversible, all in the ✦ orb:

- **Brain ✦** (⌘I / Ctrl+I, the ✦ Brain chip, or “Ask Brain” in ⌘J): an AI music companion through the owner's OpenAI-compatible LLM gateway (`llm-gateway.brain-store.workers.dev`). It sees the playable catalog (with measured energy/bpm/mood), what is playing, Up Next and recorded plays; it can play, queue (with undo), build playlists, explain songs, read your taste and suggest real recordings to find. Suggestions open Search → Get, so nothing is acquired without per-recording authorization. Replies are labelled as AI and never rewrite metadata. Connect with a gateway **client token** (`lgw_…`). With Brain connected, the **DJ** reads requests and typed steers (“darker”, “90s only”) into measured targets, **Oracle** (⌘K) gets a ✦ Brain row, and the Brain chat can start a DJ session; the local engines still pick only measured library tracks.
- **Encrypted keychain** (`keychain.js`): the Brain token/model and Render importer key are pasted once. They are encrypted on the device (AES-256-GCM) with a key derived from the stats-sync secret inside the passphrase-locked vault, stored as one opaque row in the stats Worker's existing `/v1/state` table, and restored on every device where the library is unlocked. Newest change wins; “Forget” clears everywhere, a rejected token only locally.
- **Ask Afterhours** (⌘J / Ctrl+J): command palette for tracks, artists, every module and plain-language intents — "more like this", "calmer", "faster", "sleep in 20", "what did I play last night", "top artists this month", "dj <request>". History answers come only from recorded plays; vibe requests hand off to Oracle (⌘K).
- **Vibe Pad**: draw a line across measured energy × brightness-weighted valence; the queue follows it (harmonic steps, artist spacing). Presets, 8/15/25 tracks, append or replace, undo.
- **Video in the visuals**: the **Video** button in The Void shows the song’s music video full screen instead of a scene, with the lyrics and controls over it. The whole picture is seen, and the rest of the screen glows with it. Silent and repeated, 30 seconds, from Apple. Without a video of the song itself, another by its artist plays and is named; without that, the scene. Your choice is remembered; picking a scene leaves it.
- **Full video**: the YouTube icon on the cover and in The Void opens the whole music video in YouTube’s own player, with its sound and its ads. Your song waits and goes on after. When none is found, or it is the wrong one, paste a YouTube link once and the song keeps it.
- **Lucid**: four WebGL scenes not in The Void — Aurora, Synth grid, Crystal, Ink — driven by bass/mid/treble and beat, coloured by the track.
- **Lyric Lens**: lyrics-first kinetic mode (Fly, Typewriter, Gravity) with a line-marker scrubber.
- **Karaoke** removes vocals for singing along with timed lyrics. On phones, tap Karaoke opposite Vinyl in Now Playing, or use Tools → Karaoke. On iPhone and iPad, a 24 kHz stereo filter processes only the current song. Some vocals may remain. Songs over 12 minutes or 48 MiB play unchanged on these devices. On other supported devices, a trained network (UVR-MDX-NET Inst HQ 4) runs on the device's graphics chip through WebGPU; about 37 MB is downloaded the first time and kept. The part you are listening to is done first, and the next song is made ready ahead. Nothing is uploaded. A Singer slider brings the voice back as a guide. Browsers without WebGPU get a basic filter, which says so: it only turns down what is mixed into the middle (`karaoke.js`, `karaoke-model.js`, `karaoke-dsp.js`, `karaoke/`).
- **FX Rack**: slowed + reverb, nightcore, 8D orbit, lo-fi tape, bass boost, underwater, concert hall and radio; rotary knobs for speed, reverb, room, tone, bass, orbit, drive and tape. Speed works everywhere; other effects need live audio (Web Audio), which can stop iPhone background playback.
- **Foresight**: predicted finish chance for every Up Next track (Soundprint context model + that track's own history), "Tune up queue" with confirm-first swaps and undo, inline risk dots in the queue, and opt-in Auto-Level from measured loudness.
- **Taste DNA**: rotating helix of your most-played tracks with honest stats (finish rate, peak hour, night-owl index, home key, coverage) and a locally generated 1080×1920 poster.
- **Time Warp**: fly through a tunnel of every recorded play — depth is time, angle is hour of day — and replay any star. Shows a labelled preview until there are enough plays.

## Project structure

| File | Responsibility |
| --- | --- |
| `index.html`, `app.js` | Application shell, library, playback, playlists, queue and lyrics |
| `mobile.css`, `mobile.js` | Mobile navigation, Now Playing, safe areas and supported media controls |
| `studio.css`, `studio.js` | Orbit, smart mixes, graph, recommendations, artist radio, journal and sleep timer |
| `stats.js`, `stats-worker/` | Client-side encrypted journal snapshots, durable playback events, authenticated Worker, D1 schema and rate-limited metadata cache |
| `discovery.js` | Public metadata discovery, writer credit exploration and explicitly authorized import requests |
| `vault.js`, `vault-stream-sw.js` | Authenticated encrypted media retrieval, bounded range streaming and fallback |
| `device-vault.js` | Device-local encrypted remembered access |
| `people.js`, `stats-worker/people.js` | One passphrase per person: shared library and importer, separate taste, history, favourites, playlists and sync. Managed in Settings > Library > People; its Worker needs its own D1 database bound as `DB` |
| `manifest.webmanifest`, `icon-*.png` | Standalone home-screen app metadata |
| `hub.js` | Shared ✦ launcher and overlay coordination for intelligence modules |
| `sonic.js`, `ambient.js` | On-device audio analysis (tempo, key, energy), live signal API, music-reactive theming |
| `oracle.js` | Command palette, natural-language vibes, Flow queue ordering, smart shuffle, new arrivals and discovery hand-off |
| `void.js` | Fullscreen WebGL visualizer and kinetic lyrics (next-line preview, tap a line to jump, ❝ / Y opens a scrollable list of all lines) |
| `lyrics.js` | Automatic lyrics (on by default, switch in Settings), the full-screen Lyrics page (❝ Lyrics tab in the top bar), and an Aa toggle that shows Hindi/Punjabi/other Indian-script lyrics in Hinglish-style English letters (on device): verified LRCLIB match (title, primary artist, duration ±3 s), device-local cache, "Wrong lyrics?" and paste-your-own |
| `galaxy.js` | 3D sonic map of the library |
| `drive.js`, `drive-lines.js`, `drive-talks.js`, `pep-feed.js`, `pep-videos.js`, `drive-radio.js`, `drive-watch.js`, `drive-videos.js` | Motivation videos one swipe apart (YouTube's own player, loaded only when opened), pep talks as sound or video by how you feel, Pep radio (talks and your own songs in turn), lines for the moment, missions (your songs fitted to a goal and a time), the walk-out, wins and letters to yourself, and videos from TED's collection on the Internet Archive |
| `reel.js` | The swipe of both video feeds (Pep videos and Flow): follows the finger, leaves at its speed, can be caught mid-way |
| `audio-focus.js` | One owner of the sound: a talk or lesson pauses the music and gives it back, unless you paused it yourself |
| `flow-door.js`, `flow/` | Flow: a full-screen feed of pep talks, LeetCode patterns and system design with simulations, questions, reviews and progress ([docs/FLOW.md](docs/FLOW.md)); loaded on first use |
| `picks.js` | The chance that you let a song play to the end, from your own plays: sound, tags, artist, hour and the song itself. Ranks Home, the mixes and DJ, and feeds Flow ∞; `replay()` measures it |
| `stock.js` | “Fresh songs for you”: a few Creative Commons songs a day in your styles (by default 5 or more, spread over what is left of the month's allowance), fetched from Jamendo by the importer while you listen |
| `taste-engine.js` | What you like, from finishes, skips, hearts, More/Less/Hide and recency (pure functions); ranks the Discovery Radar and Trending |
| `sound.js`, `radar.js`, `acquire.js` | Your Sound taste profile, Discovery Radar, and search-to-request (MusicBrainz matches → explicit authorization → private pipeline) with an Incoming tray |
| `soundprint.js` | Private context model of the sound you finish vs skip (hour, session momentum), with plain-language reasons; real-data sound glyphs on library rows |
| `sleeves.js`, `stage.js` | Living sleeves (generative cover art drawn from each track's measured sound; plain provisional sleeves until analysed) and the living Now Playing stage (Vivid/Calm) |
| `graph.js`, `journey.js` | Personal music graph with provenance on every edge (Connections); Journey engine (learned transitions, pins, shape) in Up next |
| `playback.js`, `prefetch.js`, `diag.js` | Playback service (gapless, crossfade, availability, measurements), the single prefetch queue, and playback settings, offline songs and diagnostics. See [ARCHITECTURE.md](ARCHITECTURE.md) and [PERFORMANCE.md](PERFORMANCE.md) |
| `dj.js`, `perf.js` | Personal DJ sessions with steering and confidence labels; playback health (P50/P90 startup) |
| `taste.js`, `library-audit.js`, `memory2.js` | Taste undo history and recommendation quality; library health audit and upgrade suggestions; Memory 2.0 capsules, YTD, replay and export (extensions over ChatGPT's APIs) |
| `continuity.js`, `yearbook.js`, `PRIVACY.md` | Opt-in encrypted cross-device resume; yearly replay, backup/restore and deletion controls; privacy audit |
| `stats-worker/pipeline-publisher.mjs` | Read-only, counts-only, encrypted pipeline status publisher for the owner's pipeline host |
| `keychain.js` | Encrypted cross-device keychain for app keys (pure merge helpers exported for `tests/keychain.test.cjs`) |
| `brain.js` | Brain ✦ LLM companion: gateway client (SSE), catalog/context builder, action validation (pure helpers exported for `tests/brain.test.cjs`) |
| `ask.js`, `vibepad.js`, `foresight.js`, `dna.js` | Ask palette (⌘J), Vibe Pad path planner, Foresight skip-risk + Auto-Level, Taste DNA helix/poster (pure functions exported for tests) |
| `flow.js`, `flow.css` | Flow ∞ (Claude-owned): next-song doors in Up next (Stay in it · Lift/Ease · Story thread · Rediscover · Wild card) scored from measured sound, lyric themes/shared words (LRCLIB, same opt-in as lyrics; only derived themes/keywords are cached), ✦ Brain vibe reads, tags/writers/year, history transitions and a typed thought; flow river, “What’s next?” card 30 s before the end, learns from choices. Auto-queues one pick only when the queue is empty. API: `AfterhoursFlow.doors()/plan()/choose(i)/ask()/state()` |
| `lucid.js`, `lens.js`, `warp.js`, `fx.js` | Lucid shader scenes, Lyric Lens, Time Warp history tunnel, FX Rack (inserts into `AfterhoursSonic.setInsert`) |
| `karaoke.js`, `karaoke-model.js`, `karaoke-dsp.js`, `karaoke/` | Vocal removal: the network in a worker, moved to with `AfterhoursPlayback.swap` (`AfterhoursBackground.use` on iPhone) and at song start with `AfterhoursKaraoke.ready`; the basic filter through `AfterhoursSonic.setVocal`. Origin and licences: [karaoke/README.md](karaoke/README.md) |
| `arrived.js` | New songs: a shelf of covers for each day on which songs came |
| `trending.js`, `ops-render/charts.mjs` | Trending, and Famous now on Home: the most played songs here and in the US that you do not have, mostly in your styles |
| `picked.js` | Picked for you, on New songs: similar artists, recent hits and more by your favourites, as previews; you choose what to download |
| `names.js` | Rename: your own title and artist for a song, synced and reversible; the stored song is unchanged |
| `import.js` | Add music you own: reads ID3/FLAC/MP4 tags on the device, uploads to `/v1/owned` on the importer, skips files already in the vault |
| `inhale.js` | Paste a YouTube link (⌘V, search box, Requests page or `?inhale=`) → the browser reads its public title (YouTube oEmbed) → ranked exact MusicBrainz matches via `AfterhoursAcquire.find` → Get opens the usual authorization dialog and the request downloads from Soulseek. No audio comes from YouTube. |
| `song-video.js` | The song’s music video on the cover in Now Playing: a silent, repeated 30-second clip from Apple’s public catalogue, the same recording first, else another version by the same artist; loaded after the song has started and only while the cover is visible. The **Video** switch on the cover turns it off |
| `full-video.js` | The whole music video behind the YouTube icon: found through TheAudioDB and Wikidata (no key), played in YouTube’s own player; the song waits meanwhile (`audio-focus.js`) |
| `tracker.js` | Request tracker page, arrival notifications, player load timer (`afterhours:loadstart/loaded/loadfail` events from app.js) and the All features page |
| `vault-index.json`, demo files | Public original demo library, not the personal cloud index |

## Private library maintenance (separate local workspace)

The acquisition tracker records requested recordings, exact recording checks, incomplete/failed matches, audio quality and upload state. The cloud synchronizer prepares private encrypted streaming derivatives and confirms the remote commit before reporting an uploaded song. The cleanup worker can remove local source copies only after verifying the remote manifest, remote encrypted blob hashes and sizes, and the decrypted audio checksum; it records removals in a local ledger. The current policy is FLAC-first: uploaded FLAC originals retain their source bytes, and cleanup only removes local source files when the cloud contains byte-identical audio. Earlier compact copies remain playable, but cannot be converted back to FLAC; genuine lossless upgrades require acquiring the original again. Never enable destructive cleanup for other libraries without the owner's explicit approval. Private local worker configuration, credentials, audit logs, source audio and encrypted media repositories do not belong in this public frontend repository.

If the cloud upload is paused, local source files must be retained. If a recording's artist, album, version, duration or audio integrity cannot be matched, it remains unavailable until verified. Streaming quality depends on source codec, browser and hardware.

### Statistics database

The deployed Worker uses the D1 schema in `stats-worker/schema.sql`. To set up another authorized deployment, copy `stats-worker/wrangler.example.jsonc` to a local Wrangler configuration, create and bind a D1 database, execute the schema, deploy the Worker, and use a scoped secret via `wrangler secret put STATS_BEARER`. Distribute the matching random client key only through the encrypted private library index. Never commit the key, bearer secret or private configuration. Cloudflare D1 has a free tier with usage limits; the app retains local statistics if a daily quota or network limit is reached.

### Discovery and quality

New discovery requests require a specific recording, credited artist, selected release, duration and explicit owner confirmation that the recording may be downloaded from Soulseek peers and stored/streamed privately. A local watcher reads the encrypted request queue, deduplicates against the collection and appends only approved requests; the acquisition worker picks them up without exposing private data. Public metadata is looked up using MusicBrainz only, with an application-level rate limit and caching. MusicBrainz work credits distinguish composer, lyricist and writer where documented; missing credits remain unknown. Its metadata is not a recording license or proof that a peer is authorized. Listening statistics and private playlists are never sent to MusicBrainz.

An independent limited FLAC upgrade pass can replace earlier compressed versions when a genuinely matched FLAC becomes available. Existing playable versions remain until verified lossless replacements are published; the cleanup process never deletes a source whose cloud copy differs byte-for-byte. If storage approaches the safety cap, the original is retained locally rather than silently downgraded.

## Project documents

[Next session](docs/NEXT-SESSION.md) · [architecture](docs/ARCHITECTURE.md) · [features](docs/FEATURE-INVENTORY.md) · [audit](docs/AUDIT.md) · [bugs](docs/BUG-TRACKER.md) · [24-month roadmap](docs/ROADMAP-24-MONTHS.md) · [test results](docs/TEST-RESULTS.md) · [performance](docs/PERFORMANCE-BASELINE.md)

The side menu lists only the playlists you star (☆ on the Playlists page or on a playlist). Stars are kept on each device.

Favourites and playlists are kept in step between your devices, end-to-end encrypted, once the library is unlocked. Settings shows when they were last saved.

## Working with multiple coding agents

Use the [parallel-development guide](CONTRIBUTING.md) and [shared agent instructions](AGENTS.md). Each agent owns its own branch and checkout; integrate tested changes into production main without overwriting another agent's work. Claude Code also loads [CLAUDE.md](CLAUDE.md).

## Local import control dashboard

For the owner's existing private Mac workspace, start the read-only dashboard from the frontend checkout:

```sh
python3 ops-dashboard/server.py --workspace /path/to/existing/afterhours/workspace --port 8767
```

Open `http://127.0.0.1:8767/`. It refreshes acquisition/upgrade state every five seconds and independently checks published remote-tracking catalogue entries and encrypted chunk sizes about every 20 seconds. It distinguishes verified cloud tracks, local upgrades, pending transfers and exhausted exact-match searches. It listens only on loopback, serves a curated response (no peer identities, credentials, paths, or raw logs), and does not modify the private pipeline. This source is public; the live dashboard and its personal data are **not** published to GitHub Pages.

### Adaptive intelligence

The Mixes screen includes on-device adaptive sessions: Balanced combines repeat behavior, completion/skip patterns, verified writer and genre affinity, and listening-time context; Explore favors unplayed tracks; Rediscover favors familiar recordings not heard recently. The session avoids duplicates, gives skips a negative weight, reduces same-artist repetition, and shows an explanation for each previewed recommendation. The taste profile displays listening streak, artists heard, and the top verified genre and songwriter where evidence exists. No unverified mood/tempo or writer metadata is invented, and no listening history is transmitted externally. Run `node tests/intelligence.test.cjs` to test ranking, deduplication, diversity, and empty history.

### Memory and year-long intelligence roadmap

Open **✦ → Memory** to view real listening across 7, 30, 90, 365 days or all available history. It reports listening minutes, track starts, unique recordings, artists, days, approximate sessions, completion, skips, FLAC time, measured P50/P90 startup latency, listening-hour distribution, and verified writer/genre affinity. Replay or save historical listening sessions as playlists. These reports distinguish observed records from complete history; older encrypted archive pages are fetched only on request and decrypted in memory on the device. No external service receives plaintext listening data. The archive API uses a composite cursor so events with identical write timestamps are not skipped. Run `node tests/memory.test.cjs` for the analytics tests. See [ROADMAP.md](ROADMAP.md) for the 12-month product plan and its staged acceptance criteria.

### Taste rules and explicit learning

Open **✦ → Taste rules** to give a playable recording a reversible More, Less, Hide, or Reset signal. Adaptive recommendations honor those signals, and hidden tracks are excluded from adaptive sessions and smart rules without removing their files or preventing manual playback. Build saved dynamic rules by quality, listening history, artist/title/verified credits, favorites, and skip history. Each rule is re-evaluated against the current playable library, and can be played, queued, or saved as a normal playlist snapshot. Feedback and saved-rule updates merge into the encrypted per-device journal with last-write-wins timestamps; removed rules leave a private tombstone so another device cannot revive an earlier version. Run `node tests/taste-rules.test.cjs`.

### Listening-first interface

Afterhours now places intelligence in normal playback surfaces: Home has a time-aware adaptive session and explainable recommendations; Search has an Ask control for Oracle; Library includes smart rules, new arrivals, the music map and authorized discovery; For you combines mixes, listening history and preferences; Now Playing includes sonic details, feedback, related music, credits and visualization; Up next provides an undoable smart order that preserves all queue entries. The standalone floating intelligence menu is hidden in the integrated experience, while the underlying immersive tools are kept accessible contextually. Connected flows (`connect.js`, `connect.css`) link the surfaces: artist and album names open their own pages; the ··· sheet (a bottom sheet on phones) offers Play, Play next, Add to queue, Favorite, playlist toggles and inline playlist creation; playlist, artist, album, favorites and history pages get a header with Play, Shuffle, Queue, Save as playlist, Rename and Delete; desktop rows drag onto sidebar playlists or reorder within a playlist; Now Playing shows “Playing from …”, and next/previous keep following that list even after you browse elsewhere; Up next shows Now playing, the queue (tap to jump, drag to reorder, clear, save as playlist) and what plays after it; Home has a playlists shelf; search shows artist, album and playlist shortcuts; removals offer Undo; Space toggles playback. A Playlists page (phone tab and desktop sidebar) gathers Favorites, Recently played and every playlist with sorting; playlists get Add songs (search plus suggestions), Select mode (long-press on phones) for bulk add, queue, move and remove, and Duplicate. Any song can be removed from Afterhours from its ··· menu or a selection: it is hidden on this device with Undo and listed under Settings → Removed songs for restore; private vault files are never deleted. On phones, Now Playing is ordered art → title with ♡ and ··· → controls → Up next / Lyrics / Radio / Sleep, shows “Playing from” in its header, and puts song details under “About this song”; detail pages drop the brand header and get a Back button. See [UX-PLAN.md](UX-PLAN.md) for the information architecture, design direction and verification criteria.

## Afterhours Lite (portable native worker)

The [Lite worker](ops-lite/README.md) provides a clone-free encrypted GitHub publication path, opt-in native supervision, bounded resource configuration, and a read-only private-catalogue preflight. It is tested separately and intentionally not activated on the existing Mac pipeline: one writer only. No cloud server has been provisioned. Run `node tests/lite-publisher.test.mjs` for synthetic exact-byte, immutable-tree, corruption, public-vault, concurrent-writer and metadata-only tests.

## Render on-demand import experiment

[The Render HTTPS importer](ops-render/README.md) is a low-resource, one-request-at-a-time web service for owner-authorized direct HTTPS audio files. It is not a Soulseek replacement. It verifies file checksum, exact metadata and full audio decode, and can publish encrypted chunks without Git clones. It defaults to validation-only and cannot publish until a separate single-writer cutover is enabled. Render's free allowance is limited and not a lifetime guarantee.

## Music DNA

Use **Music DNA** to see play time, listening hours, top songs and artists, repeats, finish rates and a poster for the selected period. Time windows compare with the preceding window. A short or partial history can skew comparisons. The music estimates come from signal processing and can be wrong, especially tempo multiples and key. They do not measure your emotions.

- **Replay** lists days and plays recorded in this site's history. Photos and notes attached to the selected song stay in local browser storage. They are not encrypted by these controls.
- **Map** plots up to 1,200 tracks. Drag to rotate or tap a dot. **Worlds** offers ten interactive scenes with a motion toggle. **DJ** orders up to 40 analyzed tracks by tempo, energy and key. Tap a cadence for workouts.
- **Studio** applies local audio effects to demo or imported audio up to 40 MB and six minutes. This is a temporary stereo remix, not isolated stems. Pitch practice scores closeness to a chosen pitch class. Microphone processing stays local. Word timing interpolates synced lines.
- **Sessions** has focus and reading timers, large playback targets and optional voice recognition. The browser's voice service may process speech remotely.
- **Connect** pairs one trusted guest directly on a local network. Share the offer, return the answer and apply it on the host. Codes contain network information. The guest can control playback and queue tracks. Matching titles and artists allow approximate sync, subject to network and browser restrictions. Blend sends selected favorite metadata only when you press Share favorites. No private audio, history or credentials are transmitted by pairing. Disconnect when done.

Music DNA reads available journal events, merging device and synced entries by event ID, without writing a duplicate history. The local chart can cover a shorter period than the lifetime totals. The native encrypted streaming, storage and crossfade controls remain authoritative. Listening Room includes vinyl playback, synchronized lyrics, browser-local timestamp marks, A–B loop, playback speed and sleep cutoff. The waveform is available for supported local audio, with a timeline for streams. Mix Lab alternates favorites and tracks absent from recent history.

### Black Studio and Daily Radio

Home opens on a pile of sleeves. The top one is what to play now, with the reason: the song you stopped in the middle of, or the first pick from your listening. **Play** starts it and goes on down the pile; **Another**, or a flick, passes it, and **Back** takes that back. Below come Jump back in (filled up with the albums you last heard), New this week, your pins, Daily Radio and playlists. The numbers are last.

A cover is one object everywhere: tap it and it travels to its page, **‹** takes it back, and playing a song sends its cover to the player. In Now Playing, flick the cover left for the next song and right for the one before. Playlists and mixes are piles of the covers they really hold. With Reduce Motion nothing travels.

There are four places: Home, Library, Playlists and For you. Everything else is under **More** (☰ on a phone): trending, podcasts, requests, adding music, Ask, the DJ, Music DNA and the other tools. In a list, a song’s menu and Up next, **···** opens what you need less often. Search also takes questions, and ⌘K opens Ask.

### Pulse

Open Music DNA → Pulse for six weeks of listening. Compare artist time in the final seven local days against the seven before them. Tap any date to replay it, or try Lost rotation for tracks absent from the final week. Only recorded plays contribute. Playback and playlist saving use the first 50 available tracks, with the existing manual queue taking priority.

### Eras

Music DNA → Eras groups recorded plays by local month and compares artist listening seconds with the previous calendar month. View the top 25, replay sessions, find matching unheard album tracks or write a browser-local, unencrypted monthly note. Only currently available songs can play.

### Station learning and Energy arc

Teach each Daily Radio station separately with More, Less and Never. Undo your last change or reset saved preferences on this device. Compare historical skips and completions for the suggested songs and your favorites. Music DNA → Arc builds a set of up to eight analyzed tracks. Pin tracks, edit energy or tempo targets and rebuild before playing or saving.

### Podcast updates and responsive controls

Open Podcasts from Quick Actions and follow a show. The app checks for episodes on launch, on return to the foreground and on reconnect when the last successful check is at least three hours old. Use Check now for an earlier refresh. Cached listings remain available if the directory fails. Publisher availability determines whether a stream plays. Closed apps do not poll for new episodes.

Quick Play supports arrow keys and Enter, adapts to the phone keyboard and cancels stale searches. On narrow screens swipe Daily Radio to browse stations. Landscape phones keep the pile beside its title. See [listening features](docs/TASTE-JOURNAL.md) for volume matching, automatic visuals and saved moments.


### Intelligence and Apple Watch upgrade

- **Predictive DJ:** starts on your request; ranks using recent listening outcomes near the current hour, queue-tail compatibility and recent artist diversity, excluding unavailable offline tracks. No external recommendation service is required.
- **Smart transitions:** Settings → Playback and storage → Smart transitions. On supported desktop browsers, real measured tempo, harmonic key and energy choose a short overlap; incompatible, unknown and same-album pairs follow the gapless path when available. This is not phase-synchronized beat mixing or time stretching.
- **Adaptive sound:** Settings → Adaptive EQ. On desktop with live analysis enabled, measured spectral balance chooses small attenuation-only shelf cuts. Existing Auto-Level remains independent. iPhone/iPad audio routing is unchanged.
- **Living artwork:** only the current visible cover follows live signal or already measured tempo, including restrained mobile motion; Calm, reduced motion, data saver and background/pause stop motion. Unknown, non-live tracks remain still.
- **Private smart search and Musical Time Machine:** compound local search, explicit date ranges, recorded listening-hour filters and evidence-based mixes. Pick dates for personal eras rather than inventing a history; unavailable or unverifiable recordings are excluded. Use Ask, Oracle, the normal search box, or Time Warp → Choose dates.
- **Apple Watch (P0):** optional native iPhone host plus paired WatchConnectivity remote. See [Apple companion setup](apple/README.md), limitations and required physical-device validation. The normal browser/PWA stays unchanged.

### Vinyl and Crate

Open **Vinyl** from Now Playing or **Crate** beside the library count. Turn the record to preview a position and release to seek. One revolution spans the track. The slider also supports keyboard seeking. Crate shows playable covers from the current search, playlist or filtered collection. Tap a sleeve to play, or use **Play next** to keep the current song going. **Up next** lists queued tracks and supports removal and undo. All controls use the existing player and queue.
