# Next session

Updated 26 December 2026. Branch `agent/claude/reliability`. **Nothing is pushed or deployed**, so the live app still has the old faults.

## State

- All P0 and P1 faults found are fixed and tested in the simulator or Chromium. One P2 is open (AH-B14).
- Favourites and playlists sync between devices. Tested against a stand-in for the Worker with the same limits, not the live one.
- Milestone: M1 Reliability.

## Next

1. Read the two-hour soak result; run all 12 iPhone checks (`scripts/iphone.sh`).
2. AH-R28 version stamps by script, AH-R07 storage protection shown, AH-R15 honest measure of recommendations.
3. AH-R03 exact seeking in Safari on Mac.

## Waiting for the owner

- Approval to push, which deploys the site.
- Ten minutes with a real iPhone: the checklist in [TEST-RESULTS.md](TEST-RESULTS.md).
- Deploying the importer (AH-B13). The sync Worker needs no change.

## Resume

```sh
git status && git log --oneline -5
node tests/run.mjs
```

## Remember

- Never trust the iPhone's clock after a seek in a streamed FLAC. Seeks go to the copy in memory.
- iPhone checks need a new port each run; `scripts/iphone.sh` takes care of it.
- Keep the Mac quiet during a soak: overload causes false alarms.
