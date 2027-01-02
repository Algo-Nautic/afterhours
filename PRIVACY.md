# Afterhours privacy audit

Scope: what data exists, where it lives, who can read it, and how to check. Audited against the code in this repository (December 2026). This repository is public; it contains no listening history, tokens or audio.

## 1. On this device (browser storage)

### localStorage (all keys the code writes)

Included in backups ("Your year" / Settings > Backup) unless marked excluded. The authoritative list is the `KEYS` table in `yearbook.js`; any key not in it is treated as unclassified and excluded from backups (fail closed).

| Key (`afterhours:` prefix unless noted) | Holds | Backup |
|---|---|---|
| favorites, playlists, recent | your favourites, playlists, recent list | yes |
| settings | volume, shuffle, repeat, autoplay-next, hide demo | yes |
| listening-journal-v1 | local play journal: counts, days, events, taste feedback | yes |
| imported-metadata | metadata of lists you imported | yes |
| sonic-features-v1, sonic-live | measured BPM/key/energy per track; live-analysis preference | yes |
| soundprint-v1 | soundprint snapshots | yes |
| taste-history-v1, taste-dismiss-v1, taste-quality-v1 | taste-rule change history, dismissed suggestions, quality preference | yes |
| radar-feedback-v1, journey-pins, journey-shape, stage-mode, ambient, void-scene | preferences and feedback | yes |
| galaxy-seen-v1, oracle-seen-v1, acquire-seen-v1, `radar-banner-v1` (no prefix) | "already seen" markers | yes |
| podcasts-v1, podcast-rate, want-v1 | podcasts you follow and your place in episodes; podcast speed; songs you want to buy | yes |
| drive-v1, drive-talks-v1, drive-watch-v1, pep-feed-v1, motivation | wins, letters, kept lines and missions; talks kept and heard; places in videos; motivation videos liked and seen; motivation on or off | yes |
| trending-v1, podcast-episodes-v1, podcast-top-v1 | charts and episode lists, fetched again when old | no: rebuilt |
| song-video-v1 | the address of each song’s video at Apple, or that there is none | no: rebuilt |
| song-video-on | whether covers show videos | no: set per device |
| podcast-kept-v1 | which episodes are saved on this device (the sound is in Cache Storage, `afterhours-podcasts-v1`) | no: files stay here |
| library-sync-v1 | what was last synced of your favourites and playlists (song ids, names, times) | no: rebuilt |
| rewinds-v1 | times when playback jumped back by itself, for diagnosis | no |
| stats-device-v1 | random UUID identifying this device for sync (not a secret) | no: identity must not move between devices |
| stats-revision-v1, event-archive-pending-v1, event-archive-ack-v1, library-audit-sync | sync bookkeeping and upload queue | no |
| queue, last, sleep-v1, dj-settings | transient playback/timer state | no |
| `flow-feed-v1:<folder>` (no prefix) | Flow: what you watched, tried, solved, answered, saved and noted, your sources and settings | its own backup in Flow → Progress |
| manifest, remote | media-server URL cache (URL could embed an access token) | no |
| radar-v1, radar-rels-v1, graph-v1, perf-v1, sonic-library, sonic-failed-v1 | regenerable caches / diagnostics | no |

**No credential is stored in localStorage.** The vault passphrase and GitHub token are held in memory while unlocked. The stats secret arrives inside the encrypted vault catalogue and is held in memory only.

### IndexedDB
`afterhours-device-credentials` / `device`: only if you tick "Remember this device". Passphrase + token are AES-GCM encrypted with a non-extractable key stored in the same browser profile (bound to the page origin). Never exported by backup. Removed by "Lock & forget this device" or the optional checkbox in Delete local data.

`afterhours-flow` / `files`: videos and captions you added to Flow yourself. Never sent or backed up.

### Cache Storage / service worker
`vault-stream-sw.js` streams decrypted audio for playback; decrypted audio is not persisted by this code.

