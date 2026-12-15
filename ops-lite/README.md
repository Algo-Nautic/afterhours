# Afterhours Lite — native, clone-free worker

This is a low-disk publication and native supervision path for an **authorized, P2P-permitted Linux host**. Docker is unnecessary. The existing Mac pipeline remains the owner until an explicit single-writer cutover. No third-party free host has been provisioned or approved. The Mac worker is now intentionally stopped; do not restart it.

## What is implemented

- Native supervisor starts the existing standalone slskd binary and Python acquisition worker, with opt-in limits of 8 searches, 3 queued transfers and 12 operations on a small host; optional bounded lossless upgrades, discovery and metadata watchers.
- Existing Mac worker defaults remain 100 searches and 120 operations. The smaller settings apply only with the Lite supervisor.
- Clone-free publisher reads the encrypted private GitHub catalogue and both committed trees through the REST Git API. It does not read or write the public repository or need local music-vault clones.
- One verified source per publishing cycle. Recheck exact source SHA-256; use first 512 KiB then at most 4 MiB per encrypted chunk; preserve source FLAC and qualifying 320 kbps MP3 bytes, no transcoding. Existing published FLAC is never replaced with MP3.
- Stage immutable encrypted blobs, verify all staged audio by fetching and decrypting it from GitHub, compare plaintext SHA-256, preserve prior tree blobs, create a commit, then perform a non-force main ref advance. Recheck the published index at the verified commit.
- Keep private encrypted per-recording progress in `lite-progress.json` (status, source checksum where known, last search time; no peer names, paths or credentials). The authenticated Render status dashboard can read and summarize this encrypted snapshot on demand, with a timestamp for the most recent state change. It is a status snapshot, not a full substitute for the existing resumable local acquisition tracker.
- Optional cleanup verifies exact source bytes and committed remote identity. If interrupted after publication, the next cycle can re-verify a matching published source and remove it safely. Without `--cleanup`, retain all local audio. No local deletion during preflight.
- Metadata-only commits cannot change audio or request linkage; prior entries and playback settings stay intact.

## Read-only preflight

With Node 20+, Python 3, FFmpeg/ffprobe, the existing owner-approved workspace, and an authorized private GitHub read credential:

```sh
python3 ops-lite/supervisor.py --workspace /absolute/private/workspace --owner YOUR_OWNER
python3 ops-lite/run_lite.py --workspace /absolute/private/workspace --owner YOUR_OWNER
node tests/lite-publisher.test.mjs
```

The second command validates both private vaults, decrypts the index and checks committed chunk sizes. It does not upload, alter a ref, send plaintext metadata to GitHub, or delete files. It uses an existing `gh auth token` or `AFTERHOURS_GITHUB_TOKEN_FILE` (mode 600), `GH_TOKEN`, or `GITHUB_TOKEN`; credentials are never printed. For a P2P-permitted cloud host use separate `AFTERHOURS_GITHUB_READ_TOKEN_FILE` and `AFTERHOURS_GITHUB_PUBLISH_TOKEN_FILE` secrets (read-only access to both private repositories and write access to only the streaming vault, respectively). Never put credentials in public source. The passphrase remains in the private workspace, never in the public source tree. Use only a scoped credential authorized for the designated private repositories.

## Deployment on the approved future host

1. Confirm your host permits authorized peer-to-peer transfers and inbound/outbound peer networking. Install a matching **official Linux slskd binary**, Node 20+, Python 3, FFmpeg, ffprobe, and native dependencies. No Docker required.
2. Copy the private operational scripts/state from the existing workspace (library worker, discovery watcher, audit helpers, upgrade worker, metadata enrichment, outputs, approved slskd configuration). Keep source audio that is unverified or not byte-identical to published media, and preserve the acquisition history. Do not copy the old Git clones or encrypted staging directories. Fix absolute organized/source paths and slskd download/app directories for the new workspace instead of blindly reusing Mac paths. Enable the existing private worker's Lite resource controls (environment variables documented in its code). Copy credentials over a secure approved channel only.
3. Verify read-only preflight and private remote commit on the new host. Stop the old Mac supervisor, discovery, sync, cleanup, heartbeat recovery, upgrade and metadata services; ensure they cannot restart automatically. Only one acquisition and one publication owner may operate. Local locks protect same-host writes; they do not magically protect two different hosts.
4. Create `work/afterhours-vault-tool/lite-cutover.json` on the approved host with `enabled: true`, the exact hostname, owner, stream and media names. Never copy this enable marker to another host. Run native supervisor with `--run` only after cutover approval. Add `--cleanup` only when remote verification/cleanup test passes; add `--upgrades` to enable the Lite-specific bounded FLAC pass.
5. The supervisor maintains exclusive legacy sync/cleanup locks and starts the existing workers with smaller limits. Run it under the host's native process manager (systemd or equivalent), with local-only API and secure admin access. Keep all state volumes persistent. Do not expose slskd API or admin dashboard publicly.
6. Test one exact authorized recording end-to-end. Verify the remote commit, plaintext checksum, playlist linkage, and actual iPhone playback before switching the heartbeat. Maintain an independent encrypted backup/rollback checkpoint.

## Target resource use

The publisher processes one file at a time with maximum 4 MiB encrypted chunks and no full repository clones. A lean target is 1–2 CPU cores, 1–2 GB RAM and 10–20 GB persistent working disk, depending on actual source sizes and queue. These are targets, not a benchmark of the full stack on a tiny cloud machine. The supervisor pauses new search dispatch at low disk; rotate service logs with the host's native log manager. Keep external backups and enough headroom for paused transfers, rejected recordings and metadata. A cloud host is still required for 24/7 use; packaging or Python cannot bypass a provider's network or usage restrictions.
