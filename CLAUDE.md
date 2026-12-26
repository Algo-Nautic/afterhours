# Claude Code project instructions

@AGENTS.md

See CONTRIBUTING.md for the parallel-development protocol and verification checklist. Use an isolated checkout/branch; do not edit another agent's active checkout.

## Continuing the work without being told how

1. Read [docs/NEXT-SESSION.md](docs/NEXT-SESSION.md), then `git status` and `git log --oneline -5`. Keep changes you did not make.
2. Take the highest-priority unfinished item in [docs/backlog.json](docs/backlog.json) whose `dependencies` are done and `blockers` empty. Data safety and playback come first.
3. Reproduce or measure first. Make the smallest complete change, with a test that fails without it.
4. Run `node scripts/stamp.mjs`, then `node tests/run.mjs`. For playback on iPhone also run `scripts/iphone.sh`.
5. Update the backlog item, run `node scripts/docs.mjs`, update NEXT-SESSION and commit locally.

**Ask the owner before:** pushing, deploying (site, Worker or importer), anything paid, destructive or irreversible data changes, deleting music or user data, or changing credentials.

**Never:** claim a test passed that did not run; call a simulator result proof for a real iPhone; weaken a test to make it pass; write titles, tokens or addresses with tokens into logs; play test audio aloud (it goes through a silent output).

Status words: *simulator-tested*, *automated-tested*, *code-reviewed*, *physical device required*. More: [architecture](docs/ARCHITECTURE.md), [audit](docs/AUDIT.md), [bugs](docs/BUG-TRACKER.md), [roadmap](docs/ROADMAP-24-MONTHS.md), [results](docs/TEST-RESULTS.md).