`afterhours-cipher-v1` (vault.js + instant.js): a bounded cache (default 400 MB, least recently used removed first) of **still-encrypted** vault segments, so songs you replay, touch, or are likely to play next start from this device instead of GitHub. It never holds decrypted audio, the passphrase, the token or the key; without the vault passphrase the bytes cannot be read. Its file list is kept in localStorage `afterhours:cipher-lru-v1`. `AfterhoursVault.clearCache()` empties it. Imported local audio files you choose are stored in this browser only.

## 2. Cloud: stats Worker + D1 (your Cloudflare account)

Endpoint: your `*.workers.dev` Worker (`stats-worker/worker.js`). The client authenticates with a bearer derived as SHA-256(`auth:` + secret); the AES-GCM key is derived separately as SHA-256(`enc:` + secret). The server never sees the secret or the key.

| D1 table | Contents | Encrypted? |
|---|---|---|
| device_stats | one snapshot per device: totals, per-track counts, days, last 100 events | payload AES-GCM encrypted client-side; device id, revision, timestamp in clear |
| play_events | the event archive (every play: track, artist, seconds, hour...) | payload AES-GCM encrypted; device id, event id, revision, timestamp in clear |
| device_state | continuity state per device, and synced documents: removed songs, sound measurements, activity, favourites and playlists | payload encrypted (see worker); ids/revision/timestamp in clear |
| metadata_cache | cached MusicBrainz answers (public data) | no; contains names you looked up |
| metadata_rate | single throttle timestamp | no |
| pipeline_status | import-pipeline status | payload encrypted; written by the pipeline bearer |

What the server operator (you / Cloudflare) can see: that a device with a given UUID exists, how many events it has and when each was written. It cannot read titles, artists or times inside payloads.

### Worker routes and who may call them
Origin must be the GitHub Pages origin or localhost:8766 (browser-enforced CORS; not a security boundary on its own).

| Route | Method | Auth |
|---|---|---|
| `/v1/listening` | GET, PUT | STATS_BEARER |
| `/v1/events` | GET, PUT | STATS_BEARER |
| `/v1/state` | GET, PUT | STATS_BEARER |
| `/v1/device?id=<uuid>` | DELETE, header `X-Afterhours-Confirm: delete-device` | STATS_BEARER; exact UUID, one device only, no bulk form |
| `/v1/pipeline` | GET | STATS_BEARER |
| `/v1/pipeline` | PUT | PIPELINE_BEARER (separate secret, held by the publisher) |
| `/v1/credits`, `/v1/writer`, `/v1/match`, `/v1/related`, `/v1/releases`, `/v1/tag`, `/v1/discover` | GET | STATS_BEARER; proxies MusicBrainz |

The STATS_BEARER is shared by all your devices, so any of your devices can delete any other device's history if it knows that device's UUID; the UI only ever sends this device's own id.

### People: one passphrase each
People you let in use a second Worker (`stats-worker/people.js`) with its own database. It holds nothing of yours.

- Each person has their own sync key and their own three tables. Their key cannot reach another person's rows.
- Their pass (library key, read token, importer key, own sync key) is stored encrypted. The Worker never sees a passphrase, and a pass is found only by an id made from the passphrase.
- You can show a passphrase again, so you could read that person's history. They should know that.
- **Limit:** everybody you let in holds the library key, and the encrypted library index still contains your own sync key. Somebody technical could take it out and read your synced history and app keys. Moving that key out of the index, and replacing it, closes this.
- **Limit:** removing somebody closes the app for them and deletes their history. The read token and importer key are shared, so to shut out somebody who copied them, replace both and press "Update everyone's access".
- On a shared browser, what it remembers of the other person is kept in the IndexedDB `afterhours-profiles`, readable by anybody who can use that browser profile.

### What MusicBrainz sees
Only through your Worker, never from the browser: artist names, recording/release titles and tag words used in lookups, from the Worker's IP with the User-Agent `AfterhoursPersonalMusic/1.0`. No listening counts, timestamps, device ids or secrets.

