# Afterhours: integrated listening experience

## Vision

Afterhours should feel like one intelligent music player, not a gallery of AI modules. Intelligence is a behavior of the player: it chooses the next song, explains why, learns corrections, surfaces music history and offers useful context at decision time. The home screen should feel like opening a personal record sleeve, with a single dominant invitation to listen.

## Information architecture

| Surface | User intent | Intelligence integrated here |
| --- | --- | --- |
| Home | Start listening immediately | Time-aware daily session, explainable previews, current-track continuation and listening-memory signal; real library availability. |
| Search | Find or describe something | Regular title/artist/album search stays fast; Ask opens Oracle for natural-language requests. Discovery is part of the same exploration path. |
| Library | Browse, manage and grow music | Availability/FLAC filters, new arrivals, saved smart listening rules, Sonic Galaxy map, and authorized recording discovery. |
| For you | Shape personal listening | Existing Mix Studio, adaptive sessions, history, recommendations; Memory opens detail only when needed. |
| Now Playing | Listen, control and learn | Sonic DNA (measured when available), direct More/Less/Reset feedback, artist radio, visualizer, lyrics, contextual queue flow and sleep. |
| Track options | Take action on one recording | Feedback and credited metadata at the point of interaction, alongside playlist and queue actions. |
| Up next | Control what follows | A reversible-by-reordering smart Flow action; it never acquires or starts playback, and preserves queue contents. |

## Visual system

- Record-sleeve editorial direction: deep ink, muted graphite, soft sage/lime as the action color; only the current hero carries the strongest visual treatment.
- Use the existing Space Grotesk and DM Sans to retain the brand's recognizability. Large editorial headline on the home sleeve and compact, readable labels elsewhere; no competing neon interface or floating module menu.
- Home has one primary action: the sleeve on top of the pile (`pile.js`). What follows it is listed with a reason for each song. Listening numbers come last, and the full song list lives in Library.
- Mobile: five familiar bottom destinations, a persistent mini-player, touch-friendly contextual controls, no floating orb obscuring controls, and a calm expanded player. Desktop uses the same hierarchy and right-hand Now Playing.
- Progressive disclosure: the full Memory, Oracle, Galaxy, and visualizer surfaces are still available at relevant entry points; they are not separate navigation destinations.
- Preserve access to every existing module, local files, private storage, queue, lyrics, search, and settings. Do not request extra permissions or send listening history to public metadata services.
- Explain recommendation reasons in everyday terms; do not label unmeasured acoustic estimates as evidence. For smart queue ordering, only call harmonic Flow when all involved tracks have measured sonic analysis; otherwise use the private listening-affinity order.

## Delivery sequence

1. Unify home, search, library, For you and Now Playing with contextual module actions and responsive styling. **Current implementation.**
2. Reduce duplicated studio sections into reusable personal timelines and saved rules, retaining direct actions.
3. Add richer song detail with verified writers/credits, related songs, measured sonic descriptors and explicit import approval.
4. Refine long-term navigation using actual engagement and iPhone testing; no speculative autoplay or fake listening data.

## Acceptance checks

- All six intelligence capabilities are reachable through normal music actions, not an independent module drawer.
- Daily session creates a real playable queue, explanations are based on existing signals, and empty/unlocked states remain honest.
- More/Less/Reset feedback works for current or chosen tracks; no album or source file is changed.
- Queue ordering preserves IDs and duplicates, and does not start or skip playback.
- Requested collection count is not inflated by duplicate vault entries or demo audio.
- Phone controls remain legible, scrollable, keyboard-accessible, and free of overlay collisions.

## Quiet by default

- The cover is the only loud thing. The colour of the song that is on is kept for Play and for what is playing.
- Six sizes of type and three colours of text. No outlines around things; space does the grouping.
- A page shows one main action. The rest opens with ···, or shows on hover and keyboard focus. On touch screens everything a row can do stays visible.
- A new tool goes under More by itself (a button in `.ah-chips`, `#experienceLibraryTools` or `.dna-launch`). It does not get a place on every screen.
