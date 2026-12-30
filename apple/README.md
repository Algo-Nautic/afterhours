# Afterhours on Apple Watch (P0, native companion)

The ordinary Afterhours website and installed PWA remain unchanged. Apple's standard Now Playing experience can already control web playback when Safari exposes the required Media Session actions. Safari has no public API for a custom watchOS companion to read or change its private page state.

For custom favourite and queue controls, this optional **iPhone companion** runs the existing web app in a WKWebView. It does not implement another player, change the private vault, or require a cloud bridge. The Watch is an interactive remote of that web view via Apple's paired-device WatchConnectivity.

## What is implemented in source

- Paired-watch live snapshot: actual track title, artist, play/pause/buffering/seek state, elapsed time, duration, favourite status and generated cover colour/glyph (the app's art seed, not downloaded album art).
- Previous, next, resume, pause, ±15-second seek; toggle Favourite without accidental double-toggle; first 25 queue entries, full queue count, move up or remove a specific occurrence.
- Every command is checked against the current page epoch and playback session. Queue mutations additionally require the exact queue revision. Stale actions are rejected, not replayed later.
- Only user-approved interactive requests are forwarded. The iPhone checks its current trusted HTTPS page, paired watch installation and the per-launch **Apple Watch remote** toggle. Only bounded JSON metadata and control messages cross the link. No audio, vault tokens, passphrases, stream URLs, history or library exports. No app context/background transfer or logging of private state.
- The bridge calls the established Player and Queue APIs. It does not manipulate the audio element or queue array directly. A delivered command is **not** proof audio played: the next read reflects actual state.

## Install on your Mac / iPhone

1. Install Xcode (with iOS and watchOS SDKs), XcodeGen, and pair your watch to your iPhone. In a checkout of this repository with the bridge deployed:

   ```sh
   brew install xcodegen  # only if not already installed
   cd apple
   xcodegen generate --spec project.yml
   open Afterhours.xcodeproj
   ```

   The checked-in project specification generates an iOS app and embedded single-target watchOS app (iOS 17+, watchOS 10+). It defaults to the documented canonical production URL, `https://algo-nautic.github.io/afterhours/`. If the verified deployment is on your other named repo, set `AfterhoursURL` in the project specification to `https://jaiparmani.github.io/afterhours/` and regenerate.
2. Select your own development team in Signing & Capabilities for **both targets**. Change bundle identifiers if occupied, including both the app's identifier and `WKCompanionAppBundleIdentifier`. Run the AfterhoursPhone scheme on the paired physical iPhone and install its embedded Watch app (or run the AfterhoursWatch scheme on the paired Watch).
3. Open the iPhone companion. The WKWebView uses its own website storage, not Safari's. Unlock your library in the embedded website with your existing authorized credentials as usual; nothing from Safari is copied or sent to the Watch. Start playback manually on the phone.
4. Enable **Apple Watch remote** on the iPhone and open Afterhours on the Watch. Swipe between Now Playing and Up Next. Disable the toggle any time to revoke remote control. Reload also switches it off.

## Honest limitations and verification

- The Linux development environment cannot build, sign, run or install Apple SDK targets. The Swift and project specification are supplied as source, not a validated physical-device build. No App Store or TestFlight release is claimed.
- iOS WKWebView Service Worker and encrypted-range streaming compatibility, Apple Watch interaction, and real-device audio under screen lock require explicit physical-device verification. The app's existing Safari/PWA is the supported fallback.
- iOS may prevent remote resume of paused audio unless the user has first interacted with the player, and may suspend the web view in the background. The companion reports unavailable, timeout or actual playback phase rather than promising an always-on remote. The Watch cannot stream directly without the iPhone. No remote queued actions are delivered after a disconnect; an in-flight request can have been executed even when its reply is lost.
- The iPhone's system output volume is not reliably controllable by HTML media volume or a custom WatchConnectivity app. Use Apple's Now Playing/Crown or system volume controls where available. No private iOS volume-control APIs are used.
- Artwork is a lightweight version of the generated cover; animated art and lyrics are not copied to the Watch. Some external popup flows or imports may require Safari.
- Use the existing website in Safari if it suits you better. The companion is optional and does not alter the private import pipeline, require Railway, or store secrets in the repository.

## Acceptance tests before native rollout

Automated bridge tests (synthetic metadata, no music or credentials):

```sh
node --test tests/watch-bridge.test.cjs  # repository root
```

On a Mac, generate project, then compile both schemes against iOS and watchOS SDKs. On paired physical devices, use the original demo first:

1. Check app starts, then play/pause/next/previous/seek from Watch (hear the actual audio and compare displayed state). Refresh after disconnect; verify no old command runs again.
2. Favourite on Watch and verify web state. Change tracks on phone during a pending command; ensure the old track is not modified. Add duplicate queue entries and confirm only the selected occurrence moves or disappears. Change queue on phone before sending an old revision: reject.
3. Toggle off, reload, test Watch requests while locked and unreachable. No title or queue snapshot should be returned while locked; no unsafe external origin can host the bridge.
4. Unlock only your own authorized library on the iPhone, confirm encrypted range streaming, seeking, favorites sync and queue remain intact. Repeat under screen lock, app switch, AirPods and Bluetooth interruptions. If these fail, keep using the verified existing PWA; don't advertise full native playback.
5. Verify system volume on Apple Watch's own Now Playing app separately: the custom companion intentionally does not promise system-volume control.