### What ListenBrainz sees
The same foundation as MusicBrainz. For the Discovery Radar, only through your Worker: the public MusicBrainz id of an artist whose similar artists the Discovery Radar looks up (`/v1/related`). Nothing else; answers are cached for a week.

### What LRCLIB sees (automatic lyrics)
On by default; turn off with **Settings → Lyrics → Find lyrics automatically**. When it is on and a track has no lyrics of its own, the browser asks `lrclib.net` for that recording: artist, title, album and duration, sent from your IP with no cookies or referrer. No ids, listening history or secrets. Results (and "not found" markers) are cached in the IndexedDB database `afterhours-lyrics` on this device only; lyrics you paste stay there too. Switch: localStorage `afterhours:lyrics-online` (`0` = off).

### What Apple sees (song videos)
On unless you turn it off, and off with Reduce Motion or Save Data until you turn it on: the **Video** switch on the cover in Now Playing. While that cover is on screen and a song plays, the browser asks Wikidata for Apple’s number of the artist (the name only), and Apple’s public catalogue (`itunes.apple.com`) for that artist’s music videos; when the song is not among them, it searches there with artist and title. Both see your IP, and Apple your country. The clip is loaded from Apple’s video servers. Answers are kept on this device for two to four weeks. With the switch off nothing is asked for the cover. The **Video** button in the full-screen visuals is a choice of its own, off until you press it; while it is on and the visuals are open, the same question is asked.

### What the full video asks
Nothing until you press the YouTube icon. Then TheAudioDB and Wikidata are asked which video belongs to the song (artist and title for the first, the title for the second, from your IP), YouTube is asked for its name, and its player (`youtube-nocookie.com`) loads. YouTube sees that video and your IP, and may show ads. The answer, or the link you pasted, is kept on this device only.

### What YouTube and the Internet Archive see (Flow)
Nothing until you open Flow. A picture of a YouTube video comes from `i.ytimg.com` when its screen is near; YouTube's player (`youtube-nocookie.com`) loads when you swipe to a YouTube video in Pep, or press play on a LeetCode or design video. When you add a YouTube link, YouTube is asked for its title. Talks come from `archive.org`. Lessons, answers and progress are not sent to anyone. A list you add as a source is read from the address you gave.

### What NetEase sees (search by lyrics)
When you type four words or more in Search (three: only after you tap “Search lyrics for these words”), your importer asks NetEase Cloud Music's public search, in China, which songs have those words in their lyrics (`POST /v1/lyrics`, `ops-render/lyrics.mjs`). NetEase sees the typed words from the importer's IP: no account, device id, library or history. Without a connected importer nothing is sent. Questions about your own listening are never sent. The covers in that list load from NetEase's picture server straight to your browser, without a referrer, so that server sees your IP. Lyrics already kept on this device are searched on the device. Answers are kept in the importer's memory for a day and the words are not logged.

## 3. GitHub vault repositories
`Algo-Nautic/afterhours-media` and `Algo-Nautic/afterhours-stream`, plus the overflow vaults `Algo-Nautic/afterhours-stream-2` to `-48` and `Algo-Nautic/afterhours-media-2` (all private; the code refuses any other repo). They hold the encrypted catalogue and audio. Read by the browser with your fine-grained read-only token; decrypted on device with your passphrase. GitHub sees repo access (IP, token, file names/sizes), not plaintext. The Yearbook never writes to these repos and its deletion controls never touch them.

## 4. What never leaves the device
Passphrase, GitHub token, remembered-device secret, derived AES keys, decrypted audio, backup files (saved only where you choose), the Yearbook's computed results. Yearbook/Memory do not call any public service. Listening history reaches only your own Worker, encrypted.

