# Flow

A full-screen feed you swipe: pep talks, LeetCode patterns and system design. It opens from **More → Find music → Flow**, from Drive's videos, from the home-screen shortcut, or with `?flow` in the address (`?flow=<lesson id>` opens one lesson). Nothing of it loads until you open it. The older "Flow ∞" (`flow.js`) is something else: it picks the next song.

## What is in it

| Channel | Content |
| --- | --- |
| Pep | TED's talks from Drive (`drive-videos.js`) and the 729 videos of Drive's own feed (`pep-videos.js`), by kind, and **Fire me up** |
| LeetCode | 22 original problems in 15 topics, each with moving steps, hints, a worked answer and Java; 38 YouTube videos |
| System Design | 34 original lessons with a simulation: 15 building blocks, 10 whole systems, 9 low-level designs; 36 YouTube videos |
| For you | All three, mixed by the shares you set (40 / 40 / 20 to begin with) |

A problem never shows its pattern, hints or answer by itself. You write an idea, try an input or say you have had a go; then hints come one at a time. A video that gives an answer away stays out of the feed until you have tried that problem.

"What you have shown you know" comes from answers and solved problems, never from watching. Simulated numbers come from small formulas in the lesson and are labelled as simulated.

## Files

| File | Does |
| --- | --- |
| `audio-focus.js` | One owner of the sound (below) |
| `reel.js` | The swipe, shared with the Pep feed of Drive |
| `flow-door.js` | Loads Flow on first use, deep links |
| `flow/core.js` | Rules without a screen: links, sources, recommendations, sessions, reviews, mastery |
| `flow/feed.js`, `flow/flow.css` | The feed and its players |
| `flow/study.js`, `flow/viz.js` | Workbench, questions, notes; the drawings |
| `flow/you.js` | Progress, sources, settings, backup |
| `flow/dsa-*.js`, `flow/design-*.js` | Lessons; the contract is in [FLOW-CONTENT.md](FLOW-CONTENT.md) |
| `flow/videos.js` | Checked YouTube videos; `node scripts/flow-videos.mjs` asks YouTube whether each still exists and may be embedded |

## Who has the sound

`AfterhoursFocus.take(owner, …)` pauses the music (or podcast) and remembers whether it was playing. `give(owner)` brings it back only if it was playing and you did not pause it yourself meanwhile. While something else has the sound, the lock-screen and headphone buttons go to it; the song's own handlers come back afterwards. Starting a song takes the sound back and stops the video. Queue and position are not touched. Without sound, videos run silently beside the music. Drive's videos and its own feed (`pep-feed.js`) use the same rules.

On an iPhone the browser may refuse to start the music by itself. Then one tap on play does it. How this behaves on a real iPhone, with AirPods and with a Watch: **physical device required**.

## Players

At most three screens are in the page and at most two players exist; the rest are removed. LeetCode and design videos do not load YouTube's player until you press play; in Pep a YouTube video starts when you swipe to it. Either way it is YouTube's own player at `youtube-nocookie.com`, with nothing drawn over it. Its captions, full screen and picture in picture are the ones YouTube offers there.

## Adding videos without a deploy

Progress → Sources takes a YouTube video or playlist, a direct `https` video file, your own file (with captions in WebVTT), or the address of a list. A list is JSON that you can change at any time, and **Refresh** reads it again:

```json
{ "flow": 1, "name": "My list", "items": [ { "url": "https://www.youtube.com/watch?v=…", "title": "…", "by": "…", "channel": "design", "topic": "caching", "secs": 720 } ] }
```

The list's host must allow reading from other sites (CORS); a raw GitHub file does.

## Where the data is

Everything stays in this browser: `flow-feed-v1:<folder of this deployment>` in localStorage and your own files in IndexedDB `afterhours-flow`. Two deployments on one host therefore do not see each other's progress. There is no sync between devices; a backup file moves progress by hand, without your own video files. Settings in Flow → **Erase Flow** removes all of it; the app’s own “Delete local data” does not touch Flow.

## Not built

An AI tutor, a knowledge-graph view, learning paths beyond "Good next steps", sync between devices, and transcripts of YouTube videos (YouTube gives no permitted way to read them from a page).

## Tests

`node tests/run.mjs unit flow drive`. `tests/flow-java.test.cjs` compiles the Java and compares it with the lessons; it needs a JDK and says so when there is none.
