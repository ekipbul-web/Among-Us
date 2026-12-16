# Changelog

## V3.1.0 — Admin system and Android release
- Added the `/adminlgu` in-game shortcut to open the secure admin panel from lobby or meeting chat.
- Added password-based admin sessions, eleven staff ranks with permission checks, staff assignment/removal, and audited slash commands (`/ban`, `/mute`, `/kick`, `/warn`, `/unban`, `/unmute`, `/userinfo`, `/role`, `/announce`, `/help`).
- Applied live mute/ban/kick actions to connected player sessions; admin credentials remain server-side.
- Added staff role and command terminal sections to the admin panel.
- Configured Android release workflow to build on pushes to the release feature branch and set the app version to 3.1.0.


## V3.0.2 — Release metadata alignment
- Aligned the runtime health version, game document title, PWA description and service-worker cache namespace with the package release.
- Added regression coverage so future releases cannot silently ship mismatched version metadata.


## V3.0.1 — Android packaging
- Added Capacitor 7 Android wrapper configuration.
- Added GitHub Actions workflow to build and upload a debug APK artifact.
- Added configurable HTTPS game-server URL via `GAME_SERVER_URL`.
- Added Android icon/splash source assets and mobile build documentation.
- Clarified that the APK is a remote-server WebView client; the Node.js backend must be deployed separately.

# Changelog

## V3.0.0 — 2026-12-14

- Added Derelict Ship as a fourth distinct playable map geometry.
- Expanded every built-in map to 20 task locations and added ten client task minigame interactions (20 total task types).
- Added Guardian and Tracker roles with one-use protection and scan abilities, with role-count balancing.
- Added gravity disruption and hull-breach sabotages with timed repair interactions.
- Added four lobby mode presets and timed dynamic event selection; Team Battle is explicitly experimental.
- Added four bot difficulty presets, nearest-task routing at higher difficulties, and bot fill to meet the four-player minimum when capacity allows.
- Added 100-tier season progression, daily mission progress, and achievement unlock tracking.
- Added ranked leaderboard and ELO adjustments for explicitly ranked rooms.
- Added clan and tournament create/join APIs, plus friend-only direct messaging.
- Added account-bound map editor drafts and community hub pages.
- Added admin V3 analytics, suspicious movement event review and AES-256-GCM encrypted backup export.
- Added server-side movement anomaly strike tracking.
- Updated PWA/app metadata and added V3 feature smoke tests.

## Limitations

Custom maps are saved drafts, not live match presets. Horror/Survival are event variants, Team Battle is experimental, bots are heuristic, and anti-cheat is detection-only. Season rewards are progression claims without a payment provider. Clans/tournaments are basic APIs without full tournament orchestration. EN/TR translations are expanded but not fully professionally reviewed. Live multi-client integration and production security verification require deployment testing.
