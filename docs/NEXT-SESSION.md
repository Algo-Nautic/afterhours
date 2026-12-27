# Next session

Updated 27 December 2026. Branches `agent/claude/reliability` (playback fixes) and on top of it `agent/claude/player-core` (everything else), worked on in the folder `afterhours-core`. **Nothing is pushed or deployed**, so the live app still has the old faults. The folder `afterhours-reliability` now belongs to another session (`agent/claude/new-music`: podcasts and charts).

## State

- Every P0 and P1 fault found is fixed and tested in the simulator or Chromium. AH-B14 (P2) is open; an overloaded simulator is the likely cause.
- New since the last iPhone run (`01a3675`), tested in Chromium only: lists that draw only visible rows, lyric timing, pins, resting songs, top songs, On this day, offline by habit, find in a list, sleep at end of album.
- A bolder look is being built on `agent/claude/wip-design` (room.css, room.js).
- Pushing is approved only if a two-hour soak is clean, only for the playback fixes, and only as a pull request. No merge, no deployment.

## Next

1. Review and merge the redesign.
2. All checks on a quiet Mac, also “large: only rows near the screen”, whose 200 ms limit fails under load.
3. On the iPhone simulator: the 12 checks, then everything listed above.
4. A new two-hour soak with nothing else running.
5. The best open ideas in [IDEAS.md](IDEAS.md); AH-R09 smaller, faster start.

## Waiting for the owner

- Approval to push, which deploys the site.
- Ten minutes with a real iPhone: the checklist in [TEST-RESULTS.md](TEST-RESULTS.md).
- Safari on the Mac for a few minutes, for AH-R03.
- Deploying the importer (AH-B13). The sync Worker needs no change.

## Resume

```sh
git status && git log --oneline -5
node tests/run.mjs
```

## Remember

- Never trust the iPhone's clock after a seek in a streamed FLAC. Seeks go to the copy in memory and must never reach the stream: Apple's parser then keeps a core busy for ever.
- iPhone checks need a new port each run; `scripts/iphone.sh` takes care of it.
- Keep the Mac quiet during a soak: overload causes false alarms.
