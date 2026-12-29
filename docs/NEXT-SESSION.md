# Next session

Updated 29 December 2026. `main` at `e9fcee2` is live on the site and on the Render importer. It holds the playback fixes, the one-owner player and queue, Trending, podcasts, album import, 50-repo storage, Black Studio, Daily Radio and Music DNA. Not on main yet: `agent/claude/next` (long lists, room, passages).

## State

- Every P0 and P1 fault found is fixed and tested in the simulator or Chromium. AH-B14 (P2, a second of delay after an hour or more) is open.
- The last iPhone simulator run covers `01a3675`. Everything after it has only been tested in Chromium.
- On 27 December 2026 the owner approved commit, push and deploy at each checkpoint for this work.

- Branch `agent/claude/new-music`, on top of `387b369`: Trending, podcasts, albums as folder or zip (`outside.js`, `trending.js`, `podcasts.js`). Automated-tested; on an iPhone: physical device required.
- Branch `agent/claude/fifty-repos`, on top of it: the app and importer know 50 private song repos (`OVERFLOW` in `ops-lite/publisher.mjs`, `allowedRepos` in `vault.js`; a test keeps them equal). The importer opens only the repos that hold songs plus the next with room.
- **29 of the 50 repos exist** (`afterhours-stream` to `-27`, `afterhours-media`, `-2`). GitHub blocked repo creation twice on 27 December 2026, each time after 10; 5 on 29 December went through. Make `-28` to `-48` on later days, no more than 5 a day, private, with a README so `main` exists. The code works without them.
- Before songs go past `afterhours-stream-2`: give both GitHub tokens access to the new repos. The app and the importer are released, and `GITHUB_OVERFLOW_REPOS` is not set on Render. The new importer has read the vault and downloaded, but has not published a song yet: check the first one.
- `node scripts/vault-backup.mjs` copies every encrypted file to `~/Afterhours-Vault-Backup`; `--check` re-reads them all. R2 was considered and turned down by the owner: storage must stay free.

## Next

1. Read both long runs, settle AH-B14.
2. On the iPhone simulator: the 12 checks, then swipe, hold, moving songs by the grip, Back, filters, Jump back in.
3. The best open ideas in [IDEAS.md](IDEAS.md); AH-R09 smaller, faster start.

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
