# Next session

Updated 26 December 2026. Branches `agent/claude/reliability` (playback fixes) and on top of it `agent/claude/player-core` (one owner for the player and the queue, redesign, gestures). **Nothing is pushed or deployed**, so the live app still has the old faults.

## State

- Every P0 and P1 fault found is fixed and tested in the simulator or Chromium. AH-B14 (P2, a second of delay after an hour or more) is open.
- The last iPhone simulator run covers `01a3675`. Everything after it has only been tested in Chromium.
- Pushing is approved only if the two-hour soak is clean, and only as a pull request. No merge, no deployment.

- Branch `agent/claude/new-music`, on top of `387b369`: Trending, podcasts, albums as folder or zip (`outside.js`, `trending.js`, `podcasts.js`). Automated-tested; on an iPhone: physical device required.

## Next

1. Read both long runs, settle AH-B14.
2. On the iPhone simulator: the 12 checks, then swipe, hold, moving songs by the grip, Back, filters, Jump back in.
3. The best open ideas in [IDEAS.md](IDEAS.md); AH-R09 smaller, faster start.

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
