# Next session

Updated 29 December 2026. Everything is on `main`: the playback fixes, the player and queue with one owner each, the phone redesign (`room.js`, `room.css`), waveforms, moments and A–B loops (`passages.js`), karaoke, Black Studio, Daily Radio, Music DNA, trending and podcasts.

## State

- The owner approved commit, push and deploy at every checkpoint.
- AH-B14 (P2) stays open: no clean two-hour run yet. The soak counts only time when the Mac had room to play sound. Nothing tested on a real iPhone.
- Branch `agent/claude/new-music`, on top of `387b369`: Trending, podcasts, albums as folder or zip (`outside.js`, `trending.js`, `podcasts.js`). Automated-tested; on an iPhone: physical device required.
- Branch `agent/claude/fifty-repos`, on top of it: the app and importer know 50 private song repos (`OVERFLOW` in `ops-lite/publisher.mjs`, `allowedRepos` in `vault.js`; a test keeps them equal). The importer opens only the repos that hold songs plus the next with room.
- **24 of the 50 repos exist** (`afterhours-stream-3` to `-22` were made on 27 December 2026). GitHub blocked repo creation twice, each time after 10. Make `-23` to `-48` on later days, no more than 5 at a time, private, with a README so `main` exists. The code works without them.
- Before songs go past `afterhours-stream-2`: release the app first, then the importer, and give both GitHub tokens access to the new repos. If `GITHUB_OVERFLOW_REPOS` is set on Render, remove it.
- `node scripts/vault-backup.mjs` copies every encrypted file to `~/Afterhours-Vault-Backup`; `--check` re-reads them all. R2 was considered and turned down by the owner: storage must stay free.

## Next

1. Finish the iPhone simulator check of the redesign, then the 12 checks.
2. Bring karaoke into this branch.
3. All checks on a quiet Mac, including the reorder check and “large: only rows near the screen”, which can fail under load.
4. A new two-hour soak with nothing else running.
5. The best open ideas in [IDEAS.md](IDEAS.md); AH-R09 smaller, faster start.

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
