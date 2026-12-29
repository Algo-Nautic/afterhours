# Next session

Updated 27 December 2026. Branches: `agent/claude/reliability` (playback fixes), on top of it `agent/claude/player-core`, and the phone redesign on `agent/claude/room` (folder `afterhours-room`). **Nothing is pushed or deployed**, so the live app still has the old faults.

## State

- The redesign is built (`abd50b2`, review fixes `8147946`); see [TEST-RESULTS.md](TEST-RESULTS.md). The iPhone simulator check of it: not checked yet. Nothing tested on a real iPhone.
- AH-B14 (P2) stays open: no clean two-hour run yet. The soak now counts only time when the Mac had room to play sound.
- Karaoke from main is merged into `agent/claude/reliability`, not yet into this branch.
- Pushing is approved only if a two-hour soak is clean, only for the playback fixes, and only as a pull request. No merge, no deployment.

## Next

1. Finish the iPhone simulator check of the redesign, then the 12 checks.
2. Bring karaoke into this branch.
3. All checks on a quiet Mac, including the reorder check and “large: only rows near the screen”, which can fail under load.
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
