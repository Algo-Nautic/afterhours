# Parallel development

Afterhours is a static, mobile-first private music player. Production is the `main` branch of [Algo-Nautic/afterhours](https://github.com/Algo-Nautic/afterhours), deployed by GitHub Pages. The public repository is only the frontend, Worker source and original demo assets. The private media pipeline and its state run outside this checkout.

## Shared workflow

1. Fetch origin. Work in a separate checkout using a unique branch such as `agent/claude/mobile-player` or `agent/chatgpt/library-search`, from the latest `origin/main`.
2. Agree on feature ownership before editing shared files. Use the smallest possible diff and keep changes scoped. Never modify another agent's workspace or delete existing changes.
3. Inspect `git status`, run tests, and commit with a descriptive message. Push the branch so the change is recoverable.
4. Fetch again, rebase your own unpublished/unshared changes onto the latest main (or merge main into a shared branch); resolve only changes in agreed scope and rerun the checks. Integrate via a normal pull request or a non-force fast-forward push to main. If main changes before the push, fetch and repeat. Never force-push main or rewrite someone else's commits.
5. Verify the GitHub Pages deployment for the exact integrated commit. Cloudflare Worker deployment is separate; deploy it when its implementation actually changes, using the existing authorized configuration outside this repository.
6. Report the integrated commit, test results, and any outstanding work. Update documentation for changed behavior.

## Component boundaries

| Area | Files |
| --- | --- |
| Core library and playback | `app.js`, `index.html` |
| Mobile interaction | `mobile.js`, `mobile.css` |
| The address of every screen, the browser's Back and Forward | `address.js` |
| Top and order of Home | `pile.js`, `pile.css` |
| Covers that travel, piles, desktop player panel | `sleeve.js`, `sleeve.css` |
| The quiet layer: type, colour, what is shown at once, More, settings in five parts | `quiet.js`, `quiet.css` |
| Now Playing on a phone as a rail of covers, and the covers that come next | `deck.js` |
| The crate in Library, cover shelves on Playlists and artist pages, shelves that lean, holding a cover on Home | `riffle.js` |
| Settings as record spines, the sleep dial | `panel.js` |
| Styles of these three | `hands.css` (loaded last) |
| Listening insights and smart UI | `studio.js`, `studio.css` |
| Public-metadata discovery | `discovery.js` |
| Who has the sound: music, talks, videos | `audio-focus.js` |
| Swiping in full-screen feeds | `reel.js` (used by `pep-feed.js` and `flow/feed.js`) |
| Flow: pep, LeetCode and system-design feed | `flow-door.js`, `flow/`, `scripts/flow-videos.mjs` |
| Listening synchronization | `stats.js`, `stats-worker/` |
| Encrypted range streaming | `vault.js`, `vault-stream-sw.js`, `device-vault.js` |
| Sonic intelligence and immersive modes | `hub.js`, `sonic.js`, `ambient.js`, `oracle.js`, `void.js`, `galaxy.js`, `sound.js`, `taste-engine.js`, `picks.js`, `stock.js`, `radar.js`, `acquire.js`, `soundprint.js`, `sleeves.js`, `stage.js`, `ask.js`, `lucid.js`, `lens.js`, `vibepad.js`, `warp.js`, `fx.js`, `foresight.js`, `dna.js`, `karaoke.js`, `karaoke-model.js`, `karaoke-dsp.js` (shared APIs: `window.AfterhoursHub` incl. `items()`, `window.AfterhoursSonic` incl. `graph()`/`setInsert()` — one effect insert at a time) |

`app.js` and `index.html` are shared integration points; coordinate API/DOM changes first. Review service-worker/cache version changes when shipping playback or client asset changes. Keep the UI minimal, mobile-first, accessible, and responsive.

## Checks

From the repository root:

```sh
(cd tests/e2e && npm install && npx playwright install chromium)   # once; also needs ffmpeg and openssl
node scripts/stamp.mjs             # after changing a script or style: new versions in index.html
node tests/run.mjs                 # everything, about 2.5 minutes; or: syntax unit e2e inject ui
node --input-type=module --check < stats-worker/worker.js
git diff --check
node scripts/dev.mjs               # the app at http://127.0.0.1:8766/
```

All checks use synthetic audio, no account and no real library. For playback changes also run:

```sh
scripts/iphone.sh                  # does the listener hear what the clock says? then tap "Start checks"
scripts/iphone.sh "iPhone 17e" 120 # the same as a two-hour soak
node tests/e2e/bench.mjs           # start and seek times; pass another app folder to compare
node tests/e2e/vitals.mjs          # processor use, memory and start-up
node tests/e2e/karaoke.e2e.mjs        # karaoke, live and on the iPhone code path
node tests/e2e/karaoke.ios.mjs        # the basic filter in Safari: open the printed address, tap Start checks once
```

Test desktop and mobile demo playback, navigation, search, queue, playlists, available/unavailable filters, seeking, lyrics, and smart mixes. Test changed private features using only authorized credentials locally; never paste credentials into code, logs, commits or screenshots. Check that listening events remain encrypted and retry offline, and that discovery imports cannot proceed without explicit authorization for the exact recording. Verify media availability from the committed private index and referenced chunks, not staged files.

Private operations: preserve genuine FLAC bytes, do not treat transcoding as a lossless upgrade, and do not delete local originals unless the remote copy verifies byte-for-byte. Keep both media vaults private. Never duplicate a running local worker or touch its live state from a frontend task. For a new private media-vault or access-scope change, coordinate with the owner first.
