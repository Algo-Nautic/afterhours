# Implementation log

Branch `agent/claude/reliability`, from `755cf87`. Local commits only: nothing is pushed or deployed.

| Commit | What | Items |
|---|---|---|
| `05ad208` | Exact iPhone seeking, streams that survive a worker restart, no replay from a resting thumb, rewind alarm | B01–B03, B07 |
| `e3e2ed1` | Reduce Motion crash, damaged files, phone layouts, one command for all checks | B05, B06, B10, part of R01 |
| `2521970` | Content security policy, spoken names, injection test, importer text fix | B10–B13 |
| `cd2ee71` | Songs cut off by a weak connection go on; far less work while playing | B04, B08, B09 |
| `a245f10` | Favourites and playlists on every device; backlog and roadmap | R06 |
| `4d5e3ea` | Documents, scripts, CI file; sync fits the Worker's limit | R01, R06 |
| next | Endless wait and endless processor use after seeks; version stamps; storage protection shown; who picked each song | B15, B16, R07, R15, R25, R28 |

Later commits: `git log --oneline 755cf87..`