## 5. Controls and exactly what they do
- **Backup**: local download, `afterhours-backup-YYYY-MM-DD.json`; excludes the keys marked "no" above and anything unclassified.
- **Verify backup**: parses a file and round-trips it through an in-memory store; changes nothing.
- **Restore**: preview first; merges favourites, playlists and recent; replaces settings and preferences; keeps the local journal if it has more plays than the backup; requires a confirm.
- **Delete local data** (double confirm): removes every `afterhours:*` key except the sync device id. Optional: forget the remembered device. Does not touch the cloud, other devices or the vault.
- **Erase Flow** (Flow → Progress → settings, one confirm): removes Flow's progress, notes, sources and your own videos from this browser. “Delete local data” above does not touch Flow.
- **Delete cloud history** (triple confirm, type DELETE): deletes this device's rows in `device_stats`, `play_events`, `device_state`. Does not touch other devices, the vault or local data. If local data still exists the next sync will re-upload it, so delete local first and reload.

## 6. How to verify
1. `grep -rhoE "afterhours:[a-z0-9-]+" *.js | sort -u` and compare with the table above; any new key must be added to `KEYS` in `yearbook.js`.
2. DevTools > Application > Local Storage: confirm no value contains your token or passphrase. Run a backup and open the JSON: search for `ghp_`, `github_pat_`, your passphrase and the stats secret; expect none.
3. In Settings > Backup: "Verify a fresh backup of this device" should report OK.
4. DevTools > Network while using Memory/Yearbook: only requests to your `workers.dev` host and the GitHub vault hosts; no third-party analytics.
5. `wrangler d1 execute <db> --remote --command "SELECT device_id,count(*) FROM play_events GROUP BY 1"`; payload columns should be opaque JSON with `ciphertext`.
6. After a cloud delete, repeat step 5: the device's rows are gone and other devices' rows remain.

## 7. iPhone verification (run by the owner; cannot be automated here)
1. Open the site in Safari, unlock the library. Confirm the "Your year" chip appears beside Memory and in Settings.
2. Open Your year: tap right/left, swipe, close; confirm sleeves load, text is readable, nothing autoplays, and Low Power Mode / Reduce Motion still works.
3. Settings > Backup: Download. Confirm Safari offers the file (Files / share sheet) and the name is `afterhours-backup-<today>.json`.
4. Verify a file: choose that file; expect OK.
5. Restore preview on the same file: expect "nothing would change" or a sensible diff; do not confirm unless you want to.
6. Add to Home Screen (PWA), repeat steps 2-4 there; file download behaves differently in standalone mode.
7. Optional destructive checks on a spare device or after a fresh backup: Delete local data, reload, confirm the library still unlocks with your passphrase and favourites are gone; Restore the backup and confirm they return. Delete cloud history only when you mean it.
8. Record results (iOS version, Safari/PWA, pass/fail) in the roadmap.

### What YouTube sees (Pep videos)
Nothing until you open Pep videos or a page with their pictures. The pictures come from `i.ytimg.com`, without the address of this site. The videos play in YouTube’s own player in its privacy mode (`youtube-nocookie.com`), in a closed frame: YouTube sees your IP address, this site’s address and which videos you watch, may show its own advertisements, and its terms apply. None of its code runs in Afterhours and it sees nothing of your library. What you like, finish and skip stays in this browser. Settings → This device → Motivation turns it off.

## Outside services for trends and podcasts

`trending.js` and `podcasts.js` ask Apple (`itunes.apple.com`) for charts, podcast searches and episode lists, and Audius (`api.audius.co`) for free songs. Each request carries only the region, the words you searched for or the show's number: no cookies, account or listening history. Previews, covers and episodes load from the host that publishes them, which sees your IP address like any podcast app's host does. Followed shows and places in episodes sync encrypted, the same way as removed songs.

**Picked for you** (`picked.js`) works only when you open New songs, at most once a day when it succeeds. Your browser then asks ListenBrainz (`labs.api.listenbrainz.org`) for artists similar to up to six you play, by their public MusicBrainz ids, and Apple for the songs of up to twelve artists by name, and for the charts. Both see your IP address and those artists, but no account, plays or song list. Songs you turn down are kept on this device only.

**Fresh songs for you** sends up to four style names, such as “hiphop”, to your importer, which asks Jamendo for songs of these styles. Your plays stay on the device. Turn it off in Settings.
