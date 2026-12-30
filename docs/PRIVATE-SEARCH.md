# Private smart search and Musical Time Machine

Open the main search or Ask/Oracle, then enter a phrase such as:

- “Play Hindi songs from my college days with late-night vibes.” Choose the actual start and end dates. We do not estimate life milestones.
- “Replay songs I played in March 2025” or “Replay 2025-03-12.”
- “Queue songs from 2023 to 2025,” “Replay last month,” or “Play jazz songs released in 2024.”

Choose dates directly through Time Machine or Time Warp → Choose dates. Time ranges are inclusive calendar dates in this device's timezone. “Last week” means the seven days ending yesterday; “last month” means the previous calendar month. The replay is a deduplicated sequence of currently playable recordings, either ranked by listening time/match or ordered by first recorded play within the range. Play mix prepends upcoming recordings to the existing manual queue; Queue appends and Save playlist creates a local playlist. Empty and incomplete history stays empty; read up to five older encrypted archive pages at a time if unlocked.

Search considers recorded positive audible listening events, language/genre/release-year fields from the library's existing metadata, and analyzed energy/BPM (when requested). Unknown metadata is excluded with a count. Historical late-night requests use recorded listening hours from 22:00 through 04:59; a nonhistorical late-night request can be ranked by measured energy. No inference from title script or artist nationality, no fake history, no new external service. Supported compound phrases are deterministic local rules, not general semantic language understanding; existing Oracle covers broader vibe requests separately. A historical date refers to your plays unless “released in” is explicit.

Recognized compound queries are routed to this private surface before catalogue discovery or Brain gateway calls. Automatic public catalogue suggestions are also suppressed while typing likely command-style queries. Ordinary explicit catalogue searches and explicitly chosen broader Brain prompts retain their existing network behaviour. The archive data is never added to a public request; the existing archive reader fetches encrypted history from the authorized stats endpoint only after the older-history button is selected.

Run `node tests/personal-search.test.cjs` for synthetic date boundaries, deduplication, unavailable tracks, missing metadata, measured features and chronological playback ordering. Existing Brain and One Box routing tests remain in the regression suite.
