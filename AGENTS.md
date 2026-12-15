# Afterhours — shared agent instructions

Read [CONTRIBUTING.md](CONTRIBUTING.md) and [README.md](README.md) before changing code.

- `Algo-Nautic/afterhours` on GitHub is the canonical frontend; `main` is production.
- Each agent uses its own checkout and descriptive feature branch. Fetch before starting; never reset, clean, overwrite or force-push another agent's work.
- Declare your scope in a feature-branch commit or PR. Avoid changing another active agent's files; coordinate shared contracts before editing them.
- Make small commits, run the checks in CONTRIBUTING, then integrate the latest origin/main without overwriting concurrent changes. Push the finished changes and verify GitHub Pages deployment. If production integration conflicts, stop that integration and coordinate; never force-push main.
- This repository is public. Never add personal audio, private catalogue, playlist exports, listening history, tokens, passphrases, cloud credentials or operational logs.
- Do not start a second importer, sync, cleanup or upgrade worker against the same private state. Follow the owner's authorized FLAC-first and verified byte-identical cleanup policy.
- Keep README and interfaces current. Report verification evidence and distinguish committed remote tracks from staged files.
