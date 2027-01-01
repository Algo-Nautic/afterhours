# Afterhours on-demand HTTPS import on Render

## Scope and limitations

This is an **on-demand authorized audio importer** with a single-transfer Soulseek pilot, not an unattended Soulseek worker. Render public web services expose HTTP through their proxy, not a public raw TCP listener for Soulseek peers. Free compute can sleep or restart and has no persistent disk. Do not use fake pings or circumvention of provider restrictions. Official docs: [Render free limits](https://render.com/docs/free), [web service networking](https://render.com/docs/web-services), [outbound bandwidth](https://render.com/docs/outbound-bandwidth), [acceptable use](https://render.com/acceptable-use).

A no-card Hobby workspace currently includes 5 GB outbound bandwidth per month; overage suspends the service until next month if no payment method is linked. The prototype conservatively reserves at most 2.5 GB of raw audio per calendar month before uploading (base64 and API overhead use some remaining quota). This is **not** a billing meter or a guarantee of free service indefinitely. No long-running jobs, cron keep-alives, private peer networking, or public share service.

## Alternative sources and connectivity

- The importer can also accept a legally acquired local file through mobile Files/cloud-drive file selection. The browser calculates SHA-256, the server streams into a bounded temporary file and compares the digest before the same exact-recording checks. A file upload does not require a source host allowlist.
- Bandcamp and Qobuz offer authorized FLAC downloads from their stores (where available); Jamendo has an official FLAC download API restricted to artist-enabled downloads. Only an exact authorized recording is eligible. Streaming-only subscriptions do not provide portable files.
- The authenticated connection test performs one bounded TCP handshake with the documented Soulseek login server. It does not log in, search, contact peers, transfer music or test inbound reachability. The result cannot establish unattended Soulseek feasibility on Render.

## What it does

- The user supplies an approved catalogue request number, a direct authorized HTTPS audio file link, its expected SHA-256, and the source-specific private-storage authorization. Only operator-allowlisted source hostnames are accepted; redirects and local/private addresses are refused.
- Download at most 100 MiB into a temporary file, check expected SHA-256, exact title/artist/album/duration, genuine FLAC or qualifying 320 kbps MP3, and fully decode audio with FFmpeg.
- Validation is the default, with no remote writes. On a separately approved single-writer cutover, the clone-free Lite publisher encrypts chunks and publishes directly to the private GitHub repository, verifies the immutable tree and decrypted audio checksum, then confirms the remote branch. Requests already published with the same source hash are idempotent. Existing FLAC cannot be downgraded.
- The service retains no lasting local audio. On restart, a client may repeat a legitimate request; committed items are detected. It does not download songs from MusicBrainz, streaming playlists, or unapproved recommendations.

## Deployment

Use the root of the public frontend source repository as the build context and `ops-render/Dockerfile` as the Dockerfile, on Render's Free web service plan. Optional Blueprint path: `ops-render/render.yaml`. Docker is used here only because it installs the FFmpeg native binary reliably in the Render environment; the application itself is Node with no package dependencies.

The initial app can run unconfigured, serving its UI and health endpoint. To validate a real user-provided source, privately configure the server's environment variables in Render:
- `INGEST_BEARER`: a new private operator credential, not the user's GitHub token.
- `GITHUB_OWNER`, `GITHUB_STREAM_REPO`, `GITHUB_MEDIA_REPO`: both designated private vaults.
- `GITHUB_OVERFLOW_REPOS` (optional, default `afterhours-stream-2,afterhours-media-2`): private overflow vaults. When the stream vault reaches its 3.7 GiB cap, new encrypted parts go to the first overflow vault with room (each also capped at 3.7 GiB). The catalogue always stays in the stream vault, and each part records its `repo`. An overflow vault the tokens cannot reach is skipped and listed as unavailable in `/v1/preflight` `vaults`. Give both the read token and the publish token access to these repos before the stream vault fills.
- `GITHUB_READ_TOKEN`: existing fine-grained read-only token scoped to both private vaults.
- `GITHUB_PUBLISH_TOKEN`: separate expiring fine-grained token with Contents read/write access to **only** the stream vault and the overflow vaults. Never expand the read-only playback token. The original-media vault is accessed only with the read token.
- `VAULT_PASSPHRASE`: private existing vault passphrase, supplied only as a secret, never in Git.
- `SOURCE_HOSTS`: comma-separated exact hostnames that the owner is entitled to access for direct audio files. Never allow all hostnames or proxy services.
- `ENABLE_PUBLISH=false` and `CUTOVER_CONFIRMED=not-confirmed` initially. Only after stopping the previous publisher and verifying the approved service configuration, separately enable actual publication (`ENABLE_PUBLISH=true`, `CUTOVER_CONFIRMED=previous-publisher-stopped`).

Never deploy a broad GitHub credential or expose private keys in the frontend. Render is not a replacement for acquisition from arbitrary Soulseek peers, and the owner must supply a source that supports direct authorized HTTPS downloads and an expected checksum.

## Progress dashboard and credential preflight

Use `/status` with the importer access key for the current import stage and the latest verified catalogue count. A user-triggered refresh also reads encrypted `lite-progress.json` from the native worker when available, reporting status totals and snapshot time without exposing peer identities or the private worker API. No worker is inferred to be live from an old snapshot. Session state is ephemeral; no artificial keep-alive requests are made. The authenticated preflight verifies both vaults and, if a scoped publisher credential is configured, writes and reads one small encrypted synthetic Git object without advancing any branch or altering the catalogue. A successful credential probe is not a completed audio import.

## One bounded Soulseek pilot

The Render image includes the pinned official slskd 0.26.2 distribution. Set `SOULSEEK_USERNAME` and `SOULSEEK_PASSWORD` as private environment values. Set `SOULSEEK_APPROVED_PEERS` to comma-separated peers whose distribution is authorized, or `ANY_LICENSED_PEER` only when your licences explicitly permit downloading the exact requested recordings through any peer. The user selects one missing approved recording, attests authorization and starts a pilot. The local-only slskd client has a fresh isolated empty share, no exposed control API, one search, one capped candidate (FLAC preferred), and a total seven-minute transfer deadline. Temporary data is discarded; only verified media is published if the single-writer cutover is enabled. No repeated wakeups, persistent connection or background batch. The first real transfer has not yet been demonstrated on Render.

## Testing

```sh
node tests/render-ingest.test.mjs
node tests/lite-publisher.test.mjs
```

The tests create a synthetic FLAC tone and mock publication: validate-source, auth, private-address rejection, metadata mismatch, hash mismatch, disabled writes, quota, idempotency and exact encrypted Git publication. Tests do not write to the personal vault.

## Find and import missing songs from the player

After unlocking the main player, select **Not available** and tap the download arrow for a requested song. This opens the private importer with the request number, never credentials. Enter the importer access key and authorize the exact recording. The importer can load/search the private missing catalogue by title or artist. Its optional user-initiated batch runs at most three authorized requests sequentially, stops launching new requests after a five-minute admission window or when hidden, and stops on authentication, capacity, or service errors. A limited batch is not a 24/7 background worker. The status dashboard shows recent session attempts and verified GitHub availability. Restarting or sleeping Render discards ephemeral attempts; published records remain in GitHub. A metadata mismatch shows observed and approved tags for manual review, not a forced match.

Soulseek selection now ranks exact releases above other releases, while allowing matching title, credited artist and duration on a different album when version markers agree. It stores observed album metadata and rejects wrong duration, unrelated artist, distinct versions and invalid audio. Up to three candidate transfers are attempted within the existing seven-minute budget. HTTPS and local-file validation remain strict.

## Requests from the player download automatically

`POST /v1/request` (importer key, CORS-allowed for `https://algo-nautic.github.io` plus optional `APP_ORIGINS`) takes the exact authorized discovery recording saved in the player. It registers the recording in the encrypted catalogue with `discovery.autoDownload: true` and queues its Soulseek download. It returns `202 {status:'queued'|'downloading', requestNumber, position}`, or `200 {status:'in_library'}`. The queue runs one download at a time, in request order, with **no daily limit**. `POST /v1/status` adds `queue`. Every catalogue write (registration, allowance reservation, publication) runs under one in-process lock, starting from a fresh read. When the service starts (e.g. after Render wakes from sleep), it re-queues `autoDownload` requests that are still missing. The only cap is the monthly raw-audio budget (`MONTHLY_RAW_LIMIT_GB`, default 2.5), which keeps a free workspace under its 5 GB outbound bandwidth. Raise it on a paid plan. In the player, `tracker.js` sends each new request as soon as it is saved, once the importer key has been entered on the device (Requests page → Connect). It then shows live queue and download progress.

Tests: `node tests/render-request.test.mjs`.

## Free-text search

`POST /v1/search` `{text}` (importer key, same CORS rule) searches Soulseek for 3 to 120 typed letters and downloads nothing. The first call starts the search; ask again with the same text to read it: `{state:'searching'|'done'|'failed', items:[{title, artist, album, duration, flac, peers, path}]}`. Every audio format from approved peers is listed (`format`), up to 200 MB a file and 200 songs, and songs from the open sources (Internet Archive, Audius, and Jamendo once it has a client ID) follow with `origin`; each has a `stream` address the player can play in full at once, straight from the source. The open sources are shown as each answers (about a second): their first eight songs lead the list, the rest follow Soulseek's. Copies of one recording are one item, and peers are counted, not named. At most two searches run at once (`429`), and an answer is kept for two minutes. Titles and artists are read from file paths. If Soulseek does not answer, the other sources' songs are still listed (`soulseekDown`).

Tests: `node tests/render-search.test.mjs`.

## Songs as they were listed, and the open sources

`POST /v1/grab` `{title, artist, album, duration, text, origin?, catalogue?, licenseConfirmed, licenseBasis}` queues one song from that list, or a catalogue song without a MusicBrainz recording. It answers `202 {requestNumber:'g…'}`; that id stands in `/v1/status` (`queue`, `job`, `recentAttempts`), and the finished attempt names the real request in `publishedNumber`. The copies the search found are used while it is remembered, else the words are searched again. A waiting song is lost when the service restarts; the player then sends it again under the same id. The song is named by the file's own tags, unless they hide its version, and joins “Discovery Requests”.

- **Formats.** FLAC and MP3 play as they are, AAC is re-wrapped. ALAC, WAV, AIFF, APE, WavPack and TTA become FLAC with the samples compared (32-bit sources are rounded to 24). Ogg, Opus, WMA, Musepack and MP2 are re-encoded to AAC 256, which is never called lossless. A file with a few bad bytes passes if at least 97% of it plays.
- **Order.** FLAC and MP3 320 before any other format, then free upload slots. Up to 24 copies are tried, three at a time; when no others are left, the importer waits four minutes in the last peers' queues instead of 30 seconds.
- **Reading a search.** slskd hands over results only after a search has ended, so the importer ends it after 12 to 15 seconds and then reads it (`collectResponses`). A typed search also runs a short one before it, which ends at 30 answers or after three seconds: its songs are shown first and keep their places (`searchGroups`). The client stays logged in for 20 quiet minutes, because starting it takes most of a minute on Render.
- **Open sources** (`sources.mjs`, shared rules in `open.mjs`). All are asked beside every search, and one after the other when Soulseek cannot fill a request; one that is down never hides the others. To add one: a file with `find`, `url` and `allowed`, and its name in `SOURCES`.
- **Internet Archive** (`archive.mjs`). Only live concerts (`etree`), netlabels and Creative Commons licences; not the self-applied “public domain” mark, stream-only or restricted items. Files come only from `archive.org` servers, and size and SHA-1 must match. It has few chart songs.
- **Jamendo** (`jamendo.mjs`). Independent artists under Creative Commons licences, FLAC first and MP3 if there is none. Only songs whose artist allows downloads in other apps. **Off until `JAMENDO_CLIENT_ID` is set** on Render: a free client ID from devportal.jamendo.com. Openverse lists the same songs without a key but allows ten searches a day.
- **Audius** (`audius.mjs`). Only songs whose artist switched free downloads on; nothing that asks for a payment, a follow or a token. No account. The artist's own file when it is kept, else MP3 320. Files lie on many servers, so each address is looked up, has to be public, and is pinned.
- **Lyrics** (`lyrics.mjs`, `POST /v1/lyrics`). Finds songs by words in their lyrics, through NetEase's public search; it downloads nothing and needs no Soulseek login. Songs that hold fewer than six in ten of the typed words are left out. LRCLIB was tried first: it only searches titles.
- **Left out:** ccMixter, whose file server refuses other apps (403, checked 31 December 2026).

### Heard before it is stored

`POST /v1/grab` with `hold: true` downloads and checks the song but does not store it. It then stands in `/v1/status` under `held` (`requestNumber`, `state`, `hear`, names, length, quality, and `error` when storing failed).

- `GET /v1/hear/<key>` plays it, with byte ranges. The key is random and made for this one copy, because an audio element cannot send the importer key; it stops working when the copy is deleted. At most three times the size of the song is sent.
- `POST /v1/keep` `{requestNumber, keep}` is the answer. `true` stores it next, without another download; the file stays ten more minutes so that it can play to its end. `false` deletes it, and the same `/v1/grab` again brings another copy: sizes and hashes that were turned down are skipped until the service restarts. `410` means it is no longer there.
- Without an answer it is deleted after 30 minutes, or sooner when more than 1 GB is waiting. Nothing is written to the vault before a yes.
- What was listened to counts towards the monthly allowance, at three quarters, when the next song is stored.

Tests: `node tests/render-grab.test.mjs`.

## Storing a song

Pieces of 4 MiB are encrypted, sent and read back three at a time (`inOrder` in `ops-lite/publisher.mjs`), which bounds memory. Every piece is still decrypted and compared with the source before the catalogue names it. The catalogue written with the allowance is used for the next write instead of being opened again; that write stops if anyone else moved the branch.

Tests: `node tests/publish-speed.test.mjs`. To measure: `LATENCY=250 RATE=3 MB=25 node tests/publish-speed.test.mjs` (was 40 s, now 15 s).

## Matching Soulseek copies (Dec 2026)

Soulseek copies of the right song often carry different tags from the MusicBrainz release that was requested: another album or compilation, no subtitle, `99%` for `99 Percent`, `Yo Yo Honey Singh` for `Honey Singh`, or no tags at all. After a download, `matchRecording` with `allowAlternateRelease` accepts the **same recording** on any release when the core title matches (featuring credits, bracketed subtitles and remaster labels ignored), the credited artist matches, ffprobe's duration is within 3 s, and no different-version marker appears (live, remix, instrumental, acoustic, karaoke, cover, sped up, slowed, nightcore, 8d). If the title or artist tag is missing, the file path is used instead (the search already required the path to name both). The track is published under the requested title, artist and album, so it fills the requested slot in the player; the file's own tags stay in the verification record. On start, tracks published earlier under a different album tag are relabelled with the requested album (metadata only). Clean/explicit and remasters count as the same recording.

Search uses the artist plus core title, then the core title alone. Peers that report no length stay eligible, and ffprobe checks the real duration. Peers with a free upload slot are tried first. A transfer that hasn't started after 30 s, or makes no progress for 60 s, is cancelled and the next candidates are tried, within a nine-minute budget. Each outcome is logged as `Request <n> published|failed at <phase>: <error>`, and `/v1/status` includes the observed and approved tags (`recordingMismatch`) when a downloaded file is rejected.

Tests: `node tests/render-match.test.mjs`.

## Files the owner already has

`POST /v1/owned` (importer key, CORS-allowed for the player) takes one audio file as the body, with `X-Afterhours-SHA256`, `X-Afterhours-License: owned` and `X-Afterhours-Meta` (base64url JSON: title, artist, album). Limit 200 MB in, 100 MB stored. ALAC, WAV and AIFF become FLAC, and the decoded samples must match before anything is stored. AAC is re-wrapped without re-encoding; FLAC and MP3 are stored as they are. DRM-protected and damaged files are refused. The song fills a matching missing request, upgrades a lossy copy to FLAC, or gets a new catalogue entry in the "My imports" playlist. New entries carry no `discovery` record, so they can never queue a download. Two files may upload at once; checking and publishing run one at a time under the shared write lock and the monthly budget. `POST /v1/owned-check` takes `{hashes:[…]}` and returns the ones already in the vault.

Tests: `node tests/owned-import.test.mjs`.

## Songs the player picks by itself

`POST /v1/free` `{styles:['hiphop', …]}` lists Jamendo songs of up to four styles, this month's most played first, with licence and styles; nothing is downloaded. `POST /v1/grab` with `origin: 'Jamendo'` and `licenseBasis: 'creative_commons_download_allowed_by_artist'` stores one as MP3 in the playlist “Fresh for you”. Such a song is never looked for on Soulseek or elsewhere, needs no Soulseek login, and is refused once half of the month's allowance is used. Its id starts with `f`. Needs `JAMENDO_CLIENT_ID`.
